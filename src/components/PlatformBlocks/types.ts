import type { ModuleField } from '../../types/platform';

export type Wave1PlatformBlockType =
  | 'booking_slot'
  | 'booking'
  | 'automation'
  | 'document_template'
  | 'catalog_items'
  | 'ai_agent'
  | 'rule_evaluator'
  | 'approval_panel'
  | 'saved_query'
  | 'drive_folder'
  | 'inbox_thread'
  | 'invoice_ledger'
  | 'transactions_ledger'
  | 'inventory_stock'
  | 'time_tracker'
  | 'workflow_stage'
  | 'sla_timer'
  | 'report_widget'
  | 'knowledge_base'
  | 'notes_reminders'
  | 'relationship_graph';

export const WAVE1_PLATFORM_BLOCK_TYPES: ReadonlySet<string> = new Set([
  'booking_slot',
  'booking',
  'automation',
  'document_template',
  'catalog_items',
  'ai_agent',
  'rule_evaluator',
  'approval_panel',
  'saved_query',
  'drive_folder',
  'inbox_thread',
  'invoice_ledger',
  'transactions_ledger',
  'inventory_stock',
  'time_tracker',
  'workflow_stage',
  'sla_timer',
  'report_widget',
  'knowledge_base',
  'notes_reminders',
  'relationship_graph',
]);

export function isWave1PlatformBlock(type?: string | null): type is Wave1PlatformBlockType {
  return Boolean(type && WAVE1_PLATFORM_BLOCK_TYPES.has(type));
}

export interface BookingSlotBlockConfig {
  resourcePoolId?: string;
  archetype?: 'APPOINTMENT' | 'RENTAL' | 'FIELD_SERVICE' | 'CAPACITY';
  durationMinutes?: number;
  allowNotes?: boolean;
  autoConfirm?: boolean;
  customerFieldId?: string;
}

export interface AutomationBlockConfig {
  automationId?: string;
  automationName?: string;
  buttonLabel?: string;
  description?: string;
  variant?: 'primary' | 'secondary' | 'emerald' | 'amber' | 'rose';
  confirmBeforeRun?: boolean;
  confirmMessage?: string;
  showRunHistory?: boolean;
  staticInputs?: Record<string, any>;
}

export interface DocumentTemplateBlockConfig {
  templateId?: string;
  templateName?: string;
  allowTemplateSwitch?: boolean;
  showPreview?: boolean;
  showHistory?: boolean;
  brandKitId?: string;
  defaultFileNamePattern?: string;
}

export interface CatalogLineItem {
  id: string;
  catalogItemId?: string;
  code?: string;
  name: string;
  description?: string;
  type?: string;
  quantity: number;
  unitPrice: number;
  discountPct?: number;
  taxRate?: number;
  lineTotal: number;
}

export interface CatalogItemsBlockConfig {
  mode?: 'line_items' | 'single_picker';
  allowedTypes?: string[];
  currencySymbol?: string;
  defaultTaxRate?: number;
  allowCustomItems?: boolean;
  allowDiscount?: boolean;
  totalTargetFieldId?: string;
  subtotalTargetFieldId?: string;
  taxTargetFieldId?: string;
}

export interface AiAgentBlockConfig {
  agentId?: string;
  agentName?: string;
  promptTemplate?: string;
  buttonLabel?: string;
  allowCustomPrompt?: boolean;
  autoRunOnLoad?: boolean;
  outputTargetFieldId?: string;
  showHistory?: boolean;
}

export interface RuleEvaluatorBlockConfig {
  rulesetId?: string;
  rulesetName?: string;
  autoEvaluate?: boolean;
  showTrace?: boolean;
  showOutputs?: boolean;
  displayMode?: 'card' | 'scorecard' | 'checklist';
  scoreOutputKey?: string;
}

export interface ApprovalPanelBlockConfig {
  categoryFilter?: 'ALL' | 'WORKFLOW' | 'INVOICE' | 'LEAVE' | 'RMA' | 'REQUEST';
  showCompleted?: boolean;
  allowInlineDecide?: boolean;
  requireNotesOnReject?: boolean;
  compactMode?: boolean;
}

export interface SavedQueryBlockConfig {
  queryId?: string;
  queryName?: string;
  paramBindings?: Record<string, string>;
  maxRows?: number;
  autoLoad?: boolean;
  allowExportCsv?: boolean;
  showSearch?: boolean;
  compact?: boolean;
}

export interface DriveFolderBlockConfig {
  folderLabel?: string;
  defaultClassification?: string;
  documentType?: string;
  allowUpload?: boolean;
  allowDelete?: boolean;
  enableAiOcr?: boolean;
  acceptedExtensions?: string;
}

export interface InboxThreadBlockConfig {
  emailFieldId?: string;
  subjectFilter?: string;
  allowCompose?: boolean;
  allowReply?: boolean;
  defaultSubjectPrefix?: string;
  maxThreads?: number;
}

export interface InvoiceLedgerBlockConfig {
  partyFieldId?: string;
  currencySymbol?: string;
  allowCreateInvoice?: boolean;
  allowMarkPaid?: boolean;
  showBills?: boolean;
  defaultAmountFieldId?: string;
}

export interface TransactionsLedgerBlockConfig {
  partyFieldId?: string;
  currencySymbol?: string;
  allowRefund?: boolean;
  maxRows?: number;
}

export interface InventoryStockBlockConfig {
  catalogItemId?: string;
  locationId?: string;
  lowStockThreshold?: number;
  allowAdjust?: boolean;
  showMovements?: boolean;
}

export interface TimeTrackerBlockConfig {
  defaultHourlyRate?: number;
  currencySymbol?: string;
  defaultBillable?: boolean;
  allowLiveTimer?: boolean;
  partyFieldId?: string;
}

export interface WorkflowStageBlockConfig {
  workflowId?: string;
  showSubsteps?: boolean;
  allowTransitions?: boolean;
  compact?: boolean;
}

export interface SlaTimerBlockConfig {
  dueDateFieldId?: string;
  targetHours?: number;
  warningThresholdPct?: number;
  businessHoursOnly?: boolean;
  slaLabel?: string;
}

export interface ReportWidgetBlockConfig {
  reportId?: string;
  reportName?: string;
  heightPx?: number;
  showHeader?: boolean;
  filterFieldId?: string;
}

export interface KnowledgeBaseBlockConfig {
  categoryFilter?: string;
  searchQuery?: string;
  pinnedArticleIds?: string[];
  maxArticles?: number;
  allowSearch?: boolean;
}

export interface NotesRemindersBlockConfig {
  defaultTab?: 'notes' | 'reminders' | 'both';
  allowCreateNote?: boolean;
  allowCreateReminder?: boolean;
  showCompletedReminders?: boolean;
}

export interface RelationshipGraphBlockConfig {
  partyFieldId?: string;
  heightPx?: number;
  showLegend?: boolean;
}

export interface PlatformBlockRuntimeProps {
  field: ModuleField & Record<string, any>;
  value?: any;
  onChange?: (value: any) => void;
  onUpdateField?: (fieldId: string, value: any) => void;
  recordId?: string;
  moduleId?: string;
  moduleName?: string;
  recordData?: Record<string, any>;
  allFields?: Array<{ id: string; label: string; type: string; name?: string }>;
  readonly?: boolean;
  editMode?: boolean;
  tenantId?: string;
}
