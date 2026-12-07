import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Layers,
  Sliders,
  Layout,
  Plus,
  Trash2,
  Check,
  Code,
  Eye,
  Columns,
  ArrowUp,
  ArrowDown,
  EyeOff,
  RotateCcw,
  GripVertical,
  Search,
  Shield,
  Lock,
  Unlock,
  Globe,
  X,
  Sparkles,
  MoreHorizontal,
  Link2,
  ChevronDown,
  ChevronRight,
  Copy,
  GitBranch,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { API_BASE_URL } from '../../../config';
import { QueryColumnConfig, ColumnDisplayType, QueryStatus } from '../../../types/queryBuilder';
import {
  SavedSearchEntity,
  SearchParameterExposed,
  SearchFieldAlias,
  SearchSynonymGroup,
  SearchRankingRule,
  SearchScopeType,
  SearchUXConfig,
} from '../../../types/searchBuilder';
import {
  saveSavedSearch,
  compileSearchSql,
  fetchSearchDependencies,
} from '../../../services/searchService';
import { flattenFields, cn } from '../../../lib/utils';
import { extractWorkflowStatusesFromModules } from '../../../utils/workflowStatusExtractor';
import { SearchRenderer } from '../../Search/SearchRenderer';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import {
  StudioAICopilotDrawer,
  StudioAIContextPayload,
} from '../Common/StudioAICopilotDrawer';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';

const DEFAULT_SYSTEM_COLUMNS: QueryColumnConfig[] = [
  { name: 'title', label: 'Record Title', type: 'link', visible: true, isCustom: false },
  { name: 'module_name', label: 'Module', type: 'badge', visible: true, isCustom: false },
  { name: 'status', label: 'Status', type: 'badge', visible: true, isCustom: false },
  { name: 'assignee_name', label: 'Assigned To', type: 'avatar', visible: true, isCustom: false },
  { name: 'files', label: 'Files', type: 'number', visible: true, isCustom: false },
  { name: 'created_at', label: 'Created Date', type: 'date', visible: true, isCustom: false },
];

const AVAILABLE_SYSTEM_COLUMNS: QueryColumnConfig[] = [
  { name: 'title', label: 'Record Title', type: 'link', visible: true, isCustom: false },
  { name: 'module_name', label: 'Module', type: 'badge', visible: true, isCustom: false },
  { name: 'status', label: 'Status', type: 'badge', visible: true, isCustom: false },
  { name: 'assignee_name', label: 'Assigned To', type: 'avatar', visible: true, isCustom: false },
  { name: 'files', label: 'Files', type: 'number', visible: true, isCustom: false },
  { name: 'created_at', label: 'Created Date', type: 'date', visible: true, isCustom: false },
  { name: 'updated_at', label: 'Updated Date', type: 'date', visible: true, isCustom: false },
  { name: 'id', label: 'Record ID', type: 'text', visible: true, isCustom: false },
];

const CONTROL_TYPE_LABELS: Record<SearchParameterExposed['controlType'], string> = {
  text: 'Text',
  user: 'Person',
  party: 'People & Org',
  status: 'Status',
  date_preset: 'Date Range',
  date_range: 'Date Range',
  select: 'Choice',
  number_range: 'Number Range',
  boolean: 'Yes / No',
};

export interface SearchBuilderProps {
  initialSearch?: SavedSearchEntity | null;
  onClose: () => void;
  onSaveSuccess?: (saved: SavedSearchEntity) => void;
  onOpenInQueryBuilder?: (sql: string, search: SavedSearchEntity) => void;
  draftMode?: boolean;
  draftModules?: Array<{ id: string; name: string; slug?: string; layout?: any[]; category?: string }>;
  onDirtyChange?: (isDirty: boolean) => void;
}

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void; label?: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={cn(
      'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/30',
      checked ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
    )}
  >
    <span
      className={cn(
        'inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform',
        checked ? 'translate-x-4.5' : 'translate-x-0.5'
      )}
    />
  </button>
);

export const SearchBuilder: React.FC<SearchBuilderProps> = ({
  initialSearch,
  onClose,
  onSaveSuccess,
  onOpenInQueryBuilder,
  draftMode = false,
  draftModules,
  onDirtyChange,
}) => {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();
  const token =
    (import.meta as any).env.VITE_DEV_TOKEN ||
    session?.access_token ||
    localStorage.getItem('aurora_token') ||
    '';
  const tenantId = tenant?.id || '';

  // Active custom data modules (merges Solution draftModules when in draftMode)
  const customModules = useMemo(() => {
    const live = (modules || []).filter((m: any) => {
      if (m.type === 'PAGE' || m.type === 'REPORT' || m.type === 'PLATFORM' || m.type === 'SYSTEM')
        return false;
      if (m.enabled === false || m.status === 'INACTIVE') return false;
      return true;
    });
    if (!draftModules || draftModules.length === 0) return live;
    const byId = new Map<string, any>();
    live.forEach((m: any) => byId.set(m.id, m));
    draftModules.forEach((dm) => {
      if (!byId.has(dm.id)) {
        byId.set(dm.id, { ...dm, category: dm.category || 'Solution Draft' });
      }
    });
    return Array.from(byId.values());
  }, [modules, draftModules]);

  // Tab State
  type StudioTab = 'scope' | 'controls' | 'columns' | 'layout' | 'preview';
  const [activeTab, setActiveTab] = useState<StudioTab>('scope');

  // Metadata State
  const [searchId, setSearchId] = useState(initialSearch?.id || '');
  const [name, setName] = useState(initialSearch?.name || 'Untitled Search');
  const [description, setDescription] = useState(initialSearch?.description || '');
  const [category, setCategory] = useState(initialSearch?.category || 'Operations');
  const [status, setStatus] = useState<QueryStatus>(initialSearch?.status || 'PUBLISHED');
  const [entityTarget, setEntityTarget] = useState<'records' | 'files'>(
    initialSearch?.searchConfig?.entityTarget || 'records'
  );

  // Columns Configuration State
  const [columnsConfig, setColumnsConfig] = useState<QueryColumnConfig[]>(() => {
    if (
      initialSearch?.columnsConfig &&
      Array.isArray(initialSearch.columnsConfig) &&
      initialSearch.columnsConfig.length > 0
    ) {
      return initialSearch.columnsConfig;
    }
    return DEFAULT_SYSTEM_COLUMNS;
  });
  const [draggedColumnIndex, setDraggedColumnIndex] = useState<number | null>(null);
  const [dragOverColumnIndex, setDragOverColumnIndex] = useState<number | null>(null);

  // Scope State
  const [scopeType, setScopeType] = useState<SearchScopeType>(
    initialSearch?.scopeType || 'MULTI_MODULE'
  );
  const [targetModuleIds, setTargetModuleIds] = useState<string[]>(() => {
    if (initialSearch?.targetModuleIds?.length) return initialSearch.targetModuleIds;
    return [];
  });

  // Governance & RBAC State: empty array means visible to all workspace members
  const [allowedRoleIds, setAllowedRoleIds] = useState<string[]>(() => {
    if (initialSearch?.allowedRoleIds && Array.isArray(initialSearch.allowedRoleIds)) {
      return initialSearch.allowedRoleIds;
    }
    return [];
  });
  const [availableRoles, setAvailableRoles] = useState<Array<{ id: string; name: string }>>([]);

  // Load real workspace roles from Roles Studio
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/permissions/groups`, {
      headers: {
        'x-tenant-id': tenantId,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list = Array.isArray(data) ? data : data?.groups || data?.roles || [];
        setAvailableRoles(
          list.map((r: any) => ({
            id: r.id || r.name,
            name: r.name || r.id,
          }))
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tenantId, token]);

  // Extract workflow statuses dynamically for selected modules
  const workflowStatusOptions = useMemo(() => {
    return extractWorkflowStatusesFromModules(customModules, targetModuleIds);
  }, [customModules, targetModuleIds]);

  // Exposed Parameters State
  const [exposedControls, setExposedControls] = useState<SearchParameterExposed[]>(() => {
    if (initialSearch?.searchConfig?.exposedControls?.length) {
      return initialSearch.searchConfig.exposedControls;
    }
    return [
      {
        id: 'assigneeId',
        parameterName: 'assigneeId',
        fieldKey: 'assigneeId',
        label: 'Assigned To',
        controlType: 'user',
      },
      {
        id: 'status',
        parameterName: 'status',
        fieldKey: 'status',
        label: 'Status',
        controlType: 'status',
        isMultiSelect: true,
        options: [],
      },
      {
        id: 'datePreset',
        parameterName: 'datePreset',
        fieldKey: 'datePreset',
        label: 'Date Range',
        controlType: 'date_preset',
        defaultValue: 'past_7_days',
      },
    ];
  });

  // Sync workflow statuses into status controls
  useEffect(() => {
    if (workflowStatusOptions.length > 0) {
      setExposedControls((prev) =>
        prev.map((ctrl) => {
          if (ctrl.controlType === 'status' || ctrl.fieldKey === 'status') {
            return {
              ...ctrl,
              isMultiSelect: ctrl.isMultiSelect ?? true,
              options: workflowStatusOptions,
            };
          }
          return ctrl;
        })
      );
    }
  }, [workflowStatusOptions]);

  // Cross-Module Field Aliases State
  const [fieldAliases, setFieldAliases] = useState<SearchFieldAlias[]>(() => {
    return initialSearch?.searchConfig?.fieldAliases || [];
  });
  const [newAliasLabel, setNewAliasLabel] = useState('');

  // Synonyms & Relevance Ranking State (Phase 2)
  const [synonyms, setSynonyms] = useState<SearchSynonymGroup[]>(() => {
    return initialSearch?.searchConfig?.synonyms || [];
  });
  const [newSynonymInput, setNewSynonymInput] = useState('');
  const [rankingRules, setRankingRules] = useState<SearchRankingRule[]>(() => {
    return initialSearch?.searchConfig?.rankingRules || [];
  });
  const [newRankField, setNewRankField] = useState('title');
  const [newRankWeight, setNewRankWeight] = useState(3);

  // UX & Layout State
  const [defaultLayout, setDefaultLayout] = useState<'table' | 'cards' | 'split'>(
    initialSearch?.searchConfig?.defaultLayout || 'table'
  );
  const [pageSize, setPageSize] = useState<number>(
    initialSearch?.searchConfig?.pageSize || 25
  );
  const [allowExport, setAllowExport] = useState(
    initialSearch?.searchConfig?.allowExport ?? true
  );
  const [allowPersonalPresets, setAllowPersonalPresets] = useState(
    initialSearch?.searchConfig?.allowPersonalPresets ?? true
  );
  const [enableInstantSearch, setEnableInstantSearch] = useState(
    initialSearch?.searchConfig?.enableInstantSearch ?? true
  );
  const [defaultSort, setDefaultSort] = useState<{ key: string; direction: 'asc' | 'desc' }>(
    initialSearch?.searchConfig?.defaultSort || { key: 'created_at', direction: 'desc' }
  );
  const [showAdvancedSql, setShowAdvancedSql] = useState(false);

  // Studio UI Overlays (AI Copilot, Where Used, More Menu)
  const [isAICopilotOpen, setIsAICopilotOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isDepsOpen, setIsDepsOpen] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyItem[]>([]);
  const [loadingDeps, setLoadingDeps] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Generated SQL state
  const [generatedSql, setGeneratedSql] = useState(initialSearch?.sql || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!tenantId) return;
    compileSearchSql(
      {
        scopeType,
        targetModuleIds,
        exposedControls,
        fieldAliases,
        entityTarget,
        defaultSort,
      },
      tenantId,
      token
    ).then((sql) => {
      if (sql) setGeneratedSql(sql);
    });
  }, [scopeType, targetModuleIds, exposedControls, fieldAliases, entityTarget, defaultSort, tenantId, token]);

  // Available custom fields across selected target modules
  const availableCustomFields = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      moduleId: string;
      moduleName: string;
      type?: string;
      options?: Array<{ label: string; value: string }>;
    }> = [];

    const scopedIds =
      scopeType === 'PLATFORM' ? customModules.map((m) => m.id) : targetModuleIds;

    scopedIds.forEach((mId) => {
      const mod = customModules.find((m) => m.id === mId);
      if (mod) {
        const flat = flattenFields(mod.layout || mod.config?.layout || []);
        flat.forEach((f: any) => {
          if (
            f.id &&
            ![
              'id',
              'status',
              'assigneeId',
              'createdAt',
              'updatedAt',
              'created_at',
              'updated_at',
              'tenantId',
              'tenant_id',
            ].includes(f.id)
          ) {
            let parsedOptions: Array<{ label: string; value: string }> | undefined = undefined;
            if (Array.isArray(f.options) && f.options.length > 0) {
              parsedOptions = f.options.map((opt: any) => {
                if (typeof opt === 'string') return { label: opt, value: opt };
                return {
                  label: opt.label || opt.name || String(opt.value),
                  value: String(opt.value ?? opt.label),
                };
              });
            }

            list.push({
              id: f.id,
              label: f.label || f.name || f.id,
              moduleId: mod.id,
              moduleName: mod.name,
              type: f.type || 'text',
              options: parsedOptions,
            });
          }
        });
      }
    });
    return list;
  }, [scopeType, targetModuleIds, customModules]);

  // Sidebar Search Filter States
  const [filterSearchQuery, setFilterSearchQuery] = useState('');
  const [columnSearchQuery, setColumnSearchQuery] = useState('');

  const filteredCustomFieldsForFilters = useMemo(() => {
    if (!filterSearchQuery.trim()) return availableCustomFields;
    const q = filterSearchQuery.toLowerCase();
    return availableCustomFields.filter(
      (f) =>
        f.label.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.moduleName.toLowerCase().includes(q) ||
        (f.type && f.type.toLowerCase().includes(q))
    );
  }, [availableCustomFields, filterSearchQuery]);

  const filteredCustomFieldsForColumns = useMemo(() => {
    if (!columnSearchQuery.trim()) return availableCustomFields;
    const q = columnSearchQuery.toLowerCase();
    return availableCustomFields.filter(
      (f) =>
        f.label.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.moduleName.toLowerCase().includes(q) ||
        (f.type && f.type.toLowerCase().includes(q))
    );
  }, [availableCustomFields, columnSearchQuery]);

  const filteredSystemColumns = useMemo(() => {
    if (!columnSearchQuery.trim()) return AVAILABLE_SYSTEM_COLUMNS;
    const q = columnSearchQuery.toLowerCase();
    return AVAILABLE_SYSTEM_COLUMNS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [columnSearchQuery]);

  // Toggle Module Selection
  const handleToggleModule = (modId: string) => {
    if (targetModuleIds.includes(modId)) {
      setTargetModuleIds(targetModuleIds.filter((id) => id !== modId));
    } else {
      setTargetModuleIds([...targetModuleIds, modId]);
    }
  };

  // Add Custom Field Filter Control
  const handleAddCustomControl = (field: {
    id: string;
    label: string;
    moduleName: string;
    type?: string;
    options?: Array<{ label: string; value: string }>;
  }) => {
    const safeParamName = field.id.replace(/[^a-zA-Z0-9_]/g, '_');
    const lowerType = (field.type || '').toLowerCase();

    let controlType: SearchParameterExposed['controlType'] = 'text';
    let isMultiSelect: boolean | undefined = undefined;
    const options = field.options;

    if (
      [
        'select',
        'radio',
        'tag',
        'duallist',
        'checkboxgroup',
        'multiselect',
        'dropdown',
        'choice',
      ].includes(lowerType) ||
      (options && options.length > 0)
    ) {
      controlType = 'select';
      isMultiSelect = true;
    } else if (['boolean', 'checkbox', 'toggle', 'switch'].includes(lowerType)) {
      controlType = 'boolean';
    } else if (['date', 'datetime', 'timestamp'].includes(lowerType)) {
      controlType = 'date_range';
    } else if (['number', 'integer', 'float', 'currency', 'decimal'].includes(lowerType)) {
      controlType = 'number_range';
    } else if (['party', 'contact', 'organisation', 'organization', 'client', 'customer', 'account', 'people_org'].includes(lowerType) || /party|contact|org|client|customer/i.test(field.id)) {
      controlType = 'party';
    } else if (['user', 'assignee', 'member', 'owner'].includes(lowerType)) {
      controlType = 'user';
    }

    const newControl: SearchParameterExposed = {
      id: `param_${safeParamName}_${Date.now()}`,
      parameterName: safeParamName,
      fieldKey: field.id,
      label: `${field.label}`,
      controlType,
      isMultiSelect,
      options,
    };
    setExposedControls((prev) => [...prev, newControl]);
    toast.success(`Added ${field.label} filter`);
  };

  // Move Filter Up/Down
  const handleMoveControl = (index: number, direction: 'up' | 'down') => {
    setExposedControls((prev) => {
      const targetIdx = direction === 'up' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  // Cross-Module Field Alias Handlers
  const handleAddFieldAlias = () => {
    const trimmed = newAliasLabel.trim();
    if (!trimmed) return;
    const aliasName = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!aliasName) return;
    if (fieldAliases.some((a) => a.aliasName === aliasName)) {
      toast.info('A shared field with this name already exists');
      return;
    }
    const newAlias: SearchFieldAlias = {
      id: `alias_${Date.now()}`,
      aliasName,
      label: trimmed,
      mappings: [],
    };
    setFieldAliases((prev) => [...prev, newAlias]);
    setNewAliasLabel('');
    toast.success(`Added shared field "${trimmed}"`);
  };

  const handleUpdateAliasMapping = (aliasId: string, moduleId: string, fieldKey: string) => {
    setFieldAliases((prev) =>
      prev.map((a) => {
        if (a.id !== aliasId) return a;
        const filtered = a.mappings.filter((m) => m.moduleId !== moduleId);
        if (!fieldKey) return { ...a, mappings: filtered };
        return { ...a, mappings: [...filtered, { moduleId, fieldKey }] };
      })
    );
  };

  const handleRemoveAlias = (aliasId: string) => {
    setFieldAliases((prev) => prev.filter((a) => a.id !== aliasId));
  };

  // Column Management Handlers
  const handleToggleColumnVisibility = (index: number) => {
    setColumnsConfig((prev) =>
      prev.map((col, i) => (i === index ? { ...col, visible: !col.visible } : col))
    );
  };

  const handleMoveColumn = (index: number, direction: 'up' | 'down') => {
    setColumnsConfig((prev) => {
      const targetIdx = direction === 'up' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  const handleDropColumn = (targetIndex: number) => {
    if (draggedColumnIndex === null || draggedColumnIndex === targetIndex) {
      setDraggedColumnIndex(null);
      setDragOverColumnIndex(null);
      return;
    }
    setColumnsConfig((prev) => {
      const copy = [...prev];
      const [movedItem] = copy.splice(draggedColumnIndex, 1);
      copy.splice(targetIndex, 0, movedItem);
      return copy;
    });
    setDraggedColumnIndex(null);
    setDragOverColumnIndex(null);
  };

  const handleUpdateColumnLabel = (index: number, label: string) => {
    setColumnsConfig((prev) => prev.map((col, i) => (i === index ? { ...col, label } : col)));
  };

  const handleUpdateColumnType = (index: number, type: ColumnDisplayType) => {
    setColumnsConfig((prev) => prev.map((col, i) => (i === index ? { ...col, type } : col)));
  };

  const handleRemoveColumn = (index: number) => {
    setColumnsConfig((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCustomColumn = (field: {
    id: string;
    label: string;
    moduleName: string;
    type?: string;
  }) => {
    const existingIndex = columnsConfig.findIndex((c) => c.name === field.id);
    if (existingIndex >= 0) {
      if (!columnsConfig[existingIndex].visible) {
        setColumnsConfig((prev) =>
          prev.map((c, i) => (i === existingIndex ? { ...c, visible: true } : c))
        );
        toast.success(`Shown column ${field.label}`);
      } else {
        toast.info(`Column ${field.label} is already included`);
      }
      return;
    }

    let colType: ColumnDisplayType = 'text';
    const lowerType = (field.type || '').toLowerCase();
    if (['currency', 'money'].includes(lowerType)) colType = 'currency';
    else if (['number', 'integer', 'float', 'decimal'].includes(lowerType)) colType = 'number';
    else if (['date', 'datetime', 'timestamp'].includes(lowerType)) colType = 'date';
    else if (['boolean', 'checkbox', 'toggle'].includes(lowerType)) colType = 'boolean';
    else if (['select', 'radio', 'tag', 'status', 'choice'].includes(lowerType)) colType = 'badge';
    else if (['user', 'assignee', 'member'].includes(lowerType)) colType = 'avatar';

    const newCol: QueryColumnConfig = {
      name: field.id,
      label: field.label,
      type: colType,
      visible: true,
      isCustom: true,
      moduleName: field.moduleName,
    };

    setColumnsConfig((prev) => [...prev, newCol]);
    toast.success(`Added ${field.label} column`);
  };

  const handleResetColumns = () => {
    setColumnsConfig(DEFAULT_SYSTEM_COLUMNS);
    toast.info('Reset to default columns');
  };

  const handleAddSystemColumn = (sysCol: QueryColumnConfig) => {
    const existingIndex = columnsConfig.findIndex((c) => c.name === sysCol.name);
    if (existingIndex >= 0) {
      if (!columnsConfig[existingIndex].visible) {
        setColumnsConfig((prev) =>
          prev.map((c, i) => (i === existingIndex ? { ...c, visible: true } : c))
        );
        toast.success(`Shown column ${sysCol.label}`);
      } else {
        toast.info(`Column ${sysCol.label} is already included`);
      }
      return;
    }
    setColumnsConfig((prev) => [...prev, { ...sysCol, visible: true }]);
    toast.success(`Added ${sysCol.label} column`);
  };

  // Add Standard Filter
  const handleAddStandardControl = (type: 'assignee' | 'party' | 'status' | 'date_preset' | 'query') => {
    if (type === 'party') {
      if (exposedControls.some((c) => c.parameterName === 'partyId' || c.controlType === 'party')) {
        toast.info('People & Organisations filter is already added');
        return;
      }
      setExposedControls((prev) => [
        ...prev,
        {
          id: `param_party_${Date.now()}`,
          parameterName: 'partyId',
          fieldKey: 'partyId',
          label: 'People & Organisations',
          controlType: 'party',
        },
      ]);
      toast.success('Added People & Organisations filter');
      return;
    }
    if (type === 'assignee') {
      if (exposedControls.some((c) => c.parameterName === 'assigneeId' || c.controlType === 'user')) {
        toast.info('Assigned To filter is already added');
        return;
      }
      setExposedControls((prev) => [
        ...prev,
        {
          id: `param_assignee_${Date.now()}`,
          parameterName: 'assigneeId',
          fieldKey: 'assigneeId',
          label: 'Assigned To',
          controlType: 'user',
        },
      ]);
      toast.success('Added Assigned To filter');
    } else if (type === 'status') {
      if (exposedControls.some((c) => c.parameterName === 'status' || c.controlType === 'status')) {
        toast.info('Status filter is already added');
        return;
      }
      setExposedControls((prev) => [
        ...prev,
        {
          id: `param_status_${Date.now()}`,
          parameterName: 'status',
          fieldKey: 'status',
          label: 'Status',
          controlType: 'status',
          isMultiSelect: true,
          options: workflowStatusOptions,
        },
      ]);
      toast.success('Added Status filter');
    } else if (type === 'date_preset') {
      if (
        exposedControls.some(
          (c) => c.parameterName === 'datePreset' || c.controlType === 'date_preset'
        )
      ) {
        toast.info('Date Range filter is already added');
        return;
      }
      setExposedControls((prev) => [
        ...prev,
        {
          id: `param_date_${Date.now()}`,
          parameterName: 'datePreset',
          fieldKey: 'datePreset',
          label: 'Date Range',
          controlType: 'date_preset',
          defaultValue: 'past_30_days',
        },
      ]);
      toast.success('Added Date Range filter');
    } else if (type === 'query') {
      if (exposedControls.some((c) => c.parameterName === 'query')) {
        toast.info('Keyword filter is already added');
        return;
      }
      setExposedControls((prev) => [
        ...prev,
        {
          id: `param_query_${Date.now()}`,
          parameterName: 'query',
          fieldKey: 'query',
          label: 'Keyword',
          controlType: 'text',
        },
      ]);
      toast.success('Added Keyword filter');
    }
  };

  // Where Used inspection
  const handleInspectDependencies = async () => {
    setIsMoreMenuOpen(false);
    if (!searchId || !tenantId) {
      setDependencies([]);
      setIsDepsOpen(true);
      return;
    }
    setLoadingDeps(true);
    setIsDepsOpen(true);
    try {
      const res = await fetchSearchDependencies(searchId, tenantId, token);
      setDependencies((res.dependencies || []) as DependencyItem[]);
    } catch {
      setDependencies([]);
    } finally {
      setLoadingDeps(false);
    }
  };

  // Convert exposedControls to parameters for Query Studio bridge
  const generatedParameters = useMemo(() => {
    const params: any[] = [];
    exposedControls.forEach((ctrl) => {
      const pName = (ctrl.parameterName || ctrl.id).replace(/[^a-zA-Z0-9_]/g, '_');
      if (ctrl.controlType === 'date_preset' || ctrl.controlType === 'date_range') {
        params.push({
          id: `p_${pName}From`,
          name: `${pName}From`,
          label: `${ctrl.label} (From)`,
          type: 'string',
          defaultValue: '',
        });
        params.push({
          id: `p_${pName}To`,
          name: `${pName}To`,
          label: `${ctrl.label} (To)`,
          type: 'string',
          defaultValue: '',
        });
      } else {
        params.push({
          id: `p_${pName}`,
          name: pName,
          label: ctrl.label,
          type: ctrl.controlType === 'number_range' ? 'number' : 'string',
          defaultValue: ctrl.defaultValue || '',
        });
      }
    });
    return params;
  }, [exposedControls]);

  // Construct draft entity for live preview
  const draftEntity: SavedSearchEntity = useMemo(
    () => ({
      id: searchId || 'draft-search',
      tenantId,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description,
      category,
      isSearchEnabled: true,
      scopeType,
      targetModuleIds,
      allowedRoleIds,
      sql: generatedSql,
      parameters: generatedParameters,
      columnsConfig,
      searchConfig: {
        defaultLayout,
        pageSize,
        allowExport,
        allowPersonalPresets,
        enableInstantSearch,
        entityTarget,
        exposedControls,
        fieldAliases,
        synonyms,
        rankingRules,
        defaultSort,
      },
      status,
      createdAt: initialSearch?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      searchId,
      tenantId,
      name,
      description,
      category,
      scopeType,
      targetModuleIds,
      allowedRoleIds,
      generatedSql,
      generatedParameters,
      columnsConfig,
      defaultLayout,
      pageSize,
      allowExport,
      allowPersonalPresets,
      enableInstantSearch,
      entityTarget,
      exposedControls,
      fieldAliases,
      synonyms,
      rankingRules,
      defaultSort,
      status,
      initialSearch?.createdAt,
    ]
  );

  // Dirty-state tracking (includes all editable fields)
  const serializedSearchState = useMemo(
    () =>
      JSON.stringify({
        name,
        description,
        category,
        status,
        entityTarget,
        scopeType,
        targetModuleIds,
        exposedControls,
        fieldAliases,
        synonyms,
        rankingRules,
        columnsConfig,
        defaultLayout,
        pageSize,
        allowExport,
        allowPersonalPresets,
        enableInstantSearch,
        defaultSort,
        allowedRoleIds,
      }),
    [
      name,
      description,
      category,
      status,
      entityTarget,
      scopeType,
      targetModuleIds,
      exposedControls,
      fieldAliases,
      synonyms,
      rankingRules,
      columnsConfig,
      defaultLayout,
      pageSize,
      allowExport,
      allowPersonalPresets,
      enableInstantSearch,
      defaultSort,
      allowedRoleIds,
    ]
  );

  const baselineSearchSnapshotRef = useRef<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (baselineSearchSnapshotRef.current === null) {
      baselineSearchSnapshotRef.current = serializedSearchState;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedSearchState !== baselineSearchSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedSearchState]);

  // Save Search
  const handleSave = async (overrideStatus?: QueryStatus) => {
    if (!name.trim()) {
      toast.error('Please enter a name for this search.');
      return;
    }
    if (scopeType === 'MULTI_MODULE' && targetModuleIds.length === 0) {
      toast.error('Please select at least one Module to search.');
      return;
    }

    const nextStatus = overrideStatus || status;
    setIsSaving(true);
    const searchConfig: SearchUXConfig = {
      defaultLayout,
      pageSize,
      allowExport,
      allowPersonalPresets,
      enableInstantSearch,
      entityTarget,
      exposedControls,
      fieldAliases,
      synonyms,
      rankingRules,
      defaultSort,
    };

    const payload: Partial<SavedSearchEntity> = {
      id: searchId || undefined,
      tenantId,
      name: name.trim(),
      description: description.trim(),
      category,
      isSearchEnabled: true,
      scopeType,
      targetModuleIds: scopeType === 'PLATFORM' ? [] : targetModuleIds,
      allowedRoleIds,
      searchConfig,
      columnsConfig,
      sql: generatedSql,
      parameters: generatedParameters,
      status: nextStatus,
    };

    try {
      if (draftMode) {
        const draftSaved = { ...payload, id: searchId || `search_${Date.now()}` } as SavedSearchEntity;
        baselineSearchSnapshotRef.current = serializedSearchState;
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success(`Search "${draftSaved.name}" saved to Solution draft.`);
        if (onSaveSuccess) onSaveSuccess(draftSaved);
        onClose();
        return;
      }
      const saved = await saveSavedSearch(payload, tenantId, token);
      setSearchId(saved.id);
      setStatus(saved.status || nextStatus);
      baselineSearchSnapshotRef.current = serializedSearchState;
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success(
        nextStatus === 'DRAFT' ? 'Search saved as draft.' : 'Search saved and published.'
      );
      if (onSaveSuccess) onSaveSuccess(saved);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save search');
    } finally {
      setIsSaving(false);
    }
  };

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isSaving) handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Unified AI Copilot Context (same ActiveEntityContext contract as Module Studio & Query Studio)
  const aiEntityContext = useMemo<StudioAIContextPayload>(
    () => ({
      domain: 'search_studio',
      id: searchId || 'new-search',
      title: name || 'Untitled Search',
      status,
      activeTab,
      keyAttributes: {
        category,
        scopeType,
        targetModuleIds,
        entityTarget,
        defaultLayout,
        pageSize,
        exposedControlsCount: exposedControls.length,
        exposedControls: exposedControls.map((c) => ({
          label: c.label,
          fieldKey: c.fieldKey,
          controlType: c.controlType,
          isLocked: c.isLocked,
        })),
        visibleColumns: columnsConfig.filter((c) => c.visible !== false).map((c) => c.label),
        fieldAliasesCount: fieldAliases.length,
        allowedRoleIds,
      },
    }),
    [
      searchId,
      name,
      status,
      activeTab,
      category,
      scopeType,
      targetModuleIds,
      entityTarget,
      defaultLayout,
      pageSize,
      exposedControls,
      columnsConfig,
      fieldAliases,
      allowedRoleIds,
    ]
  );

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(onClose);
  const requestClose = () => {
    if (draftMode) onClose();
    else triggerExit(onClose);
  };

  const studioTabs: Array<{ id: StudioTab; label: string; icon: any; count?: number }> = [
    { id: 'scope', label: 'Sources & Access', icon: Layers },
    { id: 'controls', label: 'Filters', icon: Sliders, count: exposedControls.length },
    {
      id: 'columns',
      label: 'Columns',
      icon: Columns,
      count: columnsConfig.filter((c) => c.visible !== false).length,
    },
    { id: 'layout', label: 'Display', icon: Layout },
    { id: 'preview', label: 'Preview', icon: Eye },
  ];

  const scopedModuleObjects = useMemo(() => {
    if (scopeType === 'PLATFORM') return customModules;
    return customModules.filter((m) => targetModuleIds.includes(m.id));
  }, [scopeType, customModules, targetModuleIds]);

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden font-sans">
      {/* Unified Google-Style 48px Studio Header Bar (Aligned with Module Studio) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Search Studio'}
        builderIcon={draftMode ? undefined : Search}
        isDirty={isDirty}
        onClose={draftMode ? undefined : requestClose}
        titleNode={
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Untitled Search"
            className="text-sm font-semibold text-zinc-900 dark:text-white bg-transparent border-none outline-none focus:ring-1 focus:ring-indigo-500/30 rounded-md px-1.5 py-0.5 min-w-[140px] max-w-[240px] truncate"
          />
        }
        leftExtra={
          !draftMode && (
            <button
              type="button"
              onClick={() => setStatus((prev) => (prev === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'))}
              className={cn(
                'text-[10px] font-medium px-2 py-0.5 rounded-full border transition-colors cursor-pointer shrink-0',
                status === 'PUBLISHED'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/25'
                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/25'
              )}
              title="Click to switch between Published and Draft"
            >
              {status === 'PUBLISHED' ? 'Published' : 'Draft'}
            </button>
          )
        }
        center={
          <nav
            aria-label="Search Studio Sections"
            className="flex items-center gap-0.5 min-w-0 overflow-x-auto no-scrollbar"
          >
            {studioTabs.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  )}
                >
                  <t.icon
                    size={13}
                    className={cn(
                      'shrink-0',
                      isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'
                    )}
                  />
                  <span>{t.label}</span>
                  {typeof t.count === 'number' && t.count > 0 && (
                    <span
                      className={cn(
                        'inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold leading-none',
                        isActive
                          ? 'bg-indigo-600/15 dark:bg-indigo-400/20 text-indigo-700 dark:text-indigo-300'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      )}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        }
        right={
          <div className="flex items-center gap-1">
            {/* Unified Workspace AI Copilot */}
            <button
              type="button"
              onClick={() => setIsAICopilotOpen((v) => !v)}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isAICopilotOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="AI Assistant"
            >
              <Sparkles size={14} className="text-indigo-500" />
              <span className="hidden xl:inline">AI</span>
            </button>

            {/* Overflow More Actions Menu */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setIsMoreMenuOpen((v) => !v)}
                className={cn(
                  'p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer',
                  isMoreMenuOpen && 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white'
                )}
                title="More actions"
              >
                <MoreHorizontal size={16} />
              </button>

              {isMoreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1.5 z-50">
                  {!draftMode && (
                    <button
                      type="button"
                      onClick={handleInspectDependencies}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <GitBranch size={14} className="text-zinc-400" />
                      <span>Where Used</span>
                    </button>
                  )}

                  {searchId && !draftMode && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/workspace/searches/${searchId}`;
                        navigator.clipboard?.writeText(url);
                        toast.success('Direct search link copied');
                        setIsMoreMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Copy size={14} className="text-zinc-400" />
                      <span>Copy Search Link</span>
                    </button>
                  )}

                  {onOpenInQueryBuilder && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        onOpenInQueryBuilder(generatedSql, draftEntity);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                    >
                      <Code size={14} />
                      <span>Open in Query Studio</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        }
        onSave={() => handleSave()}
        saveLabel={draftMode ? 'Save & Close' : status === 'DRAFT' ? 'Save Draft' : 'Save'}
        saveTitle="Save search (Ctrl+S)"
        isSaving={isSaving}
      />

      {/* Main Studio Body + Docked Unified AI Copilot */}
      <div className="flex-1 overflow-hidden flex min-h-0">
        <div className="flex-1 overflow-hidden flex flex-col min-w-0">
          {/* TAB 1: SOURCES & ACCESS */}
          {activeTab === 'scope' && (
            <div className="flex-1 overflow-y-auto p-6 lg:p-8 custom-scrollbar">
              <div className="max-w-4xl mx-auto space-y-6">
                {/* Search Details */}
                <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Search Details
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Help team members recognize this search in the directory and workspace pages.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1.5">
                        Category
                      </label>
                      <input
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="e.g. Operations, Customer Support, Finance"
                        className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-600 dark:text-zinc-400 font-medium mb-1.5">
                        Description
                      </label>
                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="e.g. Find open cases and invoices assigned to a team member"
                        className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors"
                      />
                    </div>
                  </div>
                </section>

                {/* Modules to Search */}
                <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Modules to Search
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Choose which Modules are included when someone runs this search.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setScopeType('MULTI_MODULE')}
                      className={cn(
                        'p-4 rounded-xl border text-left transition-all cursor-pointer',
                        scopeType !== 'PLATFORM'
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      )}
                    >
                      <div className="font-semibold text-xs text-zinc-900 dark:text-white">
                        Selected Modules
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        Search across specific Modules you choose below.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setScopeType('PLATFORM')}
                      className={cn(
                        'p-4 rounded-xl border text-left transition-all cursor-pointer',
                        scopeType === 'PLATFORM'
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      )}
                    >
                      <div className="font-semibold text-xs text-zinc-900 dark:text-white">
                        All Modules
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        Search records across every active Module in your workspace.
                      </div>
                    </button>
                  </div>

                  {scopeType !== 'PLATFORM' && (
                    <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-zinc-500">
                          Available Modules ({targetModuleIds.length} selected)
                        </span>
                        <div className="flex items-center gap-3">
                          {targetModuleIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setTargetModuleIds([])}
                              className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setTargetModuleIds(customModules.map((m) => m.id))}
                            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Select All
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {customModules.map((mod) => {
                          const isSelected = targetModuleIds.includes(mod.id);
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => handleToggleModule(mod.id)}
                              className={cn(
                                'p-3 rounded-xl border flex items-center justify-between text-left cursor-pointer transition-all',
                                isSelected
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700'
                                  : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={cn(
                                    'p-1.5 rounded-lg shrink-0',
                                    isSelected
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                                  )}
                                >
                                  <Layers size={14} />
                                </div>
                                <div className="truncate">
                                  <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                                    {mod.name}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 capitalize truncate">
                                    {mod.category || 'Module'}
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <Check
                                  size={15}
                                  className="text-indigo-600 dark:text-indigo-400 shrink-0"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>

                {/* Access & Permissions */}
                <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                        <Shield size={15} className="text-indigo-500" />
                        <span>Access & Visibility</span>
                      </h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Choose which roles can see and run this search.
                      </p>
                    </div>
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 border',
                        allowedRoleIds.length === 0
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/50'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/50'
                      )}
                    >
                      {allowedRoleIds.length === 0 ? <Globe size={12} /> : <Lock size={12} />}
                      {allowedRoleIds.length === 0
                        ? 'All Workspace Members'
                        : `Restricted (${allowedRoleIds.length} ${allowedRoleIds.length === 1 ? 'Role' : 'Roles'})`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setAllowedRoleIds([])}
                      className={cn(
                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer',
                        allowedRoleIds.length === 0
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                      )}
                    >
                      <div className="flex items-center gap-2 font-semibold text-xs text-zinc-900 dark:text-white">
                        <Globe size={14} className="text-emerald-500" />
                        <span>All Workspace Members</span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        Anyone signed in to this workspace can use this search.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (allowedRoleIds.length === 0) {
                          const firstRole = availableRoles[0]?.id || 'Admin';
                          setAllowedRoleIds([firstRole]);
                        }
                      }}
                      className={cn(
                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer',
                        allowedRoleIds.length > 0
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                      )}
                    >
                      <div className="flex items-center gap-2 font-semibold text-xs text-zinc-900 dark:text-white">
                        <Lock size={14} className="text-amber-500" />
                        <span>Specific Roles Only</span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        Limit access to selected workspace Roles (Admins always have access).
                      </div>
                    </button>
                  </div>

                  {allowedRoleIds.length > 0 && (
                    <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                      <span className="text-xs font-medium text-zinc-500 block">
                        Permitted Roles
                      </span>
                      {availableRoles.length === 0 ? (
                        <p className="text-xs text-zinc-400 italic">
                          No custom roles found in Roles Studio. Create roles in Settings → Roles to restrict access.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {availableRoles.map((role) => {
                            const isSelected = allowedRoleIds.includes(role.id);
                            return (
                              <button
                                key={role.id}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    const next = allowedRoleIds.filter((r) => r !== role.id);
                                    setAllowedRoleIds(next);
                                  } else {
                                    setAllowedRoleIds((prev) => [...prev, role.id]);
                                  }
                                }}
                                className={cn(
                                  'px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer',
                                  isSelected
                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300'
                                )}
                              >
                                <span
                                  className={cn(
                                    'w-2 h-2 rounded-full',
                                    isSelected ? 'bg-indigo-500' : 'bg-zinc-300 dark:bg-zinc-700'
                                  )}
                                />
                                <span>{role.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: FILTERS */}
          {activeTab === 'controls' && (
            <div className="flex-1 flex overflow-hidden">
              {/* Left Sidebar: Filter Library */}
              <aside className="w-80 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col h-full overflow-hidden">
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <Sliders size={14} className="text-indigo-500" />
                      <span>Available Filters</span>
                    </h3>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                      {filteredCustomFieldsForFilters.length + 4}
                    </span>
                  </div>
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-2.5 text-zinc-400" />
                    <input
                      type="text"
                      value={filterSearchQuery}
                      onChange={(e) => setFilterSearchQuery(e.target.value)}
                      placeholder="Find a field..."
                      className="w-full pl-8 pr-8 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                    {filterSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setFilterSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
                  {/* Standard Filters */}
                  <div>
                    <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                      Standard Filters
                    </div>
                    <div className="space-y-1.5">
                      {[
                        {
                          type: 'assignee' as const,
                          label: 'Assigned To',
                          desc: 'Filter by team member',
                          isAdded: exposedControls.some(
                            (c) => c.parameterName === 'assigneeId' || c.controlType === 'user'
                          ),
                        },
                        {
                          type: 'party' as const,
                          label: 'People & Organisations',
                          desc: 'Filter by linked contact or organisation',
                          isAdded: exposedControls.some(
                            (c) => c.parameterName === 'partyId' || c.controlType === 'party'
                          ),
                        },
                        {
                          type: 'status' as const,
                          label: 'Status',
                          desc: 'Workflow stages across Modules',
                          isAdded: exposedControls.some(
                            (c) => c.parameterName === 'status' || c.controlType === 'status'
                          ),
                        },
                        {
                          type: 'date_preset' as const,
                          label: 'Date Range',
                          desc: 'Presets or custom calendar dates',
                          isAdded: exposedControls.some(
                            (c) =>
                              c.parameterName === 'datePreset' ||
                              c.controlType === 'date_preset' ||
                              c.controlType === 'date_range'
                          ),
                        },
                        {
                          type: 'query' as const,
                          label: 'Keyword',
                          desc: 'Match text across record fields',
                          isAdded: exposedControls.some((c) => c.parameterName === 'query'),
                        },
                      ].map((item) => (
                        <div
                          key={item.type}
                          className={cn(
                            'p-2.5 rounded-xl border flex items-center justify-between transition-colors',
                            item.isAdded
                              ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800/70'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                          )}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">{item.desc}</div>
                          </div>
                          {item.isAdded ? (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 shrink-0">
                              <Check size={11} />
                              <span>Added</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddStandardControl(item.type)}
                              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                            >
                              <Plus size={12} />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Module Fields */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                      <span>Module Fields</span>
                      <span>{filteredCustomFieldsForFilters.length}</span>
                    </div>

                    {filteredCustomFieldsForFilters.length === 0 ? (
                      <p className="text-xs text-zinc-400 p-3 bg-zinc-50 dark:bg-zinc-950/50 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
                        {filterSearchQuery.trim()
                          ? 'No matching fields found.'
                          : 'Select at least one Module in Sources & Access to see its fields.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredCustomFieldsForFilters.map((field, i) => {
                          const isAlreadyAdded = exposedControls.some(
                            (c) =>
                              c.fieldKey === field.id ||
                              c.parameterName === field.id.replace(/[^a-zA-Z0-9_]/g, '_')
                          );
                          return (
                            <div
                              key={`${field.moduleId}_${field.id}_${i}`}
                              className={cn(
                                'p-2.5 rounded-xl border flex items-center justify-between transition-colors',
                                isAlreadyAdded
                                  ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800/70'
                                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                              )}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate flex items-center gap-1.5">
                                  <span className="truncate">{field.label}</span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 capitalize shrink-0">
                                    {field.options?.length ? 'choice' : field.type || 'text'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                  {field.moduleName}
                                </div>
                              </div>
                              {isAlreadyAdded ? (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full shrink-0">
                                  <Check size={11} />
                                  <span>Added</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAddCustomControl(field)}
                                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                                >
                                  <Plus size={12} />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </aside>

              {/* Right Canvas: Configured Filters & Shared Fields */}
              <main className="flex-1 overflow-y-auto p-6 lg:p-8 bg-zinc-50/60 dark:bg-zinc-950/60 custom-scrollbar">
                <div className="max-w-4xl mx-auto space-y-8">
                  {/* Active Filters */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                          <span>Active Filters</span>
                          <span className="text-[11px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-medium px-2 py-0.5 rounded-full">
                            {exposedControls.length}
                          </span>
                        </h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Filters shown in the search bar. Rename, reorder, set defaults, or lock filters to a fixed value.
                        </p>
                      </div>
                    </div>

                    {exposedControls.length === 0 ? (
                      <div className="p-10 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 space-y-2">
                        <Sliders size={22} className="mx-auto text-zinc-400" />
                        <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                          No filters added yet
                        </h4>
                        <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                          Choose standard filters or Module fields from the left panel to let users narrow down results.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {exposedControls.map((ctrl, index) => (
                          <div
                            key={ctrl.id}
                            className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-wrap items-center justify-between gap-3 transition-all hover:border-zinc-300 dark:hover:border-zinc-700"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex flex-col gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveControl(index, 'up')}
                                  className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-20 cursor-pointer"
                                  title="Move up"
                                >
                                  <ArrowUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === exposedControls.length - 1}
                                  onClick={() => handleMoveControl(index, 'down')}
                                  className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-20 cursor-pointer"
                                  title="Move down"
                                >
                                  <ArrowDown size={12} />
                                </button>
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <input
                                    type="text"
                                    value={ctrl.label}
                                    onChange={(e) =>
                                      setExposedControls((prev) =>
                                        prev.map((c) =>
                                          c.id === ctrl.id ? { ...c, label: e.target.value } : c
                                        )
                                      )
                                    }
                                    className="text-xs font-semibold text-zinc-900 dark:text-white bg-transparent border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-indigo-500 focus:bg-zinc-50 dark:focus:bg-zinc-950 rounded-md px-1.5 py-0.5 outline-none min-w-[120px]"
                                  />
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                                    {CONTROL_TYPE_LABELS[ctrl.controlType] || ctrl.controlType}
                                  </span>
                                  {ctrl.options && ctrl.options.length > 0 && (
                                    <span className="text-[10px] text-zinc-400">
                                      {ctrl.options.length} options
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Multi-select toggle for choice/status */}
                              {(ctrl.controlType === 'select' || ctrl.controlType === 'status') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExposedControls((prev) =>
                                      prev.map((c) =>
                                        c.id === ctrl.id
                                          ? { ...c, isMultiSelect: !c.isMultiSelect }
                                          : c
                                      )
                                    )
                                  }
                                  className={cn(
                                    'text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer',
                                    ctrl.isMultiSelect !== false
                                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400'
                                      : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500'
                                  )}
                                >
                                  {ctrl.isMultiSelect !== false ? 'Multi-select' : 'Single select'}
                                </button>
                              )}

                              {/* Date range default */}
                              {(ctrl.controlType === 'date_preset' ||
                                ctrl.controlType === 'date_range') && (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <select
                                    value={
                                      typeof ctrl.defaultValue === 'string' &&
                                      ctrl.defaultValue.startsWith('custom:')
                                        ? 'custom'
                                        : ctrl.defaultValue || 'all_time'
                                    }
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === 'custom') {
                                        const today = new Date().toISOString().split('T')[0];
                                        const past30 = new Date(Date.now() - 30 * 86400000)
                                          .toISOString()
                                          .split('T')[0];
                                        setExposedControls((prev) =>
                                          prev.map((c) =>
                                            c.id === ctrl.id
                                              ? { ...c, defaultValue: `custom:${past30},${today}` }
                                              : c
                                          )
                                        );
                                      } else {
                                        setExposedControls((prev) =>
                                          prev.map((c) =>
                                            c.id === ctrl.id ? { ...c, defaultValue: val } : c
                                          )
                                        );
                                      }
                                    }}
                                    className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-800 dark:text-zinc-200 outline-none cursor-pointer"
                                  >
                                    <option value="all_time">Default: All Time</option>
                                    <option value="today">Default: Today</option>
                                    <option value="yesterday">Default: Yesterday</option>
                                    <option value="this_week">Default: This Week</option>
                                    <option value="this_month">Default: This Month</option>
                                    <option value="past_7_days">Default: Past 7 Days</option>
                                    <option value="past_30_days">Default: Past 30 Days</option>
                                    <option value="past_90_days">Default: Past 90 Days</option>
                                    <option value="custom">Custom Fixed Range...</option>
                                  </select>

                                  {typeof ctrl.defaultValue === 'string' &&
                                    ctrl.defaultValue.startsWith('custom:') && (
                                      <div className="flex items-center gap-1.5 text-xs">
                                        <input
                                          type="date"
                                          value={
                                            ctrl.defaultValue.replace('custom:', '').split(',')[0] ||
                                            ''
                                          }
                                          onChange={(e) => {
                                            const currentTo =
                                              ctrl.defaultValue
                                                .replace('custom:', '')
                                                .split(',')[1] || '';
                                            setExposedControls((prev) =>
                                              prev.map((c) =>
                                                c.id === ctrl.id
                                                  ? {
                                                      ...c,
                                                      defaultValue: `custom:${e.target.value},${currentTo}`,
                                                    }
                                                  : c
                                              )
                                            );
                                          }}
                                          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-2 py-1 rounded-lg text-[11px] outline-none"
                                        />
                                        <span className="text-zinc-400">to</span>
                                        <input
                                          type="date"
                                          value={
                                            ctrl.defaultValue.replace('custom:', '').split(',')[1] ||
                                            ''
                                          }
                                          onChange={(e) => {
                                            const currentFrom =
                                              ctrl.defaultValue
                                                .replace('custom:', '')
                                                .split(',')[0] || '';
                                            setExposedControls((prev) =>
                                              prev.map((c) =>
                                                c.id === ctrl.id
                                                  ? {
                                                      ...c,
                                                      defaultValue: `custom:${currentFrom},${e.target.value}`,
                                                    }
                                                  : c
                                              )
                                            );
                                          }}
                                          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-2 py-1 rounded-lg text-[11px] outline-none"
                                        />
                                      </div>
                                    )}
                                </div>
                              )}

                              {/* Default value input for text/boolean */}
                              {ctrl.controlType === 'text' && (
                                <input
                                  type="text"
                                  value={ctrl.defaultValue || ''}
                                  onChange={(e) =>
                                    setExposedControls((prev) =>
                                      prev.map((c) =>
                                        c.id === ctrl.id ? { ...c, defaultValue: e.target.value } : c
                                      )
                                    )
                                  }
                                  placeholder="Default value..."
                                  className="px-2.5 py-1 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg w-32 outline-none focus:border-indigo-500"
                                />
                              )}

                              {ctrl.controlType === 'boolean' && (
                                <select
                                  value={ctrl.defaultValue ?? ''}
                                  onChange={(e) =>
                                    setExposedControls((prev) =>
                                      prev.map((c) =>
                                        c.id === ctrl.id ? { ...c, defaultValue: e.target.value } : c
                                      )
                                    )
                                  }
                                  className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none cursor-pointer"
                                >
                                  <option value="">Default: Any</option>
                                  <option value="true">Default: Yes</option>
                                  <option value="false">Default: No</option>
                                </select>
                              )}

                              {/* Admin Lock toggle on ALL controls */}
                              <button
                                type="button"
                                onClick={() =>
                                  setExposedControls((prev) =>
                                    prev.map((c) =>
                                      c.id === ctrl.id ? { ...c, isLocked: !c.isLocked } : c
                                    )
                                  )
                                }
                                className={cn(
                                  'text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1 cursor-pointer',
                                  ctrl.isLocked
                                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                    : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-800'
                                )}
                                title={
                                  ctrl.isLocked
                                    ? 'Locked to its default value for users'
                                    : 'Users can change this filter'
                                }
                              >
                                {ctrl.isLocked ? <Lock size={11} /> : <Unlock size={11} />}
                                <span>{ctrl.isLocked ? 'Locked' : 'Editable'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setExposedControls(exposedControls.filter((c) => c.id !== ctrl.id))
                                }
                                className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                title="Remove filter"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cross-Module Shared Fields (Field Aliases) */}
                  {scopedModuleObjects.length > 1 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                            <Link2 size={15} className="text-indigo-500" />
                            <span>Shared Cross-Module Fields</span>
                          </h3>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Map equivalent fields from different Modules (for example, Reference #) into one unified filter.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newAliasLabel}
                          onChange={(e) => setNewAliasLabel(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleAddFieldAlias()}
                          placeholder="New shared field name (e.g. Reference Number)"
                          className="flex-1 px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddFieldAlias}
                          disabled={!newAliasLabel.trim()}
                          className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus size={13} />
                          <span>Add Shared Field</span>
                        </button>
                      </div>

                      {fieldAliases.length > 0 && (
                        <div className="space-y-3">
                          {fieldAliases.map((alias) => (
                            <div
                              key={alias.id}
                              className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                                  {alias.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAlias(alias.id)}
                                  className="p-1 text-zinc-400 hover:text-rose-600 rounded-md cursor-pointer"
                                  title="Remove shared field"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {scopedModuleObjects.map((mod) => {
                                  const modFields = flattenFields(
                                    mod.layout || mod.config?.layout || []
                                  ).filter((f: any) => f.id);
                                  const currentMapping = alias.mappings.find(
                                    (m) => m.moduleId === mod.id
                                  );
                                  return (
                                    <div
                                      key={mod.id}
                                      className="flex items-center justify-between gap-2 p-2 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200/70 dark:border-zinc-800"
                                    >
                                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                                        {mod.name}
                                      </span>
                                      <select
                                        value={currentMapping?.fieldKey || ''}
                                        onChange={(e) =>
                                          handleUpdateAliasMapping(alias.id, mod.id, e.target.value)
                                        }
                                        className="px-2 py-1 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md max-w-[160px] outline-none"
                                      >
                                        <option value="">Not mapped</option>
                                        {modFields.map((f: any) => (
                                          <option key={f.id} value={f.id}>
                                            {f.label || f.name || f.id}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </main>
            </div>
          )}

          {/* TAB 3: COLUMNS */}
          {activeTab === 'columns' && (
            <div className="flex-1 flex overflow-hidden">
              {/* Left Sidebar: Columns Library */}
              <aside className="w-80 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col h-full overflow-hidden">
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <Columns size={14} className="text-indigo-500" />
                      <span>Available Columns</span>
                    </h3>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                      {filteredSystemColumns.length + filteredCustomFieldsForColumns.length}
                    </span>
                  </div>
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-2.5 text-zinc-400" />
                    <input
                      type="text"
                      value={columnSearchQuery}
                      onChange={(e) => setColumnSearchQuery(e.target.value)}
                      placeholder="Find a column..."
                      className="w-full pl-8 pr-8 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                    />
                    {columnSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setColumnSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      Standard Columns
                    </div>
                    <div className="space-y-1.5">
                      {filteredSystemColumns.map((sysCol) => {
                        const isIncluded = columnsConfig.some(
                          (c) => c.name === sysCol.name && c.visible !== false
                        );
                        return (
                          <div
                            key={sysCol.name}
                            className={cn(
                              'p-2.5 rounded-xl border flex items-center justify-between transition-colors',
                              isIncluded
                                ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800/70'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                            )}
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                {sysCol.label}
                              </div>
                            </div>
                            {isIncluded ? (
                              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full shrink-0">
                                <Check size={11} />
                                <span>Added</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddSystemColumn(sysCol)}
                                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                              >
                                <Plus size={12} />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      <span>Module Fields</span>
                      <span>{filteredCustomFieldsForColumns.length}</span>
                    </div>

                    {filteredCustomFieldsForColumns.length === 0 ? (
                      <p className="text-xs text-zinc-400 p-3 bg-zinc-50 dark:bg-zinc-950/50 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
                        {columnSearchQuery.trim()
                          ? 'No matching fields found.'
                          : 'Select Modules in Sources & Access to add their fields.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredCustomFieldsForColumns.map((field, i) => {
                          const isAlreadyAdded = columnsConfig.some(
                            (c) => c.name === field.id && c.visible !== false
                          );
                          return (
                            <div
                              key={`${field.moduleId}_${field.id}_${i}`}
                              className={cn(
                                'p-2.5 rounded-xl border flex items-center justify-between transition-colors',
                                isAlreadyAdded
                                  ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800/70'
                                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                              )}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                  {field.label}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                  {field.moduleName}
                                </div>
                              </div>
                              {isAlreadyAdded ? (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full shrink-0">
                                  <Check size={11} />
                                  <span>Added</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAddCustomColumn(field)}
                                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                                >
                                  <Plus size={12} />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </aside>

              {/* Right Canvas: Reorderable Columns */}
              <main className="flex-1 overflow-y-auto p-6 lg:p-8 bg-zinc-50/60 dark:bg-zinc-950/60 custom-scrollbar">
                <div className="max-w-4xl mx-auto space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                        <span>Result Columns</span>
                        <span className="text-[11px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-medium px-2 py-0.5 rounded-full">
                          {columnsConfig.filter((c) => c.visible !== false).length} visible
                        </span>
                      </h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Drag to reorder columns, rename headers, or choose how values are formatted.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetColumns}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>Reset Defaults</span>
                    </button>
                  </div>

                  {columnsConfig.length === 0 ? (
                    <div className="p-10 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 space-y-2">
                      <Columns size={22} className="mx-auto text-zinc-400" />
                      <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                        No columns configured
                      </h4>
                      <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                        Add fields from the left panel, or click Reset Defaults to restore standard columns.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {columnsConfig.map((col, idx) => {
                        const isDragging = draggedColumnIndex === idx;
                        const isDragOver =
                          dragOverColumnIndex === idx && draggedColumnIndex !== idx;

                        return (
                          <div
                            key={`${col.name}_${idx}`}
                            draggable
                            onDragStart={(e) => {
                              setDraggedColumnIndex(idx);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', String(idx));
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverColumnIndex !== idx) setDragOverColumnIndex(idx);
                            }}
                            onDragLeave={() => {
                              if (dragOverColumnIndex === idx) setDragOverColumnIndex(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleDropColumn(idx);
                            }}
                            onDragEnd={() => {
                              setDraggedColumnIndex(null);
                              setDragOverColumnIndex(null);
                            }}
                            className={cn(
                              'p-3 rounded-xl border flex items-center justify-between gap-3 transition-all select-none',
                              isDragging && 'opacity-30 border-dashed border-indigo-400',
                              isDragOver && 'border-indigo-500 ring-2 ring-indigo-500/20',
                              !isDragging &&
                                !isDragOver &&
                                (col.visible !== false
                                  ? 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                                  : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-200 dark:border-zinc-800 opacity-60')
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-grab active:cursor-grabbing"
                                title="Drag to reorder"
                              >
                                <GripVertical size={15} />
                              </div>

                              <div className="flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveColumn(idx, 'up')}
                                  className="p-0.5 text-zinc-400 hover:text-zinc-700 disabled:opacity-20 cursor-pointer"
                                  title="Move left"
                                >
                                  <ArrowUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === columnsConfig.length - 1}
                                  onClick={() => handleMoveColumn(idx, 'down')}
                                  className="p-0.5 text-zinc-400 hover:text-zinc-700 disabled:opacity-20 cursor-pointer"
                                  title="Move right"
                                >
                                  <ArrowDown size={12} />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleColumnVisibility(idx)}
                                className={cn(
                                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                                  col.visible !== false
                                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400'
                                )}
                                title={col.visible !== false ? 'Hide column' : 'Show column'}
                              >
                                {col.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
                              </button>

                              <div className="flex items-center gap-2 min-w-[180px]">
                                <input
                                  type="text"
                                  value={col.label}
                                  onChange={(e) => handleUpdateColumnLabel(idx, e.target.value)}
                                  className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                                  placeholder="Column header"
                                />
                                {col.moduleName && (
                                  <span className="text-[10px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 px-1.5 py-0.5 rounded-md shrink-0">
                                    {col.moduleName}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <select
                                value={col.type || 'text'}
                                onChange={(e) =>
                                  handleUpdateColumnType(idx, e.target.value as ColumnDisplayType)
                                }
                                className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none cursor-pointer"
                              >
                                <option value="text">Plain Text</option>
                                <option value="badge">Badge</option>
                                <option value="date">Date</option>
                                <option value="currency">Currency ($)</option>
                                <option value="number">Number</option>
                                <option value="boolean">Yes / No</option>
                                <option value="avatar">Person</option>
                                <option value="link">Record Link</option>
                              </select>

                              <button
                                type="button"
                                onClick={() => handleRemoveColumn(idx)}
                                className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                title="Remove column"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </main>
            </div>
          )}

          {/* TAB 4: DISPLAY */}
          {activeTab === 'layout' && (
            <div className="flex-1 overflow-y-auto p-6 lg:p-8 custom-scrollbar">
              <div className="max-w-4xl mx-auto space-y-6">
                <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Results Display
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Choose how results look and behave when team members run this search.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        id: 'table',
                        label: 'Table',
                        desc: 'Sortable columns for scanning many records quickly',
                      },
                      {
                        id: 'cards',
                        label: 'Cards',
                        desc: 'Visual cards ideal for summaries and files',
                      },
                      {
                        id: 'split',
                        label: 'Split View',
                        desc: 'Results list on the left with record details on the right',
                      },
                    ].map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setDefaultLayout(l.id as any)}
                        className={cn(
                          'p-4 rounded-xl border text-left transition-all cursor-pointer',
                          defaultLayout === l.id
                            ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                        )}
                      >
                        <div className="font-semibold text-xs text-zinc-900 dark:text-white">
                          {l.label}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1">{l.desc}</div>
                      </button>
                    ))}
                  </div>

                  {/* Default Sort */}
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Default Sort Order
                      </div>
                      <div className="text-xs text-zinc-500">
                        How results are ordered when the search first loads.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={defaultSort.key}
                        onChange={(e) =>
                          setDefaultSort((prev) => ({ ...prev, key: e.target.value }))
                        }
                        className="px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="created_at">Created Date</option>
                        <option value="updated_at">Updated Date</option>
                        <option value="title">Record Title</option>
                        <option value="status">Status</option>
                        <option value="module_name">Module</option>
                        {columnsConfig
                          .filter(
                            (c) =>
                              ![
                                'created_at',
                                'updated_at',
                                'title',
                                'status',
                                'module_name',
                              ].includes(c.name)
                          )
                          .map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.label}
                            </option>
                          ))}
                      </select>
                      <select
                        value={defaultSort.direction}
                        onChange={(e) =>
                          setDefaultSort((prev) => ({
                            ...prev,
                            direction: e.target.value as 'asc' | 'desc',
                          }))
                        }
                        className="px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100"
                      >
                        <option value="desc">Newest / High to Low</option>
                        <option value="asc">Oldest / Low to High</option>
                      </select>
                    </div>
                  </div>

                  {/* Target Entity */}
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        What to Return
                      </div>
                      <div className="text-xs text-zinc-500">
                        Show all matching records or only records with attached files.
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setEntityTarget('records')}
                        className={cn(
                          'px-3 py-1 rounded-md cursor-pointer transition-colors',
                          entityTarget === 'records'
                            ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-xs'
                            : 'text-zinc-500'
                        )}
                      >
                        All Records
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntityTarget('files')}
                        className={cn(
                          'px-3 py-1 rounded-md cursor-pointer transition-colors',
                          entityTarget === 'files'
                            ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-xs'
                            : 'text-zinc-500'
                        )}
                      >
                        Records with Files
                      </button>
                    </div>
                  </div>

                  {/* Results Per Page */}
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Results Per Page
                      </div>
                      <div className="text-xs text-zinc-500">
                        Number of records shown on each page.
                      </div>
                    </div>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100"
                    >
                      <option value={10}>10 records</option>
                      <option value={25}>25 records</option>
                      <option value={50}>50 records</option>
                      <option value={100}>100 records</option>
                    </select>
                  </div>

                  {/* Feature Toggles */}
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Allow CSV Export
                      </div>
                      <div className="text-xs text-zinc-500">
                        Let users download matching results as a CSV spreadsheet.
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={allowExport}
                      onChange={setAllowExport}
                      label="Allow CSV Export"
                    />
                  </div>

                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Allow Personal Presets
                      </div>
                      <div className="text-xs text-zinc-500">
                        Let users save their own filter combinations for quick reuse.
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={allowPersonalPresets}
                      onChange={setAllowPersonalPresets}
                      label="Allow Personal Presets"
                    />
                  </div>

                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Instant Search
                      </div>
                      <div className="text-xs text-zinc-500">
                        Update results automatically as users type or change filters.
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={enableInstantSearch}
                      onChange={setEnableInstantSearch}
                      label="Instant Search"
                    />
                  </div>
                </section>

                {/* Synonyms & Relevance Ranking (Phase 2) */}
                <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Synonyms & Search Ranking
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Expand keyword searches with equivalent terms and prioritize matches in key fields.
                    </p>
                  </div>

                  {/* Synonym Groups */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Synonym Groups
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newSynonymInput}
                        onChange={(e) => setNewSynonymInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const terms = newSynonymInput
                              .split(',')
                              .map((t) => t.trim())
                              .filter(Boolean);
                            if (terms.length >= 2) {
                              setSynonyms((prev) => [...prev, { id: `syn_${Date.now()}`, terms }]);
                              setNewSynonymInput('');
                              toast.success('Added synonym group');
                            } else {
                              toast.info('Enter at least 2 comma-separated terms');
                            }
                          }
                        }}
                        placeholder="Comma-separated terms, e.g. PO, Purchase Order, Order"
                        className="flex-1 px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const terms = newSynonymInput
                            .split(',')
                            .map((t) => t.trim())
                            .filter(Boolean);
                          if (terms.length < 2) {
                            toast.info('Enter at least 2 comma-separated terms');
                            return;
                          }
                          setSynonyms((prev) => [...prev, { id: `syn_${Date.now()}`, terms }]);
                          setNewSynonymInput('');
                          toast.success('Added synonym group');
                        }}
                        className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Add Group
                      </button>
                    </div>
                    {synonyms.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {synonyms.map((grp) => (
                          <div
                            key={grp.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 text-xs text-indigo-700 dark:text-indigo-300"
                          >
                            <span>{grp.terms.join(' = ')}</span>
                            <button
                              type="button"
                              onClick={() => setSynonyms((prev) => prev.filter((s) => s.id !== grp.id))}
                              className="p-0.5 hover:text-rose-600 cursor-pointer"
                              title="Remove synonym group"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Field Ranking Boosts */}
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Field Relevance Boosts
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={newRankField}
                        onChange={(e) => setNewRankField(e.target.value)}
                        className="px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                      >
                        <option value="title">Record Title</option>
                        <option value="name">Name</option>
                        {availableCustomFields.map((f, i) => (
                          <option key={`${f.id}_${i}`} value={f.id}>
                            {f.label} ({f.moduleName})
                          </option>
                        ))}
                      </select>
                      <select
                        value={newRankWeight}
                        onChange={(e) => setNewRankWeight(Number(e.target.value))}
                        className="px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                      >
                        <option value={2}>2× Boost</option>
                        <option value={3}>3× Boost (High)</option>
                        <option value={5}>5× Boost (Top Priority)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (rankingRules.some((r) => r.fieldKey === newRankField)) {
                            toast.info('Boost already exists for this field');
                            return;
                          }
                          const matched = availableCustomFields.find((f) => f.id === newRankField);
                          setRankingRules((prev) => [
                            ...prev,
                            {
                              id: `rank_${Date.now()}`,
                              fieldKey: newRankField,
                              label: matched?.label || (newRankField === 'title' ? 'Record Title' : newRankField),
                              weight: newRankWeight,
                            },
                          ]);
                        }}
                        className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-medium cursor-pointer"
                      >
                        Add Boost
                      </button>
                    </div>
                    {rankingRules.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {rankingRules.map((rule) => (
                          <div
                            key={rule.id}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-zinc-900 dark:text-white">
                                {rule.label || rule.fieldKey}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-medium">
                                {rule.weight}× weight
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setRankingRules((prev) => prev.filter((r) => r.id !== rule.id))
                              }
                              className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                              title="Remove ranking rule"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Collapsible Advanced SQL Preview */}
                <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedSql((v) => !v)}
                    className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Code size={15} className="text-zinc-400" />
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Advanced: Generated SQL Preview
                      </span>
                    </div>
                    {showAdvancedSql ? (
                      <ChevronDown size={15} className="text-zinc-400" />
                    ) : (
                      <ChevronRight size={15} className="text-zinc-400" />
                    )}
                  </button>
                  {showAdvancedSql && (
                    <div className="px-6 pb-5 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                      <pre className="p-4 bg-zinc-950 text-emerald-400 font-mono text-[11px] rounded-xl overflow-x-auto leading-relaxed border border-zinc-800">
                        {generatedSql || '-- Compiling query...'}
                      </pre>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB 5: LIVE PREVIEW */}
          {activeTab === 'preview' && (
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              <div className="max-w-5xl mx-auto h-full min-h-[520px]">
                <SearchRenderer
                  initialSearch={draftEntity}
                  title={name}
                  layout={defaultLayout}
                  allowExport={allowExport}
                  className="h-full"
                />
              </div>
            </div>
          )}
        </div>

        {/* Unified Workspace AI Copilot Drawer */}
        <StudioAICopilotDrawer
          isOpen={isAICopilotOpen}
          onClose={() => setIsAICopilotOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* Where Used Dependency Drawer */}
      <DependencyDrawer
        isOpen={isDepsOpen}
        onClose={() => setIsDepsOpen(false)}
        entityName={name || 'Untitled Search'}
        entityType="Search"
        dependencies={loadingDeps ? [] : dependencies}
      />
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestClose}
      onEscape={requestClose}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Search Studio..."
      loaderIcon={Search}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
