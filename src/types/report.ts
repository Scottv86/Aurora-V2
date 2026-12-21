import { GlobalMetricEmbedConfig } from './kpi';

export type ReportWidgetType =
  | 'bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'kpi'
  | 'table'
  | 'global_metric';

export type ReportAggregateType = 'count' | 'sum' | 'avg' | 'min' | 'max';

export type ReportNumberFormat = 'number' | 'currency' | 'percent' | 'compact';

export type ReportSortOrder = 'none' | 'value_desc' | 'value_asc' | 'label_asc' | 'label_desc';

export type ReportDateRangePreset =
  | 'all'
  | '7d'
  | '30d'
  | '90d'
  | 'this_month'
  | 'this_quarter'
  | 'ytd'
  | 'custom';

export interface ReportDateRangeConfig {
  field: string;
  preset: ReportDateRangePreset;
  startDate?: string;
  endDate?: string;
}

export interface ReportWidgetProperties {
  xAxisKey: string;
  yAxisKey: string;
  aggregate: ReportAggregateType;
  color?: string;
  showGridlines?: boolean;
  showLegend?: boolean;
  showTooltip?: boolean;
  showDataLabels?: boolean;
  numberFormat?: ReportNumberFormat;
  currencySymbol?: string;
  sortOrder?: ReportSortOrder;
  topN?: number;
  metricConfig?: GlobalMetricEmbedConfig;
}

export interface ReportWidget {
  id: string;
  type: ReportWidgetType;
  title: string;
  w: number; // 4 (1/3), 6 (1/2), 8 (2/3), 12 (full)
  h?: number;
  x?: number;
  y?: number;
  properties: ReportWidgetProperties;
}

export interface TableRelationship {
  id: string;
  joinTable: string;
  primaryKey: string;
  foreignKey: string;
  type: 'left' | 'inner';
}

export interface CalculatedField {
  id: string;
  name: string;
  formula: string;
}

export interface ReportDataSourceConfig {
  type: 'local' | 'external' | 'saved_query';
  connectorId?: string;
  connectorEndpoint?: string;
  queryId?: string;
  querySql?: string;
  tables: string[];
  relationships?: TableRelationship[];
}

export interface ReportConfig {
  dataSource: ReportDataSourceConfig;
  widgets: ReportWidget[];
  slicers?: string[];
  dateRange?: ReportDateRangeConfig;
  calculatedFields?: CalculatedField[];
  sourceModuleId?: string;
}

export interface Report {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  config: ReportConfig;
  status: 'Draft' | 'Published';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface ReportFieldMeta {
  name: string;
  label: string;
  type: string;
}

export interface ReportWidgetResult {
  data: Array<{ name: string; value: number; count: number }>;
  kpiValue: number;
  rowCount: number;
}

export interface ReportExecutionResult {
  rows: Record<string, any>[];
  totalRows: number;
  filteredRows: number;
  fields: ReportFieldMeta[];
  slicerOptions: Record<string, string[]>;
  widgets: Record<string, ReportWidgetResult>;
  durationMs: number;
  advisories: string[];
}

export interface ReportDependencyItem {
  id: string;
  type: 'site' | 'workspace' | 'module' | 'kpi' | 'report' | 'search' | 'automation' | 'agent';
  name: string;
  location?: string;
  route?: string;
  status?: string;
}
