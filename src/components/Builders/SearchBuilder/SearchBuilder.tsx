import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Sparkles,
  MoreHorizontal,
  Code,
  Copy,
  GitBranch,
  Monitor,
  Tablet,
  Smartphone,
  Eye,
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
  SearchExecutionAggregates,
} from '../../../types/searchBuilder';
import {
  saveSavedSearch,
  compileSearchSql,
  fetchSearchDependencies,
  executeSearch,
} from '../../../services/searchService';
import { flattenFields, cn } from '../../../lib/utils';
import { extractWorkflowStatusesFromModules } from '../../../utils/workflowStatusExtractor';
import { SearchRenderer } from '../../Search/SearchRenderer';
import { Modal } from '../../UI/TabsAndModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import {
  StudioAICopilotDrawer,
  StudioAIContextPayload,
} from '../Common/StudioAICopilotDrawer';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';
import { CanvasZoomControl } from '../../Builder/CanvasZoomControl';
import {
  SearchCanvasPalette,
  PaletteFieldItem,
  SavedQueryOption,
} from './SearchCanvasPalette';
import { SearchDesignCanvas, CanvasSelection } from './SearchDesignCanvas';
import { SearchContextualInspector } from './SearchContextualInspector';

const DEFAULT_SYSTEM_COLUMNS: QueryColumnConfig[] = [
  { name: 'title', label: 'Record Title', type: 'link', visible: true, isCustom: false },
  { name: 'module_name', label: 'Module', type: 'text', visible: true, isCustom: false },
  { name: 'status', label: 'Status', type: 'badge', visible: true, isCustom: false },
  { name: 'assignee_name', label: 'Assigned To', type: 'avatar', visible: true, isCustom: false },
  { name: 'files', label: 'Files', type: 'number', visible: true, isCustom: false },
  { name: 'created_at', label: 'Created Date', type: 'date', visible: true, isCustom: false },
];

const AVAILABLE_SYSTEM_COLUMNS: QueryColumnConfig[] = [
  { name: 'title', label: 'Record Title', type: 'link', visible: true, isCustom: false },
  { name: 'module_name', label: 'Module', type: 'text', visible: true, isCustom: false },
  { name: 'status', label: 'Status', type: 'badge', visible: true, isCustom: false },
  { name: 'assignee_name', label: 'Assigned To', type: 'avatar', visible: true, isCustom: false },
  { name: 'files', label: 'Files', type: 'number', visible: true, isCustom: false },
  { name: 'created_at', label: 'Created Date', type: 'date', visible: true, isCustom: false },
  { name: 'updated_at', label: 'Updated Date', type: 'date', visible: true, isCustom: false },
  { name: 'id', label: 'Record ID', type: 'text', visible: true, isCustom: false },
];

export interface SearchBuilderProps {
  initialSearch?: SavedSearchEntity | null;
  onClose: () => void;
  onSaveSuccess?: (saved: SavedSearchEntity) => void;
  onOpenInQueryBuilder?: (sql: string, search: SavedSearchEntity) => void;
  draftMode?: boolean;
  draftModules?: Array<{ id: string; name: string; slug?: string; layout?: any[]; category?: string }>;
  onDirtyChange?: (isDirty: boolean) => void;
}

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

  // Viewport, Zoom, Selection & Preview Modal
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState<number>(1);
  const [selection, setSelection] = useState<CanvasSelection>({ type: 'settings' });
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  // Live Canvas Data State
  const [liveRows, setLiveRows] = useState<any[]>([]);
  const [liveTotalCount, setLiveTotalCount] = useState<number>(0);
  const [livePage, setLivePage] = useState<number>(1);
  const [liveAggregates, setLiveAggregates] = useState<SearchExecutionAggregates | null>(null);
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveKeyword, setLiveKeyword] = useState<string>('');
  const [liveRefreshTick, setLiveRefreshTick] = useState<number>(0);

  // Metadata State
  const [searchId, setSearchId] = useState(initialSearch?.id || '');
  const [name, setName] = useState(initialSearch?.name || 'Untitled Search');
  const [description, setDescription] = useState(initialSearch?.description || '');
  const [category, setCategory] = useState(initialSearch?.category || 'Operations');
  const [status, setStatus] = useState<QueryStatus>(initialSearch?.status || 'PUBLISHED');
  const [entityTarget, setEntityTarget] = useState<'records' | 'files'>(
    initialSearch?.searchConfig?.entityTarget || 'records'
  );

  // Data Source State (Modules OR Query Studio Saved Query)
  const [scopeType, setScopeType] = useState<SearchScopeType>(
    initialSearch?.scopeType || 'MULTI_MODULE'
  );
  const [targetModuleIds, setTargetModuleIds] = useState<string[]>(
    initialSearch?.targetModuleIds?.length ? initialSearch.targetModuleIds : []
  );
  const [sourceQueryId, setSourceQueryId] = useState<string>(
    initialSearch?.searchConfig?.sourceQueryId || ''
  );
  const [sourceQueryName, setSourceQueryName] = useState<string>(
    initialSearch?.searchConfig?.sourceQueryName || ''
  );
  const [savedQueries, setSavedQueries] = useState<SavedQueryOption[]>([]);

  // Columns State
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

  // RBAC & Roles
  const [allowedRoleIds, setAllowedRoleIds] = useState<string[]>(
    Array.isArray(initialSearch?.allowedRoleIds) ? initialSearch!.allowedRoleIds : []
  );
  const [availableRoles, setAvailableRoles] = useState<Array<{ id: string; name: string }>>([]);

  // Load workspace roles AND Query Studio Saved Queries
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    const headers: Record<string, string> = {
      'x-tenant-id': tenantId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    Promise.all([
      fetch(`${API_BASE_URL}/api/permissions/groups`, { headers })
        .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve(null)))
        .catch((): null => null),
      fetch(`${API_BASE_URL}/api/saved-queries`, { headers })
        .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve(null)))
        .catch((): null => null),
    ]).then(([rolesData, queriesData]) => {
      if (cancelled) return;
      if (rolesData) {
        const list = Array.isArray(rolesData) ? rolesData : rolesData?.groups || rolesData?.roles || [];
        setAvailableRoles(list.map((r: any) => ({ id: r.id || r.name, name: r.name || r.id })));
      }
      if (queriesData) {
        const qList = Array.isArray(queriesData) ? queriesData : queriesData?.queries || [];
        setSavedQueries(
          qList
            .filter((q: any) => !q.isSearchEnabled && q.id !== searchId)
            .map((q: any) => ({
              id: q.id,
              name: q.name,
              description: q.description,
              category: q.category,
              columnsConfig: q.columnsConfig,
              parameters: q.parameters,
            }))
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tenantId, token, searchId]);

  // Workflow statuses across scoped modules
  const workflowStatusOptions = useMemo(
    () => extractWorkflowStatusesFromModules(customModules, targetModuleIds),
    [customModules, targetModuleIds]
  );

  // Exposed Filters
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

  const autoSyncingBaselineRef = useRef(false);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (workflowStatusOptions.length > 0) {
      setExposedControls((prev) => {
        const nextOptionsJson = JSON.stringify(workflowStatusOptions);
        let changed = false;
        const next = prev.map((ctrl) => {
          if (ctrl.controlType !== 'status' && ctrl.fieldKey !== 'status') return ctrl;
          const nextMulti = ctrl.isMultiSelect ?? true;
          if (ctrl.isMultiSelect === nextMulti && JSON.stringify(ctrl.options || []) === nextOptionsJson) {
            return ctrl;
          }
          changed = true;
          return { ...ctrl, isMultiSelect: nextMulti, options: workflowStatusOptions };
        });
        if (!changed) return prev;
        if (!isDirtyRef.current) {
          autoSyncingBaselineRef.current = true;
        }
        return next;
      });
    }
  }, [workflowStatusOptions]);

  // Field Aliases, Synonyms & Ranking
  const [fieldAliases, setFieldAliases] = useState<SearchFieldAlias[]>(
    initialSearch?.searchConfig?.fieldAliases || []
  );
  const [synonyms, setSynonyms] = useState<SearchSynonymGroup[]>(
    initialSearch?.searchConfig?.synonyms || []
  );
  const [rankingRules, setRankingRules] = useState<SearchRankingRule[]>(
    initialSearch?.searchConfig?.rankingRules || []
  );

  // Display & Layout
  const [defaultLayout, setDefaultLayout] = useState<'table' | 'cards' | 'split'>(
    initialSearch?.searchConfig?.defaultLayout || 'table'
  );
  const [pageSize, setPageSize] = useState<number>(initialSearch?.searchConfig?.pageSize || 25);
  const [allowExport, setAllowExport] = useState(initialSearch?.searchConfig?.allowExport ?? true);
  const [allowPersonalPresets, setAllowPersonalPresets] = useState(
    initialSearch?.searchConfig?.allowPersonalPresets ?? true
  );
  const [enableInstantSearch, setEnableInstantSearch] = useState(
    initialSearch?.searchConfig?.enableInstantSearch ?? true
  );
  const [stickyFooter, setStickyFooter] = useState(
    initialSearch?.searchConfig?.stickyFooter ?? false
  );
  const [density, setDensity] = useState<'compact' | 'default' | 'spacious'>(
    initialSearch?.searchConfig?.density || 'default'
  );
  const [recordOpenMode, setRecordOpenMode] = useState<'modal' | 'page' | 'split'>(
    initialSearch?.searchConfig?.recordOpenMode || 'modal'
  );
  const [defaultSort, setDefaultSort] = useState<{ key: string; direction: 'asc' | 'desc' }>(
    initialSearch?.searchConfig?.defaultSort || { key: 'created_at', direction: 'desc' }
  );

  // Overlays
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

  // Live Canvas Data Execution (always shows real workspace records on the Design Canvas)
  useEffect(() => {
    if (!tenantId) return;
    const hasSource =
      Boolean(sourceQueryId) || scopeType === 'PLATFORM' || targetModuleIds.length > 0;
    if (!hasSource) {
      setLiveRows([]);
      setLiveTotalCount(0);
      setLiveAggregates(null);
      setLiveError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLiveLoading(true);
      setLiveError(null);
      try {
        const aggregateColumns = columnsConfig
          .filter(
            (c) =>
              c.visible !== false &&
              (c.type === 'currency' || c.type === 'number') &&
              c.name !== 'files'
          )
          .slice(0, 3)
          .map((c) => ({
            name: c.name,
            label: c.label || c.name,
            type: (c.type === 'currency' ? 'currency' : 'number') as 'currency' | 'number',
          }));

        const res = await executeSearch(
          {
            searchId: searchId || undefined,
            sourceQueryId: sourceQueryId || undefined,
            scopeType,
            targetModuleIds: scopeType === 'PLATFORM' || sourceQueryId ? [] : targetModuleIds,
            entityTarget,
            fieldAliases,
            synonyms,
            rankingRules,
            aggregateColumns,
            parameters: {},
            keyword: liveKeyword,
            page: livePage,
            pageSize,
            sortKey: defaultSort.key,
            sortDirection: defaultSort.direction,
          },
          tenantId,
          token
        );
        if (!cancelled) {
          setLiveRows(res.rows || []);
          setLiveTotalCount(res.totalCount || 0);
          setLiveAggregates(res.aggregates || null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setLiveError(err.message || 'Unable to load live preview data.');
        }
      } finally {
        if (!cancelled) setLiveLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    tenantId,
    token,
    searchId,
    sourceQueryId,
    scopeType,
    targetModuleIds,
    entityTarget,
    fieldAliases,
    synonyms,
    rankingRules,
    columnsConfig,
    defaultSort,
    liveKeyword,
    livePage,
    pageSize,
    liveRefreshTick,
  ]);

  // Generated SQL preview
  const [generatedSql, setGeneratedSql] = useState(initialSearch?.sql || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!tenantId || sourceQueryId) return;
    compileSearchSql(
      { scopeType, targetModuleIds, exposedControls, fieldAliases, entityTarget, defaultSort },
      tenantId,
      token
    ).then((sql) => {
      if (sql) setGeneratedSql(sql);
    });
  }, [
    scopeType,
    targetModuleIds,
    exposedControls,
    fieldAliases,
    entityTarget,
    defaultSort,
    sourceQueryId,
    tenantId,
    token,
  ]);

  // Available custom fields from selected modules
  const availableCustomFields = useMemo<PaletteFieldItem[]>(() => {
    const list: PaletteFieldItem[] = [];
    const scopedIds = scopeType === 'PLATFORM' ? customModules.map((m) => m.id) : targetModuleIds;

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
              parsedOptions = f.options.map((opt: any) =>
                typeof opt === 'string'
                  ? { label: opt, value: opt }
                  : {
                      label: opt.label || opt.name || String(opt.value),
                      value: String(opt.value ?? opt.label),
                    }
              );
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

  const scopedModuleObjects = useMemo(() => {
    if (scopeType === 'PLATFORM') return customModules;
    return customModules.filter((m) => targetModuleIds.includes(m.id));
  }, [scopeType, customModules, targetModuleIds]);

  // Handlers: Data Source
  const handleToggleModule = (modId: string) => {
    setSourceQueryId('');
    setSourceQueryName('');
    setTargetModuleIds((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleSelectSourceQuery = (sq: SavedQueryOption | null) => {
    if (!sq) {
      setSourceQueryId('');
      setSourceQueryName('');
      return;
    }
    setSourceQueryId(sq.id);
    setSourceQueryName(sq.name);
    if (Array.isArray(sq.columnsConfig) && sq.columnsConfig.length > 0) {
      setColumnsConfig(sq.columnsConfig);
    }
    toast.success(`Connected to Query Studio dataset "${sq.name}"`);
  };

  // Handlers: Filters
  const handleAddStandardControl = (
    type: 'assignee' | 'party' | 'status' | 'date_preset' | 'query',
    insertIndex?: number
  ) => {
    let nextCtrl: SearchParameterExposed | null = null;
    if (type === 'party') {
      if (exposedControls.some((c) => c.parameterName === 'partyId' || c.controlType === 'party')) {
        toast.info('People & Organisations filter is already on the bar');
        return;
      }
      nextCtrl = {
        id: `param_party_${Date.now()}`,
        parameterName: 'partyId',
        fieldKey: 'partyId',
        label: 'People & Organisations',
        controlType: 'party',
      };
    } else if (type === 'assignee') {
      if (exposedControls.some((c) => c.parameterName === 'assigneeId' || c.controlType === 'user')) {
        toast.info('Assigned To filter is already on the bar');
        return;
      }
      nextCtrl = {
        id: `param_assignee_${Date.now()}`,
        parameterName: 'assigneeId',
        fieldKey: 'assigneeId',
        label: 'Assigned To',
        controlType: 'user',
      };
    } else if (type === 'status') {
      if (exposedControls.some((c) => c.parameterName === 'status' || c.controlType === 'status')) {
        toast.info('Status filter is already on the bar');
        return;
      }
      nextCtrl = {
        id: `param_status_${Date.now()}`,
        parameterName: 'status',
        fieldKey: 'status',
        label: 'Status',
        controlType: 'status',
        isMultiSelect: true,
        options: workflowStatusOptions,
      };
    } else if (type === 'date_preset') {
      if (exposedControls.some((c) => c.parameterName === 'datePreset' || c.controlType === 'date_preset')) {
        toast.info('Date Range filter is already on the bar');
        return;
      }
      nextCtrl = {
        id: `param_date_${Date.now()}`,
        parameterName: 'datePreset',
        fieldKey: 'datePreset',
        label: 'Date Range',
        controlType: 'date_preset',
        defaultValue: 'past_30_days',
      };
    } else if (type === 'query') {
      if (exposedControls.some((c) => c.parameterName === 'query')) {
        toast.info('Keyword filter is already on the bar');
        return;
      }
      nextCtrl = {
        id: `param_query_${Date.now()}`,
        parameterName: 'query',
        fieldKey: 'query',
        label: 'Keyword',
        controlType: 'text',
      };
    }
    if (!nextCtrl) return;
    setExposedControls((prev) => {
      const copy = [...prev];
      if (insertIndex !== undefined) copy.splice(insertIndex, 0, nextCtrl!);
      else copy.push(nextCtrl!);
      return copy;
    });
    setSelection({ type: 'filter', id: nextCtrl.id });
    toast.success(`Added ${nextCtrl.label} filter`);
  };

  const handleAddCustomControl = (field: PaletteFieldItem, insertIndex?: number) => {
    const safeParamName = field.id.replace(/[^a-zA-Z0-9_]/g, '_');
    const lowerType = (field.type || '').toLowerCase();
    let controlType: SearchParameterExposed['controlType'] = 'text';
    let isMultiSelect: boolean | undefined = undefined;
    const options = field.options;

    if (
      ['select', 'radio', 'tag', 'duallist', 'checkboxgroup', 'multiselect', 'dropdown', 'choice'].includes(lowerType) ||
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
    } else if (
      ['party', 'contact', 'organisation', 'organization', 'client', 'customer', 'account', 'people_org'].includes(lowerType) ||
      /party|contact|org|client|customer/i.test(field.id)
    ) {
      controlType = 'party';
    } else if (['user', 'assignee', 'member', 'owner'].includes(lowerType)) {
      controlType = 'user';
    }

    const newCtrl: SearchParameterExposed = {
      id: `param_${safeParamName}_${Date.now()}`,
      parameterName: safeParamName,
      fieldKey: field.id,
      label: field.label,
      controlType,
      isMultiSelect,
      options,
    };
    setExposedControls((prev) => {
      const copy = [...prev];
      if (insertIndex !== undefined) copy.splice(insertIndex, 0, newCtrl);
      else copy.push(newCtrl);
      return copy;
    });
    setSelection({ type: 'filter', id: newCtrl.id });
    toast.success(`Added ${field.label} filter`);
  };

  const handleReorderFilter = (fromIdx: number, toIdx: number) => {
    setExposedControls((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  // Handlers: Columns
  const handleAddSystemColumn = (sysCol: QueryColumnConfig, insertIndex?: number) => {
    const existingIdx = columnsConfig.findIndex((c) => c.name === sysCol.name);
    if (existingIdx >= 0) {
      setColumnsConfig((prev) =>
        prev.map((c, i) => (i === existingIdx ? { ...c, visible: true } : c))
      );
      setSelection({ type: 'column', index: existingIdx });
      return;
    }
    setColumnsConfig((prev) => {
      const copy = [...prev];
      const next = { ...sysCol, visible: true };
      const idx = insertIndex !== undefined ? insertIndex : copy.length;
      copy.splice(idx, 0, next);
      setSelection({ type: 'column', index: idx });
      return copy;
    });
    toast.success(`Added ${sysCol.label} column`);
  };

  const handleAddCustomColumn = (field: PaletteFieldItem, insertIndex?: number) => {
    const existingIdx = columnsConfig.findIndex((c) => c.name === field.id);
    if (existingIdx >= 0) {
      setColumnsConfig((prev) =>
        prev.map((c, i) => (i === existingIdx ? { ...c, visible: true } : c))
      );
      setSelection({ type: 'column', index: existingIdx });
      return;
    }
    let colType: ColumnDisplayType = 'text';
    const lowerType = (field.type || '').toLowerCase();
    if (['currency', 'money'].includes(lowerType)) colType = 'currency';
    else if (['number', 'integer', 'float', 'decimal'].includes(lowerType)) colType = 'number';
    else if (['date', 'datetime', 'timestamp'].includes(lowerType)) colType = 'date';
    else if (['boolean', 'checkbox', 'toggle'].includes(lowerType)) colType = 'boolean';
    else if (lowerType === 'status') colType = 'badge';
    else if (['user', 'assignee', 'member'].includes(lowerType)) colType = 'avatar';

    const newCol: QueryColumnConfig = {
      name: field.id,
      label: field.label,
      type: colType,
      visible: true,
      isCustom: true,
      moduleName: field.moduleName,
    };
    setColumnsConfig((prev) => {
      const copy = [...prev];
      const idx = insertIndex !== undefined ? insertIndex : copy.length;
      copy.splice(idx, 0, newCol);
      setSelection({ type: 'column', index: idx });
      return copy;
    });
    toast.success(`Added ${field.label} column`);
  };

  const handleReorderColumn = (fromIdx: number, toIdx: number) => {
    setColumnsConfig((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setSelection({ type: 'column', index: toIdx });
  };

  // Parameters for Query Studio handoff
  const generatedParameters = useMemo(() => {
    const params: any[] = [];
    exposedControls.forEach((ctrl) => {
      const pName = (ctrl.parameterName || ctrl.id).replace(/[^a-zA-Z0-9_]/g, '_');
      params.push({
        id: `p_${pName}`,
        name: pName,
        label: ctrl.label,
        type: ctrl.controlType === 'number_range' ? 'number' : 'string',
        defaultValue: ctrl.defaultValue || '',
      });
    });
    return params;
  }, [exposedControls]);

  // Draft entity for Live Test & Query Studio bridge
  const draftEntity = useMemo<SavedSearchEntity>(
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
        stickyFooter,
        density,
        recordOpenMode,
        entityTarget,
        sourceQueryId: sourceQueryId || undefined,
        sourceQueryName: sourceQueryName || undefined,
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
      stickyFooter,
      density,
      recordOpenMode,
      entityTarget,
      sourceQueryId,
      sourceQueryName,
      exposedControls,
      fieldAliases,
      synonyms,
      rankingRules,
      defaultSort,
      status,
      initialSearch?.createdAt,
    ]
  );

  // Dirty-state tracking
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
        sourceQueryId,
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
        stickyFooter,
        density,
        recordOpenMode,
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
      sourceQueryId,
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
      stickyFooter,
      density,
      recordOpenMode,
      defaultSort,
      allowedRoleIds,
    ]
  );

  const baselineRef = useRef<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (baselineRef.current === null) {
      baselineRef.current = serializedSearchState;
      isDirtyRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    if (autoSyncingBaselineRef.current) {
      baselineRef.current = serializedSearchState;
      autoSyncingBaselineRef.current = false;
      isDirtyRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedSearchState !== baselineRef.current;
    isDirtyRef.current = dirty;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedSearchState]);

  const detailsGuard = useArtifactDetailsGuard('Search', name);

  // Save handler
  const handleSave = async (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSave(vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = (override?.description ?? description).trim();
    if (!effectiveName) {
      toast.error('Please enter a name for this search.');
      return;
    }
    if (!sourceQueryId && scopeType === 'MULTI_MODULE' && targetModuleIds.length === 0) {
      toast.error('Please select at least one Module or a Saved Query.');
      setSelection({ type: 'source' });
      return;
    }

    setIsSaving(true);
    const searchConfig: SearchUXConfig = {
      defaultLayout,
      pageSize,
      allowExport,
      allowPersonalPresets,
      enableInstantSearch,
      stickyFooter,
      density,
      recordOpenMode,
      entityTarget,
      sourceQueryId: sourceQueryId || undefined,
      sourceQueryName: sourceQueryName || undefined,
      exposedControls,
      fieldAliases,
      synonyms,
      rankingRules,
      defaultSort,
    };

    const payload: Partial<SavedSearchEntity> = {
      id: searchId || undefined,
      tenantId,
      name: effectiveName,
      description: effectiveDescription,
      category,
      isSearchEnabled: true,
      scopeType,
      targetModuleIds: scopeType === 'PLATFORM' || sourceQueryId ? [] : targetModuleIds,
      allowedRoleIds,
      searchConfig,
      columnsConfig,
      sql: generatedSql,
      parameters: generatedParameters,
      status,
    };

    try {
      if (draftMode) {
        const draftSaved = { ...payload, id: searchId || `search_${Date.now()}` } as SavedSearchEntity;
        baselineRef.current = serializedSearchState;
        isDirtyRef.current = false;
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success(`Search "${draftSaved.name}" saved to Solution draft.`);
        if (onSaveSuccess) onSaveSuccess(draftSaved);
        onClose();
        return;
      }
      const saved = await saveSavedSearch(payload, tenantId, token);
      setSearchId(saved.id);
      baselineRef.current = serializedSearchState;
      isDirtyRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success(status === 'DRAFT' ? 'Search saved as draft.' : 'Search saved and published.');
      if (onSaveSuccess) onSaveSuccess(saved);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save search');
    } finally {
      setIsSaving(false);
    }
  };

  // Ctrl+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isSaving && isDirty) handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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

  // AI Sidebar one-click proposal handler
  useEffect(() => {
    const onApplySearchProposal = (evt: Event) => {
      const prop = (evt as CustomEvent).detail;
      if (!prop || typeof prop !== 'object') return;
      if (prop.name) setName(String(prop.name));
      if (prop.description !== undefined) setDescription(String(prop.description));
      if (prop.category) setCategory(String(prop.category));
      if (prop.entityTarget === 'records' || prop.entityTarget === 'files') setEntityTarget(prop.entityTarget);
      if (Array.isArray(prop.exposedControls) && prop.exposedControls.length > 0) {
        setExposedControls(
          prop.exposedControls.map((c: any, idx: number) => ({
            id: String(c?.id || c?.fieldKey || `ctrl_ai_${Date.now()}_${idx}`),
            parameterName: String(c?.parameterName || c?.fieldKey || `param_${idx}`),
            fieldKey: String(c?.fieldKey || c?.parameterName || 'status'),
            label: String(c?.label || c?.fieldKey || 'Filter'),
            controlType: (c?.controlType || 'text') as any,
            ...(typeof c?.isMultiSelect === 'boolean' ? { isMultiSelect: c.isMultiSelect } : {}),
            ...(c?.defaultValue !== undefined ? { defaultValue: c.defaultValue } : {}),
          }))
        );
      }
      if (Array.isArray(prop.columnsConfig) && prop.columnsConfig.length > 0) {
        setColumnsConfig(
          prop.columnsConfig.map((col: any) => ({
            name: String(col?.name || 'title'),
            label: String(col?.label || col?.name || 'Column'),
            type: (col?.type || 'text') as any,
            visible: col?.visible !== false,
            isCustom: !AVAILABLE_SYSTEM_COLUMNS.some((sc) => sc.name === col?.name),
          }))
        );
      }
      toast.success(prop.summary || 'Applied AI proposal to Search Studio');
    };
    window.addEventListener('aurora:apply_search_changes', onApplySearchProposal);
    return () => window.removeEventListener('aurora:apply_search_changes', onApplySearchProposal);
  }, []);

  // Unified AI Copilot Context
  const aiEntityContext = useMemo<StudioAIContextPayload>(
    () => ({
      domain: 'search_studio',
      id: searchId || 'new-search',
      title: name || 'Untitled Search',
      status,
      activeTab: 'canvas',
      keyAttributes: {
        category,
        scopeType,
        sourceQueryId: sourceQueryId || null,
        sourceQueryName: sourceQueryName || null,
        targetModuleIds,
        entityTarget,
        defaultLayout,
        pageSize,
        exposedControls: exposedControls.map((c) => ({
          label: c.label,
          fieldKey: c.fieldKey,
          controlType: c.controlType,
          isLocked: c.isLocked,
        })),
        visibleColumns: columnsConfig.filter((c) => c.visible !== false).map((c) => c.label),
        fieldAliasesCount: fieldAliases.length,
        synonymsCount: synonyms.length,
        rankingRulesCount: rankingRules.length,
        allowedRoleIds,
      },
    }),
    [
      searchId,
      name,
      status,
      category,
      scopeType,
      sourceQueryId,
      sourceQueryName,
      targetModuleIds,
      entityTarget,
      defaultLayout,
      pageSize,
      exposedControls,
      columnsConfig,
      fieldAliases,
      synonyms,
      rankingRules,
      allowedRoleIds,
    ]
  );

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(onClose);
  const requestClose = () => {
    if (draftMode) onClose();
    else triggerExit(onClose);
  };

  const lifecycle = useStudioLifecycle({
    studioType: 'search',
    artifactId: initialSearch?.id || null,
    artifactName: name || 'Untitled Search',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      description,
      targetModuleIds,
      columnsConfig,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (Array.isArray(snap.targetModuleIds)) setTargetModuleIds(snap.targetModuleIds);
      if (Array.isArray(snap.columnsConfig)) setColumnsConfig(snap.columnsConfig);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
  });

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden font-sans">
      {/* Unified 48px Google-Style Top Bar (Module Studio Exemplar) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Search Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIcon={draftMode ? undefined : Search}
        isDirty={isDirty}
        onClose={draftMode ? undefined : requestClose}
        artifactDetails={{
          artifactType: 'Search',
          name,
          description,
          placeholder: 'Untitled Search',
          promptOnLaunch: !initialSearch?.id && !draftMode,
          onCancelCreate: () => triggerExit(onClose),
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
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
          <div className="flex items-center gap-2">
            {/* Viewport & Zoom Controls (matching Module Studio) */}
            <div className="hidden lg:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              {[
                { id: 'desktop' as const, icon: Monitor, label: 'Desktop' },
                { id: 'tablet' as const, icon: Tablet, label: 'Tablet' },
                { id: 'mobile' as const, icon: Smartphone, label: 'Mobile' },
              ].map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={cn(
                    'p-1.5 rounded-md transition-colors cursor-pointer',
                    viewport === vp.id
                      ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                  )}
                  title={`${vp.label} viewport`}
                >
                  <vp.icon size={13} />
                </button>
              ))}
            </div>

            <div className="hidden md:block">
              <CanvasZoomControl
                zoom={zoom}
                onChange={setZoom}
                onFit={() => setZoom(1)}
              />
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-1">
            {/* Full-Screen End-User Preview (matching Module Studio) */}
            <button
              type="button"
              onClick={() => setIsPreviewModalOpen(true)}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isPreviewModalOpen
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Preview full end-user search"
            >
              <Eye size={14} />
              <span className="hidden xl:inline">Preview</span>
            </button>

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
                <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1.5 z-50">
                  {!draftMode && (
                    <button
                      type="button"
                      onClick={handleInspectDependencies}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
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
        saveTitle="Save search (Ctrl+S)"
        isSaving={isSaving}
      />

      {/* Main 3-Pane Live Visual Canvas Body */}
      <div className="flex-1 overflow-hidden flex min-h-0">
        {/* LEFT PALETTE */}
        <SearchCanvasPalette
          scopeType={scopeType}
          onScopeTypeChange={(next) => {
            setSourceQueryId('');
            setSourceQueryName('');
            setScopeType(next);
          }}
          sourceQueryId={sourceQueryId}
          onSelectSourceQuery={handleSelectSourceQuery}
          savedQueries={savedQueries}
          customModules={customModules}
          targetModuleIds={targetModuleIds}
          onToggleModule={handleToggleModule}
          exposedControls={exposedControls}
          availableCustomFields={availableCustomFields}
          onAddStandardControl={handleAddStandardControl}
          onAddCustomControl={handleAddCustomControl}
          systemColumns={AVAILABLE_SYSTEM_COLUMNS}
          columnsConfig={columnsConfig}
          onAddSystemColumn={handleAddSystemColumn}
          onAddCustomColumn={handleAddCustomColumn}
        />

        {/* CENTER LIVE-DATA DOTTED WYSIWYG CANVAS */}
        <SearchDesignCanvas
          name={name}
          description={description}
          zoom={zoom}
          viewport={viewport}
          selection={selection}
          onSelect={setSelection}
          scopeType={scopeType}
          sourceQueryId={sourceQueryId}
          sourceQueryName={sourceQueryName}
          selectedModules={scopedModuleObjects}
          entityTarget={entityTarget}
          allowedRoleIds={allowedRoleIds}
          onOpenInQueryBuilder={
            onOpenInQueryBuilder
              ? () => onOpenInQueryBuilder(generatedSql, draftEntity)
              : undefined
          }
          liveRows={liveRows}
          liveTotalCount={liveTotalCount}
          livePage={livePage}
          pageSize={pageSize}
          onLivePageChange={setLivePage}
          liveAggregates={liveAggregates}
          liveLoading={liveLoading}
          liveError={liveError}
          liveKeyword={liveKeyword}
          onLiveKeywordChange={(kw) => {
            setLivePage(1);
            setLiveKeyword(kw);
          }}
          onRefreshLive={() => setLiveRefreshTick((t) => t + 1)}
          isDraftMode={draftMode}
          exposedControls={exposedControls}
          fieldAliases={fieldAliases}
          onDropFilterFromPalette={(payload, idx) => {
            if (payload.kind === 'standard-filter') handleAddStandardControl(payload.type, idx);
            else if (payload.kind === 'custom-filter') handleAddCustomControl(payload.field, idx);
          }}
          onReorderFilter={handleReorderFilter}
          onRemoveFilter={(id) => {
            setExposedControls((prev) => prev.filter((c) => c.id !== id));
            if (selection.type === 'filter' && selection.id === id) {
              setSelection({ type: 'settings' });
            }
          }}
          columnsConfig={columnsConfig}
          defaultLayout={defaultLayout}
          onDefaultLayoutChange={setDefaultLayout}
          allowExport={allowExport}
          allowPersonalPresets={allowPersonalPresets}
          stickyFooter={stickyFooter}
          density={density}
          onDropColumnFromPalette={(payload, idx) => {
            if (payload.kind === 'system-column') handleAddSystemColumn(payload.col, idx);
            else if (payload.kind === 'custom-column') handleAddCustomColumn(payload.field, idx);
          }}
          onReorderColumn={handleReorderColumn}
          onRemoveColumn={(idx) => {
            setColumnsConfig((prev) => prev.filter((_, i) => i !== idx));
            setSelection({ type: 'settings' });
          }}
        />

        {/* RIGHT CONTEXTUAL INSPECTOR (hidden while AI drawer is open for maximum canvas room) */}
        {!isAICopilotOpen && (
          <SearchContextualInspector
            selection={selection}
            onSelect={setSelection}
            category={category}
            onCategoryChange={setCategory}
            description={description}
            onDescriptionChange={setDescription}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            allowExport={allowExport}
            onAllowExportChange={setAllowExport}
            allowPersonalPresets={allowPersonalPresets}
            onAllowPersonalPresetsChange={setAllowPersonalPresets}
            enableInstantSearch={enableInstantSearch}
            onEnableInstantSearchChange={setEnableInstantSearch}
            stickyFooter={stickyFooter}
            onStickyFooterChange={setStickyFooter}
            density={density}
            onDensityChange={setDensity}
            recordOpenMode={recordOpenMode}
            onRecordOpenModeChange={setRecordOpenMode}
            defaultSort={defaultSort}
            onDefaultSortChange={setDefaultSort}
            allowedRoleIds={allowedRoleIds}
            onAllowedRoleIdsChange={setAllowedRoleIds}
            availableRoles={availableRoles}
            scopeType={scopeType}
            onScopeTypeChange={setScopeType}
            sourceQueryId={sourceQueryId}
            sourceQueryName={sourceQueryName}
            savedQueries={savedQueries}
            onSelectSourceQuery={handleSelectSourceQuery}
            entityTarget={entityTarget}
            onEntityTargetChange={setEntityTarget}
            scopedModuleObjects={scopedModuleObjects}
            fieldAliases={fieldAliases}
            onAddFieldAlias={(label) => {
              const aliasName = label
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_|_$/g, '');
              if (!aliasName) return;
              setFieldAliases((prev) => [
                ...prev,
                { id: `alias_${Date.now()}`, aliasName, label, mappings: [] },
              ]);
            }}
            onUpdateAliasMapping={(aliasId, moduleId, fieldKey) => {
              setFieldAliases((prev) =>
                prev.map((a) => {
                  if (a.id !== aliasId) return a;
                  const filtered = a.mappings.filter((m) => m.moduleId !== moduleId);
                  return fieldKey
                    ? { ...a, mappings: [...filtered, { moduleId, fieldKey }] }
                    : { ...a, mappings: filtered };
                })
              );
            }}
            onRemoveAlias={(aliasId) =>
              setFieldAliases((prev) => prev.filter((a) => a.id !== aliasId))
            }
            onOpenInQueryBuilder={
              onOpenInQueryBuilder
                ? () => onOpenInQueryBuilder(generatedSql, draftEntity)
                : undefined
            }
            exposedControls={exposedControls}
            onUpdateControl={(id, patch) =>
              setExposedControls((prev) =>
                prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
              )
            }
            onRemoveControl={(id) =>
              setExposedControls((prev) => prev.filter((c) => c.id !== id))
            }
            columnsConfig={columnsConfig}
            onUpdateColumn={(idx, patch) =>
              setColumnsConfig((prev) =>
                prev.map((c, i) => (i === idx ? { ...c, ...patch } : c))
              )
            }
            onRemoveColumn={(idx) =>
              setColumnsConfig((prev) => prev.filter((_, i) => i !== idx))
            }
            synonyms={synonyms}
            onAddSynonymGroup={(terms) =>
              setSynonyms((prev) => [...prev, { id: `syn_${Date.now()}`, terms }])
            }
            onRemoveSynonymGroup={(id) =>
              setSynonyms((prev) => prev.filter((s) => s.id !== id))
            }
            rankingRules={rankingRules}
            onAddRankingRule={(fieldKey, label, weight) => {
              if (rankingRules.some((r) => r.fieldKey === fieldKey)) {
                toast.info('Boost already exists for this field');
                return;
              }
              setRankingRules((prev) => [
                ...prev,
                { id: `rank_${Date.now()}`, fieldKey, label, weight },
              ]);
            }}
            onRemoveRankingRule={(id) =>
              setRankingRules((prev) => prev.filter((r) => r.id !== id))
            }
            availableCustomFields={availableCustomFields}
            generatedSql={generatedSql}
          />
        )}

        {/* Unified Workspace AI Copilot Drawer */}
        <StudioAICopilotDrawer
          isOpen={isAICopilotOpen}
          onClose={() => setIsAICopilotOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* Full End-User Preview Modal (matches Module Studio Preview button) */}
      {isPreviewModalOpen && (
        <Modal
          isOpen={isPreviewModalOpen}
          onClose={() => setIsPreviewModalOpen(false)}
          size="xl"
          title={`Preview: ${name || 'Untitled Search'}`}
        >
          <div className="h-[80vh] p-2">
            <SearchRenderer
              initialSearch={draftEntity}
              title={name}
              layout={defaultLayout}
              allowExport={allowExport}
              className="h-full"
            />
          </div>
        </Modal>
      )}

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
