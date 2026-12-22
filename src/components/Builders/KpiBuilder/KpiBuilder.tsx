import React, { useState, useEffect, useMemo } from 'react';
import {
  Target, Plus, Trash2, RefreshCw, Layers, Database, Sliders, Palette,
  Sparkles, Code, AlertTriangle, Globe, Link2, Share2, ShieldCheck,
  History, RotateCcw, Copy, Check, ExternalLink, Camera, BarChart3,
  CheckCircle2, Users, Lock
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { KpiCardView } from '../../UI/KpiCardView';
import {
  KpiDefinition, KpiFilterCondition, KpiThresholdRule, KpiEvaluationResult,
  KpiCardVariant, KpiUsageReference, KpiTimeHorizon, KpiVersionEntry,
  KpiLinkedAutomation, KpiBreakdownResponse
} from '../../../types/kpi';
import { KpiService } from '../../../services/kpiService';
import { usePlatform } from '../../../hooks/usePlatform';
import { cn } from '../../../lib/utils';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import { StudioAICopilotDrawer, StudioAIContextPayload } from '../Common/StudioAICopilotDrawer';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';
import { ShareEmbedModal } from '../Common/ShareEmbedModal';

export interface KpiBuilderProps {
  initialKpi?: KpiDefinition | null;
  onClose: () => void;
  onSaveSuccess?: (saved: KpiDefinition) => void;
  draftMode?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  /** Optional draft assets injected by Solution Studio */
  draftModules?: Array<{ id: string; name: string; fields: any[] }>;
  draftQueries?: Array<{ id: string; name: string; columnsConfig?: any[] }>;
  draftKpis?: Array<{ id: string; name: string; slug: string }>;
}

const AVAILABLE_ICONS = [
  'Target', 'TrendingUp', 'TrendingDown', 'DollarSign', 'Percent', 'Users',
  'Activity', 'CheckCircle2', 'Flame', 'Zap', 'BarChart2', 'PieChart',
  'Clock', 'Shield', 'Layers', 'Boxes', 'ShoppingBag', 'FileText', 'Headset'
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SERVICE_DESK_KPI_FIELDS = [
  { id: 'status', label: 'Session Status', type: 'select', options: ['BOT_ACTIVE', 'QUEUED_FOR_HUMAN', 'HUMAN_ACTIVE', 'RESOLVED'] },
  { id: 'channelType', label: 'Channel Type', type: 'select', options: ['SITE_CHAT', 'VOICE_CALL'] },
  { id: 'wrapUpOutcome', label: 'Wrap-Up Outcome', type: 'text' },
  { id: 'wrapUpTopic', label: 'Primary Topic', type: 'text' },
  { id: 'wrapUpSubtopic', label: 'Sub-Topic', type: 'text' },
  { id: 'wrapUpSentiment', label: 'Customer Sentiment', type: 'select', options: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'] },
  { id: 'firstContactResolution', label: 'First Contact Resolution', type: 'select', options: ['true', 'false'] },
  { id: 'allocatedAssigneeType', label: 'Assignee Type', type: 'select', options: ['AI_AGENT', 'HUMAN_USER'] },
  { id: 'wrappedUpByName', label: 'Wrapped Up By', type: 'text' },
  { id: 'slaStatus', label: 'SLA Status', type: 'select', options: ['ON_TRACK', 'BREACHED'] },
  { id: 'handleDurationSeconds', label: 'Handle Duration (Seconds)', type: 'number' },
  { id: 'acwDurationSeconds', label: 'Wrap-Up Duration (Seconds)', type: 'number' },
  { id: 'csatScore', label: 'CSAT Score (1-5)', type: 'number' }
];

const INPUT_CLS = 'w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500 transition-colors';

export const KpiBuilder: React.FC<KpiBuilderProps> = ({
  initialKpi,
  onClose,
  onSaveSuccess,
  draftMode = false,
  onDirtyChange,
  draftModules,
  draftQueries,
  draftKpis
}) => {
  const { tenant, modules = [] } = usePlatform();
  const tenantId = tenant?.id || '';

  // Studio Navigation & Panels
  const [activeTab, setActiveTab] = useState<'data' | 'targets' | 'display' | 'governance'>('data');
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [isAICopilotOpen, setIsAICopilotOpen] = useState(false);
  const [isDepsOpen, setIsDepsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Core Identity State
  const [name, setName] = useState(initialKpi?.name || 'New Business Metric');
  const [slug, setSlug] = useState(initialKpi?.slug || '');
  const [description, setDescription] = useState(initialKpi?.description || '');
  const [category, setCategory] = useState(initialKpi?.category || 'Operations');
  const [iconName, setIconName] = useState(initialKpi?.iconName || 'Target');
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT' | 'ARCHIVED'>(initialKpi?.status || 'ACTIVE');

  // Data & Calculation State
  const [sourceType, setSourceType] = useState<KpiDefinition['sourceType']>(initialKpi?.sourceType || 'module_record');
  const [moduleId, setModuleId] = useState(initialKpi?.sourceConfig?.moduleId || '');
  const [aggregateType, setAggregateType] = useState(initialKpi?.sourceConfig?.aggregateType || 'count');
  const [aggregateField, setAggregateField] = useState(initialKpi?.sourceConfig?.aggregateField || '');
  const [dateField, setDateField] = useState(initialKpi?.sourceConfig?.dateField || '');
  const [timeHorizon, setTimeHorizon] = useState<KpiDefinition['timeHorizon']>(initialKpi?.timeHorizon || 'all_time');
  const [filterLogic, setFilterLogic] = useState<'AND' | 'OR'>(initialKpi?.sourceConfig?.filterLogic || 'AND');
  const [filters, setFilters] = useState<KpiFilterCondition[]>(initialKpi?.sourceConfig?.filters || []);
  const [savedQueryId, setSavedQueryId] = useState<string>(initialKpi?.sourceConfig?.savedQueryId || '');
  const [valueColumn, setValueColumn] = useState<string>(initialKpi?.sourceConfig?.valueColumn || '');
  const [formulaExpression, setFormulaExpression] = useState<string>(
    initialKpi?.sourceConfig?.formulaExpression || initialKpi?.formula || ''
  );
  const [breakdownDimensions, setBreakdownDimensions] = useState<string[]>(
    initialKpi?.breakdownDimensions || initialKpi?.formatOptions?.breakdownDimensions || []
  );

  // Targets & Status Rules State
  const [targetMode, setTargetMode] = useState<'static' | 'dynamic_kpi' | 'monthly_budget'>(
    initialKpi?.targetConfig?.type || 'static'
  );
  const [targetValue, setTargetValue] = useState<number | undefined>(initialKpi?.targetValue ?? undefined);
  const [dynamicTargetKpiId, setDynamicTargetKpiId] = useState<string>(initialKpi?.targetConfig?.dynamicKpiId || '');
  const [dynamicTargetPercent, setDynamicTargetPercent] = useState<number>(initialKpi?.targetConfig?.targetPercent ?? 100);
  const [monthlyTargets, setMonthlyTargets] = useState<number[]>(
    Array.isArray(initialKpi?.targetConfig?.monthlyTargets) && initialKpi!.targetConfig!.monthlyTargets!.length === 12
      ? initialKpi!.targetConfig!.monthlyTargets!
      : Array(12).fill(0)
  );
  const [trendDirection, setTrendDirection] = useState<KpiDefinition['trendDirection']>(
    initialKpi?.trendDirection || 'higher_is_better'
  );
  const [thresholds, setThresholds] = useState<KpiThresholdRule[]>(
    initialKpi?.thresholds || [
      { id: '1', condition: 'gte', value: 80, color: 'emerald', label: 'On Track' },
      { id: '2', condition: 'lt', value: 50, color: 'rose', label: 'Critical' }
    ]
  );

  // Display & Formatting State
  const [format, setFormat] = useState<KpiDefinition['format']>(initialKpi?.format || 'number');
  const [currencyCode, setCurrencyCode] = useState(initialKpi?.formatOptions?.currencyCode || 'USD');
  const [decimalPrecision, setDecimalPrecision] = useState<number>(initialKpi?.formatOptions?.decimalPrecision ?? 0);
  const [prefix, setPrefix] = useState(initialKpi?.formatOptions?.prefix || '');
  const [suffix, setSuffix] = useState(initialKpi?.formatOptions?.suffix || '');
  const [compactNotation, setCompactNotation] = useState(initialKpi?.formatOptions?.compactNotation || false);
  const [defaultVariant, setDefaultVariant] = useState<KpiCardVariant>(
    initialKpi?.defaultVariant || initialKpi?.formatOptions?.defaultVariant || 'standard'
  );

  // Governance, Sharing & Alerts State
  const [allowExternalEmbed, setAllowExternalEmbed] = useState<boolean>(
    initialKpi?.allowExternalEmbed ?? initialKpi?.formatOptions?.allowExternalEmbed ?? false
  );
  const [certified, setCertified] = useState<boolean>(
    initialKpi?.certified ?? initialKpi?.formatOptions?.certified ?? false
  );
  const [ownerName, setOwnerName] = useState<string>(
    initialKpi?.ownerName || initialKpi?.formatOptions?.ownerName || ''
  );
  const [ownerId, setOwnerId] = useState<string>(
    initialKpi?.ownerId || initialKpi?.formatOptions?.ownerId || ''
  );
  const [allowedRoles, setAllowedRoles] = useState<string[]>(
    initialKpi?.allowedRoles || initialKpi?.formatOptions?.allowedRoles || []
  );
  const [cacheTtlSeconds, setCacheTtlSeconds] = useState<number>(initialKpi?.cacheTtlSeconds ?? 60);

  // Lookup Data (Cross-Aurora)
  const [savedQueries, setSavedQueries] = useState<Array<{ id: string; name: string; columnsConfig?: any[] }>>([]);
  const [allKpis, setAllKpis] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [permissionGroups, setPermissionGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [workspaceOwners, setWorkspaceOwners] = useState<Array<{ id: string; name: string; type: 'member' | 'team' }>>([]);
  const [usages, setUsages] = useState<KpiUsageReference[]>([]);
  const [linkedAutomations, setLinkedAutomations] = useState<KpiLinkedAutomation[]>([]);
  const [versions, setVersions] = useState<KpiVersionEntry[]>([]);
  const [historyPoints, setHistoryPoints] = useState<Array<{ date: string; value: number }>>([]);
  const [breakdownPreview, setBreakdownPreview] = useState<KpiBreakdownResponse | null>(null);
  const [selectedPreviewDimension, setSelectedPreviewDimension] = useState<string>('');

  // Live Preview & Context Simulator
  const [previewVariant, setPreviewVariant] = useState<KpiCardVariant>(
    initialKpi?.defaultVariant || initialKpi?.formatOptions?.defaultVariant || 'standard'
  );
  const [simTimeHorizon, setSimTimeHorizon] = useState<'' | KpiTimeHorizon>('');
  const [simRecordId, setSimRecordId] = useState<string>('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [previewResult, setPreviewResult] = useState<KpiEvaluationResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isCheckingAlerts, setIsCheckingAlerts] = useState(false);
  const [isSnapshotting, setIsSnapshotting] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Merge live modules + Solution Studio draftModules
  const availableModules = useMemo(() => {
    const map = new Map<string, { id: string; name: string; fields: any[] }>();
    for (const m of modules as any[]) {
      map.set(m.id, { id: m.id, name: m.name, fields: m.config?.fields || [] });
    }
    for (const dm of draftModules || []) {
      map.set(dm.id, { id: dm.id, name: `${dm.name} (Draft)`, fields: dm.fields || [] });
    }
    return Array.from(map.values());
  }, [modules, draftModules]);

  const availableQueries = useMemo(() => {
    const map = new Map<string, { id: string; name: string; columnsConfig?: any[] }>();
    for (const q of savedQueries) map.set(q.id, q);
    for (const dq of draftQueries || []) map.set(dq.id, { ...dq, name: `${dq.name} (Draft)` });
    return Array.from(map.values());
  }, [savedQueries, draftQueries]);

  const availableFormulaMetrics = useMemo(() => {
    const map = new Map<string, { id: string; name: string; slug: string }>();
    for (const k of allKpis) {
      if (k.id !== initialKpi?.id) map.set(k.id, k);
    }
    for (const dk of draftKpis || []) {
      if (dk.id !== initialKpi?.id) map.set(dk.id, dk);
    }
    return Array.from(map.values());
  }, [allKpis, draftKpis, initialKpi?.id]);

  const selectedModule = useMemo(
    () => availableModules.find((m) => m.id === moduleId) || availableModules[0],
    [availableModules, moduleId]
  );

  const selectedQuery = useMemo(
    () => availableQueries.find((q) => q.id === savedQueryId),
    [availableQueries, savedQueryId]
  );

  // Load cross-Aurora lookups
  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    KpiService.getKpis(tenantId).then((list) => {
      if (active) setAllKpis(list.map((k) => ({ id: k.id, name: k.name, slug: k.slug })));
    }).catch(() => {});
    KpiService.getPermissionGroups(tenantId).then((g) => {
      if (active) setPermissionGroups(g);
    }).catch(() => {});
    KpiService.getWorkspaceOwners(tenantId).then((o) => {
      if (active) setWorkspaceOwners(o);
    }).catch(() => {});
    return () => { active = false; };
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId || sourceType !== 'saved_query') return;
    let active = true;
    KpiService.getPublishedSavedQueries(tenantId).then((list) => {
      if (active) setSavedQueries(list);
    });
    return () => { active = false; };
  }, [tenantId, sourceType]);

  // Load usages, automations, history & versions for existing saved metric
  useEffect(() => {
    if (!initialKpi?.id || draftMode || !tenantId) return;
    let active = true;
    KpiService.getUsages(tenantId, initialKpi.id).then((list) => { if (active) setUsages(list); });
    KpiService.getLinkedAutomations(tenantId, initialKpi.id).then((list) => { if (active) setLinkedAutomations(list); });
    KpiService.getVersions(tenantId, initialKpi.id).then((list) => { if (active) setVersions(list); });
    KpiService.getHistory(tenantId, initialKpi.id).then((pts) => { if (active) setHistoryPoints(pts); });
    return () => { active = false; };
  }, [initialKpi?.id, tenantId, draftMode]);

  // Auto-default moduleId without marking dirty
  const autoDefaultedModuleIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (sourceType === 'module_record' && !moduleId && availableModules.length > 0) {
      autoDefaultedModuleIdRef.current = availableModules[0].id;
      setModuleId(availableModules[0].id);
    }
  }, [availableModules, moduleId, sourceType]);

  const effectiveSlug = useMemo(
    () => slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'metric',
    [slug, name]
  );

  // Formula validation (syntax + self-reference check)
  const formulaValidation = useMemo(() => {
    if (sourceType !== 'formula') return null;
    const expr = formulaExpression.trim();
    if (!expr) return { valid: false, message: 'Add metrics and operators to build a formula.' };
    const tokens: string[] = expr.match(/[a-zA-Z_][a-zA-Z0-9_-]*/g) || [];
    if (tokens.includes(effectiveSlug) || (initialKpi?.id && tokens.includes(initialKpi.id))) {
      return { valid: false, message: 'A metric formula cannot reference itself.' };
    }
    let depth = 0;
    for (const ch of expr) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth < 0) return { valid: false, message: 'Unbalanced closing parenthesis.' };
    }
    if (depth !== 0) return { valid: false, message: 'Unclosed parenthesis in formula.' };
    return { valid: true, message: `References ${new Set(tokens).size} metric(s)` };
  }, [sourceType, formulaExpression, effectiveSlug, initialKpi?.id]);

  // Current Draft Object
  const currentDraft: Partial<KpiDefinition> = useMemo(() => ({
    id: initialKpi?.id,
    tenantId,
    name,
    slug: effectiveSlug,
    description,
    category,
    iconName,
    sourceType,
    sourceConfig: {
      moduleId: sourceType === 'module_record' ? moduleId : undefined,
      moduleSlug: sourceType === 'module_record' ? selectedModule?.name : undefined,
      savedQueryId: sourceType === 'saved_query' ? savedQueryId : undefined,
      valueColumn: sourceType === 'saved_query' ? valueColumn || undefined : undefined,
      formulaExpression: sourceType === 'formula' ? formulaExpression.trim() : undefined,
      aggregateType,
      aggregateField: aggregateType === 'count' ? undefined : aggregateField,
      dateField: dateField || undefined,
      filterLogic,
      filters
    },
    formula: sourceType === 'formula' ? formulaExpression.trim() : null,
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
      ownerId: ownerId || undefined,
      allowedRoles,
      breakdownDimensions
    },
    defaultVariant,
    allowExternalEmbed,
    certified,
    ownerName: ownerName.trim() || undefined,
    ownerId: ownerId || undefined,
    allowedRoles,
    breakdownDimensions,
    trendDirection,
    targetValue: targetMode === 'static' && targetValue !== undefined && !isNaN(targetValue) ? Number(targetValue) : null,
    targetConfig: targetMode === 'static'
      ? { type: 'static' }
      : targetMode === 'dynamic_kpi'
        ? { type: 'dynamic_kpi', dynamicKpiId: dynamicTargetKpiId, targetPercent: dynamicTargetPercent }
        : { type: 'monthly_budget', monthlyTargets },
    thresholds,
    timeHorizon,
    cacheTtlSeconds,
    isGlobal: true,
    status
  }), [
    initialKpi, tenantId, name, effectiveSlug, description, category, iconName,
    sourceType, moduleId, savedQueryId, valueColumn, formulaExpression, selectedModule,
    aggregateType, aggregateField, dateField, filterLogic, filters, format,
    currencyCode, decimalPrecision, prefix, suffix, compactNotation, defaultVariant,
    allowExternalEmbed, certified, ownerName, ownerId, allowedRoles, breakdownDimensions,
    trendDirection, targetMode, targetValue, dynamicTargetKpiId, dynamicTargetPercent,
    monthlyTargets, thresholds, timeHorizon, cacheTtlSeconds, status
  ]);

  // Evaluate Draft Live (strictly real backend evaluation — zero fake fallbacks)
  const runDraftEvaluation = async () => {
    if (!tenantId) return;
    setIsEvaluating(true);
    setPreviewError(null);
    try {
      const simContext = (simTimeHorizon || simRecordId.trim())
        ? {
            ...(simTimeHorizon ? { timeHorizonOverride: simTimeHorizon } : {}),
            ...(simRecordId.trim() ? { recordId: simRecordId.trim() } : {})
          }
        : undefined;
      const res = await KpiService.evaluateDraftKpi(tenantId, currentDraft, simContext);
      setPreviewResult(res);
    } catch (err: any) {
      setPreviewResult(null);
      setPreviewError(err?.message || 'Could not evaluate metric preview.');
    } finally {
      setIsEvaluating(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      runDraftEvaluation();
    }, 350);
    return () => clearTimeout(timer);
  }, [
    name, sourceType, moduleId, savedQueryId, valueColumn, formulaExpression,
    format, currencyCode, decimalPrecision, prefix, suffix, compactNotation,
    targetMode, targetValue, dynamicTargetKpiId, dynamicTargetPercent, monthlyTargets,
    aggregateType, aggregateField, dateField, timeHorizon, filterLogic, filters,
    thresholds, trendDirection, simTimeHorizon, simRecordId
  ]);

  // Breakdown preview for saved metrics
  useEffect(() => {
    if (!initialKpi?.id || draftMode || !tenantId) return;
    const dim = selectedPreviewDimension || breakdownDimensions[0];
    if (!dim) {
      setBreakdownPreview(null);
      return;
    }
    let active = true;
    KpiService.getBreakdown(tenantId, initialKpi.id, dim).then((res) => {
      if (active) setBreakdownPreview(res);
    });
    return () => { active = false; };
  }, [initialKpi?.id, tenantId, draftMode, selectedPreviewDimension, breakdownDimensions]);

  const activeFilterFields = useMemo(() => {
    if (sourceType === 'service_desk') return SERVICE_DESK_KPI_FIELDS;
    return selectedModule?.fields || [];
  }, [sourceType, selectedModule]);

  const dateFields = useMemo(() => {
    return activeFilterFields.filter((f: any) => ['date', 'datetime', 'timestamp'].includes(String(f.type || '').toLowerCase()));
  }, [activeFilterFields]);

  // Complete dirty tracking across ALL persisted fields
  const serializedKpiState = useMemo(() => JSON.stringify({
    name, slug, description, category, iconName, sourceType, moduleId, savedQueryId,
    valueColumn, formulaExpression, aggregateType, aggregateField, dateField,
    timeHorizon, filterLogic, filters, targetMode, targetValue, dynamicTargetKpiId,
    dynamicTargetPercent, monthlyTargets, thresholds, format, currencyCode,
    decimalPrecision, prefix, suffix, compactNotation, defaultVariant,
    allowExternalEmbed, certified, ownerName, ownerId, allowedRoles,
    breakdownDimensions, trendDirection, cacheTtlSeconds, status
  }), [
    name, slug, description, category, iconName, sourceType, moduleId, savedQueryId,
    valueColumn, formulaExpression, aggregateType, aggregateField, dateField,
    timeHorizon, filterLogic, filters, targetMode, targetValue, dynamicTargetKpiId,
    dynamicTargetPercent, monthlyTargets, thresholds, format, currencyCode,
    decimalPrecision, prefix, suffix, compactNotation, defaultVariant,
    allowExternalEmbed, certified, ownerName, ownerId, allowedRoles,
    breakdownDimensions, trendDirection, cacheTtlSeconds, status
  ]);

  const baselineSnapshotRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (baselineSnapshotRef.current === null) {
      baselineSnapshotRef.current = serializedKpiState;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    if (autoDefaultedModuleIdRef.current !== null && moduleId === autoDefaultedModuleIdRef.current) {
      baselineSnapshotRef.current = serializedKpiState;
      autoDefaultedModuleIdRef.current = null;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedKpiState !== baselineSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedKpiState, moduleId]);

  // Filter Handlers
  const handleAddFilter = () => {
    setFilters([
      ...filters,
      { id: `f_${Date.now()}`, fieldId: activeFilterFields?.[0]?.id || 'status', operator: 'equals', value: '' }
    ]);
  };
  const handleRemoveFilter = (id: string) => setFilters(filters.filter((f) => f.id !== id));
  const handleUpdateFilter = (id: string, updates: Partial<KpiFilterCondition>) => {
    setFilters(filters.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  };

  // Threshold Handlers (immutable updates)
  const handleAddThreshold = () => {
    setThresholds([
      ...thresholds,
      { id: `t_${Date.now()}`, condition: 'gte', value: 100, color: 'emerald', label: 'Goal Met' }
    ]);
  };
  const handleUpdateThreshold = (idx: number, patch: Partial<KpiThresholdRule>) => {
    setThresholds(thresholds.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  };
  const handleRemoveThreshold = (idx: number) => setThresholds(thresholds.filter((_, i) => i !== idx));

  const toggleAllowedRole = (roleKey: string) => {
    setAllowedRoles((prev) =>
      prev.includes(roleKey) ? prev.filter((r) => r !== roleKey) : [...prev, roleKey]
    );
  };

  const toggleBreakdownDimension = (fieldId: string) => {
    setBreakdownDimensions((prev) =>
      prev.includes(fieldId) ? prev.filter((d) => d !== fieldId) : [...prev, fieldId]
    );
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    toast.success('Token copied to clipboard');
    setTimeout(() => setCopiedToken(null), 1500);
  };

  const handleRunThresholdCheck = async () => {
    setIsCheckingAlerts(true);
    try {
      const report = await KpiService.checkThresholds(tenantId, 0);
      if (report.breachCount > 0) {
        toast.warning(`${report.breachCount} active metric(s) currently in Warning/Critical band.`);
      } else {
        toast.success(`Checked ${report.checked} active metric(s) — no threshold breaches.`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Threshold check failed');
    } finally {
      setIsCheckingAlerts(false);
    }
  };

  const handleRecordSnapshot = async () => {
    if (!initialKpi?.id) return;
    setIsSnapshotting(true);
    try {
      const ok = await KpiService.recordSnapshot(tenantId, initialKpi.id);
      if (ok) {
        toast.success('Snapshot recorded.');
        const pts = await KpiService.getHistory(tenantId, initialKpi.id);
        setHistoryPoints(pts);
      } else {
        toast.error('Failed to record snapshot.');
      }
    } finally {
      setIsSnapshotting(false);
    }
  };

  const handleRollback = async (versionNum: number) => {
    if (!initialKpi?.id) return;
    try {
      const restored = await KpiService.rollbackVersion(tenantId, initialKpi.id, versionNum);
      toast.success(`Restored version v${versionNum}`);
      if (onSaveSuccess) onSaveSuccess(restored);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Rollback failed');
    }
  };

  const detailsGuard = useArtifactDetailsGuard('Metric', name);

  const handleSave = async (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSave(vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = override?.description ?? description;
    if (!effectiveName) {
      toast.error('Metric name is required');
      return;
    }
    if (sourceType === 'formula' && formulaValidation && !formulaValidation.valid) {
      toast.error(formulaValidation.message);
      setActiveTab('data');
      return;
    }
    const draftToSave = {
      ...currentDraft,
      name: effectiveName,
      description: effectiveDescription,
    };
    setIsSaving(true);
    try {
      if (draftMode) {
        const draftSaved = { ...draftToSave, id: initialKpi?.id || `kpi_${Date.now()}` } as KpiDefinition;
        toast.success(`Metric "${draftSaved.name}" updated in Solution draft.`);
        baselineSnapshotRef.current = serializedKpiState;
        setIsDirty(false);
        onDirtyChange?.(false);
        if (onSaveSuccess) onSaveSuccess(draftSaved);
        onClose();
        return;
      }
      const saved = await KpiService.saveKpi(tenantId, draftToSave);
      toast.success(initialKpi ? 'Metric updated successfully' : 'Metric created successfully');
      baselineSnapshotRef.current = serializedKpiState;
      setIsDirty(false);
      onDirtyChange?.(false);
      if (onSaveSuccess) onSaveSuccess(saved);
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save metric');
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

  // AI Sidebar one-click proposal handler
  useEffect(() => {
    const onApplyKpiProposal = (evt: Event) => {
      const prop = (evt as CustomEvent).detail;
      if (!prop || typeof prop !== 'object') return;
      if (prop.name) setName(String(prop.name));
      if (prop.slug) setSlug(String(prop.slug));
      if (prop.description !== undefined) setDescription(String(prop.description));
      if (prop.category) setCategory(String(prop.category));
      if (prop.sourceType) setSourceType(prop.sourceType as KpiDefinition['sourceType']);
      if (prop.aggregateType) setAggregateType(prop.aggregateType);
      if (prop.aggregateField !== undefined) setAggregateField(String(prop.aggregateField));
      if (prop.timeHorizon) setTimeHorizon(prop.timeHorizon as KpiDefinition['timeHorizon']);
      if (prop.filterLogic === 'AND' || prop.filterLogic === 'OR') setFilterLogic(prop.filterLogic);
      if (Array.isArray(prop.filters)) {
        setFilters(
          prop.filters.map((f: any, idx: number) => ({
            id: f?.id || `flt_ai_${Date.now()}_${idx}`,
            field: String(f?.field || 'status'),
            operator: (f?.operator || 'equals') as any,
            value: f?.value ?? '',
          }))
        );
      }
      if (prop.formulaExpression !== undefined) setFormulaExpression(String(prop.formulaExpression));
      if (prop.format) setFormat(prop.format as KpiDefinition['format']);
      if (prop.currencyCode) setCurrencyCode(String(prop.currencyCode));
      if (['static', 'dynamic_kpi', 'monthly_budget'].includes(prop.targetMode)) setTargetMode(prop.targetMode);
      if (typeof prop.targetValue === 'number') setTargetValue(prop.targetValue);
      if (Array.isArray(prop.monthlyTargets) && prop.monthlyTargets.length === 12) {
        setMonthlyTargets(prop.monthlyTargets.map(Number));
      }
      if (prop.trendDirection) setTrendDirection(prop.trendDirection as KpiDefinition['trendDirection']);
      toast.success(prop.summary || 'Applied AI proposal to KPI Studio');
    };
    window.addEventListener('aurora:apply_kpi_changes', onApplyKpiProposal);
    return () => window.removeEventListener('aurora:apply_kpi_changes', onApplyKpiProposal);
  }, []);

  const HeaderIconComp = (LucideIcons as any)[iconName] || Target;

  const aiEntityContext: StudioAIContextPayload = useMemo(() => ({
    domain: 'metric',
    id: initialKpi?.id || 'new-metric',
    title: name || 'Untitled Metric',
    status,
    activeTab,
    keyAttributes: {
      slug: effectiveSlug,
      sourceType,
      moduleId,
      aggregateType,
      aggregateField,
      formulaExpression: sourceType === 'formula' ? formulaExpression : undefined,
      timeHorizon,
      targetValue,
      format,
      certified,
      thresholdsCount: thresholds.length
    }
  }), [initialKpi?.id, name, status, activeTab, effectiveSlug, sourceType, moduleId, aggregateType, aggregateField, formulaExpression, timeHorizon, targetValue, format, certified, thresholds.length]);

  const dependencyItems: DependencyItem[] = useMemo(
    () => usages.map((u, idx) => ({
      id: `${u.entityId}_${idx}`,
      name: u.locationLabel ? `${u.entityName} · ${u.locationLabel}` : u.entityName,
      type: u.surface === 'site_portal' ? 'site' : u.surface === 'page_widget' ? 'workspace' : 'module',
      url: u.route
    })),
    [usages]
  );

  const lifecycle = useStudioLifecycle({
    studioType: 'metric',
    artifactId: initialKpi?.id || null,
    artifactName: name || 'Untitled Metric',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      slug,
      description,
      category,
      iconName,
      status,
      sourceType,
      moduleId,
      aggregateType,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (snap.category) setCategory(snap.category);
      if (snap.status) setStatus(snap.status);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
  });

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Unified Google-Style 48px Studio Top Bar (Module Studio Exemplar) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Metrics Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIconNode={
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsIconPickerOpen((v) => !v)}
              className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
              title="Change metric icon"
            >
              <HeaderIconComp size={15} />
            </button>
            {isIconPickerOpen && (
              <div className="absolute left-0 mt-1.5 w-60 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-2 z-50 grid grid-cols-6 gap-1">
                {AVAILABLE_ICONS.map((ic) => {
                  const IcComp = (LucideIcons as any)[ic] || Target;
                  return (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => { setIconName(ic); setIsIconPickerOpen(false); }}
                      title={ic}
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors',
                        iconName === ic
                          ? 'bg-indigo-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      )}
                    >
                      <IcComp size={15} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        }
        onClose={draftMode ? undefined : requestClose}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Metric',
          name,
          description,
          placeholder: 'Untitled Metric',
          promptOnLaunch: !initialKpi?.id && !draftMode,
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
          <button
            type="button"
            onClick={() => setStatus(status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE')}
            className={cn(
              'text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase tracking-wider cursor-pointer shrink-0',
              status === 'ACTIVE'
                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
            )}
            title="Toggle Active / Draft status"
          >
            {status === 'ACTIVE' ? 'Active' : 'Draft'}
          </button>
        }
        center={
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'data', label: 'Data', icon: Database },
              { id: 'targets', label: 'Targets', icon: Sliders },
              { id: 'display', label: 'Display', icon: Palette },
              { id: 'governance', label: 'Governance & Alerts', icon: ShieldCheck }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  )}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        }
        right={
          <>
            {!draftMode && initialKpi?.id && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDepsOpen(true)}
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Where this metric is used"
                >
                  <Link2 size={13} />
                  <span className="hidden xl:inline">Where Used</span>
                  {usages.length > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      {usages.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsShareOpen(true)}
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Share & Embed"
                >
                  <Share2 size={13} />
                  <span className="hidden xl:inline">Share</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setIsAICopilotOpen((v) => !v)}
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
                isAICopilotOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Toggle Aurora AI Assistant"
            >
              <Sparkles size={13} />
              <span className="hidden lg:inline">AI Assistant</span>
            </button>
          </>
        }
        onSave={() => handleSave()}
        isSaving={isSaving}
      />

      {/* Studio Body: Left Config + Right Live Preview + Optional Docked AI Assistant */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Configuration Pane */}
        <div className="flex-1 flex flex-col border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-y-auto">
          <div className="p-6 max-w-3xl space-y-6">

            {/* TAB 1: DATA & CALCULATION */}
            {activeTab === 'data' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    Data Source
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { id: 'module_record', label: 'Module Records', desc: 'Calculate from any Aurora Module', icon: Layers },
                      { id: 'service_desk', label: 'Service Desk', desc: 'Sessions, topics, FCR & CSAT', icon: (LucideIcons as any).Headset || Layers },
                      { id: 'saved_query', label: 'Saved Query', desc: 'Use a published query or Connector', icon: Database },
                      { id: 'formula', label: 'Formula', desc: 'Combine two or more metrics', icon: Code }
                    ].map((st) => {
                      const Icon = st.icon;
                      const isSelected = sourceType === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSourceType(st.id as any)}
                          className={cn(
                            'p-3.5 rounded-xl border text-left cursor-pointer transition-colors flex flex-col justify-between',
                            isSelected
                              ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-500 text-zinc-900 dark:text-white'
                              : 'bg-zinc-50/70 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900'
                          )}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <Icon size={15} className={isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'} />
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{st.label}</span>
                          </div>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">{st.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* FORMULA BUILDER UI */}
                {sourceType === 'formula' && (
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Formula Expression
                      </label>
                      {formulaValidation && (
                        <span className={cn(
                          'text-[11px] font-medium flex items-center gap-1',
                          formulaValidation.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        )}>
                          {formulaValidation.valid ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                          {formulaValidation.message}
                        </span>
                      )}
                    </div>

                    <textarea
                      value={formulaExpression}
                      onChange={(e) => setFormulaExpression(e.target.value)}
                      placeholder="Example: (closed-won-revenue / total-pipeline) * 100"
                      rows={3}
                      className="w-full px-3 py-2.5 text-xs font-mono rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                    />

                    {/* Operator Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-zinc-500 mr-1">Operators:</span>
                      {['+', '-', '*', '/', '(', ')', '100'].map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() => setFormulaExpression((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${op} `)}
                          className="px-2.5 py-1 text-xs font-mono font-semibold rounded-md bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-500 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                        >
                          {op}
                        </button>
                      ))}
                    </div>

                    {/* Clickable Metric Chips */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-zinc-500">Insert Existing Metric:</span>
                      {availableFormulaMetrics.length === 0 ? (
                        <p className="text-[11px] text-zinc-400">Save at least one other metric first to combine them in a formula.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {availableFormulaMetrics.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setFormulaExpression((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${m.slug} `)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                            >
                              <Plus size={11} />
                              <span>{m.name}</span>
                              <code className="text-[10px] opacity-70">{m.slug}</code>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SAVED QUERY PANEL */}
                {sourceType === 'saved_query' && (
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Published Saved Query</label>
                          <a
                            href="/workspace/settings/platform-modules/queries-management"
                            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
                          >
                            Query Studio <ExternalLink size={10} />
                          </a>
                        </div>
                        <select value={savedQueryId} onChange={(e) => setSavedQueryId(e.target.value)} className={INPUT_CLS}>
                          <option value="">Choose a published query...</option>
                          {availableQueries.map((q) => (
                            <option key={q.id} value={q.id}>{q.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Value Column</label>
                        {Array.isArray(selectedQuery?.columnsConfig) && selectedQuery!.columnsConfig!.length > 0 ? (
                          <select value={valueColumn} onChange={(e) => setValueColumn(e.target.value)} className={INPUT_CLS}>
                            <option value="">Auto-detect first numeric column</option>
                            {selectedQuery!.columnsConfig!.map((c: any) => (
                              <option key={c.name} value={c.name}>{c.label || c.name}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={valueColumn}
                            onChange={(e) => setValueColumn(e.target.value)}
                            placeholder="Auto-detect first numeric column"
                            className={cn(INPUT_CLS, 'font-mono')}
                          />
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Runs live through Aurora&apos;s read-only Query Studio engine, including Connector-backed queries, honoring tenant isolation and role permissions.
                    </p>
                  </div>
                )}

                {/* MODULE RECORDS & SERVICE DESK CONFIG */}
                {(sourceType === 'module_record' || sourceType === 'service_desk') && (
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {sourceType === 'module_record' ? (
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Module</label>
                          <select value={moduleId} onChange={(e) => setModuleId(e.target.value)} className={INPUT_CLS}>
                            {availableModules.length === 0 && <option value="">No modules available</option>}
                            {availableModules.map((m) => (
                              <option key={m.id} value={m.id}>{m.name}</option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Dataset</label>
                          <div className="w-full px-3 py-2 text-xs rounded-lg bg-indigo-50/60 dark:bg-zinc-900 border border-indigo-200/70 dark:border-zinc-800 text-indigo-700 dark:text-indigo-300 font-medium">
                            Service Desk Sessions &amp; Wrap-Ups
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Calculation</label>
                        <select value={aggregateType} onChange={(e) => setAggregateType(e.target.value as any)} className={INPUT_CLS}>
                          <option value="count">Count (Total Records)</option>
                          <option value="sum">Sum (Total Value)</option>
                          <option value="avg">Average (Mean)</option>
                          <option value="min">Minimum (Lowest)</option>
                          <option value="max">Maximum (Highest)</option>
                          <option value="median">Median (Middle Value)</option>
                        </select>
                      </div>
                    </div>

                    {aggregateType !== 'count' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Field to Calculate</label>
                        <select value={aggregateField} onChange={(e) => setAggregateField(e.target.value)} className={INPUT_CLS}>
                          <option value="">Choose a field...</option>
                          {activeFilterFields.map((f: any) => (
                            <option key={f.id} value={f.id}>{f.label || f.name} ({f.type})</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Time Period</label>
                        <select value={timeHorizon} onChange={(e) => setTimeHorizon(e.target.value as any)} className={INPUT_CLS}>
                          <option value="all_time">All Time</option>
                          <option value="today">Today vs Yesterday</option>
                          <option value="this_week">This Week vs Last Week</option>
                          <option value="mtd">Month-to-Date vs Prior Month</option>
                          <option value="qtd">Quarter-to-Date vs Prior Quarter</option>
                          <option value="ytd">Year-to-Date vs Prior Year</option>
                          <option value="trailing_30d">Last 30 Days vs Prior 30 Days</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Date Field for Time Period</label>
                        <select value={dateField} onChange={(e) => setDateField(e.target.value)} className={INPUT_CLS}>
                          <option value="">Created Date (Default)</option>
                          {dateFields.map((f: any) => (
                            <option key={f.id} value={f.id}>{f.label || f.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* FILTER CRITERIA (for module_record & service_desk) */}
                {(sourceType === 'module_record' || sourceType === 'service_desk') && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          Filters (Optional)
                        </label>
                        {filters.length > 1 && (
                          <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-md text-[10px] font-semibold">
                            {(['AND', 'OR'] as const).map((logic) => (
                              <button
                                key={logic}
                                type="button"
                                onClick={() => setFilterLogic(logic)}
                                className={cn(
                                  'px-2 py-0.5 rounded transition-colors cursor-pointer',
                                  filterLogic === logic
                                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                                    : 'text-zinc-500'
                                )}
                              >
                                {logic === 'AND' ? 'Match ALL' : 'Match ANY'}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddFilter}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={14} /> Add Filter
                      </button>
                    </div>

                    {filters.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        No filters applied — includes all matching records.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filters.map((filter) => {
                          const fieldMeta = activeFilterFields.find((f: any) => f.id === filter.fieldId);
                          const fieldChoices: string[] = Array.isArray(fieldMeta?.options)
                            ? fieldMeta.options.map((o: any) => (typeof o === 'string' ? o : o.label || o.value))
                            : Array.isArray(fieldMeta?.choices)
                              ? fieldMeta.choices.map((o: any) => (typeof o === 'string' ? o : o.label || o.value))
                              : [];
                          const hideValue = filter.operator === 'is_empty' || filter.operator === 'is_not_empty';

                          return (
                            <div key={filter.id} className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
                              <select
                                value={filter.fieldId}
                                onChange={(e) => handleUpdateFilter(filter.id, { fieldId: e.target.value })}
                                className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 max-w-[200px]"
                              >
                                {activeFilterFields.map((f: any) => (
                                  <option key={f.id} value={f.id}>{f.label || f.name}</option>
                                ))}
                              </select>

                              <select
                                value={filter.operator}
                                onChange={(e) => handleUpdateFilter(filter.id, { operator: e.target.value as any })}
                                className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                              >
                                <option value="equals">equals</option>
                                <option value="not_equals">does not equal</option>
                                <option value="in">is one of (comma-separated)</option>
                                <option value="contains">contains</option>
                                <option value="greater_than">is greater than</option>
                                <option value="less_than">is less than</option>
                                <option value="is_empty">is empty</option>
                                <option value="is_not_empty">is not empty</option>
                              </select>

                              {!hideValue && (
                                fieldChoices.length > 0 && filter.operator !== 'in' ? (
                                  <select
                                    value={filter.value}
                                    onChange={(e) => handleUpdateFilter(filter.id, { value: e.target.value })}
                                    className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
                                  >
                                    <option value="">Select value...</option>
                                    {fieldChoices.map((c) => (
                                      <option key={c} value={c}>{c}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={filter.value}
                                    onChange={(e) => handleUpdateFilter(filter.id, { value: e.target.value })}
                                    placeholder={filter.operator === 'in' ? 'Value A, Value B' : 'Value...'}
                                    className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                                  />
                                )
                              )}

                              <button
                                type="button"
                                onClick={() => handleRemoveFilter(filter.id)}
                                className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer"
                                title="Remove filter"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* DIMENSION BREAKDOWNS (Group-By Slices) */}
                {(sourceType === 'module_record' || sourceType === 'service_desk') && activeFilterFields.length > 0 && (
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 space-y-2.5">
                    <div>
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <BarChart3 size={13} className="text-indigo-500" />
                        Allowed Breakdown Dimensions
                      </label>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Let users and AI slice this metric by fields like Status, Region, or Owner in drill-downs.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeFilterFields.slice(0, 14).map((f: any) => {
                        const active = breakdownDimensions.includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleBreakdownDimension(f.id)}
                            className={cn(
                              'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer',
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:border-indigo-400'
                            )}
                          >
                            {f.label || f.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: TARGETS & STATUS RULES */}
            {activeTab === 'targets' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Goal Type</label>
                    <div className="inline-flex items-center bg-zinc-200/70 dark:bg-zinc-800 p-0.5 rounded-lg text-[11px] font-medium">
                      {[
                        { id: 'static', label: 'Fixed Goal' },
                        { id: 'dynamic_kpi', label: 'Another Metric' },
                        { id: 'monthly_budget', label: 'Monthly Targets' }
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setTargetMode(m.id as any)}
                          className={cn(
                            'px-2.5 py-1 rounded-md transition-colors cursor-pointer',
                            targetMode === m.id
                              ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {targetMode === 'static' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Goal Value</label>
                        <input
                          type="number"
                          value={targetValue ?? ''}
                          onChange={(e) => setTargetValue(e.target.value === '' ? undefined : Number(e.target.value))}
                          placeholder="e.g. 100000"
                          className={INPUT_CLS}
                        />
                        <span className="text-[11px] text-zinc-500 mt-1 block">
                          Displays a progress bar and % to goal on metric cards.
                        </span>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Good Direction</label>
                        <select value={trendDirection} onChange={(e) => setTrendDirection(e.target.value as any)} className={INPUT_CLS}>
                          <option value="higher_is_better">Higher is better (e.g. Revenue, Conversions)</option>
                          <option value="lower_is_better">Lower is better (e.g. Backlog, Response Time)</option>
                          <option value="neutral">Neutral (Informational only)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {targetMode === 'dynamic_kpi' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Target Metric</label>
                        <select value={dynamicTargetKpiId} onChange={(e) => setDynamicTargetKpiId(e.target.value)} className={INPUT_CLS}>
                          <option value="">Choose a benchmark metric...</option>
                          {availableFormulaMetrics.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Target % of Metric</label>
                        <input
                          type="number"
                          value={dynamicTargetPercent}
                          onChange={(e) => setDynamicTargetPercent(Number(e.target.value) || 100)}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  )}

                  {targetMode === 'monthly_budget' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-zinc-500">Set the target for each calendar month. Aurora automatically applies the current month&apos;s goal.</p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {MONTHS_SHORT.map((mon, idx) => (
                          <div key={mon} className="space-y-1">
                            <label className="text-[10px] font-semibold text-zinc-500 uppercase">{mon}</label>
                            <input
                              type="number"
                              value={monthlyTargets[idx] || ''}
                              onChange={(e) => {
                                const next = [...monthlyTargets];
                                next[idx] = Number(e.target.value) || 0;
                                setMonthlyTargets(next);
                              }}
                              placeholder="0"
                              className={INPUT_CLS}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* STATUS RULES */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">Status Rules</label>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Color-code metric cards and trigger threshold alerts when values cross these bounds.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddThreshold}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-medium flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus size={14} /> Add Rule
                    </button>
                  </div>

                  <div className="space-y-2">
                    {thresholds.map((th, idx) => (
                      <div key={th.id || idx} className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
                        <span className="text-xs text-zinc-500 font-medium">When value is</span>
                        <select
                          value={th.condition}
                          onChange={(e) => handleUpdateThreshold(idx, { condition: e.target.value as any })}
                          className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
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
                          onChange={(e) => handleUpdateThreshold(idx, { value: Number(e.target.value) })}
                          className="w-24 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                        />

                        <span className="text-xs text-zinc-500 font-medium">show</span>
                        <select
                          value={th.color}
                          onChange={(e) => handleUpdateThreshold(idx, { color: e.target.value as any })}
                          className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                        >
                          <option value="emerald">On Track (Green)</option>
                          <option value="amber">Warning (Amber)</option>
                          <option value="rose">Critical (Red)</option>
                          <option value="blue">Info (Blue)</option>
                        </select>

                        <input
                          type="text"
                          value={th.label}
                          onChange={(e) => handleUpdateThreshold(idx, { label: e.target.value })}
                          placeholder="Label (e.g. On Track)"
                          className="flex-1 min-w-[120px] px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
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

            {/* TAB 3: DISPLAY & FORMATTING */}
            {activeTab === 'display' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
                      <option value="Sales">Sales &amp; Revenue</option>
                      <option value="Support">Support &amp; Service</option>
                      <option value="Operations">Operations</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Finance">Finance &amp; Billing</option>
                      <option value="Executive">Executive Overview</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Number Format</label>
                    <select value={format} onChange={(e) => setFormat(e.target.value as any)} className={INPUT_CLS}>
                      <option value="number">Number (1,234)</option>
                      <option value="currency">Currency ($1,234.00)</option>
                      <option value="percentage">Percentage (45.8%)</option>
                      <option value="duration">Duration (4.2h / 15m)</option>
                      <option value="bytes">Data Size (MB / GB)</option>
                    </select>
                  </div>
                </div>

                {format === 'currency' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Currency</label>
                      <select value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} className={INPUT_CLS}>
                        <option value="USD">USD ($)</option>
                        <option value="AUD">AUD (A$)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="GBP">GBP (£)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Decimals</label>
                      <select value={decimalPrecision} onChange={(e) => setDecimalPrecision(Number(e.target.value))} className={INPUT_CLS}>
                        <option value="0">Whole numbers ($1,000)</option>
                        <option value="2">2 decimals ($1,000.00)</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Prefix (Optional)</label>
                    <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="e.g. ~" className={INPUT_CLS} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Suffix (Optional)</label>
                    <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="e.g. / mo" className={INPUT_CLS} />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={compactNotation}
                    onChange={(e) => setCompactNotation(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
                    Shorten large numbers (e.g. 1.2M, 45K)
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain what this metric tracks and how teams should interpret it..."
                    rows={2}
                    className={INPUT_CLS}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Default Card Style</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['standard', 'hero', 'compact', 'minimal', 'strip', 'pill'] as KpiCardVariant[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => { setDefaultVariant(v); setPreviewVariant(v); }}
                        className={cn(
                          'px-2.5 py-2 rounded-lg border text-xs font-semibold capitalize transition-all cursor-pointer',
                          defaultVariant === v
                            ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                            : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40'
                        )}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: GOVERNANCE, ACCESS & ALERTS */}
            {activeTab === 'governance' && (
              <div className="space-y-6 animate-in fade-in duration-150">
                {/* Certification & Sharing */}
                <div className="space-y-3">
                  <label className="flex items-start gap-3 p-3.5 rounded-xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-500/5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={certified}
                      onChange={(e) => setCertified(e.target.checked)}
                      className="mt-0.5 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
                        Certified Metric
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Marks this metric with a verified badge so teams and AI assistants treat it as an official source of truth.
                      </p>
                    </div>
                  </label>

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
                        Allow Public &amp; Portal Sharing
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Allows embedding this metric on public Sites, Client Portals, and external iframes (internal formulas and filters stay hidden).
                      </p>
                    </div>
                  </label>
                </div>

                {/* Owner & Cache */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5 flex items-center gap-1.5">
                      <Users size={12} className="text-zinc-400" /> Owner
                    </label>
                    {workspaceOwners.length > 0 ? (
                      <select
                        value={ownerId || ownerName}
                        onChange={(e) => {
                          const picked = workspaceOwners.find((o) => o.id === e.target.value);
                          if (picked) {
                            setOwnerId(picked.id);
                            setOwnerName(picked.name);
                          } else {
                            setOwnerId('');
                            setOwnerName(e.target.value);
                          }
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="">Unassigned</option>
                        {workspaceOwners.map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Finance Ops, RevOps"
                        className={INPUT_CLS}
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Refresh Cache</label>
                    <select value={cacheTtlSeconds} onChange={(e) => setCacheTtlSeconds(Number(e.target.value))} className={INPUT_CLS}>
                      <option value={15}>Every 15 seconds (Near real-time)</option>
                      <option value={60}>Every 1 minute (Default)</option>
                      <option value={300}>Every 5 minutes</option>
                      <option value={900}>Every 15 minutes</option>
                      <option value={3600}>Every hour</option>
                    </select>
                  </div>
                </div>

                {/* Role-Based Visibility (Role Studio Picker) */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Lock size={13} className="text-indigo-500" /> Who Can View
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      {allowedRoles.length === 0 ? 'Everyone in workspace' : `${allowedRoles.length} role(s) selected`}
                    </span>
                  </div>
                  {permissionGroups.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {permissionGroups.map((g) => {
                        const selected = allowedRoles.includes(g.id) || allowedRoles.includes(g.name);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => toggleAllowedRole(g.name)}
                            className={cn(
                              'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer',
                              selected
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:border-indigo-400'
                            )}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={allowedRoles.join(', ')}
                      onChange={(e) => setAllowedRoles(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                      placeholder="Leave blank for everyone, or enter role names"
                      className={INPUT_CLS}
                    />
                  )}
                </div>

                {/* Linked Automations & Live Tokens */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <AlertTriangle size={13} className="text-amber-500" /> Threshold Alert Automations
                      </h4>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Automations listening for Warning or Critical status transitions on this metric.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!draftMode && (
                        <button
                          type="button"
                          disabled={isCheckingAlerts}
                          onClick={handleRunThresholdCheck}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                        >
                          {isCheckingAlerts ? 'Checking...' : 'Check Now'}
                        </button>
                      )}
                      <a
                        href="/workspace/settings/automations"
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 flex items-center gap-1"
                      >
                        Automations <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>

                  {linkedAutomations.length > 0 ? (
                    <div className="space-y-1.5">
                      {linkedAutomations.map((auto) => (
                        <div key={auto.id} className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800 text-xs">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">{auto.name}</span>
                          <span className={cn(
                            'text-[10px] font-semibold px-2 py-0.5 rounded-full',
                            auto.isActive ? 'bg-emerald-500/10 text-emerald-600' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                          )}>
                            {auto.isActive ? 'Active' : 'Paused'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400">
                      No automations subscribed yet. Create an Automation with the <strong>Metric Threshold Breach</strong> trigger.
                    </p>
                  )}

                  {/* Copyable Live Template Tokens */}
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-500">Live Automation &amp; Email Tokens (click to copy):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        `{{kpi.${effectiveSlug}.formatted}}`,
                        `{{kpi.${effectiveSlug}.value}}`,
                        `{{kpi.${effectiveSlug}.target}}`,
                        `{{kpi.${effectiveSlug}.status}}`
                      ].map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => handleCopyToken(tok)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-[10px] font-mono text-indigo-600 dark:text-indigo-300 cursor-pointer"
                        >
                          {copiedToken === tok ? <Check size={10} /> : <Copy size={10} />}
                          {tok}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Metric Key & Version History */}
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Metric Key (API &amp; Formula ID)</label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder={effectiveSlug}
                      className={cn(INPUT_CLS, 'font-mono text-zinc-600 dark:text-zinc-400')}
                    />
                  </div>

                  {!draftMode && initialKpi?.id && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <History size={13} className="text-indigo-500" /> Version History ({versions.length})
                        </span>
                      </div>
                      {versions.length === 0 ? (
                        <p className="text-[11px] text-zinc-400">Edits to this metric are automatically versioned here for rollback.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {versions.map((v) => (
                            <div key={v.version} className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-[11px]">
                              <div className="min-w-0">
                                <span className="font-semibold text-zinc-800 dark:text-zinc-200">v{v.version}</span>
                                <span className="text-zinc-500 ml-1.5">{v.summary}</span>
                                <span className="text-zinc-400 block text-[10px]">
                                  {v.savedBy} · {new Date(v.savedAt).toLocaleString()}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRollback(v.version)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 cursor-pointer shrink-0"
                              >
                                <RotateCcw size={11} /> Restore
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live Preview & Context Simulator Pane */}
        <div className="w-full lg:w-[400px] bg-zinc-50 dark:bg-zinc-900/70 p-5 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto shrink-0">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={cn('w-2 h-2 rounded-full', previewError ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse')} />
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Live Preview</span>
              </div>
              <button
                type="button"
                onClick={runDraftEvaluation}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Refresh preview"
              >
                <RefreshCw size={14} className={cn(isEvaluating && 'animate-spin text-indigo-500')} />
              </button>
            </div>

            {previewError && (
              <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{previewError}</span>
              </div>
            )}

            {previewResult?.warning && (
              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{previewResult.warning}</span>
              </div>
            )}

            {/* Card Style Switcher + Canonical Preview */}
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/80">
                {(['standard', 'hero', 'compact', 'minimal', 'strip', 'pill'] as KpiCardVariant[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPreviewVariant(v)}
                    className={cn(
                      'px-2 py-1 rounded-lg text-[10px] font-semibold capitalize transition-all cursor-pointer',
                      previewVariant === v
                        ? 'bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className={cn(
                'pt-1',
                (previewVariant === 'pill' || previewVariant === 'strip') && 'flex items-center justify-center py-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-950/40'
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

            {/* Context Simulator */}
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2.5">
              <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 block">Test with Context Override</span>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={simTimeHorizon}
                  onChange={(e) => setSimTimeHorizon(e.target.value as any)}
                  className="px-2 py-1.5 text-[11px] rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                >
                  <option value="">Default Period</option>
                  <option value="today">Today</option>
                  <option value="this_week">This Week</option>
                  <option value="mtd">Month-to-Date</option>
                  <option value="qtd">Quarter-to-Date</option>
                  <option value="ytd">Year-to-Date</option>
                  <option value="trailing_30d">Last 30 Days</option>
                  <option value="all_time">All Time</option>
                </select>
                <input
                  type="text"
                  value={simRecordId}
                  onChange={(e) => setSimRecordId(e.target.value)}
                  placeholder="Record ID (optional)"
                  className="px-2 py-1.5 text-[11px] rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
            </div>

            {/* Historical Snapshots (for saved metrics) */}
            {!draftMode && initialKpi?.id && (
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    Daily Snapshots ({historyPoints.length})
                  </span>
                  <button
                    type="button"
                    disabled={isSnapshotting}
                    onClick={handleRecordSnapshot}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                  >
                    <Camera size={11} /> {isSnapshotting ? 'Saving...' : 'Snapshot Now'}
                  </button>
                </div>
                {historyPoints.length > 0 ? (
                  <div className="flex items-end gap-1 h-14 pt-1">
                    {historyPoints.slice(-14).map((pt, i) => {
                      const max = Math.max(...historyPoints.map((p) => p.value), 1);
                      return (
                        <div
                          key={i}
                          title={`${pt.date}: ${pt.value}`}
                          className="flex-1 rounded-t bg-indigo-500/75"
                          style={{ height: `${Math.max(6, Math.round((pt.value / max) * 44))}px` }}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">Daily snapshots are recorded automatically for active metrics.</p>
                )}
              </div>
            )}

            {/* Breakdown Preview */}
            {!draftMode && initialKpi?.id && breakdownDimensions.length > 0 && (
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">Breakdown</span>
                  <select
                    value={selectedPreviewDimension || breakdownDimensions[0]}
                    onChange={(e) => setSelectedPreviewDimension(e.target.value)}
                    className="px-2 py-0.5 text-[10px] rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                  >
                    {breakdownDimensions.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                {breakdownPreview && breakdownPreview.slices.length > 0 ? (
                  <div className="space-y-1.5">
                    {breakdownPreview.slices.slice(0, 5).map((s) => (
                      <div key={s.key} className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="truncate text-zinc-700 dark:text-zinc-300">{s.label}</span>
                          <span className="font-semibold tabular-nums">{s.formattedValue} ({s.sharePercent}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, s.sharePercent)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">No matching records for this dimension yet.</p>
                )}
              </div>
            )}

            {/* Summary Breakdown */}
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 space-y-2 text-xs">
              <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                <span>Matching Records</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-200 tabular-nums">{previewResult?.matchedRecordCount ?? 0}</span>
              </div>
              <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                <span>Current Value</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">{previewResult?.formattedValue ?? '--'}</span>
              </div>
              <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                <span>Status</span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">{previewResult?.statusLabel || 'Active'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Unified Aurora AI Assistant Drawer */}
        <StudioAICopilotDrawer
          isOpen={isAICopilotOpen}
          onClose={() => setIsAICopilotOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* Drawers & Modals */}
      <DependencyDrawer
        isOpen={isDepsOpen}
        onClose={() => setIsDepsOpen(false)}
        entityName={name}
        entityType="Metric"
        dependencies={dependencyItems}
      />

      {initialKpi?.id && (
        <ShareEmbedModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          entityName={name}
          entityId={effectiveSlug}
          entityType="Metric"
          tenantId={tenantId}
          variant={defaultVariant}
        />
      )}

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
      loaderLabel="Loading Metrics Studio..."
      loaderIcon={Target}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
