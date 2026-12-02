import { Handle, Position } from '@xyflow/react';
import {
  Trash2,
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
  Bot,
  Layers,
  FilePlus2,
  Bell,
  CheckCircle2,
  Wand2,
  CreditCard,
  Table,
  Pin,
  Plus,
  AlertCircle,
  GripVertical,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { WorkflowNodeType, WorkflowSubstep } from '../../../types/platform';
import { ACTION_LIBRARY } from './workflowConstants';

const iconMap: Record<WorkflowNodeType, any> = {
  START: Play,
  STATUS: Activity,
  DECISION: GitFork,
  ACTION: Zap,
  DELAY: Clock,
  END: CircleDot,
  ZONE: Layers,
};

const actionIconMap: Record<string, any> = {
  CREATE_RECORD: FilePlus2,
  UPDATE: RefreshCw,
  ROUTE_TO_MODULE: GitFork,
  EMAIL: Mail,
  NOTIFY: Bell,
  SLACK: MessageSquare,
  CREATE_NOTE: FileText,
  PIN_RECORD_NOTE: Pin,
  CREATE_REMINDER: Clock,
  COMPLETE_REMINDER: CheckCircle2,
  PDF: FileText,
  STRIPE_PAYMENT_LINK: CreditCard,
  AI_SUMMARIZE: SparklesIcon,
  GEMINI_PROMPT: Wand2,
  AI_AGENT: Bot,
  WEBHOOK: Globe,
  GOOGLE_SHEETS_SYNC: Table,
  RUN_AUTOMATION: Play,
};

function getNodeSummary(data: any): { text: string; needsConfig?: boolean } | null {
  const type = data.type as WorkflowNodeType;
  const config = data.config || {};

  if (type === 'START') {
    const substeps = (data.substeps as WorkflowSubstep[]) || [];
    if (substeps.length > 0) return { text: `Entry · ${substeps.length} subtask${substeps.length === 1 ? '' : 's'}` };
    return { text: data.stageDescription || 'Starts when record triggers workflow' };
  }

  if (type === 'STATUS') {
    const substeps = (data.substeps as WorkflowSubstep[]) || [];
    if (substeps.length > 0) {
      const reqCount = substeps.filter((s) => s.required !== false).length;
      return {
        text: `${substeps.length} subtask${substeps.length === 1 ? '' : 's'}${reqCount > 0 ? ` · ${reqCount} required` : ''}`,
      };
    }
    if (data.stageDescription) return { text: data.stageDescription };
    return { text: data.isStage !== false ? 'Visible in stage ribbon' : 'Internal status step' };
  }

  if (type === 'DECISION') {
    const branches = data.outgoingCount || 0;
    return {
      text: branches === 0 ? 'Add branches to route flow' : `${branches} branch${branches === 1 ? '' : 'es'}`,
      needsConfig: branches < 2,
    };
  }

  if (type === 'ACTION') {
    if (!data.actionType) {
      return { text: 'Select an action to configure', needsConfig: true };
    }
    const actionMeta = ACTION_LIBRARY.find((a) => a.id === data.actionType);
    switch (data.actionType) {
      case 'EMAIL':
        return { text: config.to ? `To: ${config.to}` : 'Configure recipient & subject', needsConfig: !config.to };
      case 'SLACK':
        return { text: config.channel ? `Channel: ${config.channel}` : 'Configure Slack channel', needsConfig: !config.channel };
      case 'UPDATE': {
        const count = Object.keys(config.fields || {}).length;
        return { text: count > 0 ? `Updates ${count} field${count === 1 ? '' : 's'}` : 'Add field updates', needsConfig: count === 0 };
      }
      case 'WEBHOOK':
        return { text: config.url ? `${config.method || 'POST'} ${config.url}` : 'Configure webhook URL', needsConfig: !config.url };
      case 'AI_AGENT':
        return { text: config.agentName ? `Agent: ${config.agentName}` : 'Assign autonomous agent' };
      case 'NOTIFY':
        return { text: config.channel ? `Notify #${config.channel}` : 'Configure notification message' };
      case 'CREATE_REMINDER':
        return { text: config.title || 'Configure reminder details' };
      default:
        return { text: actionMeta?.desc || data.actionType };
    }
  }

  if (type === 'DELAY') {
    const waitMode = config.waitMode || 'duration';
    const slaTag = config.isSla ? ' · SLA' : '';
    if (waitMode === 'field') {
      return {
        text: config.targetDateField ? `Until ${config.targetDateField}${slaTag}` : 'Select target date field',
        needsConfig: !config.targetDateField,
      };
    }
    const duration = config.duration ?? 24;
    const unit = config.unit || 'hours';
    return { text: `Wait ${duration} ${unit}${slaTag}` };
  }

  if (type === 'END') {
    return { text: 'Completes workflow run' };
  }

  return null;
}

export const CustomWorkflowNode = ({ data, id, selected }: any) => {
  const nodeType = data.type as WorkflowNodeType;
  let Icon = iconMap[nodeType] || Activity;

  if (nodeType === 'ACTION' && data.actionType && actionIconMap[data.actionType]) {
    Icon = actionIconMap[data.actionType];
  }

  const accentColor =
    nodeType === 'START'
      ? 'indigo'
      : nodeType === 'STATUS'
        ? 'indigo'
        : nodeType === 'DECISION'
          ? 'amber'
          : nodeType === 'ACTION'
            ? 'emerald'
            : nodeType === 'DELAY'
              ? 'zinc'
              : nodeType === 'END'
                ? 'rose'
                : 'zinc';

  const accentHexMap = {
    indigo: '#6366f1',
    amber: '#f59e0b',
    emerald: '#10b981',
    zinc: '#71717a',
    rose: '#f43f5e',
  };
  const accentHex = accentHexMap[accentColor as keyof typeof accentHexMap];
  const summary = getNodeSummary(data);

  const actionMeta =
    nodeType === 'ACTION' && data.actionType
      ? ACTION_LIBRARY.find((a) => a.id === data.actionType)
      : null;
  const typeBadge =
    nodeType === 'ACTION'
      ? actionMeta?.label || data.actionType || 'Action'
      : nodeType === 'START'
        ? 'Trigger'
        : nodeType === 'STATUS'
          ? 'Stage'
          : nodeType === 'DECISION'
            ? 'Decision'
            : nodeType === 'DELAY'
              ? 'Wait / SLA'
              : nodeType === 'END'
                ? 'Exit'
                : nodeType;

  const canBranch = !data.readOnly && (nodeType === 'DECISION' || nodeType === 'STATUS');
  const showLeafAdd = !data.readOnly && data.isLeaf && nodeType !== 'END';
  const isDropTarget = Boolean(data.isDropTarget);

  return (
    <div className="group relative w-[280px] select-none">
      {/* Main Uniform Card */}
      <div
        className={cn(
          'relative rounded-2xl transition-all duration-200 min-h-[82px] flex items-center',
          'bg-white dark:bg-zinc-900 border',
          selected
            ? 'border-indigo-500 ring-2 ring-indigo-500/25 shadow-md'
            : 'border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-xs hover:shadow-sm',
          data.isActive &&
            'ring-2 ring-emerald-500 border-emerald-500/60 shadow-[0_0_20px_rgba(16,185,129,0.18)]',
          data.testStatus === 'passed' && 'ring-2 ring-emerald-500 border-emerald-500/60',
          data.testStatus === 'failed' && 'ring-2 ring-rose-500 border-rose-500/60'
        )}
      >
        {/* Left Accent Bar */}
        <div
          className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full"
          style={{ backgroundColor: data.isActive ? '#10b981' : accentHex }}
        />

        {/* Status / Test Pills */}
        {data.isActive && (
          <div className="absolute -top-2.5 left-4 px-2 py-0.5 bg-emerald-500 text-white text-[9px] font-bold uppercase tracking-wider rounded-full shadow-xs z-20">
            Current
          </div>
        )}
        {!data.isActive && data.testStatus === 'passed' && (
          <div className="absolute -top-2.5 right-3 px-2 py-0.5 bg-emerald-500 text-white text-[9px] font-semibold rounded-full shadow-xs z-20">
            Passed
          </div>
        )}
        {!data.isActive && data.testStatus === 'failed' && (
          <div className="absolute -top-2.5 right-3 px-2 py-0.5 bg-rose-500 text-white text-[9px] font-semibold rounded-full shadow-xs z-20">
            Failed
          </div>
        )}

        {/* Top Target Handle (all except START) */}
        {nodeType !== 'START' && (
          <Handle
            type="target"
            position={Position.Top}
            className="!w-2.5 !h-2.5 !bg-white dark:!bg-zinc-900 !border-2 !border-zinc-300 dark:!border-zinc-600 !-top-[5px] !z-30 transition-colors group-hover:!border-indigo-400"
          />
        )}

        {/* Bottom Source Handle (all except END) */}
        {nodeType !== 'END' && (
          <Handle
            type="source"
            position={Position.Bottom}
            className="!w-2.5 !h-2.5 !bg-white dark:!bg-zinc-900 !border-2 !border-zinc-300 dark:!border-zinc-600 !-bottom-[5px] !z-30 transition-colors group-hover:!border-indigo-400"
          />
        )}

        {/* Hover Quick Actions */}
        {!data.readOnly && (
          <div className="absolute -top-2.5 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-30">
            {canBranch && data.onOpenBranchPicker && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  data.onOpenBranchPicker(id, rect.left + rect.width / 2, rect.bottom);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-[10px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 shadow-xs cursor-pointer"
                title="Add parallel branch from this step"
              >
                <GitFork size={10} />
                <span>Branch</span>
              </button>
            )}
            {nodeType !== 'START' && data.onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  data.onDelete(id);
                }}
                className="p-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-zinc-400 hover:text-rose-500 hover:border-rose-300 shadow-xs cursor-pointer"
                title="Delete step (auto-reconnects flow)"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        )}

        {/* Card Content */}
        <div className="flex items-center gap-3 w-full px-3.5 py-3 pl-4">
          {!data.readOnly && nodeType !== 'START' && (
            <GripVertical
              size={13}
              className="text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-400 shrink-0 -ml-1.5 transition-colors cursor-grab active:cursor-grabbing"
            />
          )}

          <div
            className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center bg-zinc-100/90 dark:bg-white/5 border border-zinc-200/70 dark:border-white/10"
            style={{ color: accentHex }}
          >
            <Icon size={18} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 truncate">
                {typeBadge}
              </span>
              {summary?.needsConfig && !data.readOnly && (
                <AlertCircle size={11} className="text-amber-500 shrink-0" />
              )}
            </div>
            <h4 className="text-[13px] font-semibold text-zinc-900 dark:text-white tracking-tight leading-snug truncate">
              {data.label}
            </h4>
            {summary && (
              <p
                className={cn(
                  'text-[11px] truncate mt-0.5',
                  summary.needsConfig && !data.readOnly
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                )}
              >
                {summary.text}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Trailing "+ Add step" slot for open leaf nodes (or highlighted drop target) */}
      {(showLeafAdd || isDropTarget) && (
        <div className="nodrag nopan absolute left-1/2 -translate-x-1/2 top-full flex flex-col items-center z-20">
          <div
            className={cn(
              'w-px h-5 transition-colors',
              isDropTarget ? 'bg-indigo-500' : 'bg-zinc-300 dark:bg-zinc-700'
            )}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!data.onOpenAppendPicker) return;
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              data.onOpenAppendPicker(id, rect.left + rect.width / 2, rect.bottom);
            }}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer shadow-xs',
              isDropTarget
                ? 'bg-indigo-600 text-white border-indigo-500 scale-105 shadow-md ring-4 ring-indigo-500/20'
                : 'bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400'
            )}
            title="Add next step"
          >
            <Plus size={12} />
            <span>{isDropTarget ? 'Drop here' : 'Add step'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
