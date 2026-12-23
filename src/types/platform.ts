/**
 * Aurora Platform Types
 */
import type { GlobalMetricEmbedConfig } from './kpi';

export type Environment = 'DEV' | 'QA' | 'UAT' | 'PROD';

export type ToastPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

export type ToastStylePreset = 'aurora-glass' | 'minimal-pill' | 'soft-tint' | 'editorial-sharp';

export interface ToastNotificationConfig {
  position?: ToastPosition;
  duration?: number;
  closeButton?: boolean;
  expand?: boolean;
  style?: ToastStylePreset;
  showProgressBar?: boolean;
}

export type ChimeSoundId = 
  | 'aurora' 
  | 'crystal' 
  | 'breeze' 
  | 'pop' 
  | 'ping' 
  | 'zen' 
  | 'celestial' 
  | 'ripple' 
  | 'marimba' 
  | 'apex';

export interface SoundNotificationConfig {
  enabled?: boolean;
  volume?: number;
  defaultChime?: ChimeSoundId;
  toastChime?: ChimeSoundId;
}

export interface NotificationSettings {
  toasts?: ToastNotificationConfig;
  sounds?: SoundNotificationConfig;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: 'STARTER' | 'GROWTH' | 'ENTERPRISE';
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  createdAt: string;
  environments: Environment[];
  currentEnvironment: Environment;
  enabledApps?: string[];
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    faviconUrl?: string;
    useTenantBranding?: boolean;
    aiEnabled?: boolean;
    forceDarkMode?: boolean;
    layout_style?: string;
    show_breadcrumbs?: boolean;
    toastPosition?: ToastPosition;
  };
  localization?: {
    timezone?: string;
    language?: string;
    currency?: string;
    dateFormat?: string;
  };
  metadata?: {
    industry?: string;
    website?: string;
    contactEmail?: string;
    siteTitle?: string;
    metaDescription?: string;
    socialImage?: string;
  };
  workspaceSettings?: {
    defaultModuleVisibility?: 'public' | 'private';
    autoCategorization?: boolean;
    archivingPolicyDays?: number;
    homePageId?: string | null;
    notifications?: NotificationSettings;
    recordsManagement?: any;
    triageAutoDistributionPaused?: boolean;
    formulaSnippets?: any[];
    paymentChannels?: any;
    knowledgeBaseArticles?: any[];
    positionNumbering?: {
      prefix: string;
      padding: number;
      startNumber: number;
    };
    [key: string]: any;
  };
  menuConfig?: any;
}

export interface Capability {
  id: string;
  name: string;
  description: string;
  icon: string;
  suites: Suite[];
}

export interface Suite {
  id: string;
  name: string;
  description: string;
  modules: Module[];
}

export type FieldType = 
  | 'text' | 'longText' | 'textarea' | 'number' | 'checkbox' | 'boolean' | 'currency' | 'email' | 'phone' | 'address' | 'lookup' | 'party' | 'user' | 'multi_user' | 'team_select' | 'position_select' | 'global_list' | 'calculation' | 'ai_summary' | 'date' | 'select' | 'file'
  | 'radio' | 'checkboxGroup' | 'toggle' | 'slider' | 'time' | 'button' | 'buttonGroup' | 'icon' | 'card' | 'richtext' | 'accordion' | 'datatable' | 'stepper' 
  | 'timeline' | 'duallist' | 'treeview' | 'signature' | 'payment' | 'colorpicker' | 'map' | 'html' | 'qr_scanner' | 'canvas' | 'chat' | 'tabs_nested' 
  | 'rating' | 'progress' | 'tag' | 'image' | 'video' | 'audio' | 'heading' | 'divider' | 'spacer' | 'alert' | 'url' | 'fieldGroup' | 'group' | 'repeatableGroup' | 'autonumber' | 'connector' | 'automation' | 'sub_module' | 'rollup' | 'relationship_m2m' | 'booking' | 'booking_slot' | 'placeholder' | 'global_metric'
  | 'document_template' | 'catalog_items' | 'ai_agent' | 'rule_evaluator' | 'approval_panel' | 'saved_query' | 'drive_folder' | 'inbox_thread'
  | 'invoice_ledger' | 'transactions_ledger' | 'inventory_stock' | 'time_tracker' | 'workflow_stage' | 'sla_timer' | 'report_widget' | 'knowledge_base' | 'notes_reminders' | 'relationship_graph';

export interface VisibilityRule {
  id: string;
  type: 'rule' | 'group';
  fieldId?: string;
  fieldType?: 'field' | 'variable';
  operator?: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'is_empty' | 'not_empty';
  value?: any;
  valueType?: 'literal' | 'field' | 'variable';
  logicalOperator?: 'AND' | 'OR';
  rules?: VisibilityRule[];
  action?: 'show' | 'hide';
  isCollapsed?: boolean;
  name?: string;
}

export type FormattingPreset = 'danger' | 'warning' | 'success' | 'info' | 'purple' | 'slate' | 'custom';

export interface FormattingStyle {
  preset?: FormattingPreset;
  textColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  isBold?: boolean;
  isItalic?: boolean;
  isStrikethrough?: boolean;
  badgeLabel?: string;
  iconName?: string;
}

export interface ConditionalFormattingRule {
  id: string;
  name?: string;
  enabled: boolean;
  targetType: 'row' | 'column' | 'field';
  targetId?: string; // column key or field ID (empty or omitted for row-level)
  condition: VisibilityRule;
  style: FormattingStyle;
}

export interface ModuleField {
  id: string;
  name?: string;
  label: string;
  type: FieldType;
  options?: string[];
  required: boolean;
  placeholder?: string;
  helperText?: string;
  tooltip?: string;
  defaultValue?: any;
  calculationLogic?: string;
  calculationTriggers?: string[];
  metricConfig?: GlobalMetricEmbedConfig;
  // Wave 1 Platform Block configs
  bookingConfig?: Record<string, any>;
  automationConfig?: Record<string, any>;
  documentTemplateConfig?: Record<string, any>;
  catalogConfig?: Record<string, any>;
  aiAgentConfig?: Record<string, any>;
  ruleEvaluatorConfig?: Record<string, any>;
  approvalPanelConfig?: Record<string, any>;
  savedQueryConfig?: Record<string, any>;
  driveFolderConfig?: Record<string, any>;
  inboxThreadConfig?: Record<string, any>;
  // Wave 2 Platform Block configs
  invoiceLedgerConfig?: Record<string, any>;
  transactionsLedgerConfig?: Record<string, any>;
  inventoryStockConfig?: Record<string, any>;
  timeTrackerConfig?: Record<string, any>;
  workflowStageConfig?: Record<string, any>;
  slaTimerConfig?: Record<string, any>;
  reportWidgetConfig?: Record<string, any>;
  knowledgeBaseConfig?: Record<string, any>;
  notesRemindersConfig?: Record<string, any>;
  relationshipGraphConfig?: Record<string, any>;
  targetModuleId?: string;
  targetPlatformModuleId?: string;
  globalListId?: string;
  connectorId?: string;
  lookupSource?: 'module_records' | 'global_list' | 'tenant_users' | 'platform' | 'connector';
  platformEntity?: 'users' | 'teams' | 'roles' | 'security_groups' | 'modules' | 'records';
  lookupFilters?: LookupFilter[];
  optionsSource?: 'manual' | 'global_list' | 'platform' | 'module_records' | 'connector';
  fields?: ModuleField[]; // For nested structures like fieldGroup or repeatableGroup
  
  // Lookup enhancements
  lookupDisplayField?: string;
  lookupOutputMappings?: { id: string; sourceFieldId: string; targetFieldId: string }[];
  partyTypeFilter?: 'ALL' | 'PERSON' | 'ORGANIZATION';
  classificationFilter?: string;
  allowInlineCreate?: boolean;
  
  // Layout metadata (Modern Grid)
  colSpan?: number; // 1-12
  startCol?: number; // 1-12
  rowIndex?: number; // 0-indexed
  rowSpan?: number;
  tabId?: string;
  visibilityRule?: VisibilityRule;
  formattingRules?: ConditionalFormattingRule[];
  hidden?: boolean;
  isSensitive?: boolean;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  
  // UI & Component specific
  variant?: string;
  action?: string;
  showIcon?: boolean;
  iconName?: string;
  icon?: any;
  min?: number;
  max?: number;
  step?: number;
  
  // Auto-number settings
  autonumberPrefix?: string;
  autonumberSuffix?: string;
  autonumberStart?: number;
  autonumberDigits?: number;
  
  // Date & Time settings
  dateFormat?: string;
  timeFormat?: '12h' | '24h';
  minuteStep?: number;
  excludeWeekends?: boolean;
  
  // Advanced Defaults
  defaultType?: 'static' | 'today' | 'now' | 'relative' | 'field_copy' | 'start_of_month' | 'end_of_month' | 'rounded_now' | 'start_of_week' | 'end_of_week' | 'start_of_year' | 'end_of_year';
  defaultSourceFieldId?: string;
  defaultOffset?: number;
  defaultOffsetUnit?: 'days' | 'business_days' | 'months' | 'years' | 'minutes' | 'hours';
  defaultRounding?: number; // e.g., 15 for 15-min blocks
  
  // Constraints
  minDateType?: 'static' | 'today' | 'field_value' | 'relative';
  minDateFieldId?: string;
  minDateValue?: string;
  minDateOffset?: number;
  minDateOffsetUnit?: 'days' | 'business_days' | 'months' | 'years' | 'minutes' | 'hours';
  
  maxDateType?: 'static' | 'today' | 'field_value' | 'relative';
  maxDateFieldId?: string;
  maxDateValue?: string;
  maxDateOffset?: number;
  maxDateOffsetUnit?: 'days' | 'business_days' | 'months' | 'years' | 'minutes' | 'hours';

  // View & Table settings
  showInTable?: boolean;
  inlineEdit?: boolean;
  columnWidth?: number;
  optionLayout?: 'vertical' | 'horizontal';
  isCollapsed?: boolean;

  // Calculation formatting
  showAsCurrency?: boolean;
  currencySymbol?: string;

  // Relational & Rollup Configuration
  rollupConfig?: any;
  relationshipConfig?: any;

  // Cross-Builder Integration Mesh
  validationRuleId?: string;
  pdfTemplateId?: string;
}


// Primary module classifications:
// 'REGISTRY' (long-term master entities, objects, accounts)
// 'WORK_ITEM' (short-term transactional lifecycle records, requests, tasks)
// Legacy types ('RECORD', 'LOG', 'FINANCIAL') retained for backward-compatibility
export type ModuleType = 'REGISTRY' | 'WORK_ITEM' | 'RECORD' | 'LOG' | 'FINANCIAL';

export interface LookupFilter {
  id: string;
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'is_empty' | 'not_empty';
  value: any;
}

export interface Tab {
  id: string;
  label: string;
  iconName?: string;
  visibilityRule?: VisibilityRule;
  parentId?: string;
}

export interface ModuleConfig {
  titleFieldId?: string;
  subtitleFieldIds?: string[];
  headerMetrics?: GlobalMetricEmbedConfig[];
  recordHeaderMetrics?: GlobalMetricEmbedConfig[];
  [key: string]: any;
}

export interface Module {
  id: string;
  name: string;
  type: ModuleType;
  description: string;
  icon: any; // Can be a string (Lucide icon name) or a component
  category: string;
  enabled: boolean;
  isCustom?: boolean;
  isGlobal?: boolean;
  isTemplate?: boolean;
  templateId?: string;
  blueprintId?: string;
  dependencies?: string[];
  layout: ModuleField[];
  fields?: ModuleField[]; // Deprecated: use layout instead
  tabs?: Tab[];
  workflow?: Workflow;
  workflows?: Workflow[];

  // Record Key Configuration
  recordKeyPrefix?: string;
  recordKeySuffix?: string;
  nextKeyNumber?: number;

  config?: ModuleConfig;
  connectorMappings?: Record<string, Record<string, string>>;
  forms?: any[];
  interfaceSettings?: any;
  formattingRules?: any;
  schedulingRole?: 'NONE' | 'RESOURCE_POOL' | 'BOOKING_EVENT';
  schedulingConfig?: {
    archetype?: 'APPOINTMENT' | 'RENTAL' | 'FIELD_SERVICE' | 'CAPACITY';
    resourceType?: string;
    startDateFieldId?: string;
    endDateFieldId?: string;
    resourceRefFieldId?: string;
    customerRefFieldId?: string;
    statusFieldId?: string;
    priceFieldId?: string;
    defaultDurationMinutes?: number;
    bufferMinutes?: number;
  };
}


export type WorkflowNodeType =
  | 'STATUS'
  | 'DECISION'
  | 'ACTION'
  | 'DELAY'
  | 'APPROVAL'
  | 'CODE_TRANSFORM'
  | 'START'
  | 'END'
  | 'ZONE';

export interface WorkflowSubstep {
  id: string;
  label: string;
  description?: string;
  required?: boolean;        // Blocks normal advance if not satisfied
  allowOverride?: boolean;   // Whether operators can bypass with reason
}

export interface WorkflowEscalationTier {
  id: string;
  afterHours: number;
  action: 'notify' | 'escalate' | 'auto_reject' | 'auto_approve';
  targetUserOrRole?: string;
  message?: string;
}

export interface WorkflowConditionRule {
  field: string;
  operator: '==' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'startsWith' | 'isEmpty' | 'isNotEmpty';
  value?: string;
}

export interface WorkflowVersionSnapshot {
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  notes?: string;
  publishedAt: string;
  publishedBy?: string;
}

export type SubstepStatus = 'pending' | 'completed' | 'waived';

export interface SubstepProgressItem {
  status: SubstepStatus;
  updatedBy?: string;
  updatedAt?: string;
  note?: string; // Reason if waived or bypassed
}

export type RecordSubstepProgress = Record<string, Record<string, SubstepProgressItem>>;

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  name: string;
  config?: Record<string, any>;
  position?: { x: number; y: number }; // Visual positioning
  stageOrder?: number;
  isStage?: boolean;
  stageDescription?: string;
  substeps?: WorkflowSubstep[];
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  condition?: string; // Aurora expression syntax
  conditionMode?: 'visual' | 'expression';
  conditionRules?: WorkflowConditionRule[];
  conditionCombinator?: 'AND' | 'OR';
  validationRulesetId?: string;
  label?: string;
  isPrimary?: boolean;
  actionButtonLabel?: string;
  buttonVariant?: 'primary' | 'success' | 'destructive' | 'outline';
  requiredFieldIds?: string[];
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  moduleId?: string | null;
  isGlobal?: boolean;
  triggerType?: string;
  version?: number;
  versions?: WorkflowVersionSnapshot[];
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}


export interface GlobalObject {
  id: string;
  type: 'CONTACT' | 'ORG' | 'ADDRESS' | 'NOTE' | 'TASK';
  data: Record<string, any>;
}

export interface BusinessLogic {
  id: string;
  name: string;
  type: 'FORMULA' | 'PROCEDURE' | 'TRIGGER' | 'SCHEDULE';
  expression: string;
  active: boolean;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'STAFF' | 'EXTERNAL' | string;
  licenceType: 'Developer' | 'Standard' | string;
  isSuperAdmin?: boolean;
  tenantId?: string;
  avatarUrl?: string;
  position?: string;
  capabilities?: string[];
  memberId?: string;
  cuid?: string;
}

export type ContentType = 'email' | 'letter' | 'page' | 'message';

export type ContentBlockType = 
  | 'heading'
  | 'text'
  | 'letterhead'
  | 'signature_block'
  | 'table_repeater'
  | 'callout'
  | 'hero_banner'
  | 'grid_2col'
  | 'button'
  | 'divider'
  | 'spacer'
  | 'quote'
  | 'code'
  | 'global_metric'
  | 'image'
  | 'page_break';

export interface ContentBlockStyles {
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  textColor?: string;
  bgColor?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  padding?: string;
  borderRadius?: string;
  borderWidth?: string;
  borderColor?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
}

export type ConditionOperator = 
  | 'equals' 
  | 'not_equals' 
  | 'contains' 
  | 'not_contains' 
  | 'greater_than' 
  | 'less_than' 
  | 'is_empty' 
  | 'is_not_empty';

export interface ContentBlockRule {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface ContentBlockCondition {
  enabled?: boolean;
  conjunction?: 'AND' | 'OR';
  rules?: ContentBlockRule[];
  // Legacy single condition fallback support
  field?: string;
  operator?: ConditionOperator;
  value?: string;
}

export interface ContentBlock {
  id: string;
  type: ContentBlockType;
  data: Record<string, any>;
  styles?: ContentBlockStyles;
  conditions?: ContentBlockCondition;
}

export interface ContentMetadata {
  // Email specific
  subject?: string;
  preheader?: string;
  senderName?: string;
  replyTo?: string;

  // Letter specific
  paperSize?: 'A4' | 'Letter';
  orientation?: 'portrait' | 'landscape';
  showLetterhead?: boolean;

  // Site Page specific
  slug?: string;
  containerWidth?: 'contained' | 'full';
  seoTitle?: string;

  // Message / SMS specific
  channel?: 'sms' | 'push' | 'banner';
  maxChars?: number;
}

export interface DocumentTemplate {
  id: string;
  tenantId: string;
  name: string;
  type?: ContentType;
  description?: string;
  moduleId?: string;
  brandKitId?: string;
  slug?: string;
  folder?: string;
  tags?: string[];
  content: string;
  blocks?: ContentBlock[];
  fontFamily?: string;
  metadata?: ContentMetadata;
  status?: 'Draft' | 'Published' | 'Archived';
  version?: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type ContentItem = DocumentTemplate;

export interface GeneratedDocument {
  id: string;
  tenantId: string;
  templateId: string;
  templateVersion?: number;
  recordId?: string;
  moduleId?: string;
  name: string;
  url?: string;
  status: 'Draft' | 'Generated' | 'Signed' | 'Archived';
  generatedAt: string;
  generatedBy?: string;
  dataSnapshot?: Record<string, any>;
  content?: string;
}
export interface PlanQuota {
  developerSeats: number;
  standardSeats: number;
  price: number;
}

export interface BillingUsage {
  plan: string;
  quota: PlanQuota;
  usage: {
    developer: number;
    standard: number;
  };
}

export interface Invoice {
  id: string;
  date: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Overdue';
  downloadUrl: string;
}

export interface TenantMember {
  id: string;
  userId?: string;
  name: string;
  email: string;
  role: 'Admin' | 'Lead' | 'Standard';
  team: string;
  teamId?: string;
  status: 'Active' | 'Inactive' | 'Pending' | 'Offline';
  isSynthetic: boolean;
  positionId?: string;
  position?: string;
  positionNumber?: string;
  avatarUrl?: string;
  modelType?: string; // For agents
  agentConfig?: any;
  lastActive?: string;
  createdAt: string;
  updatedAt?: string;

  // New Staff Details
  firstName?: string;
  otherName?: string;
  familyName?: string;
  personalEmail?: string;
  homeAddress?: string;
  workArrangements?: string;
  emergencyContact?: string;
  dateOfBirth?: string;
  gender?: string;
  nationality?: string;
  startDate?: string;
  endDate?: string;

  // Workforce Hub Enhancements
  isContractor?: boolean;
  licenceType?: string;
  aiHumour?: number;
  workEmail?: string;
  signature?: string;

  phoneNumbers?: { label: string; number: string }[];
  certifications?: { name: string; issuer: string; dateObtained?: string; expiryDate?: string }[];
  education?: { institution: string; degree: string; fieldOfStudy: string; startDate?: string; endDate?: string }[];
  skills?: { name: string; proficiencyLevel: string }[];
  permissionGroups?: { id: string; name: string; description?: string }[];
  aiOverrides?: Record<string, 'ALLOW' | 'DENY' | 'INHERIT'>;
}

export interface Team {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  agentCount: number;
  avatar?: string;
}

export interface IndustryBlueprint {
  id: string;
  name: string;
  description: string;
  industry: string;
  icon: string;
  config: {
    modules: { templateId: string; category?: string }[];
    lists?: string[];
    connections?: { sourceModule: string; targetModule: string; type: string }[];
  };
  dependencies?: string[];
  createdAt: string;
  updatedAt: string;
}

export type BuilderMode = 'global' | 'in_context' | 'module_embedded';

export type FormUsageType =
  | 'workspace_create'
  | 'workspace_edit'
  | 'action_trigger'
  | 'public_link'
  | 'portal_site';

export interface StandaloneBuilderContext {
  mode: BuilderMode;
  hostType?: 'site' | 'module' | 'workspace' | 'portal' | 'solution';
  hostId?: string;
  parentModuleId?: string;
  onSaveSuccess?: (entityId: string, entityData?: any) => void;
  onCancel?: () => void;
}

export interface FormEntity {
  id: string;
  tenantId: string;
  moduleId?: string;
  moduleName?: string;
  name: string;
  description?: string;
  isGlobal: boolean;
  usage?: FormUsageType;
  isMultistep?: boolean;
  fields?: any[];
  steps?: any[];
  customFields?: ModuleField[];
  settings?: Record<string, any>;
  schema: {
    id?: string;
    name?: string;
    title?: string;
    description?: string;
    usage?: FormUsageType;
    isMultistep?: boolean;
    fields?: any[];
    steps?: any[];
    customFields?: ModuleField[];
    layout?: ModuleField[];
    tabs?: Tab[];
    settings?: Record<string, any>;
  };
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowEntity {
  id: string;
  tenantId: string;
  moduleId?: string;
  moduleName?: string;
  name: string;
  description?: string;
  isGlobal: boolean;
  triggerType: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdAt?: string;
  updatedAt?: string;
}

export interface ValidationRulesetVersion {
  version: number;
  savedAt: string;
  savedBy?: string;
  summary?: string;
  snapshot: {
    name: string;
    description?: string;
    scope: 'GLOBAL' | 'MODULE' | 'FORM';
    moduleId?: string | null;
    status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
    priority?: number;
    stopOnFirstError?: boolean;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    rules: any[];
  };
}

export interface ValidationRulesetEntity {
  id: string;
  tenantId: string;
  moduleId?: string | null;
  moduleName?: string;
  name: string;
  slug?: string | null;
  ruleType?: 'VALIDATION' | 'FUNCTION' | 'SCORING';
  sweepSchedule?: 'off' | 'daily' | 'weekly' | 'monthly';
  description?: string;
  scope: 'GLOBAL' | 'MODULE' | 'FORM';
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  priority?: number;
  stopOnFirstError?: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  version?: number;
  versions?: ValidationRulesetVersion[];
  executionStats?: {
    totalEvaluations?: number;
    totalViolations?: number;
    lastTriggeredAt?: string;
  };
  rules: any[];
  createdAt?: string;
  updatedAt?: string;
}


export interface ConnectorMappingEntity {
  id: string;
  tenantId: string;
  connectorId: string;
  moduleId?: string;
  sourceEntity: string;
  targetEntity: string;
  fieldMappings: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;
}

export type QueueRoutingStrategy = 'MANUAL' | 'ROUND_ROBIN' | 'LEAST_LOADED';

export interface QueueVersionSnapshot {
  version: number;
  savedAt: string;
  savedBy?: string;
  snapshot: Record<string, any>;
}

export interface QueueEntity {
  id: string;
  tenantId: string;
  name: string;
  slug?: string;
  description?: string;
  iconName?: string;
  isGlobal?: boolean;
  isUnifiedQueue?: boolean;
  moduleId?: string;
  moduleName?: string;
  moduleIds?: string[];
  routingStrategy?: QueueRoutingStrategy;
  assignedTeamIds?: string[];
  allowedRoleIds?: string[];
  includeRoutedRecords?: boolean;
  queueConfig?: {
    conditions?: any;
    columns?: string[];
    defaultSort?: { key: string; direction: 'asc' | 'desc' };
    slaMinutes?: number;
    slaWarningPercent?: number;
    actions?: any[];
    formattingRules?: ConditionalFormattingRule[];
    listLayout?: 'table' | 'split' | 'kanban' | 'cards';
    listSettings?: {
      kanbanGroupBy?: 'status' | 'priority' | 'assigneeId' | string;
      cardFields?: string[];
      density?: 'compact' | 'standard' | 'spacious';
    };
    detailViewMode?: 'page' | 'modal' | 'split';
    detailLayoutType?: 'tabs' | 'split' | 'sidebar' | 'process' | 'accordion';
    showKpis?: boolean;
    headerMetrics?: any[];
  };
  version?: number;
  versions?: QueueVersionSnapshot[];
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdAt?: string;
  updatedAt?: string;
}

