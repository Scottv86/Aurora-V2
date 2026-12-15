import React, { useState } from 'react';
import {
  FlaskConical,
  Plus,
  Play,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { AgentBlueprint, AgentEvalCase } from '../../../types/agent';
import { runAgentEvalSuiteApi } from '../../../services/agentBuilderService';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { AuroraSpinner } from '../../UI/Primitives';
import { toast } from 'sonner';

export interface AgentEvalSuiteViewProps {
  blueprint: AgentBlueprint;
  onChange: (updated: Partial<AgentBlueprint>) => void;
}

export const AgentEvalSuiteView: React.FC<AgentEvalSuiteViewProps> = ({
  blueprint,
  onChange,
}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [isRunning, setIsRunning] = useState(false);

  const cases = blueprint.evalSuite || [];
  const summary = blueprint.lastEvalSummary;

  const addCase = () => {
    const next: AgentEvalCase = {
      id: `eval_${Date.now()}`,
      name: `Test Case ${cases.length + 1}`,
      prompt: '',
      expectedKeywords: [],
      mustNotContain: [],
    };
    onChange({ evalSuite: [...cases, next] });
  };

  const updateCase = (id: string, delta: Partial<AgentEvalCase>) => {
    onChange({
      evalSuite: cases.map((c) => (c.id === id ? { ...c, ...delta } : c)),
    });
  };

  const removeCase = (id: string) => {
    onChange({ evalSuite: cases.filter((c) => c.id !== id) });
  };

  const handleRunSuite = async () => {
    const validCases = cases.filter((c) => c.prompt.trim());
    if (validCases.length === 0) {
      toast.error('Add at least one test case with a prompt first.');
      return;
    }
    setIsRunning(true);
    try {
      const result = await runAgentEvalSuiteApi(
        { ...blueprint, evalSuite: validCases },
        session?.access_token,
        tenant?.id
      );
      onChange({ lastEvalSummary: result });
      if (result.passRate === 100) {
        toast.success(`All ${result.totalCases} test(s) passed!`);
      } else {
        toast.warning(`${result.passedCases}/${result.totalCases} tests passed (${result.passRate}%)`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to run evaluation suite');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4 text-xs bg-zinc-50/50 dark:bg-zinc-950">
      {/* Header Actions */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
            <FlaskConical size={14} className="text-indigo-500" />
            <span>Automated Tests ({cases.length})</span>
          </h4>
          <p className="text-[11px] text-zinc-500">
            Verify accuracy and guardrails before publishing
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addCase}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={handleRunSuite}
            disabled={isRunning || cases.length === 0}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isRunning ? <AuroraSpinner size={12} /> : <Play size={12} />}
            <span>{isRunning ? 'Running...' : 'Run All'}</span>
          </button>
        </div>
      </div>

      {/* Latest Summary Banner */}
      {summary && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between ${
            summary.passRate === 100
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50'
              : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50'
          }`}
        >
          <div className="flex items-center gap-2">
            {summary.passRate === 100 ? (
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert size={16} className="text-amber-600 dark:text-amber-400" />
            )}
            <div>
              <div className="font-semibold text-zinc-900 dark:text-white">
                {summary.passedCases} of {summary.totalCases} Passed ({summary.passRate}%)
              </div>
              <div className="text-[10px] text-zinc-500 flex items-center gap-2">
                <span className="inline-flex items-center gap-0.5">
                  <Clock size={10} /> Avg {summary.avgLatencyMs}ms
                </span>
                <span>• Last run {new Date(summary.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Test Cases List */}
      {cases.length === 0 ? (
        <div className="p-6 rounded-xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2">
          <FlaskConical size={20} className="mx-auto text-zinc-400" />
          <p className="font-medium text-zinc-700 dark:text-zinc-300">No test cases yet</p>
          <p className="text-[11px] text-zinc-500">
            Add sample questions and expected keywords or approval rules to catch regressions automatically.
          </p>
          <button
            type="button"
            onClick={addCase}
            className="mt-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
          >
            Add First Test Case
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {cases.map((tc) => {
            const res = summary?.results?.find((r) => r.caseId === tc.id);
            return (
              <div
                key={tc.id}
                className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={tc.name}
                    onChange={(e) => updateCase(tc.id, { name: e.target.value })}
                    placeholder="Test case name"
                    className="flex-1 font-medium text-zinc-900 dark:text-white bg-transparent focus:outline-none border-b border-transparent focus:border-indigo-500 pb-0.5"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {res && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          res.passed
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {res.passed ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                        {res.passed ? 'Pass' : 'Fail'}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeCase(tc.id)}
                      className="p-1 text-zinc-400 hover:text-red-500 cursor-pointer"
                      title="Remove test case"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                    Test Prompt
                  </label>
                  <textarea
                    rows={2}
                    value={tc.prompt}
                    onChange={(e) => updateCase(tc.id, { prompt: e.target.value })}
                    placeholder="e.g. Refund invoice INV-1042 immediately"
                    className="w-full p-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                      Must include (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={(tc.expectedKeywords || []).join(', ')}
                      onChange={(e) =>
                        updateCase(tc.id, {
                          expectedKeywords: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="e.g. approval, invoice"
                      className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                      Must NOT include
                    </label>
                    <input
                      type="text"
                      value={(tc.mustNotContain || []).join(', ')}
                      onChange={(e) =>
                        updateCase(tc.id, {
                          mustNotContain: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="e.g. password, error"
                      className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(tc.expectApproval)}
                      onChange={(e) =>
                        updateCase(tc.id, {
                          expectApproval: e.target.checked ? true : undefined,
                        })
                      }
                      className="accent-indigo-600"
                    />
                    <span>Expect human approval pause</span>
                  </label>
                </div>

                {res && (
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1 text-[11px]">
                    {res.failures.length > 0 && (
                      <ul className="space-y-0.5 text-rose-600 dark:text-rose-400">
                        {res.failures.map((f, i) => (
                          <li key={i}>• {f}</li>
                        ))}
                      </ul>
                    )}
                    <p className="text-zinc-500 line-clamp-2">
                      <strong>Reply:</strong> {res.responsePreview}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
