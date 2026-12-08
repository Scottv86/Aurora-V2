import { QueryParameter, QueryColumnConfig, QueryStatus } from './queryBuilder';

export type SearchScopeType = 'SINGLE_MODULE' | 'MULTI_MODULE' | 'PLATFORM';
export type SearchTargetEntity = 'records' | 'files';

export type SearchFilterControlType =
  | 'text'
  | 'user'
  | 'party'
  | 'status'
  | 'date_preset'
  | 'date_range'
  | 'select'
  | 'number_range'
  | 'boolean';

export interface SearchParameterExposed {
  id: string;
  parameterName: string; // matches SQL param e.g. "assigneeId"
  fieldKey: string;      // underlying field e.g. "assigneeId", "status", "claim_amount"
  label: string;         // e.g. "Assigned To"
  controlType: SearchFilterControlType;
  placeholder?: string;
  defaultValue?: any;
  options?: Array<{ label: string; value: string; color?: string }>;
  isMultiSelect?: boolean;
  isLocked?: boolean;     // user cannot modify this constraint
  isRequired?: boolean;
  targetModuleId?: string; // specific module id or 'ALL'
  description?: string;
}

export interface SearchFieldAlias {
  id: string;
  aliasName: string;      // e.g. "reference_number"
  label: string;
  mappings: Array<{ moduleId: string; fieldKey: string }>;
}

export interface SearchSynonymGroup {
  id: string;
  terms: string[];        // e.g. ["PO", "Purchase Order", "Order #"]
}

export interface SearchRankingRule {
  id: string;
  fieldKey: string;       // e.g. "title", "name", "reference_no"
  label?: string;
  weight: number;         // 1 to 5 relevance multiplier
}

export interface SearchUXConfig {
  defaultLayout: 'table' | 'cards' | 'split';
  pageSize: number;
  allowExport: boolean;
  allowPersonalPresets: boolean;
  enableInstantSearch: boolean;
  stickyFooter?: boolean;
  density?: 'compact' | 'default' | 'spacious';
  recordOpenMode?: 'modal' | 'page' | 'split';
  entityTarget?: SearchTargetEntity;
  /** Optional Saved Query ID (from Query Studio) powering this search instead of direct Modules */
  sourceQueryId?: string;
  sourceQueryName?: string;
  exposedControls: SearchParameterExposed[];
  fieldAliases?: SearchFieldAlias[];
  synonyms?: SearchSynonymGroup[];
  rankingRules?: SearchRankingRule[];
  defaultSort?: { key: string; direction: 'asc' | 'desc' };
}

export interface SavedSearchEntity {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  description?: string;
  category?: string;
  tags?: string[];
  iconName?: string;
  isSearchEnabled: boolean;
  scopeType: SearchScopeType;
  targetModuleIds: string[];
  sql: string;
  parameters: QueryParameter[];
  columnsConfig: QueryColumnConfig[];
  searchConfig: SearchUXConfig;
  allowedRoleIds?: string[];
  status: QueryStatus;
  cacheTtlSeconds?: number;
  downstreamUsagesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SearchPresetEntity {
  id: string;
  searchId: string;
  userId?: string | null;
  name: string;
  parameters: Record<string, any>;
  keyword?: string;
  isShared: boolean;
  isDefault?: boolean;
  createdAt?: string;
}

export interface SearchAlertSubscription {
  id: string;
  searchId: string;
  userId?: string | null;
  name: string;
  frequency: 'instant' | 'daily' | 'weekly';
  channel: 'email' | 'in_app' | 'automation';
  notifyEmail?: string;
  automationId?: string;
  parameters: Record<string, any>;
  keyword?: string;
  isActive: boolean;
  lastTriggeredAt?: string | null;
  lastMatchCount?: number | null;
  createdAt?: string;
}

export interface SearchExecutionPayload {
  searchId?: string;
  queryId?: string;
  sourceQueryId?: string;
  sql?: string;
  targetModuleIds?: string[];
  scopeType?: SearchScopeType;
  entityTarget?: SearchTargetEntity;
  fieldAliases?: SearchFieldAlias[];
  synonyms?: SearchSynonymGroup[];
  rankingRules?: SearchRankingRule[];
  aggregateColumns?: Array<{ name: string; label: string; type: 'currency' | 'number' }>;
  parameters: Record<string, any>;
  page?: number;
  pageSize?: number;
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  keyword?: string;
}

export interface SearchExecutionAggregates {
  moduleCounts: Record<string, number>;
  numericAggregates: Record<
    string,
    { label: string; sum: number; avg: number; count: number; isCurrency: boolean }
  >;
}

export interface SearchExecutionResult {
  rows: any[];
  rowCount: number;
  totalCount: number;
  page: number;
  pageSize: number;
  durationMs: number;
  columns: Array<{ name: string; type: string }>;
  aggregates?: SearchExecutionAggregates;
  error?: string | null;
}

export interface SearchDependencyResponse {
  searchId: string;
  searchName: string;
  count: number;
  dependencies: Array<{
    id: string;
    name: string;
    type: string;
    url?: string;
    lastUpdated?: string;
  }>;
}
