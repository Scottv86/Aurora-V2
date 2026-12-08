export type KpiSourceType = 'module_record' | 'service_desk' | 'saved_query' | 'formula' | 'system';

export type KpiAggregationType = 
  | 'count' 
  | 'sum' 
  | 'avg' 
  | 'min' 
  | 'max' 
  | 'median' 
  | 'percentage' 
  | 'formula';

export type KpiFormatType = 'number' | 'currency' | 'percentage' | 'duration' | 'bytes';

export type KpiTrendDirection = 'higher_is_better' | 'lower_is_better' | 'neutral';

export type KpiTimeHorizon = 
  | 'today' 
  | 'this_week' 
  | 'mtd' 
  | 'qtd' 
  | 'ytd' 
  | 'trailing_30d' 
  | 'all_time' 
  | 'custom';

export interface KpiFilterCondition {
  id: string;
  fieldId: string;
  operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains' | 'is_empty' | 'is_not_empty' | 'in';
  value: any;
}

export interface KpiThresholdRule {
  id?: string;
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq';
  value: number;
  color: 'emerald' | 'rose' | 'amber' | 'blue' | 'zinc';
  label: string;
  severity?: 'good' | 'warning' | 'critical' | 'neutral';
}

export type KpiCardVariant = 'standard' | 'compact' | 'minimal' | 'hero' | 'strip' | 'pill';

export type KpiEmbedErrorCode = 'NOT_FOUND' | 'ARCHIVED' | 'FORBIDDEN' | 'EVALUATION_ERROR';

export interface KpiFormatOptions {
  currencyCode?: string; // 'USD', 'AUD', 'EUR', 'GBP'
  decimalPrecision?: number;
  prefix?: string;
  suffix?: string;
  useGrouping?: boolean; // 1,000s separators
  compactNotation?: boolean; // 1.2M, 34K
  defaultVariant?: KpiCardVariant;
  allowExternalEmbed?: boolean;
  certified?: boolean;
  ownerName?: string;
  ownerId?: string;
  allowedRoles?: string[];
  breakdownDimensions?: string[];
  snapshotHistory?: KpiSparklinePoint[];
  versionHistory?: KpiVersionEntry[];
  lastThresholdState?: string;
  lastBreachAlertAt?: string;
}

export interface KpiVersionEntry {
  version: number;
  savedAt: string;
  savedBy: string;
  summary: string;
  snapshot: Partial<KpiDefinition>;
}

export interface KpiBreakdownSlice {
  key: string;
  label: string;
  value: number;
  formattedValue: string;
  count: number;
  sharePercent: number;
}

export interface KpiBreakdownResponse {
  kpiId: string;
  dimensionFieldId: string;
  total: number;
  slices: KpiBreakdownSlice[];
}

export interface KpiScorecardCheckIn {
  id: string;
  status: 'on_track' | 'at_risk' | 'behind' | 'completed';
  note: string;
  authorName: string;
  createdAt: string;
}

export interface KpiScorecardItem {
  id: string;
  kpiId: string;
  parentItemId?: string | null;
  weight?: number;
  ownerName?: string;
  milestoneNote?: string;
  checkIns?: KpiScorecardCheckIn[];
}

export interface KpiScorecard {
  id: string;
  name: string;
  description?: string;
  ownerName?: string;
  ownerId?: string;
  items: KpiScorecardItem[];
  createdAt: string;
  updatedAt: string;
}

export interface KpiLinkedAutomation {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  triggers?: any[];
  actions?: any[];
  updatedAt?: string;
}

export interface KpiEvaluationContext {
  recordId?: string;
  moduleId?: string;
  userId?: string;
  portalAccountId?: string;
  linkFieldId?: string;
  timeHorizonOverride?: KpiTimeHorizon;
  extraFilters?: KpiFilterCondition[];
}

export interface GlobalMetricContextBinding {
  mode: 'global' | 'current_record' | 'current_user' | 'portal_account';
  /** Field on the metric's target module that links to the current record (e.g. 'accountId', 'parentId') */
  linkFieldId?: string;
  /** Optional time horizon override (e.g. bound to a Page date filter) */
  timeHorizonOverride?: KpiTimeHorizon;
  /** Optional static extra filters scoped to this embed */
  extraFilters?: KpiFilterCondition[];
}

export interface GlobalMetricEmbedConfig {
  kpiId: string;
  variant?: KpiCardVariant;
  titleOverride?: string;
  showSparkline?: boolean;
  showTargetBar?: boolean;
  showTrend?: boolean;
  showRefresh?: boolean;
  interactive?: boolean;
  contextBinding?: GlobalMetricContextBinding;
}

export interface KpiBatchEvaluateItem {
  key: string;
  kpiId: string;
  context?: KpiEvaluationContext;
  forceRefresh?: boolean;
}

export interface KpiBatchEvaluateResponse {
  definitions: Record<string, KpiDefinition>;
  results: Record<string, KpiEvaluationResult>;
  errors: Record<string, { code: KpiEmbedErrorCode; message: string }>;
}

export interface KpiUsageReference {
  surface: 'module_block' | 'module_ribbon' | 'record_header' | 'page_widget' | 'queue_ribbon' | 'report' | 'content_block' | 'site_portal' | 'formula_kpi' | 'automation';
  entityId: string;
  entityName: string;
  route?: string;
  locationLabel?: string;
}

export interface KpiSourceConfig {
  // For module_record source
  moduleId?: string;
  moduleSlug?: string;
  aggregateField?: string;
  aggregateType?: KpiAggregationType;
  dateField?: string; // field to slice time horizons (e.g. 'createdAt', 'closeDate')
  filters?: KpiFilterCondition[];
  filterLogic?: 'AND' | 'OR';
  
  // For saved_query source
  savedQueryId?: string;
  valueColumn?: string;
  comparisonValueColumn?: string;

  // For multi-metric formula source
  formulaExpression?: string; // e.g. "kpi_won_deals / kpi_total_leads * 100"
  metricDependencies?: string[]; // IDs or slugs of other KPI definitions
}

export interface KpiDefinition {
  id: string;
  tenantId: string;
  workspaceId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  tags: string[];
  iconName?: string | null;
  sourceType: KpiSourceType;
  sourceConfig: KpiSourceConfig;
  formula?: string | null;
  format: KpiFormatType;
  formatOptions?: KpiFormatOptions | null;
  trendDirection: KpiTrendDirection;
  targetValue?: number | null;
  targetConfig?: {
    type?: 'static' | 'dynamic_kpi' | 'monthly_budget';
    dynamicKpiId?: string;
    targetPercent?: number;
    monthlyTargets?: number[];
  } | null;
  thresholds: KpiThresholdRule[];
  timeHorizon: KpiTimeHorizon;
  isGlobal: boolean;
  allowExternalEmbed?: boolean;
  defaultVariant?: KpiCardVariant;
  certified?: boolean;
  ownerName?: string;
  ownerId?: string;
  allowedRoles?: string[];
  breakdownDimensions?: string[];
  versionCount?: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  cacheTtlSeconds: number;
  downstreamUsagesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface KpiSparklinePoint {
  date: string;
  value: number;
}

export interface KpiEvaluationResult {
  kpiId: string;
  value: number;
  formattedValue: string;
  previousValue?: number;
  changePercent?: number; // e.g. +14.2% vs previous period
  trend: 'up' | 'down' | 'neutral';
  targetValue?: number;
  targetProgressPercent?: number; // e.g. 85.5% of target achieved
  statusColor: 'emerald' | 'rose' | 'amber' | 'blue' | 'zinc';
  statusLabel?: string;
  sparklineData?: KpiSparklinePoint[];
  matchedRecordCount?: number;
  drillDownFilters?: KpiFilterCondition[];
  warning?: string;
  paceProjection?: {
    projectedValue: number;
    projectedFormatted: string;
    projectedTargetPercent: number;
    paceStatus: 'on_pace' | 'slightly_behind' | 'off_pace';
    label: string;
  };
  anomaly?: {
    direction: 'spike' | 'drop';
    zScore: number;
    baselineMean: number;
    label: string;
  };
  evaluatedAt: string;
  cached?: boolean;
}

export interface KpiRibbonItem {
  id: string;
  kpiId?: string;
  label: string;
  iconName?: string;
  color?: string;
  filterKey?: string;
  filterValue?: any;
  customCountQuery?: any;
}
