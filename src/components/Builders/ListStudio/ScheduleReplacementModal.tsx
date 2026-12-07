import React, { useState, useEffect } from 'react';
import { CalendarClock, ArrowRight, Lock, Check } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';
import { DatePicker } from '../../UI/DatePicker';
import { TimePicker } from '../../UI/TimePicker';
import { GlobalListItem, ListColumn } from '../../../hooks/useGlobalList';
import { cn } from '../../../lib/utils';

export interface ScheduleReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: GlobalListItem | null;
  columns: ListColumn[];
  onConfirm: (effectiveDateIso: string, updatedData: Record<string, any>, changeNote?: string) => Promise<void>;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const ScheduleReplacementModal: React.FC<ScheduleReplacementModalProps> = ({
  isOpen,
  onClose,
  item,
  columns,
  onConfirm,
}) => {
  const [cutoverDate, setCutoverDate] = useState('');
  const [cutoverTime, setCutoverTime] = useState('00:00');
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [changeNote, setChangeNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !item) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setCutoverDate(`${tomorrow.getFullYear()}-${pad2(tomorrow.getMonth() + 1)}-${pad2(tomorrow.getDate())}`);
    setCutoverTime('00:00');
    setFormData({ ...(item.data || {}) });
    setChangeNote('');
  }, [isOpen, item?.id]);

  if (!item) return null;

  const parsedDate = (() => {
    if (!cutoverDate) return null;
    const [y, m, d] = cutoverDate.split('-').map(Number);
    const [hh, mm] = (cutoverTime || '00:00').split(':').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  })();
  const isValidDate = Boolean(parsedDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidDate || !parsedDate) return;
    setIsSubmitting(true);
    try {
      await onConfirm(parsedDate.toISOString(), formData, changeNote.trim() || undefined);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-xl max-h-[88vh]">
      <AuroraModalHeader
        title="Schedule Replacement Version"
        subtitle="Retire the current row on a future date and activate the new version seamlessly."
        icon={<CalendarClock size={18} />}
        tone="indigo"
        onClose={onClose}
      />

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
          {/* Cutover Date & Visual Handoff */}
          <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">
                Cutover Date &amp; Time *
              </label>
              <div className="grid grid-cols-5 gap-2">
                <div className="col-span-3">
                  <DatePicker
                    value={cutoverDate}
                    onChange={setCutoverDate}
                    placeholder="Select cutover date"
                    className="[&>div]:h-9 [&>div]:py-1.5 [&>div]:px-3 [&>div]:rounded-lg [&>div]:text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <TimePicker
                    value={cutoverTime}
                    onChange={setCutoverTime}
                    placeholder="Select time"
                    className="[&>div]:h-9 [&>div]:py-1.5 [&>div]:px-3 [&>div]:rounded-lg [&>div]:text-xs"
                  />
                </div>
              </div>
            </div>

            {isValidDate && parsedDate && (
              <div className="flex items-center gap-2 text-[11px] text-indigo-800 dark:text-indigo-200 pt-1">
                <span className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-indigo-200/80 dark:border-indigo-500/30 font-medium">
                  Current ends: {parsedDate.toLocaleString()}
                </span>
                <ArrowRight size={12} className="shrink-0 text-indigo-500" />
                <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-medium">
                  New starts: {parsedDate.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Upcoming Version Field Values */}
          <div className="space-y-3">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
              New Version Values
            </span>
            <div className="space-y-2.5">
              {columns
                .filter((c) => c.type !== 'calculation')
                .map((col) => {
                  const isLockedKey = Boolean(item.is_system_row && col.id === 'code');
                  const val = formData[col.id] ?? '';
                  return (
                    <div key={col.id} className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <span>{col.name}</span>
                        {col.required && <span className="text-rose-500">*</span>}
                        {isLockedKey && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                            <Lock size={10} /> System key
                          </span>
                        )}
                      </label>
                      {col.type === 'boolean' ? (
                        <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            disabled={isLockedKey}
                            onChange={(e) => setFormData((prev) => ({ ...prev, [col.id]: e.target.checked }))}
                            className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>{val ? 'Yes' : 'No'}</span>
                        </label>
                      ) : col.type === 'choice' || col.type === 'status_pill' ? (
                        <select
                          value={String(val)}
                          disabled={isLockedKey}
                          onChange={(e) => setFormData((prev) => ({ ...prev, [col.id]: e.target.value }))}
                          className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500 disabled:opacity-60"
                        >
                          <option value="">Select...</option>
                          {(col.type === 'status_pill'
                            ? (col.status_options || []).map((s) => s.label)
                            : col.options || []
                          ).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={col.type === 'number' || col.type === 'currency' || col.type === 'percentage' ? 'number' : 'text'}
                          step="any"
                          value={Array.isArray(val) ? val.join(', ') : String(val)}
                          disabled={isLockedKey}
                          onChange={(e) => {
                            const nextVal =
                              col.type === 'number' || col.type === 'currency' || col.type === 'percentage'
                                ? (e.target.value === '' ? null : Number(e.target.value))
                                : e.target.value;
                            setFormData((prev) => ({ ...prev, [col.id]: nextVal }));
                          }}
                          className={cn(
                            'w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500',
                            isLockedKey && 'opacity-60 cursor-not-allowed'
                          )}
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Optional Audit Change Note */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Change Note (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. FY27 annual fee schedule update"
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <AuroraModalFooter>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={AURORA_MODAL_CANCEL_BTN}>
            Cancel
          </button>
          <button type="submit" disabled={!isValidDate || isSubmitting} className={AURORA_MODAL_PRIMARY_BTN}>
            <Check size={14} />
            <span>{isSubmitting ? 'Scheduling...' : 'Schedule Replacement'}</span>
          </button>
        </AuroraModalFooter>
      </form>
    </AuroraModal>
  );
};
