import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timer,
  Play,
  Square,
  Plus,
  Loader2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { PlatformBlockRuntimeProps, TimeTrackerBlockConfig } from './types';

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export const TimeTrackerBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: TimeTrackerBlockConfig = (field.timeTrackerConfig as TimeTrackerBlockConfig) || {};
  const rate = cfg.defaultHourlyRate ?? 150;
  const currency = cfg.currencySymbol || '$';

  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [logging, setLogging] = useState(false);
  const [hoursInput, setHoursInput] = useState('1.0');
  const [descInput, setDescInput] = useState('');
  const [isBillable, setIsBillable] = useState(cfg.defaultBillable !== false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadWip = useCallback(async () => {
    if (editMode || !recordId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/invoices/wip/record/${recordId}`);
      const list = Array.isArray(res) ? res : Array.isArray(res?.entries) ? res.entries : [];
      setEntries(list);
    } catch (e: any) {
      setError(e.message || 'Unable to load time entries');
    } finally {
      setLoading(false);
    }
  }, [tenantId, recordId, editMode]);

  useEffect(() => {
    loadWip();
  }, [loadWip]);

  useEffect(() => {
    if (timerRunning) {
      intervalRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [timerRunning]);

  const totals = useMemo(() => {
    let totalHours = 0;
    let billableAmount = 0;
    for (const e of entries) {
      const h = Number(e.hours ?? 0);
      totalHours += h;
      if (e.isBillable !== false) {
        billableAmount += h * Number(e.hourlyRate ?? rate);
      }
    }
    return { totalHours, billableAmount };
  }, [entries, rate]);

  const logHours = async (hrs: number, note?: string) => {
    if (!recordId || readonly || hrs <= 0) return;
    setLogging(true);
    setError(null);
    try {
      await platformApiFetch(tenantId, `/api/invoices/wip/record/${recordId}/log`, {
        method: 'POST',
        body: JSON.stringify({
          hours: Math.round(hrs * 100) / 100,
          description: note || descInput.trim() || 'Work logged on record',
          date: new Date().toISOString(),
          hourlyRate: rate,
          isBillable,
        }),
      });
      setDescInput('');
      await loadWip();
    } catch (e: any) {
      setError(e.message || 'Failed to log time');
    } finally {
      setLogging(false);
    }
  };

  const handleStopTimer = async () => {
    setTimerRunning(false);
    const hrs = Math.max(0.25, Math.round((elapsedSec / 3600) * 100) / 100);
    setElapsedSec(0);
    await logHours(hrs, descInput.trim() || `Timed session (${formatElapsed(elapsedSec)})`);
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Timer size={16} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Time & Billing Tracker'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Live Stopwatch & Billable WIP Log • Default {currency}{rate}/hr
            </div>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-indigo-600">
          00:00:00
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Timer size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Time & Billing Tracker'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {totals.totalHours.toFixed(2)} hrs logged • Billable {currency}
              {totals.billableAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {!readonly && cfg.allowLiveTimer !== false && recordId && (
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-zinc-700 dark:text-zinc-200 px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900">
              {formatElapsed(elapsedSec)}
            </span>
            {timerRunning ? (
              <button
                type="button"
                onClick={handleStopTimer}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1"
              >
                <Square size={11} /> Stop & Log
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTimerRunning(true)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1"
              >
                <Play size={11} /> Start Timer
              </button>
            )}
          </div>
        )}
      </div>

      <div className="p-3.5 space-y-3">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {!recordId ? (
          <div className="py-4 text-center text-xs text-zinc-400">
            Save this record first to log billable time entries.
          </div>
        ) : (
          <>
            {!readonly && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0.1}
                  step="0.25"
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                  placeholder="Hrs"
                />
                <input
                  type="text"
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="What did you work on?"
                  className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                />
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBillable}
                    onChange={(e) => setIsBillable(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600"
                  />
                  Billable
                </label>
                <button
                  type="button"
                  disabled={logging || !Number(hoursInput)}
                  onClick={() => logHours(Number(hoursInput))}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 flex items-center gap-1"
                >
                  {logging ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />}
                  Log
                </button>
              </div>
            )}

            {loading && entries.length === 0 ? (
              <div className="py-4 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                <Loader2 size={13} className="animate-spin" /> Loading time log...
              </div>
            ) : entries.length === 0 ? (
              <div className="py-4 text-center text-xs text-zinc-400">No time logged on this record yet.</div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {entries.slice(0, 10).map((entry) => (
                  <div key={entry.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {entry.description || 'Time entry'}
                      </div>
                      <div className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                        <Clock size={10} />
                        <span>{entry.date ? new Date(entry.date).toLocaleDateString() : ''}</span>
                        {entry.isBillable !== false && <span>• Billable</span>}
                      </div>
                    </div>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {Number(entry.hours ?? 0).toFixed(2)}h
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
