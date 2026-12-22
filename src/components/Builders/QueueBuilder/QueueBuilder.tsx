import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers, Settings, Filter, Table as TableIcon, Plus, Trash2,
  Sparkles, Check, Palette, Edit3, Sliders,
  Layout, Columns, Kanban, CreditCard, Maximize2, PanelRight, SlidersHorizontal,
  FolderKanban, Clock, Users, Shield, ArrowUp, ArrowDown, GitBranch, ListOrdered,
  Monitor, Tablet, Smartphone, ZoomIn, ZoomOut, RotateCcw, PanelLeftClose, PanelLeftOpen,
  PanelRightClose, PanelRightOpen, Search, ArrowLeft, X,
} from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { QueueEntity, ConditionalFormattingRule, QueueRoutingStrategy } from '../../../types/platform';
import { Button } from '../../UI/Primitives';
import { DynamicIcon } from '../../UI/DynamicIcon';
import { QueueRenderer } from './QueueRenderer';
import { RecordDetailView } from '../../../pages/Record/RecordDetailView';
import { GlobalMetricMultiPicker } from '../../UI/GlobalMetricConfigPanel';
import { GlobalMetricEmbedConfig } from '../../../types/kpi';
import { ConditionalFormattingModal } from '../../Builder/ConditionalFormattingModal';
import { flattenFields, slugify, cn, PRESET_FORMATTING_MAP } from '../../../lib/utils';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { API_BASE_URL } from '../../../config';
import { BuilderSaveButton } from '../Common/BuilderSaveButton';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { StudioLifecycleToolbar } from '../Common/StudioLifecycleControls';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { StudioDeviceFrame } from '../Common/StudioDeviceFrame';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import {
  StudioArtifactDetailsModal,
  StudioArtifactDetailsValues,
  isPlaceholderArtifactName,
  useArtifactDetailsGuard,
} from '../Common/StudioArtifactDetailsModal';
import { toast } from 'sonner';

export interface QueueBuilderProps {
  initialQueue?: QueueEntity | null;
  onSave: (queue: QueueEntity) => void;
  onCancel?: () => void;
  isSaving?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  onNameChange?: (name: string) => void;
  /** When true, the outer InContextBuilderModal top bar owns the breadcrumb title chip & create prompt */
  hostManagedDetails?: boolean;
  draftMode?: boolean;
  registerSaveAction?: (fn: (() => void) | null) => void;
}

const POPULAR_ICONS = [
  'ListOrdered', 'Inbox', 'ClipboardList', 'Layers', 'CheckSquare',
  'AlertCircle', 'Clock', 'Flame', 'Zap', 'ShieldAlert', 'Filter', 'Kanban', 'Columns',
];

const SLA_PRESETS = [
  { label: 'None', minutes: 0 },
  { label: '1h', minutes: 60 },
  { label: '4h', minutes: 240 },
  { label: '8h', minutes: 480 },
  { label: '24h', minutes: 1440 },
  { label: '48h', minutes: 2880 },
  { label: '72h', minutes: 4320 },
];

type InspectorTab = 'general' | 'routing' | 'views' | 'style';
type LeftPaletteTab = 'sources' | 'columns';

function extractInitialRules(initialQueue?: QueueEntity | null): any[] {
  const cond = initialQueue?.queueConfig?.conditions;
  if (!cond) return [];
  if (Array.isArray(cond)) return cond;
  if (Array.isArray(cond.rules)) return cond.rules;
  return [];
}

function extractInitialCombinator(initialQueue?: QueueEntity | null): 'AND' | 'OR' {
  const op = initialQueue?.queueConfig?.conditions?.logicalOperator;
  return String(op || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND';
}

export const QueueBuilder: React.FC<QueueBuilderProps> = ({
  initialQueue,
  onSave,
  onCancel,
  isSaving = false,
  onDirtyChange,
  onNameChange,
  hostManagedDetails = false,
  draftMode = false,
  registerSaveAction,
}) => {
  const { tenant, modules, members, teams } = usePlatform();
  const { session } = useAuth();
  const [workspaceRoles, setWorkspaceRoles] = useState<Array<{ id: string; name: string }>>([]);

  // 3-Column Visual Studio UI State
  const [leftTab, setLeftTab] = useState<LeftPaletteTab>('sources');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('general');
  const [selectedZone, setSelectedZone] = useState<'header' | 'rules' | 'kpis' | 'canvas'>('canvas');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState<number>(1);
  const [columnSearch, setColumnSearch] = useState('');
  const [showAICopilot, setShowAICopilot] = useState(false);
  const [canvasPreviewRecord, setCanvasPreviewRecord] = useState<any | null>(null);

  // Fetch workspace permission groups / roles for Queue Access Governance
  useEffect(() => {
    if (draftMode || !tenant?.id) return;
    let active = true;
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    fetch(`${API_BASE_URL}/api/roles`, {
      headers: {
        'x-tenant-id': tenant.id,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((res): Promise<any> => (res.ok ? res.json() : Promise.resolve([])))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : (Array.isArray(data?.roles) ? data.roles : []);
        setWorkspaceRoles(list.map((r: any) => ({ id: r.id, name: r.name || r.label || r.id })));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tenant?.id, session?.access_token, draftMode]);

  // Active custom business data modules only
  const activeCustomModules = useMemo(() => {
    return (modules || []).filter((m: any) => {
      if (m.type === 'PAGE' || m.type === 'REPORT') return false;
      if (m.enabled === false || m.status === 'INACTIVE') return false;
      if (m.type === 'PLATFORM' || m.type === 'SYSTEM') return false;
      if (m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
      if (m.config?.isPlatform || m.config?.isSystem) return false;
      const isPlatform = PLATFORM_MODULES.some(
        (pm) =>
          pm.id === m.id ||
          pm.id === m.templateId ||
          pm.name.toLowerCase() === m.name?.toLowerCase() ||
          pm.slug === m.templateId
      );
      if (isPlatform) return false;
      const lower = (m.name || '').toLowerCase();
      if (lower === 'my work' || lower === 'dashboard' || lower === 'my reports') return false;
      return true;
    });
  }, [modules]);

  // Core metadata
  const [name, setName] = useState(initialQueue?.name || 'New Queue');
  const [description, setDescription] = useState(initialQueue?.description || '');
  const [iconName, setIconName] = useState(initialQueue?.iconName || 'ListOrdered');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>(
    initialQueue?.status || 'PUBLISHED'
  );
  const [isUnifiedQueue, setIsUnifiedQueue] = useState(
    initialQueue?.isUnifiedQueue ?? (initialQueue?.moduleIds && initialQueue.moduleIds.length > 1) ?? false
  );
  const [moduleId, setModuleId] = useState<string>(
    initialQueue?.moduleId || (activeCustomModules[0]?.id || '')
  );
  const [moduleIds, setModuleIds] = useState<string[]>(
    initialQueue?.moduleIds ||
      (initialQueue?.moduleId ? [initialQueue.moduleId] : activeCustomModules[0]?.id ? [activeCustomModules[0].id] : [])
  );

  // Filter Rules, SLA & Sort
  const [logicalOperator, setLogicalOperator] = useState<'AND' | 'OR'>(() =>
    extractInitialCombinator(initialQueue)
  );
  const [rules, setRules] = useState<any[]>(() => extractInitialRules(initialQueue));
  const [slaMinutes, setSlaMinutes] = useState<number>(
    Number(initialQueue?.queueConfig?.slaMinutes) || 0
  );
  const [slaWarningPercent, setSlaWarningPercent] = useState<number>(
    Number(initialQueue?.queueConfig?.slaWarningPercent) || 75
  );
  const [defaultSortKey, setDefaultSortKey] = useState(
    initialQueue?.queueConfig?.defaultSort?.key || 'createdAt'
  );
  const [defaultSortDir, setDefaultSortDir] = useState<'asc' | 'desc'>(
    initialQueue?.queueConfig?.defaultSort?.direction || 'desc'
  );

  // Routing & Governance
  const [routingStrategy, setRoutingStrategy] = useState<QueueRoutingStrategy>(
    initialQueue?.routingStrategy || 'MANUAL'
  );
  const [assignedTeamIds, setAssignedTeamIds] = useState<string[]>(
    Array.isArray(initialQueue?.assignedTeamIds) ? initialQueue.assignedTeamIds : []
  );
  const [allowedRoleIds, setAllowedRoleIds] = useState<string[]>(
    Array.isArray(initialQueue?.allowedRoleIds) ? initialQueue.allowedRoleIds : []
  );
  const [includeRoutedRecords, setIncludeRoutedRecords] = useState<boolean>(
    initialQueue?.includeRoutedRecords !== undefined ? Boolean(initialQueue.includeRoutedRecords) : true
  );

  // Columns & Card Fields
  const [selectedColumns, setSelectedColumns] = useState<string[]>(() => {
    return (
      initialQueue?.queueConfig?.columns || [
        'id',
        'moduleId',
        'title',
        'status',
        'priority',
        'assigneeId',
        'createdAt',
      ]
    );
  });
  const [cardFields, setCardFields] = useState<string[]>(
    initialQueue?.queueConfig?.listSettings?.cardFields || [
      'status',
      'priority',
      'assigneeId',
      'createdAt',
    ]
  );

  // Layout & Detail Views
  const [listLayout, setListLayout] = useState<'table' | 'split' | 'kanban' | 'cards'>(
    initialQueue?.queueConfig?.listLayout || 'table'
  );
  const [kanbanGroupBy, setKanbanGroupBy] = useState<string>(
    initialQueue?.queueConfig?.listSettings?.kanbanGroupBy || 'status'
  );
  const [tableDensity, setTableDensity] = useState<'compact' | 'standard' | 'spacious'>(
    initialQueue?.queueConfig?.listSettings?.density || 'standard'
  );
  const [detailViewMode, setDetailViewMode] = useState<'page' | 'modal' | 'split'>(
    initialQueue?.queueConfig?.detailViewMode || (listLayout === 'split' ? 'split' : 'page')
  );
  const [detailLayoutType, setDetailLayoutType] = useState<
    'tabs' | 'split' | 'sidebar' | 'process' | 'accordion'
  >(initialQueue?.queueConfig?.detailLayoutType || 'tabs');
  const [showKpis, setShowKpis] = useState<boolean>(
    Boolean((initialQueue?.queueConfig as any)?.showKpis)
  );
  const [headerMetrics, setHeaderMetrics] = useState<GlobalMetricEmbedConfig[]>(
    Array.isArray((initialQueue?.queueConfig as any)?.headerMetrics)
      ? (initialQueue?.queueConfig as any).headerMetrics
      : []
  );

  // Conditional Formatting Rules
  const [formattingRules, setFormattingRules] = useState<ConditionalFormattingRule[]>(() => {
    return initialQueue?.queueConfig?.formattingRules || [];
  });
  const [editingFormattingRule, setEditingFormattingRule] = useState<ConditionalFormattingRule | null>(
    null
  );
  const [isFormattingModalOpen, setIsFormattingModalOpen] = useState(false);

  // Auto-sync initial moduleId when custom modules finish loading
  const autoSyncedModuleRef = React.useRef(false);
  useEffect(() => {
    let changed = false;
    if (!moduleId && activeCustomModules.length > 0) {
      setModuleId(activeCustomModules[0].id);
      changed = true;
    }
    if (
      (!moduleIds || moduleIds.length === 0 || (moduleIds.length === 1 && !moduleIds[0])) &&
      activeCustomModules.length > 0
    ) {
      setModuleIds([activeCustomModules[0].id]);
      changed = true;
    }
    if (changed) {
      autoSyncedModuleRef.current = true;
    }
  }, [activeCustomModules, moduleId, moduleIds]);

  // Complete dirty-state serialization
  const serializedQueueState = useMemo(
    () =>
      JSON.stringify({
        name,
        description,
        iconName,
        status,
        isUnifiedQueue,
        moduleId,
        moduleIds,
        logicalOperator,
        rules,
        slaMinutes,
        slaWarningPercent,
        defaultSortKey,
        defaultSortDir,
        routingStrategy,
        assignedTeamIds,
        allowedRoleIds,
        includeRoutedRecords,
        selectedColumns,
        cardFields,
        listLayout,
        kanbanGroupBy,
        tableDensity,
        detailViewMode,
        detailLayoutType,
        showKpis,
        headerMetrics,
        formattingRules,
      }),
    [
      name,
      description,
      iconName,
      status,
      isUnifiedQueue,
      moduleId,
      moduleIds,
      logicalOperator,
      rules,
      slaMinutes,
      slaWarningPercent,
      defaultSortKey,
      defaultSortDir,
      routingStrategy,
      assignedTeamIds,
      allowedRoleIds,
      includeRoutedRecords,
      selectedColumns,
      cardFields,
      listLayout,
      kanbanGroupBy,
      tableDensity,
      detailViewMode,
      detailLayoutType,
      showKpis,
      headerMetrics,
      formattingRules,
    ]
  );

  const baselineQueueSnapshotRef = React.useRef<string | null>(null);
  const lastQueueIdRef = React.useRef<string | undefined>(initialQueue?.id);
  const [isDirty, setIsDirty] = useState(false);

  // AI Sidebar one-click proposal handler
  useEffect(() => {
    const onApplyQueueProposal = (evt: Event) => {
      const prop = (evt as CustomEvent).detail;
      if (!prop || typeof prop !== 'object') return;
      if (prop.name) setName(String(prop.name));
      if (prop.description !== undefined) setDescription(String(prop.description));
      if (prop.logicalOperator === 'AND' || prop.logicalOperator === 'OR') setLogicalOperator(prop.logicalOperator);
      if (Array.isArray(prop.rules)) {
        setRules(
          prop.rules.map((r: any, idx: number) => ({
            id: r?.id || `rule_ai_${Date.now()}_${idx}`,
            field: String(r?.field || 'status'),
            operator: String(r?.operator || 'equals'),
            value: r?.value ?? '',
          }))
        );
      }
      if (typeof prop.slaMinutes === 'number' && prop.slaMinutes > 0) setSlaMinutes(prop.slaMinutes);
      if (typeof prop.slaWarningPercent === 'number' && prop.slaWarningPercent > 0) setSlaWarningPercent(prop.slaWarningPercent);
      if (prop.defaultSortKey) setDefaultSortKey(String(prop.defaultSortKey));
      if (prop.defaultSortDir === 'asc' || prop.defaultSortDir === 'desc') setDefaultSortDir(prop.defaultSortDir);
      if (prop.routingStrategy) setRoutingStrategy(prop.routingStrategy as QueueRoutingStrategy);
      if (['table', 'split', 'kanban', 'cards'].includes(prop.listLayout)) setListLayout(prop.listLayout);
      if (['compact', 'standard', 'spacious'].includes(prop.tableDensity)) setTableDensity(prop.tableDensity);
      if (Array.isArray(prop.selectedColumns) && prop.selectedColumns.length > 0) setSelectedColumns(prop.selectedColumns.map(String));
      toast.success(prop.summary || 'Applied AI proposal to Queue Studio');
    };
    window.addEventListener('aurora:apply_queue_changes', onApplyQueueProposal);
    return () => window.removeEventListener('aurora:apply_queue_changes', onApplyQueueProposal);
  }, []);

  useEffect(() => {
    if (
      baselineQueueSnapshotRef.current === null ||
      lastQueueIdRef.current !== initialQueue?.id
    ) {
      baselineQueueSnapshotRef.current = serializedQueueState;
      lastQueueIdRef.current = initialQueue?.id;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    if (autoSyncedModuleRef.current) {
      baselineQueueSnapshotRef.current = serializedQueueState;
      autoSyncedModuleRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedQueueState !== baselineQueueSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedQueueState, initialQueue?.id]);

  // Target Module IDs
  const currentTargetModuleIds = useMemo(() => {
    if (isUnifiedQueue) {
      const filtered = moduleIds.filter(Boolean);
      return filtered.length > 0
        ? filtered
        : activeCustomModules[0]?.id
          ? [activeCustomModules[0].id]
          : [];
    }
    const single = moduleId || activeCustomModules[0]?.id;
    return single ? [single] : [];
  }, [isUnifiedQueue, moduleIds, moduleId, activeCustomModules]);

  // Available Fields across target modules
  const availableFields = useMemo(() => {
    const list: { id: string; label: string; group: string; type?: string; options?: string[] }[] = [
      { id: 'status', label: 'Status', group: 'Standard Fields', type: 'select', options: ['New', 'Open', 'In Progress', 'Under Review', 'Waiting', 'Completed', 'Closed'] },
      { id: 'priority', label: 'Priority', group: 'Standard Fields', type: 'select', options: ['Critical', 'Urgent', 'High', 'Medium', 'Low'] },
      { id: 'assigneeId', label: 'Assigned To', group: 'Standard Fields', type: 'user' },
      { id: 'title', label: 'Record Title', group: 'Standard Fields', type: 'text' },
      { id: 'id', label: 'Record ID', group: 'Standard Fields', type: 'text' },
      { id: 'queueId', label: 'Routed Queue ID', group: 'Queue Fields', type: 'text' },
      { id: 'createdAt', label: 'Created Date', group: 'Standard Fields', type: 'date' },
      { id: 'updatedAt', label: 'Last Updated', group: 'Standard Fields', type: 'date' },
      { id: 'currentUser.memberId', label: 'Signed-in Person (Me)', group: 'Current User', type: 'variable' },
    ];

    currentTargetModuleIds.forEach((mId) => {
      const mod = modules.find((m: any) => m.id === mId);
      if (mod && mod.layout) {
        const flat = flattenFields(mod.layout);
        flat.forEach((f: any) => {
          if (!list.some((item) => item.id === f.id)) {
            const rawOpts = Array.isArray(f.options)
              ? f.options.map((o: any) => (typeof o === 'string' ? o : o?.label || o?.value)).filter(Boolean)
              : undefined;
            list.push({
              id: f.id,
              label: isUnifiedQueue ? `${f.label || f.name} (${mod.name})` : `${f.label || f.name}`,
              group: `${mod.name} Fields`,
              type: f.type,
              options: rawOpts,
            });
          }
        });
      }
    });

    return list;
  }, [currentTargetModuleIds, modules, isUnifiedQueue]);

  // Available Columns Options
  const availableColumnOptions = useMemo(() => {
    const standardCols = [
      { id: 'id', label: 'Record ID', group: 'Standard' },
      { id: 'moduleId', label: 'Source Module', group: 'Standard' },
      { id: 'title', label: 'Record Title', group: 'Standard' },
      { id: 'status', label: 'Status', group: 'Standard' },
      { id: 'priority', label: 'Priority', group: 'Standard' },
      { id: 'assigneeId', label: 'Assigned To', group: 'Standard' },
      { id: 'createdAt', label: 'Created Date', group: 'Standard' },
      { id: 'updatedAt', label: 'Last Updated', group: 'Standard' },
    ];

    const customCols: { id: string; label: string; group: string }[] = [];
    currentTargetModuleIds.forEach((mId) => {
      const mod = modules.find((m: any) => m.id === mId);
      if (mod && mod.layout) {
        const flat = flattenFields(mod.layout);
        flat.forEach((f: any) => {
          if (!standardCols.some((c) => c.id === f.id) && !customCols.some((c) => c.id === f.id)) {
            customCols.push({
              id: f.id,
              label: `${f.label || f.name}`,
              group: mod.name,
            });
          }
        });
      }
    });

    return [...standardCols, ...customCols];
  }, [currentTargetModuleIds, modules]);

  const filteredColumnOptions = useMemo(() => {
    const q = columnSearch.trim().toLowerCase();
    if (!q) return availableColumnOptions;
    return availableColumnOptions.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [availableColumnOptions, columnSearch]);

  const detailsGuard = useArtifactDetailsGuard('Queue', name);

  useEffect(() => {
    if (!hostManagedDetails || !initialQueue) return;
    if (initialQueue.name !== undefined && initialQueue.name !== name) {
      setName(initialQueue.name);
    }
    if (initialQueue.description !== undefined && initialQueue.description !== description) {
      setDescription(initialQueue.description);
    }
  }, [hostManagedDetails, initialQueue?.name, initialQueue?.description]);

  // Complete Studio Lifecycle snapshot & restore
  const queueLifecycle = useStudioLifecycle({
    studioType: 'queue',
    artifactId: initialQueue?.id || null,
    artifactName: name || 'Untitled Queue',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      description,
      iconName,
      status,
      isUnifiedQueue,
      moduleId,
      moduleIds,
      logicalOperator,
      rules,
      slaMinutes,
      slaWarningPercent,
      defaultSortKey,
      defaultSortDir,
      routingStrategy,
      assignedTeamIds,
      allowedRoleIds,
      includeRoutedRecords,
      selectedColumns,
      cardFields,
      listLayout,
      kanbanGroupBy,
      tableDensity,
      detailViewMode,
      detailLayoutType,
      showKpis,
      headerMetrics,
      formattingRules,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (snap.iconName) setIconName(snap.iconName);
      if (snap.status) setStatus(snap.status);
      if (snap.isUnifiedQueue !== undefined) setIsUnifiedQueue(Boolean(snap.isUnifiedQueue));
      if (snap.moduleId !== undefined) setModuleId(snap.moduleId);
      if (Array.isArray(snap.moduleIds)) setModuleIds(snap.moduleIds);
      if (snap.logicalOperator) setLogicalOperator(snap.logicalOperator);
      if (Array.isArray(snap.rules)) setRules(snap.rules);
      if (snap.slaMinutes !== undefined) setSlaMinutes(Number(snap.slaMinutes) || 0);
      if (snap.slaWarningPercent !== undefined) setSlaWarningPercent(Number(snap.slaWarningPercent) || 75);
      if (snap.defaultSortKey) setDefaultSortKey(snap.defaultSortKey);
      if (snap.defaultSortDir) setDefaultSortDir(snap.defaultSortDir);
      if (snap.routingStrategy) setRoutingStrategy(snap.routingStrategy);
      if (Array.isArray(snap.assignedTeamIds)) setAssignedTeamIds(snap.assignedTeamIds);
      if (Array.isArray(snap.allowedRoleIds)) setAllowedRoleIds(snap.allowedRoleIds);
      if (snap.includeRoutedRecords !== undefined) setIncludeRoutedRecords(Boolean(snap.includeRoutedRecords));
      if (Array.isArray(snap.selectedColumns)) setSelectedColumns(snap.selectedColumns);
      if (Array.isArray(snap.cardFields)) setCardFields(snap.cardFields);
      if (snap.listLayout) setListLayout(snap.listLayout);
      if (snap.kanbanGroupBy) setKanbanGroupBy(snap.kanbanGroupBy);
      if (snap.tableDensity) setTableDensity(snap.tableDensity);
      if (snap.detailViewMode) setDetailViewMode(snap.detailViewMode);
      if (snap.detailLayoutType) setDetailLayoutType(snap.detailLayoutType);
      if (snap.showKpis !== undefined) setShowKpis(Boolean(snap.showKpis));
      if (Array.isArray(snap.headerMetrics)) setHeaderMetrics(snap.headerMetrics);
      if (Array.isArray(snap.formattingRules)) setFormattingRules(snap.formattingRules);
    },
    onPersistDraft: async () => {
      handleSaveClick();
    },
  });

  // Handle Save
  const handleSaveClick = (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        handleSaveClick(vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = (override?.description ?? description).trim();
    if (!effectiveName) {
      toast.error('Please enter a queue name');
      return;
    }

    const effectiveModuleIds = currentTargetModuleIds;
    if (effectiveModuleIds.length === 0) {
      toast.error('Please select at least one source module');
      return;
    }

    const effectiveModuleId = isUnifiedQueue ? undefined : moduleId || effectiveModuleIds[0];

    const payload: QueueEntity = {
      id: initialQueue?.id || `queue_${Date.now()}`,
      tenantId: tenant?.id || '',
      name: effectiveName,
      slug: slugify(effectiveName),
      description: effectiveDescription,
      iconName,
      isGlobal: true,
      isUnifiedQueue,
      moduleId: effectiveModuleId,
      moduleName: effectiveModuleId
        ? modules.find((m: any) => m.id === effectiveModuleId)?.name
        : undefined,
      moduleIds: effectiveModuleIds,
      routingStrategy,
      assignedTeamIds,
      allowedRoleIds,
      includeRoutedRecords,
      queueConfig: {
        conditions: {
          type: 'group',
          logicalOperator,
          rules: rules.filter((r) => r.fieldId),
        },
        columns:
          selectedColumns.length > 0
            ? selectedColumns
            : ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'],
        defaultSort: { key: defaultSortKey, direction: defaultSortDir },
        slaMinutes: slaMinutes > 0 ? slaMinutes : undefined,
        slaWarningPercent,
        formattingRules,
        listLayout,
        listSettings: {
          kanbanGroupBy,
          cardFields,
          density: tableDensity,
        },
        detailViewMode,
        detailLayoutType,
        showKpis,
        headerMetrics,
      },
      version: (initialQueue?.version || 0) + 1,
      status,
      updatedAt: new Date().toISOString(),
    };

    baselineQueueSnapshotRef.current = serializedQueueState;
    setIsDirty(false);
    onDirtyChange?.(false);
    onSave(payload);
  };

  useEffect(() => {
    registerSaveAction?.(() => handleSaveClick());
    return () => registerSaveAction?.(null);
  }, [registerSaveAction, serializedQueueState, name, description]);

  // Live Interactive Queue Draft Entity rendered directly on the center canvas
  const previewDraftQueue = useMemo<QueueEntity>(
    () => ({
      id: initialQueue?.id || 'temp-preview-queue',
      tenantId: tenant?.id || '',
      name: name || 'Untitled Queue',
      description,
      iconName,
      isGlobal: true,
      isUnifiedQueue,
      moduleId: isUnifiedQueue ? undefined : moduleId,
      moduleIds: currentTargetModuleIds,
      routingStrategy,
      assignedTeamIds,
      allowedRoleIds,
      includeRoutedRecords,
      queueConfig: {
        conditions: {
          type: 'group',
          logicalOperator,
          rules: rules.filter((r) => r.fieldId),
        },
        columns: selectedColumns,
        defaultSort: { key: defaultSortKey, direction: defaultSortDir },
        slaMinutes: slaMinutes > 0 ? slaMinutes : undefined,
        slaWarningPercent,
        formattingRules,
        listLayout,
        listSettings: {
          kanbanGroupBy,
          cardFields,
          density: tableDensity,
        },
        detailViewMode,
        detailLayoutType,
        showKpis,
        headerMetrics,
      },
      status,
    }),
    [
      initialQueue,
      tenant?.id,
      name,
      description,
      iconName,
      isUnifiedQueue,
      moduleId,
      currentTargetModuleIds,
      routingStrategy,
      assignedTeamIds,
      allowedRoleIds,
      includeRoutedRecords,
      logicalOperator,
      rules,
      selectedColumns,
      defaultSortKey,
      defaultSortDir,
      slaMinutes,
      slaWarningPercent,
      formattingRules,
      listLayout,
      kanbanGroupBy,
      cardFields,
      tableDensity,
      detailViewMode,
      detailLayoutType,
      showKpis,
      headerMetrics,
      status,
    ]
  );

  const moveColumn = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= selectedColumns.length) return;
    const next = [...selectedColumns];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    setSelectedColumns(next);
  };

  const getColumnLabel = (colId: string) =>
    availableColumnOptions.find((c) => c.id === colId)?.label || colId;

  const getFieldLabel = (fieldId: string) =>
    availableFields.find((f) => f.id === fieldId)?.label || fieldId;

  const handleSelectLayout = (next: 'table' | 'split' | 'kanban' | 'cards') => {
    setListLayout(next);
    setCanvasPreviewRecord(null);
    if (next === 'split' && detailViewMode !== 'split') setDetailViewMode('split');
    else if (next !== 'split' && detailViewMode === 'split') setDetailViewMode('page');
  };

  const focusInspector = (tab: InspectorTab, zone: 'header' | 'rules' | 'kpis' | 'canvas') => {
    setSelectedZone(zone);
    setInspectorTab(tab);
    if (rightCollapsed) setRightCollapsed(false);
  };

  const canvasToolbar = (
    <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
      {/* Left: View Style Switcher */}
      <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60">
        {[
          { id: 'table' as const, label: 'Table', icon: TableIcon },
          { id: 'split' as const, label: 'Split', icon: Columns },
          { id: 'kanban' as const, label: 'Kanban', icon: Kanban },
          { id: 'cards' as const, label: 'Cards', icon: CreditCard },
        ].map((v) => {
          const VIcon = v.icon;
          const active = listLayout === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => handleSelectLayout(v.id)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
              title={`${v.label} view`}
            >
              <VIcon size={12} />
              <span>{v.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Device Viewport Switcher + Zoom Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60">
          {[
            { id: 'desktop' as const, icon: Monitor, title: 'Desktop width' },
            { id: 'tablet' as const, icon: Tablet, title: 'Tablet width' },
            { id: 'mobile' as const, icon: Smartphone, title: 'Mobile width' },
          ].map((vp) => {
            const VpIcon = vp.icon;
            return (
              <button
                key={vp.id}
                type="button"
                onClick={() => setViewport(vp.id)}
                title={vp.title}
                className={cn(
                  'p-1 rounded-md transition-colors cursor-pointer',
                  viewport === vp.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <VpIcon size={13} />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut size={12} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-indigo-600 cursor-pointer min-w-[40px] text-center"
            title="Reset zoom to 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn size={12} />
          </button>
        </div>
      </div>
    </div>
  );

  const routingBadgeLabel =
    routingStrategy === 'ROUND_ROBIN'
      ? 'Round Robin'
      : routingStrategy === 'LEAST_LOADED'
        ? 'Least Loaded'
        : 'Manual Pull';

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white overflow-hidden">
      {/* Unified Single Top Bar (48px) — Matches Module, Form, Search, Page & Menu Studios */}
      {!hostManagedDetails ? (
        <BuilderTopBar
          builderName="Queue Studio"
          builderIcon={ListOrdered}
          isDirty={isDirty}
          artifactDetails={{
            artifactType: 'Queue',
            name: name || 'New Queue',
            description,
            placeholder: 'Untitled Queue',
            promptOnLaunch: Boolean(
              !initialQueue?.id && !draftMode && isPlaceholderArtifactName(name || 'New Queue', 'Queue')
            ),
            onCancelCreate: () => onCancel?.(),
            onUpdate: ({ name: nextName, description: nextDesc }) => {
              setName(nextName);
              setDescription(nextDesc);
              onNameChange?.(nextName);
            },
            externalOpen: detailsGuard.isGuardOpen,
            externalPromptMessage: detailsGuard.guardPromptMessage,
            onExternalConfirm: (vals) => {
              setName(vals.name);
              setDescription(vals.description);
              onNameChange?.(vals.name);
              detailsGuard.handleGuardConfirm(vals);
            },
            onExternalClose: () => detailsGuard.handleGuardClose(),
          }}
          right={
            <button
              type="button"
              onClick={() => setShowAICopilot((prev) => !prev)}
              className={cn(
                'h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer border',
                showAICopilot
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Open Aurora AI Copilot"
            >
              <Sparkles size={13} />
              <span className="hidden xl:inline">AI Copilot</span>
            </button>
          }
          lifecycle={!draftMode ? queueLifecycle : undefined}
          onSave={() => handleSaveClick()}
          isSaving={isSaving}
          onClose={onCancel}
        />
      ) : (
        /* Compact toolbar when embedded inside Solution Studio's InContextBuilderModal */
        <div className="h-11 flex items-center justify-end gap-2 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
          <button
            type="button"
            onClick={() => setShowAICopilot((prev) => !prev)}
            className={cn(
              'h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer border',
              showAICopilot
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                : 'text-zinc-600 dark:text-zinc-300 border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800'
            )}
          >
            <Sparkles size={13} />
            <span className="hidden lg:inline">AI Copilot</span>
          </button>
          <BuilderSaveButton onClick={() => handleSaveClick()} hasChanges={isDirty} isSaving={isSaving} />
          {!draftMode && <StudioLifecycleToolbar lifecycle={queueLifecycle} />}
        </div>
      )}

      {/* 3-Column Interactive Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* ================= LEFT PALETTE: Sources, Rules & Columns ================= */}
        {!leftCollapsed ? (
          <aside className="w-[280px] shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col min-h-0">
            {/* Palette Header & Switcher — aligned to h-11 */}
            <div className="h-11 px-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex-1 grid grid-cols-2 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLeftTab('sources')}
                  className={cn(
                    'py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                    leftTab === 'sources'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  )}
                >
                  Data & Rules
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('columns')}
                  className={cn(
                    'py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                    leftTab === 'columns'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  )}
                >
                  Columns ({selectedColumns.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLeftCollapsed(true)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Collapse left panel"
              >
                <PanelLeftClose size={14} />
              </button>
            </div>

            {/* Palette Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-5 custom-scrollbar">
              {leftTab === 'sources' ? (
                <>
                  {/* Data Sources */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Layers size={13} className="text-indigo-500" /> Data Sources
                      </span>
                      <div className="inline-flex bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-md text-[10px]">
                        <button
                          type="button"
                          onClick={() => setIsUnifiedQueue(false)}
                          className={cn(
                            'px-2 py-0.5 rounded font-medium cursor-pointer',
                            !isUnifiedQueue
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500'
                          )}
                        >
                          Single
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsUnifiedQueue(true)}
                          className={cn(
                            'px-2 py-0.5 rounded font-medium cursor-pointer',
                            isUnifiedQueue
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500'
                          )}
                        >
                          Multi
                        </button>
                      </div>
                    </div>

                    {!isUnifiedQueue ? (
                      <select
                        value={moduleId}
                        onChange={(e) => setModuleId(e.target.value)}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-500"
                      >
                        <option value="">Select a module...</option>
                        {activeCustomModules.map((m: any) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="bg-zinc-50/70 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 max-h-40 overflow-y-auto space-y-1 custom-scrollbar">
                        {activeCustomModules.map((m: any) => {
                          const checked = moduleIds.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className="flex items-center gap-2 px-1.5 py-1 rounded text-xs cursor-pointer hover:bg-white dark:hover:bg-zinc-900"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setModuleIds(
                                    e.target.checked
                                      ? [...moduleIds, m.id]
                                      : moduleIds.filter((id) => id !== m.id)
                                  )
                                }
                                className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="truncate text-zinc-700 dark:text-zinc-300">{m.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Matching Rules (Live Filters) */}
                  <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Filter size={13} className="text-indigo-500" /> Matching Rules
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRules([
                            ...rules,
                            { fieldId: '', fieldType: 'field', operator: 'equals', value: '', valueType: 'literal' },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                      >
                        <Plus size={12} /> Add
                      </button>
                    </div>

                    {rules.length > 1 && (
                      <div className="inline-flex bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-md text-[10px]">
                        <button
                          type="button"
                          onClick={() => setLogicalOperator('AND')}
                          className={cn(
                            'px-2 py-0.5 rounded font-medium cursor-pointer',
                            logicalOperator === 'AND'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500'
                          )}
                        >
                          Match all
                        </button>
                        <button
                          type="button"
                          onClick={() => setLogicalOperator('OR')}
                          className={cn(
                            'px-2 py-0.5 rounded font-medium cursor-pointer',
                            logicalOperator === 'OR'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500'
                          )}
                        >
                          Match any
                        </button>
                      </div>
                    )}

                    {rules.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 text-center space-y-1">
                        <p className="text-[11px] text-zinc-500">Showing all records from source module(s).</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {rules.map((rule, idx) => {
                          const selectedFieldMeta = availableFields.find((f) => f.id === rule.fieldId);
                          const hideValue = rule.operator === 'is_empty' || rule.operator === 'not_empty';
                          return (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg bg-zinc-50/80 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-medium text-zinc-400">
                                  {idx === 0 ? 'Where' : logicalOperator === 'AND' ? 'And' : 'Or'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setRules(rules.filter((_, i) => i !== idx))}
                                  className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                                  title="Remove rule"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                              <select
                                value={rule.fieldId || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const isVar = val.startsWith('currentUser.');
                                  const updated = [...rules];
                                  updated[idx] = { ...updated[idx], fieldId: val, fieldType: isVar ? 'variable' : 'field' };
                                  setRules(updated);
                                }}
                                className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] outline-none focus:border-indigo-500"
                              >
                                <option value="">Choose field...</option>
                                {Array.from(new Set(availableFields.map((f) => f.group))).map((grp) => (
                                  <optgroup key={grp} label={grp}>
                                    {availableFields
                                      .filter((f) => f.group === grp)
                                      .map((f) => (
                                        <option key={f.id} value={f.id}>
                                          {f.label}
                                        </option>
                                      ))}
                                  </optgroup>
                                ))}
                              </select>
                              <select
                                value={rule.operator || 'equals'}
                                onChange={(e) => {
                                  const updated = [...rules];
                                  updated[idx] = { ...updated[idx], operator: e.target.value };
                                  setRules(updated);
                                }}
                                className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] outline-none focus:border-indigo-500"
                              >
                                <option value="equals">is</option>
                                <option value="not_equals">is not</option>
                                <option value="contains">contains</option>
                                <option value="not_contains">does not contain</option>
                                <option value="in">is one of</option>
                                <option value="not_in">is none of</option>
                                <option value="greater_than">greater than / after</option>
                                <option value="less_than">less than / before</option>
                                <option value="is_empty">is empty</option>
                                <option value="not_empty">is not empty</option>
                              </select>
                              {!hideValue && (
                                selectedFieldMeta?.type === 'user' ? (
                                  <select
                                    value={rule.value || ''}
                                    onChange={(e) => {
                                      const updated = [...rules];
                                      updated[idx] = { ...updated[idx], value: e.target.value };
                                      setRules(updated);
                                    }}
                                    className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] outline-none focus:border-indigo-500"
                                  >
                                    <option value="">Select person...</option>
                                    <option value="currentUser.memberId">Signed-in Person (Me)</option>
                                    {(members || []).map((m: any) => (
                                      <option key={m.id} value={m.id}>
                                        {m.name || m.email}
                                      </option>
                                    ))}
                                  </select>
                                ) : selectedFieldMeta?.options &&
                                  selectedFieldMeta.options.length > 0 &&
                                  (rule.operator === 'equals' || rule.operator === 'not_equals') ? (
                                  <select
                                    value={rule.value || ''}
                                    onChange={(e) => {
                                      const updated = [...rules];
                                      updated[idx] = { ...updated[idx], value: e.target.value };
                                      setRules(updated);
                                    }}
                                    className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] outline-none focus:border-indigo-500"
                                  >
                                    <option value="">Select value...</option>
                                    {selectedFieldMeta.options.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    placeholder="Value..."
                                    value={rule.value || ''}
                                    onChange={(e) => {
                                      const updated = [...rules];
                                      updated[idx] = { ...updated[idx], value: e.target.value };
                                      setRules(updated);
                                    }}
                                    className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] outline-none focus:border-indigo-500"
                                  />
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick Studio Toggles */}
                  <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">Quick Components</span>
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950 cursor-pointer">
                      <span className="text-xs text-zinc-700 dark:text-zinc-300">Summary Metrics Ribbon</span>
                      <input
                        type="checkbox"
                        checked={showKpis}
                        onChange={(e) => setShowKpis(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950 cursor-pointer">
                      <span className="text-xs text-zinc-700 dark:text-zinc-300">Include Workflow-Routed</span>
                      <input
                        type="checkbox"
                        checked={includeRoutedRecords}
                        onChange={(e) => setIncludeRoutedRecords(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </label>
                  </div>
                </>
              ) : (
                <>
                  {/* Column Reorder */}
                  {selectedColumns.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white">Active Order</span>
                      <div className="space-y-1">
                        {selectedColumns.map((colId, idx) => (
                          <div
                            key={colId}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px]"
                          >
                            <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                              {idx + 1}. {getColumnLabel(colId)}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveColumn(idx, -1)}
                                className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedColumns.length - 1}
                                onClick={() => moveColumn(idx, 1)}
                                className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Field Toggle List */}
                  <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">Available Columns</span>
                    <div className="relative">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        value={columnSearch}
                        onChange={(e) => setColumnSearch(e.target.value)}
                        placeholder="Filter columns..."
                        className="w-full h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md pl-7 pr-2 text-[11px] outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1 max-h-56 overflow-y-auto custom-scrollbar">
                      {filteredColumnOptions.map((col) => {
                        const checked = selectedColumns.includes(col.id);
                        return (
                          <label
                            key={col.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-md text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedColumns(
                                  e.target.checked
                                    ? [...selectedColumns, col.id]
                                    : selectedColumns.filter((id) => id !== col.id)
                                )
                              }
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className={checked ? 'text-zinc-900 dark:text-white font-medium truncate' : 'text-zinc-500 truncate'}>
                              {col.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card Preview Fields */}
                  <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">Card Fields</span>
                    <div className="space-y-1">
                      {availableColumnOptions.slice(0, 10).map((col) => {
                        const checked = cardFields.includes(col.id);
                        return (
                          <label
                            key={col.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-md text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCardFields(
                                  e.target.checked
                                    ? [...cardFields, col.id]
                                    : cardFields.filter((id) => id !== col.id)
                                )
                              }
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className={checked ? 'text-zinc-900 dark:text-white font-medium truncate' : 'text-zinc-500 truncate'}>
                              {col.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </aside>
        ) : (
          <div className="w-10 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col items-center">
            <div className="h-11 w-full border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
              <button
                type="button"
                onClick={() => setLeftCollapsed(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Expand left panel"
              >
                <PanelLeftOpen size={15} />
              </button>
            </div>
          </div>
        )}

        {/* ================= CENTER COLUMN: h-11 Toolbar + Dotted Interactive Canvas ================= */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {canvasToolbar}
          <main className="flex-1 relative min-w-0 bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1.25px,transparent_1.25px)] dark:bg-[radial-gradient(#27272a_1.25px,transparent_1.25px)] [background-size:20px_20px] overflow-auto custom-scrollbar">
          <div className="min-h-full p-5 lg:p-6 flex flex-col items-center">
            <StudioDeviceFrame
              viewport={viewport}
              mode="canvas"
              desktopClassName="max-w-[1280px]"
              className="space-y-3"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
              }}
            >
              {/* Interactive Queue Canvas Frame */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden">
                {/* Clickable Queue Header Zone */}
                <div
                  onClick={() => focusInspector('general', 'header')}
                  className={cn(
                    'px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors',
                    selectedZone === 'header'
                      ? 'bg-indigo-50/40 dark:bg-indigo-500/5 ring-1 ring-inset ring-indigo-500/30'
                      : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <DynamicIcon name={iconName} size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                          {name || 'Untitled Queue'}
                        </h2>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                          {isUnifiedQueue ? `${currentTargetModuleIds.length} Modules` : 'Single Module'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {description || 'Click to edit queue details, icon, and default sort'}
                      </p>
                    </div>
                  </div>

                  {/* Interactive Status Pills — clicking jumps directly to the matching inspector section */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        focusInspector('routing', 'header');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-medium border border-amber-200/70 dark:border-amber-500/20 hover:brightness-95 cursor-pointer"
                      title="Configure SLA Policy"
                    >
                      <Clock size={11} />
                      {slaMinutes > 0
                        ? slaMinutes >= 60
                          ? `${Math.round(slaMinutes / 60)}h SLA`
                          : `${slaMinutes}m SLA`
                        : 'Set SLA'}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        focusInspector('routing', 'header');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium border border-emerald-200/70 dark:border-emerald-500/20 hover:brightness-95 cursor-pointer"
                      title="Configure Work Distribution"
                    >
                      <GitBranch size={11} />
                      {routingBadgeLabel}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        focusInspector('style', 'header');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[11px] font-medium hover:bg-zinc-200/70 dark:hover:bg-zinc-700 cursor-pointer"
                      title="Configure Formatting & Access"
                    >
                      <Palette size={11} />
                      {formattingRules.length} {formattingRules.length === 1 ? 'Rule' : 'Rules'}
                    </button>
                  </div>
                </div>

                {/* Interactive Active Rules Strip */}
                <div
                  onClick={() => {
                    setSelectedZone('rules');
                    setLeftTab('sources');
                    if (leftCollapsed) setLeftCollapsed(false);
                  }}
                  className={cn(
                    'px-5 py-2 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-950/40 flex items-center justify-between gap-2 flex-wrap cursor-pointer',
                    selectedZone === 'rules' && 'ring-1 ring-inset ring-indigo-500/25'
                  )}
                >
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                    <span className="text-zinc-400 font-medium flex items-center gap-1">
                      <Filter size={11} /> Filters:
                    </span>
                    {rules.filter((r) => r.fieldId).length === 0 ? (
                      <span className="text-zinc-500">All records</span>
                    ) : (
                      rules
                        .filter((r) => r.fieldId)
                        .map((r, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                          >
                            <span className="font-medium">{getFieldLabel(r.fieldId)}</span>
                            <span className="text-zinc-400">{r.operator}</span>
                            {r.operator !== 'is_empty' && r.operator !== 'not_empty' && (
                              <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                                {r.value || '""'}
                              </span>
                            )}
                          </span>
                        ))
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLeftTab('sources');
                        if (leftCollapsed) setLeftCollapsed(false);
                        setRules([
                          ...rules,
                          { fieldId: '', fieldType: 'field', operator: 'equals', value: '', valueType: 'literal' },
                        ]);
                      }}
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 font-medium cursor-pointer"
                    >
                      <Plus size={11} /> Add Rule
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      focusInspector('general', 'rules');
                    }}
                    className="text-[11px] text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    Sort: <span className="font-medium text-zinc-700 dark:text-zinc-300">{defaultSortKey}</span> ({defaultSortDir})
                  </button>
                </div>

                {/* Live Interactive Queue Renderer OR In-Canvas Record Preview */}
                <div
                  onClick={() => setSelectedZone('canvas')}
                  className="min-h-[460px] bg-white dark:bg-zinc-900 relative"
                >
                  {canvasPreviewRecord ? (
                    <div className="flex flex-col min-h-[540px]">
                      <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => setCanvasPreviewRecord(null)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer shrink-0"
                          >
                            <ArrowLeft size={13} />
                            <span>Back to Queue</span>
                          </button>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                            {canvasPreviewRecord.title ||
                              canvasPreviewRecord.data?.title ||
                              canvasPreviewRecord.data?.name ||
                              canvasPreviewRecord.id}
                          </span>
                          <span className="hidden sm:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                            In-Canvas Preview ({detailViewMode === 'modal' ? 'Side Panel' : 'Full Page'} · {detailLayoutType})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCanvasPreviewRecord(null)}
                          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Close record preview"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="flex-1 min-h-[480px] overflow-auto">
                        {(() => {
                          const previewMod = (modules || []).find(
                            (m: any) => m.id === canvasPreviewRecord.moduleId
                          );
                          return (
                            <RecordDetailView
                              key={`queue_canvas_preview_${canvasPreviewRecord.id}`}
                              moduleIdProp={canvasPreviewRecord.moduleId}
                              recordIdProp={canvasPreviewRecord.id}
                              initialRecordProp={canvasPreviewRecord}
                              detailLayoutTypeOverride={detailLayoutType}
                              previewConfig={
                                previewMod
                                  ? {
                                      enabled: true,
                                      moduleOverride: previewMod,
                                      dataSource: 'actual',
                                      records: [canvasPreviewRecord],
                                      onRecordsChange: (updater) => {
                                        const next = updater([canvasPreviewRecord]);
                                        if (next[0]) setCanvasPreviewRecord(next[0]);
                                        toast.info('Sandbox preview — changes are not saved to the database');
                                      },
                                    }
                                  : undefined
                              }
                              isEmbedded={true}
                              onClose={() => setCanvasPreviewRecord(null)}
                            />
                          );
                        })()}
                      </div>
                    </div>
                  ) : (
                    <QueueRenderer
                      queue={previewDraftQueue}
                      showHeader={false}
                      noContainer={true}
                      readOnly={true}
                      onRowClick={
                        listLayout === 'split' || detailViewMode === 'split'
                          ? undefined
                          : (record) => setCanvasPreviewRecord(record)
                      }
                    />
                  )}
                </div>
              </div>
            </StudioDeviceFrame>
          </div>

          {/* Floating Bottom-Right Zoom Pill (matches Module & Search Studio) */}
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-400 cursor-pointer"
            >
              <RotateCcw size={12} /> Reset Zoom ({Math.round(zoom * 100)}%)
            </button>
          )}
          </main>
        </div>

        {/* ================= RIGHT CONTEXTUAL INSPECTOR ================= */}
        {!rightCollapsed ? (
          <aside className="w-[320px] shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col min-h-0">
            {/* Inspector Tab Bar — aligned to h-11 */}
            <div className="h-11 px-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-1.5 shrink-0">
              <div className="flex-1 grid grid-cols-4 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'general' as InspectorTab, label: 'General' },
                  { id: 'routing' as InspectorTab, label: 'SLA' },
                  { id: 'views' as InspectorTab, label: 'Views' },
                  { id: 'style' as InspectorTab, label: 'Style' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectorTab(t.id)}
                    className={cn(
                      'py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                      inspectorTab === t.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setRightCollapsed(true)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Collapse inspector"
              >
                <PanelRightClose size={14} />
              </button>
            </div>

            {/* Inspector Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
              {/* INSPECTOR 1: General & Sorting */}
              {inspectorTab === 'general' && (
                <>
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Settings size={13} className="text-indigo-500" /> Queue Properties
                    </h4>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Name</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          onNameChange?.(e.target.value);
                        }}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Description</label>
                      <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={2}
                        placeholder="What work appears in this queue..."
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Lifecycle Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as any)}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-500"
                      >
                        <option value="PUBLISHED">Published</option>
                        <option value="DRAFT">Draft</option>
                        <option value="ARCHIVED">Archived</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Icon</label>
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_ICONS.map((ico) => (
                          <button
                            key={ico}
                            type="button"
                            onClick={() => setIconName(ico)}
                            className={cn(
                              'p-1.5 rounded-lg border transition-colors cursor-pointer',
                              iconName === ico
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                            )}
                          >
                            <DynamicIcon name={ico} size={14} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Default Sort */}
                  <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Default Sorting</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-500">Sort By</label>
                        <select
                          value={defaultSortKey}
                          onChange={(e) => setDefaultSortKey(e.target.value)}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="createdAt">Created Date</option>
                          <option value="updatedAt">Last Updated</option>
                          <option value="priority">Priority</option>
                          <option value="status">Status</option>
                          <option value="title">Record Title</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-500">Order</label>
                        <select
                          value={defaultSortDir}
                          onChange={(e) => setDefaultSortDir(e.target.value as any)}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="desc">Highest / Newest</option>
                          <option value="asc">Lowest / Oldest</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* INSPECTOR 2: SLA & Routing */}
              {inspectorTab === 'routing' && (
                <>
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Clock size={13} className="text-amber-500" /> SLA Target
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {SLA_PRESETS.map((p) => (
                        <button
                          key={p.minutes}
                          type="button"
                          onClick={() => setSlaMinutes(p.minutes)}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors',
                            slaMinutes === p.minutes
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-300 dark:border-indigo-500/40'
                              : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-500">Minutes</label>
                        <input
                          type="number"
                          min={0}
                          step={15}
                          value={slaMinutes}
                          onChange={(e) => setSlaMinutes(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-500">Warning At</label>
                        <select
                          value={slaWarningPercent}
                          onChange={(e) => setSlaWarningPercent(Number(e.target.value))}
                          disabled={slaMinutes <= 0}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs outline-none focus:border-indigo-500 disabled:opacity-50"
                        >
                          <option value={50}>50% elapsed</option>
                          <option value={75}>75% elapsed</option>
                          <option value={85}>85% elapsed</option>
                          <option value={90}>90% elapsed</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Work Distribution */}
                  <div className="space-y-2.5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <GitBranch size={13} className="text-indigo-500" /> Work Distribution
                    </h4>
                    <div className="space-y-2">
                      {[
                        { id: 'MANUAL' as QueueRoutingStrategy, label: 'Manual Pull', desc: 'Operators claim items or use Claim Next.' },
                        { id: 'ROUND_ROBIN' as QueueRoutingStrategy, label: 'Round Robin', desc: 'Rotates assignments evenly across owning teams.' },
                        { id: 'LEAST_LOADED' as QueueRoutingStrategy, label: 'Least Loaded', desc: 'Assigns to the member with fewest open items.' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setRoutingStrategy(s.id)}
                          className={cn(
                            'w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer',
                            routingStrategy === s.id
                              ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-500'
                              : 'bg-zinc-50/60 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-white">{s.label}</span>
                            {routingStrategy === s.id && <Check size={13} className="text-indigo-600" />}
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5">{s.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Owning Teams */}
                  <div className="space-y-2 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Users size={13} className="text-indigo-500" /> Owning Teams
                    </h4>
                    {(teams || []).length === 0 ? (
                      <p className="text-[11px] text-zinc-500 italic">No teams configured yet.</p>
                    ) : (
                      <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                        {(teams || []).map((t: any) => (
                          <label key={t.id} className="flex items-center gap-2 px-2 py-1 rounded text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                            <input
                              type="checkbox"
                              checked={assignedTeamIds.includes(t.id)}
                              onChange={(e) =>
                                setAssignedTeamIds(
                                  e.target.checked
                                    ? [...assignedTeamIds, t.id]
                                    : assignedTeamIds.filter((id) => id !== t.id)
                                )
                              }
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="truncate text-zinc-700 dark:text-zinc-300">{t.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* INSPECTOR 3: Views, Detail Mode & KPIs */}
              {inspectorTab === 'views' && (
                <>
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Layout size={13} className="text-indigo-500" /> Layout Settings
                    </h4>

                    {listLayout === 'kanban' && (
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-500">Group Board Columns By</label>
                        <select
                          value={kanbanGroupBy}
                          onChange={(e) => setKanbanGroupBy(e.target.value)}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="status">Status</option>
                          <option value="priority">Priority</option>
                          <option value="assigneeId">Assigned To</option>
                          {availableFields
                            .filter((f) => f.type === 'select' || f.group.includes('Fields'))
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    {listLayout === 'table' && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] text-zinc-500 flex items-center gap-1">
                          <SlidersHorizontal size={11} /> Row Spacing
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['compact', 'standard', 'spacious'] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setTableDensity(d)}
                              className={cn(
                                'py-1.5 rounded-lg border text-[11px] font-medium capitalize cursor-pointer',
                                tableDensity === d
                                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                              )}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* How Records Open */}
                    <div className="space-y-1.5 pt-2">
                      <label className="text-[11px] text-zinc-500 flex items-center gap-1">
                        <PanelRight size={11} /> How Records Open
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'page' as const, label: 'Full Page', icon: Maximize2 },
                          { id: 'modal' as const, label: 'Side Panel', icon: PanelRight },
                          { id: 'split' as const, label: 'Split View', icon: Columns },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setDetailViewMode(m.id)}
                            className={cn(
                              'py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer text-center',
                              detailViewMode === m.id
                                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                            )}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Record Detail Layout */}
                    <div className="space-y-1.5 pt-2">
                      <label className="text-[11px] text-zinc-500 flex items-center gap-1">
                        <Sliders size={11} /> Detail Layout
                      </label>
                      <select
                        value={detailLayoutType}
                        onChange={(e) => setDetailLayoutType(e.target.value as any)}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs outline-none focus:border-indigo-500"
                      >
                        <option value="tabs">Tabs</option>
                        <option value="split">Left Rail</option>
                        <option value="sidebar">Single Page</option>
                        <option value="accordion">Accordion</option>
                        <option value="process">Stepper</option>
                      </select>
                    </div>
                  </div>

                  {/* Summary Metrics Ribbon */}
                  <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Sparkles size={13} className="text-indigo-500" /> Metrics Ribbon
                      </span>
                      <input
                        type="checkbox"
                        checked={showKpis}
                        onChange={(e) => setShowKpis(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </div>
                    {showKpis && (
                      <GlobalMetricMultiPicker
                        label="Pinned Metrics"
                        description="Pin live Metrics Studio KPIs above the queue."
                        metrics={headerMetrics}
                        onChange={setHeaderMetrics}
                        defaultVariant="strip"
                        maxItems={6}
                      />
                    )}
                  </div>
                </>
              )}

              {/* INSPECTOR 4: Conditional Formatting & Access */}
              {inspectorTab === 'style' && (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Palette size={13} className="text-indigo-500" /> Formatting Rules
                      </h4>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingFormattingRule(null);
                          setIsFormattingModalOpen(true);
                        }}
                        className="h-7 px-2 text-[11px] gap-1"
                      >
                        <Plus size={12} /> Add
                      </Button>
                    </div>

                    {formattingRules.length === 0 ? (
                      <p className="text-[11px] text-zinc-500">
                        Highlight urgent records, overdue SLAs, or key statuses automatically.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {formattingRules.map((rule, idx) => {
                          const presetCfg =
                            PRESET_FORMATTING_MAP[rule.style?.preset || 'danger'] ||
                            PRESET_FORMATTING_MAP.danger;
                          return (
                            <div
                              key={rule.id || idx}
                              className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={cn('w-3 h-3 rounded-full shrink-0', presetCfg.accentBg)} />
                                <span className="text-xs font-medium truncate text-zinc-800 dark:text-zinc-200">
                                  {rule.name || `Rule ${idx + 1}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFormattingRule(rule);
                                    setIsFormattingModalOpen(true);
                                  }}
                                  className="p-1 text-zinc-400 hover:text-indigo-600 cursor-pointer"
                                >
                                  <Edit3 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFormattingRules(formattingRules.filter((r) => r.id !== rule.id))
                                  }
                                  className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Role Visibility */}
                  <div className="space-y-2 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Shield size={13} className="text-indigo-500" /> Role Access
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Leave unchecked so everyone in the workspace can access this queue.
                    </p>
                    {workspaceRoles.length === 0 ? (
                      <p className="text-[11px] text-zinc-400 italic">Visible to all workspace members.</p>
                    ) : (
                      <div className="space-y-1 max-h-44 overflow-y-auto custom-scrollbar">
                        {workspaceRoles.map((role) => (
                          <label
                            key={role.id}
                            className="flex items-center gap-2 px-2 py-1 rounded text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                          >
                            <input
                              type="checkbox"
                              checked={allowedRoleIds.includes(role.id)}
                              onChange={(e) =>
                                setAllowedRoleIds(
                                  e.target.checked
                                    ? [...allowedRoleIds, role.id]
                                    : allowedRoleIds.filter((id) => id !== role.id)
                                )
                              }
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="truncate text-zinc-700 dark:text-zinc-300">{role.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        ) : (
          <div className="w-10 shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col items-center">
            <div className="h-11 w-full border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
              <button
                type="button"
                onClick={() => setRightCollapsed(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Expand inspector"
              >
                <PanelRightOpen size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Unified Aurora AI Copilot Drawer */}
        <StudioAICopilotDrawer
          isOpen={showAICopilot}
          onClose={() => setShowAICopilot(false)}
          entityContext={{
            domain: 'queue_builder',
            id: initialQueue?.id || 'new_queue',
            title: name || 'Queue Studio',
            status,
            activeTab: inspectorTab,
            keyAttributes: {
              isUnifiedQueue,
              targetModuleIds: currentTargetModuleIds,
              logicalOperator,
              ruleCount: rules.length,
              slaMinutes,
              slaWarningPercent,
              routingStrategy,
              assignedTeamIds,
              allowedRoleIds,
              includeRoutedRecords,
              listLayout,
              selectedColumns,
              cardFields,
              showKpis,
              draftMode,
            },
          }}
        />
      </div>

      {/* Formatting Modal */}
      {isFormattingModalOpen && (
        <ConditionalFormattingModal
          isOpen={isFormattingModalOpen}
          onClose={() => {
            setIsFormattingModalOpen(false);
            setEditingFormattingRule(null);
          }}
          onSave={(savedRule) => {
            if (editingFormattingRule) {
              setFormattingRules(
                formattingRules.map((r) => (r.id === savedRule.id ? savedRule : r))
              );
            } else {
              setFormattingRules([...formattingRules, savedRule]);
            }
            setIsFormattingModalOpen(false);
            setEditingFormattingRule(null);
          }}
          initialRule={editingFormattingRule}
          availableFields={availableFields}
          allowedTargetTypes={['row', 'column']}
          availableColumns={availableColumnOptions}
          title={editingFormattingRule ? 'Edit Formatting Rule' : 'Add Formatting Rule'}
        />
      )}

      {hostManagedDetails && (
        <StudioArtifactDetailsModal
          isOpen={detailsGuard.isGuardOpen}
          mode="edit"
          artifactType="Queue"
          icon={FolderKanban}
          name={name}
          description={description}
          promptMessage={detailsGuard.guardPromptMessage}
          onConfirm={(vals) => {
            setName(vals.name);
            setDescription(vals.description);
            onNameChange?.(vals.name);
            setIsDirty(true);
            onDirtyChange?.(true);
            detailsGuard.handleGuardConfirm(vals);
          }}
          onCancel={() => {
            detailsGuard.handleGuardClose();
          }}
        />
      )}
    </div>
  );
};
