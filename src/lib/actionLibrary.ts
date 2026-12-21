import {
  GitFork,
  Clock,
  Play,
  Mail,
  MessageSquare,
  RefreshCw,
  FileText,
  FlaskConical,
  Globe,
  Sparkles,
  Wand2,
  Bot,
  FilePlus2,
  Bell,
  CreditCard,
  Table,
  Pin,
  CheckCircle2,
  ArrowRight,
  UserCheck,
  UserPlus,
  UserMinus,
  Route,
  RotateCw,
  Headphones,
  ShieldCheck,
} from 'lucide-react';

export type ActionScope = 'workflow' | 'automation';

export type ActionColor =
  | 'indigo'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'zinc';

export const ACTION_CATEGORIES = [
  'All',
  'Records & Data',
  'Communication & Notes',
  'Reminders',
  'Logic & Flow',
  'Documents & Billing',
  'AI & Intelligence',
  'Integrations & Automation',
  'Service Desk',
] as const;

export type ActionCategory = (typeof ACTION_CATEGORIES)[number];

export const ACTION_COLOR_CLASSES: Record<ActionColor, string> = {
  indigo: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
  blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
  violet: 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400',
  rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400',
  zinc: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
};

export interface ActionDefinition {
  /** Canonical action type ID stored in workflows and automations */
  id: string;
  /** Legacy or alternate IDs accepted for backwards compatibility */
  aliases?: string[];
  label: string;
  category: Exclude<ActionCategory, 'All'>;
  desc: string;
  icon: any;
  color: ActionColor;
  /** Which builders expose this action */
  scopes: ActionScope[];
  /** Default config object when the user adds this action */
  defaultConfig: Record<string, any>;
}

/**
 * Single source of truth for all actions shared across Workflows and Automations.
 * Adding, renaming, or updating an action here automatically updates both builders.
 */
export const SHARED_ACTION_LIBRARY: ActionDefinition[] = [
  // Records & Data
  {
    id: 'CREATE_RECORD',
    label: 'Create Record',
    category: 'Records & Data',
    desc: 'Create a new record in this or another module with mapped fields.',
    icon: FilePlus2,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetModuleId: '', fields: {} },
  },
  {
    id: 'UPDATE_RECORD',
    aliases: ['UPDATE'],
    label: 'Update Record',
    category: 'Records & Data',
    desc: 'Modify fields on the triggering or target record.',
    icon: RefreshCw,
    color: 'blue',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetType: 'TRIGGERING', recordId: '', fields: {} },
  },
  {
    id: 'GET_RECORD',
    label: 'Look Up Record',
    category: 'Records & Data',
    desc: 'Look up a record in any module by field value.',
    icon: ArrowRight,
    color: 'blue',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetModuleId: '', queryField: '', queryValue: '' },
  },
  {
    id: 'SET_ASSIGNEE',
    label: 'Set Assignee',
    category: 'Records & Data',
    desc: 'Assign record ownership to a user, team, or position.',
    icon: UserCheck,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetType: 'TRIGGERING', recordId: '', assignmentType: 'USER', assigneeId: '' },
  },
  {
    id: 'ADD_PARTICIPANT',
    label: 'Add Participant',
    category: 'Records & Data',
    desc: 'Add a collaborator to the record.',
    icon: UserPlus,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetType: 'TRIGGERING', recordId: '', participantId: '' },
  },
  {
    id: 'REMOVE_PARTICIPANT',
    label: 'Remove Participant',
    category: 'Records & Data',
    desc: 'Remove a collaborator from the record.',
    icon: UserMinus,
    color: 'rose',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetType: 'TRIGGERING', recordId: '', participantId: '' },
  },
  {
    id: 'ROUTE_TO_MODULE',
    label: 'Route to Module',
    category: 'Records & Data',
    desc: 'Triage and create a linked workflow record in another module.',
    icon: GitFork,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { targetModuleId: '', fieldMapping: {}, archiveSource: true },
  },

  // Communication & Notes
  {
    id: 'SEND_EMAIL',
    aliases: ['EMAIL'],
    label: 'Send Email',
    category: 'Communication & Notes',
    desc: 'Dispatch templated emails via configured SMTP or workspace mailer.',
    icon: Mail,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { to: '', subject: '', body: '' },
  },
  {
    id: 'SEND_INTERNAL_PING',
    aliases: ['NOTIFY'],
    label: 'In-App Notification',
    category: 'Communication & Notes',
    desc: 'Broadcast real-time notifications and channel alerts to users.',
    icon: Bell,
    color: 'amber',
    scopes: ['workflow', 'automation'],
    defaultConfig: { channel: 'general', message: '' },
  },
  {
    id: 'SLACK',
    label: 'Slack / Channel Alert',
    category: 'Communication & Notes',
    desc: 'Post updates to a Slack webhook or internal workspace channel.',
    icon: MessageSquare,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { channel: '#general', message: '' },
  },
  {
    id: 'CREATE_NOTE',
    label: 'Create Record Note',
    category: 'Communication & Notes',
    desc: 'Append an automated operational note onto the current record.',
    icon: FileText,
    color: 'blue',
    scopes: ['workflow', 'automation'],
    defaultConfig: { title: 'Operational Note', body: '', color: 'zinc', isPinned: false },
  },
  {
    id: 'PIN_RECORD_NOTE',
    label: 'Pin Record Note',
    category: 'Communication & Notes',
    desc: 'Create and pin a high-visibility banner note on the record.',
    icon: Pin,
    color: 'amber',
    scopes: ['workflow', 'automation'],
    defaultConfig: { title: 'Important Alert', body: '', color: 'amber' },
  },

  // Reminders
  {
    id: 'CREATE_REMINDER',
    label: 'Create Reminder',
    category: 'Reminders',
    desc: 'Schedule a follow-up reminder with due date and priority.',
    icon: Clock,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: {
      title: 'Follow up on {{name}}',
      dueOffset: '+3 days at 09:00',
      priority: 'MEDIUM',
      assignedTo: '{{ownerId}}',
      description: '',
    },
  },
  {
    id: 'COMPLETE_REMINDER',
    label: 'Complete Reminder',
    category: 'Reminders',
    desc: 'Automatically mark matching record reminders as completed.',
    icon: CheckCircle2,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { match: 'ALL_ON_RECORD', titleContains: '' },
  },

  // Logic & Flow (Automation pipeline control flow; Workflows use native graph nodes)
  {
    id: 'IF_CONDITION',
    label: 'Condition Branch',
    category: 'Logic & Flow',
    desc: 'Branch execution with If / Else rules.',
    icon: GitFork,
    color: 'amber',
    scopes: ['automation'],
    defaultConfig: { condition: '', thenSteps: [], elseSteps: [] },
  },
  {
    id: 'SWITCH_CASE',
    label: 'Switch Path',
    category: 'Logic & Flow',
    desc: 'Route based on matching field values.',
    icon: Route,
    color: 'amber',
    scopes: ['automation'],
    defaultConfig: { switchValue: '', cases: {}, defaultSteps: [] },
  },
  {
    id: 'LOOP_FOREACH',
    label: 'Loop (For Each)',
    category: 'Logic & Flow',
    desc: 'Iterate over a list of items.',
    icon: RotateCw,
    color: 'zinc',
    scopes: ['automation'],
    defaultConfig: { arrayPath: '', loopSteps: [] },
  },
  {
    id: 'DELAY',
    label: 'Wait / Delay',
    category: 'Logic & Flow',
    desc: 'Pause execution for a set number of seconds.',
    icon: Clock,
    color: 'zinc',
    scopes: ['automation'],
    defaultConfig: { delaySeconds: '5' },
  },

  // Documents & Billing
  {
    id: 'GENERATE_PDF',
    aliases: ['PDF', 'GENERATE_DOC'],
    label: 'Generate PDF',
    category: 'Documents & Billing',
    desc: 'Create professional PDF documents from record templates.',
    icon: FileText,
    color: 'rose',
    scopes: ['workflow', 'automation'],
    defaultConfig: { templateId: '', template: 'Default Invoice' },
  },
  {
    id: 'STRIPE_PAYMENT_LINK',
    label: 'Stripe Payment Link',
    category: 'Documents & Billing',
    desc: 'Generate a Stripe checkout payment link and record transaction.',
    icon: CreditCard,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { amount: 1000, currency: 'AUD', description: '' },
  },

  // AI & Intelligence
  {
    id: 'AI_SUMMARIZE',
    label: 'AI Summarize',
    category: 'AI & Intelligence',
    desc: 'Generate a concise summary of record fields using Aurora AI.',
    icon: Sparkles,
    color: 'amber',
    scopes: ['workflow', 'automation'],
    defaultConfig: { sourceField: '', targetField: '' },
  },
  {
    id: 'GEMINI_PROMPT',
    aliases: ['AI_PROMPT'],
    label: 'AI Prompt',
    category: 'AI & Intelligence',
    desc: 'Run a custom AI prompt and save the response to a record field.',
    icon: Wand2,
    color: 'violet',
    scopes: ['workflow', 'automation'],
    defaultConfig: { prompt: '', targetField: '' },
  },
  {
    id: 'AI_AGENT',
    aliases: ['INVOKE_AGENT'],
    label: 'Run AI Agent',
    category: 'AI & Intelligence',
    desc: 'Delegate work to a configured AI Agent with its instructions and guardrails.',
    icon: Bot,
    color: 'violet',
    scopes: ['workflow', 'automation'],
    defaultConfig: {
      agentId: '',
      task: 'Evaluate record {{id}} and execute required task',
      promptTemplate: 'Evaluate record {{id}} and execute required task',
      outputVariable: 'agent_result',
    },
  },

  // Integrations & Automation
  {
    id: 'CALL_CONNECTOR',
    aliases: ['EXECUTE_CONNECTOR'],
    label: 'Run Connector',
    category: 'Integrations & Automation',
    desc: 'Invoke an installed Connector with vaulted credentials and map outputs back to the record.',
    icon: Globe,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { connectorId: '', actionId: '', payload: {}, outputMappings: {}, outputVariable: '' },
  },
  {
    id: 'WEBHOOK',
    label: 'Outbound Webhook',
    category: 'Integrations & Automation',
    desc: 'Send data to an external system or REST API endpoint.',
    icon: Globe,
    color: 'zinc',
    scopes: ['workflow', 'automation'],
    defaultConfig: { url: '', method: 'POST', headers: {} },
  },
  {
    id: 'GOOGLE_SHEETS_SYNC',
    label: 'Google Sheets Sync',
    category: 'Integrations & Automation',
    desc: 'Append or sync record data into a Google Spreadsheet.',
    icon: Table,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { sheetId: '', range: '', webhookUrl: '' },
  },
  {
    id: 'RUN_AUTOMATION',
    label: 'Run Automation',
    category: 'Integrations & Automation',
    desc: 'Execute a reusable saved automation pipeline.',
    icon: Play,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { automationId: '', inputs: {} },
  },
  {
    id: 'RUN_TEST_SUITE',
    label: 'Run Test Suite',
    category: 'Integrations & Automation',
    desc: 'Trigger an automated Test Studio suite (UI/API/Workflow checks) and capture pass/fail results.',
    icon: FlaskConical,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { suiteId: '', environment: 'QA' },
  },
  {
    id: 'EVALUATE_RULE',
    label: 'Evaluate Rule / Decision Table',
    category: 'Integrations & Automation',
    desc: 'Run a Rules Studio policy or decision table and use its outputs in later steps.',
    icon: ShieldCheck,
    color: 'violet',
    scopes: ['automation'],
    defaultConfig: { validationRulesetId: '' },
  },
  {
    id: 'RUN_SAVED_QUERY',
    label: 'Run Saved Query',
    category: 'Records & Data',
    desc: 'Execute a Saved Query from Query Explorer and store its rows for downstream steps.',
    icon: Table,
    color: 'blue',
    scopes: ['automation'],
    defaultConfig: { savedQueryId: '', maxRows: 100, outputVariable: 'query_rows', parameters: {} },
  },
  {
    id: 'ROUTE_TO_QUEUE',
    label: 'Route to Queue',
    category: 'Records & Data',
    desc: 'Place the record into an operational Queue with optional priority.',
    icon: ArrowRight,
    color: 'amber',
    scopes: ['workflow', 'automation'],
    defaultConfig: { queueId: '', queueName: '', priority: '' },
  },
  {
    id: 'REQUEST_APPROVAL',
    label: 'Request Approval',
    category: 'Records & Data',
    desc: 'Pause the record in the Approvals Hub until approved or rejected.',
    icon: UserCheck,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { title: 'Approval Required', approverRole: '', approverUserId: '', quorumRequired: 1, slaHours: 24 },
  },
  {
    id: 'START_WORKFLOW',
    label: 'Start Workflow',
    category: 'Integrations & Automation',
    desc: 'Start a published Workflow on the triggering record.',
    icon: Play,
    color: 'indigo',
    scopes: ['automation'],
    defaultConfig: { workflowId: '' },
  },
  {
    id: 'TRANSITION_WORKFLOW',
    label: 'Advance Workflow Stage',
    category: 'Integrations & Automation',
    desc: 'Move the triggering record to a specific stage in its active Workflow.',
    icon: ArrowRight,
    color: 'indigo',
    scopes: ['automation'],
    defaultConfig: { workflowId: '', targetStage: '' },
  },

  // Service Desk
  {
    id: 'ALLOCATE_SERVICE_DESK_SESSION',
    label: 'Allocate Service Desk',
    category: 'Service Desk',
    desc: 'Route chat or call session to an AI or human agent.',
    icon: Headphones,
    color: 'indigo',
    scopes: ['workflow', 'automation'],
    defaultConfig: { sessionId: '', ownerType: 'AI_AGENT', ownerId: '', ownerName: '' },
  },
  {
    id: 'SEND_SERVICE_DESK_MESSAGE',
    label: 'Service Desk Reply',
    category: 'Service Desk',
    desc: 'Send an automated Service Desk message to a session.',
    icon: MessageSquare,
    color: 'emerald',
    scopes: ['workflow', 'automation'],
    defaultConfig: { sessionId: '', message: '', senderType: 'SYSTEM', senderName: 'Aurora Automation' },
  },
];

// Build fast lookup maps for canonical IDs and legacy aliases
const ACTION_BY_ID = new Map<string, ActionDefinition>();
for (const def of SHARED_ACTION_LIBRARY) {
  ACTION_BY_ID.set(def.id, def);
  if (def.aliases) {
    for (const alias of def.aliases) {
      ACTION_BY_ID.set(alias, def);
    }
  }
}

/**
 * Resolves an action definition by its canonical ID or any legacy alias.
 */
export function resolveActionDefinition(actionType?: string): ActionDefinition | undefined {
  if (!actionType) return undefined;
  return ACTION_BY_ID.get(actionType);
}

/**
 * Normalizes legacy action type aliases (e.g., EMAIL -> SEND_EMAIL, UPDATE -> UPDATE_RECORD)
 * to their canonical shared ID.
 */
export function normalizeActionType(actionType: string): string {
  return ACTION_BY_ID.get(actionType)?.id || actionType;
}

/**
 * Returns all actions available for a given builder scope ('workflow' or 'automation').
 */
export function getActionsForScope(scope: ActionScope): ActionDefinition[] {
  return SHARED_ACTION_LIBRARY.filter((a) => a.scopes.includes(scope));
}

/**
 * Returns the category list (prefixed with 'All') containing only categories
 * that have at least one action in the requested scope.
 */
export function getActionCategoriesForScope(scope: ActionScope): ActionCategory[] {
  const scopeActions = getActionsForScope(scope);
  const used = new Set(scopeActions.map((a) => a.category));
  return ACTION_CATEGORIES.filter((cat) => cat === 'All' || used.has(cat));
}

/**
 * Returns a fresh deep-cloned default config for the given action type or alias.
 */
export function getActionDefaultConfig(actionType: string): Record<string, any> {
  const def = resolveActionDefinition(actionType);
  if (!def) return {};
  return JSON.parse(JSON.stringify(def.defaultConfig));
}

/**
 * Returns a concise human-readable summary of a configured action for graph nodes or step cards.
 */
export function getActionSummary(
  actionType?: string,
  config: Record<string, any> = {}
): { text: string; needsConfig?: boolean } {
  if (!actionType) {
    return { text: 'Select an action to configure', needsConfig: true };
  }

  const canonical = normalizeActionType(actionType);
  const meta = resolveActionDefinition(actionType);

  switch (canonical) {
    case 'SEND_EMAIL':
      return {
        text: config.to ? `To: ${config.to}` : 'Configure recipient & subject',
        needsConfig: !config.to,
      };
    case 'SLACK':
      return {
        text: config.channel ? `Channel: ${config.channel}` : 'Configure Slack channel',
        needsConfig: !config.channel,
      };
    case 'UPDATE_RECORD': {
      const count = Object.keys(config.fields || {}).length;
      return {
        text: count > 0 ? `Updates ${count} field${count === 1 ? '' : 's'}` : 'Add field updates',
        needsConfig: count === 0,
      };
    }
    case 'CALL_CONNECTOR':
      return {
        text: config.connectorName || config.connectorId ? `Connector: ${config.connectorName || config.connectorId}` : 'Select an active connector',
        needsConfig: !config.connectorId,
      };
    case 'WEBHOOK':
      return {
        text: config.url ? `${config.method || 'POST'} ${config.url}` : 'Configure webhook URL',
        needsConfig: !config.url,
      };
    case 'AI_AGENT':
      return {
        text: config.agentName ? `Agent: ${config.agentName}` : 'Assign autonomous agent',
      };
    case 'SEND_INTERNAL_PING':
      return {
        text: config.channel ? `Notify #${config.channel}` : 'Configure notification message',
      };
    case 'CREATE_REMINDER':
      return {
        text: config.title || 'Configure reminder details',
      };
    case 'SET_ASSIGNEE':
      return {
        text:
          config.assignmentType === 'TEAM'
            ? 'Assign to team (round-robin)'
            : config.assignmentType === 'POSITION'
              ? 'Assign to position (round-robin)'
              : config.assigneeId
                ? `Assign to ${config.assigneeId}`
                : 'Configure assignee',
        needsConfig: !config.assigneeId && !config.teamId && !config.positionId,
      };
    case 'RUN_TEST_SUITE':
      return {
        text: config.suiteId ? `Test Suite (${config.environment || 'QA'})` : 'Select a Test Suite',
        needsConfig: !config.suiteId,
      };
    default:
      return { text: meta?.desc || actionType };
  }
}
