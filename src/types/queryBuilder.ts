export type ParameterType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'date_range'
  | 'user_id'
  | 'module_record';

export interface QueryParameter {
  id: string;
  name: string;        // e.g. "status", "minAmount"
  label: string;       // e.g. "Order Status"
  type: ParameterType;
  defaultValue?: any;
  required?: boolean;
  description?: string;
}

export type ColumnDisplayType =
  | 'text'
  | 'number'
  | 'currency'
  | 'date'
  | 'badge'
  | 'avatar'
  | 'boolean'
  | 'link'
  | 'json';

export interface QueryColumnConfig {
  name: string;        // Field name returned from SQL or data JSON key
  label: string;       // Custom display label
  type: ColumnDisplayType;
  visible: boolean;
  moduleId?: string;
  moduleName?: string;
  isCustom?: boolean;
  formatOptions?: {
    currencyCode?: string;
    dateFormat?: string;
    badgeColors?: Record<string, string>;
    jsonOptions?: {
      isUnpacked?: boolean;
      unpackedKeys?: string[];
    };
  };
}

export type QueryStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type QueryAuthoringMode = 'visual' | 'sql';

export interface VisualQueryFilter {
  id: string;
  field: string;
  operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'ILIKE' | 'IN' | 'IS NULL' | 'IS NOT NULL';
  value?: string;
  useParameter?: boolean;
  parameterName?: string;
}

export interface VisualQueryAggregation {
  id: string;
  func: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';
  field: string;
  alias?: string;
}

export interface VisualQueryJoin {
  id: string;
  joinType: 'LEFT JOIN' | 'INNER JOIN' | 'RIGHT JOIN';
  sourceType: 'module' | 'table';
  sourceName: string;
  leftField: string;
  rightField: string;
  selectedFields?: string[];
}

export interface VisualQueryConfig {
  sourceType: 'module' | 'table';
  sourceName: string;
  joins?: VisualQueryJoin[];
  selectedFields: string[];
  filters: VisualQueryFilter[];
  filterConjunction: 'AND' | 'OR';
  groupBy: string[];
  aggregations: VisualQueryAggregation[];
  orderByField?: string;
  orderByDirection?: 'ASC' | 'DESC';
  limit?: number;
}

export interface QueryVersionSnapshot {
  id: string;
  versionNumber: number;
  tag: string;
  createdAt: string;
  createdBy?: string;
  sql: string;
  parameters: QueryParameter[];
  columnsConfig: QueryColumnConfig[];
  queryMode?: QueryAuthoringMode;
  visualConfig?: VisualQueryConfig | null;
  status?: QueryStatus;
}

export interface QueryExecutionHistoryItem {
  id: string;
  executedAt: string;
  durationMs: number;
  rowCount: number;
  status: 'success' | 'error';
  actorEmail?: string;
}

export interface SqlSnippet {
  id: string;
  name: string;
  description?: string;
  sql: string;
  tags?: string[];
  updatedAt?: string;
}

export interface SavedQueryEntity {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  description?: string;
  category?: string;
  tags?: string[];
  iconName?: string;
  sql: string;
  parameters: QueryParameter[];
  columnsConfig: QueryColumnConfig[];
  status: QueryStatus;
  cacheTtlSeconds?: number;
  isSearchEnabled?: boolean;
  allowedRoleIds?: string[];
  searchConfig?: {
    queryMode?: QueryAuthoringMode;
    visualConfig?: VisualQueryConfig | null;
    connectorId?: string | null;
    connectorEndpoint?: string | null;
    versions?: QueryVersionSnapshot[];
    executionHistory?: QueryExecutionHistoryItem[];
    lastExecutedAt?: string;
    [key: string]: any;
  };
  lastExecutedAt?: string;
  downstreamUsagesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface QueryExecutionResult {
  rows: any[];
  rowCount: number;
  truncated?: boolean;
  durationMs: number;
  cached?: boolean;
  advisories?: string[];
  columns: Array<{ name: string; type: string }>;
  error?: string | null;
}
