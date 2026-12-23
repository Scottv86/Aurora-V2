import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Scale,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  Loader2,
  Award,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { PlatformBlockRuntimeProps, RuleEvaluatorBlockConfig } from './types';

interface RuleEvalResponse {
  id?: string;
  name?: string;
  valid?: boolean;
  errors?: Array<{ ruleId?: string; ruleName?: string; message?: string; severity?: string }>;
  warnings?: Array<{ ruleId?: string; ruleName?: string; message?: string; severity?: string }>;
  info?: Array<{ ruleId?: string; ruleName?: string; message?: string; severity?: string }>;
  outputs?: Record<string, any>;
  triggeredActions?: any[];
}

export const RuleEvaluatorBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: RuleEvaluatorBlockConfig = (field.ruleEvaluatorConfig as RuleEvaluatorBlockConfig) || {};
  const rulesetId = cfg.rulesetId || '';

  const [result, setResult] = useState<RuleEvalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dataKey = useMemo(() => JSON.stringify(recordData || {}), [recordData]);

  const evaluate = useCallback(async () => {
    if (editMode || !rulesetId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<RuleEvalResponse>(
        tenantId,
        `/api/validations/${rulesetId}/evaluate`,
        {
          method: 'POST',
          body: JSON.stringify({
            data: recordData || {},
            isNewRecord: !recordId,
            includeTrace: cfg.showTrace !== false,
          }),
        }
      );
      setResult(res);
    } catch (e: any) {
      setError(e.message || 'Rule evaluation failed');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, rulesetId, dataKey, recordId, editMode, cfg.showTrace]);

  useEffect(() => {
    if (!editMode && rulesetId && cfg.autoEvaluate !== false) {
      const timer = setTimeout(evaluate, 350);
      return () => clearTimeout(timer);
    }
  }, [evaluate, editMode, rulesetId, cfg.autoEvaluate]);

  const errors = result?.errors || [];
  const warnings = result?.warnings || [];
  const infos = result?.info || [];
  const outputs = result?.outputs || {};
  const outputEntries = Object.entries(outputs);
  const isPassed = result ? errors.length === 0 : null;
  const highlightedScore = cfg.scoreOutputKey ? outputs[cfg.scoreOutputKey] : undefined;

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Scale size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Rules & Scoring Card'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {cfg.rulesetName || (rulesetId ? 'Ruleset linked' : 'Rules Studio • Select Ruleset in Inspector')}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            Live Policy
          </span>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-zinc-500">
          <span className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            Mode: {cfg.displayMode || 'card'}
          </span>
          <span className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            Auto-evaluate: {cfg.autoEvaluate !== false ? 'On' : 'Manual'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Scale size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || result?.name || 'Rules & Scoring Card'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {cfg.rulesetName || result?.name || 'Rules Studio Evaluation'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isPassed !== null && (
            <span
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1',
                isPassed
                  ? warnings.length > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              )}
            >
              {isPassed ? (
                warnings.length > 0 ? (
                  <>
                    <AlertTriangle size={11} /> {warnings.length} Warning{warnings.length > 1 ? 's' : ''}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={11} /> Compliant
                  </>
                )
              ) : (
                <>
                  <XCircle size={11} /> {errors.length} Blocking
                </>
              )}
            </span>
          )}
          <button
            type="button"
            disabled={!rulesetId || loading}
            onClick={evaluate}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 hover:bg-indigo-500/10 disabled:opacity-40 transition-colors"
            title="Re-evaluate rules"
          >
            {loading ? <Loader2 size={13} className="animate-spin text-indigo-500" /> : <RefreshCw size={13} />}
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {!rulesetId ? (
          <div className="text-center py-4 text-xs text-zinc-400">
            No Rules Studio ruleset bound to this block yet.
          </div>
        ) : error ? (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <XCircle size={13} /> <span>{error}</span>
          </div>
        ) : !result ? (
          <div className="text-center py-4 text-xs text-zinc-400 flex items-center justify-center gap-2">
            {loading ? (
              <>
                <Loader2 size={13} className="animate-spin" /> Evaluating ruleset...
              </>
            ) : (
              <button
                type="button"
                onClick={evaluate}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                Run Evaluation
              </button>
            )}
          </div>
        ) : (
          <>
            {highlightedScore !== undefined && (
              <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  <Award size={16} className="text-indigo-600 dark:text-indigo-400" />
                  <span>{cfg.scoreOutputKey}</span>
                </div>
                <span className="text-lg font-black text-indigo-700 dark:text-indigo-300">
                  {String(highlightedScore)}
                </span>
              </div>
            )}

            {cfg.showOutputs !== false && outputEntries.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {outputEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50"
                  >
                    <div className="text-[10px] text-zinc-500 truncate">{k}</div>
                    <div className="text-xs font-bold text-zinc-900 dark:text-white truncate mt-0.5">
                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(errors.length > 0 || warnings.length > 0 || infos.length > 0) && (
              <div className="space-y-1.5">
                {errors.map((e, i) => (
                  <div
                    key={`err-${i}`}
                    className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2"
                  >
                    <XCircle size={13} className="shrink-0 mt-0.5" />
                    <div>
                      {e.ruleName && <span className="font-bold mr-1">{e.ruleName}:</span>}
                      <span>{e.message || 'Validation failed'}</span>
                    </div>
                  </div>
                ))}
                {warnings.map((w, i) => (
                  <div
                    key={`warn-${i}`}
                    className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2"
                  >
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <div>
                      {w.ruleName && <span className="font-bold mr-1">{w.ruleName}:</span>}
                      <span>{w.message}</span>
                    </div>
                  </div>
                ))}
                {infos.map((inf, i) => (
                  <div
                    key={`info-${i}`}
                    className="px-3 py-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-800 dark:text-sky-300 text-[11px] flex items-start gap-2"
                  >
                    <Info size={13} className="shrink-0 mt-0.5" />
                    <div>
                      {inf.ruleName && <span className="font-bold mr-1">{inf.ruleName}:</span>}
                      <span>{inf.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {errors.length === 0 && warnings.length === 0 && infos.length === 0 && outputEntries.length === 0 && (
              <div className="px-3 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>All policy rules passed for the current record data.</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
