import {
  GitFork,
  Zap,
  Activity,
  Clock,
  Play,
  CircleDot,
  Mail,
  MessageSquare,
  RefreshCw,
  FileText,
  Globe,
  Sparkles as SparklesIcon,
  Wand2,
  Bot,
  FilePlus2,
  Bell,
  CreditCard,
  Table,
  Pin,
  CheckCircle2,
} from 'lucide-react';
import { WorkflowNodeType } from '../../../types/platform';

export const ACTION_CATEGORIES = [
  'All',
  'Records & Data',
  'Communication & Notes',
  'Reminders',
  'Documents & Billing',
  'AI & Intelligence',
  'Integrations & Automation',
] as const;

export const ACTION_COLOR_CLASSES: Record<string, string> = {
  indigo: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
  blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
  violet: 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400',
  rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400',
  zinc: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
};

export interface ActionLibraryItem {
  id: string;
  label: string;
  category: (typeof ACTION_CATEGORIES)[number];
  desc: string;
  icon: any;
  color: string;
}

export const ACTION_LIBRARY: ActionLibraryItem[] = [
  // Records & Data
  { id: 'CREATE_RECORD', label: 'Create Record', category: 'Records & Data', desc: 'Create a new record in this or another module with mapped fields.', icon: FilePlus2, color: 'indigo' },
  { id: 'UPDATE', label: 'Update Record', category: 'Records & Data', desc: 'Automatically modify fields on the current record.', icon: RefreshCw, color: 'blue' },
  { id: 'ROUTE_TO_MODULE', label: 'Route to Module', category: 'Records & Data', desc: 'Triage and create a linked workflow record in another module.', icon: GitFork, color: 'indigo' },

  // Communication & Notes
  { id: 'EMAIL', label: 'Send Email', category: 'Communication & Notes', desc: 'Dispatch templated emails via configured SMTP or workspace mailer.', icon: Mail, color: 'indigo' },
  { id: 'NOTIFY', label: 'In-App Notification', category: 'Communication & Notes', desc: 'Broadcast real-time notifications and channel alerts to users.', icon: Bell, color: 'amber' },
  { id: 'SLACK', label: 'Slack / Channel Alert', category: 'Communication & Notes', desc: 'Post updates to a Slack webhook or internal workspace channel.', icon: MessageSquare, color: 'emerald' },
  { id: 'CREATE_NOTE', label: 'Create Record Note', category: 'Communication & Notes', desc: 'Append an automated operational note onto the current record.', icon: FileText, color: 'blue' },
  { id: 'PIN_RECORD_NOTE', label: 'Pin Record Note', category: 'Communication & Notes', desc: 'Create and pin a high-visibility note on the record.', icon: Pin, color: 'amber' },

  // Reminders
  { id: 'CREATE_REMINDER', label: 'Create Reminder', category: 'Reminders', desc: 'Schedule a follow-up reminder with due date and priority.', icon: Clock, color: 'indigo' },
  { id: 'COMPLETE_REMINDER', label: 'Complete Reminder', category: 'Reminders', desc: 'Automatically mark matching record reminders as completed.', icon: CheckCircle2, color: 'emerald' },

  // Documents & Billing
  { id: 'PDF', label: 'Generate PDF', category: 'Documents & Billing', desc: 'Create professional PDF documents from record templates.', icon: FileText, color: 'rose' },
  { id: 'STRIPE_PAYMENT_LINK', label: 'Stripe Payment Link', category: 'Documents & Billing', desc: 'Generate a Stripe checkout payment link and record transaction.', icon: CreditCard, color: 'emerald' },

  // AI & Intelligence
  { id: 'AI_SUMMARIZE', label: 'AI Summarize', category: 'AI & Intelligence', desc: 'Generate intelligent summaries of record fields using Gemini.', icon: SparklesIcon, color: 'amber' },
  { id: 'GEMINI_PROMPT', label: 'Gemini AI Prompt', category: 'AI & Intelligence', desc: 'Run a custom Gemini prompt and write the output to a field.', icon: Wand2, color: 'violet' },
  { id: 'AI_AGENT', label: 'Trigger AI Agent', category: 'AI & Intelligence', desc: 'Hand off the record to an autonomous agent for reasoning.', icon: Bot, color: 'violet' },

  // Integrations & Automation
  { id: 'WEBHOOK', label: 'Outbound Webhook', category: 'Integrations & Automation', desc: 'Push JSON payloads to external systems and REST APIs.', icon: Globe, color: 'zinc' },
  { id: 'GOOGLE_SHEETS_SYNC', label: 'Google Sheets Sync', category: 'Integrations & Automation', desc: 'Append or sync record data into a Google Spreadsheet.', icon: Table, color: 'emerald' },
  { id: 'RUN_AUTOMATION', label: 'Run Automation', category: 'Integrations & Automation', desc: 'Execute a reusable saved automation pipeline.', icon: Play, color: 'indigo' },
];

export interface PaletteNodeItem {
  type: WorkflowNodeType;
  icon: any;
  label: string;
  shortLabel: string;
  color: 'indigo' | 'amber' | 'emerald' | 'zinc' | 'rose';
  desc: string;
}

export const STEP_NODE_ITEMS: PaletteNodeItem[] = [
  { type: 'STATUS', icon: Activity, label: 'State / Stage', shortLabel: 'Stage', color: 'indigo', desc: 'Workflow stage or status' },
  { type: 'DECISION', icon: GitFork, label: 'Decision Gate', shortLabel: 'Decision', color: 'amber', desc: 'Conditional branch split' },
  { type: 'ACTION', icon: Zap, label: 'Action Step', shortLabel: 'Action', color: 'emerald', desc: 'Automated action' },
  { type: 'DELAY', icon: Clock, label: 'Wait / SLA', shortLabel: 'Wait', color: 'zinc', desc: 'Timed pause or SLA deadline' },
  { type: 'END', icon: CircleDot, label: 'Exit Point', shortLabel: 'End', color: 'rose', desc: 'End of workflow' },
];

export const PALETTE_NODE_ITEMS: PaletteNodeItem[] = [
  { type: 'START', icon: Play, label: 'Entry Point', shortLabel: 'Start', color: 'indigo', desc: 'Start of workflow' },
  ...STEP_NODE_ITEMS,
];

export const DEFAULT_NODE_LABELS: Record<WorkflowNodeType, string> = {
  START: 'Trigger Event',
  STATUS: 'New Stage',
  DECISION: 'Decision Gate',
  ACTION: 'New Action',
  DELAY: 'Wait / SLA',
  END: 'End Workflow',
  ZONE: 'Logical Zone',
};
