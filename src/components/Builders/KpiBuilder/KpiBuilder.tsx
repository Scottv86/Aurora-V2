import React, { useState, useEffect, useMemo } from 'react';
import { 
  Target, Plus, Trash2, Save, RefreshCw, Layers, Database, 
  Sliders, Palette, Sparkles, Code, AlertTriangle, Globe, Link2
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../UI/Primitives';
import { KpiCardView } from '../../UI/KpiCardView';
import { KpiDefinition, KpiFilterCondition, KpiThresholdRule, KpiEvaluationResult, KpiCardVariant, KpiUsageReference } from '../../../types/kpi';
import { KpiService } from '../../../services/kpiService';
import { usePlatform } from '../../../hooks/usePlatform';
import { cn } from '../../../lib/utils';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';

export interface KpiBuilderProps {
  initialKpi?: KpiDefinition | null;
  onClose: () => void;
  onSaveSuccess?: (saved: KpiDefinition) => void;
  draftMode?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
}

const AVAILABLE_ICONS = [
  'Target', 'TrendingUp', 'TrendingDown', 'DollarSign', 'Percent', 'Users', 
  'Activity', 'CheckCircle2', 'Flame', 'Zap', 'BarChart2', 'PieChart', 
  'Clock', 'Shield', 'Layers', 'Boxes', 'ShoppingBag', 'FileText', 'Headset'
];

const SERVICE_DESK_KPI_FIELDS = [
  { id: 'status', label: 'Session Status (BOT_ACTIVE / QUEUED_FOR_HUMAN / HUMAN_ACTIVE / RESOLVED)', type: 'text' },
  { id: 'channelType', label: 'Channel Type (SITE_CHAT / VOICE_CALL)', type: 'text' },
  { id: 'wrapUpOutcome', label: 'Wrap-Up Outcome (Disposition Code)', type: 'text' },
  { id: 'wrapUpTopic', label: 'Primary Interaction Topic', type: 'text' },
  { id: 'wrapUpSubtopic', label: 'Sub-Topic', type: 'text' },
  { id: 'wrapUpSentiment', label: 'Customer Sentiment (POSITIVE / NEUTRAL / NEGATIVE)', type: 'text' },
  { id: 'firstContactResolution', label: 'First Contact Resolution (true / false)', type: 'boolean' },
  { id: 'allocatedAssigneeType', label: 'Assignee Type (AI_AGENT / HUMAN_USER)', type: 'text' },
  { id: 'wrappedUpByName', label: 'Wrapped Up By (Operator / Agent)', type: 'text' },
  { id: 'slaStatus', label: 'SLA Status (ON_TRACK / BREACHED)', type: 'text' },
  { id: 'handleDurationSeconds', label: 'Handle Duration (Seconds)', type: 'number' },
  { id: 'acwDurationSeconds', label: 'Wrap-Up / ACW Duration (Seconds)', type: 'number' },
  { id: 'csatScore', label: 'CSAT Score (1-5)', type: 'number' }
];

export const KpiBuilder: React.FC<KpiBuilderProps> = ({
  initialKpi,
  onClose,
  onSaveSuccess,
  draftMode = false,
  onDirtyChange
}) => {
  const { tenant, modules = [] } = usePlatform();
  const tenantId = tenant?.id || 't1';

  // Active Studio Tab
  const [activeTab, setActiveTab] = useState<'source' | 'targets' | 'formatting' | 'automations'>('source');

  // Form State
  const [name, setName] = useState(initialKpi?.name || 'New Business Metric');
  const [slug, setSlug] = useState(initialKpi?.slug || '');
  const [description, setDescription] = useState(initialKpi?.description || '');
  const [category, setCategory] = useState(initialKpi?.category || 'Operations');
  const [iconName, setIconName] = useState(initialKpi?.iconName || 'Target');
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT' | 'ARCHIVED'>(initialKpi?.status || 'ACTIVE');

  // Source Configuration
  const [sourceType, setSourceType] = useState<KpiDefinition['sourceType']>(initialKpi?.sourceType || 'module_record');
  const [moduleId, setModuleId] = useState(initialKpi?.sourceConfig?.moduleId || '');
  const [aggregateType, setAggregateType] = useState(initialKpi?.sourceConfig?.aggregateType || 'count');
  const [aggregateField, setAggregateField] = useState(initialKpi?.sourceConfig?.aggregateField || '');
  const [timeHorizon, setTimeHorizon] = useState<KpiDefinition['timeHorizon']>(initialKpi?.timeHorizon || 'all_time');
  const [filters, setFilters] = useState<KpiFilterCondition[]>(initialKpi?.sourceConfig?.filters || []);

  // Targets & Thresholds
  const [targetValue, setTargetValue] = useState<number | undefined>(initialKpi?.targetValue ?? undefined);
  const [trendDirection, setTrendDirection] = useState<KpiDefinition['trendDirection']>(initialKpi?.trendDirection || 'higher_is_better');
  const [thresholds, setThresholds] = useState<KpiThresholdRule[]>(initialKpi?.thresholds || [
    { id: '1', condition: 'gte', value: 80, color: 'emerald', label: 'Optimal' },
    { id: '2', condition: 'lt', value: 50, color: 'rose', label: 'Critical' }
  ]);

  // Formatting & Embed Options
  const [format, setFormat] = useState<KpiDefinition['format']>(initialKpi?.format || 'number');
  const [currencyCode, setCurrencyCode] = useState(initialKpi?.formatOptions?.currencyCode || 'USD');
  const [decimalPrecision, setDecimalPrecision] = useState<number>(initialKpi?.formatOptions?.decimalPrecision ?? 0);
  const [prefix, setPrefix] = useState(initialKpi?.formatOptions?.prefix || '');
  const [suffix, setSuffix] = useState(initialKpi?.formatOptions?.suffix || '');
  const [compactNotation, setCompactNotation] = useState(initialKpi?.formatOptions?.compactNotation || false);
  const [defaultVariant, setDefaultVariant] = useState<KpiCardVariant>(
    initialKpi?.defaultVariant || initialKpi?.formatOptions?.defaultVariant || 'standard'
  );
  const [allowExternalEmbed, setAllowExternalEmbed] = useState<boolean>(
    initialKpi?.allowExternalEmbed ?? initialKpi?.formatOptions?.allowExternalEmbed ?? false
  );
  const [certified, setCertified] = useState<boolean>(
    initialKpi?.certified ?? initialKpi?.formatOptions?.certified ?? false
  );
  const [ownerName, setOwnerName] = useState<string>(
    initialKpi?.ownerName || initialKpi?.formatOptions?.ownerName || ''
  );
  const [allowedRolesText, setAllowedRolesText] = useState<string>(
    (initialKpi?.allowedRoles || initialKpi?.formatOptions?.allowedRoles || []).join(', ')
  );

  // Live Preview & Governance State
  const [previewVariant, setPreviewVariant] = useState<KpiCardVariant>(
    initialKpi?.defaultVariant || initialKpi?.formatOptions?.defaultVariant || 'standard'
  );
  const [usages, setUsages] = useState<KpiUsageReference[]>([]);
  const [savedQueries, setSavedQueries] = useState<Array<{ id: string; name: string; columnsConfig?: any[] }>>([]);
  const [savedQueryId, setSavedQueryId] = useState<string>(initialKpi?.sourceConfig?.savedQueryId || '');
  const [valueColumn, setValueColumn] = useState<string>(initialKpi?.sourceConfig?.valueColumn || '');
  const [isEvaluating, setIsEvaluating] = useState(false);

  // Load published saved queries when sourceType is saved_query
  useEffect(() => {
    if (!tenantId || sourceType !== 'saved_query') return;
    let active = true;
    const token = localStorage.getItem('aurora_token') || '';
    fetch(`${(import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:3001'}/api/saved-queries?status=PUBLISHED`, {
      headers: { 'x-tenant-id': tenantId, Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) setSavedQueries(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [tenantId, sourceType]);
  const [previewResult, setPreviewResult] = useState<KpiEvaluationResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Load downstream usages when editing an existing metric
  useEffect(() => {
    if (!initialKpi?.id || draftMode) return;
    let active = true;
    KpiService.getUsages(tenantId, initialKpi.id).then((list) => {
      if (active) setUsages(list);
    });
    return () => { active = false; };
  }, [initialKpi?.id, tenantId, draftMode]);

  // Available Modules
  const availableModules = useMemo(() => {
    return modules.map((m: any) => ({
      id: m.id,
      name: m.name,
      fields: m.config?.fields || []
    }));
  }, [modules]);

  // Selected Module Schema
  const selectedModule = useMemo(() => {
    return availableModules.find((m: any) => m.id === moduleId) || availableModules[0];
  }, [availableModules, moduleId]);

  // Auto set module ID if unset (without marking the KPI dirty)
  const autoDefaultedModuleRef = React.useRef(false);
  useEffect(() => {
    if (!moduleId && availableModules.length > 0) {
      autoDefaultedModuleRef.current = true;
      setModuleId(availableModules[0].id);
    }
  }, [availableModules, moduleId]);

  // Current Draft Object
  const currentDraft: Partial<KpiDefinition> = useMemo(() => ({
    id: initialKpi?.id,
    tenantId,
    name,
    slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    description,
    category,
    iconName,
    sourceType,
    sourceConfig: {
      moduleId,
      moduleSlug: selectedModule?.name,
      savedQueryId: sourceType === 'saved_query' ? savedQueryId : undefined,
      valueColumn: sourceType === 'saved_query' ? valueColumn || undefined : undefined,
      aggregateType,
      aggregateField,
      filters
    },
    format,
    formatOptions: {
      currencyCode,
      decimalPrecision,
      prefix,
      suffix,
      compactNotation,
      defaultVariant,
      allowExternalEmbed,
      certified,
      ownerName: ownerName.trim() || undefined,
      allowedRoles: allowedRolesText.split(',').map((r) => r.trim()).filter(Boolean)
    },
    defaultVariant,
    allowExternalEmbed,
    certified,
    ownerName: ownerName.trim() || undefined,
    allowedRoles: allowedRolesText.split(',').map((r) => r.trim()).filter(Boolean),
    trendDirection,
    targetValue: targetValue !== undefined && !isNaN(targetValue) ? Number(targetValue) : null,
    thresholds,
    timeHorizon,
    isGlobal: true,
    status
  }), [
    initialKpi, tenantId, name, slug, description, category, iconName,
    sourceType, moduleId, savedQueryId, valueColumn, selectedModule, aggregateType, aggregateField, filters,
    format, currencyCode, decimalPrecision, prefix, suffix, compactNotation,
    defaultVariant, allowExternalEmbed, certified, ownerName, allowedRolesText,
    trendDirection, targetValue, thresholds, timeHorizon, status
  ]);

  // Evaluate Draft Live
  const runDraftEvaluation = async () => {
    setIsEvaluating(true);
    try {
      const res = await KpiService.evaluateDraftKpi(tenantId, currentDraft);
      setPreviewResult(res);
    } catch (err) {
      console.warn('Evaluation failed:', err);
    } finally {
      setIsEvaluating(false);
    }
  };

  // Run evaluation on mount and when key properties change
  useEffect(() => {
    const timer = setTimeout(() => {
      runDraftEvaluation();
    }, 300);
    return () => clearTimeout(timer);
  }, [name, sourceType, moduleId, savedQueryId, valueColumn, format, currencyCode, decimalPrecision, targetValue, aggregateType, aggregateField, timeHorizon, thresholds, filters]);

  const activeFilterFields = useMemo(() => {
    if (sourceType === 'service_desk') return SERVICE_DESK_KPI_FIELDS;
    return selectedModule?.fields || [];
  }, [sourceType, selectedModule]);

  // Track dirty state via baseline snapshot comparison (immune to StrictMode & auto-defaulting)
  const serializedKpiState = useMemo(() => JSON.stringify({
    name, slug, description, category, iconName, sourceType, moduleId,
    aggregateType, aggregateField, timeHorizon, filters, targetValue,
    thresholds, format, currencyCode, decimalPrecision, prefix, suffix,
    compactNotation, defaultVariant, allowExternalEmbed, certified,
    ownerName, allowedRolesText, trendDirection, status
  }), [
    name, slug, description, category, iconName, sourceType, moduleId,
    aggregateType, aggregateField, timeHorizon, filters, targetValue,
    thresholds, format, currencyCode, decimalPrecision, prefix, suffix,
    compactNotation, defaultVariant, allowExternalEmbed, certified,
    ownerName, allowedRolesText, trendDirection, status
  ]);
  const baselineSnapshotRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (baselineSnapshotRef.current === null || autoDefaultedModuleRef.current) {
      baselineSnapshotRef.current = serializedKpiState;
      autoDefaultedModuleRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedKpiState !== baselineSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedKpiState]);

  // Add Filter Rule
  const handleAddFilter = () => {
    setFilters([
      ...filters,
      {
        id: `f_${Date.now()}`,
        fieldId: activeFilterFields?.[0]?.id || 'status',
        operator: 'equals',
        value: ''
      }
    ]);
  };

  // Remove Filter Rule
  const handleRemoveFilter = (id: string) => {
    setFilters(filters.filter(f => f.id !== id));
  };

  // Update Filter Rule
  const handleUpdateFilter = (id: string, updates: Partial<KpiFilterCondition>) => {
    setFilters(filters.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  // Add Threshold Rule
  const handleAddThreshold = () => {
    setThresholds([
      ...thresholds,
      {
        id: `t_${Date.now()}`,
        condition: 'gte',
        value: 100,
        color: 'emerald',
        label: 'Goal Met'
      }
    ]);
  };

  // Remove Threshold Rule
  const handleRemoveThreshold = (idx: number) => {
    setThresholds(thresholds.filter((_, i) => i !== idx));
  };

  // Save KPI
  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Metric name is required');
      return;
    }
    setIsSaving(true);
    try {
      if (draftMode) {
        const draftSaved = { ...currentDraft, id: initialKpi?.id || `kpi_${Date.now()}` } as KpiDefinition;
        toast.success(`Metric "${draftSaved.name}" updated in Solution draft.`);
        baselineSnapshotRef.current = serializedKpiState;
        setIsDirty(false);
        onDirtyChange?.(false);
        if (onSaveSuccess) onSaveSuccess(draftSaved);
        onClose();
        return;
      }
      const saved = await KpiService.saveKpi(tenantId, currentDraft);
      toast.success(initialKpi ? 'KPI Metric updated successfully!' : 'KPI Metric created successfully!');
      baselineSnapshotRef.current = serializedKpiState;
      setIsDirty(false);
      onDirtyChange?.(false);
      if (onSaveSuccess) onSaveSuccess(saved);
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save KPI metric');
    } finally {
      setIsSaving(false);
    }
  };

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(onClose);
  const requestClose = () => {
    if (isDirty) setShowUnsavedModal(true);
    else if (draftMode) onClose();
    else triggerExit(onClose);
  };

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Unified Google-Style Studio Top Header */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Metric Studio'}
        builderIcon={draftMode ? undefined : Target}
        onClose={draftMode ? undefined : requestClose}
        isDirty={!draftMode && isDirty}
        titleNode={
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="text-sm font-semibold text-zinc-900 dark:text-white bg-transparent border-b border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-indigo-500 focus:outline-none px-1.5 py-0.5 rounded-md transition-colors min-w-[160px] max-w-[260px]"
            placeholder="Metric Name (e.g. Total Revenue Q3)"
          />
        }
        leftExtra={
          <button
            type="button"
            onClick={() => setStatus(status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE')}
            className={cn(
              "text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase tracking-wider cursor-pointer shrink-0",
              status === 'ACTIVE'
                ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
            )}
          >
            {status}
          </button>
        }
        onSave={handleSave}
        saveLabel={draftMode ? 'Save & Close' : 'Save Metric'}
        isSaving={isSaving}
      />

        {/* Studio Body: Split Left Config + Right Live Preview */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          
          {/* Left Configuration Pane */}
          <div className="flex-1 flex flex-col border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-y-auto">
            
            {/* Tabs Navigation */}
            <div className="flex border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 px-6 gap-5 overflow-x-auto no-scrollbar shrink-0">
              {[
                { id: 'source', label: 'Data Source & Math', icon: Database },
                { id: 'targets', label: 'Targets & Thresholds', icon: Sliders },
                { id: 'formatting', label: 'Display & Formatting', icon: Palette },
                { id: 'automations', label: 'Workflows & Alerts', icon: Sparkles }
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={cn(
                      "flex items-center gap-1.5 py-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap",
                      isActive 
                        ? "border-indigo-600 dark:border-indigo-500 text-indigo-600 dark:text-indigo-400 font-semibold" 
                        : "border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Contents */}
            <div className="p-6 space-y-6">
              
              {/* TAB 1: DATA SOURCE & AGGREGATION */}
              {activeTab === 'source' && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  
                  {/* Source Type Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                      Metric Source Type
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        { id: 'module_record', label: 'Module Records', desc: 'Aggregate data from standard or custom objects', icon: Layers },
                        { id: 'service_desk', label: 'Service Desk & Wrap-Ups', desc: 'Outcomes, topics, FCR, handle time & CSAT', icon: (LucideIcons as any).Headset || Layers },
                        { id: 'saved_query', label: 'Saved Query', desc: 'Virtual dataset from Query Studio', icon: Database },
                        { id: 'formula', label: 'Custom Formula', desc: 'Math across multiple metrics', icon: Code }
                      ].map(st => {
                        const Icon = st.icon;
                        const isSelected = sourceType === st.id;
                        return (
                          <div
                            key={st.id}
                            onClick={() => setSourceType(st.id as any)}
                            className={cn(
                              "p-3.5 rounded-xl border cursor-pointer transition-colors flex flex-col justify-between",
                              isSelected 
                                ? "bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-500 text-zinc-900 dark:text-white" 
                                : "bg-zinc-50/70 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900"
                            )}
                          >
                            <div className="flex items-center gap-2 mb-1.5">
                              <Icon size={15} className={isSelected ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-400 dark:text-zinc-500"} />
                              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{st.label}</span>
                            </div>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">{st.desc}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Saved Query Selection Panel */}
                  {sourceType === 'saved_query' && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Published Saved Query
                          </label>
                          <select
                            value={savedQueryId}
                            onChange={(e) => setSavedQueryId(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Select a published query...</option>
                            {savedQueries.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Value Column (Optional)
                          </label>
                          <input
                            type="text"
                            value={valueColumn}
                            onChange={(e) => setValueColumn(e.target.value)}
                            placeholder="Auto-detect first numeric column"
                            className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Executes the selected query live through Aurora&apos;s read-only query engine (honoring its cache TTL and tenant isolation).
                      </p>
                    </div>
                  )}

                  {/* Module / Service Desk & Field Selection */}
                  {(sourceType === 'module_record' || sourceType === 'service_desk') && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {sourceType === 'module_record' ? (
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Target Module</label>
                            <select
                              value={moduleId}
                              onChange={e => setModuleId(e.target.value)}
                              className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                            >
                              {availableModules.map((m: any) => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Target Table</label>
                            <div className="w-full px-3 py-2 text-xs rounded-lg bg-indigo-50/60 dark:bg-zinc-900/80 border border-indigo-200/70 dark:border-zinc-800 text-indigo-700 dark:text-indigo-300 font-medium">
                              Service Desk Sessions & Wrap-Up Dispositions
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Aggregation Operation</label>
                          <select
                            value={aggregateType}
                            onChange={e => setAggregateType(e.target.value as any)}
                            className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                          >
                            <option value="count">COUNT (Total Interactions / Records)</option>
                            <option value="sum">SUM (Total Amount / Duration)</option>
                            <option value="avg">AVERAGE (Mean CSAT / Handle Time)</option>
                            <option value="min">MIN (Lowest Value)</option>
                            <option value="max">MAX (Highest Value)</option>
                            <option value="median">MEDIAN</option>
                          </select>
                        </div>
                      </div>

                      {aggregateType !== 'count' && (
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Numeric Target Field</label>
                          <select
                            value={aggregateField}
                            onChange={e => setAggregateField(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Select numeric field...</option>
                            {activeFilterFields.map((f: any) => (
                              <option key={f.id} value={f.id}>{f.label || f.name} ({f.type})</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Time Horizon</label>
                        <select
                          value={timeHorizon}
                          onChange={e => setTimeHorizon(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="all_time">All Time (Cumulative)</option>
                          <option value="today">Today vs Yesterday</option>
                          <option value="this_week">This Week vs Last Week</option>
                          <option value="mtd">Month-to-Date (MTD) vs Prior Month</option>
                          <option value="qtd">Quarter-to-Date (QTD) vs Prior Quarter</option>
                          <option value="ytd">Year-to-Date (YTD) vs Prior Year</option>
                          <option value="trailing_30d">Trailing 30 Days</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Filter Conditions Builder */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Filter Criteria (Optional)
                      </label>
                      <button
                        type="button"
                        onClick={handleAddFilter}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={14} /> Add Filter
                      </button>
                    </div>

                    {filters.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        No filters applied. Metric will calculate across all matching interactions or records.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filters.map((filter) => (
                          <div key={filter.id} className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
                            <select
                              value={filter.fieldId}
                              onChange={e => handleUpdateFilter(filter.id, { fieldId: e.target.value })}
                              className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 max-w-[220px]"
                            >
                              {activeFilterFields.map((f: any) => (
                                <option key={f.id} value={f.id}>{f.label || f.name}</option>
                              ))}
                            </select>

                            <select
                              value={filter.operator}
                              onChange={e => handleUpdateFilter(filter.id, { operator: e.target.value as any })}
                              className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                            >
                              <option value="equals">equals</option>
                              <option value="not_equals">does not equal</option>
                              <option value="greater_than">is greater than</option>
                              <option value="less_than">is less than</option>
                              <option value="contains">contains</option>
                              <option value="is_empty">is empty</option>
                              <option value="is_not_empty">is not empty</option>
                            </select>

                            <input
                              type="text"
                              value={filter.value}
                              onChange={e => handleUpdateFilter(filter.id, { value: e.target.value })}
                              placeholder="Value..."
                              className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                            />

                            <button
                              type="button"
                              onClick={() => handleRemoveFilter(filter.id)}
                              className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* TAB 2: TARGETS & THRESHOLDS */}
              {activeTab === 'targets' && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  
                  {/* Target Goal Input */}
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Target Value (Goal)</label>
                        <input
                          type="number"
                          value={targetValue ?? ''}
                          onChange={e => setTargetValue(e.target.value === '' ? undefined : Number(e.target.value))}
                          placeholder="e.g. 100000"
                          className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        />
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                          Used to render the target progress bar and calculate % achievement.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Trend Polarity</label>
                        <select
                          value={trendDirection}
                          onChange={e => setTrendDirection(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="higher_is_better">Higher is Better (e.g. Revenue, Closed Deals)</option>
                          <option value="lower_is_better">Lower is Better (e.g. Churn, Resolution Time, Backlog)</option>
                          <option value="neutral">Neutral (No directional color bias)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Status Threshold Rules */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                          Visual Status Thresholds
                        </label>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Automatically tint card badges and trigger alerts when metric hits designated bounds.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddThreshold}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus size={14} /> Add Threshold
                      </button>
                    </div>

                    <div className="space-y-2">
                      {thresholds.map((th, idx) => (
                        <div key={th.id || idx} className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">When value is</span>
                          
                          <select
                            value={th.condition}
                            onChange={e => {
                              const updated = [...thresholds];
                              updated[idx].condition = e.target.value as any;
                              setThresholds(updated);
                            }}
                            className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                          >
                            <option value="gte">≥</option>
                            <option value="gt">&gt;</option>
                            <option value="lte">≤</option>
                            <option value="lt">&lt;</option>
                            <option value="eq">=</option>
                          </select>

                          <input
                            type="number"
                            value={th.value}
                            onChange={e => {
                              const updated = [...thresholds];
                              updated[idx].value = Number(e.target.value);
                              setThresholds(updated);
                            }}
                            className="w-24 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                          />

                          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">highlight as</span>

                          <select
                            value={th.color}
                            onChange={e => {
                              const updated = [...thresholds];
                              updated[idx].color = e.target.value as any;
                              setThresholds(updated);
                            }}
                            className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                          >
                            <option value="emerald">Emerald (Good / Target)</option>
                            <option value="rose">Rose (Critical Alert)</option>
                            <option value="amber">Amber (Warning)</option>
                            <option value="blue">Blue (Informational)</option>
                          </select>

                          <input
                            type="text"
                            value={th.label}
                            onChange={e => {
                              const updated = [...thresholds];
                              updated[idx].label = e.target.value;
                              setThresholds(updated);
                            }}
                            placeholder="Status Label"
                            className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveThreshold(idx)}
                            className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              )}

              {/* TAB 3: FORMATTING & APPEARANCE */}
              {activeTab === 'formatting' && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Category</label>
                      <select
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="Sales">Sales & Revenue</option>
                        <option value="Support">Support & SLA</option>
                        <option value="Operations">Operations & Backlog</option>
                        <option value="Marketing">Marketing & Leads</option>
                        <option value="Finance">Finance & Billing</option>
                        <option value="Executive">Executive & Overview</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Format Type</label>
                      <select
                        value={format}
                        onChange={e => setFormat(e.target.value as any)}
                        className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="number">Number (1,234)</option>
                        <option value="currency">Currency ($1,234.00)</option>
                        <option value="percentage">Percentage (45.8%)</option>
                        <option value="duration">Duration (e.g. 4.2h, 15m)</option>
                        <option value="bytes">Data Size (MB / GB)</option>
                      </select>
                    </div>
                  </div>

                  {format === 'currency' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Currency Code</label>
                        <select
                          value={currencyCode}
                          onChange={e => setCurrencyCode(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="AUD">AUD (A$)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="GBP">GBP (£)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Decimal Precision</label>
                        <select
                          value={decimalPrecision}
                          onChange={e => setDecimalPrecision(Number(e.target.value))}
                          className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                        >
                          <option value="0">0 decimals ($1,000)</option>
                          <option value="2">2 decimals ($1,000.00)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Prefix & Suffix */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Custom Prefix</label>
                      <input
                        type="text"
                        value={prefix}
                        onChange={e => setPrefix(e.target.value)}
                        placeholder="e.g. ~"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Custom Suffix</label>
                      <input
                        type="text"
                        value={suffix}
                        onChange={e => setSuffix(e.target.value)}
                        placeholder="e.g. / mo"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="compactNotation"
                      checked={compactNotation}
                      onChange={e => setCompactNotation(e.target.checked)}
                      className="rounded bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label htmlFor="compactNotation" className="text-xs text-zinc-700 dark:text-zinc-300 font-medium cursor-pointer">
                      Use compact notation for thousands/millions (e.g. 1.2M, 45K)
                    </label>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Metric Description & Intent</label>
                    <textarea
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      placeholder="Explain how this metric is computed and why it matters..."
                      rows={2}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Slug */}
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">System Identifier Slug</label>
                    <input
                      type="text"
                      value={slug}
                      onChange={e => setSlug(e.target.value)}
                      placeholder="e.g. mtd_sales_target"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Icon Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                      Card Icon
                    </label>
                    <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
                      {AVAILABLE_ICONS.map(ic => {
                        const Icon = (LucideIcons as any)[ic] || Target;
                        const isSelected = iconName === ic;
                        return (
                          <button
                            key={ic}
                            type="button"
                            onClick={() => setIconName(ic)}
                            className={cn(
                              "p-2.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer",
                              isSelected 
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs" 
                                : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700"
                            )}
                          >
                            <Icon size={16} />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Default Embed Variant & External Portal Safety */}
                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Default Embed Variant</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['standard', 'hero', 'compact', 'minimal', 'strip', 'pill'] as KpiCardVariant[]).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => {
                              setDefaultVariant(v);
                              setPreviewVariant(v);
                            }}
                            className={cn(
                              "px-2.5 py-2 rounded-xl border text-xs font-semibold capitalize transition-all cursor-pointer",
                              defaultVariant === v
                                ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                                : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40"
                            )}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowExternalEmbed}
                        onChange={(e) => setAllowExternalEmbed(e.target.checked)}
                        className="mt-0.5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          <Globe size={13} className="text-indigo-500" />
                          <span>Allow External Sites &amp; Client Portal Embeds</span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          When enabled, this metric can be embedded on public Sites, Client Portals, and external iframes.
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-500/5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={certified}
                        onChange={(e) => setCertified(e.target.checked)}
                        className="mt-0.5 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Certified Enterprise Metric
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Displays a verified shield badge on cards so teams trust this definition as a single source of truth.
                        </p>
                      </div>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Metric Owner / Steward</label>
                        <input
                          type="text"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="e.g. Finance Ops, RevOps"
                          className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Allowed Roles (blank = All)</label>
                        <input
                          type="text"
                          value={allowedRolesText}
                          onChange={(e) => setAllowedRolesText(e.target.value)}
                          placeholder="e.g. finance, executive"
                          className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                        />
                      </div>
                    </div>
                  </div>

                </div>
              )}

              {/* TAB 4: AUTOMATIONS & WORKFLOWS */}
              {activeTab === 'automations' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="p-4 rounded-xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/5 space-y-1.5">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-semibold text-sm">
                      <Sparkles size={16} />
                      <span>Drive Automated Workflows with this Metric</span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      You can use this KPI inside Aurora’s <strong>Automation Studio</strong> and <strong>Workflow Studio</strong>.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 mt-0.5">
                        <AlertTriangle size={15} />
                      </div>
                      <div>
                        <h5 className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">KPI Threshold Breach Trigger</h5>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          When this metric enters a designated Warning or Critical threshold band, automatically kick off an alert or re-balancing workflow.
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 mt-0.5">
                        <Code size={15} />
                      </div>
                      <div>
                        <h5 className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">Template Variable Tokens</h5>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Use <code className="bg-zinc-100 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-300 px-1 py-0.5 rounded text-[10px]">{"{{kpi." + (slug || 'metric_slug') + ".value}}"}</code> and <code className="bg-zinc-100 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-300 px-1 py-0.5 rounded text-[10px]">{"{{kpi." + (slug || 'metric_slug') + ".target}}"}</code> in email and webhook notification templates.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* Right Live Preview Pane */}
          <div className="w-full lg:w-[420px] bg-zinc-50 dark:bg-zinc-900/70 p-6 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Live Sandbox Preview</span>
                </div>
                <button
                  type="button"
                  onClick={runDraftEvaluation}
                  className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Re-evaluate preview"
                >
                  <RefreshCw size={14} className={cn(isEvaluating && "animate-spin text-indigo-500 dark:text-indigo-400")} />
                </button>
              </div>

              {/* Variant Switcher — Uses the exact canonical KpiCardView component */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-zinc-500 uppercase">Surface Preview Variant</span>
                  <span className="text-[10px] font-medium text-indigo-500">Live Canonical Component</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/80">
                  {(['standard', 'hero', 'compact', 'minimal', 'strip', 'pill'] as KpiCardVariant[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setPreviewVariant(v)}
                      className={cn(
                        "px-2 py-1 rounded-lg text-[10px] font-bold capitalize transition-all cursor-pointer",
                        previewVariant === v
                          ? "bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className={cn(
                  "pt-1",
                  (previewVariant === 'pill' || previewVariant === 'strip') && "flex items-center justify-center py-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-950/40"
                )}>
                  <KpiCardView
                    kpi={currentDraft as KpiDefinition}
                    result={previewResult || undefined}
                    variant={previewVariant}
                    interactive={false}
                    evaluating={isEvaluating}
                    showRefresh={false}
                  />
                </div>
              </div>

              {/* Active Downstream Usages */}
              {initialKpi?.id && (
                <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Link2 size={13} className="text-indigo-500" />
                      Embedded Surfaces
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      {usages.length}
                    </span>
                  </div>
                  {usages.length === 0 ? (
                    <p className="text-[11px] text-zinc-400">Not embedded yet. Add it from Module Studio, Page Builder, or any Ribbon.</p>
                  ) : (
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {usages.map((u, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400 py-0.5">
                          <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{u.entityName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 uppercase tracking-wider shrink-0">
                            {u.surface.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Evaluation Metrics Breakdown */}
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2.5 text-xs">
                <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                  <span>Evaluated Records:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-200">{previewResult?.matchedRecordCount ?? 0}</span>
                </div>
                <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                  <span>Computed Value:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{previewResult?.formattedValue ?? '--'}</span>
                </div>
                <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                  <span>Status State:</span>
                  <span className={cn("font-semibold capitalize", previewResult?.statusColor === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-700 dark:text-zinc-300')}>
                    {previewResult?.statusLabel || 'Active'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-6 text-center text-[11px] text-zinc-500">
              Changes reflect live across Aurora when published.
            </div>
          </div>

      </div>

      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        entityName="metric"
        onDiscardAndExit={() => {
          setShowUnsavedModal(false);
          if (draftMode) onClose();
          else triggerExit(onClose);
        }}
        onCancel={() => setShowUnsavedModal(false)}
        onSaveAndExit={() => {
          setShowUnsavedModal(false);
          handleSave();
        }}
      />
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestClose}
      onEscape={showUnsavedModal ? undefined : requestClose}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Metric Studio..."
      loaderIcon={Target}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
