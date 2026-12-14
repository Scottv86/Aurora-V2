import {
  GitFork,
  Zap,
  Activity,
  Clock,
  Play,
  CircleDot,
  UserCheck,
  Code2,
} from 'lucide-react';
import { WorkflowNodeType } from '../../../types/platform';
import {
  ACTION_COLOR_CLASSES,
  ActionDefinition,
  getActionCategoriesForScope,
  getActionsForScope,
} from '../../../lib/actionLibrary';

export { ACTION_COLOR_CLASSES };
export type ActionLibraryItem = ActionDefinition;

export const ACTION_CATEGORIES = getActionCategoriesForScope('workflow');
export const ACTION_LIBRARY: ActionLibraryItem[] = getActionsForScope('workflow');

export interface PaletteNodeItem {
  type: WorkflowNodeType;
  icon: any;
  label: string;
  shortLabel: string;
  color: 'indigo' | 'amber' | 'emerald' | 'zinc' | 'rose' | 'violet';
  desc: string;
}

export const STEP_NODE_ITEMS: PaletteNodeItem[] = [
  { type: 'STATUS', icon: Activity, label: 'Stage', shortLabel: 'Stage', color: 'indigo', desc: 'Workflow stage or record status' },
  { type: 'APPROVAL', icon: UserCheck, label: 'Approval', shortLabel: 'Approval', color: 'violet', desc: 'Pause for human approval with SLA & escalation' },
  { type: 'DECISION', icon: GitFork, label: 'Decision', shortLabel: 'Decision', color: 'amber', desc: 'Route flow based on field rules' },
  { type: 'ACTION', icon: Zap, label: 'Action', shortLabel: 'Action', color: 'emerald', desc: 'Run an automated step, AI, or Connector' },
  { type: 'DELAY', icon: Clock, label: 'Wait / SLA', shortLabel: 'Wait / SLA', color: 'zinc', desc: 'Timed pause or SLA deadline' },
  { type: 'CODE_TRANSFORM', icon: Code2, label: 'Transform', shortLabel: 'Transform', color: 'amber', desc: 'Sandboxed JavaScript data transformation' },
  { type: 'END', icon: CircleDot, label: 'End', shortLabel: 'End', color: 'rose', desc: 'Complete the workflow' },
];

export const PALETTE_NODE_ITEMS: PaletteNodeItem[] = [
  { type: 'START', icon: Play, label: 'Trigger', shortLabel: 'Trigger', color: 'indigo', desc: 'Starts the workflow' },
  ...STEP_NODE_ITEMS,
];

export const DEFAULT_NODE_LABELS: Record<WorkflowNodeType, string> = {
  START: 'Trigger',
  STATUS: 'New Stage',
  APPROVAL: 'Approval Gate',
  DECISION: 'Decision',
  ACTION: 'New Action',
  DELAY: 'Wait / SLA',
  CODE_TRANSFORM: 'Data Transform',
  END: 'Complete',
  ZONE: 'Stage Group',
};
