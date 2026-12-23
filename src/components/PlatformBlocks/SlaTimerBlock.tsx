import React, { useEffect, useMemo, useState } from 'react';
import { Clock, AlertTriangle, CheckCircle2, Flame } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { PlatformBlockRuntimeProps, SlaTimerBlockConfig } from './types';

function formatCountdown(ms: number): string {
  const abs = Math.abs(ms);
  const days = Math.floor(abs / 86400000);
  const hours = Math.floor((abs % 86400000) / 3600000);
  const mins = Math.floor((abs % 3600000) / 60000);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export const SlaTimerBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordData,
  editMode,
}) => {
  const cfg: SlaTimerBlockConfig = (field.slaTimerConfig as SlaTimerBlockConfig) || {};
  const targetHours = cfg.targetHours ?? 24;
  const warningPct = cfg.warningThresholdPct ?? 75;

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (editMode) return;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [editMode]);

  const { dueTs, startTs } = useMemo(() => {
    const rawDue =
      (cfg.dueDateFieldId && recordData?.[cfg.dueDateFieldId]) ||
      recordData?.dueDate ||
      recordData?.sla_due_at ||
      recordData?.due_date;
    const rawStart = recordData?.createdAt || recordData?.created_at;
    const sTs = rawStart ? new Date(rawStart).getTime() : Date.now() - 3600000;
    const dTs = rawDue
      ? new Date(rawDue).getTime()
      : sTs + targetHours * 3600000;
    return {
      dueTs: Number.isNaN(dTs) ? null : dTs,
      startTs: Number.isNaN(sTs) ? Date.now() : sTs,
    };
  }, [cfg.dueDateFieldId, recordData, targetHours]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || cfg.slaLabel || 'SLA Countdown'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Target {targetHours}h • Warn at {warningPct}%{cfg.businessHoursOnly ? ' • Business Hours' : ''}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            On Track
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div className="h-full w-2/5 bg-emerald-500 rounded-full" />
        </div>
      </div>
    );
  }

  const remainingMs = dueTs !== null ? dueTs - now : 0;
  const totalWindowMs = dueTs !== null ? Math.max(60000, dueTs - startTs) : targetHours * 3600000;
  const elapsedPct = Math.min(100, Math.max(0, ((now - startTs) / totalWindowMs) * 100));
  const isBreached = dueTs !== null && remainingMs < 0;
  const isWarning = !isBreached && elapsedPct >= warningPct;

  return (
    <div
      className={cn(
        'rounded-xl border p-4 space-y-2.5 shadow-xs',
        isBreached
          ? 'border-rose-500/30 bg-rose-500/[0.04]'
          : isWarning
          ? 'border-amber-500/30 bg-amber-500/[0.04]'
          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              'w-8 h-8 rounded-lg flex items-center justify-center',
              isBreached
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : isWarning
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            )}
          >
            {isBreached ? <Flame size={16} /> : isWarning ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || cfg.slaLabel || 'SLA Countdown'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {dueTs ? `Due ${new Date(dueTs).toLocaleString()}` : 'No due date set'}
              {cfg.businessHoursOnly ? ' • Business Hours' : ''}
            </div>
          </div>
        </div>

        <div className="text-right">
          <div
            className={cn(
              'text-sm font-black tabular-nums',
              isBreached
                ? 'text-rose-600 dark:text-rose-400'
                : isWarning
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            {dueTs === null
              ? '—'
              : isBreached
              ? `-${formatCountdown(remainingMs)}`
              : formatCountdown(remainingMs)}
          </div>
          <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
            {isBreached ? 'SLA Breached' : isWarning ? 'At Risk' : 'Remaining'}
          </div>
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500',
            isBreached ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
          )}
          style={{ width: `${isBreached ? 100 : elapsedPct}%` }}
        />
      </div>
    </div>
  );
};
