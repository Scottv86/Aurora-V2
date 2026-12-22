export type EntityDomain =
  | 'module_record'       // Dynamic Module Record
  | 'directory_person'    // People Directory (Individual)
  | 'directory_org'       // Organization Directory (Company)
  | 'workforce_member'    // Tenant Member / Employee
  | 'workforce_team'      // Team / Department
  | 'workforce_position'  // Org Chart Position
  | 'triage_submission'   // Inbound Triage Submission
  | 'approval_item'       // Pending Approval Request
  | 'service_ticket'      // Support Ticket / Live Chat Session
  | 'document'            // Docs App Document / Drive File
  | 'financial_invoice'   // Invoice / Bill / Credit Note
  | 'builder_module'      // Studio Module Definition
  | 'module_builder'      // Module Studio Editor
  | 'workflow_builder'    // Workflow Studio Editor
  | 'form_builder'        // Form Studio Editor
  | 'automation_builder'  // Automations Studio Editor
  | 'test_studio'         // Test Studio & QA Hub
  | 'brand_studio'        // Brand Studio Editor
  | 'list_studio'         // Lists Studio Editor
  | 'query'               // Queries Studio Editor
  | 'menu'                // Menu Studio Editor
  | 'report_studio'       // Report Studio Editor
  | 'agent_studio'        // Agent Studio Editor
  | 'integration'         // Integrations / Connector Studio Editor
  | 'content'             // Content / Composer Template Studio
  | 'page'                // Workspace Page Builder Studio
  | 'builder_page'        // Workspace Page Definition (legacy alias)
  | 'role_builder'        // Role & Security Studio Editor
  | 'validation_rule'     // Rules & Validation Studio Editor
  | 'site_builder'        // Site & Portal Builder Studio
  | 'queue_builder'       // Queue Studio Editor
  | 'search_studio'       // Search Studio Editor
  | 'metric';             // KPI & Metric Studio Editor

export const STUDIO_ENTITY_DOMAINS: ReadonlySet<string> = new Set<EntityDomain>([
  'builder_module',
  'module_builder',
  'workflow_builder',
  'form_builder',
  'automation_builder',
  'test_studio',
  'brand_studio',
  'list_studio',
  'query',
  'menu',
  'report_studio',
  'agent_studio',
  'integration',
  'content',
  'page',
  'builder_page',
  'role_builder',
  'validation_rule',
  'site_builder',
  'queue_builder',
  'search_studio',
  'metric',
]);

export const isStudioDomain = (domain?: string | null): boolean =>
  Boolean(domain && STUDIO_ENTITY_DOMAINS.has(domain));

export interface ActiveEntityContext {
  domain: EntityDomain;
  id: string;
  recordKey?: string;
  title: string;
  subtitle?: string;
  status?: string;
  slaStatus?: string;
  activeTab?: string;              // e.g. 'overview' | 'workflow' | 'activity' | 'notes' | 'files'
  isEditing?: boolean;
  module?: {
    id: string;
    name: string;
    slug?: string;
  };
  keyAttributes: Record<string, string | number | boolean | null>;
  relatedCounts?: {
    activities?: number;
    notes?: number;
    tasks?: number;
    documents?: number;
    relationships?: number;
  };
  rawUrl?: string;
  timestamp?: string;
}

export interface RegisterEntityOptions {
  priority?: number; // 30 = Modal, 20 = Split / Inspector, 10 = Page View
  enabled?: boolean;
}
