import React, { useState, useMemo } from 'react';
import { 
  Layers, Settings, Filter, Table as TableIcon, Play, Save, X, Plus, Trash2,
  Sparkles, Check, ChevronRight, Palette, Edit3, Sliders,
  Layout, Columns, Kanban, CreditCard, Maximize2, PanelRight, SlidersHorizontal,
  FolderKanban
} from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { QueueEntity, ConditionalFormattingRule } from '../../../types/platform';
import { Button } from '../../UI/Primitives';
import { DynamicIcon } from '../../UI/DynamicIcon';
import { QueueRenderer } from './QueueRenderer';
import { GlobalMetricMultiPicker } from '../../UI/GlobalMetricConfigPanel';
import { GlobalMetricEmbedConfig } from '../../../types/kpi';
import { ConditionalFormattingModal } from '../../Builder/ConditionalFormattingModal';
import { flattenFields, slugify, cn, PRESET_FORMATTING_MAP } from '../../../lib/utils';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { BuilderSaveButton } from '../Common/BuilderSaveButton';
import { toast } from 'sonner';

export interface QueueBuilderProps {
  initialQueue?: QueueEntity | null;
  onSave: (queue: QueueEntity) => void;
  onCancel?: () => void;
  isSaving?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  draftMode?: boolean;
}

const POPULAR_ICONS = [
  'ListOrdered', 'Inbox', 'ClipboardList', 'Layers', 'CheckSquare',
  'AlertCircle', 'Clock', 'Flame', 'Zap', 'ShieldAlert', 'Filter', 'Kanban', 'Columns'
];

export const QueueBuilder: React.FC<QueueBuilderProps> = ({
  initialQueue,
  onSave,
  onCancel,
  isSaving = false,
  onDirtyChange,
  draftMode = false
}) => {
  const { tenant, modules } = usePlatform();

  // Active custom business data modules only
  const activeCustomModules = useMemo(() => {
    return (modules || []).filter((m: any) => {
      if (m.type === 'PAGE' || m.type === 'REPORT') return false;
      if (m.enabled === false || m.status === 'INACTIVE') return false;
      if (m.type === 'PLATFORM' || m.type === 'SYSTEM') return false;
      if (m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
      if (m.config?.isPlatform || m.config?.isSystem) return false;
      const isPlatform = PLATFORM_MODULES.some(pm =>
        pm.id === m.id || pm.id === m.templateId || pm.name.toLowerCase() === m.name?.toLowerCase() || pm.slug === m.templateId
      );
      if (isPlatform) return false;
      const lower = (m.name || '').toLowerCase();
      if (lower === 'my work' || lower === 'dashboard' || lower === 'my reports') return false;
      return true;
    });
  }, [modules]);

  // Form state
  const [activeTab, setActiveTab] = useState<'general' | 'filters' | 'columns' | 'layouts' | 'formatting' | 'preview'>('general');
  const [name, setName] = useState(initialQueue?.name || 'New Work Queue');
  const [description, setDescription] = useState(initialQueue?.description || '');
  const [iconName, setIconName] = useState(initialQueue?.iconName || 'ListOrdered');
  const [isUnifiedQueue, setIsUnifiedQueue] = useState(
    initialQueue?.isUnifiedQueue ?? (initialQueue?.moduleIds && initialQueue.moduleIds.length > 1) ?? false
  );
  const [moduleId, setModuleId] = useState<string>(
    initialQueue?.moduleId || (activeCustomModules[0]?.id || '')
  );
  const [moduleIds, setModuleIds] = useState<string[]>(
    initialQueue?.moduleIds || (initialQueue?.moduleId ? [initialQueue.moduleId] : (activeCustomModules[0]?.id ? [activeCustomModules[0].id] : []))
  );

  // Layout & Detail Options State
  const [listLayout, setListLayout] = useState<'table' | 'split' | 'kanban' | 'cards'>(
    initialQueue?.queueConfig?.listLayout || 'table'
  );
  const [kanbanGroupBy, setKanbanGroupBy] = useState<string>(
    initialQueue?.queueConfig?.listSettings?.kanbanGroupBy || 'status'
  );
  const [cardFields] = useState<string[]>(
    initialQueue?.queueConfig?.listSettings?.cardFields || ['id', 'status', 'priority', 'assigneeId', 'createdAt']
  );
  const [tableDensity, setTableDensity] = useState<'compact' | 'standard' | 'spacious'>(
    initialQueue?.queueConfig?.listSettings?.density || 'standard'
  );
  const [detailViewMode, setDetailViewMode] = useState<'page' | 'modal' | 'split'>(
    initialQueue?.queueConfig?.detailViewMode || (listLayout === 'split' ? 'split' : 'page')
  );
  const [detailLayoutType, setDetailLayoutType] = useState<'tabs' | 'split' | 'sidebar' | 'process' | 'accordion'>(
    initialQueue?.queueConfig?.detailLayoutType || 'tabs'
  );
  const [showKpis, setShowKpis] = useState<boolean>(
    Boolean((initialQueue?.queueConfig as any)?.showKpis)
  );
  const [headerMetrics, setHeaderMetrics] = useState<GlobalMetricEmbedConfig[]>(
    Array.isArray((initialQueue?.queueConfig as any)?.headerMetrics)
      ? (initialQueue?.queueConfig as any).headerMetrics
      : []
  );

  // Auto-sync initial moduleId when custom modules finish loading (without marking dirty)
  const autoSyncedModuleRef = React.useRef(false);
  React.useEffect(() => {
    let changed = false;
    if (!moduleId && activeCustomModules.length > 0) {
      setModuleId(activeCustomModules[0].id);
      changed = true;
    }
    if ((!moduleIds || moduleIds.length === 0 || (moduleIds.length === 1 && !moduleIds[0])) && activeCustomModules.length > 0) {
      setModuleIds([activeCustomModules[0].id]);
      changed = true;
    }
    if (changed) {
      autoSyncedModuleRef.current = true;
    }
  }, [activeCustomModules, moduleId, moduleIds]);

  // Condition Rules
  const [rules, setRules] = useState<any[]>(() => {
    return initialQueue?.queueConfig?.conditions?.rules || [];
  });

  // Conditional Formatting Rules
  const [formattingRules, setFormattingRules] = useState<ConditionalFormattingRule[]>(() => {
    return initialQueue?.queueConfig?.formattingRules || [];
  });
  const [editingFormattingRule, setEditingFormattingRule] = useState<ConditionalFormattingRule | null>(null);
  const [isFormattingModalOpen, setIsFormattingModalOpen] = useState(false);

  // Display Columns
  const [selectedColumns, setSelectedColumns] = useState<string[]>(() => {
    return initialQueue?.queueConfig?.columns || ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'];
  });

  // Default Sort
  const [defaultSortKey, setDefaultSortKey] = useState(
    initialQueue?.queueConfig?.defaultSort?.key || 'createdAt'
  );
  const [defaultSortDir, setDefaultSortDir] = useState<'asc' | 'desc'>(
    initialQueue?.queueConfig?.defaultSort?.direction || 'desc'
  );
  const serializedQueueState = useMemo(() => JSON.stringify({
    name, description, iconName, isUnifiedQueue, moduleId, moduleIds,
    listLayout, kanbanGroupBy, cardFields, tableDensity, detailViewMode, detailLayoutType,
    rules, formattingRules, selectedColumns, defaultSortKey, defaultSortDir, headerMetrics
  }), [
    name, description, iconName, isUnifiedQueue, moduleId, moduleIds,
    listLayout, kanbanGroupBy, cardFields, tableDensity, detailViewMode, detailLayoutType,
    rules, formattingRules, selectedColumns, defaultSortKey, defaultSortDir, headerMetrics
  ]);
  const baselineQueueSnapshotRef = React.useRef<string | null>(null);
  const lastQueueIdRef = React.useRef<string | undefined>(initialQueue?.id);

  const [isDirty, setIsDirty] = useState(false);

  React.useEffect(() => {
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
      return filtered.length > 0 ? filtered : (activeCustomModules[0]?.id ? [activeCustomModules[0].id] : []);
    }
    const single = moduleId || activeCustomModules[0]?.id;
    return single ? [single] : [];
  }, [isUnifiedQueue, moduleIds, moduleId, activeCustomModules]);

  // Available Fields across target modules
  const availableFields = useMemo(() => {
    const list: { id: string; label: string; group: string; type?: string }[] = [
      { id: 'currentUser.memberId', label: 'Current User (Assignee Token)', group: 'Session Variables' },
      { id: 'currentUser.id', label: 'Current User ID', group: 'Session Variables' },
      { id: 'id', label: 'Record ID', group: 'System Fields' },
      { id: 'title', label: 'Title / Subject', group: 'System Fields' },
      { id: 'status', label: 'Status', group: 'System Fields' },
      { id: 'priority', label: 'Priority', group: 'System Fields' },
      { id: 'assigneeId', label: 'Assignee', group: 'System Fields' },
      { id: 'createdAt', label: 'Created At', group: 'System Fields' },
      { id: 'updatedAt', label: 'Last Modified', group: 'System Fields' },
    ];

    currentTargetModuleIds.forEach((mId) => {
      const mod = modules.find((m: any) => m.id === mId);
      if (mod && mod.layout) {
        const flat = flattenFields(mod.layout);
        flat.forEach((f: any) => {
          if (!list.some(item => item.id === f.id)) {
            list.push({
              id: f.id,
              label: `${f.label || f.name} (${mod.name})`,
              group: `${mod.name} Fields`,
              type: f.type
            });
          }
        });
      }
    });

    return list;
  }, [currentTargetModuleIds, modules]);

  // Available Columns Options
  const availableColumnOptions = useMemo(() => {
    const standardCols = [
      { id: 'id', label: 'Record ID', group: 'Standard' },
      { id: 'moduleId', label: 'Source Module', group: 'Standard' },
      { id: 'title', label: 'Title / Key', group: 'Standard' },
      { id: 'status', label: 'Status', group: 'Standard' },
      { id: 'priority', label: 'Priority', group: 'Standard' },
      { id: 'assigneeId', label: 'Assignee Avatar/Name', group: 'Standard' },
      { id: 'createdAt', label: 'Creation Date', group: 'Standard' },
      { id: 'updatedAt', label: 'Last Modified', group: 'Standard' },
    ];

    const customCols: { id: string; label: string; group: string }[] = [];
    currentTargetModuleIds.forEach((mId) => {
      const mod = modules.find((m: any) => m.id === mId);
      if (mod && mod.layout) {
        const flat = flattenFields(mod.layout);
        flat.forEach((f: any) => {
          if (!standardCols.some(c => c.id === f.id) && !customCols.some(c => c.id === f.id)) {
            customCols.push({
              id: f.id,
              label: `${f.label || f.name}`,
              group: mod.name
            });
          }
        });
      }
    });

    return [...standardCols, ...customCols];
  }, [currentTargetModuleIds, modules]);

  // Handle Save
  const handleSaveClick = () => {
    if (!name.trim()) {
      toast.error('Please enter a queue title');
      return;
    }

    const effectiveModuleIds = currentTargetModuleIds;
    if (effectiveModuleIds.length === 0) {
      toast.error('Please select at least one target module');
      return;
    }

    const effectiveModuleId = isUnifiedQueue ? undefined : (moduleId || effectiveModuleIds[0]);

    const payload: QueueEntity = {
      id: initialQueue?.id || `queue_${Date.now()}`,
      tenantId: tenant?.id || 't1',
      name: name.trim(),
      slug: slugify(name.trim()),
      description: description.trim(),
      iconName,
      isGlobal: true,
      isUnifiedQueue,
      moduleId: effectiveModuleId,
      moduleName: effectiveModuleId ? modules.find((m: any) => m.id === effectiveModuleId)?.name : undefined,
      moduleIds: effectiveModuleIds,
      queueConfig: {
        conditions: {
          type: 'group',
          logicalOperator: 'AND',
          rules: rules.filter(r => r.fieldId)
        },
        columns: selectedColumns.length > 0 ? selectedColumns : ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'],
        defaultSort: { key: defaultSortKey, direction: defaultSortDir },
        formattingRules,
        listLayout,
        listSettings: {
          kanbanGroupBy,
          cardFields,
          density: tableDensity
        },
        detailViewMode,
        detailLayoutType,
        showKpis,
        headerMetrics
      },
      version: (initialQueue?.version || 0) + 1,
      status: 'PUBLISHED',
      updatedAt: new Date().toISOString()
    };

    baselineQueueSnapshotRef.current = serializedQueueState;
    setIsDirty(false);
    onDirtyChange?.(false);
    onSave(payload);
  };

  // Preview Queue Draft Entity
  const previewDraftQueue = useMemo<QueueEntity>(() => ({
    id: initialQueue?.id || 'temp-preview-queue',
    tenantId: tenant?.id || 't1',
    name: name || 'Queue Preview',
    description,
    iconName,
    isGlobal: true,
    isUnifiedQueue,
    moduleId: isUnifiedQueue ? undefined : moduleId,
    moduleIds: currentTargetModuleIds,
    queueConfig: {
      conditions: {
        type: 'group',
        logicalOperator: 'AND',
        rules: rules.filter(r => r.fieldId)
      },
      columns: selectedColumns,
      defaultSort: { key: defaultSortKey, direction: defaultSortDir },
      formattingRules,
      listLayout,
      listSettings: {
        kanbanGroupBy,
        cardFields,
        density: tableDensity
      },
      detailViewMode,
      detailLayoutType,
      showKpis,
      headerMetrics
    },
    status: 'PUBLISHED'
  }), [initialQueue, tenant?.id, name, description, iconName, isUnifiedQueue, moduleId, currentTargetModuleIds, rules, selectedColumns, defaultSortKey, defaultSortDir, formattingRules, listLayout, kanbanGroupBy, cardFields, tableDensity, detailViewMode, detailLayoutType, showKpis, headerMetrics]);

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white select-none overflow-hidden">
      {/* Unified Slim Tab & Action Bar (44px) — Modal host provides the top BuilderTopBar */}
      <div className="h-11 flex items-center justify-between gap-3 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {[
            { id: 'general', label: 'General & Scope', icon: Settings },
            { id: 'filters', label: 'Filter Rules & Sort', icon: Filter, count: rules.length },
            { id: 'columns', label: 'Display Columns', icon: TableIcon, count: selectedColumns.length },
            { id: 'layouts', label: 'Layouts & Views', icon: Layout, badge: listLayout.toUpperCase() },
            { id: 'formatting', label: 'Formatting', icon: Palette, count: formattingRules.length },
            { id: 'preview', label: 'Live Preview', icon: Play }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
                activeTab === tab.id
                  ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
              )}
            >
              <tab.icon size={13} />
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold leading-none">
                  {tab.count}
                </span>
              )}
              {tab.badge && (
                <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 leading-none">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
            {isUnifiedQueue ? `Unified (${currentTargetModuleIds.length} modules)` : 'Single Module'}
          </span>
          <BuilderSaveButton
            onClick={handleSaveClick}
            hasChanges={isDirty}
            isSaving={isSaving}
          />
        </div>
      </div>

      {/* Tab Canvas Body */}
      <div
        className={`flex-1 overflow-y-auto p-6 custom-scrollbar ${
          activeTab === 'preview'
            ? 'bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px]'
            : 'bg-zinc-50 dark:bg-zinc-950'
        }`}
      >
        
        {/* TAB 1: General & Scope */}
        {activeTab === 'general' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                <Settings size={14} /> Queue Information
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Queue Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priority Support Cases"
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Describe what items appear in this queue..."
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              {/* Icon Picker */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Queue Icon</label>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_ICONS.map((ico) => {
                    const isSel = iconName === ico;
                    return (
                      <button
                        key={ico}
                        type="button"
                        onClick={() => setIconName(ico)}
                        className={cn(
                          "p-2.5 rounded-xl border transition-all flex items-center justify-center cursor-pointer",
                          isSel 
                            ? "bg-indigo-500 text-white border-indigo-400 shadow-sm" 
                            : "bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                        )}
                      >
                        <DynamicIcon name={ico} size={16} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Scope / Module Selection */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                  <Layers size={14} /> Module Scope
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => setIsUnifiedQueue(false)}
                  className={cn(
                    "p-4 rounded-xl border transition-all cursor-pointer space-y-1.5",
                    !isUnifiedQueue
                      ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20"
                      : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">Single Module</span>
                    {!isUnifiedQueue && <Check size={14} className="text-indigo-500" />}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Filter and display records exclusively from one specific custom module.
                  </p>
                </div>

                <div
                  onClick={() => setIsUnifiedQueue(true)}
                  className={cn(
                    "p-4 rounded-xl border transition-all cursor-pointer space-y-1.5",
                    isUnifiedQueue
                      ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20"
                      : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">Unified Multi-Module</span>
                    {isUnifiedQueue && <Check size={14} className="text-indigo-500" />}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Aggregate records across multiple modules into a centralized triage queue.
                  </p>
                </div>
              </div>

              {/* Module selection dropdown / checklist */}
              {!isUnifiedQueue ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Target Module *</label>
                  <select
                    value={moduleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="">Select a module...</option>
                    {activeCustomModules.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Target Modules Checklist *</label>
                  <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 max-h-48 overflow-y-auto space-y-2 custom-scrollbar">
                    {activeCustomModules.map((m) => {
                      const isChecked = moduleIds.includes(m.id);
                      return (
                        <label key={m.id} className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setModuleIds([...moduleIds, m.id]);
                              } else {
                                setModuleIds(moduleIds.filter(id => id !== m.id));
                              }
                            }}
                            className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{m.name}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">({m.id})</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button onClick={() => setActiveTab('filters')} variant="secondary" size="sm" className="gap-1.5 text-xs font-bold">
                Next: Filter Rules <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}

        {/* TAB 2: Filters & Sort */}
        {activeTab === 'filters' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <Filter size={14} /> Queue Filter Rules (AND)
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">Define conditions that records must satisfy to appear in this queue.</p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setRules([
                      ...rules,
                      { fieldId: '', fieldType: 'field', operator: 'equals', value: '', valueType: 'literal' }
                    ]);
                  }}
                  className="gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400"
                >
                  <Plus size={13} /> Add Condition
                </Button>
              </div>

              {rules.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/50 dark:bg-zinc-950/40">
                  <p className="text-xs text-zinc-400">No filter conditions defined.</p>
                  <p className="text-[11px] text-zinc-500 mt-1">This queue will display all records from the selected module(s).</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {rules.map((rule, idx) => (
                    <div key={idx} className="p-3.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-zinc-400 uppercase">Rule #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setRules(rules.filter((_, i) => i !== idx))}
                          className="text-zinc-400 hover:text-red-500 transition-colors p-1"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {/* Field Picker */}
                        <select
                          value={rule.fieldId || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const isVar = val.startsWith('currentUser.');
                            const updated = [...rules];
                            updated[idx] = { ...updated[idx], fieldId: val, fieldType: isVar ? 'variable' : 'field' };
                            setRules(updated);
                          }}
                          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="">Select Field / Variable...</option>
                          {availableFields.map(f => (
                            <option key={f.id} value={f.id}>{f.label}</option>
                          ))}
                        </select>

                        {/* Operator */}
                        <select
                          value={rule.operator || 'equals'}
                          onChange={(e) => {
                            const updated = [...rules];
                            updated[idx] = { ...updated[idx], operator: e.target.value };
                            setRules(updated);
                          }}
                          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                        >
                          <option value="equals">equals (=)</option>
                          <option value="not_equals">not equals (!=)</option>
                          <option value="contains">contains</option>
                          <option value="is_empty">is empty</option>
                          <option value="not_empty">not empty</option>
                        </select>

                        {/* Value Input */}
                        {rule.operator !== 'is_empty' && rule.operator !== 'not_empty' && (
                          <input
                            type="text"
                            placeholder="Target Value..."
                            value={rule.value || ''}
                            onChange={(e) => {
                              const updated = [...rules];
                              updated[idx] = { ...updated[idx], value: e.target.value };
                              setRules(updated);
                            }}
                            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Default Sorting */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Default Sorting Order</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Sort Column</label>
                  <select
                    value={defaultSortKey}
                    onChange={(e) => setDefaultSortKey(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="createdAt">Created Date</option>
                    <option value="updatedAt">Updated Date</option>
                    <option value="priority">Priority</option>
                    <option value="status">Status</option>
                    <option value="title">Title</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Direction</label>
                  <select
                    value={defaultSortDir}
                    onChange={(e) => setDefaultSortDir(e.target.value as any)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="desc">Descending (Newest / High First)</option>
                    <option value="asc">Ascending (Oldest / Low First)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <Button onClick={() => setActiveTab('general')} variant="ghost" size="sm" className="text-xs">
                Back
              </Button>
              <Button onClick={() => setActiveTab('columns')} variant="secondary" size="sm" className="gap-1.5 text-xs font-bold">
                Next: Display Columns <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: Display Columns */}
        {activeTab === 'columns' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                  <TableIcon size={14} /> Visible Table Columns
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">Select which columns appear in the work queue table view.</p>
              </div>

              <div className="space-y-4">
                {Array.from(new Set(availableColumnOptions.map(c => c.group))).map((groupName) => (
                  <div key={groupName} className="space-y-2 bg-zinc-50/60 dark:bg-zinc-950/40 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                      {groupName} Columns
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableColumnOptions.filter(c => c.group === groupName).map((col) => {
                        const isChecked = selectedColumns.includes(col.id);
                        return (
                          <label key={col.id} className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedColumns([...selectedColumns, col.id]);
                                } else {
                                  setSelectedColumns(selectedColumns.filter(id => id !== col.id));
                                }
                              }}
                              className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className={isChecked ? "text-zinc-900 dark:text-white font-bold" : "text-zinc-500"}>
                              {col.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between">
              <Button onClick={() => setActiveTab('filters')} variant="ghost" size="sm" className="text-xs">
                Back
              </Button>
              <Button onClick={() => setActiveTab('layouts')} variant="secondary" size="sm" className="gap-1.5 text-xs font-bold">
                Next: Layouts & Views <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}

        {/* TAB 4: Layouts & Views (List Layout & Detail Layout) */}
        {activeTab === 'layouts' && (
          <div className="max-w-2xl mx-auto space-y-6">
            
            {/* Section 1: List Layout */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <Layout size={14} className="text-indigo-500" /> 1. List View Layout
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Select how items in this queue are organized and presented to operators.
                  </p>
                </div>
              </div>

              {/* List Layout Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'table',
                    label: 'Table View',
                    desc: 'High-density tabular grid with column sorting, pagination, and inline assignee claiming.',
                    icon: TableIcon
                  },
                  {
                    id: 'split',
                    label: 'Split View',
                    desc: 'Two-pane master-detail view with left navigator rail and inline right detail preview.',
                    icon: Columns
                  },
                  {
                    id: 'kanban',
                    label: 'Kanban Board',
                    desc: 'Visual triage board with grouped stage columns and quick cards.',
                    icon: Kanban
                  },
                  {
                    id: 'cards',
                    label: 'Cards Grid',
                    desc: 'Modern card grid highlighting summary tags, status pills, and quick action buttons.',
                    icon: CreditCard
                  }
                ].map((item) => {
                  const isSelected = listLayout === item.id;
                  const ItemIcon = item.icon;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setListLayout(item.id as any);
                        if (item.id === 'split' && detailViewMode !== 'split') {
                          setDetailViewMode('split');
                        } else if (item.id !== 'split' && detailViewMode === 'split') {
                          setDetailViewMode('page');
                        }
                      }}
                      className={cn(
                        "p-4 rounded-xl border transition-all cursor-pointer space-y-2 relative",
                        isSelected
                          ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20"
                          : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "p-2 rounded-lg",
                            isSelected ? "bg-indigo-500 text-white" : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                          )}>
                            <ItemIcon size={16} />
                          </div>
                          <span className="text-xs font-bold text-zinc-900 dark:text-white">{item.label}</span>
                        </div>
                        {isSelected && <Check size={16} className="text-indigo-500" />}
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Layout-specific settings */}
              {listLayout === 'kanban' && (
                <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                    <FolderKanban size={14} className="text-indigo-500" /> Kanban Grouping Attribute
                  </label>
                  <select
                    value={kanbanGroupBy}
                    onChange={(e) => setKanbanGroupBy(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="status">Status (Workflow State)</option>
                    <option value="priority">Priority (High / Medium / Low)</option>
                    <option value="assigneeId">Assignee (Team Members)</option>
                    {availableFields.filter(f => f.type === 'select' || f.group.includes('Fields')).map(f => (
                      <option key={f.id} value={f.id}>{f.label}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-zinc-400">
                    Queue records will be dynamically organized into board columns based on this property.
                  </p>
                </div>
              )}

              {listLayout === 'table' && (
                <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                    <SlidersHorizontal size={14} className="text-indigo-500" /> Table Row Density
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'compact', label: 'Compact', desc: 'Dense, max rows per screen' },
                      { id: 'standard', label: 'Standard', desc: 'Balanced padding' },
                      { id: 'spacious', label: 'Spacious', desc: 'Comfortable touch padding' }
                    ].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setTableDensity(d.id as any)}
                        className={cn(
                          "p-2.5 rounded-lg border text-left transition-all cursor-pointer",
                          tableDensity === d.id
                            ? "bg-indigo-500/10 border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold"
                            : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                        )}
                      >
                        <span className="text-xs font-bold block">{d.label}</span>
                        <span className="text-[9px] text-zinc-400 leading-tight block mt-0.5">{d.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Detail View Mode */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <PanelRight size={14} className="text-indigo-500" /> 2. Record Detail Presentation Mode
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Define how record details are opened when an operator clicks an item in this queue.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'page',
                    label: 'Full Page Route',
                    desc: 'Navigates to dedicated URL page for the record.',
                    icon: Maximize2
                  },
                  {
                    id: 'modal',
                    label: 'Slide-over / Modal',
                    desc: 'Opens record detail in a popup without losing queue state.',
                    icon: PanelRight
                  },
                  {
                    id: 'split',
                    label: 'Inline Split Pane',
                    desc: 'Keeps list on the left and renders detail directly beside it.',
                    icon: Columns
                  }
                ].map((item) => {
                  const isSelected = detailViewMode === item.id;
                  const ItemIcon = item.icon;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setDetailViewMode(item.id as any)}
                      className={cn(
                        "p-4 rounded-xl border transition-all cursor-pointer space-y-2 relative",
                        isSelected
                          ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20"
                          : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "p-2 rounded-lg",
                            isSelected ? "bg-indigo-500 text-white" : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                          )}>
                            <ItemIcon size={14} />
                          </div>
                          <span className="text-xs font-bold text-zinc-900 dark:text-white">{item.label}</span>
                        </div>
                        {isSelected && <Check size={14} className="text-indigo-500" />}
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Detail Layout Structure */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <Sliders size={14} className="text-indigo-500" /> 3. Detail Layout Structure
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Structure of tabs and sections inside the record detail view.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'tabs', label: 'Tabbed Layout', desc: 'Horizontal top tabs' },
                  { id: 'split', label: 'Vertical Split', desc: 'Left tab rail + right pane' },
                  { id: 'sidebar', label: 'Single Page', desc: 'Unified scroll stream' },
                  { id: 'accordion', label: 'Accordion', desc: 'Collapsible sections' },
                  { id: 'process', label: 'Wizard Stepper', desc: 'Guided step-by-step' }
                ].map((l) => {
                  const isSelected = detailLayoutType === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setDetailLayoutType(l.id as any)}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1",
                        isSelected
                          ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                          : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{l.label}</span>
                        {isSelected && <Check size={12} className="text-indigo-500" />}
                      </div>
                      <span className="text-[10px] text-zinc-400 block">{l.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 4: Analytics & KPI Summary Ribbon */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <Sparkles size={14} className="text-indigo-500" /> 4. Analytics & KPI Summary Ribbon
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Display top summary metric cards (Queue Total, High Priority, SLA Target, Assigned) above the records list.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showKpis}
                    onChange={(e) => setShowKpis(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-zinc-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-zinc-600 peer-checked:bg-indigo-600"></div>
                </label>
              </div>
              {showKpis && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <GlobalMetricMultiPicker
                    label="Global Metrics Ribbon"
                    description="Pin live Global Metrics from Metric Studio into this queue's KPI header strip."
                    metrics={headerMetrics}
                    onChange={setHeaderMetrics}
                    defaultVariant="strip"
                    maxItems={6}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-between">
              <Button onClick={() => setActiveTab('columns')} variant="ghost" size="sm" className="text-xs">
                Back
              </Button>
              <Button onClick={() => setActiveTab('formatting')} variant="secondary" size="sm" className="gap-1.5 text-xs font-bold">
                Next: Conditional Formatting <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}

        {/* TAB 5: Conditional Formatting */}
        {activeTab === 'formatting' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                    <Palette size={14} className="text-indigo-500" /> Dynamic Formatting Rules
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Highlight rows or decorate specific cells dynamically based on conditions (e.g. overdue SLAs, critical priority).
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingFormattingRule(null);
                    setIsFormattingModalOpen(true);
                  }}
                  className="gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 hover:border-indigo-300"
                >
                  <Plus size={14} /> Add Formatting Rule
                </Button>
              </div>

              {formattingRules.length === 0 ? (
                <div className="p-8 text-center border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-3 bg-zinc-50/50 dark:bg-zinc-950/30">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto border border-indigo-500/20">
                    <Palette size={20} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">No formatting rules configured</p>
                    <p className="text-[11px] text-zinc-400 max-w-sm mx-auto">
                      Add rules to automatically color-code high priority cases, overdue tickets, or status tags.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setEditingFormattingRule(null);
                      setIsFormattingModalOpen(true);
                    }}
                    className="text-xs gap-1.5"
                  >
                    <Plus size={13} /> Create First Rule
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {formattingRules.map((rule, idx) => {
                    const presetCfg = PRESET_FORMATTING_MAP[rule.style?.preset || 'danger'] || PRESET_FORMATTING_MAP.danger;
                    return (
                      <div
                        key={rule.id || idx}
                        className={cn(
                          "p-4 rounded-xl border transition-all flex items-center justify-between gap-4",
                          rule.enabled ? "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800" : "bg-zinc-50 dark:bg-zinc-900/40 opacity-60 border-dashed border-zinc-200 dark:border-zinc-800"
                        )}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {/* Color Chip */}
                          <div className={cn("w-8 h-8 rounded-xl border flex items-center justify-center shrink-0", presetCfg.cellBadgeClass)}>
                            <div className={cn("w-3 h-3 rounded-full", presetCfg.accentBg)} />
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                {rule.name || `Formatting Rule #${idx + 1}`}
                              </span>
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                {rule.targetType === 'row' ? 'Entire Row' : `Column: ${rule.targetId}`}
                              </span>
                              {rule.style?.badgeLabel && (
                                <span className={cn("text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase", presetCfg.cellBadgeClass)}>
                                  {rule.style.badgeLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400 font-mono truncate">
                              When: {rule.condition?.type === 'group'
                                ? `Group (${rule.condition.rules?.length || 0} conditions)`
                                : `${rule.condition?.fieldId || 'field'} ${rule.condition?.operator || 'equals'} "${rule.condition?.value ?? ''}"`
                              }
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {/* Toggle Active */}
                          <button
                            type="button"
                            onClick={() => {
                              setFormattingRules(formattingRules.map(r => r.id === rule.id ? { ...r, enabled: !r.enabled } : r));
                            }}
                            className={cn(
                              "px-2 py-1 text-[10px] font-bold rounded-lg transition-colors cursor-pointer",
                              rule.enabled ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500"
                            )}
                          >
                            {rule.enabled ? 'Active' : 'Disabled'}
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFormattingRule(rule);
                              setIsFormattingModalOpen(true);
                            }}
                            className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Edit rule"
                          >
                            <Edit3 size={14} />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setFormattingRules(formattingRules.filter(r => r.id !== rule.id));
                            }}
                            className="p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Delete rule"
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

            <div className="flex justify-between">
              <Button onClick={() => setActiveTab('layouts')} variant="ghost" size="sm" className="text-xs">
                Back
              </Button>
              <Button onClick={() => setActiveTab('preview')} variant="primary" size="sm" className="gap-1.5 text-xs font-bold">
                Test Live Preview <Play size={14} />
              </Button>
            </div>
          </div>
        )}

        {/* TAB 6: Live Preview */}
        {activeTab === 'preview' && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
            <QueueRenderer
              queue={previewDraftQueue}
              showHeader={true}
              readOnly={false}
            />
          </div>
        )}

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
              setFormattingRules(formattingRules.map(r => r.id === savedRule.id ? savedRule : r));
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
          title={editingFormattingRule ? "Edit Formatting Rule" : "Add Formatting Rule"}
        />
      )}
    </div>
  );
};

