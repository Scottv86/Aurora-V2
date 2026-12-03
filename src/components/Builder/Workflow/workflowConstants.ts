import {
  GitFork,
  Zap,
  Activity,
  Clock,
  Play,
  CircleDot,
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
