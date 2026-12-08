import React, { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  BackgroundVariant,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Zap,
  SlidersHorizontal,
  Table2,
  Code,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Shield,
  Calendar,
  Sparkles,
  Bell,
  UserCheck,
  Inbox,
  FileCheck,
  Bot,
  PenLine,
  FunctionSquare,
  CornerDownRight,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  ValidationRule,
  RuleEvaluationTraceResult,
  RuleOutcomeAction,
  RuleArchetype,
  RuleRecordTrigger,
  getEffectiveRuleTriggers,
} from '../../lib/validationEngine';
import { summarizeConditionTree } from './VisualRuleBuilder';

export type RuleCanvasNodeId = 'trigger' | 'condition' | 'pass' | 'fail';

interface RuleCanvasEditorProps {
  rule: ValidationRule;
  ruleType?: RuleArchetype;
  slug?: string;
  sweepSchedule?: 'off' | 'daily' | 'weekly' | 'monthly';
  fields: any[];
  scopeLabel: string;
  priority: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  selectedNode: RuleCanvasNodeId;
  onSelectNode: (id: RuleCanvasNodeId) => void;
  traceResult: RuleEvaluationTraceResult | null;
  udfReturnResult?: { returnValue: any; outputs?: Record<string, any> } | null;
}

const ACTION_META: Record<string, { label: string; icon: React.ReactNode }> = {
  set_field_values: { label: 'Set field values', icon: <PenLine size={11} /> },
  require_approval: { label: 'Require approval', icon: <UserCheck size={11} /> },
  route_to_queue: { label: 'Route to queue', icon: <Inbox size={11} /> },
  flag_compliance_audit: { label: 'Flag compliance audit', icon: <FileCheck size={11} /> },
  notify_users: { label: 'Notify team / user', icon: <Bell size={11} /> },
  trigger_automation: { label: 'Trigger automation', icon: <Zap size={11} /> },
  invoke_agent: { label: 'Invoke AI Agent', icon: <Bot size={11} /> },
};

const TriggerNode: React.FC<NodeProps> = ({ data }: any) => {
  const isSelected = data.selected;
  const isFunction = data.ruleType === 'FUNCTION';
  const params: Array<{ name: string; type: string }> = data.functionInputs || [];
  const activeTriggers: RuleRecordTrigger[] = Array.isArray(data.triggers) ? data.triggers : [];
  const hasSweep = Boolean(data.sweepSchedule && data.sweepSchedule !== 'off');

  const triggerPills: string[] = [];
  if (activeTriggers.includes('create') && activeTriggers.includes('update')) {
    triggerPills.push('On Save');
  } else {
    if (activeTriggers.includes('create')) triggerPills.push('On Create');
    if (activeTriggers.includes('update')) triggerPills.push('On Edit');
  }
  if (activeTriggers.includes('status_change')) {
    triggerPills.push(data.targetStatus ? `Status → ${data.targetStatus}` : 'On Status Change');
  }
  if (activeTriggers.includes('delete')) {
    triggerPills.push('Before Delete');
  }
  if (triggerPills.length === 0 && !hasSweep) {
    triggerPills.push('On Demand');
  }

  return (
    <div
      className={cn(
        'w-[265px] rounded-2xl bg-white dark:bg-zinc-900 border transition-all shadow-sm hover:shadow-md cursor-pointer select-none',
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      )}
    >
      <div
        className={cn(
          'px-3.5 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 rounded-t-2xl',
          isFunction ? 'bg-violet-50/70 dark:bg-violet-950/25' : 'bg-indigo-50/50 dark:bg-indigo-950/20'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              'w-6 h-6 rounded-lg text-white flex items-center justify-center shrink-0',
              isFunction ? 'bg-violet-600' : 'bg-indigo-600'
            )}
          >
            {isFunction ? <FunctionSquare size={13} /> : <Zap size={13} />}
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {isFunction ? 'Parameters (Inputs)' : 'Input & Trigger'}
          </span>
        </div>
        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium text-zinc-500">
          {isFunction ? 'UDF' : `Order ${data.priority}`}
        </span>
      </div>

      {isFunction ? (
        <div className="p-3.5 space-y-2 text-xs">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">Call Syntax</p>
            <code className="block mt-0.5 px-2 py-1 rounded-md bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-800/60 text-[11px] font-mono text-violet-700 dark:text-violet-300 truncate">
              RULE(&quot;{data.slug || 'my_function'}&quot;{params.length > 0 ? `, ${params.map((p) => p.name).join(', ')}` : ''})
            </code>
          </div>
          {params.length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {params.map((p) => (
                <span
                  key={p.name}
                  className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                >
                  {p.name}: <span className="text-violet-600 dark:text-violet-400">{p.type}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400">Click to define input parameters.</p>
          )}
        </div>
      ) : (
        <div className="p-3.5 space-y-2 text-xs">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">Target</p>
            <p className="font-semibold text-zinc-800 dark:text-zinc-100 truncate mt-0.5">{data.scopeLabel}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {triggerPills.map((lbl) => (
              <span
                key={lbl}
                className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300"
              >
                {lbl}
              </span>
            ))}
            {hasSweep && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 capitalize">
                <RefreshCw size={9} />
                {data.sweepSchedule} sweep
              </span>
            )}
            {data.exemptCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-[10px] font-medium text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                <Shield size={10} />
                {data.exemptCount} exempt
              </span>
            )}
            {(data.effectiveFrom || data.effectiveTo) && (
              <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-[10px] font-medium text-sky-700 dark:text-sky-400 inline-flex items-center gap-1">
                <Calendar size={10} />
                Scheduled
              </span>
            )}
          </div>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className={cn(
          '!w-2.5 !h-2.5 !border-2 !border-white dark:!border-zinc-900',
          isFunction ? '!bg-violet-500' : '!bg-indigo-500'
        )}
      />
    </div>
  );
};

const ConditionNode: React.FC<NodeProps> = ({ data }: any) => {
  const isSelected = data.selected;
  const traceState: 'pass' | 'fail' | null = data.traceState;
  const ModeIcon =
    data.mode === 'decision_table' ? Table2 : data.mode === 'expression' ? Code : SlidersHorizontal;

  return (
    <div
      className={cn(
        'w-[320px] rounded-2xl bg-white dark:bg-zinc-900 border transition-all shadow-sm hover:shadow-md cursor-pointer select-none',
        traceState === 'pass'
          ? 'border-emerald-500 ring-2 ring-emerald-500/20'
          : traceState === 'fail'
            ? 'border-rose-500 ring-2 ring-rose-500/20'
            : isSelected
              ? 'border-indigo-500 ring-2 ring-indigo-500/20'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !bg-indigo-500 !border-2 !border-white dark:!border-zinc-900"
      />

      <div className="px-3.5 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/80 dark:bg-zinc-950/50 rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
            <ModeIcon size={13} />
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {data.mode === 'decision_table'
              ? 'Decision Table'
              : data.mode === 'expression'
                ? 'Formula Logic'
                : 'Condition Logic'}
          </span>
        </div>

        {traceState ? (
          <span
            className={cn(
              'px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1',
              traceState === 'pass'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
            )}
          >
            {traceState === 'pass' ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
            {traceState === 'pass' ? 'Passed' : 'Failed'}
          </span>
        ) : (
          <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
            Click to edit
          </span>
        )}
      </div>

      <div className="p-3.5 space-y-2 text-xs">
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed line-clamp-3 font-medium">
          {data.summary}
        </p>
        {data.formulaPreview && (
          <code className="block px-2 py-1 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
            {data.formulaPreview}
          </code>
        )}
      </div>

      {data.isFunction ? (
        <Handle
          type="source"
          id="return"
          position={Position.Right}
          className="!w-2.5 !h-2.5 !bg-violet-500 !border-2 !border-white dark:!border-zinc-900"
        />
      ) : (
        <>
          <Handle
            type="source"
            id="pass"
            position={Position.Right}
            style={{ top: '32%' }}
            className="!w-2.5 !h-2.5 !bg-emerald-500 !border-2 !border-white dark:!border-zinc-900"
          />
          <Handle
            type="source"
            id="fail"
            position={Position.Right}
            style={{ top: '68%' }}
            className="!w-2.5 !h-2.5 !bg-rose-500 !border-2 !border-white dark:!border-zinc-900"
          />
        </>
      )}
    </div>
  );
};

const ReturnNode: React.FC<NodeProps> = ({ data }: any) => {
  const isSelected = data.selected;
  const hasResult = data.returnResult !== undefined && data.returnResult !== null;
  const outputEntries = Object.entries(data.outputs || {});

  return (
    <div
      className={cn(
        'w-[290px] rounded-2xl bg-white dark:bg-zinc-900 border transition-all shadow-sm hover:shadow-md cursor-pointer select-none',
        hasResult
          ? 'border-violet-500 ring-2 ring-violet-500/25'
          : isSelected
            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
            : 'border-zinc-200 dark:border-zinc-800 hover:border-violet-300 dark:hover:border-violet-700'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !bg-violet-500 !border-2 !border-white dark:!border-zinc-900"
      />
      <div className="px-3.5 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-violet-50/70 dark:bg-violet-950/25 rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
            <CornerDownRight size={13} />
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Return Value
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-300 uppercase">
          {data.returnType || 'number'}
        </span>
      </div>

      <div className="p-3.5 space-y-2 text-xs">
        {hasResult && (
          <div className="px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/40 border border-violet-200/80 dark:border-violet-800/60">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Returned
            </p>
            <p className="font-mono font-bold text-sm text-violet-900 dark:text-violet-100 truncate mt-0.5">
              {typeof data.returnResult === 'object'
                ? JSON.stringify(data.returnResult)
                : String(data.returnResult)}
            </p>
          </div>
        )}
        {data.returnExpression ? (
          <code className="block px-2 py-1 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 truncate">
            {data.returnExpression}
          </code>
        ) : outputEntries.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {outputEntries.slice(0, 4).map(([k, v]) => (
              <span
                key={k}
                className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-[10px] font-mono"
              >
                {k}={String(v)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-400">
            Returns the evaluated result of the formula or decision table. Click to customize.
          </p>
        )}
      </div>
    </div>
  );
};

const OutcomeNode: React.FC<NodeProps> = ({ data }: any) => {
  const isPass = data.branch === 'pass';
  const isSelected = data.selected;
  const isDimmed = data.dimmed;
  const isHighlighted = data.highlighted;
  const actions: RuleOutcomeAction[] = data.actions || [];
  const outputEntries = Object.entries(data.outputs || {});

  return (
    <div
      className={cn(
        'w-[290px] rounded-2xl bg-white dark:bg-zinc-900 border transition-all shadow-sm hover:shadow-md cursor-pointer select-none',
        isDimmed && 'opacity-45',
        isHighlighted
          ? isPass
            ? 'border-emerald-500 ring-2 ring-emerald-500/25'
            : 'border-rose-500 ring-2 ring-rose-500/25'
          : isSelected
            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
            : 'border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className={cn(
          '!w-2.5 !h-2.5 !border-2 !border-white dark:!border-zinc-900',
          isPass ? '!bg-emerald-500' : '!bg-rose-500'
        )}
      />

      <div
        className={cn(
          'px-3.5 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 rounded-t-2xl',
          isPass ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : 'bg-rose-50/70 dark:bg-rose-950/25'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              'w-6 h-6 rounded-lg text-white flex items-center justify-center shrink-0',
              isPass ? 'bg-emerald-600' : data.severity === 'warning' ? 'bg-amber-500' : 'bg-rose-600'
            )}
          >
            {isPass ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {isPass ? 'When Rule Passes' : 'When Rule Fails'}
          </span>
        </div>
        <span
          className={cn(
            'px-2 py-0.5 rounded-full text-[10px] font-semibold',
            isPass
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
          )}
        >
          {isPass
            ? 'Allow'
            : data.enforcement === 'block'
              ? 'Block Save'
              : data.enforcement === 'confirm'
                ? 'Confirm'
                : 'Notice'}
        </span>
      </div>

      <div className="p-3.5 space-y-2.5 text-xs">
        {!isPass && data.message && (
          <p className="text-zinc-700 dark:text-zinc-300 leading-snug line-clamp-2">
            &ldquo;{data.message}&rdquo;
          </p>
        )}

        {actions.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {actions.map((act) => {
              const meta = ACTION_META[act.type] || { label: act.type, icon: <Sparkles size={11} /> };
              return (
                <span
                  key={act.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 text-[10px] font-medium text-zinc-700 dark:text-zinc-200"
                >
                  {meta.icon}
                  <span>{act.label || meta.label}</span>
                </span>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-400">
            {isPass
              ? 'Record saves normally. Click to add pass actions or decision outputs.'
              : 'Click to configure message, approvals, queue routing, or field updates.'}
          </p>
        )}

        {outputEntries.length > 0 && (
          <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap gap-1">
            {outputEntries.slice(0, 4).map(([k, v]) => (
              <span
                key={k}
                className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono"
              >
                {k}={String(v)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const NODE_TYPES = {
  trigger: TriggerNode,
  condition: ConditionNode,
  outcome: OutcomeNode,
  udfReturn: ReturnNode,
};

export const RuleCanvasEditor: React.FC<RuleCanvasEditorProps> = ({
  rule,
  ruleType = 'VALIDATION',
  slug,
  sweepSchedule = 'off',
  fields,
  scopeLabel,
  priority,
  effectiveFrom,
  effectiveTo,
  selectedNode,
  onSelectNode,
  traceResult,
  udfReturnResult,
}) => {
  const isFunction = ruleType === 'FUNCTION';
  const mode = rule.mode || (rule.decisionTable ? 'decision_table' : rule.conditionTree ? 'visual' : 'expression');

  const conditionSummary = useMemo(() => {
    if (mode === 'decision_table' && rule.decisionTable) {
      const rowCount = rule.decisionTable.rows?.length || 0;
      const colNames = (rule.decisionTable.inputs || []).map((c) => c.label || c.fieldId).join(', ');
      return `Evaluates ${rowCount} decision ${rowCount === 1 ? 'row' : 'rows'} across ${colNames || 'inputs'} (${rule.decisionTable.hitPolicy === 'first' ? 'First match' : 'All rows'}).`;
    }
    if (mode === 'visual' && rule.conditionTree) {
      return `${isFunction ? 'Matches when' : 'Valid when'} ${summarizeConditionTree(rule.conditionTree, fields)}`;
    }
    return rule.expression || 'No formula configured yet. Click to edit.';
  }, [mode, rule, fields, isFunction]);

  const nodes: Node[] = useMemo(() => {
    const baseNodes: Node[] = [
      {
        id: 'trigger',
        type: 'trigger',
        position: { x: 40, y: 155 },
        data: {
          selected: selectedNode === 'trigger',
          ruleType,
          slug,
          functionInputs: rule.functionSignature?.inputs || [],
          scopeLabel,
          priority,
          triggers: getEffectiveRuleTriggers(rule),
          triggerOn: rule.triggerOn || 'always',
          targetStatus: rule.targetStatus,
          sweepSchedule,
          exemptCount: rule.exemptRoles?.length || 0,
          effectiveFrom,
          effectiveTo,
        },
      },
      {
        id: 'condition',
        type: 'condition',
        position: { x: 375, y: 145 },
        data: {
          selected: selectedNode === 'condition',
          isFunction,
          mode,
          summary: conditionSummary,
          formulaPreview: mode === 'visual' ? rule.expression : undefined,
          traceState: isFunction ? null : (traceResult ? (traceResult.valid ? 'pass' : 'fail') : null),
        },
      },
    ];

    if (isFunction) {
      baseNodes.push({
        id: 'pass',
        type: 'udfReturn',
        position: { x: 785, y: 145 },
        data: {
          selected: selectedNode === 'pass' || selectedNode === 'fail',
          returnType: rule.functionSignature?.returnType || 'number',
          returnExpression: rule.functionSignature?.returnExpression || '',
          outputs: udfReturnResult?.outputs || rule.passOutputs,
          returnResult: udfReturnResult ? udfReturnResult.returnValue : undefined,
        },
      });
      return baseNodes;
    }

    baseNodes.push(
      {
        id: 'pass',
        type: 'outcome',
        position: { x: 785, y: 45 },
        data: {
          branch: 'pass',
          selected: selectedNode === 'pass',
          highlighted: traceResult ? traceResult.valid : false,
          dimmed: traceResult ? !traceResult.valid : false,
          actions: rule.onPassActions || [],
          outputs: traceResult?.valid ? traceResult.outputs || rule.passOutputs : rule.passOutputs,
        },
      },
      {
        id: 'fail',
        type: 'outcome',
        position: { x: 785, y: 245 },
        data: {
          branch: 'fail',
          selected: selectedNode === 'fail',
          highlighted: traceResult ? !traceResult.valid : false,
          dimmed: traceResult ? traceResult.valid : false,
          severity: rule.severity || 'error',
          enforcement: rule.enforcement || 'block',
          message: traceResult?.overrideMessage || rule.errorMessage,
          actions: rule.onFailActions || [],
          outputs: !traceResult?.valid ? traceResult?.outputs || rule.failOutputs : rule.failOutputs,
        },
      }
    );
    return baseNodes;
  }, [
    selectedNode,
    ruleType,
    slug,
    sweepSchedule,
    scopeLabel,
    priority,
    rule,
    effectiveFrom,
    effectiveTo,
    mode,
    conditionSummary,
    traceResult,
    udfReturnResult,
    isFunction,
  ]);

  const edges: Edge[] = useMemo(() => {
    if (isFunction) {
      const active = Boolean(udfReturnResult);
      return [
        {
          id: 'e-trigger-condition',
          source: 'trigger',
          target: 'condition',
          type: 'smoothstep',
          animated: active,
          style: { stroke: active ? '#7c3aed' : '#94a3b8', strokeWidth: active ? 2.5 : 1.75 },
          markerEnd: { type: MarkerType.ArrowClosed, color: active ? '#7c3aed' : '#94a3b8' },
        },
        {
          id: 'e-condition-return',
          source: 'condition',
          sourceHandle: 'return',
          target: 'pass',
          type: 'smoothstep',
          label: 'RETURN',
          labelStyle: { fontSize: 10, fontWeight: 700, fill: '#6d28d9' },
          labelBgStyle: { fill: '#f5f3ff', stroke: '#ddd6fe', strokeWidth: 1 },
          labelBgPadding: [6, 3],
          labelBgBorderRadius: 6,
          animated: active,
          style: { stroke: active ? '#7c3aed' : '#c4b5fd', strokeWidth: active ? 2.75 : 1.75 },
          markerEnd: { type: MarkerType.ArrowClosed, color: active ? '#7c3aed' : '#c4b5fd' },
        },
      ];
    }

    const passActive = Boolean(traceResult?.valid);
    const failActive = Boolean(traceResult && !traceResult.valid);
    return [
      {
        id: 'e-trigger-condition',
        source: 'trigger',
        target: 'condition',
        type: 'smoothstep',
        animated: Boolean(traceResult),
        style: { stroke: traceResult ? '#4f46e5' : '#94a3b8', strokeWidth: traceResult ? 2.5 : 1.75 },
        markerEnd: { type: MarkerType.ArrowClosed, color: traceResult ? '#4f46e5' : '#94a3b8' },
      },
      {
        id: 'e-condition-pass',
        source: 'condition',
        sourceHandle: 'pass',
        target: 'pass',
        type: 'smoothstep',
        label: 'PASS',
        labelStyle: { fontSize: 10, fontWeight: 700, fill: '#059669' },
        labelBgStyle: { fill: '#ecfdf5', stroke: '#a7f3d0', strokeWidth: 1 },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        animated: passActive,
        style: {
          stroke: passActive ? '#10b981' : '#86efac',
          strokeWidth: passActive ? 2.75 : 1.75,
          opacity: failActive ? 0.35 : 1,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: passActive ? '#10b981' : '#86efac' },
      },
      {
        id: 'e-condition-fail',
        source: 'condition',
        sourceHandle: 'fail',
        target: 'fail',
        type: 'smoothstep',
        label: 'FAIL',
        labelStyle: { fontSize: 10, fontWeight: 700, fill: '#e11d48' },
        labelBgStyle: { fill: '#fff1f2', stroke: '#fecdd3', strokeWidth: 1 },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        animated: failActive,
        style: {
          stroke: failActive ? '#f43f5e' : '#fda4af',
          strokeWidth: failActive ? 2.75 : 1.75,
          opacity: passActive ? 0.35 : 1,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: failActive ? '#f43f5e' : '#fda4af' },
      },
    ];
  }, [traceResult, udfReturnResult, isFunction]);

  return (
    <div className="w-full h-full relative bg-zinc-50 dark:bg-zinc-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodeClick={(_evt, node) => {
          if (['trigger', 'condition', 'pass', 'fail'].includes(node.id)) {
            onSelectNode(node.id as RuleCanvasNodeId);
          }
        }}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 1.05 }}
        minZoom={0.45}
        maxZoom={1.5}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#d4d4d8" className="dark:opacity-20" />
        <Controls
          showInteractive={false}
          className="!bg-white dark:!bg-zinc-900 !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-sm"
        />
      </ReactFlow>

      {/* Subtle Bottom Hint */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 shadow-xs backdrop-blur-xs">
        Click any block to edit its settings · Run a test on the right to animate the live decision path
      </div>
    </div>
  );
};
