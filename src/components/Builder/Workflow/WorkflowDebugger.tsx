import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Play,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  RefreshCw,
  FlaskConical,
  History,
  Sparkles,
} from 'lucide-react';
import { Workflow, WorkflowNode } from '../../../types/platform';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';

export interface SimulationStep {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: 'PASSED' | 'SIMULATED_WRITE' | 'WAITING' | 'WAITING_APPROVAL' | 'FAILED' | 'SKIPPED';
  durationMs: number;
  conditionEvaluated?: string;
  inputSnapshot?: Record<string, any>;
  output?: any;
  error?: string;
}

export interface SimulationPayload {
  success: boolean;
  dryRun: true;
  traversedNodeIds: string[];
  traversedEdgeIds: string[];
  finalNodeIds: string[];
  steps: SimulationStep[];
  finalContext: Record<string, any>;
  warnings: string[];
}

interface WorkflowRunItem {
  id: string;
  status: string;
  triggerSource: string;
  workflowVersion: number;
  currentNodeId?: string;
  startedAt: string;
  completedAt?: string | null;
  errorMessage?: string | null;
  inputData?: Record<string, any>;
  stepLogs?: any[];
  stepOutputs?: Record<string, any>;
}

interface WorkflowDebuggerProps {
  workflow: Workflow;
  fields: any[];
  selectedNodeId?: string | null;
  onHighlightNode?: (nodeId: string) => void;
  onTraceUpdate?: (nodeStatuses: Record<string, 'passed' | 'simulated_write' | 'waiting' | 'failed'>) => void;
}

export const WorkflowDebugger: React.FC<WorkflowDebuggerProps> = ({
  workflow,
  fields,
  selectedNodeId,
  onHighlightNode,
  onTraceUpdate,
}) => {
  const { session } = useAuth();
  const { tenant: currentTenant } = usePlatform();
  const [activeTab, setActiveTab] = useState<'dryrun' | 'history' | 'checker'>('dryrun');
  const [inputMode, setInputMode] = useState<'fields' | 'json'>('fields');
  const [formValues, setFormValues] = useState<Record<string, any>>({ status: 'New', priority: 'High', amount: 1500 });
  const [mockJson, setMockJson] = useState<string>(JSON.stringify({ status: 'New', priority: 'High', amount: 1500 }, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<SimulationPayload | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const [expandedStepIdx, setExpandedStepIdx] = useState<number | null>(null);

  // Real execution history
  const [runs, setRuns] = useState<WorkflowRunItem[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<WorkflowRunItem | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);

  const authHeaders = useCallback(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.access_token) h['Authorization'] = `Bearer ${session.access_token}`;
    if (currentTenant?.id) h['x-tenant-id'] = currentTenant.id;
    return h;
  }, [session?.access_token, currentTenant?.id]);

  // Sync JSON <-> Fields cleanly
  const handleSwitchMode = (mode: 'fields' | 'json') => {
    if (mode === 'json') {
      setMockJson(JSON.stringify(formValues, null, 2));
      setJsonError(null);
    } else {
      try {
        const parsed = JSON.parse(mockJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setFormValues(parsed);
        }
        setJsonError(null);
      } catch {
        setJsonError('Fix JSON syntax before switching to Fields view.');
        return;
      }
    }
    setInputMode(mode);
  };

  // Accurate Flow Checker reading canonical node.name & node.config.actionType
  const checkerIssues = useMemo(() => {
    const issues: { nodeId?: string; severity: 'error' | 'warning'; title: string; detail: string }[] = [];
    const nodes: WorkflowNode[] = workflow.nodes || [];
    const edges = workflow.edges || [];

    const startNodes = nodes.filter((n) => n.type === 'START');
    if (startNodes.length === 0) {
      issues.push({ severity: 'error', title: 'Missing Trigger step', detail: 'Add a Trigger step so this workflow knows where to start.' });
    }

    for (const node of nodes) {
      if (node.type === 'ZONE') continue;
      const label = node.name || node.type;
      const outgoing = edges.filter((e) => e.source === node.id);
      const incoming = edges.filter((e) => e.target === node.id);

      if (node.type !== 'START' && incoming.length === 0) {
        issues.push({
          nodeId: node.id,
          severity: 'warning',
          title: `Unreachable step: ${label}`,
          detail: 'This step has no incoming connection and will never run.',
        });
      }

      if (node.type === 'ACTION') {
        const actionType = node.config?.actionType;
        if (!actionType) {
          issues.push({
            nodeId: node.id,
            severity: 'error',
            title: `Action not configured: ${label}`,
            detail: 'Choose an action from the library for this step.',
          });
        }
      }

      if (node.type === 'DECISION' && outgoing.length < 2) {
        issues.push({
          nodeId: node.id,
          severity: 'warning',
          title: `Decision needs branches: ${label}`,
          detail: 'Add at least two outgoing paths so the decision can route records.',
        });
      }

      if (node.type === 'APPROVAL' && outgoing.length === 0) {
        issues.push({
          nodeId: node.id,
          severity: 'warning',
          title: `Approval has no next step: ${label}`,
          detail: 'Connect Approved and Rejected paths after this approval gate.',
        });
      }

      if (node.type === 'CODE_TRANSFORM' && !node.config?.code?.trim()) {
        issues.push({
          nodeId: node.id,
          severity: 'error',
          title: `Empty Transform step: ${label}`,
          detail: 'Provide a JavaScript transform snippet or remove this step.',
        });
      }
    }

    return issues;
  }, [workflow]);

  // Execute safe server-side dry-run or isolated step test
  const runSimulation = async (targetNodeId?: string) => {
    setSimError(null);
    let payload: Record<string, any> = formValues;
    if (inputMode === 'json') {
      try {
        payload = JSON.parse(mockJson);
        setJsonError(null);
      } catch {
        setJsonError('Invalid JSON payload.');
        return;
      }
    }

    setIsSimulating(true);
    try {
      const wfId = workflow.id || 'draft';
      const res = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(wfId)}/simulate`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          input: payload,
          name: workflow.name,
          moduleId: workflow.moduleId,
          nodes: workflow.nodes,
          edges: workflow.edges,
          targetNodeId,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Simulation failed (HTTP ${res.status})`);
      }
      const data: SimulationPayload = await res.json();
      setSimResult(data);

      // Push canvas overlay highlights
      if (onTraceUpdate) {
        const statusMap: Record<string, 'passed' | 'simulated_write' | 'waiting' | 'failed'> = {};
        for (const s of data.steps || []) {
          if (s.status === 'FAILED') statusMap[s.nodeId] = 'failed';
          else if (s.status === 'SIMULATED_WRITE') statusMap[s.nodeId] = 'simulated_write';
          else if (s.status === 'WAITING' || s.status === 'WAITING_APPROVAL') statusMap[s.nodeId] = 'waiting';
          else statusMap[s.nodeId] = 'passed';
        }
        onTraceUpdate(statusMap);
      }
    } catch (err: any) {
      setSimError(err?.message || 'Could not run simulation.');
    } finally {
      setIsSimulating(false);
    }
  };

  // Load real persisted runs
  const fetchRuns = useCallback(async () => {
    if (!workflow.id || workflow.id.startsWith('wf_') || workflow.id.startsWith('workflow_')) {
      setRuns([]);
      return;
    }
    setLoadingRuns(true);
    setRunsError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(workflow.id)}/runs?limit=25`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setRuns(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setRunsError(err?.message || 'Failed to load run history');
    } finally {
      setLoadingRuns(false);
    }
  }, [workflow.id, authHeaders]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchRuns();
    }
  }, [activeTab, fetchRuns]);

  const handleReplayRun = async (runId: string) => {
    setReplayingId(runId);
    try {
      const res = await fetch(`${API_BASE_URL}/workflows/runs/${encodeURIComponent(runId)}/replay`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      if (res.ok) {
        await fetchRuns();
      }
    } finally {
      setReplayingId(null);
    }
  };

  const flatFields = useMemo(() => {
    const out: any[] = [];
    const walk = (arr: any[]) => {
      for (const f of arr || []) {
        if (f?.name) out.push(f);
        if (Array.isArray(f?.fields)) walk(f.fields);
      }
    };
    walk(fields);
    return out;
  }, [fields]);

  const errorCount = checkerIssues.filter((i) => i.severity === 'error').length;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 text-xs">
      {/* Sub-navigation Tabs */}
      <div className="flex items-center border-b border-zinc-200 dark:border-zinc-800 px-3 pt-2 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('dryrun')}
          className={cn(
            'px-2.5 py-1.5 rounded-t-lg font-medium flex items-center gap-1.5 border-b-2 transition-colors',
            activeTab === 'dryrun'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          )}
        >
          <FlaskConical size={12} />
          Dry Run
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={cn(
            'px-2.5 py-1.5 rounded-t-lg font-medium flex items-center gap-1.5 border-b-2 transition-colors',
            activeTab === 'history'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          )}
        >
          <History size={12} />
          Run History
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('checker')}
          className={cn(
            'px-2.5 py-1.5 rounded-t-lg font-medium flex items-center gap-1.5 border-b-2 transition-colors',
            activeTab === 'checker'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
          )}
        >
          <ShieldAlert size={12} />
          Checks
          {checkerIssues.length > 0 && (
            <span
              className={cn(
                'px-1.5 py-0.2 rounded-full text-[10px] font-semibold',
                errorCount > 0
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              )}
            >
              {checkerIssues.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: SERVER-SIDE DRY RUN & STEP TESTER */}
      {activeTab === 'dryrun' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <Sparkles size={13} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Safe Sandbox Mode:</strong> External writes (emails, webhooks, connectors, record updates) are intercepted and simulated without touching live data.
            </span>
          </div>

          {/* Input Mode Switcher */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Sample Trigger Data</span>
              <div className="flex bg-zinc-100 dark:bg-zinc-800 rounded-lg p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('fields')}
                  className={cn(
                    'px-2 py-0.5 rounded-md font-medium transition-colors',
                    inputMode === 'fields' ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs' : 'text-zinc-500'
                  )}
                >
                  Fields
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('json')}
                  className={cn(
                    'px-2 py-0.5 rounded-md font-medium transition-colors',
                    inputMode === 'json' ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs' : 'text-zinc-500'
                  )}
                >
                  JSON
                </button>
              </div>
            </div>

            {inputMode === 'fields' ? (
              <div className="space-y-2">
                {(flatFields.length > 0 ? flatFields.slice(0, 8) : [
                  { name: 'status', label: 'Status' },
                  { name: 'priority', label: 'Priority' },
                  { name: 'amount', label: 'Amount' },
                ]).map((f) => (
                  <div key={f.name} className="space-y-1">
                    <label className="text-[11px] text-zinc-500 dark:text-zinc-400">{f.label || f.name}</label>
                    <input
                      type="text"
                      value={formValues[f.name] ?? ''}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <textarea
                rows={6}
                value={mockJson}
                onChange={(e) => setMockJson(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] text-zinc-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-indigo-500"
              />
            )}
            {jsonError && <p className="text-[11px] text-rose-600">{jsonError}</p>}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSimulating}
              onClick={() => runSimulation()}
              className="flex-1 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play size={12} />
              {isSimulating ? 'Simulating...' : 'Run Dry-Run'}
            </button>
            {selectedNodeId && (
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => runSimulation(selectedNodeId)}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium cursor-pointer"
                title="Run an isolated unit test on the currently selected step"
              >
                Test Step
              </button>
            )}
          </div>

          {simError && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-2.5 text-rose-700 dark:text-rose-300 text-[11px]">
              {simError}
            </div>
          )}

          {/* Simulation Trace */}
          {simResult && (
            <div className="space-y-2.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                  Execution Trace ({simResult.steps.length} steps)
                </span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                    simResult.success
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  )}
                >
                  {simResult.success ? 'Passed' : 'Failed'}
                </span>
              </div>

              {simResult.warnings.map((w, idx) => (
                <div key={idx} className="rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-2 text-[11px] text-amber-800 dark:text-amber-200">
                  {w}
                </div>
              ))}

              <div className="space-y-1.5">
                {simResult.steps.map((step, idx) => {
                  const isExpanded = expandedStepIdx === idx;
                  return (
                    <div
                      key={`${step.nodeId}-${idx}`}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedStepIdx(isExpanded ? null : idx);
                          onHighlightNode?.(step.nodeId);
                        }}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {step.status === 'FAILED' ? (
                            <XCircle size={13} className="text-rose-500 shrink-0" />
                          ) : step.status === 'SIMULATED_WRITE' ? (
                            <AlertTriangle size={13} className="text-amber-500 shrink-0" />
                          ) : step.status === 'WAITING' || step.status === 'WAITING_APPROVAL' ? (
                            <Clock size={13} className="text-violet-500 shrink-0" />
                          ) : (
                            <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                          )}
                          <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{step.nodeName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {step.status === 'SIMULATED_WRITE' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-semibold">
                              MOCK WRITE
                            </span>
                          )}
                          <span className="text-[10px] text-zinc-400">{step.durationMs}ms</span>
                          {isExpanded ? <ChevronDown size={12} className="text-zinc-400" /> : <ChevronRight size={12} className="text-zinc-400" />}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-2.5 pb-2.5 pt-1 border-t border-zinc-200/70 dark:border-zinc-800 space-y-1.5">
                          {step.conditionEvaluated && (
                            <div className="text-[10px] text-zinc-500">
                              Condition matched: <code className="text-indigo-600 dark:text-indigo-400">{step.conditionEvaluated}</code>
                            </div>
                          )}
                          {step.error && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{step.error}</div>
                          )}
                          {step.output !== undefined && (
                            <pre className="p-2 rounded-lg bg-zinc-900 text-zinc-100 text-[10px] overflow-x-auto max-h-40">
                              {JSON.stringify(step.output, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REAL EXECUTION HISTORY & REPLAY */}
      {activeTab === 'history' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Recent Runs</span>
            <button
              type="button"
              onClick={fetchRuns}
              className="p-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
              title="Refresh runs"
            >
              <RefreshCw size={12} className={loadingRuns ? 'animate-spin' : ''} />
            </button>
          </div>

          {runsError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
              {runsError}
            </div>
          )}

          {!loadingRuns && runs.length === 0 && (
            <div className="text-center py-8 text-zinc-500 dark:text-zinc-400 space-y-1">
              <History size={20} className="mx-auto text-zinc-300 dark:text-zinc-700" />
              <p className="font-medium text-zinc-700 dark:text-zinc-300">No live runs recorded yet</p>
              <p className="text-[11px]">Runs triggered by records, webhooks, or the API appear here.</p>
            </div>
          )}

          <div className="space-y-1.5">
            {runs.map((run) => {
              const isSelected = selectedRun?.id === run.id;
              return (
                <div
                  key={run.id}
                  className={cn(
                    'rounded-xl border transition-colors overflow-hidden',
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedRun(isSelected ? null : run)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full shrink-0',
                            run.status === 'COMPLETED'
                              ? 'bg-emerald-500'
                              : run.status === 'FAILED'
                                ? 'bg-rose-500'
                                : run.status === 'WAITING_APPROVAL' || run.status === 'WAITING'
                                  ? 'bg-amber-500'
                                  : 'bg-indigo-500'
                          )}
                        />
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {run.status} · v{run.workflowVersion}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {run.triggerSource} · {new Date(run.startedAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={replayingId === run.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReplayRun(run.id);
                      }}
                      className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[10px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                      title="Replay this run"
                    >
                      <RotateCcw size={10} />
                      {replayingId === run.id ? '...' : 'Replay'}
                    </button>
                  </button>

                  {isSelected && (
                    <div className="px-3 pb-3 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
                      {run.errorMessage && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400">{run.errorMessage}</div>
                      )}
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Step Logs</div>
                      <pre className="p-2 rounded-lg bg-zinc-900 text-zinc-100 text-[10px] overflow-x-auto max-h-48">
                        {JSON.stringify(run.stepLogs || [], null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FLOW CHECKER */}
      {activeTab === 'checker' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {checkerIssues.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 text-center space-y-1">
              <CheckCircle2 size={20} className="mx-auto text-emerald-600 dark:text-emerald-400" />
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">All checks passed</p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Your workflow steps and connections look healthy.</p>
            </div>
          ) : (
            checkerIssues.map((issue, i) => (
              <button
                key={i}
                type="button"
                onClick={() => issue.nodeId && onHighlightNode?.(issue.nodeId)}
                className={cn(
                  'w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer',
                  issue.severity === 'error'
                    ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/10 hover:bg-rose-50'
                    : 'border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 hover:bg-amber-50'
                )}
              >
                <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                  {issue.severity === 'error' ? (
                    <XCircle size={13} className="text-rose-600 shrink-0" />
                  ) : (
                    <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                  )}
                  <span className="truncate">{issue.title}</span>
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 pl-5">{issue.detail}</p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
