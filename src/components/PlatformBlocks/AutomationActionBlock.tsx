import React, { useEffect, useState } from 'react';
import {
  Zap,
  Play,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { AutomationBlockConfig, PlatformBlockRuntimeProps } from './types';

const VARIANT_BTN: Record<string, string> = {
  primary: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  secondary: 'bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900',
  emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  amber: 'bg-amber-600 hover:bg-amber-700 text-white',
  rose: 'bg-rose-600 hover:bg-rose-700 text-white',
};

export const AutomationActionBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: AutomationBlockConfig = (field.automationConfig as AutomationBlockConfig) || {};
  const automationId = cfg.automationId || (field as any).automationId || '';

  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [runs, setRuns] = useState<any[]>([]);
  const [showRuns, setShowRuns] = useState(false);

  const loadRuns = async () => {
    if (editMode || !automationId || !recordId || cfg.showRunHistory === false) return;
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/automations/runs/record/${recordId}`);
      const list = Array.isArray(res) ? res : Array.isArray(res?.runs) ? res.runs : [];
      setRuns(list.filter((r: any) => !automationId || r.automationId === automationId).slice(0, 5));
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    loadRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, automationId, recordId, editMode]);

  const executeAutomation = async () => {
    if (!automationId || readonly) return;
    setConfirmOpen(false);
    setRunning(true);
    setStatusMsg(null);
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/automations/${automationId}/trigger`, {
        method: 'POST',
        body: JSON.stringify({
          recordId: recordId || undefined,
          inputs: {
            ...(cfg.staticInputs || {}),
            triggeredByBlock: field.id,
            recordSnapshot: recordData || {},
          },
        }),
      });
      setStatusMsg({
        type: 'success',
        text: res?.message || 'Automation triggered successfully',
      });
      setTimeout(loadRuns, 1200);
    } catch (e: any) {
      setStatusMsg({
        type: 'error',
        text: e.message || 'Failed to trigger automation',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleTriggerClick = () => {
    if (!automationId || readonly || running) return;
    if (cfg.confirmBeforeRun) {
      setConfirmOpen(true);
    } else {
      executeAutomation();
    }
  };

  const btnStyle = VARIANT_BTN[cfg.variant || 'primary'] || VARIANT_BTN.primary;
  const label = cfg.buttonLabel || field.label || 'Run Automation';

  if (editMode) {
    return (
      <div className="p-3.5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Zap size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">{label}</div>
            <div className="text-[10px] text-zinc-500 truncate">
              {cfg.automationName || (automationId ? `Automation ${automationId.slice(0, 8)}` : 'Select an automation in Inspector')}
            </div>
          </div>
        </div>
        <span className={cn('px-3 py-1.5 rounded-lg text-[10px] font-semibold shrink-0 flex items-center gap-1', btnStyle)}>
          <Play size={10} /> Run
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Zap size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || 'Automation Action'}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">
              {cfg.description || cfg.automationName || (automationId ? 'Ready to execute on this record' : 'No automation configured')}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!automationId || readonly || running}
          onClick={handleTriggerClick}
          className={cn(
            'px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 shadow-xs',
            btnStyle
          )}
        >
          {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
          {running ? 'Running...' : label}
        </button>
      </div>

      {confirmOpen && (
        <div className="px-3.5 py-3 border-t border-amber-500/20 bg-amber-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{cfg.confirmMessage || `Run "${cfg.automationName || label}" on this record?`}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={executeAutomation}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-600 text-white hover:bg-amber-700"
            >
              Confirm
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={cn(
            'px-3.5 py-2 border-t text-[11px] flex items-center gap-2',
            statusMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
          )}
        >
          {statusMsg.type === 'success' ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {cfg.showRunHistory !== false && runs.length > 0 && (
        <div className="border-t border-zinc-100 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setShowRuns((s) => !s)}
            className="w-full px-3.5 py-1.5 text-[10px] font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 flex items-center justify-between bg-zinc-50/60 dark:bg-zinc-900/40"
          >
            <span className="flex items-center gap-1.5">
              <Clock size={11} /> Recent Runs ({runs.length})
            </span>
            {showRuns ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {showRuns && (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {runs.map((run) => (
                <div key={run.id} className="px-3.5 py-2 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                    {run.status || 'COMPLETED'}
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {run.startedAt || run.createdAt ? new Date(run.startedAt || run.createdAt).toLocaleString() : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
