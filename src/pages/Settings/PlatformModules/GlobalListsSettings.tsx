import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Button } from '../../../components/UI/Primitives';
import { BuilderOverlayShell } from '../../../components/Builders/Common/BuilderOverlayShell';
import { BuilderTopBar } from '../../../components/Builders/Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { StudioArtifactDetailsModal } from '../../../components/Builders/Common/StudioArtifactDetailsModal';
import { StudioAICopilotDrawer, StudioAIContextPayload } from '../../../components/Builders/Common/StudioAICopilotDrawer';
import { DependencyDrawer } from '../../../components/Builders/Common/DependencyDrawer';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../../components/Builders/Common/BuilderLibraryCard';
import { 
  Search, 
  Plus, 
  History, 
  Trash2, 
  Edit2, 
  Check, 
  X, 
  ChevronRight, 
  ChevronLeft,
  Clock, 
  Database, 
  ListTodo,
  MoreVertical,
  Type, 
  PlusCircle,
  Hash,
  Calendar,
  ToggleLeft,
  ChevronDown,
  GripVertical,
  Info,
  AlertTriangle,
  Archive,
  ListFilter,
  ArrowUp,
  ArrowDown,
  Columns,
  FileSpreadsheet,
  Calculator,
  KeyRound,
  ListOrdered,
  DollarSign,
  Percent,
  Mail,
  Phone,
  Globe,
  User,
  Tag,
  CircleDot,
  Copy,
  ExternalLink,
  RefreshCw,
  Download,
  PanelLeft,
  ArrowUpDown,
  Sparkles,
  Layers,
  Lock,
  RotateCcw,
  Fingerprint,
  CalendarClock,
  Filter,
  Shield,
  Link2,
  Plug
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  DndContext, 
  PointerSensor, 
  useSensor, 
  useSensors,
  DragEndEvent,
  DragStartEvent,
  rectIntersection
} from '@dnd-kit/core';
import { 
  arrayMove, 
  SortableContext, 
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import {
  useGlobalLists,
  useGlobalList,
  GlobalListItem,
  ListColumn,
  ListColumnType,
  ListConfig,
  ListGovernanceMode,
  ListLifecycleStatus,
  StatusPillOption,
  GlobalList,
  ListDependencyItem,
  computeRowLifecycle,
} from '../../../hooks/useGlobalList';
import { ScheduleReplacementModal } from '../../../components/Builders/ListStudio/ScheduleReplacementModal';
import { RowVersionTimeline } from '../../../components/Builders/ListStudio/RowVersionTimeline';
import { LinkedListCell } from '../../../components/Builders/ListStudio/LinkedListCell';
import { API_BASE_URL } from '../../../config';
import { supabase } from '../../../lib/supabase';
import { PageHeader } from '../../../components/UI/PageHeader';
import { PageLoader } from '../../../components/UI/PageLoader';
import { DatePicker } from '../../../components/UI/DatePicker';
import { TimePicker } from '../../../components/UI/TimePicker';
import { EmptyState } from '../../../components/UI/EmptyState';
import { cn } from '../../../lib/utils';
import { toast } from 'sonner';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { DeleteConfirmationModal } from '../../../components/Common/DeleteConfirmationModal';
import { UnsavedChangesModal } from '../../../components/Common/UnsavedChangesModal';
import { ListBulkImportModal } from '../../../components/Settings/PlatformModules/ListBulkImportModal';
import { CalculatorModal } from '../../../components/Builder/CalculatorModal';
import { AuroraModal } from '../../../components/UI/AuroraModal';
import { createFormulaContext } from '../../../lib/formulaEngine';

export const generateUUID = (prefix?: string) => {
  const uuid = typeof crypto !== 'undefined' && crypto.randomUUID 
    ? crypto.randomUUID() 
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
  return prefix ? `${prefix}${uuid}` : uuid;
};

export const formatAutoNumber = (seqIndex: number, prefix: string = 'REC-', padding: number = 4, start: number = 1) => {
  const num = (start || 1) + seqIndex;
  const padded = String(num).padStart(Math.max(1, padding || 4), '0');
  return `${prefix || ''}${padded}`;
};

export const STATUS_COLOR_MAP: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  emerald: { bg: 'bg-emerald-500/10 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-500/30', dot: 'bg-emerald-500' },
  amber: { bg: 'bg-amber-500/10 dark:bg-amber-950/40', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-500/30', dot: 'bg-amber-500' },
  rose: { bg: 'bg-rose-500/10 dark:bg-rose-950/40', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-500/30', dot: 'bg-rose-500' },
  blue: { bg: 'bg-blue-500/10 dark:bg-blue-950/40', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-500' },
  indigo: { bg: 'bg-indigo-500/10 dark:bg-indigo-950/40', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-500/30', dot: 'bg-indigo-500' },
  purple: { bg: 'bg-purple-500/10 dark:bg-purple-950/40', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-500/30', dot: 'bg-purple-500' },
  zinc: { bg: 'bg-zinc-500/10 dark:bg-zinc-800/80', text: 'text-zinc-700 dark:text-zinc-300', border: 'border-zinc-500/30', dot: 'bg-zinc-500' },
  cyan: { bg: 'bg-cyan-500/10 dark:bg-cyan-950/40', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-500/30', dot: 'bg-cyan-500' },
};

export const COLUMN_TYPES: { id: ListColumnType; label: string; category: string; icon: any }[] = [
  // Basic
  { id: 'text', label: 'Text', category: 'Basic', icon: Type },
  { id: 'number', label: 'Number', category: 'Basic', icon: Hash },
  { id: 'date', label: 'Date & Time', category: 'Basic', icon: Calendar },
  { id: 'boolean', label: 'Yes / No', category: 'Basic', icon: ToggleLeft },

  // Choices & Tags
  { id: 'choice', label: 'Single Choice', category: 'Choices', icon: ListFilter },
  { id: 'multi_choice', label: 'Multi-Select Tags', category: 'Choices', icon: Tag },
  { id: 'status_pill', label: 'Status Pill', category: 'Choices', icon: CircleDot },

  // Identifiers
  { id: 'uuid', label: 'Unique ID', category: 'Identifiers', icon: KeyRound },
  { id: 'autonumber', label: 'Auto Number', category: 'Identifiers', icon: ListOrdered },

  // Financial
  { id: 'currency', label: 'Currency', category: 'Financial', icon: DollarSign },
  { id: 'percentage', label: 'Percentage', category: 'Financial', icon: Percent },

  // Contact & Links
  { id: 'email', label: 'Email', category: 'Contact', icon: Mail },
  { id: 'phone', label: 'Phone', category: 'Contact', icon: Phone },
  { id: 'url', label: 'Web Link', category: 'Contact', icon: Globe },

  // People & Compute
  { id: 'user', label: 'Team Member', category: 'Advanced', icon: User },
  { id: 'linked_list', label: 'Linked List', category: 'Advanced', icon: Link2 },
  { id: 'calculation', label: 'Formula', category: 'Advanced', icon: Calculator },
];

interface ListStarterTemplate {
  id: string;
  name: string;
  description: string;
  columns: ListColumn[];
  rows: Record<string, any>[];
}

const LIST_STARTER_TEMPLATES: ListStarterTemplate[] = [
  {
    id: 'priority_levels',
    name: 'Priority Levels',
    description: 'Standard SLA priority levels with target response hours.',
    columns: [
      { id: 'col_name', name: 'Priority', type: 'status_pill', required: true, unique: true, status_options: [
        { id: 'st_crit', label: 'Critical', color: 'rose' },
        { id: 'st_high', label: 'High', color: 'amber' },
        { id: 'st_med', label: 'Medium', color: 'blue' },
        { id: 'st_low', label: 'Low', color: 'zinc' },
      ]},
      { id: 'col_sla', name: 'Response SLA (Hours)', type: 'number', required: true },
      { id: 'col_desc', name: 'Guidance', type: 'text' },
    ],
    rows: [
      { col_name: 'Critical', col_sla: 1, col_desc: 'System outage or safety risk' },
      { col_name: 'High', col_sla: 4, col_desc: 'Major workflow blocked' },
      { col_name: 'Medium', col_sla: 24, col_desc: 'Standard operational request' },
      { col_name: 'Low', col_sla: 72, col_desc: 'Minor enhancement or general enquiry' },
    ],
  },
  {
    id: 'departments',
    name: 'Departments',
    description: 'Organisational departments and cost centres.',
    columns: [
      { id: 'col_code', name: 'Code', type: 'text', required: true, unique: true },
      { id: 'col_name', name: 'Department Name', type: 'text', required: true },
      { id: 'col_active', name: 'Active', type: 'boolean' },
    ],
    rows: [
      { col_code: 'OPS', col_name: 'Operations', col_active: true },
      { col_code: 'FIN', col_name: 'Finance', col_active: true },
      { col_code: 'HR', col_name: 'People & Culture', col_active: true },
      { col_code: 'IT', col_name: 'Technology', col_active: true },
      { col_code: 'SALES', col_name: 'Sales & Partnerships', col_active: true },
    ],
  },
  {
    id: 'tax_rates',
    name: 'Tax Rates',
    description: 'Regional GST/VAT rates for quotes, invoices, and pricing formulas.',
    columns: [
      { id: 'col_code', name: 'Tax Code', type: 'text', required: true, unique: true },
      { id: 'col_name', name: 'Description', type: 'text', required: true },
      { id: 'col_rate', name: 'Rate', type: 'percentage', required: true },
      { id: 'col_region', name: 'Region', type: 'text' },
    ],
    rows: [
      { col_code: 'GST', col_name: 'Goods & Services Tax', col_rate: 10, col_region: 'Australia' },
      { col_code: 'GST-FREE', col_name: 'GST Free', col_rate: 0, col_region: 'Australia' },
      { col_code: 'VAT-UK', col_name: 'Standard VAT', col_rate: 20, col_region: 'United Kingdom' },
      { col_code: 'NZ-GST', col_name: 'NZ GST', col_rate: 15, col_region: 'New Zealand' },
    ],
  },
  {
    id: 'currencies',
    name: 'Currencies',
    description: 'ISO currency codes and symbols.',
    columns: [
      { id: 'col_code', name: 'ISO Code', type: 'text', required: true, unique: true },
      { id: 'col_name', name: 'Currency Name', type: 'text', required: true },
      { id: 'col_sym', name: 'Symbol', type: 'text', required: true },
    ],
    rows: [
      { col_code: 'AUD', col_name: 'Australian Dollar', col_sym: 'A$' },
      { col_code: 'USD', col_name: 'US Dollar', col_sym: '$' },
      { col_code: 'EUR', col_name: 'Euro', col_sym: '€' },
      { col_code: 'GBP', col_name: 'British Pound', col_sym: '£' },
      { col_code: 'NZD', col_name: 'New Zealand Dollar', col_sym: 'NZ$' },
    ],
  },
];

const UNSAFE_FORMULA_TOKENS = /\b(window|document|globalThis|self|fetch|XMLHttpRequest|eval|Function|constructor|prototype|__proto__|localStorage|sessionStorage|cookie|process|require|import)\b/;

export const evaluateListFormula = (
  formula?: string,
  rowData?: Record<string, any>,
  columns: ListColumn[] = [],
  getGlobalListItems?: (name: string) => any[]
) => {
  if (!formula || !rowData) return null;
  try {
    const cleanKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

    // Build comprehensive aliases for all columns
    const columnMap: Record<string, ListColumn> = {};
    columns.forEach(col => {
      if (col.id) {
        columnMap[col.id.toLowerCase()] = col;
        columnMap[cleanKey(col.id)] = col;
      }
      if (col.name) {
        columnMap[col.name.toLowerCase().trim()] = col;
        columnMap[col.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')] = col;
        columnMap[cleanKey(col.name)] = col;
      }
    });

    // Helper to resolve cell value from rowData
    const getRowValue = (identifier: string) => {
      const trimmed = identifier.trim();
      const lower = trimmed.toLowerCase();
      const clean = cleanKey(trimmed);

      // 1. Direct key match in rowData
      if (rowData[trimmed] !== undefined) return rowData[trimmed];
      if (rowData[lower] !== undefined) return rowData[lower];

      // 2. Resolved column match in rowData
      const matchedCol = columnMap[lower] || columnMap[clean];
      if (matchedCol) {
        if (rowData[matchedCol.id] !== undefined) return rowData[matchedCol.id];
        if (rowData[matchedCol.name] !== undefined) return rowData[matchedCol.name];
        if (rowData[matchedCol.name.toLowerCase()] !== undefined) return rowData[matchedCol.name.toLowerCase()];
      }

      // 3. Fallback matching rowData keys via cleaned key
      for (const [key, val] of Object.entries(rowData)) {
        if (cleanKey(key) === clean) return val;
      }

      return undefined;
    };

    // Strip comments
    let executable = formula.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');

    // Block unsafe global access or code injection tokens
    if (UNSAFE_FORMULA_TOKENS.test(executable)) {
      console.warn('[evaluateListFormula] Blocked unsafe token in formula');
      return null;
    }

    // Variable Substitution: '{Field}', "{Field}", or {Field}
    executable = executable.replace(/['"]\{([^{}]+)\}['"]|\{([^{}]+)\}/g, (_match, id1, id2) => {
      const identifier = id1 || id2;
      const val = getRowValue(identifier);

      if (val === undefined || val === null || val === '') return 'null';

      if (typeof val === 'boolean') return String(val);
      if (typeof val === 'number') return String(val);

      if (String(val).toLowerCase() === 'true') return 'true';
      if (String(val).toLowerCase() === 'false') return 'false';

      if (!isNaN(Number(val)) && String(val).trim() !== '') {
        return String(Number(val));
      }

      return JSON.stringify(String(val));
    });

    // Replace equality operators for JavaScript execution: == to ===, != to !==
    executable = executable
      .replace(/([^=!])==([^=])/g, '$1===$2')
      .replace(/([^=!])!=([^=])/g, '$1!==$2');
    
    if (executable.startsWith('==')) executable = '=' + executable;
    if (executable.startsWith('!=')) executable = '!' + executable;

    const context = createFormulaContext({
      getGlobalListItems
    });

    // eslint-disable-next-line no-new-func
    const func = new Function(...Object.keys(context), `return ${executable}`);
    const res = func(...Object.values(context));
    return res;
  } catch (err) {
    console.warn('[evaluateListFormula] Evaluation Error:', formula, err);
    return null;
  }
};

export interface GlobalListsSettingsProps {
  /** When true, runs embedded inside Solution Studio without BuilderOverlayShell */
  draftMode?: boolean;
  initialDraft?: {
    id?: string;
    name?: string;
    description?: string;
    columns?: ListColumn[];
    items?: any[];
    options?: string[];
  };
  onDirtyChange?: (dirty: boolean) => void;
  onSaveDraft?: (name: string, content: any, description?: string) => void;
  onOpenStandalone?: () => void;
}

export const GlobalListsSettings: React.FC<GlobalListsSettingsProps> = ({
  draftMode = false,
  initialDraft,
  onDirtyChange,
  onSaveDraft,
  onOpenStandalone,
}) => {
  const { tenant, members = [], setIsBuilderFullscreen } = usePlatform();
  const { isSuperAdmin, currentRoleId } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const listParam = draftMode ? null : (searchParams.get('list') || searchParams.get('listId') || searchParams.get('name'));

  const canManageLists = useMemo(() => {
    if (draftMode) return true;
    const role = (currentRoleId || '').toLowerCase();
    return isSuperAdmin || role === 'admin' || role === 'superadmin' || role === 'tenant_admin' || role === 'owner' || role === '';
  }, [isSuperAdmin, currentRoleId, draftMode]);

  const {
    lists,
    loading: listsLoading,
    createListWithItems,
    saveFullList,
    duplicateList,
    deleteList,
    fetchListDependencies,
    refetch: refetchLists,
  } = useGlobalLists();
  const [selectedListId, setSelectedListId] = useState<string | null>(draftMode ? (initialDraft?.id || 'draft') : null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importModalTargetList, setImportModalTargetList] = useState<GlobalList | null>(null);
  const [inspectedItem, setInspectedItem] = useState<GlobalListItem | null>(null);
  const [newListData, setNewListData] = useState({ name: '', description: '' });
  const [activeMenuColumnId, setActiveMenuColumnId] = useState<string | null>(null);
  const [activeMenuRowId, setActiveMenuRowId] = useState<string | null>(null);
  const [activeEditingCell, setActiveEditingCell] = useState<{ itemId: string, colId: string } | null>(null);
  const [isEditingMetadata, setIsEditingMetadata] = useState(false);
  const [metadataForm, setMetadataForm] = useState({ name: '', description: '' });
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [confirmDeleteColumnId, setConfirmDeleteColumnId] = useState<string | null>(null);
  const [confirmRetireItemId, setConfirmRetireItemId] = useState<string | null>(null);
  const [confirmRegenerateUUIDCol, setConfirmRegenerateUUIDCol] = useState<{ colId: string; prefix?: string; colName: string } | null>(null);
  const [confirmRenumberCol, setConfirmRenumberCol] = useState<{ colId: string; prefix?: string; padding?: number; start?: number; colName: string } | null>(null);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const [rowHeight, setRowHeight] = useState(36);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, type: 'cell' | 'header', itemId?: string, colId?: string, colIndex?: number, rowIndex?: number } | null>(null);
  const [calculatorModalCol, setCalculatorModalCol] = useState<ListColumn | null>(null);

  // Enterprise Studio State: AI Copilot, Where Used, Quick Switcher, Bulk Selection
  const [isAICopilotOpen, setIsAICopilotOpen] = useState(false);
  const [isDependencyDrawerOpen, setIsDependencyDrawerOpen] = useState(false);
  const [dependencies, setDependencies] = useState<ListDependencyItem[]>([]);
  const [isListSwitcherOpen, setIsListSwitcherOpen] = useState(false);
  const listSwitcherRef = useRef<HTMLDivElement>(null);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [deleteImpactWarning, setDeleteImpactWarning] = useState<ListDependencyItem[]>([]);

  // Draft / In-Studio Local State
  const [draftList, setDraftList] = useState<{ id: string; name: string; description: string; isNewDraft: boolean } | null>(null);
  const [localColumns, setLocalColumns] = useState<ListColumn[]>([]);
  const [localConfig, setLocalConfig] = useState<ListConfig>({ governanceMode: 'standard' });
  const [localItems, setLocalItems] = useState<GlobalListItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Phase 2: Effective Dating, History Filters, Column Filters, Group By, Change Note & Schedule Modal
  const [asOfDate, setAsOfDate] = useState<string>('');
  const [showEffectiveCols, setShowEffectiveCols] = useState(false);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | ListLifecycleStatus>('all');
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [isFilterPopoverOpen, setIsFilterPopoverOpen] = useState(false);
  const [groupByColId, setGroupByColId] = useState<string>('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [saveChangeNote, setSaveChangeNote] = useState('');
  const [scheduleTargetItem, setScheduleTargetItem] = useState<GlobalListItem | null>(null);

  // Notify parent Solution Studio when dirty state changes
  useEffect(() => {
    if (draftMode && onDirtyChange) {
      onDirtyChange(isDirty);
    }
  }, [draftMode, isDirty, onDirtyChange]);

  // Hydrate initialDraft when running embedded inside Solution Studio
  useEffect(() => {
    if (!draftMode || !initialDraft) return;
    const cols: ListColumn[] =
      Array.isArray(initialDraft.columns) && initialDraft.columns.length > 0
        ? initialDraft.columns
        : [{ id: 'col_label', name: 'Name', type: 'text', required: true }];
    const primaryColId = cols[0].id;
    let rows: GlobalListItem[] = [];
    if (Array.isArray(initialDraft.items) && initialDraft.items.length > 0) {
      rows = initialDraft.items.map((item: any, idx: number) => ({
        id: item.id || `draft_row_${idx + 1}`,
        list_id: initialDraft.id || 'draft',
        tenant_id: tenant?.id || '',
        data: item.data && typeof item.data === 'object' ? item.data : (item || {}),
        sort_order: typeof item.sort_order === 'number' ? item.sort_order : idx,
        is_active: item.is_active !== false,
        valid_from: item.valid_from || new Date().toISOString(),
        valid_to: item.valid_to || null,
      }));
    } else if (Array.isArray(initialDraft.options) && initialDraft.options.length > 0) {
      rows = initialDraft.options.map((opt: string, idx: number) => ({
        id: `draft_row_${idx + 1}`,
        list_id: initialDraft.id || 'draft',
        tenant_id: tenant?.id || '',
        data: { [primaryColId]: opt },
        sort_order: idx,
        is_active: true,
        valid_from: new Date().toISOString(),
        valid_to: null as string | null,
      }));
    }
    setSelectedListId(initialDraft.id || 'draft');
    setDraftList({
      id: initialDraft.id || 'draft',
      name: initialDraft.name || 'Untitled List',
      description: initialDraft.description || '',
      isNewDraft: false,
    });
    setMetadataForm({
      name: initialDraft.name || 'Untitled List',
      description: initialDraft.description || '',
    });
    setLocalColumns(cols);
    setLocalItems(rows);
    setIsDirty(false);
    setSelectedRowIds(new Set());
  }, [draftMode, initialDraft?.id]);

  // Close Quick Switcher on outside click
  useEffect(() => {
    if (!isListSwitcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (listSwitcherRef.current && !listSwitcherRef.current.contains(e.target as Node)) {
        setIsListSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isListSwitcherOpen]);

  // Load Where Used dependencies when opening a saved list
  useEffect(() => {
    if (draftMode || !selectedListId || selectedListId === 'draft') {
      setDependencies([]);
      return;
    }
    let cancelled = false;
    fetchListDependencies(selectedListId).then((deps) => {
      if (!cancelled) setDependencies(deps);
    });
    return () => { cancelled = true; };
  }, [draftMode, selectedListId, fetchListDependencies]);

  const parsedAsOfDate = useMemo(
    () => (asOfDate ? new Date(`${asOfDate}T23:59:59`) : undefined),
    [asOfDate]
  );

  const {
    list: activeList,
    items: dbItems,
    loading: activeListLoading,
    restoreHistoricalItem,
    scheduleReplacement,
    fetchRowTimeline,
    syncConnector,
  } = useGlobalList(!draftMode && selectedListId && selectedListId !== 'draft' ? selectedListId : null, {
    showAllHistory: showHistory,
    includeScheduled: !showHistory && !parsedAsOfDate,
    referenceDate: parsedAsOfDate,
  });

  // Phase 3: Connector-Synced Lists state
  const [activeConnectors, setActiveConnectors] = useState<Array<{ id: string; displayName: string; connector?: { name?: string; edgeFunctionUrl?: string } }>>([]);
  const [isSyncingConnector, setIsSyncingConnector] = useState(false);

  useEffect(() => {
    if (draftMode || !selectedListId || selectedListId === 'draft' || !tenant?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-tenant-id': tenant.id };
        if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
        const res = await fetch(`${API_BASE_URL}/api/connectors`, { headers });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && Array.isArray(json.active)) {
          setActiveConnectors(json.active);
        }
      } catch {
        // Non-blocking: connector list is optional
      }
    })();
    return () => { cancelled = true; };
  }, [draftMode, selectedListId, tenant?.id]);

  const handleSyncConnector = async () => {
    if (!localConfig.connectorSync?.endpointUrl?.trim()) {
      toast.error('Please enter a Source JSON/CSV Endpoint URL before syncing.');
      return;
    }
    setIsSyncingConnector(true);
    try {
      await syncConnector({
        ...localConfig.connectorSync,
        enabled: true,
      });
    } finally {
      setIsSyncingConnector(false);
    }
  };

  // Resolve human-readable labels for linked_list columns (used by Row Inspector & CSV Export)
  const [linkedListRowsCache, setLinkedListRowsCache] = useState<
    Record<string, { defaultColId?: string; rowsById: Record<string, Record<string, any>> }>
  >({});

  const linkedListIdsKey = useMemo(() => {
    const ids = Array.from(
      new Set(
        localColumns
          .filter((c) => c.type === 'linked_list' && c.linked_list_id)
          .map((c) => c.linked_list_id as string)
      )
    ).sort();
    return ids.join(',');
  }, [localColumns]);

  useEffect(() => {
    if (!linkedListIdsKey || !tenant?.id) return;
    const ids = linkedListIdsKey.split(',').filter(Boolean);
    const missingIds = ids.filter((id) => !linkedListRowsCache[id]);
    if (missingIds.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-tenant-id': tenant.id };
        if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

        const updates: Record<string, { defaultColId?: string; rowsById: Record<string, Record<string, any>> }> = {};
        await Promise.all(
          missingIds.map(async (targetId) => {
            const res = await fetch(`${API_BASE_URL}/api/global-lists/${targetId}`, { headers });
            if (!res.ok) return;
            const json = await res.json();
            const targetList = json.list || json;
            const targetItems: any[] = Array.isArray(json.items) ? json.items : [];
            const defaultColId = targetList?.config?.displayColumnId || targetList?.columns?.[0]?.id;
            const rowsById: Record<string, Record<string, any>> = {};
            for (const item of targetItems) {
              if (item?.id && item?.data) {
                rowsById[item.id] = item.data;
              }
            }
            updates[targetId] = { defaultColId, rowsById };
          })
        );
        if (!cancelled && Object.keys(updates).length > 0) {
          setLinkedListRowsCache((prev) => ({ ...prev, ...updates }));
        }
      } catch {
        // Non-blocking: fallback renders raw ID if target list cannot be fetched
      }
    })();
    return () => { cancelled = true; };
  }, [linkedListIdsKey, tenant?.id]);

  const effectiveGovernanceMode: ListGovernanceMode =
    localConfig.governanceMode || (activeList?.is_system ? 'append_only' : 'standard');
  const isListLocked = effectiveGovernanceMode === 'locked';
  const canEditList = canManageLists && !isListLocked && !asOfDate;

  const [syncedListKey, setSyncedListKey] = useState<string | null>(null);
  const currentListLoadKey = !draftMode && selectedListId && selectedListId !== 'draft'
    ? `${selectedListId}:${showHistory ? 'history' : asOfDate ? `asof:${asOfDate}` : 'live'}`
    : null;
  const isListDataLoading = Boolean(
    currentListLoadKey && (activeListLoading || syncedListKey !== currentListLoadKey)
  );

  const listAIContext = useMemo<StudioAIContextPayload>(() => {
    const activeRows = localItems.filter((r) => computeRowLifecycle(r) === 'active');
    const scheduledRows = localItems.filter((r) => computeRowLifecycle(r) === 'scheduled');
    const archivedRows = localItems.filter((r) => computeRowLifecycle(r) === 'retired');
    return {
      domain: 'list_studio',
      id: draftList?.id || selectedListId || 'draft',
      title: draftList?.name || 'Untitled List',
      status: activeList?.is_system ? `System (${effectiveGovernanceMode})` : (isDirty ? 'Unsaved Changes' : 'Saved'),
      keyAttributes: {
        description: draftList?.description || '',
        governanceMode: effectiveGovernanceMode,
        columnCount: localColumns.length,
        activeRowCount: activeRows.length,
        scheduledRowCount: scheduledRows.length,
        archivedHistoryRowCount: archivedRows.length,
        viewingMode: showHistory ? 'version_history' : asOfDate ? `point_in_time (${asOfDate})` : 'live (active + scheduled)',
        columns: localColumns.map((c) => ({ id: c.id, name: c.name, type: c.type, required: Boolean(c.required), unique: Boolean(c.unique), is_locked: Boolean(c.is_locked) })),
        sampleActiveRows: activeRows.slice(0, 5).map((r) => r.data),
      },
    };
  }, [draftList, selectedListId, activeList?.is_system, effectiveGovernanceMode, isDirty, showHistory, asOfDate, localColumns, localItems]);

  // Cell-level diff map for Version History mode: key = `${itemId}:${colId}` -> previous value string
  const cellDiffMap = useMemo(() => {
    const diffs = new Map<string, string>();
    if (!showHistory) return diffs;
    const byLineage = new Map<string, GlobalListItem[]>();
    for (const item of localItems) {
      const lid = item.lineage_id || item.id;
      const arr = byLineage.get(lid) || [];
      arr.push(item);
      byLineage.set(lid, arr);
    }
    byLineage.forEach((chain) => {
      if (chain.length < 2) return;
      const sorted = [...chain].sort(
        (a, b) => new Date(b.valid_from || 0).getTime() - new Date(a.valid_from || 0).getTime()
      );
      for (let i = 0; i < sorted.length - 1; i++) {
        const newer = sorted[i];
        const older = sorted[i + 1];
        for (const col of localColumns) {
          if (col.type === 'calculation') continue;
          const oldVal = older.data?.[col.id];
          const newVal = newer.data?.[col.id];
          const oldStr = oldVal === null || oldVal === undefined || oldVal === '' ? 'Empty' : String(oldVal);
          const newStr = newVal === null || newVal === undefined || newVal === '' ? 'Empty' : String(newVal);
          if (oldStr !== newStr) {
            diffs.set(`${newer.id}:${col.id}`, oldStr);
          }
        }
      }
    });
    return diffs;
  }, [showHistory, localItems, localColumns]);

  // Listen for unified AI Assistant direct actions ("Apply to List Studio")
  useEffect(() => {
    const handleAiApply = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail || !selectedListId) return;
      if (detail.listId && detail.listId !== selectedListId && detail.listId !== draftList?.id) return;
      if (!canEditList) {
        toast.error('Cannot apply AI changes because this list is locked or read-only.');
        return;
      }

      let nextCols = [...localColumns];
      if (Array.isArray(detail.addColumns) && detail.addColumns.length > 0) {
        for (const col of detail.addColumns) {
          const cid = col.id || `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          if (!nextCols.some((c) => c.id === cid || c.name.toLowerCase() === String(col.name || '').toLowerCase())) {
            nextCols.push({
              id: cid,
              name: col.name || 'New Column',
              type: col.type || 'text',
              required: Boolean(col.required),
              unique: Boolean(col.unique),
              options: Array.isArray(col.options) ? col.options : undefined,
              status_options: Array.isArray(col.status_options) ? col.status_options : undefined,
            });
          }
        }
        setLocalColumns(nextCols);
      }

      if (Array.isArray(detail.addRows) && detail.addRows.length > 0) {
        const baseIdx = localItems.length;
        const added: GlobalListItem[] = detail.addRows.map((rowData: Record<string, any>, idx: number) => {
          const mapped: Record<string, any> = {};
          for (const col of nextCols) {
            if (rowData[col.id] !== undefined) mapped[col.id] = rowData[col.id];
            else if (rowData[col.name] !== undefined) mapped[col.id] = rowData[col.name];
            else mapped[col.id] = col.type === 'boolean' ? false : col.type === 'multi_choice' ? [] : '';
          }
          return {
            id: `ai_row_${Date.now()}_${idx}`,
            list_id: selectedListId,
            tenant_id: tenant?.id || '',
            data: mapped,
            sort_order: baseIdx + idx,
            is_active: true,
            valid_from: new Date().toISOString(),
            valid_to: null as string | null,
          };
        });
        setLocalItems((prev) => [...prev, ...added]);
      }

      if (Array.isArray(detail.updateRows) && detail.updateRows.length > 0) {
        setLocalItems((prev) =>
          prev.map((row) => {
            const patch = detail.updateRows.find((u: any) => u.id === row.id);
            if (!patch || !patch.data) return row;
            return { ...row, data: { ...row.data, ...patch.data } };
          })
        );
      }

      setIsDirty(true);
      toast.success(detail.summary || 'Applied AI changes to Lists Studio (click Save to persist)');
    };

    window.addEventListener('aurora:apply_list_changes', handleAiApply);
    return () => window.removeEventListener('aurora:apply_list_changes', handleAiApply);
  }, [selectedListId, draftList?.id, canEditList, localColumns, localItems.length, tenant?.id]);

  // Compute duplicate cells for columns marked "Unique values only"
  const duplicateCellKeys = useMemo(() => {
    const dupes = new Set<string>();
    const uniqueCols = localColumns.filter((c) => c.unique);
    if (uniqueCols.length === 0) return dupes;
    const activeRows = localItems.filter((r) => r.is_active !== false);
    for (const col of uniqueCols) {
      const seen = new Map<string, string[]>();
      for (const row of activeRows) {
        const raw = row.data?.[col.id];
        if (raw === null || raw === undefined || String(raw).trim() === '') continue;
        const norm = String(raw).trim().toLowerCase();
        const ids = seen.get(norm) || [];
        ids.push(row.id);
        seen.set(norm, ids);
      }
      seen.forEach((ids) => {
        if (ids.length > 1) {
          ids.forEach((id) => dupes.add(`${id}:${col.id}`));
        }
      });
    }
    return dupes;
  }, [localColumns, localItems]);

  const availableFieldsForCalculator = useMemo(() => {
    return localColumns
      .filter(c => c.id !== calculatorModalCol?.id)
      .map(c => ({
        id: c.id,
        name: c.name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        label: c.name,
        type: (c.type === 'calculation' ? 'calculation' : c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : c.type === 'boolean' ? 'boolean' : 'text') as any,
        calculationLogic: c.calculation_formula,
        calculationTriggers: c.calculation_triggers,
      }));
  }, [localColumns, calculatorModalCol]);

  const [, setActiveDragId] = useState<string | null>(null);

  // Sync loaded DB data into local state when opening an existing list
  useEffect(() => {
    if (!draftMode && selectedListId && selectedListId !== 'draft' && activeList && !activeListLoading && activeList.id === selectedListId) {
      setDraftList({
        id: activeList.id,
        name: activeList.name,
        description: activeList.description || '',
        isNewDraft: false
      });
      setMetadataForm({
        name: activeList.name,
        description: activeList.description || ''
      });
      setLocalColumns(activeList.columns || []);
      setLocalConfig(activeList.config || { governanceMode: activeList.is_system ? 'append_only' : 'standard' });
      setLocalItems(dbItems || []);
      setIsDirty(false);
      setSelectedRowIds(new Set());
      setSyncedListKey(`${selectedListId}:${showHistory ? 'history' : asOfDate ? `asof:${asOfDate}` : 'live'}`);
    }
  }, [draftMode, selectedListId, activeList, dbItems, activeListLoading, showHistory, asOfDate]);

  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !canEditList) return;
    const oldIndex = localColumns.findIndex((c) => c.id === active.id);
    const newIndex = localColumns.findIndex((c) => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    setLocalColumns((prev) => arrayMove(prev, oldIndex, newIndex));
    setIsDirty(true);
  };

  const handleGridPaste = (startRowIndex: number, startColIndex: number, rawText: string) => {
    if (!canEditList || showHistory) return false;
    if (!rawText || (!rawText.includes('\t') && !rawText.includes('\n'))) return false;

    const pastedRows = rawText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ''))
      .map((line) => line.split('\t'));

    if (pastedRows.length === 0) return false;

    setLocalItems((prev) => {
      const next = [...prev];
      for (let r = 0; r < pastedRows.length; r++) {
        const targetRowIdx = startRowIndex + r;
        if (targetRowIdx >= next.length) {
          const initialData: Record<string, any> = {};
          localColumns.forEach((col) => {
            initialData[col.id] = col.type === 'boolean' ? false : col.type === 'multi_choice' ? [] : '';
          });
          next.push({
            id: `row_paste_${Date.now()}_${r}`,
            list_id: selectedListId || 'draft',
            tenant_id: tenant?.id || '',
            data: initialData,
            sort_order: targetRowIdx,
            is_active: true,
            valid_from: new Date().toISOString(),
            valid_to: null as string | null,
          });
        }
        const rowObj = { ...next[targetRowIdx], data: { ...(next[targetRowIdx].data || {}) } };
        const cells = pastedRows[r];
        for (let c = 0; c < cells.length; c++) {
          const col = localColumns[startColIndex + c];
          if (!col || col.type === 'calculation') continue;
          if (rowObj.is_system_row && col.id === 'code') continue;
          const cellVal = cells[c].trim();
          if (col.type === 'number' || col.type === 'currency' || col.type === 'percentage') {
            const num = parseFloat(cellVal.replace(/[$,%]/g, ''));
            rowObj.data[col.id] = isNaN(num) ? null : num;
          } else if (col.type === 'boolean') {
            const lc = cellVal.toLowerCase();
            rowObj.data[col.id] = lc === 'true' || lc === 'yes' || lc === '1';
          } else if (col.type === 'multi_choice') {
            rowObj.data[col.id] = cellVal ? cellVal.split(/[,;]/).map((s) => s.trim()).filter(Boolean) : [];
          } else {
            rowObj.data[col.id] = cellVal;
          }
        }
        next[targetRowIdx] = rowObj;
      }
      return next;
    });

    setIsDirty(true);
    const maxCols = Math.max(...pastedRows.map((r) => r.length));
    toast.success(`Pasted ${pastedRows.length} ${pastedRows.length === 1 ? 'row' : 'rows'} × ${maxCols} ${maxCols === 1 ? 'column' : 'columns'}`);
    return true;
  };
  
  useEffect(() => {
    const handleCloseMenu = () => setContextMenu(null);
    const handleContextMenuClose = (e: MouseEvent) => {
      if (!(e.target as HTMLElement)?.closest?.('.context-menu-trigger')) {
        setContextMenu(null);
      }
    };
    window.addEventListener('click', handleCloseMenu);
    window.addEventListener('contextmenu', handleContextMenuClose);
    return () => {
      window.removeEventListener('click', handleCloseMenu);
      window.removeEventListener('contextmenu', handleContextMenuClose);
    };
  }, []);

  const [filterTab, setFilterTab] = useState<'all' | 'custom' | 'system'>('all');

  const filteredLists = useMemo(() => {
    return lists.filter(l => {
      const matchesSearch = l.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            (l.description && l.description.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;
      if (filterTab === 'custom') return !l.is_system;
      if (filterTab === 'system') return Boolean(l.is_system);
      return true;
    });
  }, [lists, searchQuery, filterTab]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 10 } }));
  
  const handleDragStart = (event: DragStartEvent) => setActiveDragId(event.active.id as string);
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || active.id === over.id) return;
    const oldIndex = localItems.findIndex(item => item.id === active.id);
    const newIndex = localItems.findIndex(item => item.id === over.id);
    const nextItems = arrayMove(localItems, oldIndex, newIndex).map((r, i) => ({ ...r, sort_order: i }));
    setLocalItems(nextItems);
    setIsDirty(true);
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListData.name.trim()) return;
    const defaultCols: ListColumn[] = [
      { id: 'col_' + Math.random().toString(36).substr(2, 9), name: 'Title', type: 'text', required: true }
    ];
    setDraftList({
      id: 'draft',
      name: newListData.name.trim(),
      description: newListData.description.trim(),
      isNewDraft: true
    });
    setMetadataForm({
      name: newListData.name.trim(),
      description: newListData.description.trim()
    });
    setLocalColumns(defaultCols);
    setLocalItems([
      {
        id: `draft_row_${Date.now()}`,
        list_id: 'draft',
        tenant_id: tenant?.id || '',
        data: { [defaultCols[0].id]: '' },
        sort_order: 0,
        is_active: true,
        valid_from: new Date().toISOString(),
        valid_to: null
      }
    ]);
    setSelectedListId('draft');
    setIsDirty(true);
    setIsCreatingList(false);
    setNewListData({ name: '', description: '' });
  };

  const handleImportSuccess = (draftData: any) => {
    if (!draftData) return;
    if (draftData.mode === 'create') {
      setDraftList({
        id: 'draft',
        name: draftData.name || 'Imported List',
        description: draftData.description || '',
        isNewDraft: true
      });
      setMetadataForm({
        name: draftData.name || 'Imported List',
        description: draftData.description || ''
      });
      setLocalColumns(draftData.columns);
      setLocalItems(draftData.rows.map((row: any, idx: number) => ({
        id: `draft_row_${idx + 1}`,
        list_id: 'draft',
        tenant_id: tenant?.id || '',
        data: row,
        sort_order: idx,
        is_active: true,
        valid_from: new Date().toISOString(),
        valid_to: null as string | null
      })));
      setSelectedListId('draft');
      setIsDirty(true);
      setIsImportModalOpen(false);
    } else if (draftData.mode === 'append') {
      const startingIdx = localItems.length;
      const newItems: GlobalListItem[] = draftData.rows.map((row: any, idx: number) => ({
        id: `draft_appended_${Date.now()}_${idx}`,
        list_id: selectedListId || 'draft',
        tenant_id: tenant?.id || '',
        data: row,
        sort_order: startingIdx + idx,
        is_active: true,
        valid_from: new Date().toISOString(),
        valid_to: null as string | null
      }));
      setLocalItems(prev => [...prev, ...newItems]);
      setIsDirty(true);
      setIsImportModalOpen(false);
      toast.success(`Loaded ${newItems.length} rows into builder`);
    }
  };

  const [listToDelete, setListToDelete] = useState<any | null>(null);
  const [isDeletingList, setIsDeletingList] = useState(false);

  const handleCreateFromTemplate = (tpl: ListStarterTemplate) => {
    setDraftList({
      id: 'draft',
      name: tpl.name,
      description: tpl.description,
      isNewDraft: true,
    });
    setMetadataForm({
      name: tpl.name,
      description: tpl.description,
    });
    setLocalColumns(tpl.columns.map((c) => ({ ...c })));
    setLocalItems(
      tpl.rows.map((row, idx) => ({
        id: `draft_tpl_${Date.now()}_${idx}`,
        list_id: 'draft',
        tenant_id: tenant?.id || '',
        data: { ...row },
        sort_order: idx,
        is_active: true,
        valid_from: new Date().toISOString(),
        valid_to: null as string | null,
      }))
    );
    setSelectedListId('draft');
    setIsDirty(true);
    setIsCreatingList(false);
    setNewListData({ name: '', description: '' });
  };

  const handleBulkArchiveSelected = () => {
    if (selectedRowIds.size === 0 || !canManageLists) return;
    setLocalItems((prev) => prev.filter((item) => !selectedRowIds.has(item.id)));
    toast.success(`Marked ${selectedRowIds.size} ${selectedRowIds.size === 1 ? 'row' : 'rows'} for archival on save`);
    setSelectedRowIds(new Set());
    setIsDirty(true);
  };

  const handleBulkDuplicateSelected = () => {
    if (selectedRowIds.size === 0 || !canManageLists) return;
    const toClone = localItems.filter((item) => selectedRowIds.has(item.id));
    const clones: GlobalListItem[] = toClone.map((item, idx) => ({
      ...item,
      id: `row_clone_${Date.now()}_${idx}`,
      data: { ...item.data },
      sort_order: localItems.length + idx,
      is_active: true,
      valid_from: new Date().toISOString(),
      valid_to: null as string | null,
    }));
    setLocalItems((prev) => [...prev, ...clones]);
    setSelectedRowIds(new Set());
    setIsDirty(true);
    toast.success(`Duplicated ${clones.length} ${clones.length === 1 ? 'row' : 'rows'}`);
  };

  const handleDeleteClick = (e: React.MouseEvent, list: any) => {
    e.stopPropagation();
    setListToDelete(list);
    setDeleteImpactWarning([]);
    fetchListDependencies(list.id).then((deps) => setDeleteImpactWarning(deps));
  };

  const confirmDeleteListCard = async () => {
    if (!listToDelete) return;
    const list = listToDelete;
    setIsDeletingList(true);
    try {
      const ok = await deleteList(list.id);
      if (ok) {
        toast.success(`"${list.name}" moved to Recycling Bin`);
        if (selectedListId === list.id) {
          setSelectedListId(null);
          setDraftList(null);
          setSearchParams({}, { replace: true });
        }
      }
    } catch (err) {
      toast.error('Failed to delete list');
    } finally {
      setIsDeletingList(false);
      setListToDelete(null);
      setDeleteImpactWarning([]);
    }
  };

  const handleUpdateMetadata = () => {
    setIsEditingMetadata(false);
    if (draftList && (metadataForm.name !== draftList.name || metadataForm.description !== draftList.description)) {
      setDraftList(prev => prev ? { ...prev, name: metadataForm.name, description: metadataForm.description } : null);
      setIsDirty(true);
    }
  };

  const handleResizeColumn = (colId: string, width: number) => {
    setColumnWidths(prev => ({ ...prev, [colId]: Math.max(80, width) }));
  };

  const handleAddColumn = (insertAt?: number) => {
    const newColId = `col_${Date.now()}`;
    const newColName = `Column ${localColumns.length + 1}`;
    const newCol: ListColumn = { id: newColId, name: newColName, type: 'text', required: false, is_custom: true };
    setLocalColumns(prev => {
      const next = [...prev];
      if (insertAt !== undefined) next.splice(insertAt, 0, newCol);
      else next.push(newCol);
      return next;
    });
    setIsDirty(true);
    setActiveMenuColumnId(newColId);
    toast.success('Field added');
  };

  const handleColumnUpdate = (colId: string, updates: Partial<ListColumn>) => {
    setLocalColumns(prev => prev.map(c => c.id === colId ? { ...c, ...updates } : c));
    setIsDirty(true);
  };

  const handleDeleteColumn = () => {
    if (!confirmDeleteColumnId) return;
    const targetCol = localColumns.find((c) => c.id === confirmDeleteColumnId);
    const isTargetLocked = Boolean(
      targetCol?.is_locked || (activeList?.is_system && targetCol && !targetCol.is_custom && !targetCol.id.startsWith('col_'))
    );
    if (isTargetLocked) {
      toast.error('Locked system columns cannot be deleted because they are required by core platform features.');
      setConfirmDeleteColumnId(null);
      return;
    }
    if (localColumns.length <= 1) {
      toast.error('Lists require at least one column');
      setConfirmDeleteColumnId(null);
      return;
    }
    setLocalColumns(prev => prev.filter(c => c.id !== confirmDeleteColumnId));
    setIsDirty(true);
    setConfirmDeleteColumnId(null);
    toast.success('Column deleted');
  };

  const handleRetireItem = () => {
    if (!confirmRetireItemId) return;
    setLocalItems(prev => prev.filter(i => i.id !== confirmRetireItemId));
    setIsDirty(true);
    setConfirmRetireItemId(null);
    toast.success('Record removed');
  };

  const handleCellChange = (item: GlobalListItem, colId: string, value: any) => {
    setLocalItems(prev => prev.map(p => p.id === item.id ? { ...p, data: { ...p.data, [colId]: value } } : p));
    setIsDirty(true);
  };

  const handleBackfillUUID = (colId: string, prefix?: string) => {
    let count = 0;
    setLocalItems(prev => prev.map(item => {
      if (!item.data?.[colId]) {
        count++;
        return { ...item, data: { ...item.data, [colId]: generateUUID(prefix) } };
      }
      return item;
    }));
    setIsDirty(true);
    toast.success(count > 0 ? `Generated UUIDs for ${count} empty records` : 'No empty records found');
  };

  const handleRegenerateAllUUIDs = (colId: string, prefix?: string) => {
    setLocalItems(prev => prev.map(item => ({
      ...item,
      data: { ...item.data, [colId]: generateUUID(prefix) }
    })));
    setIsDirty(true);
    toast.success('All record UUIDs regenerated & overwritten');
  };

  const handleBackfillAutoNumber = (colId: string, prefix: string = 'REC-', padding: number = 4, start: number = 1) => {
    let count = 0;
    setLocalItems(prev => prev.map((item, idx) => {
      if (!item.data?.[colId]) {
        count++;
        return {
          ...item,
          data: {
            ...item.data,
            [colId]: formatAutoNumber(idx, prefix, padding, start)
          }
        };
      }
      return item;
    }));
    setIsDirty(true);
    toast.success(count > 0 ? `Assigned sequence numbers to ${count} empty records` : 'All records already have sequence numbers');
  };

  const handleRenumberAutoNumber = (colId: string, prefix: string = 'REC-', padding: number = 4, start: number = 1) => {
    setLocalItems(prev => prev.map((item, idx) => ({
      ...item,
      data: {
        ...item.data,
        [colId]: formatAutoNumber(idx, prefix, padding, start)
      }
    })));
    setIsDirty(true);
    toast.success('Sequence numbers re-calculated for all records');
  };

  const handleAddRow = (insertAt?: number) => {
    const initialData: Record<string, any> = {};
    const seqIdx = insertAt !== undefined ? insertAt : localItems.length;
    localColumns.forEach(col => {
      if (col.type === 'uuid') {
        initialData[col.id] = generateUUID(col.uuid_prefix);
      } else if (col.type === 'autonumber') {
        initialData[col.id] = formatAutoNumber(
          seqIdx,
          col.autonumber_prefix ?? 'REC-',
          col.autonumber_padding ?? 4,
          col.autonumber_start ?? 1
        );
      } else if (col.type === 'multi_choice') {
        initialData[col.id] = [];
      } else if (col.type === 'boolean') {
        initialData[col.id] = false;
      } else if (col.type === 'number' || col.type === 'currency' || col.type === 'percentage') {
        initialData[col.id] = null;
      } else {
        initialData[col.id] = '';
      }
    });
    const newId = `row_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const newRow: GlobalListItem = {
      id: newId,
      list_id: selectedListId || 'draft',
      tenant_id: tenant?.id || '',
      data: initialData,
      sort_order: seqIdx,
      is_active: true,
      valid_from: new Date().toISOString(),
      valid_to: null
    };
    setLocalItems(prev => {
      const next = [...prev];
      if (insertAt !== undefined) next.splice(insertAt, 0, newRow);
      else next.push(newRow);
      return next.map((r, i) => ({ ...r, sort_order: i }));
    });
    setIsDirty(true);
    if (insertAt === undefined) {
      const nextTotalPages = Math.max(1, Math.ceil((localItems.length + 1) / pageSize));
      setCurrentPage(nextTotalPages);
    }
    if (localColumns.length > 0) {
      setActiveEditingCell({ itemId: newId, colId: localColumns[0].id });
    }
    toast.success('New row added');
  };

  const handleTab = (itemId: string, colId: string, shift: boolean) => {
    if (localColumns.length === 0) return;
    const itemIndex = localItems.findIndex(i => i.id === itemId);
    const colIndex = localColumns.findIndex(c => c.id === colId);
    
    if (!shift) {
      if (colIndex < localColumns.length - 1) {
        setActiveEditingCell({ itemId, colId: localColumns[colIndex + 1].id });
      } else if (itemIndex < localItems.length - 1) {
        setActiveEditingCell({ itemId: localItems[itemIndex + 1].id, colId: localColumns[0].id });
      } else {
        handleAddRow();
      }
    } else {
      if (colIndex > 0) {
        setActiveEditingCell({ itemId, colId: localColumns[colIndex - 1].id });
      } else if (itemIndex > 0) {
        setActiveEditingCell({ itemId: localItems[itemIndex - 1].id, colId: localColumns[localColumns.length - 1].id });
      }
    }
  };

  const handleOpenList = (list: any) => {
    setSelectedListId(list.id);
    setDraftList({
      id: list.id,
      name: list.name,
      description: list.description || '',
      isNewDraft: false
    });
    setMetadataForm({
      name: list.name,
      description: list.description || ''
    });
    setLocalColumns(list.columns || []);
    setIsDirty(false);
    // Keep URL parameter in sync with opened list
    setSearchParams({ list: list.name }, { replace: true });
  };

  // Auto-open list once if requested in URL search params (e.g. ?list=Directory+Industries)
  const lastAutoOpenedParamRef = useRef<string | null>(null);
  useEffect(() => {
    if (!listParam) {
      lastAutoOpenedParamRef.current = null;
      return;
    }
    if (listsLoading || lists.length === 0) return;
    if (lastAutoOpenedParamRef.current === listParam) return;

    const query = listParam.toLowerCase().trim();
    const target = lists.find(
      (l) =>
        l.id.toLowerCase() === query ||
        l.name.toLowerCase() === query ||
        l.name.toLowerCase().includes(query)
    );

    if (target) {
      lastAutoOpenedParamRef.current = listParam;
      if (selectedListId !== target.id) {
        handleOpenList(target);
      }
    }
  }, [listParam, lists, listsLoading]);

  const handleSaveList = async () => {
    if (!canManageLists) {
      toast.error('You have view-only access to Lists.');
      return;
    }
    if (!draftList?.name.trim()) {
      toast.error('Please enter a list name');
      return;
    }
    if (localColumns.length === 0) {
      toast.error('Please add at least one column');
      return;
    }

    // Validate required columns across active rows
    const activeRows = localItems.filter((r) => r.is_active !== false);
    const missingRequired: string[] = [];
    for (let rIdx = 0; rIdx < activeRows.length; rIdx++) {
      const row = activeRows[rIdx];
      for (const col of localColumns) {
        if (!col.required || col.type === 'calculation') continue;
        const val = row.data?.[col.id];
        if (val === null || val === undefined || val === '' || (Array.isArray(val) && val.length === 0)) {
          missingRequired.push(`Row ${rIdx + 1} (${col.name})`);
        }
      }
    }
    if (missingRequired.length > 0) {
      toast.error(`Missing required values: ${missingRequired.slice(0, 3).join(', ')}${missingRequired.length > 3 ? ` (+${missingRequired.length - 3} more)` : ''}`);
      return;
    }

    // Validate unique columns across active rows
    if (duplicateCellKeys.size > 0) {
      toast.error('Duplicate values found in a column set to "Unique values only". Resolve highlighted cells before saving.');
      return;
    }

    // Solution Studio embedded draftMode save
    if (draftMode && onSaveDraft) {
      const primaryColId = localColumns[0]?.id;
      const options = primaryColId
        ? activeRows.map((r) => String(r.data?.[primaryColId] ?? '')).filter(Boolean)
        : [];
      onSaveDraft(
        draftList.name.trim(),
        {
          id: draftList.id,
          name: draftList.name.trim(),
          description: draftList.description.trim() || undefined,
          columns: localColumns,
          items: activeRows.map((r, idx) => ({
            id: r.id,
            data: r.data,
            sort_order: idx,
            is_active: true,
          })),
          options,
        },
        draftList.description.trim() || undefined
      );
      setIsDirty(false);
      return;
    }

    setIsSaving(true);
    try {
      if (draftList.isNewDraft || selectedListId === 'draft') {
        const created = await createListWithItems(
          draftList.name.trim(),
          draftList.description.trim() || undefined,
          localColumns,
          activeRows.map(i => i.data),
          localConfig,
          saveChangeNote.trim() || undefined
        );
        if (created) {
          setSelectedListId(created.id);
          setDraftList({
            id: created.id,
            name: created.name,
            description: created.description || '',
            isNewDraft: false
          });
          setIsDirty(false);
          setSaveChangeNote('');
          setSearchParams({ list: created.name }, { replace: true });
        }
      } else {
        const saved = await saveFullList(
          draftList.id,
          {
            name: draftList.name.trim(),
            description: draftList.description.trim() || undefined,
            columns: localColumns,
            config: localConfig,
          },
          activeRows,
          saveChangeNote.trim() || undefined
        );
        if (saved && !showHistory) {
          setLocalItems(saved.items);
          setLocalConfig(saved.list.config || localConfig);
        }
        setIsDirty(false);
        setSaveChangeNote('');
        toast.success('List saved');
      }
    } catch (err: any) {
      console.error('Save error', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackClick = () => {
    if (draftMode) return;
    if (isDirty && canManageLists) {
      setShowUnsavedConfirm(true);
    } else {
      lastAutoOpenedParamRef.current = listParam || '__closing__';
      setSearchParams({}, { replace: true });
      setSelectedListId(null);
      setDraftList(null);
      setLocalItems([]);
      setLocalColumns([]);
      setIsDirty(false);
      setInspectedItem(null);
      setActiveMenuColumnId(null);
      setActiveEditingCell(null);
      setIsEditingMetadata(false);
      setIsAICopilotOpen(false);
      setIsDependencyDrawerOpen(false);
      setSelectedRowIds(new Set());
      setSyncedListKey(null);
      setIsBuilderFullscreen(false);
    }
  };

  const onHeaderContextMenu = (e: React.MouseEvent, colId: string, index: number) => {
    e.preventDefault();
    if (!canManageLists || showHistory) return;
    setContextMenu({ x: e.clientX, y: e.clientY, type: 'header', colId, colIndex: index });
  };

  const onCellContextMenu = (e: React.MouseEvent, itemId: string, colId: string, rowIndex: number, colIndex: number) => {
    e.preventDefault();
    if (!canManageLists || showHistory) return;
    setContextMenu({ x: e.clientX, y: e.clientY, type: 'cell', itemId, colId, rowIndex, colIndex });
  };

  useEffect(() => {
    if (draftMode) return;
    if (selectedListId) {
      setIsBuilderFullscreen(true);
    } else {
      setIsBuilderFullscreen(false);
    }
    return () => {
      setIsBuilderFullscreen(false);
    };
  }, [draftMode, selectedListId, setIsBuilderFullscreen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && selectedListId) {
        e.preventDefault();
        if (canManageLists && !isSaving && (isDirty || draftList?.isNewDraft)) {
          handleSaveList();
        }
        return;
      }
      if (!draftMode && e.key === 'Escape' && selectedListId) {
        if (!isCreatingList && !listToDelete && !confirmDeleteListId && !confirmDeleteColumnId && !confirmRetireItemId && !contextMenu && !activeEditingCell && !showUnsavedConfirm) {
          handleBackClick();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [draftMode, selectedListId, canManageLists, isSaving, draftList, isCreatingList, listToDelete, confirmDeleteListId, confirmDeleteColumnId, confirmRetireItemId, contextMenu, activeEditingCell, showUnsavedConfirm, isDirty]);

  const [tableSearch, setTableSearch] = useState('');
  const [sortConfig, setSortConfig] = useState<{ colId: string; dir: 'asc' | 'desc' } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [isSchemaOpen, setIsSchemaOpen] = useState(true);
  const [schemaWidth, setSchemaWidth] = useState(268);
  const [isResizingSchema, setIsResizingSchema] = useState(false);

  const startSchemaResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = schemaWidth;
    setIsResizingSchema(true);
    const onMove = (ev: MouseEvent) => {
      setSchemaWidth(Math.min(420, Math.max(220, startWidth + (ev.clientX - startX))));
    };
    const onUp = () => {
      setIsResizingSchema(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleToggleSort = (colId: string) => {
    setSortConfig((prev) => {
      if (!prev || prev.colId !== colId) return { colId, dir: 'asc' };
      if (prev.dir === 'asc') return { colId, dir: 'desc' };
      return null;
    });
  };

  const handleExportCsv = () => {
    if (!localColumns.length) return;
    const escapeCsv = (val: any) => {
      let s = val === null || val === undefined ? '' : Array.isArray(val) ? val.join('; ') : String(val);
      // Neutralize spreadsheet formula injection
      if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`;
      }
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = localColumns.map((c) => escapeCsv(c.name)).join(',');
    const rows = displayLocalItems.map((item) =>
      localColumns.map((c) => escapeCsv(item.data?.[c.id])).join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draftList?.name || 'list').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${displayLocalItems.length} rows to CSV`);
  };

  const displayLocalItems = useMemo(() => {
    let items = localItems;

    // History lifecycle status filter
    if (showHistory && historyStatusFilter !== 'all') {
      items = items.filter((item) => computeRowLifecycle(item) === historyStatusFilter);
    }

    // Column-level filter pills (Choice / Status Pill / Boolean)
    const activeColFilters = Object.entries(columnFilters).filter(([, val]) => val !== '');
    if (activeColFilters.length > 0) {
      items = items.filter((item) =>
        activeColFilters.every(([colId, filterVal]) => {
          const raw = item.data?.[colId];
          if (filterVal === 'true' || filterVal === 'false') {
            return String(Boolean(raw)) === filterVal;
          }
          if (Array.isArray(raw)) return raw.includes(filterVal);
          return String(raw ?? '') === filterVal;
        })
      );
    }

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      items = items.filter(item => {
        const storedMatch = Object.values(item.data || {}).some(val => {
          if (val === null || val === undefined) return false;
          if (Array.isArray(val)) return val.some(v => String(v).toLowerCase().includes(q));
          return String(val).toLowerCase().includes(q);
        });
        if (storedMatch) return true;
        return localColumns.some(col => {
          if (col.type === 'calculation' && col.calculation_formula) {
            const calcVal = evaluateListFormula(col.calculation_formula, item.data || {}, localColumns);
            return calcVal !== null && calcVal !== undefined && String(calcVal).toLowerCase().includes(q);
          }
          if (col.type === 'user') {
            const userVal = item.data?.[col.id];
            const member = members.find((m: any) => m.id === userVal || m.email === userVal);
            if (member) {
              const fullName = `${member.firstName || ''} ${member.familyName || ''} ${member.email || ''}`.toLowerCase();
              return fullName.includes(q);
            }
          }
          return false;
        });
      });
    }

    if (sortConfig) {
      const { colId, dir } = sortConfig;
      items = [...items].sort((a, b) => {
        const va = a.data?.[colId] ?? '';
        const vb = b.data?.[colId] ?? '';
        const na = Number(va);
        const nb = Number(vb);
        let cmp = 0;
        if (va !== '' && vb !== '' && !isNaN(na) && !isNaN(nb)) {
          cmp = na - nb;
        } else {
          cmp = String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' });
        }
        return dir === 'asc' ? cmp : -cmp;
      });
    }

    return items;
  }, [localItems, localColumns, tableSearch, members, sortConfig, showHistory, historyStatusFilter, columnFilters]);

  const totalPages = Math.max(1, Math.ceil(displayLocalItems.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageOffset = (safePage - 1) * pageSize;
  const paginatedItems = useMemo(
    () => displayLocalItems.slice(pageOffset, pageOffset + pageSize),
    [displayLocalItems, pageOffset, pageSize]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [tableSearch, sortConfig, selectedListId, showHistory, pageSize]);

  const renderCellContent = (column: ListColumn, value: any, rowData?: Record<string, any>) => {
    if (column.type === 'calculation') {
      const calculatedValue = rowData ? evaluateListFormula(column.calculation_formula, rowData, localColumns) : value;
      if (calculatedValue === null || calculatedValue === undefined || calculatedValue === '') return '-';
      if (column.calculation_show_as_currency) {
        const num = Number(calculatedValue);
        const sym = column.calculation_currency_symbol || '$';
        return isNaN(num) ? `${sym}${calculatedValue}` : `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      return typeof calculatedValue === 'number' ? calculatedValue.toLocaleString() : String(calculatedValue);
    }
    if (column.type === 'currency') {
      if (value === null || value === undefined || value === '') return '-';
      const num = Number(value);
      const sym = column.currency_symbol || '$';
      return isNaN(num) ? `${sym}${value}` : `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (column.type === 'percentage') {
      if (value === null || value === undefined || value === '') return '-';
      return `${value}%`;
    }
    if (column.type === 'uuid') {
      return value || '-';
    }
    if (column.type === 'autonumber') {
      return value || '-';
    }
    if (column.type === 'multi_choice') {
      if (!Array.isArray(value) || value.length === 0) return '-';
      return value.join(', ');
    }
    if (column.type === 'status_pill') {
      return value || '-';
    }
    if (column.type === 'user') {
      if (!value) return '-';
      const member = members.find((m: any) => m.id === value || m.email === value);
      return member ? `${member.firstName || ''} ${member.familyName || ''}`.trim() || member.email : String(value);
    }
    if (column.type === 'linked_list') {
      if (!value) return '-';
      const targetId = column.linked_list_id;
      const cacheEntry = targetId ? linkedListRowsCache[targetId] : undefined;
      const linkedData = cacheEntry?.rowsById?.[String(value)];
      if (linkedData) {
        const displayCol = column.linked_display_column_id || cacheEntry?.defaultColId;
        if (displayCol && linkedData[displayCol] !== undefined && linkedData[displayCol] !== null && String(linkedData[displayCol]).trim() !== '') {
          return String(linkedData[displayCol]);
        }
        const firstVal = Object.values(linkedData).find((v) => v !== null && v !== undefined && String(v).trim() !== '');
        if (firstVal !== undefined) return String(firstVal);
      }
      return String(value);
    }
    if (value === undefined || value === null) return '';
    if (column.type === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
  };

  const listLifecycle = useStudioLifecycle({
    studioType: 'list',
    artifactId: selectedListId || null,
    artifactName: draftList?.name || 'Untitled List',
    isDirty,
    readOnly: draftMode || !canManageLists,
    getSnapshot: () => draftList,
    onApplySnapshot: (snap: any) => {
      if (snap) setDraftList(snap);
    },
    onPersistDraft: async () => {
      await handleSaveList();
    },
  });

  // Full Screen / Embedded Lists Studio
  if (selectedListId) {
    const studioContent = (
      <div className="w-full h-full bg-zinc-50 dark:bg-zinc-950 flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100">
        {/* Unified Google-Style 48px Studio Top Bar (Exact Module Studio Pattern) */}
        <BuilderTopBar
          compact={draftMode}
          builderName={draftMode ? '' : 'Lists Studio'}
          builderIcon={ListTodo}
          lifecycle={draftMode ? undefined : listLifecycle}
          titleNode={
            <div className="relative flex items-center gap-1 min-w-0" ref={listSwitcherRef}>
              <button
                type="button"
                onClick={() => canManageLists && setIsEditingMetadata(true)}
                disabled={!canManageLists}
                className={cn(
                  "group/title inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg border border-transparent transition-colors min-w-0 max-w-[200px] sm:max-w-[260px]",
                  canManageLists
                    ? "cursor-pointer hover:border-zinc-200 dark:hover:border-zinc-700/80 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80"
                    : "cursor-default"
                )}
                title={
                  canManageLists
                    ? draftList?.description?.trim()
                      ? `${draftList?.name || 'Untitled List'} — ${draftList.description.trim()} (Click to edit details)`
                      : 'Click to edit list name & description'
                    : draftList?.description || undefined
                }
              >
                <span className="text-sm font-semibold text-zinc-900 dark:text-white tracking-tight truncate">
                  {draftList?.name || 'Untitled List'}
                </span>
                {canManageLists && (
                  <Edit2 size={12} className="text-zinc-400 opacity-50 group-hover/title:opacity-100 group-hover/title:text-indigo-600 dark:group-hover/title:text-indigo-400 transition-all shrink-0" />
                )}
              </button>

              <StudioArtifactDetailsModal
                isOpen={isEditingMetadata && canManageLists}
                mode="edit"
                artifactType="List"
                icon={ListTodo}
                name={draftList?.name || metadataForm.name || ''}
                description={draftList?.description || metadataForm.description || ''}
                onConfirm={({ name: nextName, description: nextDesc }) => {
                  setMetadataForm({ name: nextName, description: nextDesc });
                  setDraftList((prev) =>
                    prev ? { ...prev, name: nextName, description: nextDesc } : null
                  );
                  setIsDirty(true);
                  setIsEditingMetadata(false);
                }}
                onCancel={() => setIsEditingMetadata(false)}
              />

              {!draftMode && lists.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsListSwitcherOpen((v) => !v)}
                    title="Switch list"
                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronDown size={13} className={cn('transition-transform', isListSwitcherOpen && 'rotate-180')} />
                  </button>
                  {isListSwitcherOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl py-1.5 z-50">
                      <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Switch List ({lists.length})
                      </div>
                      <div className="max-h-64 overflow-y-auto custom-scrollbar">
                        {lists.map((l) => {
                          const isCurrent = l.id === selectedListId;
                          return (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => {
                                setIsListSwitcherOpen(false);
                                if (!isCurrent) handleOpenList(l);
                              }}
                              className={cn(
                                'w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer',
                                isCurrent
                                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              )}
                            >
                              <span className="truncate">{l.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {l.is_system && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400">
                                    System
                                  </span>
                                )}
                                {isCurrent && <Check size={12} className="text-indigo-600 dark:text-indigo-400" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          }
          isDirty={isDirty && canManageLists}
          leftExtra={
            <div className="flex items-center gap-1.5 shrink-0">
              {activeList?.is_system && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 shrink-0">
                  <Shield size={10} /> System · {effectiveGovernanceMode === 'locked' ? 'Locked' : 'Append-only'}
                </span>
              )}
              {!activeList?.is_system && effectiveGovernanceMode !== 'standard' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 shrink-0">
                  <Lock size={10} /> {effectiveGovernanceMode === 'locked' ? 'Locked' : 'Append-only'}
                </span>
              )}
              {!canManageLists && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                  <Lock size={10} /> View only
                </span>
              )}
            </div>
          }
          right={
            <>
              {!draftMode && !draftList?.isNewDraft && selectedListId !== 'draft' && (
                <>
                  {localConfig.connectorSync?.enabled && canManageLists && (
                    <button
                      type="button"
                      onClick={handleSyncConnector}
                      disabled={isSyncingConnector || showHistory}
                      className="h-8 px-2.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title={localConfig.connectorSync.lastSyncedAt ? `Last synced ${new Date(localConfig.connectorSync.lastSyncedAt).toLocaleString()}` : 'Sync rows from connected source'}
                    >
                      <RefreshCw size={13} className={cn(isSyncingConnector && 'animate-spin')} />
                      <span className="hidden md:inline">{isSyncingConnector ? 'Syncing...' : 'Sync'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowHistory(!showHistory)}
                    className={cn(
                      "h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors border cursor-pointer",
                      showHistory
                        ? "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400"
                        : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                    )}
                    title="View change history"
                  >
                    <History size={13} />
                    <span className="hidden md:inline">History</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDependencyDrawerOpen(true)}
                    className="h-8 px-2.5 bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                    title="See which Modules, Forms, and registries use this list"
                  >
                    <Layers size={13} className="text-indigo-500" />
                    <span className="hidden lg:inline">Where Used</span>
                    {dependencies.length > 0 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                        {dependencies.length}
                      </span>
                    )}
                  </button>
                </>
              )}

              {canManageLists && (
                <button
                  type="button"
                  onClick={() => {
                    setImportModalTargetList({
                      id: draftList?.id || 'draft',
                      tenant_id: tenant?.id || '',
                      name: draftList?.name || 'Untitled List',
                      description: draftList?.description || null,
                      columns: localColumns,
                      created_at: new Date().toISOString(),
                    });
                    setIsImportModalOpen(true);
                  }}
                  disabled={showHistory}
                  className="h-8 px-2.5 bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  title="Import rows from CSV or spreadsheet"
                >
                  <FileSpreadsheet size={13} className="text-indigo-500" />
                  <span className="hidden md:inline">Import</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={localColumns.length === 0}
                className="h-8 px-2.5 bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                title="Export visible rows to CSV"
              >
                <Download size={13} className="text-zinc-500 dark:text-zinc-400" />
                <span className="hidden xl:inline">Export</span>
              </button>

              {!draftMode && (
                <button
                  type="button"
                  onClick={() => setIsAICopilotOpen((v) => !v)}
                  className={cn(
                    "h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors border cursor-pointer",
                    isAICopilotOpen
                      ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  )}
                  title="Toggle Aurora AI Assistant"
                >
                  <Sparkles size={13} className="text-indigo-500" />
                  <span className="hidden md:inline">AI</span>
                </button>
              )}

              {draftMode && onOpenStandalone && (
                <button
                  type="button"
                  onClick={onOpenStandalone}
                  className="h-8 px-2.5 bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Open Lists Studio"
                >
                  <ExternalLink size={12} />
                  <span className="hidden sm:inline">Lists Studio</span>
                </button>
              )}

              {!draftMode && canManageLists && !draftList?.isNewDraft && selectedListId !== 'draft' && !activeList?.is_system && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteListId(selectedListId)}
                  className="p-1.5 text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                  title="Delete List"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </>
          }
          onSave={canManageLists ? handleSaveList : undefined}
          isSaving={isSaving}
          saveDisabled={isSaving || (!isDirty && !draftList?.isNewDraft)}
          saveTitle="Save changes (Ctrl/Cmd + S)"
          onClose={draftMode ? undefined : handleBackClick}
          closeTitle="Close (Esc)"
        />

        {/* Main Studio Canvas (Collapsible Resizable Schema Panel + Dotted Data Sheet Canvas) */}
        <div
          className={cn(
            "flex-1 flex flex-row min-h-0 relative z-10 overflow-hidden bg-zinc-100/70 dark:bg-zinc-950",
            isResizingSchema && "select-none cursor-col-resize"
          )}
        >
          {/* Left Panel: Collapsible Resizable Schema & List Settings */}
          <AnimatePresence initial={false}>
            {isSchemaOpen && (
              <motion.aside
                key="list-schema-panel"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: schemaWidth, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={
                  isResizingSchema
                    ? { duration: 0 }
                    : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                }
                className="h-full shrink-0 overflow-hidden relative bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800"
              >
                <div className="h-full flex flex-col min-h-0" style={{ width: schemaWidth }}>
                  {/* Aligned 44px (h-11) List Structure Panel Header */}
                  <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Columns size={14} className="text-indigo-500 shrink-0" />
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        List Structure
                      </span>
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                        {localColumns.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSchemaOpen(false)}
                      className="h-7 w-7 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                      title="Collapse Schema Panel"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  {/* Schema Panel Body */}
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-5 custom-scrollbar">
                    {/* List Description */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={metadataForm.description}
                        onChange={(e) => {
                          const nextDesc = e.target.value;
                          setMetadataForm((prev) => ({ ...prev, description: nextDesc }));
                          setDraftList((prev) => (prev ? { ...prev, description: nextDesc } : null));
                          setIsDirty(true);
                        }}
                        placeholder="Describe what this list stores..."
                        className="w-full px-2.5 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 outline-none focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-none transition-all"
                      />
                    </div>

                    {/* Quick Summary Stats */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] font-medium text-zinc-400 block">Rows</span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {localItems.length}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] font-medium text-zinc-400 block">Columns</span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {localColumns.length}
                        </span>
                      </div>
                    </div>

                    {/* Columns List */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          Columns
                        </span>
                        {canManageLists && (
                          <button
                            type="button"
                            onClick={() => handleAddColumn()}
                            disabled={showHistory}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-40"
                          >
                            <Plus size={11} />
                            <span>Add Column</span>
                          </button>
                        )}
                      </div>

                      {/* Sortable Columns List (Drag to Reorder) */}
                      <DndContext sensors={sensors} collisionDetection={rectIntersection} onDragEnd={handleColumnDragEnd}>
                        <SortableContext items={localColumns.map((c) => c.id)} strategy={verticalListSortingStrategy} disabled={!canEditList || showHistory}>
                          <div className="space-y-1">
                            {localColumns.map((col) => (
                              <SortableSidebarColumn
                                key={col.id}
                                column={col}
                                isActive={activeMenuColumnId === col.id}
                                isLocked={Boolean(col.is_locked || (activeList?.is_system && !col.is_custom && !col.id.startsWith('col_')))}
                                canDrag={canEditList && !showHistory}
                                onClick={() => setActiveMenuColumnId(activeMenuColumnId === col.id ? null : col.id)}
                              />
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                    </div>

                    {/* Dropdown Display & Cascading Settings */}
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 block">
                        Dropdown Display
                      </span>
                      <div className="space-y-2">
                        <div>
                          <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                            Primary Label Column
                          </label>
                          <select
                            value={localConfig.displayColumnId || localColumns[0]?.id || ''}
                            disabled={!canEditList}
                            onChange={(e) => {
                              setLocalConfig((prev) => ({ ...prev, displayColumnId: e.target.value || undefined }));
                              setIsDirty(true);
                            }}
                            className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                          >
                            {localColumns.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                            Secondary Subtitle (optional)
                          </label>
                          <select
                            value={localConfig.subtitleColumnId || ''}
                            disabled={!canEditList}
                            onChange={(e) => {
                              setLocalConfig((prev) => ({ ...prev, subtitleColumnId: e.target.value || undefined }));
                              setIsDirty(true);
                            }}
                            className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                          >
                            <option value="">None</option>
                            {localColumns.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                            Default Row (optional)
                          </label>
                          <select
                            value={localConfig.defaultItemId || ''}
                            disabled={!canEditList}
                            onChange={(e) => {
                              setLocalConfig((prev) => ({ ...prev, defaultItemId: e.target.value || undefined }));
                              setIsDirty(true);
                            }}
                            className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                          >
                            <option value="">No default</option>
                            {localItems
                              .filter((r) => computeRowLifecycle(r) === 'active')
                              .slice(0, 100)
                              .map((r) => {
                                const dispId = localConfig.displayColumnId || localColumns[0]?.id;
                                const label = dispId ? String(r.data?.[dispId] || r.id) : r.id;
                                return (
                                  <option key={r.id} value={r.id}>{label}</option>
                                );
                              })}
                          </select>
                        </div>

                        {lists.length > 1 && (
                          <div>
                            <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                              Parent List (Cascading)
                            </label>
                            <select
                              value={localConfig.parentListId || ''}
                              disabled={!canEditList}
                              onChange={(e) => {
                                setLocalConfig((prev) => ({ ...prev, parentListId: e.target.value || undefined }));
                                setIsDirty(true);
                              }}
                              className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                            >
                              <option value="">None (Independent)</option>
                              {lists
                                .filter((l) => l.id !== selectedListId)
                                .map((l) => (
                                  <option key={l.id} value={l.id}>{l.name}</option>
                                ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Governance & System Protection */}
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <Shield size={12} className="text-indigo-500" />
                        Governance
                      </span>
                      <div>
                        <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                          Edit Policy
                        </label>
                        <select
                          value={effectiveGovernanceMode}
                          disabled={!canManageLists || Boolean(activeList?.is_system)}
                          onChange={(e) => {
                            setLocalConfig((prev) => ({ ...prev, governanceMode: e.target.value as ListGovernanceMode }));
                            setIsDirty(true);
                          }}
                          className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                        >
                          <option value="standard">Standard (Full edit)</option>
                          <option value="append_only">Append-only (Protect core rows)</option>
                          <option value="locked">Locked (Read-only)</option>
                        </select>
                        {activeList?.is_system && (
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                            Core system columns and machine codes are locked. You can freely add custom rows and extension columns.
                          </p>
                        )}
                      </div>

                      {activeList?.is_system && canManageLists && (
                        <label className="flex items-start gap-2 text-[11px] text-zinc-600 dark:text-zinc-400 cursor-pointer pt-0.5">
                          <input
                            type="checkbox"
                            checked={Boolean(localConfig.allowRetireSystemRows)}
                            onChange={(e) => {
                              setLocalConfig((prev) => ({ ...prev, allowRetireSystemRows: e.target.checked }));
                              setIsDirty(true);
                            }}
                            className="mt-0.5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Allow hiding seeded rows from new dropdowns (preserves history)</span>
                        </label>
                      )}
                    </div>

                    {/* Connector-Synced List Configuration */}
                    {!draftMode && !draftList?.isNewDraft && (
                      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                            <Plug size={12} className="text-indigo-500" />
                            <span>Connector Sync</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!canManageLists}
                              checked={Boolean(localConfig.connectorSync?.enabled)}
                              onChange={(e) => {
                                const enabled = e.target.checked;
                                setLocalConfig((prev) => ({
                                  ...prev,
                                  connectorSync: {
                                    ...(prev.connectorSync || { schedule: 'manual' }),
                                    enabled,
                                  },
                                }));
                                setIsDirty(true);
                              }}
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Enabled</span>
                          </label>
                        </div>

                        {localConfig.connectorSync?.enabled && (
                          <div className="space-y-2.5 p-2.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                            <div>
                              <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                                Connector (optional)
                              </label>
                              <select
                                disabled={!canManageLists}
                                value={localConfig.connectorSync.tenantConnectorId || ''}
                                onChange={(e) => {
                                  const selected = activeConnectors.find((c) => c.id === e.target.value);
                                  setLocalConfig((prev) => ({
                                    ...prev,
                                    connectorSync: {
                                      ...(prev.connectorSync || { enabled: true, schedule: 'manual' }),
                                      tenantConnectorId: e.target.value || undefined,
                                      connectorName: selected?.displayName || selected?.connector?.name || undefined,
                                      endpointUrl: prev.connectorSync?.endpointUrl || selected?.connector?.edgeFunctionUrl || '',
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                className="w-full h-8 px-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 disabled:opacity-60"
                              >
                                <option value="">Direct JSON / CSV Feed URL</option>
                                {activeConnectors.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.displayName || c.connector?.name || c.id}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                                Source JSON / CSV Endpoint URL
                              </label>
                              <input
                                type="url"
                                disabled={!canManageLists}
                                value={localConfig.connectorSync.endpointUrl || ''}
                                onChange={(e) => {
                                  setLocalConfig((prev) => ({
                                    ...prev,
                                    connectorSync: {
                                      ...(prev.connectorSync || { enabled: true, schedule: 'manual' }),
                                      endpointUrl: e.target.value,
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                placeholder="https://api.example.com/tax-rates.json"
                                className="w-full h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                                  External Key Field
                                </label>
                                <input
                                  type="text"
                                  disabled={!canManageLists}
                                  value={localConfig.connectorSync.externalIdField || ''}
                                  onChange={(e) => {
                                    setLocalConfig((prev) => ({
                                      ...prev,
                                      connectorSync: {
                                        ...(prev.connectorSync || { enabled: true, schedule: 'manual' }),
                                        externalIdField: e.target.value,
                                      },
                                    }));
                                    setIsDirty(true);
                                  }}
                                  placeholder="e.g. code or id"
                                  className="w-full h-8 px-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                                  Schedule
                                </label>
                                <select
                                  disabled={!canManageLists}
                                  value={localConfig.connectorSync.schedule || 'manual'}
                                  onChange={(e) => {
                                    setLocalConfig((prev) => ({
                                      ...prev,
                                      connectorSync: {
                                        ...(prev.connectorSync || { enabled: true }),
                                        schedule: e.target.value as any,
                                      },
                                    }));
                                    setIsDirty(true);
                                  }}
                                  className="w-full h-8 px-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
                                >
                                  <option value="manual">Manual</option>
                                  <option value="hourly">Hourly</option>
                                  <option value="daily">Daily</option>
                                  <option value="weekly">Weekly</option>
                                </select>
                              </div>
                            </div>

                            {localConfig.connectorSync.lastSyncedAt && (
                              <div className={cn(
                                "text-[10px] px-2 py-1.5 rounded-lg border leading-snug",
                                localConfig.connectorSync.lastSyncStatus === 'error'
                                  ? "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300"
                                  : "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                              )}>
                                <div className="font-semibold">
                                  Last sync: {new Date(localConfig.connectorSync.lastSyncedAt).toLocaleString()}
                                </div>
                                {localConfig.connectorSync.lastSyncMessage && (
                                  <div className="opacity-85 mt-0.5">{localConfig.connectorSync.lastSyncMessage}</div>
                                )}
                              </div>
                            )}

                            {canManageLists && (
                              <button
                                type="button"
                                onClick={handleSyncConnector}
                                disabled={isSyncingConnector || !localConfig.connectorSync.endpointUrl?.trim()}
                                className="w-full h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <RefreshCw size={12} className={cn(isSyncingConnector && 'animate-spin')} />
                                <span>{isSyncingConnector ? 'Syncing Source...' : 'Sync Now'}</span>
                              </button>
                            )}

                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                              Synced columns stay locked. Any local custom columns you add are preserved across syncs.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Optional Audit Save Note when dirty */}
                    {isDirty && canEditList && !draftMode && (
                      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                        <label className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 block">
                          Change Note (saved to History)
                        </label>
                        <input
                          type="text"
                          value={saveChangeNote}
                          onChange={(e) => setSaveChangeNote(e.target.value)}
                          placeholder="e.g. Updated FY27 codes..."
                          className="w-full h-8 px-2.5 text-xs rounded-lg bg-indigo-50/40 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Right-edge resize handle */}
                <div
                  onMouseDown={startSchemaResize}
                  title="Drag to resize Schema panel"
                  className={cn(
                    "absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize z-20 transition-colors",
                    isResizingSchema ? "bg-indigo-500/70" : "hover:bg-indigo-500/40"
                  )}
                />
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Center Canvas: Aligned Sub-Toolbar + Dotted Canvas with Framed Sheet */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10 bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px]">
            {/* Aligned 44px (h-11) Table Sub-Toolbar */}
            <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
              {/* Left: Schema Toggle · Search · Density Pills */}
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSchemaOpen((v) => !v)}
                  className={cn(
                    "h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
                    isSchemaOpen
                      ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  )}
                  title={isSchemaOpen ? 'Hide List Structure Panel' : 'Show List Structure Panel'}
                >
                  <PanelLeft size={13} />
                  <span className="hidden sm:inline">Structure</span>
                </button>

                <div className="relative w-44 sm:w-56">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Filter rows..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-7 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                  {tableSearch && (
                    <button
                      type="button"
                      onClick={() => setTableSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Compact Density Segmented Control */}
                <div className="hidden lg:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg shrink-0">
                  {[
                    { label: 'Compact', height: 36 },
                    { label: 'Default', height: 44 },
                    { label: 'Tall', height: 56 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setRowHeight(opt.height)}
                      className={cn(
                        "px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                        rowHeight === opt.height
                          ? "bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Filter Pills Dropdown (Choice / Status Pill / Yes-No) */}
                {localColumns.some((c) => c.type === 'choice' || c.type === 'status_pill' || c.type === 'boolean') && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsFilterPopoverOpen((v) => !v)}
                      className={cn(
                        "h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
                        Object.values(columnFilters).some(Boolean)
                          ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                          : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      )}
                      title="Filter rows by column values"
                    >
                      <Filter size={12} />
                      <span className="hidden xl:inline">Filter</span>
                      {Object.values(columnFilters).filter(Boolean).length > 0 && (
                        <span className="text-[10px] font-bold px-1 rounded-full bg-indigo-600 text-white">
                          {Object.values(columnFilters).filter(Boolean).length}
                        </span>
                      )}
                    </button>
                    {isFilterPopoverOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl p-3 space-y-2.5 z-50">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">Column Filters</span>
                          {Object.values(columnFilters).some(Boolean) && (
                            <button
                              type="button"
                              onClick={() => setColumnFilters({})}
                              className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              Clear all
                            </button>
                          )}
                        </div>
                        {localColumns
                          .filter((c) => c.type === 'choice' || c.type === 'status_pill' || c.type === 'boolean')
                          .map((c) => (
                            <div key={c.id} className="space-y-1">
                              <label className="text-[10px] font-medium text-zinc-500 block">{c.name}</label>
                              <select
                                value={columnFilters[c.id] || ''}
                                onChange={(e) => setColumnFilters((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                className="w-full h-7 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
                              >
                                <option value="">All</option>
                                {c.type === 'boolean' ? (
                                  <>
                                    <option value="true">Yes</option>
                                    <option value="false">No</option>
                                  </>
                                ) : (
                                  (c.type === 'status_pill'
                                    ? (c.status_options || []).map((s) => s.label)
                                    : c.options || []
                                  ).map((opt) => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))
                                )}
                              </select>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Group By Selector */}
                {localColumns.some((c) => c.type === 'choice' || c.type === 'status_pill' || c.type === 'boolean') && (
                  <select
                    value={groupByColId}
                    onChange={(e) => {
                      setGroupByColId(e.target.value);
                      setCollapsedGroups(new Set());
                    }}
                    title="Group rows by column"
                    className="hidden xl:block h-8 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">Group: None</option>
                    {localColumns
                      .filter((c) => c.type === 'choice' || c.type === 'status_pill' || c.type === 'boolean')
                      .map((c) => (
                        <option key={c.id} value={c.id}>Group: {c.name}</option>
                      ))}
                  </select>
                )}

                {/* Effective Dates Column Toggle & View As Of Date Picker */}
                {!draftMode && selectedListId !== 'draft' && (
                  <div className="hidden 2xl:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowEffectiveCols((v) => !v)}
                      className={cn(
                        "h-8 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer",
                        showEffectiveCols
                          ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
                          : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      )}
                      title="Show Active From / Active To columns"
                    >
                      <CalendarClock size={12} />
                      <span>Dates</span>
                    </button>
                    {!showHistory && (
                      <div className="w-36">
                        <DatePicker
                          value={asOfDate}
                          onChange={(val) => setAsOfDate(val)}
                          placeholder="As of date..."
                          className="[&>div]:h-8 [&>div]:py-1 [&>div]:px-2.5 [&>div]:rounded-lg [&>div]:text-[11px]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {sortConfig && (
                  <button
                    type="button"
                    onClick={() => setSortConfig(null)}
                    className="hidden xl:inline-flex items-center gap-1 h-7 px-2 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
                    title="Click to clear sort"
                  >
                    <span>
                      Sorted: {localColumns.find((c) => c.id === sortConfig.colId)?.name} ({sortConfig.dir})
                    </span>
                    <X size={11} />
                  </button>
                )}
              </div>

              {/* Right: Count · Bulk Actions · History Badge · Add Column · Add Row */}
              <div className="flex items-center gap-2 shrink-0">
                {selectedRowIds.size > 0 && canManageLists && !showHistory ? (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30">
                    <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 px-1">
                      {selectedRowIds.size} selected
                    </span>
                    <button
                      type="button"
                      onClick={handleBulkDuplicateSelected}
                      className="h-6 px-2 rounded-md bg-white dark:bg-zinc-900 border border-indigo-200/80 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60 dark:hover:bg-indigo-500/20 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy size={11} /> Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkArchiveSelected}
                      className="h-6 px-2 rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Archive size={11} /> Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRowIds(new Set())}
                      className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      title="Clear selection"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <span className="hidden xl:inline text-xs text-zinc-500 dark:text-zinc-400">
                    {localItems.length} {localItems.length === 1 ? 'row' : 'rows'}
                    {tableSearch && ` · ${displayLocalItems.length} matching`}
                  </span>
                )}

                {showHistory && (
                  <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg shrink-0">
                    {(['all', 'active', 'scheduled', 'retired'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setHistoryStatusFilter(st)}
                        className={cn(
                          "px-2 py-1 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer",
                          historyStatusFilter === st
                            ? "bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                            : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                        )}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}

                {canEditList && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAddColumn()}
                      disabled={showHistory}
                      className="h-8 px-2.5 bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Columns size={13} className="text-indigo-500" />
                      <span className="hidden md:inline">Add Column</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAddRow()}
                      disabled={showHistory}
                      className="h-8 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Plus size={13} />
                      <span>Add Row</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Point-in-Time Preview Banner */}
            {asOfDate && !showHistory && (
              <div className="px-4 py-2 bg-indigo-50 dark:bg-indigo-500/15 border-b border-indigo-200 dark:border-indigo-500/30 flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-200 shrink-0">
                <div className="flex items-center gap-2">
                  <CalendarClock size={14} className="text-indigo-600 dark:text-indigo-400" />
                  <span>
                    Time-Travel Preview: Showing rows active on <strong>{new Date(`${asOfDate}T00:00:00`).toLocaleDateString()}</strong> (read-only)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAsOfDate('')}
                  className="px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 cursor-pointer"
                >
                  Return to Live
                </button>
              </div>
            )}

            {/* Active Column Filter Chips Strip */}
            {Object.values(columnFilters).some(Boolean) && (
              <div className="px-4 py-1.5 bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-semibold uppercase text-zinc-400 mr-1">Filters:</span>
                {Object.entries(columnFilters)
                  .filter(([, v]) => v !== '')
                  .map(([colId, val]) => {
                    const colName = localColumns.find((c) => c.id === colId)?.name || colId;
                    return (
                      <span
                        key={colId}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-700 dark:text-indigo-300"
                      >
                        <span>{colName}: {val === 'true' ? 'Yes' : val === 'false' ? 'No' : val}</span>
                        <button
                          type="button"
                          onClick={() => setColumnFilters((prev) => ({ ...prev, [colId]: '' }))}
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    );
                  })}
              </div>
            )}

            {/* Framed Sheet Viewport over Dotted Canvas */}
            <div 
              className="flex-1 overflow-auto p-4 sm:p-5 custom-scrollbar relative z-30" 
              onClick={(e) => { 
                if (activeMenuColumnId && !(e.target as HTMLElement).closest('.column-header-container')) setActiveMenuColumnId(null); 
                if (activeMenuRowId && !(e.target as HTMLElement).closest('.row-menu-container')) setActiveMenuRowId(null);
              }}
            >
              {draftList && (
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xs overflow-hidden flex flex-col">
                  {isListDataLoading ? (
                    <PageLoader
                      variant="panel"
                      icon={ListTodo}
                      label={showHistory ? 'Loading version history...' : `Loading ${draftList.name || 'list'}...`}
                      className="min-h-[280px] bg-white dark:bg-zinc-900"
                    />
                  ) : (
                  <>
                  <div className="overflow-x-auto custom-scrollbar">
                  <DndContext sensors={sensors} collisionDetection={rectIntersection} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
                    <table className="w-max min-w-full text-left border-collapse table-fixed relative z-30">
                      <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-900/95 z-40 border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="p-0 w-14 text-center border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 text-[11px] font-semibold text-zinc-400">
                            {canManageLists && !showHistory && paginatedItems.length > 0 ? (
                              <input
                                type="checkbox"
                                checked={paginatedItems.length > 0 && paginatedItems.every((i) => selectedRowIds.has(i.id))}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedRowIds(new Set(paginatedItems.map((i) => i.id)));
                                  } else {
                                    setSelectedRowIds(new Set());
                                  }
                                }}
                                aria-label="Select all rows on page"
                                className="rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                            ) : (
                              '#'
                            )}
                          </th>
                          {localColumns.map((col, idx) => (
                            <th key={col.id} className="p-0 text-xs font-semibold text-zinc-900 dark:text-zinc-100 relative group/th border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 column-header-container context-menu-trigger" style={{ width: columnWidths[col.id] || 200 }} onContextMenu={(e) => onHeaderContextMenu(e, col.id, idx)}>
                              <ColumnHeader 
                                column={col} 
                                isMenuOpen={activeMenuColumnId === col.id} 
                                onToggleMenu={(open: boolean) => setActiveMenuColumnId(open ? col.id : null)} 
                                onUpdate={(updates: Partial<ListColumn>) => handleColumnUpdate(col.id, updates)} 
                                onDelete={() => setConfirmDeleteColumnId(col.id)} 
                                onResize={(width: number) => handleResizeColumn(col.id, width)} 
                                onInsertLeft={() => handleAddColumn(idx)} 
                                onInsertRight={() => handleAddColumn(idx + 1)} 
                                onOpenCalculator={() => setCalculatorModalCol(col)}
                                onBackfillUUID={() => handleBackfillUUID(col.id, col.uuid_prefix)}
                                onRegenerateAllUUID={() => {
                                  setActiveMenuColumnId(null);
                                  setConfirmRegenerateUUIDCol({ colId: col.id, prefix: col.uuid_prefix, colName: col.name });
                                }}
                                onBackfillAutoNumber={(prefix?: string, padding?: number, start?: number) => handleBackfillAutoNumber(col.id, prefix, padding, start)}
                                onRenumberAutoNumber={(prefix?: string, padding?: number, start?: number) => {
                                  setActiveMenuColumnId(null);
                                  setConfirmRenumberCol({ colId: col.id, prefix, padding, start, colName: col.name });
                                }}
                                sortDir={sortConfig?.colId === col.id ? sortConfig.dir : null}
                                onToggleSort={() => handleToggleSort(col.id)}
                                disabled={showHistory || !canEditList} 
                                isSystemList={Boolean(activeList?.is_system && !col.is_custom && !col.id.startsWith('col_'))}
                                allLists={lists}
                                currentListId={selectedListId}
                              />
                            </th>
                          ))}
                          {(showHistory || showEffectiveCols) && (
                            <>
                              <th className="px-3 py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 w-24">Status</th>
                              <th className="px-3 py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 w-32">Active From</th>
                              <th className="px-3 py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 w-32">Active To</th>
                            </>
                          )}
                          {showHistory && (
                            <>
                              <th className="px-3 py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 w-36">Changed By</th>
                              <th className="px-3 py-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/95 w-44">Change Note</th>
                            </>
                          )}
                          <th className="p-0 w-11 bg-zinc-50 dark:bg-zinc-900/95 text-center">
                            {!showHistory && canEditList && (
                              <button
                                type="button"
                                onClick={() => handleAddColumn()}
                                className="w-full h-9 flex items-center justify-center text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                title="Add new column"
                              >
                                <Plus size={14} />
                              </button>
                            )}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 relative z-30">
                        <SortableContext items={paginatedItems.map(i => i.id)} strategy={verticalListSortingStrategy} disabled={showHistory || !canEditList || Boolean(tableSearch) || Boolean(sortConfig) || Boolean(groupByColId)}>
                          {(() => {
                            const renderRow = (item: GlobalListItem, globalIdx: number) => {
                              const canRetireThisRow = canEditList && (!item.is_system_row || Boolean(localConfig.allowRetireSystemRows));
                              return (
                                <SortableRow
                                  key={item.id}
                                  index={globalIdx + 1}
                                  item={item}
                                  columns={localColumns}
                                  columnWidths={columnWidths}
                                  rowHeight={rowHeight}
                                  members={members}
                                  onInspect={() => { setInspectedItem(item); setActiveMenuColumnId(null); setActiveMenuRowId(null); }}
                                  isInspected={inspectedItem?.id === item.id}
                                  onCellChange={(colId: string, val: any) => handleCellChange(item, colId, val)}
                                  onGridPaste={(colIndex: number, text: string) => handleGridPaste(globalIdx, colIndex, text)}
                                  showHistory={showHistory}
                                  showEffectiveCols={showEffectiveCols}
                                  canManageLists={canEditList}
                                  canRetireRow={canRetireThisRow}
                                  isSelected={selectedRowIds.has(item.id)}
                                  onToggleSelect={() => {
                                    setSelectedRowIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(item.id)) next.delete(item.id);
                                      else next.add(item.id);
                                      return next;
                                    });
                                  }}
                                  duplicateCellKeys={duplicateCellKeys}
                                  cellDiffMap={cellDiffMap}
                                  onRestore={computeRowLifecycle(item) === 'retired' && !draftMode && canEditList ? () => restoreHistoricalItem(item.id) : undefined}
                                  onScheduleReplacement={computeRowLifecycle(item) === 'active' && !draftMode && canEditList && !draftList?.isNewDraft ? () => setScheduleTargetItem(item) : undefined}
                                  activeEditingColId={activeEditingCell?.itemId === item.id ? activeEditingCell.colId : null}
                                  setActiveEditingColId={(colId: string | null) => setActiveEditingCell(colId ? { itemId: item.id, colId } : null)}
                                  onTab={(colId: string, shift: boolean) => handleTab(item.id, colId, shift)}
                                  isMenuOpen={activeMenuRowId === item.id}
                                  onToggleMenu={(open: boolean) => setActiveMenuRowId(open ? item.id : null)}
                                  onInsertAbove={() => handleAddRow(globalIdx)}
                                  onInsertBelow={() => handleAddRow(globalIdx + 1)}
                                  onRetire={() => setConfirmRetireItemId(item.id)}
                                  onContextMenu={(e: React.MouseEvent, colId: string, colIndex: number) => onCellContextMenu(e, item.id, colId, globalIdx, colIndex)}
                                />
                              );
                            };

                            if (!groupByColId) {
                              return paginatedItems.map((item, idx) => renderRow(item, pageOffset + idx));
                            }

                            // Group paginated items by selected column
                            const groups = new Map<string, { item: GlobalListItem; globalIdx: number }[]>();
                            paginatedItems.forEach((item, idx) => {
                              const raw = item.data?.[groupByColId];
                              const key = raw === true ? 'Yes' : raw === false ? 'No' : (raw ? String(raw) : 'Unassigned');
                              const arr = groups.get(key) || [];
                              arr.push({ item, globalIdx: pageOffset + idx });
                              groups.set(key, arr);
                            });

                            const totalCols = localColumns.length + 2 + (showHistory || showEffectiveCols ? 3 : 0) + (showHistory ? 2 : 0);
                            return Array.from(groups.entries()).map(([groupLabel, entries]) => {
                              const isCollapsed = collapsedGroups.has(groupLabel);
                              return (
                                <React.Fragment key={groupLabel}>
                                  <tr
                                    onClick={() => {
                                      setCollapsedGroups((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(groupLabel)) next.delete(groupLabel);
                                        else next.add(groupLabel);
                                        return next;
                                      });
                                    }}
                                    className="bg-zinc-50/90 dark:bg-zinc-900/90 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 cursor-pointer border-b border-zinc-200 dark:border-zinc-800"
                                  >
                                    <td colSpan={totalCols} className="px-3.5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                                      <div className="flex items-center gap-2">
                                        {isCollapsed ? <ChevronRight size={13} className="text-zinc-400" /> : <ChevronDown size={13} className="text-zinc-400" />}
                                        <span>{groupLabel}</span>
                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                                          {entries.length}
                                        </span>
                                      </div>
                                    </td>
                                  </tr>
                                  {!isCollapsed && entries.map(({ item, globalIdx }) => renderRow(item, globalIdx))}
                                </React.Fragment>
                              );
                            });
                          })()}
                        </SortableContext>
                      </tbody>
                    </table>
                  </DndContext>
                  </div>

                  {/* Empty State inside Sheet */}
                  {displayLocalItems.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        {tableSearch ? 'No rows match your filter.' : 'No rows in this list yet.'}
                      </p>
                      {!showHistory && !tableSearch && canManageLists && (
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAddRow()}
                            className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus size={13} />
                            <span>Add First Row</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setImportModalTargetList({
                                id: draftList?.id || 'draft',
                                tenant_id: tenant?.id || '',
                                name: draftList?.name || 'Untitled List',
                                description: draftList?.description || null,
                                columns: localColumns,
                                created_at: new Date().toISOString(),
                              });
                              setIsImportModalOpen(true);
                            }}
                            className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileSpreadsheet size={13} className="text-indigo-500" />
                            <span>Import CSV</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Airtable-style "+ Add row" Row */}
                  {!showHistory && canManageLists && displayLocalItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleAddRow()}
                      className="w-full px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer text-left"
                    >
                      <Plus size={13} />
                      <span>Add row</span>
                    </button>
                  )}

                  {/* Google-Style Table Footer with Pagination & Page Size */}
                  <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/90 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <div className="flex items-center gap-3">
                      <span>
                        {displayLocalItems.length === 0
                          ? '0 rows'
                          : `Showing ${pageOffset + 1}–${Math.min(pageOffset + pageSize, displayLocalItems.length)} of ${displayLocalItems.length} ${displayLocalItems.length === 1 ? 'row' : 'rows'}`}
                        {tableSearch && displayLocalItems.length !== localItems.length && ` (filtered from ${localItems.length})`}
                      </span>
                      <div className="hidden sm:flex items-center gap-1.5">
                        <span className="text-zinc-400">Rows per page:</span>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          aria-label="Rows per page"
                          className="h-7 px-2 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {[25, 50, 100, 250].map((sz) => (
                            <option key={sz} value={sz}>{sz}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Page <strong className="font-semibold text-zinc-800 dark:text-zinc-200">{safePage}</strong> of {totalPages}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={safePage <= 1}
                          className="h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Previous page"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          disabled={safePage >= totalPages}
                          className="h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Next page"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                  </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Record Inspector Side Drawer */}
          <AnimatePresence>
            {inspectedItem && (
              <motion.aside 
                initial={{ x: 100, width: 0, opacity: 0 }} 
                animate={{ x: 0, width: 380, opacity: 1 }} 
                exit={{ x: 100, width: 0, opacity: 0 }} 
                className="bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col z-50 shrink-0"
              >
                <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-white dark:bg-zinc-900 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Info size={14} className="text-indigo-500 shrink-0" />
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-white truncate">Row Inspector</h3>
                    <span className={cn(
                      "text-[10px] font-medium px-1.5 py-0.5 rounded-full border shrink-0",
                      inspectedItem.is_active
                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                        : "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                    )}>
                      {inspectedItem.is_active ? 'Current' : 'Historical'}
                    </span>
                  </div>
                  <button onClick={() => setInspectedItem(null)} className="h-7 w-7 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer shrink-0">
                    <X size={14} />
                  </button>
                </div>
                <div className="flex-1 p-5 space-y-5 overflow-y-auto custom-scrollbar">
                  {/* Effective Dating & Lifecycle Metadata */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Effective Dates &amp; Lifecycle</label>
                      {inspectedItem.is_system_row && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                          <Lock size={9} /> System Row
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5">
                      <div className="p-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-1.5">
                        <span className="text-[10px] font-medium text-zinc-400 uppercase block">Active From</span>
                        {canEditList && !showHistory ? (
                          (() => {
                            const vfDate = inspectedItem.valid_from ? new Date(inspectedItem.valid_from) : new Date();
                            const pad = (n: number) => String(n).padStart(2, '0');
                            const dateStr = !isNaN(vfDate.getTime())
                              ? `${vfDate.getFullYear()}-${pad(vfDate.getMonth() + 1)}-${pad(vfDate.getDate())}`
                              : '';
                            const timeStr = !isNaN(vfDate.getTime())
                              ? `${pad(vfDate.getHours())}:${pad(vfDate.getMinutes())}`
                              : '00:00';
                            const commitFrom = (nextDate: string, nextTime: string) => {
                              if (!nextDate) return;
                              const [y, m, d] = nextDate.split('-').map(Number);
                              const [hh, mm] = (nextTime || '00:00').split(':').map(Number);
                              const combined = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
                              const nextIso = combined.toISOString();
                              setLocalItems((prev) => prev.map((r) => (r.id === inspectedItem.id ? { ...r, valid_from: nextIso } : r)));
                              setInspectedItem((prev) => (prev ? { ...prev, valid_from: nextIso } : null));
                              setIsDirty(true);
                            };
                            return (
                              <div className="grid grid-cols-5 gap-1.5">
                                <div className="col-span-3">
                                  <DatePicker
                                    value={dateStr}
                                    onChange={(val) => commitFrom(val, timeStr)}
                                    placeholder="Start date"
                                    className="[&>div]:h-8 [&>div]:py-1 [&>div]:px-2.5 [&>div]:rounded-lg [&>div]:text-xs"
                                  />
                                </div>
                                <div className="col-span-2">
                                  <TimePicker
                                    value={timeStr}
                                    onChange={(val) => commitFrom(dateStr, val)}
                                    placeholder="Time"
                                    className="[&>div]:h-8 [&>div]:py-1 [&>div]:px-2 [&>div]:rounded-lg [&>div]:text-xs"
                                  />
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <p className="text-xs font-semibold truncate text-zinc-800 dark:text-zinc-200">{new Date(inspectedItem.valid_from).toLocaleString()}</p>
                        )}
                      </div>
                      <div className="p-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-medium text-zinc-400 uppercase">Active To (Optional Expiry)</span>
                          {canEditList && !showHistory && inspectedItem.valid_to && (
                            <button
                              type="button"
                              onClick={() => {
                                setLocalItems((prev) => prev.map((r) => (r.id === inspectedItem.id ? { ...r, valid_to: null } : r)));
                                setInspectedItem((prev) => (prev ? { ...prev, valid_to: null } : null));
                                setIsDirty(true);
                              }}
                              className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {canEditList && !showHistory ? (
                          (() => {
                            const vtDate = inspectedItem.valid_to ? new Date(inspectedItem.valid_to) : null;
                            const pad = (n: number) => String(n).padStart(2, '0');
                            const dateStr = vtDate && !isNaN(vtDate.getTime())
                              ? `${vtDate.getFullYear()}-${pad(vtDate.getMonth() + 1)}-${pad(vtDate.getDate())}`
                              : '';
                            const timeStr = vtDate && !isNaN(vtDate.getTime())
                              ? `${pad(vtDate.getHours())}:${pad(vtDate.getMinutes())}`
                              : '23:59';
                            const commitTo = (nextDate: string, nextTime: string) => {
                              if (!nextDate) {
                                setLocalItems((prev) => prev.map((r) => (r.id === inspectedItem.id ? { ...r, valid_to: null } : r)));
                                setInspectedItem((prev) => (prev ? { ...prev, valid_to: null } : null));
                                setIsDirty(true);
                                return;
                              }
                              const [y, m, d] = nextDate.split('-').map(Number);
                              const [hh, mm] = (nextTime || '23:59').split(':').map(Number);
                              const combined = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
                              const nextIso = combined.toISOString();
                              setLocalItems((prev) => prev.map((r) => (r.id === inspectedItem.id ? { ...r, valid_to: nextIso } : r)));
                              setInspectedItem((prev) => (prev ? { ...prev, valid_to: nextIso } : null));
                              setIsDirty(true);
                            };
                            return (
                              <div className="grid grid-cols-5 gap-1.5">
                                <div className="col-span-3">
                                  <DatePicker
                                    value={dateStr}
                                    onChange={(val) => commitTo(val, timeStr)}
                                    placeholder="No expiry"
                                    className="[&>div]:h-8 [&>div]:py-1 [&>div]:px-2.5 [&>div]:rounded-lg [&>div]:text-xs"
                                  />
                                </div>
                                <div className="col-span-2">
                                  <TimePicker
                                    value={dateStr ? timeStr : ''}
                                    onChange={(val) => dateStr && commitTo(dateStr, val)}
                                    placeholder="Time"
                                    readonly={!dateStr}
                                    className="[&>div]:h-8 [&>div]:py-1 [&>div]:px-2 [&>div]:rounded-lg [&>div]:text-xs"
                                  />
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <p className="text-xs font-semibold truncate text-zinc-800 dark:text-zinc-200">
                            {inspectedItem.valid_to ? new Date(inspectedItem.valid_to).toLocaleString() : 'No expiry (Indefinite)'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row Fields */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Row Values</label>
                    <div className="space-y-2">
                      {localColumns.map(col => (
                        <div key={col.id} className="p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{col.name}</span>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{renderCellContent(col, inspectedItem.data[col.id], inspectedItem.data)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Per-Row Version Timeline */}
                  {!draftMode && selectedListId !== 'draft' && (
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">Version Timeline</label>
                      <RowVersionTimeline
                        item={inspectedItem}
                        columns={localColumns}
                        fetchTimeline={fetchRowTimeline}
                        canManage={canEditList}
                        onRestore={async (verId) => {
                          await restoreHistoricalItem(verId);
                          setInspectedItem(null);
                        }}
                      />
                    </div>
                  )}

                  {/* Row Actions: Schedule Replacement / Archive */}
                  {computeRowLifecycle(inspectedItem) === 'active' && canEditList && (
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">Row Actions</label>
                      {!draftMode && selectedListId !== 'draft' && (
                        <button
                          type="button"
                          onClick={() => setScheduleTargetItem(inspectedItem)}
                          className="w-full flex items-center justify-between p-3 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white rounded-xl border border-indigo-200 dark:border-indigo-500/20 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <CalendarClock size={15} />
                            <span className="text-xs font-medium">Schedule Replacement</span>
                          </div>
                          <ChevronRight size={14} />
                        </button>
                      )}
                      {(!inspectedItem.is_system_row || Boolean(localConfig.allowRetireSystemRows)) && (
                        <button
                          type="button"
                          onClick={() => { setConfirmRetireItemId(inspectedItem.id); setInspectedItem(null); }}
                          className="w-full flex items-center justify-between p-3 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-xl border border-rose-200 dark:border-rose-500/20 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <Archive size={15} />
                            <span className="text-xs font-medium">{inspectedItem.is_system_row ? 'Hide from New Selections' : 'Archive Row'}</span>
                          </div>
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                  )}
                  {computeRowLifecycle(inspectedItem) === 'retired' && canEditList && !draftMode && (
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <label className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Version Restore</label>
                      <button
                        type="button"
                        onClick={async () => {
                          await restoreHistoricalItem(inspectedItem.id);
                          setInspectedItem(null);
                        }}
                        className="w-full flex items-center justify-between p-3 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-400 hover:text-white rounded-xl border border-indigo-200 dark:border-indigo-500/20 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <RotateCcw size={15} />
                          <span className="text-xs font-medium">Restore This Version</span>
                        </div>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Unified Docked AI Assistant Sidebar (Exact Module Studio Pattern) */}
          {!draftMode && (
            <StudioAICopilotDrawer
              isOpen={isAICopilotOpen}
              onClose={() => setIsAICopilotOpen(false)}
              entityContext={listAIContext}
            />
          )}
        </div>

        {/* Where Used / Dependency Lineage Drawer */}
        <DependencyDrawer
          isOpen={isDependencyDrawerOpen}
          onClose={() => setIsDependencyDrawerOpen(false)}
          entityName={draftList?.name || 'List'}
          entityType="List"
          dependencies={dependencies}
        />

        {/* Studio Portals & Modals */}
        <AnimatePresence>
          {contextMenu && (
            <ContextMenuPortal 
              {...contextMenu} 
              onClose={() => setContextMenu(null)}
              isSystemList={Boolean(activeList?.is_system)}
              actions={{
                insertRowAbove: () => handleAddRow(contextMenu.rowIndex),
                insertRowBelow: () => handleAddRow(contextMenu.rowIndex !== undefined ? contextMenu.rowIndex + 1 : undefined),
                insertColLeft: () => handleAddColumn(contextMenu.colIndex),
                insertColRight: () => handleAddColumn(contextMenu.colIndex !== undefined ? contextMenu.colIndex + 1 : undefined),
                removeRow: () => { if (contextMenu.itemId) setConfirmRetireItemId(contextMenu.itemId); },
                removeCol: () => {
                  if (activeList?.is_system) {
                    toast.error('Columns cannot be deleted from system lookup lists because they are required by core platform features.');
                    return;
                  }
                  if (contextMenu.colId) setConfirmDeleteColumnId(contextMenu.colId);
                }
              }}
            />
          )}
        </AnimatePresence>

        <ConfirmationModal
          isOpen={Boolean(confirmDeleteListId)}
          title={`Delete "${draftList?.name || 'List'}"?`}
          message={
            dependencies.length > 0
              ? `Warning: This list is currently used by ${dependencies.length} ${dependencies.length === 1 ? 'place' : 'places'} (${dependencies.slice(0, 2).map((d) => d.name).join(', ')}). Deleting it may break dropdowns or formulas. It will be moved to the Recycling Bin for 30 days.`
              : 'This list and all of its rows will be moved to the Recycling Bin for 30 days, where you can restore it if needed.'
          }
          confirmLabel="Move to Recycling Bin"
          onConfirm={async () => {
            if (!confirmDeleteListId) return;
            const ok = await deleteList(confirmDeleteListId);
            if (ok) {
              toast.success(`"${draftList?.name || 'List'}" moved to Recycling Bin`);
              setConfirmDeleteListId(null);
              setSelectedListId(null);
              setDraftList(null);
              setSearchParams({}, { replace: true });
            }
          }}
          onCancel={() => setConfirmDeleteListId(null)}
        />
        <ConfirmationModal
          isOpen={Boolean(confirmDeleteColumnId)}
          title="Delete Column?"
          message="Column will be removed upon saving."
          confirmLabel="Delete"
          onConfirm={() => handleDeleteColumn()}
          onCancel={() => setConfirmDeleteColumnId(null)}
        />
        <ConfirmationModal
          isOpen={Boolean(confirmRetireItemId)}
          title="Remove Record?"
          message="Record will be removed upon saving."
          confirmLabel="Remove"
          onConfirm={() => handleRetireItem()}
          onCancel={() => setConfirmRetireItemId(null)}
        />
        <ConfirmationModal
          isOpen={Boolean(confirmRegenerateUUIDCol)}
          title={`Regenerate UUIDs for "${confirmRegenerateUUIDCol?.colName || ''}"?`}
          message="This will overwrite existing UUIDs for ALL records across this list with new unique identifiers."
          confirmLabel="Overwrite & Regenerate"
          onConfirm={() => {
            if (!confirmRegenerateUUIDCol) return;
            handleRegenerateAllUUIDs(confirmRegenerateUUIDCol.colId, confirmRegenerateUUIDCol.prefix);
            setConfirmRegenerateUUIDCol(null);
          }}
          onCancel={() => setConfirmRegenerateUUIDCol(null)}
        />
        <ConfirmationModal
          isOpen={Boolean(confirmRenumberCol)}
          title={`Renumber Records for "${confirmRenumberCol?.colName || ''}"?`}
          message="This will recalculate and overwrite the sequence codes for ALL records in this list based on the configured prefix and start number."
          confirmLabel="Renumber All"
          onConfirm={() => {
            if (!confirmRenumberCol) return;
            handleRenumberAutoNumber(confirmRenumberCol.colId, confirmRenumberCol.prefix, confirmRenumberCol.padding, confirmRenumberCol.start);
            setConfirmRenumberCol(null);
          }}
          onCancel={() => setConfirmRenumberCol(null)}
        />

        <AnimatePresence>
          {showUnsavedConfirm && (
            <UnsavedChangesModal
              isSaving={isSaving}
              onSaveAndExit={async () => {
                await handleSaveList();
                setShowUnsavedConfirm(false);
                setSelectedListId(null);
                setDraftList(null);
                setIsDirty(false);
                setSearchParams({}, { replace: true });
              }}
              onDiscardAndExit={() => {
                setShowUnsavedConfirm(false);
                setSelectedListId(null);
                setDraftList(null);
                setLocalItems([]);
                setLocalColumns([]);
                setIsDirty(false);
                setSearchParams({}, { replace: true });
              }}
              onCancel={() => setShowUnsavedConfirm(false)}
            />
          )}
        </AnimatePresence>

        {calculatorModalCol && (
          <CalculatorModal
            isOpen={Boolean(calculatorModalCol)}
            onClose={() => setCalculatorModalCol(null)}
            availableFields={availableFieldsForCalculator}
            targetLabel={calculatorModalCol.name}
            initialLogic={calculatorModalCol.calculation_formula || ''}
            initialTriggers={calculatorModalCol.calculation_triggers || []}
            showAsCurrency={calculatorModalCol.calculation_show_as_currency}
            currencySymbol={calculatorModalCol.calculation_currency_symbol}
            onSave={(logic, triggers, showAsCurrency, currencySymbol) => {
              handleColumnUpdate(calculatorModalCol.id, {
                type: 'calculation',
                calculation_formula: logic,
                calculation_triggers: triggers,
                calculation_show_as_currency: showAsCurrency,
                calculation_currency_symbol: currencySymbol
              });
              setCalculatorModalCol(null);
              toast.success(`Calculation saved for "${calculatorModalCol.name}"`);
            }}
          />
        )}

        <ListBulkImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          existingList={importModalTargetList}
          onSuccess={handleImportSuccess}
        />

        <ScheduleReplacementModal
          isOpen={Boolean(scheduleTargetItem)}
          onClose={() => setScheduleTargetItem(null)}
          item={scheduleTargetItem}
          columns={localColumns}
          onConfirm={async (effectiveIso, updatedData, note) => {
            if (!scheduleTargetItem) return;
            await scheduleReplacement(scheduleTargetItem.id, effectiveIso, updatedData, note);
            setScheduleTargetItem(null);
            setInspectedItem(null);
          }}
        />
      </div>
    );

    if (draftMode) {
      return studioContent;
    }

    return (
      <BuilderOverlayShell
        isOpen={Boolean(selectedListId)}
        onBackdropClick={handleBackClick}
        onEscape={showUnsavedConfirm ? undefined : handleBackClick}
        loaderLabel={`Loading ${draftList?.name || 'Lists Studio'}...`}
        loaderIcon={ListTodo}
        isLoading={isListDataLoading}
      >
        {studioContent}
      </BuilderOverlayShell>
    );
  }

  // Landing Directory Mode
  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Lists"
        description="Build and manage reusable choice datasets, lookup tables, and option sets."
        actions={
          <div className="flex items-center gap-2">
            <Button
              onClick={() => refetchLists(true)}
              variant="secondary"
              className="flex items-center gap-2 font-semibold text-xs px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 transition-all cursor-pointer bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              title="Refresh lists"
            >
              <RefreshCw size={14} className={listsLoading ? "animate-spin text-indigo-500" : "text-zinc-400"} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            {canManageLists && (
              <>
                <Button
                  onClick={() => {
                    setImportModalTargetList(null);
                    setIsImportModalOpen(true);
                  }}
                  variant="secondary"
                  className="flex items-center gap-2 font-semibold text-xs px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 transition-all cursor-pointer bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <FileSpreadsheet size={15} className="text-indigo-500" />
                  <span>Import CSV</span>
                </Button>
                <Button
                  onClick={() => setIsCreatingList(true)}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
                >
                  <Plus size={16} />
                  <span>New List</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search lists..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'custom', label: 'Custom Lists' },
              { id: 'system', label: 'System Lookups' }
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setFilterTab(mode.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filterTab === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {listsLoading ? (
          <BuilderLibraryLoader icon={ListTodo} label="Loading lists..." />
        ) : filteredLists.length === 0 ? (
          <EmptyState
            icon={ListTodo}
            title={searchQuery ? "No lists match your search" : "No lists created yet"}
            description={
              searchQuery 
                ? "Try searching for a different keyword or clear your search query." 
                : "Build reusable choice datasets, lookup tables, and option sets across your platform modules."
            }
            action={{
              label: "Create List",
              onClick: () => setIsCreatingList(true)
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredLists.map((list) => {
              const itemCount = list.item_count ?? (list.items?.length || 0);
              const fieldCount = list.columns?.length || 1;

              return (
                <BuilderLibraryCard
                  key={list.id}
                  onClick={() => handleOpenList(list)}
                  icon={<ListTodo size={15} />}
                  title={list.name}
                  description={list.description || 'No description provided.'}
                  badge={
                    list.is_system ? (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                        System
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                        Custom
                      </span>
                    )
                  }
                  actions={
                    canManageLists ? (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateList(list.id);
                          }}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Duplicate List"
                        >
                          <Copy size={13} />
                        </button>
                        {!list.is_system && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, list)}
                            className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Delete List"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    ) : undefined
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-1">
                      <Database size={11} className="text-zinc-400" />
                      {itemCount} {itemCount === 1 ? 'row' : 'rows'}
                    </span>
                  }
                  footerRight={`${fieldCount} ${fieldCount === 1 ? 'column' : 'columns'}`}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}

        <CreateListModal
          isOpen={isCreatingList}
          onClose={() => setIsCreatingList(false)}
          onSubmit={handleCreateList}
          data={newListData}
          setData={setNewListData}
          onSelectTemplate={handleCreateFromTemplate}
          onOpenBulkImport={() => {
            setIsCreatingList(false);
            setImportModalTargetList(null);
            setIsImportModalOpen(true);
          }}
        />

        <AnimatePresence>
          <DeleteConfirmationModal
            isOpen={Boolean(listToDelete)}
            onClose={() => { setListToDelete(null); setDeleteImpactWarning([]); }}
            onConfirm={confirmDeleteListCard}
            title="Delete List"
            description={
              deleteImpactWarning.length > 0
                ? `Warning: This list is used by ${deleteImpactWarning.length} ${deleteImpactWarning.length === 1 ? 'place' : 'places'} (${deleteImpactWarning.slice(0, 2).map((d) => d.name).join(', ')}). Deleting it may affect dropdowns or formulas. It will be moved to the Recycling Bin for 30 days.`
                : 'Are you sure you want to delete this list? It and all of its rows will be moved to the Recycling Bin for 30 days.'
            }
            itemName={listToDelete?.name}
            isDeleting={isDeletingList}
          />
        </AnimatePresence>

        <ListBulkImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          existingList={importModalTargetList}
          onSuccess={handleImportSuccess}
        />
      </div>
    </div>
  );
};

const SortableSidebarColumn = ({ column, isActive, isLocked, canDrag, onClick }: {
  column: ListColumn;
  isActive: boolean;
  isLocked: boolean;
  canDrag: boolean;
  onClick: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: column.id, disabled: !canDrag });
  const TypeIcon = COLUMN_TYPES.find((t) => t.id === column.type)?.icon || Type;
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors",
        isActive
          ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
          : "bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-200"
      )}
    >
      {canDrag && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-zinc-300 dark:text-zinc-600 hover:text-zinc-500 dark:hover:text-zinc-400 cursor-grab active:cursor-grabbing shrink-0"
          title="Drag to reorder column"
        >
          <GripVertical size={12} />
        </button>
      )}
      <button
        type="button"
        onClick={onClick}
        className="flex-1 flex items-center justify-between gap-1.5 min-w-0 cursor-pointer text-left"
        title="Click to configure column settings"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <TypeIcon size={12} className={cn("shrink-0", isActive ? "text-indigo-500" : "text-zinc-400")} />
          <span className="text-xs font-medium truncate">
            {column.name}
            {column.required && <span className="text-rose-500 ml-0.5">*</span>}
          </span>
          {isLocked && <Lock size={10} className="text-amber-500 shrink-0" />}
        </span>
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 capitalize shrink-0">
          {column.type.replace('_', ' ')}
        </span>
      </button>
    </div>
  );
};

const ContextMenuPortal = ({ x, y, type, onClose, actions, isSystemList }: any) => {
  return createPortal(
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className="fixed z-[9999] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden p-1.5 w-52"
      style={{ left: x, top: y }}
    >
      <div className="flex flex-col">
        {type === 'cell' || type === 'header' ? (
          <>
            <div className="px-2.5 py-1 text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 border-b border-zinc-100 dark:border-zinc-800 mb-1">
              Row Actions
            </div>
            <button onClick={() => { actions.insertRowAbove(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"><ArrowUp size={13} className="text-indigo-500" /> Insert Row Above</button>
            <button onClick={() => { actions.insertRowBelow(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"><ArrowDown size={13} className="text-indigo-500" /> Insert Row Below</button>
            <button onClick={() => { actions.removeRow(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-medium transition-colors cursor-pointer"><Trash2 size={13} /> Remove Row</button>
            
            <div className="px-2.5 py-1 text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 border-b border-zinc-100 dark:border-zinc-800 my-1">
              Column Actions
            </div>
            <button onClick={() => { actions.insertColLeft(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"><PlusCircle size={13} className="text-emerald-500" /> Insert Column Left</button>
            <button onClick={() => { actions.insertColRight(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"><PlusCircle size={13} className="text-emerald-500" /> Insert Column Right</button>
            {!isSystemList && (
              <button onClick={() => { actions.removeCol(); onClose(); }} className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-medium transition-colors cursor-pointer"><Trash2 size={13} /> Remove Column</button>
            )}
          </>
        ) : null}
      </div>
    </motion.div>,
    document.body
  );
};

const ColumnHeader = ({ 
  column, 
  isMenuOpen, 
  onToggleMenu, 
  onUpdate, 
  onDelete, 
  onResize, 
  onInsertLeft, 
  onInsertRight, 
  onOpenCalculator, 
  onBackfillUUID, 
  onRegenerateAllUUID,
  onBackfillAutoNumber,
  onRenumberAutoNumber,
  sortDir,
  onToggleSort,
  disabled,
  isSystemList,
  allLists = [],
  currentListId
}: any) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [localName, setLocalName] = useState(column.name);
  const [newOption, setNewOption] = useState('');
  const [newStatusLabel, setNewStatusLabel] = useState('');
  const [newStatusColor, setNewStatusColor] = useState<any>('emerald');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isResizing = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(0);

  useEffect(() => { setLocalName(column.name); }, [column.name]);

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    startX.current = e.clientX;
    startWidth.current = containerRef.current?.offsetWidth || 0;
    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (isResizing.current) onResize(startWidth.current + (moveEvent.clientX - startX.current));
    };
    const handleMouseUp = () => {
      isResizing.current = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleAddOption = () => {
    if (!newOption.trim()) return;
    onUpdate({ options: [...(column.options || []), newOption.trim()] });
    setNewOption('');
  };

  const handleRemoveOption = (opt: string) => {
    onUpdate({ options: (column.options || []).filter((o: string) => o !== opt) });
  };

  const handleAddStatusOption = () => {
    if (!newStatusLabel.trim()) return;
    const newStatus: StatusPillOption = {
      id: `st_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      label: newStatusLabel.trim(),
      color: newStatusColor || 'emerald'
    };
    onUpdate({ status_options: [...(column.status_options || []), newStatus] });
    setNewStatusLabel('');
  };

  const handleRemoveStatusOption = (optId: string) => {
    onUpdate({ status_options: (column.status_options || []).filter((o: StatusPillOption) => o.id !== optId) });
  };

  const CurrentIcon = COLUMN_TYPES.find(t => t.id === column.type)?.icon || Type;
  const categories = ['All', 'Basic', 'Choices', 'Identifiers', 'Financial', 'Contact', 'Advanced'];
  const filteredTypes = activeCategory === 'All' 
    ? COLUMN_TYPES 
    : COLUMN_TYPES.filter(t => t.category === activeCategory);

  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const updatePosition = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popoverWidth = 320;
      const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 16));
      const clampedTop = Math.min(rect.bottom + 8, window.innerHeight - 160);
      setMenuPos({ top: clampedTop, left: clampedLeft });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isMenuOpen]);

  return (
    <div className="flex flex-col h-full w-full relative z-50" ref={containerRef}>
      <div className="flex items-center gap-2 px-3 py-1.5 h-full group/th">
        <button 
          onClick={() => !disabled && onToggleMenu(!isMenuOpen)} 
          className={cn(
            "p-1 rounded-md border shrink-0 transition-all cursor-pointer",
            column.type === 'calculation'
              ? "bg-indigo-500/10 text-indigo-500 border-indigo-500/20 hover:bg-indigo-500/20"
              : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-indigo-500 border-zinc-200 dark:border-zinc-700"
          )}
          title={`Change column type (${column.type})`}
        >
          <CurrentIcon size={12} />
        </button>
        <div className="flex-1 min-w-0">
          {isEditingName ? (
            <input 
              ref={inputRef} 
              autoFocus 
              value={localName} 
              onChange={(e) => setLocalName(e.target.value)} 
              onBlur={() => { setIsEditingName(false); onUpdate({ name: localName }); }} 
              onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.blur()} 
              className="w-full bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold text-xs outline-none py-0.5 px-1.5 rounded border border-zinc-300 dark:border-zinc-600 focus:border-indigo-500 shadow-xs" 
            />
          ) : (
            <div 
              onClick={() => !disabled && !isSystemList && !column.is_locked && setIsEditingName(true)} 
              className={cn(
                "flex items-center gap-1 truncate group/name",
                (!disabled && !isSystemList && !column.is_locked) ? "cursor-text" : "cursor-default"
              )}
              title={(column.is_locked || isSystemList) ? 'Locked column — cannot be renamed, deleted, or change type' : 'Click to rename column'}
            >
              <span className="truncate text-xs font-semibold tracking-normal transition-colors text-zinc-800 dark:text-zinc-100 group-hover/th:text-indigo-600 dark:group-hover/th:text-indigo-400">
                {column.name}
              </span>
              {column.required && <span className="text-rose-500 dark:text-rose-400 text-xs font-bold">*</span>}
              {(column.is_locked || isSystemList) && (
                <span
                  className="inline-flex items-center gap-0.5 text-amber-500 dark:text-amber-400 shrink-0"
                  title={column.is_synced ? 'Synced from external connector — locked from edits' : 'Locked column — protected from deletion and type changes'}
                >
                  <Lock size={10} />
                  {column.is_synced && (
                    <span className="text-[9px] font-semibold uppercase px-1 py-0.2 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                      Synced
                    </span>
                  )}
                </span>
              )}
              {column.type === 'calculation' && (
                <span className="text-[9px] font-mono font-bold text-indigo-500 bg-indigo-500/10 px-1 py-0.2 rounded border border-indigo-500/20">
                  fx
                </span>
              )}
            </div>
          )}
        </div>
        {onToggleSort && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSort();
            }}
            className={cn(
              "p-1 rounded-md transition-all cursor-pointer shrink-0",
              sortDir
                ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15"
                : "text-zinc-400 opacity-0 group-hover/th:opacity-100 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            )}
            title={sortDir ? `Sorted ${sortDir} (click to change)` : 'Sort column'}
          >
            {sortDir === 'asc' ? <ArrowUp size={11} /> : sortDir === 'desc' ? <ArrowDown size={11} /> : <ArrowUpDown size={11} />}
          </button>
        )}
      </div>
      {!disabled && (
        <div 
          onMouseDown={handleResizeStart} 
          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-600 transition-colors z-50" 
        />
      )}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isMenuOpen && menuPos && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              style={{ top: menuPos.top, left: menuPos.left }}
              className="column-header-container fixed w-80 max-h-[75vh] overflow-y-auto custom-scrollbar bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 z-[10050] p-4 space-y-4"
            >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Column Settings</span>
                {(isSystemList || column.is_locked) && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                    <Lock size={9} /> {isSystemList ? 'System Locked' : 'Locked'}
                  </span>
                )}
              </div>
              {!isSystemList && !column.is_locked && (
                <button onClick={() => { onToggleMenu(false); onDelete(); }} className="text-zinc-400 hover:text-rose-500 transition-colors p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer" title="Delete Column">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            {(isSystemList || column.is_locked) && (
              <div className="px-2.5 py-2 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                This column is locked and cannot be deleted or change data type because downstream features rely on it.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => { onInsertLeft(); onToggleMenu(false); }} className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800 hover:bg-indigo-600 text-zinc-700 dark:text-zinc-200 hover:text-white border border-zinc-200 dark:border-zinc-700 hover:border-indigo-600 rounded-lg text-xs font-medium transition-colors cursor-pointer">
                <Plus size={12} /> Insert Left
              </button>
              <button onClick={() => { onInsertRight(); onToggleMenu(false); }} className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-800 hover:bg-indigo-600 text-zinc-700 dark:text-zinc-200 hover:text-white border border-zinc-200 dark:border-zinc-700 hover:border-indigo-600 rounded-lg text-xs font-medium transition-colors cursor-pointer">
                <Plus size={12} /> Insert Right
              </button>
            </div>
            <div className="space-y-1.5">
              <button
                disabled={isSystemList || column.is_locked}
                onClick={() => onUpdate({ required: !column.required })}
                className={cn("w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed", column.required ? "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/20" : "bg-zinc-50 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800")}
              >
                <span>Required</span>
                <div className={cn("w-4 h-4 rounded-full border flex items-center justify-center transition-all", column.required ? "bg-rose-500 border-rose-500 text-white" : "border-zinc-400 dark:border-zinc-600")}>
                  {column.required && <Check size={10} strokeWidth={3} />}
                </div>
              </button>
              {column.type !== 'boolean' && column.type !== 'calculation' && (
                <button
                  disabled={isSystemList || column.is_locked}
                  onClick={() => onUpdate({ unique: !column.unique })}
                  className={cn("w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed", column.unique ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/20" : "bg-zinc-50 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800")}
                >
                  <span className="flex items-center gap-1.5"><Fingerprint size={12} /> Unique values only</span>
                  <div className={cn("w-4 h-4 rounded-full border flex items-center justify-center transition-all", column.unique ? "bg-indigo-600 border-indigo-600 text-white" : "border-zinc-400 dark:border-zinc-600")}>
                    {column.unique && <Check size={10} strokeWidth={3} />}
                  </div>
                </button>
              )}
              {!isSystemList && (
                <button onClick={() => onUpdate({ is_locked: !column.is_locked })} className={cn("w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer border", column.is_locked ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20" : "bg-zinc-50 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800")}>
                  <span className="flex items-center gap-1.5"><Lock size={12} /> Lock column schema</span>
                  <div className={cn("w-4 h-4 rounded-full border flex items-center justify-center transition-all", column.is_locked ? "bg-amber-500 border-amber-500 text-white" : "border-zinc-400 dark:border-zinc-600")}>
                    {column.is_locked && <Check size={10} strokeWidth={3} />}
                  </div>
                </button>
              )}
            </div>

            {/* Data Type Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Data Type</span>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 capitalize">{column.type.replace('_', ' ')}</span>
              </div>
              
              {/* Category Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer",
                      activeCategory === cat
                        ? "bg-indigo-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className={cn("grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-0.5", (isSystemList || column.is_locked) && "opacity-50 pointer-events-none")}>
                {filteredTypes.map((type) => (
                  <button 
                    key={type.id} 
                    onClick={() => { 
                      if (type.id === 'calculation') {
                        onUpdate({ type: 'calculation' });
                        onToggleMenu(false);
                        if (!column.calculation_formula) onOpenCalculator?.();
                      } else if (type.id === 'uuid') {
                        onUpdate({ type: 'uuid', uuid_prefix: column.uuid_prefix || '' });
                      } else if (type.id === 'autonumber') {
                        onUpdate({ 
                          type: 'autonumber', 
                          autonumber_prefix: column.autonumber_prefix ?? 'REC-', 
                          autonumber_padding: column.autonumber_padding ?? 4, 
                          autonumber_start: column.autonumber_start ?? 1 
                        });
                      } else if (type.id === 'currency') {
                        onUpdate({ type: 'currency', currency_symbol: column.currency_symbol || '$' });
                      } else if (type.id === 'status_pill') {
                        onUpdate({ 
                          type: 'status_pill', 
                          status_options: column.status_options || [
                            { id: 'st_1', label: 'Active', color: 'emerald' },
                            { id: 'st_2', label: 'Pending', color: 'amber' },
                            { id: 'st_3', label: 'Archived', color: 'zinc' }
                          ] 
                        });
                      } else {
                        onUpdate({ type: type.id }); 
                      }
                    }} 
                    className={cn(
                      "flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left truncate", 
                      column.type === type.id 
                        ? "bg-indigo-600 text-white shadow-xs font-semibold" 
                        : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    )}
                  >
                    <type.icon size={12} className="shrink-0" /> 
                    <span className="truncate">{type.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Type Specific Configuration Panels (Light & Dark Mode Compliant) */}
            {column.type === 'calculation' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Formula Logic</span>
                  {column.calculation_formula ? (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 font-bold">
                      Configured
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                      No Formula
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    onToggleMenu(false);
                    onOpenCalculator?.();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  <Calculator size={13} />
                  <span>{column.calculation_formula ? 'Edit Formula' : 'Configure Formula'}</span>
                </button>
                {column.calculation_formula && (
                  <div className="p-2 bg-zinc-50 dark:bg-zinc-950/80 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-400 truncate select-all" title={column.calculation_formula}>
                    {column.calculation_formula}
                  </div>
                )}
              </div>
            )}

            {column.type === 'uuid' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Unique ID Prefix</span>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="e.g. REC-, USR_" 
                    value={column.uuid_prefix || ''} 
                    onChange={(e) => onUpdate({ uuid_prefix: e.target.value })} 
                    className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-all font-mono" 
                  />
                </div>
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    onClick={() => {
                      onBackfillUUID?.();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-all cursor-pointer"
                  >
                    <KeyRound size={12} className="text-indigo-500 dark:text-indigo-400" />
                    <span>Fill Empty Rows Only</span>
                  </button>
                  <button
                    onClick={() => {
                      onRegenerateAllUUID?.();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 rounded-lg text-xs font-medium transition-all cursor-pointer"
                  >
                    <RefreshCw size={12} className="text-rose-500 dark:text-rose-400" />
                    <span>Overwrite &amp; Regenerate All</span>
                  </button>
                </div>
              </div>
            )}

            {column.type === 'autonumber' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Auto Number Settings</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[9px] text-zinc-500 font-semibold uppercase">Prefix</span>
                    <input 
                      type="text" 
                      placeholder="REC-" 
                      value={column.autonumber_prefix ?? 'REC-'} 
                      onChange={(e) => onUpdate({ autonumber_prefix: e.target.value })} 
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white font-mono mt-1" 
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-zinc-500 font-semibold uppercase">Digits</span>
                    <input 
                      type="number" 
                      min="1" 
                      max="10" 
                      value={column.autonumber_padding ?? 4} 
                      onChange={(e) => onUpdate({ autonumber_padding: parseInt(e.target.value) || 4 })} 
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white font-mono mt-1" 
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-zinc-500 font-semibold uppercase">Start</span>
                    <input 
                      type="number" 
                      min="1" 
                      value={column.autonumber_start ?? 1} 
                      onChange={(e) => onUpdate({ autonumber_start: parseInt(e.target.value) || 1 })} 
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white font-mono mt-1" 
                    />
                  </div>
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  Preview: {formatAutoNumber(0, column.autonumber_prefix ?? 'REC-', column.autonumber_padding ?? 4, column.autonumber_start ?? 1)}
                </div>
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    onClick={() => {
                      onBackfillAutoNumber?.(column.autonumber_prefix ?? 'REC-', column.autonumber_padding ?? 4, column.autonumber_start ?? 1);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-all cursor-pointer"
                  >
                    <ListOrdered size={12} className="text-indigo-500 dark:text-indigo-400" />
                    <span>Assign to Empty Rows Only</span>
                  </button>
                  <button
                    onClick={() => {
                      onRenumberAutoNumber?.(column.autonumber_prefix ?? 'REC-', column.autonumber_padding ?? 4, column.autonumber_start ?? 1);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-all cursor-pointer"
                  >
                    <RefreshCw size={12} className="text-indigo-500 dark:text-indigo-400" />
                    <span>Renumber All Rows</span>
                  </button>
                </div>
              </div>
            )}

            {column.type === 'currency' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Currency Symbol</span>
                <div className="flex gap-1.5 flex-wrap">
                  {['$', '€', '£', '¥', 'A$', 'C$', 'CHF', 'kr', 'R$'].map((sym) => (
                    <button
                      key={sym}
                      onClick={() => onUpdate({ currency_symbol: sym })}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-bold font-mono transition-all cursor-pointer",
                        (column.currency_symbol || '$') === sym
                          ? "bg-indigo-600 text-white"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
                <input 
                  type="text" 
                  placeholder="Custom symbol..." 
                  value={column.currency_symbol || '$'} 
                  onChange={(e) => onUpdate({ currency_symbol: e.target.value })} 
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white font-mono mt-1" 
                />
              </div>
            )}

            {column.type === 'linked_list' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1 flex items-center gap-1.5">
                  <Link2 size={11} className="text-indigo-500" />
                  <span>Linked List Settings</span>
                </span>
                <div>
                  <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                    Target List
                  </label>
                  <select
                    value={column.linked_list_id || ''}
                    onChange={(e) => onUpdate({ linked_list_id: e.target.value || undefined, linked_display_column_id: undefined })}
                    className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
                  >
                    <option value="">Select a list to link...</option>
                    {(allLists as GlobalList[])
                      .filter((l) => l.id !== currentListId)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                </div>

                {column.linked_list_id && (() => {
                  const targetList = (allLists as GlobalList[]).find((l) => l.id === column.linked_list_id);
                  const targetCols = targetList?.columns || [];
                  if (targetCols.length === 0) return null;
                  return (
                    <div>
                      <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">
                        Chip Display Column (optional)
                      </label>
                      <select
                        value={column.linked_display_column_id || ''}
                        onChange={(e) => onUpdate({ linked_display_column_id: e.target.value || undefined })}
                        className="w-full h-8 px-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
                      >
                        <option value="">Primary column ({targetCols[0]?.name || 'Default'})</option>
                        {targetCols.map((tc) => (
                          <option key={tc.id} value={tc.id}>
                            {tc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}
              </div>
            )}

            {column.type === 'status_pill' && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">Status Pills</span>
                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    <input 
                      type="text" 
                      placeholder="Status label..." 
                      value={newStatusLabel} 
                      onChange={(e) => setNewStatusLabel(e.target.value)} 
                      onKeyDown={(e) => e.key === 'Enter' && handleAddStatusOption()} 
                      className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500" 
                    />
                    <button 
                      onClick={handleAddStatusOption} 
                      className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  {/* Color Preset Palette */}
                  <div className="flex items-center gap-1.5 px-1 py-0.5">
                    {(['emerald', 'amber', 'rose', 'blue', 'indigo', 'purple', 'zinc', 'cyan'] as const).map((col) => (
                      <button
                        key={col}
                        onClick={() => setNewStatusColor(col)}
                        className={cn(
                          "w-5 h-5 rounded-full border-2 transition-transform cursor-pointer",
                          STATUS_COLOR_MAP[col]?.dot || 'bg-zinc-500',
                          newStatusColor === col ? "scale-110 border-zinc-900 dark:border-white ring-1 ring-indigo-500" : "border-transparent opacity-70 hover:opacity-100"
                        )}
                        title={col}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto custom-scrollbar pt-1">
                  {(column.status_options || []).map((opt: StatusPillOption) => {
                    const colorStyle = STATUS_COLOR_MAP[opt.color] || STATUS_COLOR_MAP.zinc;
                    return (
                      <div key={opt.id} className="flex items-center justify-between px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                          <span className={cn("w-2 h-2 rounded-full", colorStyle.dot)} />
                          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{opt.label}</span>
                        </div>
                        <button onClick={() => handleRemoveStatusOption(opt.id)} className="text-zinc-400 hover:text-rose-500 p-0.5 cursor-pointer">
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(column.type === 'choice' || column.type === 'multi_choice') && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1">
                  {column.type === 'multi_choice' ? 'Tag Options' : 'Choice Options'}
                </span>
                <div className="flex gap-2">
                  <input type="text" placeholder="Add option..." value={newOption} onChange={(e) => setNewOption(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddOption()} className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-all" />
                  <button onClick={handleAddOption} className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all cursor-pointer">
                    <Plus size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar">
                  {(column.options || []).map((opt: string) => (
                    <div key={opt} className="flex items-center gap-1.5 px-2 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-700">
                      <span>{opt}</span>
                      <button onClick={() => handleRemoveOption(opt)} className="text-zinc-400 hover:text-rose-500 cursor-pointer">
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

const SortableRow = ({ item, index, columns, columnWidths, rowHeight, members, onInspect, isInspected, onCellChange, onGridPaste, showHistory, showEffectiveCols = false, canManageLists = true, canRetireRow = true, isSelected = false, onToggleSelect, duplicateCellKeys, cellDiffMap, onRestore, onScheduleReplacement, activeEditingColId, setActiveEditingColId, onTab, isMenuOpen, onToggleMenu, onInsertAbove, onInsertBelow, onRetire, onContextMenu }: any) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const isEditingAnyCell = activeEditingColId !== null;
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const lifecycle = computeRowLifecycle(item);

  useEffect(() => {
    if (!isMenuOpen) return;
    const updatePosition = () => {
      const rect = menuBtnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuWidth = 204;
      const estimatedHeight = 230;
      const left = Math.max(12, Math.min(rect.left - menuWidth - 8, window.innerWidth - menuWidth - 12));
      const top = Math.max(12, Math.min(rect.top, window.innerHeight - estimatedHeight - 12));
      setMenuPos({ top, left });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isMenuOpen]);

  const style = { 
    transform: CSS.Translate.toString(transform), 
    transition, 
    opacity: isDragging ? 0.2 : 1, 
    zIndex: isDragging ? 1000 : (isEditingAnyCell || isMenuOpen ? 500 : 30),
    position: 'relative' as const
  };
  return (
    <tr ref={setNodeRef} style={style} className={cn("group transition-colors relative border-b border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40", (isInspected || isSelected) && "bg-indigo-500/10", lifecycle === 'retired' && "opacity-65 bg-zinc-50/40 dark:bg-zinc-950/30", lifecycle === 'scheduled' && "bg-blue-50/30 dark:bg-blue-950/15")}>
      <td className="p-0 w-14 text-center border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/30 dark:bg-zinc-900/30" style={{ height: rowHeight }}>
        {!showHistory && lifecycle !== 'retired' && canManageLists ? (
          <div className="w-full h-full flex items-center justify-center gap-1 px-1">
            {canRetireRow ? (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSelect?.()}
                aria-label={`Select row ${index}`}
                className={cn(
                  "rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer transition-opacity",
                  isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                )}
              />
            ) : (
              <Lock size={10} className="text-amber-500 shrink-0" />
            )}
            <button {...attributes} {...listeners} className="flex items-center justify-center cursor-grab active:cursor-grabbing group/handle">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 group-hover/handle:hidden">{index}</span>
              <GripVertical size={13} className="text-indigo-400 hidden group-hover/handle:block" />
            </button>
          </div>
        ) : (
          <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
            {item.is_system_row && <Lock size={9} className="text-amber-500" />}
            <span>{index}</span>
          </div>
        )}
      </td>
      {columns.map((col: any, colIdx: number) => {
        const isCoreSystemCol = !col.is_custom && !String(col.id || '').startsWith('col_');
        const isLockedKeyCell = Boolean(item.is_system_row && (isCoreSystemCol || col.is_locked));
        const previousDiffValue = cellDiffMap?.get(`${item.id}:${col.id}`);
        return (
          <td key={col.id} className="p-0 relative border-r border-zinc-200 dark:border-zinc-800 context-menu-trigger" style={{ width: columnWidths[col.id] || 160 }} onContextMenu={(e) => onContextMenu(e, col.id, colIdx)}>
            <CellEditor 
              column={col} 
              value={item.data?.[col.id]} 
              itemData={item.data} 
              allColumns={columns} 
              members={members}
              isDuplicate={Boolean(duplicateCellKeys?.has(`${item.id}:${col.id}`))}
              isLockedCell={isLockedKeyCell}
              previousDiffValue={previousDiffValue}
              onChange={(val: any) => onCellChange?.(col.id, val)}
              onGridPaste={(text: string) => onGridPaste?.(colIdx, text)}
              disabled={showHistory || lifecycle === 'retired' || !canManageLists || isLockedKeyCell} 
              isEditing={activeEditingColId === col.id} 
              setIsEditing={(editing: boolean) => setActiveEditingColId(editing ? col.id : null)} 
              onTab={onTab} 
            />
          </td>
        );
      })}
      {(showHistory || showEffectiveCols) && (
        <>
          <td className="px-3 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-xs">
            <span className={cn(
              "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border capitalize",
              lifecycle === 'active'
                ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                : lifecycle === 'scheduled'
                  ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
            )}>
              {lifecycle}
            </span>
          </td>
          <td className="px-3 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
            {item.valid_from ? new Date(item.valid_from).toLocaleDateString() : '—'}
          </td>
          <td className="px-3 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
            {item.valid_to ? new Date(item.valid_to).toLocaleDateString() : '—'}
          </td>
        </>
      )}
      {showHistory && (
        <>
          <td className="px-3 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 truncate max-w-[144px]" title={item.changed_by || ''}>
            {item.changed_by || '—'}
          </td>
          <td className="px-3 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 truncate max-w-[176px]" title={item.change_note || ''}>
            {item.change_note || '—'}
          </td>
        </>
      )}
      <td className="p-0 w-10 text-center bg-zinc-50/50 dark:bg-zinc-900/50 relative row-menu-container">
        <button ref={menuBtnRef} onClick={() => onToggleMenu(!isMenuOpen)} className={cn("p-1 rounded-lg transition-all cursor-pointer", isInspected || isMenuOpen ? "bg-indigo-600 text-white shadow-xs shadow-indigo-500/20" : "text-zinc-400 hover:text-indigo-500 hover:bg-zinc-100 dark:hover:bg-zinc-800")}>
          <MoreVertical size={13} />
        </button>
        {typeof document !== 'undefined' && createPortal(
          <AnimatePresence>
            {isMenuOpen && menuPos && (
              <motion.div
                initial={{ opacity: 0, x: 8, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 8, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                style={{ top: menuPos.top, left: menuPos.left }}
                className="row-menu-container fixed w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl z-[10050] overflow-hidden p-1.5 flex flex-col"
              >
                <button onClick={() => { onInspect(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-medium transition-all cursor-pointer">
                  <Info size={14} className="text-indigo-500" /> Inspect Row &amp; Timeline
                </button>
                {onScheduleReplacement && (
                  <button onClick={() => { onScheduleReplacement(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-medium transition-all cursor-pointer">
                    <CalendarClock size={14} /> Schedule Replacement
                  </button>
                )}
                {onRestore && (
                  <>
                    <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-1 mx-2" />
                    <button onClick={() => { onRestore(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-medium transition-all cursor-pointer">
                      <RotateCcw size={14} /> Restore Version
                    </button>
                  </>
                )}
                {canManageLists && !showHistory && (
                  <>
                    <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-1 mx-2" />
                    <button onClick={() => { onInsertAbove(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-medium transition-all cursor-pointer">
                      <ArrowUp size={14} className="text-zinc-400" /> Insert Row Above
                    </button>
                    <button onClick={() => { onInsertBelow(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-medium transition-all cursor-pointer">
                      <ArrowDown size={14} className="text-zinc-400" /> Insert Row Below
                    </button>
                    {canRetireRow && (
                      <>
                        <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-1 mx-2" />
                        <button onClick={() => { onRetire(); onToggleMenu(false); }} className="flex items-center gap-2.5 px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-medium transition-all cursor-pointer">
                          <Archive size={14} /> {item.is_system_row ? 'Hide Row' : 'Archive Row'}
                        </button>
                      </>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      </td>
    </tr>
  );
};

const CellEditor = ({ column, value, itemData, allColumns, members = [], isDuplicate = false, isLockedCell = false, previousDiffValue, onChange, onGridPaste, disabled, isEditing, setIsEditing, onTab }: any) => {
  const [localValue, setLocalValue] = useState<any>(value);
  const [copiedUUID, setCopiedUUID] = useState(false);
  const [choiceSearch, setChoiceSearch] = useState('');
  const [tagSearch, setTagSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const isInvalid = (column.required && (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0))) || isDuplicate;
  const lastCommittedValue = useRef<any>(value);

  const hasDropdown = column.type === 'choice' || column.type === 'multi_choice' || column.type === 'status_pill' || column.type === 'user' || column.type === 'date';

  useEffect(() => {
    if (!isEditing || !hasDropdown) return;
    const updatePosition = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dropW = Math.max(rect.width, column.type === 'date' ? 300 : column.type === 'user' ? 220 : 190);
      const estH = column.type === 'date' ? 340 : 260;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - dropW - 12));
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < estH && rect.top > estH
        ? Math.max(12, rect.top - estH - 4)
        : Math.min(rect.bottom + 4, window.innerHeight - 120);
      setDropdownPos({ top, left, width: Math.max(rect.width, 180) });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isEditing, hasDropdown, column.type]);

  useEffect(() => { 
    if (!isEditing) { 
      setLocalValue(value); 
      lastCommittedValue.current = value; 
    } 
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing && hasDropdown) {
      const handleClickOutside = (e: MouseEvent) => { 
        const target = e.target as Node;
        const inContainer = containerRef.current?.contains(target);
        const inDropdown = dropdownRef.current?.contains(target);
        if (!inContainer && !inDropdown) {
          handleCommit(localValue);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isEditing, localValue, hasDropdown]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value;
    if (column.type === 'number' || column.type === 'currency' || column.type === 'percentage') { 
      val = val.replace(/[^0-9.-]/g, ''); 
      const parts = val.split('.'); 
      if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join(''); 
      if (val.indexOf('-') > 0) val = val.replace(/-/g, ''); 
    }
    setLocalValue(val);
  };

  const handleCommit = (val: any) => {
    if (val === lastCommittedValue.current) { 
      setIsEditing(false); 
      return; 
    }
    let committedValue = val;
    if (column.type === 'number' || column.type === 'currency' || column.type === 'percentage') { 
      if (val === '' || val === null || val === undefined) { 
        committedValue = null; 
      } else { 
        const parsed = parseFloat(val); 
        committedValue = isNaN(parsed) ? null : parsed; 
      } 
    }
    lastCommittedValue.current = committedValue;
    setLocalValue(committedValue);
    onChange(committedValue);
    setIsEditing(false);
  };

  const handleToggle = () => { 
    if (disabled) return; 
    const nextVal = !value; 
    setLocalValue(nextVal); 
    lastCommittedValue.current = nextVal; 
    onChange(nextVal); 
  };

  const handleCopyUUID = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!value) return;
    navigator.clipboard.writeText(String(value));
    setCopiedUUID(true);
    toast.success('UUID copied to clipboard');
    setTimeout(() => setCopiedUUID(false), 2000);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      handleCommit(localValue);
      onTab(column.id, e.shiftKey);
    } else if (e.key === 'Enter') {
      handleCommit(localValue);
    } else if (e.key === 'Escape') {
      setLocalValue(value);
      setIsEditing(false);
    }
  };

  // 0. Cross-List Linked Row Column
  if (column.type === 'linked_list') {
    return (
      <LinkedListCell
        column={column}
        value={value}
        onChange={onChange}
        disabled={disabled}
        isEditing={isEditing}
        setIsEditing={setIsEditing}
      />
    );
  }

  // 1. Calculated Column
  if (column.type === 'calculation') {
    const calculatedValue = evaluateListFormula(column.calculation_formula, itemData || {}, allColumns || []);
    let displayStr = '-';
    if (calculatedValue !== null && calculatedValue !== undefined && calculatedValue !== '') {
      if (column.calculation_show_as_currency) {
        const num = Number(calculatedValue);
        const sym = column.calculation_currency_symbol || '$';
        displayStr = isNaN(num) ? `${sym}${calculatedValue}` : `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      } else {
        displayStr = typeof calculatedValue === 'number' ? calculatedValue.toLocaleString() : String(calculatedValue);
      }
    }

    return (
      <div 
        className="px-3 py-1.5 text-xs font-medium w-full h-full min-h-[36px] flex items-center justify-between group/cell relative z-10 bg-indigo-500/[0.03] text-zinc-800 dark:text-zinc-200 select-none cursor-default"
        title={column.calculation_formula ? `Formula: ${column.calculation_formula}` : 'No calculation formula set'}
      >
        <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{displayStr}</span>
        <span className="text-[9px] font-bold font-mono px-1 py-0.5 rounded bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0 ml-1">
          fx
        </span>
      </div>
    );
  }

  // 2. UUID / GUID Column
  if (column.type === 'uuid') {
    return (
      <div 
        ref={containerRef}
        className="px-2.5 py-1.5 w-full h-full min-h-[36px] flex items-center justify-between group/uuid relative z-10 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 select-none"
        title={value ? `Full UUID: ${value}` : 'No UUID'}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <KeyRound size={11} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
          {isEditing && !disabled ? (
            <input
              autoFocus
              type="text"
              value={localValue ?? ''}
              onChange={handleInputChange}
              onBlur={() => handleCommit(localValue)}
              onKeyDown={handleKeyDown}
              className="w-full bg-transparent text-xs font-mono font-medium text-zinc-900 dark:text-zinc-100 outline-none"
            />
          ) : (
            <span 
              onClick={() => !disabled && setIsEditing(true)} 
              className="font-mono text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate cursor-text"
            >
              {value ? String(value) : <span className="text-zinc-400 dark:text-zinc-500 italic">None</span>}
            </span>
          )}
        </div>
        {!isEditing && (
          <div className="flex items-center gap-1 opacity-0 group-hover/uuid:opacity-100 transition-opacity shrink-0 ml-1">
            {!disabled && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const newUuid = generateUUID(column.uuid_prefix);
                  onChange(newUuid);
                  toast.success('Generated new UUID for record');
                }}
                className="p-1 rounded bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 transition-colors cursor-pointer"
                title="Regenerate & overwrite UUID"
              >
                <RefreshCw size={11} />
              </button>
            )}
            {value && (
              <button
                onClick={handleCopyUUID}
                className="p-1 rounded bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 transition-colors cursor-pointer"
                title="Copy to clipboard"
              >
                {copiedUUID ? <Check size={11} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={11} />}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // 3. Auto-Sequence Column
  if (column.type === 'autonumber') {
    return (
      <div 
        ref={containerRef}
        className="px-3 py-1.5 w-full h-full min-h-[36px] flex items-center justify-between group/autonumber relative z-10 select-none bg-zinc-500/[0.02] hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40"
        title={`Auto-Sequence ID: ${value || 'Unassigned'}`}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <ListOrdered size={11} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
          {isEditing && !disabled ? (
            <input
              autoFocus
              type="text"
              value={localValue ?? ''}
              onChange={handleInputChange}
              onBlur={() => handleCommit(localValue)}
              onKeyDown={handleKeyDown}
              className="w-full bg-transparent text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 outline-none"
            />
          ) : (
            <span 
              onClick={() => !disabled && setIsEditing(true)} 
              className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate cursor-text"
            >
              {value || '-'}
            </span>
          )}
        </div>
      </div>
    );
  }

  // 4. Boolean Toggle
  if (column.type === 'boolean') {
    return (
      <div className="w-full h-full flex items-center justify-center p-1">
         <button onClick={handleToggle} disabled={disabled} className={cn("w-8 h-4 rounded-full relative transition-all border cursor-pointer", value ? "bg-indigo-600 border-indigo-500" : "bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700", disabled && "opacity-50 cursor-not-allowed")}>
            <motion.div animate={{ x: value ? 16 : 0 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} className={cn("absolute left-0.5 top-0.5 w-2.5 h-2.5 rounded-full shadow-xs", value ? "bg-white" : "bg-zinc-400 dark:bg-zinc-500")} />
         </button>
      </div>
    );
  }

  // 5. Contact fields (Email, Phone, URL action triggers when not editing)
  const isLinkField = column.type === 'email' || column.type === 'phone' || column.type === 'url';

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[36px] relative group/celleditor cursor-text"
      onClick={() => !disabled && !isEditing && setIsEditing(true)}
      onPaste={(e) => {
        if (disabled || !onGridPaste) return;
        const text = e.clipboardData?.getData('text/plain') || '';
        if (text.includes('\t') || text.includes('\n')) {
          if (onGridPaste(text)) {
            e.preventDefault();
            setIsEditing(false);
          }
        }
      }}
      title={isLockedCell ? 'Locked system key — cannot be edited' : previousDiffValue !== undefined ? `Changed from: ${previousDiffValue}` : undefined}
    >
       {!isEditing && (
         <div className={cn(
           "px-3 py-1.5 text-xs font-normal transition-colors w-full h-full min-h-[36px] flex items-center group/cell relative z-10", 
           disabled ? (isLockedCell ? "cursor-not-allowed" : "cursor-default") : (column.type === 'choice' || column.type === 'multi_choice' || column.type === 'status_pill' || column.type === 'user' || column.type === 'date' ? "cursor-pointer" : "cursor-text"), 
           isInvalid ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : previousDiffValue !== undefined ? "bg-amber-50/80 dark:bg-amber-500/15 text-zinc-900 dark:text-zinc-100 ring-1 ring-inset ring-amber-300/60 dark:ring-amber-500/30" : isLockedCell ? "bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-400" : "text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/50"
         )}>
            <div className="flex-1 truncate relative z-10 flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100 font-normal">
              {/* Special non-editing display formats */}
              {column.type === 'status_pill' && value ? (
                (() => {
                  const opt = (column.status_options || []).find((o: StatusPillOption) => o.label === value || o.id === value);
                  const colorKey = opt?.color || 'zinc';
                  const style = STATUS_COLOR_MAP[colorKey] || STATUS_COLOR_MAP.zinc;
                  return (
                    <span className={cn("px-2 py-0.5 text-[11px] font-bold rounded-full border flex items-center gap-1.5", style.bg, style.text, style.border)}>
                      <span className={cn("w-1.5 h-1.5 rounded-full", style.dot)} />
                      <span className="truncate">{opt?.label || value}</span>
                    </span>
                  );
                })()
              ) : column.type === 'multi_choice' && Array.isArray(value) && value.length > 0 ? (
                <div className="flex items-center gap-1 overflow-hidden">
                  {value.slice(0, 2).map((tag: string) => (
                    <span key={tag} className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 truncate">
                      {tag}
                    </span>
                  ))}
                  {value.length > 2 && (
                    <span className="px-1 py-0.5 text-[9px] font-bold rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 shrink-0">
                      +{value.length - 2}
                    </span>
                  )}
                </div>
              ) : column.type === 'user' && value ? (
                (() => {
                  const member = members.find((m: any) => m.id === value || m.email === value);
                  const name = member ? `${member.firstName || ''} ${member.familyName || ''}`.trim() || member.email : value;
                  return (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {member?.avatarUrl ? (
                          <img src={member.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <span className="truncate font-semibold text-xs text-zinc-900 dark:text-zinc-100">{name}</span>
                    </div>
                  );
                })()
              ) : (
                <span className="truncate text-zinc-900 dark:text-zinc-100 font-normal">{formatCellDisplay(column, value, itemData, members, allColumns)}</span>
              )}
            </div>

            {/* Quick Action Icons for Links / Contact */}
            {isLinkField && value && !disabled && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (column.type === 'email') window.open(`mailto:${value}`);
                  else if (column.type === 'phone') window.open(`tel:${value}`);
                  else if (column.type === 'url') window.open(String(value).startsWith('http') ? String(value) : `https://${value}`, '_blank');
                }}
                className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 hover:bg-zinc-200 dark:hover:bg-zinc-700 opacity-0 group-hover/cell:opacity-100 transition-opacity shrink-0 cursor-pointer ml-1"
                title={column.type === 'email' ? 'Send email' : column.type === 'phone' ? 'Call number' : 'Open link in new tab'}
              >
                {column.type === 'email' ? <Mail size={11} /> : column.type === 'phone' ? <Phone size={11} /> : <ExternalLink size={11} />}
              </button>
            )}

            {isLockedCell && (
              <Lock size={10} className="text-amber-500/70 opacity-60 group-hover/cell:opacity-100 ml-1.5 shrink-0 transition-opacity relative z-10" />
            )}
            {isInvalid && <AlertTriangle size={13} className="text-rose-500 ml-1.5 animate-pulse relative z-10 shrink-0" />}
            {(column.type === 'choice' || column.type === 'multi_choice' || column.type === 'status_pill' || column.type === 'user' || column.type === 'date') && !disabled && (
              <div className="text-zinc-500 dark:text-zinc-400 opacity-0 group-hover/cell:opacity-100 ml-1.5 shrink-0 transition-opacity relative z-10">
                {column.type === 'date' ? <Calendar size={11} /> : column.type === 'user' ? <User size={11} /> : <ChevronDown size={11} />}
              </div>
            )}
         </div>
       )}

       {isEditing && !disabled && (
          <div className={cn("absolute inset-0 z-[100] flex flex-col bg-white dark:bg-zinc-900 border-2 border-zinc-500 dark:border-zinc-400 shadow-xs rounded-none", column.type === 'date' && "bg-white dark:bg-zinc-900")}>
             <div className="flex-1 flex items-center px-3 relative h-full">
                {/* 1. Single Choice */}
                {column.type === 'choice' ? (
                  <div tabIndex={0} autoFocus onKeyDown={handleKeyDown} className="flex items-center justify-between w-full h-full cursor-pointer outline-none">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate pr-4">{localValue ?? 'Select...'}</span>
                    <ChevronDown size={12} className="text-zinc-400" />
                  </div>
                ) : 
                /* 2. Status Pill Picker */
                column.type === 'status_pill' ? (
                  <div tabIndex={0} autoFocus onKeyDown={handleKeyDown} className="flex items-center justify-between w-full h-full cursor-pointer outline-none">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate pr-4">{localValue ?? 'Select Status...'}</span>
                    <CircleDot size={12} className="text-zinc-400" />
                  </div>
                ) : 
                /* 3. Multi-Select Tags */
                column.type === 'multi_choice' ? (
                  <div tabIndex={0} autoFocus onKeyDown={handleKeyDown} className="flex items-center justify-between w-full h-full cursor-pointer outline-none">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate pr-4">
                      {Array.isArray(localValue) && localValue.length > 0 ? `${localValue.length} Selected` : 'Select Tags...'}
                    </span>
                    <Tag size={12} className="text-zinc-400" />
                  </div>
                ) : 
                /* 4. User Selector */
                column.type === 'user' ? (
                  <div tabIndex={0} autoFocus onKeyDown={handleKeyDown} className="flex items-center justify-between w-full h-full cursor-pointer outline-none">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate pr-4">
                      {localValue ? (() => {
                        const m = members.find((u: any) => u.id === localValue || u.email === localValue);
                        return m ? `${m.firstName || ''} ${m.familyName || ''}`.trim() || m.email : localValue;
                      })() : 'Select Member...'}
                    </span>
                    <User size={12} className="text-zinc-400" />
                  </div>
                ) : 
                /* 5. Date Popover */
                column.type === 'date' ? (
                  <div tabIndex={0} autoFocus onKeyDown={handleKeyDown} className="w-full h-full flex items-center outline-none">
                    <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 font-medium text-xs">
                      <Calendar size={12} className="text-zinc-400" />
                      <span>Select date...</span>
                    </div>
                  </div>
                ) : 
                /* 6. Numeric / Currency / Percentage / Text / Contact */
                (
                  <div className="flex items-center w-full h-full">
                    {column.type === 'currency' && (
                      <span className="text-xs font-bold text-zinc-400 mr-1 select-none">{column.currency_symbol || '$'}</span>
                    )}
                    <input 
                      autoFocus 
                      type={column.type === 'email' ? 'email' : column.type === 'phone' ? 'tel' : 'text'} 
                      inputMode={column.type === 'number' || column.type === 'currency' || column.type === 'percentage' ? 'decimal' : 'text'} 
                      value={localValue ?? ''} 
                      onChange={handleInputChange} 
                      onBlur={() => handleCommit(localValue)} 
                      onFocus={(e) => e.target.select()} 
                      onKeyDown={handleKeyDown} 
                      placeholder={column.type === 'percentage' ? 'e.g. 25' : column.type === 'email' ? 'name@domain.com' : ''}
                      className="w-full h-full bg-transparent text-xs font-normal text-zinc-900 dark:text-zinc-100 outline-none dark:[color-scheme:dark] relative z-20" 
                    />
                    {column.type === 'percentage' && (
                      <span className="text-xs font-bold text-zinc-400 ml-1 select-none">%</span>
                    )}
                  </div>
                )}
             </div>

             {/* Portaled Cell Dropdowns (never clipped by list table container) */}
             {typeof document !== 'undefined' && hasDropdown && dropdownPos && createPortal(
               <div
                 ref={dropdownRef}
                 style={{ top: dropdownPos.top, left: dropdownPos.left, minWidth: dropdownPos.width }}
                 className="fixed z-[10050]"
               >
                 {column.type === 'date' && (
                   <DateTimePopover value={localValue} onChange={handleCommit} onCancel={() => setIsEditing(false)} />
                 )}

                 {/* Single Choice Dropdown (with typeahead when > 6 options) */}
                 {column.type === 'choice' && (
                   <motion.div 
                     initial={{ opacity: 0, y: 4, scale: 0.98 }} 
                     animate={{ opacity: 1, y: 0, scale: 1 }} 
                     className="w-full min-w-[180px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden py-1"
                   >
                 {(column.options || []).length > 6 && (
                   <div className="px-2 pt-1 pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                     <div className="relative">
                       <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
                       <input
                         type="text"
                         placeholder="Search options..."
                         value={choiceSearch}
                         onChange={(e) => setChoiceSearch(e.target.value)}
                         className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg pl-6 pr-2 py-1 text-xs outline-none"
                       />
                     </div>
                   </div>
                 )}
                 <div className="max-h-64 overflow-y-auto custom-scrollbar bg-white dark:bg-zinc-900">
                   {(column.options || []).length === 0 ? (
                     <div className="px-4 py-3 text-[10px] font-bold uppercase text-zinc-400 italic">No options defined</div>
                   ) : (
                     (column.options || [])
                       .filter((opt: string) => !choiceSearch || opt.toLowerCase().includes(choiceSearch.toLowerCase()))
                       .map((opt: string) => (
                       <button 
                         key={opt} 
                         onClick={() => { setChoiceSearch(''); handleCommit(opt); }} 
                         className={cn(
                           "w-full text-left px-4 py-2 text-xs font-medium transition-all cursor-pointer", 
                           localValue === opt 
                             ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold" 
                             : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-200"
                         )}
                       >
                         {opt}
                       </button>
                     ))
                   )}
                 </div>
               </motion.div>
             )}

             {/* Status Pill Dropdown */}
             {column.type === 'status_pill' && (
               <motion.div 
                 initial={{ opacity: 0, y: 4, scale: 0.98 }} 
                 animate={{ opacity: 1, y: 0, scale: 1 }} 
                 className="w-full min-w-[160px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden py-1"
               >
                 <div className="max-h-64 overflow-y-auto custom-scrollbar bg-white dark:bg-zinc-900">
                   {(column.status_options || []).length === 0 ? (
                     <div className="px-4 py-3 text-[10px] font-bold uppercase text-zinc-400 italic">No status pills defined</div>
                   ) : (
                     (column.status_options || []).map((opt: StatusPillOption) => {
                       const style = STATUS_COLOR_MAP[opt.color] || STATUS_COLOR_MAP.zinc;
                       const isSelected = localValue === opt.label || localValue === opt.id;
                       return (
                         <button 
                           key={opt.id} 
                           onClick={() => handleCommit(opt.label)} 
                           className={cn(
                             "w-full text-left px-3.5 py-2 text-xs font-medium transition-all cursor-pointer flex items-center justify-between", 
                             isSelected 
                               ? "bg-zinc-100 dark:bg-zinc-800 font-semibold" 
                               : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                           )}
                         >
                           <span className={cn("px-2 py-0.5 text-[11px] font-bold rounded-full border flex items-center gap-1.5", style.bg, style.text, style.border)}>
                             <span className={cn("w-1.5 h-1.5 rounded-full", style.dot)} />
                             <span>{opt.label}</span>
                           </span>
                           {isSelected && <Check size={12} className="text-zinc-500" />}
                         </button>
                       );
                     })
                   )}
                 </div>
               </motion.div>
             )}

             {/* Multi-Select Tags Dropdown */}
             {column.type === 'multi_choice' && (
               <motion.div 
                 initial={{ opacity: 0, y: 4, scale: 0.98 }} 
                 animate={{ opacity: 1, y: 0, scale: 1 }} 
                 className="w-full min-w-[200px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden p-2 space-y-2"
               >
                 <div className="relative">
                   <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
                   <input
                     type="text"
                     placeholder="Filter tags..."
                     value={tagSearch}
                     onChange={(e) => setTagSearch(e.target.value)}
                     className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg pl-6 pr-7 py-1 text-xs outline-none"
                   />
                   {tagSearch && (
                     <button
                       type="button"
                       onClick={() => setTagSearch('')}
                       aria-label="Clear search"
                       className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                     >
                       <X size={12} />
                     </button>
                   )}
                 </div>
                 <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1">
                   {((column.options || []) as string[])
                     .filter(opt => !tagSearch || opt.toLowerCase().includes(tagSearch.toLowerCase()))
                     .map((opt: string) => {
                       const currentArr = Array.isArray(localValue) ? localValue : [];
                       const isChecked = currentArr.includes(opt);
                       return (
                         <button 
                           key={opt} 
                           onClick={() => {
                             const next = isChecked ? currentArr.filter(o => o !== opt) : [...currentArr, opt];
                             setLocalValue(next);
                           }} 
                           className={cn(
                             "w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center justify-between",
                             isChecked ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-semibold" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                           )}
                         >
                           <span className="truncate">{opt}</span>
                           <div className={cn("w-3.5 h-3.5 rounded border flex items-center justify-center", isChecked ? "bg-indigo-600 border-indigo-600 text-white" : "border-zinc-400")}>
                             {isChecked && <Check size={10} strokeWidth={3} />}
                           </div>
                         </button>
                       );
                     })}
                 </div>
                 <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
                   <button 
                     onClick={() => handleCommit(localValue)} 
                     className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                   >
                     Done
                   </button>
                 </div>
               </motion.div>
             )}

             {/* User / Member Picker Dropdown */}
             {column.type === 'user' && (
               <motion.div 
                 initial={{ opacity: 0, y: 4, scale: 0.98 }} 
                 animate={{ opacity: 1, y: 0, scale: 1 }} 
                 className="w-full min-w-[220px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden p-2 space-y-2"
               >
                 <div className="relative">
                   <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
                   <input
                     type="text"
                     placeholder="Search member..."
                     value={userSearch}
                     onChange={(e) => setUserSearch(e.target.value)}
                     className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg pl-6 pr-7 py-1 text-xs outline-none"
                   />
                   {userSearch && (
                     <button
                       type="button"
                       onClick={() => setUserSearch('')}
                       aria-label="Clear search"
                       className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                     >
                       <X size={12} />
                     </button>
                   )}
                 </div>
                 <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1">
                   {members
                     .filter((m: any) => {
                       if (!userSearch) return true;
                       const q = userSearch.toLowerCase();
                       return (m.firstName && m.firstName.toLowerCase().includes(q)) || 
                              (m.familyName && m.familyName.toLowerCase().includes(q)) || 
                              (m.email && m.email.toLowerCase().includes(q));
                     })
                     .map((m: any) => {
                       const name = `${m.firstName || ''} ${m.familyName || ''}`.trim() || m.email;
                       const isSelected = localValue === m.id || localValue === m.email;
                       return (
                         <button 
                           key={m.id} 
                           onClick={() => handleCommit(m.id)} 
                           className={cn(
                             "w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer flex items-center justify-between gap-2",
                             isSelected ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-semibold" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                           )}
                         >
                           <div className="flex items-center gap-2 min-w-0">
                             <div className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                               {m.avatarUrl ? (
                                 <img src={m.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" />
                               ) : (
                                 name.slice(0, 2).toUpperCase()
                               )}
                             </div>
                             <div className="truncate">
                               <div className="truncate text-xs font-medium">{name}</div>
                               <div className="text-[10px] text-zinc-400 truncate">{m.email}</div>
                             </div>
                           </div>
                           {isSelected && <Check size={12} className="text-indigo-600 shrink-0" />}
                         </button>
                       );
                     })}
                 </div>
               </motion.div>
             )}
               </div>,
               document.body
             )}
          </div>
       )}
    </div>
  );
};

const DateTimePopover = ({ value, onChange, onCancel }: any) => {
  const initialDate = value ? new Date(value) : new Date();
  const [currentMonth, setCurrentMonth] = useState(new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [time, setTime] = useState({ hour: initialDate.getHours(), minute: initialDate.getMinutes() });
  const daysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const days = useMemo(() => {
    const numDays = daysInMonth(currentMonth);
    const offset = firstDayOfMonth(currentMonth);
    const arr = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let i = 1; i <= numDays; i++) arr.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), i));
    return arr;
  }, [currentMonth]);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const handleApply = () => {
    const finalDate = new Date(selectedDate);
    finalDate.setHours(time.hour);
    finalDate.setMinutes(time.minute);
    onChange(finalDate.toISOString());
  };
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="w-[300px] bg-white dark:bg-zinc-950 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden p-4">
      <div className="flex flex-col space-y-3">
        <div className="flex items-center justify-between px-1">
          <button onClick={(e) => { e.stopPropagation(); setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)); }} className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer">
            <ChevronLeft size={16} className="text-zinc-500 dark:text-zinc-400" />
          </button>
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            {months[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </span>
          <button onClick={(e) => { e.stopPropagation(); setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)); }} className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer">
            <ChevronRight size={16} className="text-zinc-500 dark:text-zinc-400" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
            <div key={idx} className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 p-1">{d}</div>
          ))}
          {days.map((d, i) => d ? (
            <button key={i} onClick={(e) => { e.stopPropagation(); setSelectedDate(d); }} className={cn("p-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer", selectedDate.toDateString() === d.toDateString() ? "bg-indigo-600 text-white shadow-sm" : "text-zinc-700 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200")}>
              {d.getDate()}
            </button>
          ) : <div key={i} />)}
        </div>
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <Clock size={13} className="text-zinc-400 dark:text-zinc-500" />
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Time</span>
            </div>
            <div className="flex items-center gap-1">
              <input type="number" min="0" max="23" value={time.hour} onChange={(e) => setTime({ ...time, hour: parseInt(e.target.value) || 0 })} onClick={(e) => e.stopPropagation()} className="w-10 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 text-xs font-medium text-zinc-900 dark:text-zinc-200 outline-none focus:border-indigo-500 text-center" />
              <span className="text-zinc-400">:</span>
              <input type="number" min="0" max="59" value={time.minute} onChange={(e) => setTime({ ...time, minute: parseInt(e.target.value) || 0 })} onClick={(e) => e.stopPropagation()} className="w-10 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 text-xs font-medium text-zinc-900 dark:text-zinc-200 outline-none focus:border-indigo-500 text-center" />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={(e) => { e.stopPropagation(); onCancel(); }} className="flex-1 py-1.5 bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-all cursor-pointer">
              Cancel
            </button>
            <button onClick={(e) => { e.stopPropagation(); handleApply(); }} className="flex-1 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-medium hover:bg-indigo-700 shadow-xs transition-all cursor-pointer">
              Apply
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export const formatCellDisplay = (column: ListColumn, value: any, rowData?: Record<string, any>, members: any[] = [], allColumns: ListColumn[] = []) => {
  if (column.type === 'calculation') {
    const calculatedValue = rowData ? evaluateListFormula(column.calculation_formula, rowData, allColumns) : value;
    if (calculatedValue === null || calculatedValue === undefined || calculatedValue === '') return '-';
    if (column.calculation_show_as_currency) {
      const num = Number(calculatedValue);
      const sym = column.calculation_currency_symbol || '$';
      return isNaN(num) ? `${sym}${calculatedValue}` : `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return typeof calculatedValue === 'number' ? calculatedValue.toLocaleString() : String(calculatedValue);
  }
  if (column.type === 'currency') {
    if (value === null || value === undefined || value === '') return '-';
    const num = Number(value);
    const sym = column.currency_symbol || '$';
    return isNaN(num) ? `${sym}${value}` : `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (column.type === 'percentage') {
    if (value === null || value === undefined || value === '') return '-';
    return `${value}%`;
  }
  if (column.type === 'uuid') {
    return value || '-';
  }
  if (column.type === 'autonumber') {
    return value || '-';
  }
  if (column.type === 'multi_choice') {
    if (!Array.isArray(value) || value.length === 0) return '-';
    return value.join(', ');
  }
  if (column.type === 'status_pill') {
    return value || '-';
  }
  if (column.type === 'user') {
    if (!value) return '-';
    const member = members.find((m: any) => m.id === value || m.email === value);
    return member ? `${member.firstName || ''} ${member.familyName || ''}`.trim() || member.email : String(value);
  }
  if (value === undefined || value === null || value === '') return '-';
  if (column.type === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
};

const ConfirmationModal = ({ isOpen = true, title, message, confirmLabel, onConfirm, onCancel }: any) => {
  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onCancel}
      className="max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
    >
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/20 flex items-center justify-center shrink-0">
            <AlertTriangle size={16} />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      <div className="px-5 py-4 overflow-y-auto">
        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{message}</p>
      </div>

      <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors cursor-pointer"
        >
          {confirmLabel || 'Confirm'}
        </button>
      </div>
    </AuroraModal>
  );
};

const CreateListModal = ({ isOpen = true, onClose, onSubmit, data, setData, onSelectTemplate, onOpenBulkImport }: any) => {
  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
    >
      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">New List</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Create a reusable choice list or lookup table for your Modules and Forms.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col min-h-0 flex-1">
        <div className="px-5 py-4 space-y-4 overflow-y-auto custom-scrollbar">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">List Name</label>
            <input
              required
              type="text"
              placeholder="e.g. Application Types"
              value={data.name}
              onChange={(e) => setData({ ...data, name: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-xs font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Description</label>
            <textarea
              placeholder="What is this list used for?"
              value={data.description}
              onChange={(e) => setData({ ...data, description: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-xs font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 min-h-[72px] resize-none"
            />
          </div>

          {onSelectTemplate && (
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">Or start from a template</span>
              <div className="grid grid-cols-2 gap-2">
                {LIST_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onSelectTemplate(tpl)}
                    className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 text-left transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">{tpl.name}</div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">{tpl.rows.length} rows · {tpl.columns.length} columns</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {onOpenBulkImport && (
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="w-full py-2.5 px-3 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>Or Import from CSV / Spreadsheet</span>
            </button>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            Create List
          </button>
        </div>
      </form>
    </AuroraModal>
  );
};

