import React, { useState, useEffect, useMemo } from 'react';
import {
  Send,
  Save,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import { MemberHRData, Timesheet, TimesheetEntry } from './types';
import { toast } from 'sonner';

interface TimesheetTabProps {
  hrData: MemberHRData;
  onSaveTimesheet: (payload: {
    timesheetId?: string;
    periodStart: string;
    periodEnd: string;
    status?: 'Draft' | 'Submitted';
    overtimeMode?: 'PAID' | 'TOIL';
    overtimeReason?: string;
    entries: TimesheetEntry[];
  }) => Promise<boolean>;
  onSubmitTimesheet: (timesheetId: string) => Promise<boolean>;
  onRecallTimesheet?: (timesheetId: string) => Promise<boolean>;
}

interface EditableBlock {
  localId: string;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  breakMinutes: number;
  hours: number;
  category: 'REGULAR' | 'OVERTIME' | 'TOIL' | 'ON_CALL' | 'PUBLIC_HOLIDAY';
  projectCode: string;
  description: string;
  isBillable: boolean;
}

const DAILY_BASELINE = 7.6;
const WEEKLY_BASELINE = 38.0;
const DAY_LABELS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function getMondayOfWeek(ref: Date): Date {
  const d = new Date(ref);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeNetHours(startTime: string, endTime: string, breakMinutes: number): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some(n => Number.isNaN(n))) return 0;
  let totalMins = (eh * 60 + em) - (sh * 60 + sm);
  if (totalMins < 0) totalMins += 24 * 60; // overnight shift support
  const netMins = Math.max(0, totalMins - (breakMinutes || 0));
  return Math.round((netMins / 60) * 100) / 100;
}

function sameWeek(a: Date, b: Date): boolean {
  return toISODate(getMondayOfWeek(a)) === toISODate(getMondayOfWeek(b));
}

export const TimesheetTab: React.FC<TimesheetTabProps> = ({
  hrData,
  onSaveTimesheet,
  onRecallTimesheet
}) => {
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [showWeekend, setShowWeekend] = useState(false);

  const activeTimesheet: Timesheet | undefined = useMemo(() => {
    return (hrData.timesheets || []).find(ts => sameWeek(new Date(ts.periodStart), weekStart));
  }, [hrData.timesheets, weekStart]);

  const weekDates = useMemo(() => {
    return DAY_LABELS.map((label, idx) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + idx);
      return { label, date: toISODate(d), dateObj: d, isWeekend: idx >= 5 };
    });
  }, [weekStart]);

  const buildInitialBlocks = (ts: Timesheet | undefined, start: Date): EditableBlock[] => {
    if (ts && ts.entries && ts.entries.length > 0) {
      return ts.entries.map((e, i) => {
        const dStr = e.date ? new Date(e.date).toISOString().split('T')[0] : toISODate(start);
        return {
          localId: e.id || `b_${i}_${dStr}`,
          date: dStr,
          startTime: e.startTime || '09:00',
          endTime: e.endTime || '17:06',
          breakMinutes: e.breakMinutes ?? 30,
          hours: Number(e.hours) || 0,
          category: (e.category as any) || 'REGULAR',
          projectCode: e.projectCode || 'CORE-ENG',
          description: e.description || '',
          isBillable: Boolean(e.isBillable)
        };
      });
    }
    return [];
  };

  const [blocks, setBlocks] = useState<EditableBlock[]>(() => buildInitialBlocks(activeTimesheet, weekStart));
  const [overtimeMode, setOvertimeMode] = useState<'PAID' | 'TOIL'>(
    (activeTimesheet?.overtimeMode as 'PAID' | 'TOIL') || 'PAID'
  );
  const [overtimeReason, setOvertimeReason] = useState<string>(activeTimesheet?.overtimeReason || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const nextBlocks = buildInitialBlocks(activeTimesheet, weekStart);
    setBlocks(nextBlocks);
    setOvertimeMode((activeTimesheet?.overtimeMode as 'PAID' | 'TOIL') || 'PAID');
    setOvertimeReason(activeTimesheet?.overtimeReason || '');
    const hasWeekendEntries = nextBlocks.some(b => {
      const day = new Date(`${b.date}T00:00:00`).getDay();
      return day === 0 || day === 6;
    });
    if (hasWeekendEntries) setShowWeekend(true);
  }, [activeTimesheet, weekStart]);

  const isLocked = activeTimesheet?.status === 'Submitted' || activeTimesheet?.status === 'Approved';
  const isSubmitted = activeTimesheet?.status === 'Submitted';
  const isApproved = activeTimesheet?.status === 'Approved';

  // Calculations
  const totalHours = useMemo(() => {
    return Math.round(blocks.reduce((sum, b) => sum + (Number(b.hours) || 0), 0) * 100) / 100;
  }, [blocks]);

  const totalBreakMins = useMemo(() => {
    return blocks.reduce((sum, b) => sum + (Number(b.breakMinutes) || 0), 0);
  }, [blocks]);

  const explicitOvertime = useMemo(() => {
    return blocks
      .filter(b => b.category === 'OVERTIME' || b.category === 'TOIL')
      .reduce((sum, b) => sum + (Number(b.hours) || 0), 0);
  }, [blocks]);

  const overtimeHours = Math.round(Math.max(explicitOvertime, Math.max(0, totalHours - WEEKLY_BASELINE)) * 100) / 100;
  const regularHours = Math.round(Math.max(0, totalHours - overtimeHours) * 100) / 100;

  // Fair Work Break Compliance: flag any day with >5h net worked and 0m total break
  const breakWarnings = useMemo(() => {
    const warnings: string[] = [];
    for (const day of weekDates) {
      const dayBlocks = blocks.filter(b => b.date === day.date);
      const dayNet = dayBlocks.reduce((s, b) => s + (Number(b.hours) || 0), 0);
      const dayBreak = dayBlocks.reduce((s, b) => s + (Number(b.breakMinutes) || 0), 0);
      if (dayNet > 5 && dayBreak < 30) {
        warnings.push(`${day.label} (${dayNet.toFixed(1)}h worked, ${dayBreak}m break)`);
      }
    }
    return warnings;
  }, [blocks, weekDates]);

  const addBlockForDay = (dateStr: string) => {
    if (isLocked) return;
    const existingForDay = blocks.filter(b => b.date === dateStr);
    const lastEnd = existingForDay[existingForDay.length - 1]?.endTime || '09:00';
    const nextStart = existingForDay.length === 0 ? '09:00' : lastEnd;
    const nextEnd = existingForDay.length === 0 ? '17:06' : '18:00';
    const nextBreak = existingForDay.length === 0 ? 30 : 0;

    setBlocks(prev => [
      ...prev,
      {
        localId: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: dateStr,
        startTime: nextStart,
        endTime: nextEnd,
        breakMinutes: nextBreak,
        hours: computeNetHours(nextStart, nextEnd, nextBreak),
        category: 'REGULAR',
        projectCode: 'CORE-ENG',
        description: '',
        isBillable: false
      }
    ]);
  };

  const updateBlock = (localId: string, patch: Partial<EditableBlock>) => {
    if (isLocked) return;
    setBlocks(prev =>
      prev.map(b => {
        if (b.localId !== localId) return b;
        const merged = { ...b, ...patch };
        if (patch.startTime !== undefined || patch.endTime !== undefined || patch.breakMinutes !== undefined) {
          merged.hours = computeNetHours(merged.startTime, merged.endTime, merged.breakMinutes);
        }
        return merged;
      })
    );
  };

  const removeBlock = (localId: string) => {
    if (isLocked) return;
    setBlocks(prev => prev.filter(b => b.localId !== localId));
  };

  const handleFillStandard = () => {
    if (isLocked) return;
    const standardBlocks: EditableBlock[] = weekDates.slice(0, 5).map((d, idx) => ({
      localId: `std_${d.date}_${idx}`,
      date: d.date,
      startTime: '09:00',
      endTime: '17:06',
      breakMinutes: 30,
      hours: 7.6,
      category: 'REGULAR',
      projectCode: 'CORE-ENG',
      description: idx % 2 === 0 ? 'Core Platform Engineering' : 'Sprint Delivery & Code Review',
      isBillable: false
    }));
    setBlocks(standardBlocks);
    toast.info('Filled standard 38.0h week (09:00–17:06, 30m break × 5 days)');
  };

  const shiftWeek = (deltaWeeks: number) => {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + deltaWeeks * 7);
    setWeekStart(getMondayOfWeek(next));
  };

  const handleSave = async (status: 'Draft' | 'Submitted' = 'Draft') => {
    if (status === 'Submitted' && overtimeHours > 0 && !overtimeReason.trim()) {
      toast.error('Please enter a brief overtime reason before submitting.');
      return false;
    }

    const periodEnd = new Date(weekStart);
    periodEnd.setDate(weekStart.getDate() + 6);
    periodEnd.setHours(23, 59, 59, 0);

    setIsSaving(true);
    const ok = await onSaveTimesheet({
      timesheetId: activeTimesheet?.id,
      periodStart: weekStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      status,
      overtimeMode,
      overtimeReason: overtimeReason.trim() || undefined,
      entries: blocks.map(b => ({
        date: new Date(`${b.date}T00:00:00`).toISOString(),
        startTime: b.startTime,
        endTime: b.endTime,
        breakMinutes: b.breakMinutes,
        hours: b.hours,
        category: b.category,
        projectCode: b.projectCode || undefined,
        description: b.description,
        isBillable: b.isBillable
      }))
    });
    setIsSaving(false);
    return ok;
  };

  const handleSubmitWeek = async () => {
    if (overtimeHours > 0 && !overtimeReason.trim()) {
      toast.error('Please enter an overtime reason before submitting.');
      return;
    }
    setIsSubmitting(true);
    await handleSave('Submitted');
    setIsSubmitting(false);
  };

  const handleRecall = async () => {
    if (!activeTimesheet?.id || !onRecallTimesheet) return;
    await onRecallTimesheet(activeTimesheet.id);
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors disabled:opacity-60';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const secondaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const periodEndDate = new Date(weekStart);
  periodEndDate.setDate(weekStart.getDate() + 6);

  const visibleDays = showWeekend ? weekDates : weekDates.slice(0, 5);
  const statusLabel = activeTimesheet?.status || 'Draft';
  const statusDot =
    statusLabel === 'Approved'
      ? 'bg-emerald-500'
      : statusLabel === 'Rejected'
      ? 'bg-red-500'
      : statusLabel === 'Submitted'
      ? 'bg-indigo-500'
      : 'bg-amber-500';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Timesheets
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Log start/end times, unpaid breaks, project allocations, overtime, and track manager sign-off.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {!isLocked && (
            <>
              <button type="button" onClick={handleFillStandard} className={secondaryBtnClass}>
                Fill 38h
              </button>
              <button
                type="button"
                onClick={() => handleSave('Draft')}
                disabled={isSaving}
                className={secondaryBtnClass}
              >
                <Save size={13} />
                {isSaving ? 'Saving...' : 'Save draft'}
              </button>
            </>
          )}

          {isSubmitted && onRecallTimesheet && (
            <button type="button" onClick={handleRecall} className={secondaryBtnClass}>
              <RotateCcw size={13} />
              Recall
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmitWeek}
            disabled={isSubmitting || isLocked || blocks.length === 0}
            className={primaryBtnClass}
          >
            <Send size={13} />
            {isApproved ? 'Approved' : isSubmitted ? 'Submitted' : 'Submit week'}
          </button>
        </div>
      </div>

      {/* Week Navigator & Totals Strip */}
      <div className={`${cardClass} p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center rounded-full border border-zinc-200 dark:border-zinc-800 p-0.5">
              <button
                type="button"
                onClick={() => shiftWeek(-1)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                title="Previous week"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-3 text-xs font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                {weekStart.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })} – {periodEndDate.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() => shiftWeek(1)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                title="Next week"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {!sameWeek(weekStart, new Date()) && (
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 px-2.5 py-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                This week
              </button>
            )}

            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 pl-1">
              <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
              {statusLabel}
            </span>
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Baseline: {DAILY_BASELINE}h/day · {WEEKLY_BASELINE}h/week · 30m unpaid break required for shifts &gt;5h
          </p>

          {activeTimesheet?.approvedByName && (
            <p className="text-[11px] text-zinc-500">
              {statusLabel} by <span className="font-medium text-zinc-800 dark:text-zinc-200">{activeTimesheet.approvedByName}</span>
              {activeTimesheet.approvedAt ? ` on ${new Date(activeTimesheet.approvedAt).toLocaleDateString()}` : ''}
              {activeTimesheet.reviewerNotes ? ` — "${activeTimesheet.reviewerNotes}"` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="text-right">
            <span className="text-[11px] text-zinc-500 block">Regular</span>
            <span className="text-lg font-semibold font-mono text-zinc-900 dark:text-zinc-100">
              {regularHours.toFixed(1)}h
            </span>
            <span className="text-[11px] text-zinc-400"> / {WEEKLY_BASELINE}h</span>
          </div>

          <div className="text-right pl-6 border-l border-zinc-100 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-500 block">Overtime</span>
            <span className="text-lg font-semibold font-mono text-zinc-900 dark:text-zinc-100">
              +{overtimeHours.toFixed(1)}h
            </span>
          </div>

          <div className="text-right pl-6 border-l border-zinc-100 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-500 block">Breaks</span>
            <span className="text-lg font-semibold font-mono text-zinc-900 dark:text-zinc-100">
              {totalBreakMins}m
            </span>
          </div>
        </div>
      </div>

      {/* Break Compliance Notice */}
      {breakWarnings.length > 0 && (
        <div className={`${cardClass} px-5 py-3.5 flex items-start gap-3 border-amber-300/70 dark:border-amber-500/30`}>
          <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-700 dark:text-zinc-300">
            <span className="font-semibold">Break compliance notice:</span> Shifts exceeding 5 hours require at least a 30-minute unpaid break — check {breakWarnings.join(', ')}.
          </div>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Left Column (8 cols): Multi-Allocation Daily Blocks */}
        <div className="xl:col-span-8 space-y-3">
          {visibleDays.map((day) => {
            const dayBlocks = blocks.filter(b => b.date === day.date);
            const dayNet = Math.round(dayBlocks.reduce((s, b) => s + (Number(b.hours) || 0), 0) * 100) / 100;
            const dayOT = Math.round(Math.max(0, dayNet - DAILY_BASELINE) * 100) / 100;

            return (
              <div key={day.date} className={`${cardClass} overflow-hidden`}>
                <div className="px-5 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {day.label}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {day.dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </span>
                    {dayOT > 0 && (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        +{dayOT.toFixed(1)}h OT
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {dayNet.toFixed(1)}h
                    </span>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => addBlockForDay(day.date)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 px-2.5 py-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Plus size={12} />
                        Add block
                      </button>
                    )}
                  </div>
                </div>

                {dayBlocks.length > 0 ? (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {dayBlocks.map((blk) => (
                      <div key={blk.localId} className="px-5 py-3 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="time"
                              disabled={isLocked}
                              value={blk.startTime}
                              onChange={(e) => updateBlock(blk.localId, { startTime: e.target.value })}
                              className={`${inputClass} w-[104px] font-mono`}
                              title="Start time"
                            />
                            <span className="text-zinc-400 text-xs">–</span>
                            <input
                              type="time"
                              disabled={isLocked}
                              value={blk.endTime}
                              onChange={(e) => updateBlock(blk.localId, { endTime: e.target.value })}
                              className={`${inputClass} w-[104px] font-mono`}
                              title="End time"
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={240}
                              step={5}
                              disabled={isLocked}
                              value={blk.breakMinutes}
                              onChange={(e) => updateBlock(blk.localId, { breakMinutes: parseInt(e.target.value, 10) || 0 })}
                              className={`${inputClass} w-16 text-center font-mono`}
                              title="Unpaid break in minutes"
                            />
                            <span className="text-[11px] text-zinc-400">m brk</span>
                          </div>

                          <input
                            type="text"
                            disabled={isLocked}
                            placeholder="Project / Cost code"
                            value={blk.projectCode}
                            onChange={(e) => updateBlock(blk.localId, { projectCode: e.target.value })}
                            className={`${inputClass} w-32 font-mono`}
                          />

                          <select
                            disabled={isLocked}
                            value={blk.category}
                            onChange={(e) => updateBlock(blk.localId, { category: e.target.value as any })}
                            className={`${inputClass} w-28`}
                          >
                            <option value="REGULAR">Regular</option>
                            <option value="OVERTIME">Overtime</option>
                            <option value="TOIL">TOIL</option>
                            <option value="ON_CALL">On-Call</option>
                            <option value="PUBLIC_HOLIDAY">Public Hol.</option>
                          </select>

                          <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer ml-auto">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={blk.isBillable}
                              onChange={(e) => updateBlock(blk.localId, { isBillable: e.target.checked })}
                              className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                            />
                            Billable
                          </label>

                          <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 w-12 text-right">
                            {blk.hours.toFixed(1)}h
                          </span>

                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => removeBlock(blk.localId)}
                              title="Remove time block"
                              className="p-1 text-zinc-400 hover:text-red-500 rounded-full hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Activity description, client task, or deliverable..."
                          value={blk.description}
                          onChange={(e) => updateBlock(blk.localId, { description: e.target.value })}
                          className={`${inputClass} w-full`}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-5 py-3 text-[11px] text-zinc-400">
                    No hours logged{!isLocked ? ' — click "Add block" to log time for this day.' : '.'}
                  </div>
                )}
              </div>
            );
          })}

          {!showWeekend && (
            <button
              type="button"
              onClick={() => setShowWeekend(true)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              + Show Saturday &amp; Sunday
            </button>
          )}
        </div>

        {/* Right Column (4 cols): Summary & Overtime Management */}
        <div className="xl:col-span-4 space-y-5">
          <div className={`${cardClass} p-5 space-y-4`}>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Period summary
            </h4>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-zinc-500 dark:text-zinc-400">Regular hours</span>
                <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{regularHours.toFixed(1)} / {WEEKLY_BASELINE}h</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-zinc-500 dark:text-zinc-400">Overtime / TOIL</span>
                <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">+{overtimeHours.toFixed(1)}h</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-zinc-500 dark:text-zinc-400">Unpaid breaks</span>
                <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{totalBreakMins} min</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-zinc-500 dark:text-zinc-400">Approver</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{hrData.manager?.name || 'Line Manager'}</span>
              </div>
              <div className="flex items-center justify-between pt-2.5">
                <span className="text-zinc-500 dark:text-zinc-400">Payroll cut-off</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">Friday 5:00 PM</span>
              </div>
            </div>
          </div>

          {/* Overtime Treatment Card */}
          <div className={`${cardClass} p-5 space-y-3.5`}>
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Overtime handling
              </h4>
              <span className="text-[11px] font-mono text-zinc-500">
                {overtimeHours > 0 ? `+${overtimeHours.toFixed(1)}h` : '0.0h'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'PAID', label: 'Paid overtime' },
                { id: 'TOIL', label: 'Bank as TOIL' }
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => setOvertimeMode(opt.id)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors disabled:opacity-60 ${
                    overtimeMode === opt.id
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Overtime reason {overtimeHours > 0 ? '(required)' : '(optional)'}
              </label>
              <textarea
                rows={2}
                disabled={isLocked}
                value={overtimeReason}
                onChange={(e) => setOvertimeReason(e.target.value)}
                placeholder="e.g. Production release support, pre-approved by manager"
                className={`${inputClass} w-full`}
              />
            </div>

            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Banked TOIL is automatically credited to your Leave balance once your manager approves this timesheet.
            </p>
          </div>
        </div>
      </div>

      {/* Full Timesheet History */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Timesheet history ({hrData.timesheets?.length || 0})
          </h4>
          <span className="text-[11px] text-zinc-400">
            Click a period to view or edit
          </span>
        </div>

        {hrData.timesheets && hrData.timesheets.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {hrData.timesheets.map((ts) => {
              const tsTotal = (ts.entries || []).reduce((s, e) => s + (Number(e.hours) || 0), 0);
              const tsOt = ts.totalOvertimeHours ?? Math.max(0, tsTotal - WEEKLY_BASELINE);
              const isSelected = sameWeek(new Date(ts.periodStart), weekStart);
              const dot =
                ts.status === 'Approved'
                  ? 'bg-emerald-500'
                  : ts.status === 'Rejected'
                  ? 'bg-red-500'
                  : ts.status === 'Submitted'
                  ? 'bg-indigo-500'
                  : 'bg-amber-500';

              return (
                <button
                  key={ts.id}
                  type="button"
                  onClick={() => setWeekStart(getMondayOfWeek(new Date(ts.periodStart)))}
                  className={`w-full px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-zinc-50 dark:bg-zinc-800/40'
                      : 'hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium font-mono text-zinc-900 dark:text-zinc-100">
                        {new Date(ts.periodStart).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })} – {new Date(ts.periodEnd).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-200/75 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200">
                          Viewing
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {ts.approvedByName
                        ? `${ts.status} by ${ts.approvedByName}${ts.approvedAt ? ` · ${new Date(ts.approvedAt).toLocaleDateString()}` : ''}`
                        : ts.status === 'Submitted'
                        ? 'Awaiting manager approval'
                        : 'Not yet submitted'}
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="text-right font-mono text-xs">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{tsTotal.toFixed(1)}h</span>
                      {tsOt > 0 && (
                        <span className="text-[11px] text-zinc-500 ml-1.5">
                          (+{tsOt.toFixed(1)}h {ts.overtimeMode === 'TOIL' ? 'TOIL' : 'OT'})
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 w-24 justify-end">
                      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                      {ts.status}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-8 text-center text-xs text-zinc-500">
            No timesheets recorded yet.
          </div>
        )}
      </div>
    </div>
  );
};
