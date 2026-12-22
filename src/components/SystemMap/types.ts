export type SystemMapZone = 'external_in' | 'internal' | 'external_out';
export type SystemMapBand = 'data' | 'logic' | 'experience' | 'inbound' | 'outbound';

export type SystemMapCategory =
  | 'site'
  | 'form'
  | 'mailbox'
  | 'api_inbound'
  | 'module'
  | 'global_list'
  | 'validation_rule'
  | 'page'
  | 'queue'
  | 'report'
  | 'kpi'
  | 'document_template'
  | 'automation'
  | 'workflow'
  | 'agent'
  | 'scheduled_job'
  | 'connector'
  | 'webhook'
  | 'payment'
  | 'ai_provider'
  | 'external_manual';

export type SystemMapNodeStatus = 'active' | 'inactive' | 'warning' | 'error';
export type SystemMapViewMode = 'architecture' | 'erd';

export type SystemMapPresetId = 'full' | 'external_flow' | 'automations_ai' | 'data_governance';

export interface SystemMapEntityNode {
  id: string;
  entityId: string;
  zone: SystemMapZone;
  band: SystemMapBand;
  category: SystemMapCategory;
  label: string;
  subtitle: string;
  description?: string;
  status: SystemMapNodeStatus;
  healthNote?: string;
  badge?: string;
  editorRoute?: string;
  meta?: Record<string, any>;
  /** Set when this node is a smart-stacked group representing multiple items of the same category */
  isStack?: boolean;
  stackedCount?: number;
  stackedCategory?: SystemMapCategory;
}

export interface SystemMapEdgeData {
  id: string;
  source: string;
  target: string;
  kind: 'data_link' | 'trigger' | 'intake' | 'sync' | 'outbound' | 'ai' | 'experience' | 'governance';
  label: string;
  plainLabel: string;
  animated?: boolean;
}

export interface SystemMapPayload {
  tenantId: string;
  generatedAt: string;
  nodes: SystemMapEntityNode[];
  edges: SystemMapEdgeData[];
  summary: {
    internalCount: number;
    externalInCount: number;
    externalOutCount: number;
    connectionCount: number;
    attentionCount: number;
  };
}
