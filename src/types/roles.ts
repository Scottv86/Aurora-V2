export type RoleType = 'SYSTEM' | 'SOLUTION' | 'CUSTOM' | 'PORTAL';
export type RoleStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type RowScope = 'ALL' | 'TEAM' | 'OWNED';
export type FieldVisibility = 'editable' | 'readonly' | 'masked' | 'hidden';
export type AIPolicyDecision = 'ALLOW' | 'DENY' | 'INHERIT';
export type AssignmentScopeType = 'GLOBAL' | 'TEAM' | 'DEPARTMENT' | 'REGION';

export interface FieldPolicyConfig {
  visibility: FieldVisibility;
}

export interface ModulePolicy {
  access: boolean;
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
  export: boolean;
  rowScope: RowScope;
  fields?: Record<string, FieldPolicyConfig>;
}

export interface AssignmentScopeMeta {
  expiresAt?: string | null;
  scopeType?: AssignmentScopeType;
  scopeId?: string | null;
  scopeLabel?: string | null;
}

export interface WorkflowPolicy {
  allowedQueueIds?: string[];
  allowedWorkflowIds?: string[];
  allowedTransitions?: Record<string, string[]>; // workflowId -> transition/node IDs
  allowedConnectorIds?: string[];
  canApprove?: boolean;
  maxApprovalAmount?: number | null;
  assignmentPolicies?: Record<string, AssignmentScopeMeta>; // memberId -> JIT & scope metadata
}

export interface RolePolicy {
  id: string;
  tenantId?: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  type: RoleType;
  status: RoleStatus;
  icon?: string | null;
  color?: string | null;
  capabilities: string[];
  modulePolicies: Record<string, ModulePolicy>;
  workflowPolicies: WorkflowPolicy;
  aiPolicies: Record<string, AIPolicyDecision>;
  parentGroupId?: string | null;
  parentGroup?: { id: string; name: string; color?: string | null } | null;
  solutionId?: string | null;
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface EffectivePolicyTrace {
  sourceRoleId: string;
  sourceRoleName: string;
  inherited: boolean;
}

export interface RoleSimulationResult {
  roleId: string;
  roleName: string;
  roleStatus?: RoleStatus;
  inheritanceChain: Array<{ id: string; name: string }>;
  effectiveCapabilities: Array<{ key: string; sourceRoleId: string; sourceRoleName: string; inherited: boolean }>;
  effectiveModulePolicies: Record<string, ModulePolicy & { sourceRoleName: string; inherited: boolean }>;
  effectiveWorkflowPolicies: WorkflowPolicy;
  effectiveAIPolicies: Record<string, { decision: AIPolicyDecision; sourceRoleName: string; inherited: boolean }>;
}

export interface CapabilityItem {
  key: string;
  label: string;
  description: string;
}

export interface CapabilityCategory {
  id: string;
  category: string;
  wildcardKey: string;
  items: CapabilityItem[];
}

export const PLATFORM_CAPABILITY_CATEGORIES: CapabilityCategory[] = [
  {
    id: 'staff',
    category: 'People & Organisations',
    wildcardKey: 'staff:*',
    items: [
      { key: 'view:staff', label: 'View People Directory', description: 'See staff profiles, teams, and contact details.' },
      { key: 'manage:staff', label: 'Manage People Profiles', description: 'Edit profiles, update job titles, and manage member records.' },
      { key: 'invite:staff', label: 'Invite & Onboard People', description: 'Send workspace invitations and provision new members.' },
      { key: 'decommission:staff', label: 'Offboard People', description: 'Disable accounts and offboard team members.' },
      { key: 'manage:contacts', label: 'Manage External Organisations', description: 'Add and edit external contacts, vendors, and partner organisations.' },
      { key: 'view:payroll', label: 'View Payroll & Compensation', description: 'View sensitive payroll and salary details.' },
      { key: 'manage:payroll', label: 'Manage Payroll & Compensation', description: 'Edit pay rates, payroll runs, and compensation records.' },
    ],
  },
  {
    id: 'teams',
    category: 'Teams & Structure',
    wildcardKey: 'teams:*',
    items: [
      { key: 'view:teams', label: 'View Teams', description: 'Browse organisational structure and team memberships.' },
      { key: 'manage:teams', label: 'Manage Teams', description: 'Create teams, assign managers, and move members between teams.' },
      { key: 'view:positions', label: 'View Positions', description: 'Browse job positions and grade levels.' },
      { key: 'manage:positions', label: 'Manage Positions', description: 'Create and update job position definitions.' },
      { key: 'manage:org', label: 'Manage Organisation Hierarchy', description: 'Edit departments, reporting lines, and business units.' },
    ],
  },
  {
    id: 'platform',
    category: 'Platform & Governance',
    wildcardKey: 'platform:*',
    items: [
      { key: 'view:settings', label: 'View Workspace Settings', description: 'Access settings, Roles Library, and Studio configurations.' },
      { key: 'manage:settings', label: 'Manage Settings & Roles', description: 'Edit branding, Roles, Connectors, and workspace defaults.' },
      { key: 'view:audit_logs', label: 'View Security Audit Logs', description: 'Inspect workspace activity, access changes, and compliance logs.' },
      { key: 'manage:security', label: 'Manage SSO & API Keys', description: 'Configure Single Sign-On, SCIM, and developer API keys.' },
      { key: 'manage:billing', label: 'Manage Billing & Plans', description: 'Manage subscriptions, invoices, and licence seats.' },
    ],
  },
  {
    id: 'data',
    category: 'Modules & Records',
    wildcardKey: 'data:*',
    items: [
      { key: 'manage:modules', label: 'Design Modules & Studios', description: 'Create and edit Modules, Forms, Workflows, and Sites.' },
      { key: 'view:records', label: 'View Records', description: 'General permission to view records across active Modules.' },
      { key: 'create:records', label: 'Create Records', description: 'Add new records across active Modules.' },
      { key: 'edit:records', label: 'Edit Records', description: 'Modify existing records across active Modules.' },
      { key: 'delete:records', label: 'Delete Records', description: 'Permanently delete or archive records.' },
      { key: 'export:records', label: 'Export Records', description: 'Export Module records, searches, and reports to CSV or PDF.' },
    ],
  },
];

export interface AIGovernanceFeatureItem {
  key: string;
  label: string;
  category: 'Assistants & Agents' | 'Studios & Builders' | 'Documents & Knowledge' | 'Operations & Automation';
  description?: string;
}

export const AI_GOVERNANCE_FEATURES: AIGovernanceFeatureItem[] = [
  { key: 'ai:antigravity_agent', label: 'Workspace Assistant', category: 'Assistants & Agents', description: 'Use the Aurora conversational assistant across workspaces.' },
  { key: 'ai:subagent_delegation', label: 'Specialist Sub-Agents', category: 'Assistants & Agents', description: 'Allow the assistant to delegate multi-step tasks to specialist sub-agents.' },
  { key: 'ai:scheduled_tasks', label: 'Scheduled AI Tasks', category: 'Assistants & Agents', description: 'Create and run recurring background AI tasks and briefings.' },
  { key: 'ai:public_portal_chat', label: 'Portal Chat Assistant', category: 'Assistants & Agents', description: 'Interact with AI chat widgets on external Sites and Portals.' },
  { key: 'ai:solution_builder', label: 'Solution Studio AI', category: 'Studios & Builders', description: 'Generate and edit complete multi-module solutions with AI.' },
  { key: 'ai:agent_builder', label: 'Agent Studio AI', category: 'Studios & Builders', description: 'Create, configure, and test autonomous AI agents.' },
  { key: 'ai:form_builder', label: 'Form Studio AI', category: 'Studios & Builders', description: 'Generate form layouts, fields, and conditional logic with AI.' },
  { key: 'ai:page_builder', label: 'Site & Portal AI', category: 'Studios & Builders', description: 'Generate pages, sections, and layouts in Site Studio.' },
  { key: 'ai:connector_architect', label: 'Connector Architect AI', category: 'Studios & Builders', description: 'Design and scaffold API Connectors and integration mappings with AI.' },
  { key: 'ai:brand_kit_generator', label: 'Brand Kit Generator', category: 'Studios & Builders', description: 'Generate colour palettes, typography, and brand themes with AI.' },
  { key: 'ai:formula_assistant', label: 'Formula Assistant', category: 'Studios & Builders', description: 'Write and debug calculated field formulas and rules with AI.' },
  { key: 'ai:report_generator', label: 'Analytics & Reports AI', category: 'Studios & Builders', description: 'Generate charts, KPIs, and natural-language data summaries.' },
  { key: 'ai:record_summary', label: 'Record Summarisation', category: 'Documents & Knowledge', description: 'Generate instant AI briefings and activity summaries on records.' },
  { key: 'ai:document_template', label: 'Document Templates AI', category: 'Documents & Knowledge', description: 'Draft and generate documents from templates using AI.' },
  { key: 'ai:document_ocr', label: 'Document OCR & Extraction', category: 'Documents & Knowledge', description: 'Extract text and structured fields from uploaded PDFs and images.' },
  { key: 'ai:document_copilot', label: 'Document Copilot', category: 'Documents & Knowledge', description: 'Chat with, review, and draft edits inside Universal Documents.' },
  { key: 'ai:document_magic_populate', label: 'Magic Populate', category: 'Documents & Knowledge', description: 'Auto-fill record fields from uploaded documents using AI.' },
  { key: 'ai:document_classification_pii', label: 'PII & Document Classification', category: 'Documents & Knowledge', description: 'Automatically classify document types and detect sensitive PII.' },
  { key: 'ai:document_record_converter', label: 'Document-to-Record Converter', category: 'Documents & Knowledge', description: 'Convert unstructured documents into structured Module records.' },
  { key: 'ai:document_redaction', label: 'PII Redaction', category: 'Documents & Knowledge', description: 'Automatically detect and redact sensitive personal data in documents.' },
  { key: 'ai:document_version_diff', label: 'Document Version Diff', category: 'Documents & Knowledge', description: 'Compare document revisions with AI-highlighted clause changes.' },
  { key: 'ai:document_obligation_extractor', label: 'Obligation Extractor', category: 'Documents & Knowledge', description: 'Extract deadlines, renewals, and contractual obligations from documents.' },
  { key: 'ai:vector_embeddings', label: 'Semantic Search & Embeddings', category: 'Documents & Knowledge', description: 'Index and search knowledge using AI vector embeddings.' },
  { key: 'ai:workflow_actions', label: 'AI Workflow Steps', category: 'Operations & Automation', description: 'Execute AI decision and generation steps inside Workflows and Automations.' },
  { key: 'ai:smart_inbox', label: 'Smart Inbox Triage', category: 'Operations & Automation', description: 'Draft replies, classify threads, and triage incoming messages with AI.' },
  { key: 'ai:workforce_onboarding', label: 'Workforce Onboarding AI', category: 'Operations & Automation', description: 'Assist with onboarding checklists, role recommendations, and staff setup.' },
  { key: 'ai:digital_twin', label: 'Digital Twin Simulation', category: 'Operations & Automation', description: 'Run predictive operational simulations and scenario modelling.' },
];

export interface SodWarning {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  description: string;
}

export function detectSodConflicts(
  effectiveCapabilities: string[],
  workflowPolicies: WorkflowPolicy,
  modulePolicies: Record<string, ModulePolicy>
): SodWarning[] {
  const capSet = new Set(effectiveCapabilities);
  const warnings: SodWarning[] = [];

  if ((capSet.has('manage:payroll') || capSet.has('staff:*')) && workflowPolicies?.canApprove) {
    warnings.push({
      id: 'sod-payroll-approve',
      severity: 'warning',
      title: 'Separation of Duties: Payroll + Approval Authority',
      description: 'This role can both modify payroll records and approve workflow requests. Consider splitting these into separate roles for compliance.',
    });
  }

  if (capSet.has('manage:billing') && (capSet.has('manage:security') || capSet.has('manage:settings'))) {
    warnings.push({
      id: 'sod-billing-security',
      severity: 'warning',
      title: 'Concentrated Admin Privileges: Billing + Security',
      description: 'Combining billing control with security/role administration increases blast radius. Restrict to Executive or Super Admin roles.',
    });
  }

  const hasDeleteAndExport =
    (capSet.has('delete:records') && capSet.has('export:records')) ||
    Object.values(modulePolicies || {}).some((p) => p?.access && p.delete && p.export);
  if (hasDeleteAndExport) {
    warnings.push({
      id: 'sod-delete-export',
      severity: 'info',
      title: 'Data Governance: Delete + Export Enabled',
      description: 'People with this role can both export and permanently delete records. Ensure this aligns with your data retention policy.',
    });
  }

  return warnings;
}

export const DEFAULT_MODULE_POLICY: ModulePolicy = {
  access: true,
  create: true,
  read: true,
  update: true,
  delete: false,
  export: false,
  rowScope: 'ALL',
  fields: {},
};
