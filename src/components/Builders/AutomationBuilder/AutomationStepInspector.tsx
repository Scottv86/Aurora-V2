import React, { useState, useMemo } from 'react';
import {
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Trash2,
  Code,
  Sparkles,
  Copy,
  Settings2,
  ArrowRightLeft,
  Shield,
  Sliders,
  Braces,
  ToggleLeft,
  ToggleRight,
  Filter,
  PauseCircle,
  PlayCircle,
  Database,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { API_BASE_URL } from '../../../config';
import { ACTION_COLOR_CLASSES, resolveActionDefinition } from '../../../lib/actionLibrary';
import { SharedActionConfigPanel } from '../Common/SharedActionConfigPanel';
import { RuleGuardPicker } from '../../Builder/RuleGuardPicker';
import {
  TRIGGER_CATALOG,
  VisualConditionRow,
  getFieldOperators,
  compileVisualConditions,
  buildVariableSuggestions,
  generateSampleJsonFromFields,
} from './automationHelpers';
import { TriggerPickerPanel, ActionPickerPanel } from './AutomationPickerModals';

export type SelectedStepTarget =
  | { type: 'trigger' }
  | { type: 'filter' }
  | { type: 'action'; index: number }
  | { type: 'settings' }
  | { type: 'pick_trigger' }
  | { type: 'pick_action'; insertIndex: number }
  | { type: 'change_action'; index: number };

export type InspectorTab = 'inspector' | 'dryrun' | 'runs' | 'dlq';

export interface AutomationStepInspectorProps {
  width: number;
  onStartResize: (e: React.MouseEvent) => void;
  onCollapse: () => void;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  selectedTarget: SelectedStepTarget;
  onSelectTarget: (target: SelectedStepTarget) => void;
  draftMode: boolean;
  mode: 'module' | 'global';
  moduleId?: string;
  selectedRule: any;
  fields: any[];
  modules: any[];
  globalLists: any[];
  triageModule: any;
  actionPickerData: any;
  triggerType: string;
  triggerConfig: any;
  visualConditions: VisualConditionRow[];
  conditionMatchType: 'AND' | 'OR';
  isAdvancedCondition: boolean;
  conditions: string;
  actions: any[];
  // Update handlers
  onUpdateRuleProperty: (updates: Partial<any>) => void;
  onUpdateInputs: (updates: Partial<any>) => void;
  onSetTriggerType: (newType: string) => void;
  onOpenTriggerPicker: () => void;
  onToggleActive: (rule: any, e: React.MouseEvent) => void;
  onToggleAdvancedCondition: () => void;
  onAddConditionRow: () => void;
  onUpdateConditionRow: (id: string, updates: Partial<VisualConditionRow>) => void;
  onRemoveConditionRow: (id: string) => void;
  onSetConditionMatchType: (matchType: 'AND' | 'OR') => void;
  onRemoveFilter: () => void;
  onUpdateActions: (nextActions: any[]) => void;
  onRemoveAction: (idx: number) => void;
  onDuplicateAction: (idx: number) => void;
  onToggleActionDisabled: (idx: number) => void;
  onInsertAction: (actionId: string, atIndex: number) => void;
  onChangeActionType: (idx: number, newActionType: string) => void;
  onAddFilterStep: () => void;
  hasFilterVisible: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  // Sample record loader for Test tab
  sampleRecords: any[];
  loadingSampleRecords: boolean;
  onFetchSampleRecords: () => void;
  // Dry-run, Runs, DLQ props
  simInputJson: string;
  setSimInputJson: (val: string) => void;
  isSimulating: boolean;
  simResult: any | null;
  onRunDryRun: () => void;
  runs: any[];
  loadingRuns: boolean;
  expandedRunId: string | null;
  setExpandedRunId: (id: string | null) => void;
  onRefreshRuns: () => void;
  onReplayRun: (runId: string) => void;
  quarantineItems: any[];
  queueJobs: any[];
  loadingDlq: boolean;
  editingQuarantineId: string | null;
  setEditingQuarantineId: (id: string | null) => void;
  editingQuarantinePayload: string;
  setEditingQuarantinePayload: (val: string) => void;
  onRefreshDlq: () => void;
  onReleaseQuarantine: (itemId: string) => void;
  onRejectQuarantine: (itemId: string) => void;
  onReplayQueueJob: (jobId: string) => void;
}

const INPUT_CLS =
  'w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 transition-colors';
const LABEL_CLS = 'text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block';

export const AutomationStepInspector: React.FC<AutomationStepInspectorProps> = ({
  width,
  onStartResize,
  onCollapse,
  activeTab,
  onTabChange,
  selectedTarget,
  onSelectTarget,
  draftMode,
  mode,
  moduleId,
  selectedRule,
  fields,
  modules,
  globalLists,
  triageModule,
  actionPickerData,
  triggerType,
  triggerConfig,
  visualConditions,
  conditionMatchType,
  isAdvancedCondition,
  conditions,
  actions,
  onUpdateRuleProperty,
  onUpdateInputs,
  onSetTriggerType,
  onOpenTriggerPicker,
  onToggleActive,
  onToggleAdvancedCondition,
  onAddConditionRow,
  onUpdateConditionRow,
  onRemoveConditionRow,
  onSetConditionMatchType,
  onRemoveFilter,
  onUpdateActions,
  onRemoveAction,
  onDuplicateAction,
  onToggleActionDisabled,
  onInsertAction,
  onChangeActionType,
  onAddFilterStep,
  hasFilterVisible,
  onDirtyChange,
  sampleRecords,
  loadingSampleRecords,
  onFetchSampleRecords,
  simInputJson,
  setSimInputJson,
  isSimulating,
  simResult,
  onRunDryRun,
  runs,
  loadingRuns,
  expandedRunId,
  setExpandedRunId,
  onRefreshRuns,
  onReplayRun,
  quarantineItems,
  queueJobs,
  loadingDlq,
  editingQuarantineId,
  setEditingQuarantineId,
  editingQuarantinePayload,
  setEditingQuarantinePayload,
  onRefreshDlq,
  onReleaseQuarantine,
  onRejectQuarantine,
  onReplayQueueJob,
}) => {
  const [actionSubTab, setActionSubTab] = useState<'configure' | 'reliability' | 'output'>('configure');
  const [showDataTokens, setShowDataTokens] = useState(false);
  const [showSampleRecordMenu, setShowSampleRecordMenu] = useState(false);
  const [ifExprMode, setIfExprMode] = useState<Record<number, boolean>>({});

  const inputsPayload = selectedRule?.inputs || {};
  const activeActionIdx = selectedTarget.type === 'action' ? selectedTarget.index : null;
  const activeAction = activeActionIdx !== null ? actions[activeActionIdx] : null;
  const activeActionSimLog =
    activeActionIdx !== null && Array.isArray(simResult?.stepLogs)
      ? simResult.stepLogs[activeActionIdx]
      : null;

  const variableGroups = useMemo(
    () =>
      buildVariableSuggestions(
        selectedRule?.moduleId || moduleId,
        fields,
        modules,
        actions,
        activeActionIdx !== null ? activeActionIdx : undefined
      ),
    [selectedRule?.moduleId, moduleId, fields, modules, actions, activeActionIdx]
  );

  const copyToken = (token: string) => {
    navigator.clipboard?.writeText(token).catch(() => {});
    toast.success(`Copied ${token}`);
  };

  const renderInspectorBody = () => {
    if (!selectedRule) return null;

    // 0A. IN-PANEL TRIGGER PICKER (No modal popup!)
    if (selectedTarget.type === 'pick_trigger') {
      return (
        <TriggerPickerPanel
          currentTriggerType={triggerType}
          onSelect={(trigId) => onSetTriggerType(trigId)}
          onBack={() => onSelectTarget({ type: 'trigger' })}
        />
      );
    }

    // 0B. IN-PANEL ACTION PICKER (No modal popup!)
    if (selectedTarget.type === 'pick_action') {
      return (
        <ActionPickerPanel
          insertIndex={selectedTarget.insertIndex}
          totalActions={actions.length}
          canAddFilter={selectedTarget.insertIndex === 0 && !hasFilterVisible}
          onSelectAction={(actId) => onInsertAction(actId, selectedTarget.insertIndex)}
          onSelectFilter={onAddFilterStep}
          onBack={() =>
            onSelectTarget(
              actions.length > 0
                ? { type: 'action', index: Math.min(selectedTarget.insertIndex, actions.length - 1) }
                : { type: 'trigger' }
            )
          }
        />
      );
    }

    // 0C. IN-PANEL CHANGE EXISTING ACTION TYPE
    if (selectedTarget.type === 'change_action') {
      const targetAct = actions[selectedTarget.index];
      return (
        <ActionPickerPanel
          insertIndex={selectedTarget.index}
          totalActions={actions.length}
          isReplaceMode
          currentActionType={targetAct?.type}
          onSelectAction={(actId) => onChangeActionType(selectedTarget.index, actId)}
          onBack={() => onSelectTarget({ type: 'action', index: selectedTarget.index })}
        />
      );
    }

    // 1. TRIGGER INSPECTOR
    if (selectedTarget.type === 'trigger') {
      const trigDef = TRIGGER_CATALOG.find((t) => t.id === triggerType) || TRIGGER_CATALOG[0];
      const TrigIcon = trigDef.icon;
      const trigTone = ACTION_COLOR_CLASSES[trigDef.color] || ACTION_COLOR_CLASSES.indigo;

      return (
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', trigTone)}>
                <TrigIcon size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                  1. Trigger Setup
                </div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {trigDef.label}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenTriggerPicker}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
            >
              <ArrowRightLeft size={11} />
              Change
            </button>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed -mt-2">
            {trigDef.desc}
          </p>

          {/* Target Module (in Global Mode, placed right here where you expect it!) */}
          {mode === 'global' && (
            <div className="space-y-1.5">
              <label className={LABEL_CLS}>Source Module</label>
              <select
                value={selectedRule?.moduleId || ''}
                onChange={(e) => {
                  const nextModId = e.target.value || null;
                  const nextTriggers =
                    Array.isArray(selectedRule?.triggers) && selectedRule.triggers.length > 0
                      ? [{ ...selectedRule.triggers[0], moduleId: nextModId }, ...selectedRule.triggers.slice(1)]
                      : selectedRule?.triggers;
                  onUpdateRuleProperty({
                    moduleId: nextModId,
                    ...(nextTriggers ? { triggers: nextTriggers } : {}),
                  });
                }}
                className={INPUT_CLS}
              >
                <option value="">Global (Workspace-wide)</option>
                {modules.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-400">
                Choose which module’s records and fields this trigger watches.
              </p>
            </div>
          )}

          {/* Event-specific trigger fields */}
          {triggerType === 'STATUS_CHANGED' && (
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <div className="space-y-1">
                <label className={LABEL_CLS}>From Stage (optional)</label>
                <input
                  type="text"
                  placeholder="Any stage"
                  value={triggerConfig?.fromStatus || ''}
                  onChange={(e) =>
                    onUpdateRuleProperty({
                      triggers: [{ ...triggerConfig, type: 'STATUS_CHANGED', fromStatus: e.target.value }],
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="space-y-1">
                <label className={LABEL_CLS}>To Stage</label>
                <input
                  type="text"
                  placeholder="e.g. Approved"
                  value={triggerConfig?.toStatus || ''}
                  onChange={(e) =>
                    onUpdateRuleProperty({
                      triggers: [{ ...triggerConfig, type: 'STATUS_CHANGED', toStatus: e.target.value }],
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
          )}

          {triggerType === 'SLA_AGE' && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Age Threshold (hours)</label>
              <input
                type="number"
                min={1}
                value={triggerConfig?.ageLimitHours ?? 24}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [
                      { ...triggerConfig, type: 'SLA_AGE', ageLimitHours: Math.max(1, Number(e.target.value) || 24) },
                    ],
                  })
                }
                className={INPUT_CLS}
              />
            </div>
          )}

          {triggerType === 'FORM_SUBMITTED' && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Target Form</label>
              <select
                value={triggerConfig?.formId || ''}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [{ ...triggerConfig, type: 'FORM_SUBMITTED', formId: e.target.value }],
                  })
                }
                className={INPUT_CLS}
              >
                <option value="">Any Form</option>
                {(actionPickerData.forms || []).map((f: any) => (
                  <option key={f.id} value={f.id}>
                    {f.name || f.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {triggerType === 'KPI_THRESHOLD_BREACH' && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Monitored Metric (KPI)</label>
              <select
                value={triggerConfig?.kpiId || ''}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [{ ...triggerConfig, type: 'KPI_THRESHOLD_BREACH', kpiId: e.target.value }],
                  })
                }
                className={INPUT_CLS}
              >
                <option value="">Choose a Metric...</option>
                {(actionPickerData.kpis || []).map((k: any) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {triggerType === 'RELATION_LINKED' && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Related Module</label>
              <select
                value={triggerConfig?.linkedModuleId || ''}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [{ ...triggerConfig, type: 'RELATION_LINKED', linkedModuleId: e.target.value }],
                  })
                }
                className={INPUT_CLS}
              >
                <option value="">Any Module</option>
                {modules.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(triggerType === 'TEST_RUN_FAILED' || triggerType === 'TEST_RUN_PASSED') && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Test Suite ID (or &quot;ANY&quot;)</label>
              <input
                type="text"
                value={triggerConfig?.suiteId || 'ANY'}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [{ ...triggerConfig, type: triggerType, suiteId: e.target.value || 'ANY' }],
                  })
                }
                placeholder="ANY or specific Test Suite ID"
                className={cn(INPUT_CLS, 'font-mono')}
              />
            </div>
          )}

          {triggerType === 'INBOUND_WEBHOOK' && (
            <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className={LABEL_CLS}>Webhook Endpoint</label>
                  <button
                    type="button"
                    onClick={() =>
                      copyToken(`${API_BASE_URL}/api/public/webhooks/${selectedRule?.id || '<id>'}`)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Copy size={11} />
                    Copy URL
                  </button>
                </div>
                <code className="block px-2.5 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 break-all">
                  POST {API_BASE_URL}/api/public/webhooks/{selectedRule?.id || '<id>'}
                </code>
              </div>
              <div className="space-y-1">
                <label className={LABEL_CLS}>HMAC Signing Secret</label>
                <input
                  type="password"
                  placeholder="Enter signing secret (x-aurora-signature)"
                  value={triggerConfig?.secret || ''}
                  onChange={(e) =>
                    onUpdateRuleProperty({
                      triggers: [{ ...triggerConfig, type: 'INBOUND_WEBHOOK', secret: e.target.value }],
                    })
                  }
                  className={cn(INPUT_CLS, 'font-mono')}
                />
              </div>
            </div>
          )}

          {triggerType.startsWith('LIST_') && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <label className={LABEL_CLS}>Target Global List</label>
              <select
                value={triggerConfig?.listId || 'ANY'}
                onChange={(e) =>
                  onUpdateRuleProperty({
                    triggers: [{ ...triggerConfig, type: triggerType, listId: e.target.value }],
                  })
                }
                className={INPUT_CLS}
              >
                <option value="ANY">Any Global List</option>
                {globalLists.map((lst) => (
                  <option key={lst.id} value={lst.id}>
                    {lst.name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-400">
                Includes list name, row ID, row data, and sync summary for downstream steps.
              </p>
            </div>
          )}

          {((moduleId && triageModule && moduleId === triageModule.id) ||
            triggerType === 'FORM_SUBMITTED' ||
            triggerType === 'CRON') && (
            <div className="space-y-3 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <div className="space-y-1.5">
                <label className={LABEL_CLS}>Execution Schedule</label>
                <select
                  value={
                    triggerType === 'CRON'
                      ? triggerConfig?.cronExpression === 'GLOBAL'
                        ? 'GLOBAL_SCHEDULE'
                        : 'CUSTOM_SCHEDULE'
                      : 'IMMEDIATE'
                  }
                  onChange={(e) => {
                    const nextMode = e.target.value;
                    if (nextMode === 'IMMEDIATE') {
                      onSetTriggerType('FORM_SUBMITTED');
                    } else if (nextMode === 'GLOBAL_SCHEDULE') {
                      onUpdateRuleProperty({
                        triggers: [{ type: 'CRON', cronExpression: 'GLOBAL', moduleId }],
                      });
                    } else {
                      onUpdateRuleProperty({
                        triggers: [{ type: 'CRON', cronExpression: '*/5 * * * *', moduleId }],
                      });
                    }
                  }}
                  className={INPUT_CLS}
                >
                  <option value="IMMEDIATE">Immediately (On Form Submission)</option>
                  <option value="GLOBAL_SCHEDULE">Use Global Queue Schedule</option>
                  <option value="CUSTOM_SCHEDULE">Custom Schedule</option>
                </select>
              </div>

              {triggerType === 'CRON' && triggerConfig?.cronExpression !== 'GLOBAL' && (
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className={LABEL_CLS}>Frequency</label>
                    <select
                      value={
                        ['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 0 * * *'].includes(
                          triggerConfig?.cronExpression || ''
                        )
                          ? triggerConfig?.cronExpression || '*/5 * * * *'
                          : 'CUSTOM'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateRuleProperty({
                          triggers: [
                            {
                              ...triggerConfig,
                              type: 'CRON',
                              moduleId,
                              cronExpression: val !== 'CUSTOM' ? val : '*/5 9-17 * * 1-5',
                            },
                          ],
                        });
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="*/5 * * * *">Every 5 Minutes</option>
                      <option value="*/15 * * * *">Every 15 Minutes</option>
                      <option value="0 * * * *">Hourly</option>
                      <option value="0 0 * * *">Daily at Midnight</option>
                      <option value="CUSTOM">Custom Cron Expression</option>
                    </select>
                  </div>

                  {(!['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 0 * * *'].includes(
                    triggerConfig?.cronExpression || ''
                  ) ||
                    triggerConfig?.cronExpression === 'CUSTOM') && (
                    <div className="space-y-1">
                      <label className={LABEL_CLS}>Cron Expression</label>
                      <input
                        type="text"
                        value={triggerConfig?.cronExpression || ''}
                        onChange={(e) =>
                          onUpdateRuleProperty({
                            triggers: [
                              { ...triggerConfig, type: 'CRON', cronExpression: e.target.value, moduleId },
                            ],
                          })
                        }
                        className={cn(INPUT_CLS, 'font-mono')}
                        placeholder="e.g. */5 9-17 * * 1-5"
                      />
                      <p className="text-[11px] text-zinc-400">
                        5 values: minute, hour, day-of-month, month, day-of-week.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // 2. FILTER INSPECTOR
    if (selectedTarget.type === 'filter') {
      return (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Filter size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  Filter Conditions
                </div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Only continue if…
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAdvancedCondition}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer shrink-0"
            >
              {isAdvancedCondition ? <Sparkles size={11} /> : <Code size={11} />}
              <span>{isAdvancedCondition ? 'Visual' : 'Expression'}</span>
            </button>
          </div>

          {isAdvancedCondition ? (
            <div className="space-y-2">
              <label className={LABEL_CLS}>JavaScript Expression</label>
              <textarea
                value={conditions}
                onChange={(e) => onUpdateRuleProperty({ conditions: e.target.value })}
                rows={4}
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 font-mono text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                placeholder="e.g. amount > 5000 && priority === 'High'"
              />
              <p className="text-[11px] text-zinc-400">
                Automation continues only when this expression evaluates to true.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visualConditions.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-500">Continue when</span>
                  <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                    {(['AND', 'OR'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onSetConditionMatchType(m)}
                        className={cn(
                          'px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                          conditionMatchType === m
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                        )}
                      >
                        {m === 'AND' ? 'All match (AND)' : 'Any match (OR)'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {visualConditions.map((row) => {
                  const selectedField = fields.find((f) => f.id === row.fieldId || f.name === row.fieldId);
                  const operators = getFieldOperators(selectedField);

                  return (
                    <div
                      key={row.id}
                      className="p-3 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedField?.id || row.fieldId}
                          onChange={(e) => onUpdateConditionRow(row.id, { fieldId: e.target.value })}
                          className={cn(INPUT_CLS, 'flex-1')}
                        >
                          <option value="">Select field...</option>
                          {fields
                            .filter((f) => f.id)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label || f.name || f.id}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onRemoveConditionRow(row.id)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                          title="Remove condition"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <select
                        value={row.operator}
                        onChange={(e) => onUpdateConditionRow(row.id, { operator: e.target.value })}
                        className={INPUT_CLS}
                      >
                        {operators.map((op) => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>

                      {!['is_empty', 'is_not_empty'].includes(row.operator) && (
                        <div>
                          {selectedField?.type === 'checkbox' || selectedField?.type === 'boolean' ? (
                            <select
                              value={row.value}
                              onChange={(e) => onUpdateConditionRow(row.id, { value: e.target.value })}
                              className={INPUT_CLS}
                            >
                              <option value="true">True</option>
                              <option value="false">False</option>
                            </select>
                          ) : (
                            <input
                              type={
                                selectedField?.type === 'number' || selectedField?.type === 'currency'
                                  ? 'number'
                                  : 'text'
                              }
                              value={row.value}
                              onChange={(e) => onUpdateConditionRow(row.id, { value: e.target.value })}
                              className={INPUT_CLS}
                              placeholder="Enter comparison value..."
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={onAddConditionRow}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add condition</span>
                </button>
              </div>
            </div>
          )}

          {/* Rules Studio Precondition Guard */}
          <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
            <RuleGuardPicker
              value={inputsPayload.validationRulesetId || ''}
              onChange={(rulesetId) =>
                onUpdateInputs({ validationRulesetId: rulesetId || undefined })
              }
              label="Require Rules Studio Guard (optional)"
              helperText="Only run this automation if the selected Rules Studio rule passes."
            />
          </div>

          <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={onRemoveFilter}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              <Trash2 size={12} />
              <span>Remove filter step</span>
            </button>
          </div>
        </div>
      );
    }

    // 3. ACTION INSPECTOR
    if (selectedTarget.type === 'action' && activeAction && activeActionIdx !== null) {
      const def = resolveActionDefinition(activeAction.type);
      const Icon = def?.icon || Sparkles;
      const tone = ACTION_COLOR_CLASSES[def?.color || 'indigo'] || ACTION_COLOR_CLASSES.indigo;

      return (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', tone)}>
                <Icon size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Step {activeActionIdx + 2} · Action
                </div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {activeAction.config?.stepName ||
                    def?.label ||
                    String(activeAction.type || 'Action').replace(/_/g, ' ')}
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onToggleActionDisabled(activeActionIdx)}
                className={cn(
                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                  activeAction.disabled
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100'
                    : 'text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                )}
                title={activeAction.disabled ? 'Unmute step (enable)' : 'Mute step (skip without deleting)'}
              >
                {activeAction.disabled ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
              </button>
              <button
                type="button"
                onClick={() => onDuplicateAction(activeActionIdx)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                title="Duplicate step"
              >
                <Copy size={13} />
              </button>
              <button
                type="button"
                onClick={() => onRemoveAction(activeActionIdx)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                title="Remove step"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          {/* Sub-tabs: Configure | Reliability | (Test Output) */}
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setActionSubTab('configure')}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                actionSubTab === 'configure'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              )}
            >
              <Sliders size={11} />
              <span>Configure</span>
            </button>
            <button
              type="button"
              onClick={() => setActionSubTab('reliability')}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                actionSubTab === 'reliability'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              )}
            >
              <Shield size={11} />
              <span>Reliability</span>
            </button>
            {activeActionSimLog && (
              <button
                type="button"
                onClick={() => setActionSubTab('output')}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                  actionSubTab === 'output'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <CheckCircle2 size={11} className="text-emerald-500" />
                <span>Output</span>
              </button>
            )}
          </div>

          {actionSubTab === 'configure' && (
            <div className="space-y-4">
              {/* Action Type Switcher (Change existing action or pick if blank) */}
              <div className="space-y-1">
                <label className={LABEL_CLS}>Action Type</label>
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={cn('w-6 h-6 rounded-md flex items-center justify-center shrink-0', tone)}>
                      <Icon size={13} />
                    </div>
                    <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                      {def?.label || (activeAction.type ? String(activeAction.type).replace(/_/g, ' ') : 'Not selected')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTarget({ type: 'change_action', index: activeActionIdx })}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowRightLeft size={11} />
                    <span>{activeAction.type ? 'Change' : 'Choose'}</span>
                  </button>
                </div>
              </div>

              {/* Custom Step Label */}
              <div className="space-y-1">
                <label className={LABEL_CLS}>Step Name (optional)</label>
                <input
                  type="text"
                  placeholder={def?.label || 'e.g. Notify account manager'}
                  value={activeAction.config?.stepName || ''}
                  onChange={(e) => {
                    const updated = [...actions];
                    updated[activeActionIdx] = {
                      ...updated[activeActionIdx],
                      config: { ...(updated[activeActionIdx].config || {}), stepName: e.target.value },
                    };
                    onUpdateActions(updated);
                  }}
                  className={INPUT_CLS}
                />
              </div>

              {/* Blank Action Prompt OR Shared Action Config Panel */}
              {!activeAction.type ? (
                <button
                  type="button"
                  onClick={() => onSelectTarget({ type: 'change_action', index: activeActionIdx })}
                  className="w-full p-4 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-500/10 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-center space-y-1 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Choose an action type
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Select what this step should do (e.g. Route to Module, Send Email, Update Record).
                  </p>
                </button>
              ) : !['IF_CONDITION', 'SWITCH_CASE', 'LOOP_FOREACH', 'DELAY'].includes(activeAction.type) && (
                <SharedActionConfigPanel
                  actionType={activeAction.type}
                  config={activeAction.config || {}}
                  onChange={(patch) => {
                    const updated = [...actions];
                    updated[activeActionIdx] = {
                      ...updated[activeActionIdx],
                      config: { ...(updated[activeActionIdx].config || {}), ...patch },
                    };
                    onUpdateActions(updated);
                    onDirtyChange?.(true);
                  }}
                  flatFields={fields}
                  pickerData={actionPickerData}
                  scope="automation"
                />
              )}

              {activeAction.type === 'IF_CONDITION' && (() => {
                const vRows: VisualConditionRow[] = Array.isArray(activeAction.config?.visualConditions)
                  ? activeAction.config.visualConditions
                  : [];
                const matchType: 'AND' | 'OR' = activeAction.config?.conditionMatchType || 'AND';
                const isExpr =
                  ifExprMode[activeActionIdx] ??
                  (vRows.length === 0 && Boolean(activeAction.config?.condition?.trim()));

                const updateIfVisual = (nextRows: VisualConditionRow[], nextMatch: 'AND' | 'OR' = matchType) => {
                  const compiled = compileVisualConditions(nextRows, nextMatch, fields);
                  const updated = [...actions];
                  updated[activeActionIdx] = {
                    ...updated[activeActionIdx],
                    config: {
                      ...(updated[activeActionIdx].config || {}),
                      visualConditions: nextRows,
                      conditionMatchType: nextMatch,
                      condition: compiled,
                    },
                  };
                  onUpdateActions(updated);
                  onDirtyChange?.(true);
                };

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className={LABEL_CLS}>Branch Condition</label>
                      <button
                        type="button"
                        onClick={() =>
                          setIfExprMode((prev) => ({ ...prev, [activeActionIdx]: !isExpr }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {isExpr ? <Sparkles size={11} /> : <Code size={11} />}
                        <span>{isExpr ? 'Visual Builder' : 'Expression'}</span>
                      </button>
                    </div>

                    {isExpr ? (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          placeholder="e.g. amount > 5000 && priority == 'High'"
                          value={activeAction.config?.condition || ''}
                          onChange={(e) => {
                            const updated = [...actions];
                            updated[activeActionIdx] = {
                              ...updated[activeActionIdx],
                              config: { ...(updated[activeActionIdx].config || {}), condition: e.target.value },
                            };
                            onUpdateActions(updated);
                            onDirtyChange?.(true);
                          }}
                          className={cn(INPUT_CLS, 'font-mono')}
                        />
                        <p className="text-[11px] text-zinc-400">
                          Evaluates against record fields, prior step outputs, KPIs, and rule outputs.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {vRows.length > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-zinc-500">Match</span>
                            <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                              {(['AND', 'OR'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => updateIfVisual(vRows, m)}
                                  className={cn(
                                    'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                                    matchType === m
                                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                  )}
                                >
                                  {m === 'AND' ? 'All (AND)' : 'Any (OR)'}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {vRows.map((row) => {
                          const selectedField = fields.find(
                            (f) => f.id === row.fieldId || f.name === row.fieldId
                          );
                          const operators = getFieldOperators(selectedField);
                          return (
                            <div
                              key={row.id}
                              className="p-2.5 bg-zinc-50/70 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2"
                            >
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={selectedField?.id || row.fieldId}
                                  onChange={(e) =>
                                    updateIfVisual(
                                      vRows.map((r) =>
                                        r.id === row.id ? { ...r, fieldId: e.target.value } : r
                                      )
                                    )
                                  }
                                  className={cn(INPUT_CLS, 'flex-1')}
                                >
                                  <option value="">Select field...</option>
                                  {fields
                                    .filter((f) => f.id)
                                    .map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.label || f.name || f.id}
                                      </option>
                                    ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateIfVisual(vRows.filter((r) => r.id !== row.id))
                                  }
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 cursor-pointer shrink-0"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                              <select
                                value={row.operator}
                                onChange={(e) =>
                                  updateIfVisual(
                                    vRows.map((r) =>
                                      r.id === row.id ? { ...r, operator: e.target.value } : r
                                    )
                                  )
                                }
                                className={INPUT_CLS}
                              >
                                {operators.map((op) => (
                                  <option key={op.value} value={op.value}>
                                    {op.label}
                                  </option>
                                ))}
                              </select>
                              {!['is_empty', 'is_not_empty'].includes(row.operator) && (
                                <input
                                  type={
                                    selectedField?.type === 'number' ||
                                    selectedField?.type === 'currency'
                                      ? 'number'
                                      : 'text'
                                  }
                                  value={row.value}
                                  onChange={(e) =>
                                    updateIfVisual(
                                      vRows.map((r) =>
                                        r.id === row.id ? { ...r, value: e.target.value } : r
                                      )
                                    )
                                  }
                                  placeholder="Match value..."
                                  className={INPUT_CLS}
                                />
                              )}
                            </div>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            updateIfVisual([
                              ...vRows,
                              {
                                id: `if-${Math.random().toString(36).slice(2, 8)}`,
                                fieldId: fields[0]?.id || '',
                                operator: 'equals',
                                value: '',
                              },
                            ])
                          }
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                          <Plus size={12} />
                          <span>Add condition</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {activeAction.type === 'SWITCH_CASE' && (
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Value to Match</label>
                  <input
                    type="text"
                    placeholder="e.g. {{trigger.record.category}}"
                    value={activeAction.config?.switchValue || ''}
                    onChange={(e) => {
                      const updated = [...actions];
                      updated[activeActionIdx] = {
                        ...updated[activeActionIdx],
                        config: { ...(updated[activeActionIdx].config || {}), switchValue: e.target.value },
                      };
                      onUpdateActions(updated);
                      onDirtyChange?.(true);
                    }}
                    className={cn(INPUT_CLS, 'font-mono')}
                  />
                </div>
              )}

              {activeAction.type === 'LOOP_FOREACH' && (
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>List / Array Path (max 100 items)</label>
                  <input
                    type="text"
                    placeholder="e.g. steps.0.output.rows"
                    value={activeAction.config?.arrayPath || ''}
                    onChange={(e) => {
                      const updated = [...actions];
                      updated[activeActionIdx] = {
                        ...updated[activeActionIdx],
                        config: { ...(updated[activeActionIdx].config || {}), arrayPath: e.target.value },
                      };
                      onUpdateActions(updated);
                      onDirtyChange?.(true);
                    }}
                    className={cn(INPUT_CLS, 'font-mono')}
                  />
                </div>
              )}

              {activeAction.type === 'DELAY' && (
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Pause Duration (seconds, max 30s inline)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={activeAction.config?.delaySeconds ?? 5}
                    onChange={(e) => {
                      const updated = [...actions];
                      updated[activeActionIdx] = {
                        ...updated[activeActionIdx],
                        config: {
                          ...(updated[activeActionIdx].config || {}),
                          delaySeconds: Math.min(30, Math.max(1, Number(e.target.value) || 1)),
                        },
                      };
                      onUpdateActions(updated);
                      onDirtyChange?.(true);
                    }}
                    className={INPUT_CLS}
                  />
                </div>
              )}

              {/* Clickable Data Variables Drawer */}
              <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowDataTokens((prev) => !prev)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Braces size={13} className="text-indigo-500" />
                    <span>Available Data Variables</span>
                  </span>
                  {showDataTokens ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                {showDataTokens && (
                  <div className="mt-2 space-y-2.5 max-h-52 overflow-y-auto pr-1 custom-scrollbar">
                    <p className="text-[11px] text-zinc-400">
                      Click any variable to copy its token and paste it into a field above.
                    </p>
                    {variableGroups.map((group) => (
                      <div key={group.label} className="space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                          {group.label}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {group.items.map((item) => (
                            <button
                              key={item.token}
                              type="button"
                              onClick={() => copyToken(item.token)}
                              title={`Copy ${item.token}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors cursor-pointer"
                            >
                              <span className="truncate max-w-[180px]">{item.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {actionSubTab === 'reliability' && (
            <div className="space-y-4">
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Control how this step behaves if an external service times out or returns an error.
              </p>

              <div className="space-y-1.5">
                <label className={LABEL_CLS}>On step failure</label>
                <select
                  value={activeAction.onError || 'stop'}
                  onChange={(e) => {
                    const updated = [...actions];
                    updated[activeActionIdx] = { ...updated[activeActionIdx], onError: e.target.value };
                    onUpdateActions(updated);
                    onDirtyChange?.(true);
                  }}
                  className={INPUT_CLS}
                >
                  <option value="stop">Stop automation</option>
                  <option value="continue">Continue to next step</option>
                  <option value="dead_letter">Send to Dead-Letter Queue</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLS}>Auto-retries (exponential backoff)</label>
                <select
                  value={activeAction.config?.maxRetries ?? 0}
                  onChange={(e) => {
                    const updated = [...actions];
                    updated[activeActionIdx] = {
                      ...updated[activeActionIdx],
                      config: { ...(updated[activeActionIdx].config || {}), maxRetries: Number(e.target.value) },
                    };
                    onUpdateActions(updated);
                    onDirtyChange?.(true);
                  }}
                  className={INPUT_CLS}
                >
                  <option value={0}>No retries</option>
                  <option value={1}>1 retry</option>
                  <option value={2}>2 retries</option>
                  <option value={3}>3 retries (recommended)</option>
                  <option value={5}>5 retries</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLS}>Idempotency Key (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. {{trigger.record.id}}"
                  value={activeAction.config?.idempotencyKey || ''}
                  onChange={(e) => {
                    const updated = [...actions];
                    updated[activeActionIdx] = {
                      ...updated[activeActionIdx],
                      config: { ...(updated[activeActionIdx].config || {}), idempotencyKey: e.target.value },
                    };
                    onUpdateActions(updated);
                    onDirtyChange?.(true);
                  }}
                  className={cn(INPUT_CLS, 'font-mono')}
                />
                <p className="text-[11px] text-zinc-400">
                  Prevents duplicate execution if the same event is delivered more than once.
                </p>
              </div>
            </div>
          )}

          {actionSubTab === 'output' && activeActionSimLog && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Dry-Run Step Result
                </span>
                <span className="text-[11px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  {activeActionSimLog.status}
                </span>
              </div>
              <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto max-h-72 custom-scrollbar whitespace-pre-wrap break-all">
                {JSON.stringify(activeActionSimLog.output || activeActionSimLog, null, 2)}
              </pre>
            </div>
          )}
        </div>
      );
    }

    // 4. RULE SETTINGS (default / canvas background click)
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
            <Settings2 size={16} />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Automation
            </div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              General Settings
            </h3>
          </div>
        </div>

        <div className="space-y-3.5">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Name</label>
            <input
              type="text"
              value={selectedRule.name || ''}
              onChange={(e) => onUpdateRuleProperty({ name: e.target.value })}
              className={INPUT_CLS}
              placeholder="e.g. Escalate High-Priority Tickets"
            />
          </div>

          <div className="space-y-1">
            <label className={LABEL_CLS}>Description</label>
            <textarea
              rows={2}
              value={selectedRule.description || ''}
              onChange={(e) => onUpdateRuleProperty({ description: e.target.value })}
              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 resize-none"
              placeholder="Briefly describe what this automation does..."
            />
          </div>

          {mode === 'global' && (
            <div className="space-y-1">
              <label className={LABEL_CLS}>Scope / Source Module</label>
              <select
                value={selectedRule?.moduleId || ''}
                onChange={(e) => {
                  const nextModId = e.target.value || null;
                  const nextTriggers =
                    Array.isArray(selectedRule?.triggers) && selectedRule.triggers.length > 0
                      ? [{ ...selectedRule.triggers[0], moduleId: nextModId }, ...selectedRule.triggers.slice(1)]
                      : selectedRule?.triggers;
                  onUpdateRuleProperty({
                    moduleId: nextModId,
                    ...(nextTriggers ? { triggers: nextTriggers } : {}),
                  });
                }}
                className={INPUT_CLS}
              >
                <option value="">Global (Workspace-wide)</option>
                {modules.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
            <div>
              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Automation Status
              </div>
              <div className="text-[11px] text-zinc-500">
                {selectedRule.isActive !== false ? 'Active — listening for triggers' : 'Paused — will not run'}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => onToggleActive(selectedRule, e)}
              className="cursor-pointer"
              title={selectedRule.isActive !== false ? 'Pause automation' : 'Activate automation'}
            >
              {selectedRule.isActive !== false ? (
                <ToggleRight className="w-8 h-8 text-emerald-500" />
              ) : (
                <ToggleLeft className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
              )}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-zinc-400 leading-relaxed pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
          Tip: Click any step on the canvas to inspect and configure it directly.
        </p>
      </div>
    );
  };

  return (
    <aside
      style={{ width }}
      className="relative flex-shrink-0 bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col"
    >
      {/* Left Resize Handle */}
      <div
        onMouseDown={onStartResize}
        className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
        title="Drag to resize inspector"
      />

      {/* Unified Google-Style h-11 Tab Header */}
      <div className="h-11 px-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1 shrink-0">
        <div
          className={cn(
            'flex-1 grid gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg',
            draftMode ? 'grid-cols-2' : 'grid-cols-4'
          )}
        >
          <button
            type="button"
            onClick={() => onTabChange('inspector')}
            className={cn(
              'py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate',
              activeTab === 'inspector'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
            )}
          >
            Inspector
          </button>
          <button
            type="button"
            onClick={() => onTabChange('dryrun')}
            className={cn(
              'py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate',
              activeTab === 'dryrun'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
            )}
          >
            Test
          </button>
          {!draftMode && (
            <>
              <button
                type="button"
                onClick={() => {
                  onTabChange('runs');
                  onRefreshRuns();
                }}
                className={cn(
                  'py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate',
                  activeTab === 'runs'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                Runs
              </button>
              <button
                type="button"
                onClick={() => {
                  onTabChange('dlq');
                  onRefreshDlq();
                }}
                className={cn(
                  'py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate',
                  activeTab === 'dlq'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                DLQ
              </button>
            </>
          )}
        </div>

        {activeTab === 'inspector' && selectedTarget.type !== 'settings' && (
          <button
            type="button"
            onClick={() => onSelectTarget({ type: 'settings' })}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Automation general settings"
          >
            <Settings2 size={14} />
          </button>
        )}

        <button
          type="button"
          onClick={onCollapse}
          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          title="Collapse inspector"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto custom-scrollbar">
        {activeTab === 'inspector' ? (
          renderInspectorBody()
        ) : activeTab === 'dryrun' ? (
          <div className="flex-grow flex flex-col gap-3 min-h-0">
            <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              <strong>Safe Dry-Run:</strong> Tests your filter and every step without writing records, sending emails, or calling external webhooks.
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className={LABEL_CLS}>Sample Trigger Record (JSON)</label>
                <div className="flex items-center gap-1">
                  {!draftMode && (selectedRule?.moduleId || moduleId) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!showSampleRecordMenu) onFetchSampleRecords();
                        setShowSampleRecordMenu((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-[11px] font-medium transition-colors cursor-pointer"
                      title="Load a real recent record from this module"
                    >
                      <Database size={11} />
                      <span>Load record</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSimInputJson(generateSampleJsonFromFields(fields));
                      toast.success('Generated sample payload from module fields');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-medium transition-colors cursor-pointer"
                    title="Auto-fill sample JSON from module fields"
                  >
                    <Wand2 size={11} />
                    <span>Auto-fill</span>
                  </button>
                </div>
              </div>

              {showSampleRecordMenu && (
                <div className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-zinc-400 px-1">
                    <span>Recent Records</span>
                    <button
                      type="button"
                      onClick={() => setShowSampleRecordMenu(false)}
                      className="hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {loadingSampleRecords ? (
                    <div className="py-3 flex items-center justify-center gap-1.5 text-xs text-zinc-400">
                      <RefreshCw size={12} className="animate-spin text-indigo-500" />
                      <span>Loading records...</span>
                    </div>
                  ) : sampleRecords.length === 0 ? (
                    <p className="text-[11px] text-zinc-400 text-center py-2">
                      No recent records found in this module.
                    </p>
                  ) : (
                    <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                      {sampleRecords.map((rec) => {
                        const dataObj = rec.data && typeof rec.data === 'object' ? rec.data : rec;
                        const label =
                          dataObj.name ||
                          dataObj.title ||
                          dataObj.subject ||
                          dataObj.email ||
                          `Record ${String(rec.id || '').slice(0, 8)}`;
                        return (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => {
                              const payload = { id: rec.id, ...dataObj };
                              setSimInputJson(JSON.stringify(payload, null, 2));
                              setShowSampleRecordMenu(false);
                              toast.success(`Loaded "${label}" into simulator`);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                          >
                            <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              {String(label)}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                              {String(rec.id || '').slice(0, 6)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <textarea
                value={simInputJson}
                onChange={(e) => setSimInputJson(e.target.value)}
                rows={5}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                placeholder='{"status": "New", "amount": 5000}'
              />
            </div>

            <button
              type="button"
              onClick={onRunDryRun}
              disabled={isSimulating}
              className="w-full h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {isSimulating ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
              <span>{isSimulating ? 'Running simulation...' : 'Run Dry-Run Test'}</span>
            </button>

            {simResult && (
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar pt-1">
                <div
                  className={cn(
                    'p-2.5 rounded-xl border text-xs flex items-center justify-between',
                    simResult.status === 'SUCCESS'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : simResult.status === 'SKIPPED'
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  )}
                >
                  <span className="font-semibold">Result: {simResult.status || 'COMPLETED'}</span>
                  {typeof simResult.durationMs === 'number' && (
                    <span className="text-[11px] font-mono">{simResult.durationMs}ms</span>
                  )}
                </div>
                {simResult.reason && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 px-1">{simResult.reason}</p>
                )}
                <div className="space-y-2">
                  {((simResult.stepLogs as any[]) || []).map((step, sIdx) => {
                    const def = resolveActionDefinition(step.actionType);
                    return (
                      <div
                        key={sIdx}
                        className="p-2.5 bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {sIdx + 1}. {def?.label || step.actionType}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-semibold uppercase',
                              ['SUCCESS', 'SIMULATED', 'PASSED', 'SIMULATED_WRITE'].includes(
                                String(step.status || '').toUpperCase()
                              )
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : ['SKIPPED', 'WAITING'].includes(String(step.status || '').toUpperCase())
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            )}
                          >
                            {step.status}
                          </span>
                        </div>
                        {step.output && (
                          <pre className="p-2 bg-white dark:bg-zinc-950 rounded-lg text-[10px] font-mono text-zinc-600 dark:text-zinc-300 max-h-24 overflow-y-auto whitespace-pre-wrap break-all">
                            {JSON.stringify(step.output, null, 2)}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'runs' ? (
          <div className="flex-grow flex flex-col gap-3 min-h-0">
            <div className="flex items-center justify-between flex-shrink-0">
              <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Execution History
              </h4>
              <button
                type="button"
                onClick={onRefreshRuns}
                className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Refresh logs"
              >
                <RefreshCw size={13} className={loadingRuns ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {loadingRuns ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="animate-spin text-indigo-500 w-4 h-4" />
                  <span className="text-xs text-zinc-400">Loading runs...</span>
                </div>
              ) : runs.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-8">No execution history yet.</p>
              ) : (
                runs.map((run) => {
                  const st = String(run.status || '').toUpperCase();
                  const isSuccess = st === 'SUCCESS' || st === 'COMPLETED';
                  const isPending = st === 'RUNNING' || st === 'PENDING' || st === 'SKIPPED';
                  return (
                    <div
                      key={run.id}
                      className="bg-zinc-50/40 dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
                    >
                      <div
                        onClick={() => setExpandedRunId(expandedRunId === run.id ? null : run.id)}
                        className="p-3 flex items-center justify-between cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 select-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isSuccess ? (
                            <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                          ) : isPending ? (
                            <Clock size={14} className="text-amber-500 shrink-0" />
                          ) : (
                            <XCircle size={14} className="text-red-500 shrink-0" />
                          )}
                          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200 truncate">
                            {run.id.substring(0, 8)} · {st}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {run.completedAt && (
                            <span className="text-[11px] text-zinc-400 font-mono">
                              {Math.max(
                                0,
                                new Date(run.completedAt).getTime() - new Date(run.startedAt).getTime()
                              )}
                              ms
                            </span>
                          )}
                          {expandedRunId === run.id ? (
                            <ChevronUp size={13} className="text-zinc-400" />
                          ) : (
                            <ChevronDown size={13} className="text-zinc-400" />
                          )}
                        </div>
                      </div>

                      {expandedRunId === run.id && (
                        <div className="px-3 pb-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] text-zinc-500">
                              {run.triggerSource || 'EVENT'} ·{' '}
                              {new Date(run.startedAt).toLocaleTimeString()}
                            </p>
                            <button
                              type="button"
                              onClick={() => onReplayRun(run.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                            >
                              <RefreshCw size={10} />
                              Replay
                            </button>
                          </div>

                          {run.errorMessage && (
                            <div className="p-2 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-lg text-[11px] font-mono break-all">
                              {run.errorMessage}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {((run.stepLogs as any[]) || []).map((step, sIdx) => {
                              const def = resolveActionDefinition(step.actionType);
                              const stepSt = String(step.status || '').toUpperCase();
                              return (
                                <div
                                  key={sIdx}
                                  className="p-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-medium text-zinc-700 dark:text-zinc-200">
                                      {sIdx + 1}. {def?.label || step.actionType}
                                    </span>
                                    <span
                                      className={cn(
                                        'font-semibold uppercase text-[10px]',
                                        stepSt === 'SUCCESS'
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : stepSt === 'SKIPPED'
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-red-600 dark:text-red-400'
                                      )}
                                    >
                                      {stepSt}
                                    </span>
                                  </div>
                                  {step.output && (
                                    <pre className="p-1.5 bg-white dark:bg-zinc-950 rounded text-[10px] font-mono text-zinc-500 max-h-20 overflow-y-auto whitespace-pre-wrap break-all">
                                      {JSON.stringify(step.output)}
                                    </pre>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Quarantine & Dead-Letter Queue */
          <div className="flex-grow flex flex-col gap-4 min-h-0">
            <div className="flex items-center justify-between flex-shrink-0">
              <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Quarantine & Dead-Letter Queue
              </h4>
              <button
                type="button"
                onClick={onRefreshDlq}
                className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Refresh queue"
              >
                <RefreshCw size={13} className={loadingDlq ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
              {loadingDlq ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="animate-spin text-indigo-500 w-4 h-4" />
                  <span className="text-xs text-zinc-400">Loading queue...</span>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Quarantined Webhooks ({quarantineItems.length})
                    </div>
                    {quarantineItems.length === 0 ? (
                      <p className="text-xs text-zinc-400 py-2">No quarantined payloads.</p>
                    ) : (
                      quarantineItems.map((item) => {
                        const isEditing = editingQuarantineId === item.id;
                        const isActionable = item.status === 'QUARANTINED' || item.status === 'PENDING';
                        const reasonText =
                          Array.isArray(item.reasons) && item.reasons.length > 0
                            ? item.reasons.join('; ')
                            : item.reason || '';
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 bg-zinc-50/60 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2"
                          >
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                {item.sourceName || item.sourceChannel || 'Webhook'}
                              </span>
                              <span
                                className={cn(
                                  'text-[10px] font-semibold uppercase shrink-0',
                                  item.status === 'RELEASED'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : item.status === 'REJECTED'
                                    ? 'text-zinc-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                )}
                              >
                                {item.status}
                              </span>
                            </div>
                            {reasonText && (
                              <p className="text-[11px] text-red-600 dark:text-red-400 break-words">
                                {reasonText}
                              </p>
                            )}
                            {isEditing ? (
                              <textarea
                                value={editingQuarantinePayload}
                                onChange={(e) => setEditingQuarantinePayload(e.target.value)}
                                rows={4}
                                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 font-mono text-[11px]"
                              />
                            ) : (
                              <pre className="p-2 bg-white dark:bg-zinc-950 rounded-lg text-[10px] font-mono text-zinc-500 max-h-20 overflow-y-auto whitespace-pre-wrap break-all">
                                {JSON.stringify(item.payload, null, 2)}
                              </pre>
                            )}
                            {isActionable && (
                              <div className="flex items-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditingQuarantineId(null);
                                      setEditingQuarantinePayload('');
                                    } else {
                                      setEditingQuarantineId(item.id);
                                      setEditingQuarantinePayload(
                                        JSON.stringify(item.payload || {}, null, 2)
                                      );
                                    }
                                  }}
                                  className="px-2 py-1 rounded-md text-[11px] font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  {isEditing ? 'Cancel Edit' : 'Edit JSON'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onReleaseQuarantine(item.id)}
                                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                >
                                  Release
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectQuarantine(item.id)}
                                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Durable / Dead-Letter Jobs ({queueJobs.length})
                    </div>
                    {queueJobs.length === 0 ? (
                      <p className="text-xs text-zinc-400 py-2">No queued or dead-letter jobs.</p>
                    ) : (
                      queueJobs.map((job) => (
                        <div
                          key={job.id}
                          className="p-2.5 bg-zinc-50/60 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              {job.name || job.actionType || 'Scheduled Job'}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] font-semibold uppercase shrink-0',
                                job.status === 'COMPLETED'
                                  ? 'text-emerald-600'
                                  : job.status === 'DEAD_LETTER' || job.status === 'FAILED'
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                              )}
                            >
                              {job.status}
                            </span>
                          </div>
                          {job.lastError && (
                            <p className="text-[11px] text-red-600 dark:text-red-400 break-words">
                              {job.lastError}
                            </p>
                          )}
                          <div className="flex items-center justify-between text-[11px] text-zinc-400">
                            <span>
                              Retries: {job.retryCount ?? 0}/{job.maxRetries ?? 3}
                            </span>
                            {job.status !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => onReplayQueueJob(job.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer"
                              >
                                <RefreshCw size={10} />
                                Replay
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
