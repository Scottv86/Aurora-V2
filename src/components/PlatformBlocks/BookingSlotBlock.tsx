import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Trash2,
  User,
  AlertCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { BookingSlotBlockConfig, PlatformBlockRuntimeProps } from './types';

interface BookingValue {
  bookingId?: string;
  resourceId?: string;
  resourceName?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  status?: 'CONFIRMED' | 'PENDING' | 'HOLD' | 'CANCELLED';
  notes?: string;
}

const DEFAULT_SLOTS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
];

function computeEndTime(startTime: string, durationMinutes: number): string {
  const [h, m] = startTime.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return startTime;
  const total = h * 60 + m + durationMinutes;
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

export const BookingSlotBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  value,
  onChange,
  recordId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: BookingSlotBlockConfig = (field.bookingConfig as BookingSlotBlockConfig) || {};
  const duration = cfg.durationMinutes || 60;
  const archetype = cfg.archetype || 'APPOINTMENT';

  const parsedValue: BookingValue = useMemo(() => {
    if (!value) return {};
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return { date: value };
      }
    }
    return typeof value === 'object' ? value : {};
  }, [value]);

  const [resources, setResources] = useState<any[]>([]);
  const [existingBookings, setExistingBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedResourceId, setSelectedResourceId] = useState<string>(parsedValue.resourceId || '');
  const [selectedDate, setSelectedDate] = useState<string>(
    parsedValue.date || new Date().toISOString().slice(0, 10)
  );
  const [selectedSlot, setSelectedSlot] = useState<string>(parsedValue.startTime || '');
  const [notes, setNotes] = useState<string>(parsedValue.notes || '');

  useEffect(() => {
    if (parsedValue.resourceId) setSelectedResourceId(parsedValue.resourceId);
    if (parsedValue.date) setSelectedDate(parsedValue.date);
    if (parsedValue.startTime) setSelectedSlot(parsedValue.startTime);
    if (parsedValue.notes !== undefined) setNotes(parsedValue.notes);
  }, [parsedValue.resourceId, parsedValue.date, parsedValue.startTime, parsedValue.notes]);

  const loadScheduling = async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, '/api/scheduling');
      const state = res?.state || res || {};
      const resList = Array.isArray(state.resources) ? state.resources : [];
      const bList = Array.isArray(state.bookings) ? state.bookings : [];
      const filteredRes = cfg.resourcePoolId
        ? resList.filter((r: any) => r.id === cfg.resourcePoolId || r.poolId === cfg.resourcePoolId || r.category === cfg.resourcePoolId)
        : resList;
      setResources(filteredRes.length > 0 ? filteredRes : resList);
      setExistingBookings(bList);
      if (!selectedResourceId && (filteredRes[0] || resList[0])) {
        setSelectedResourceId((filteredRes[0] || resList[0]).id);
      }
    } catch (e: any) {
      setError(e.message || 'Unable to load scheduling availability');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScheduling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, editMode, cfg.resourcePoolId]);

  const bookedSlotsForSelection = useMemo(() => {
    const taken = new Set<string>();
    for (const b of existingBookings) {
      if (b.status === 'CANCELLED' || b.id === parsedValue.bookingId) continue;
      if (selectedResourceId && b.resourceId && b.resourceId !== selectedResourceId) continue;
      const bStart = String(b.startTime || b.start || '');
      if (bStart.startsWith(selectedDate)) {
        const hhmm = bStart.includes('T') ? bStart.split('T')[1].slice(0, 5) : b.time || '';
        if (hhmm) taken.add(hhmm);
      }
    }
    return taken;
  }, [existingBookings, selectedDate, selectedResourceId, parsedValue.bookingId]);

  const handleConfirmBooking = async () => {
    if (readonly || !selectedDate || !selectedSlot) return;
    setSaving(true);
    setError(null);
    try {
      const endTime = computeEndTime(selectedSlot, duration);
      const resourceObj = resources.find((r) => r.id === selectedResourceId);
      const customerName =
        (cfg.customerFieldId && recordData?.[cfg.customerFieldId]) ||
        recordData?.client_name ||
        recordData?.name ||
        recordData?.title ||
        'Workspace Record';

      let bookingId = parsedValue.bookingId;
      try {
        const created = await platformApiFetch<any>(tenantId, '/api/scheduling/bookings', {
          method: 'POST',
          body: JSON.stringify({
            resourceId: selectedResourceId || undefined,
            title: `${field.label || 'Booking'} — ${customerName}`,
            startTime: `${selectedDate}T${selectedSlot}:00`,
            endTime: `${selectedDate}T${endTime}:00`,
            status: cfg.autoConfirm !== false ? 'CONFIRMED' : 'PENDING',
            notes: notes || undefined,
            recordId: recordId || undefined,
            archetype,
          }),
        });
        bookingId = created?.id || created?.booking?.id || bookingId;
      } catch {
        // Persist cleanly on the record even if scheduling table rejects optional resource link
      }

      const nextVal: BookingValue = {
        bookingId,
        resourceId: selectedResourceId || undefined,
        resourceName: resourceObj?.name || resourceObj?.title || undefined,
        date: selectedDate,
        startTime: selectedSlot,
        endTime,
        durationMinutes: duration,
        status: cfg.autoConfirm !== false ? 'CONFIRMED' : 'PENDING',
        notes: notes || undefined,
      };
      onChange?.(nextVal);
      await loadScheduling();
    } catch (e: any) {
      setError(e.message || 'Failed to reserve booking slot');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelBooking = async () => {
    if (readonly) return;
    setSaving(true);
    try {
      if (parsedValue.bookingId) {
        try {
          await platformApiFetch(tenantId, `/api/scheduling/bookings/${parsedValue.bookingId}`, {
            method: 'DELETE',
          });
        } catch {
          // Non-fatal if already deleted
        }
      }
      onChange?.(null);
      setSelectedSlot('');
      await loadScheduling();
    } finally {
      setSaving(false);
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CalendarClock size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Booking & Appointment Slot'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {archetype} • {duration} min slots{cfg.resourcePoolId ? ` • Pool filtered` : ' • All resources'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            Scheduling
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {['09:00', '10:00', '11:00', '14:00'].map((slot, i) => (
            <div
              key={slot}
              className={cn(
                'px-2 py-1.5 rounded-lg text-center text-[10px] font-semibold border',
                i === 1
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
              )}
            >
              {slot}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const hasConfirmed = Boolean(parsedValue.date && parsedValue.startTime);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <CalendarClock size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || 'Booking & Appointment Slot'}
            </div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-2">
              <span>{archetype}</span>
              <span>•</span>
              <span>{duration} min</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadScheduling}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title="Refresh availability"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="p-4 space-y-3.5">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {hasConfirmed && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {parsedValue.date} • {parsedValue.startTime} – {parsedValue.endTime || computeEndTime(parsedValue.startTime!, duration)}
                </div>
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-2 truncate">
                  {parsedValue.resourceName && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={10} /> {parsedValue.resourceName}
                    </span>
                  )}
                  <span className="uppercase font-bold">{parsedValue.status || 'CONFIRMED'}</span>
                </div>
              </div>
            </div>
            {!readonly && (
              <button
                type="button"
                onClick={handleCancelBooking}
                disabled={saving}
                className="px-2.5 py-1.5 rounded-lg text-[10px] font-semibold text-rose-600 hover:bg-rose-500/10 border border-rose-500/20 flex items-center gap-1 transition-colors shrink-0"
              >
                <Trash2 size={11} /> Release
              </button>
            )}
          </div>
        )}

        {!readonly && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Resource / Staff
                </label>
                <div className="relative">
                  <select
                    value={selectedResourceId}
                    onChange={(e) => setSelectedResourceId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    <option value="">Any Available Resource</option>
                    {resources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name || r.title || r.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                  <Clock size={11} /> Available Time Slots
                </label>
                {loading && <Loader2 size={12} className="animate-spin text-indigo-500" />}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {DEFAULT_SLOTS.map((slot) => {
                  const isTaken = bookedSlotsForSelection.has(slot);
                  const isSelected = selectedSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isTaken}
                      onClick={() => setSelectedSlot(slot)}
                      className={cn(
                        'px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all',
                        isTaken
                          ? 'bg-zinc-100 dark:bg-zinc-900/50 text-zinc-400 border-zinc-200 dark:border-zinc-800 line-through cursor-not-allowed opacity-60'
                          : isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-indigo-400'
                      )}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            {cfg.allowNotes !== false && (
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Booking Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Special instructions, access notes, or equipment needed..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <div className="text-[10px] text-zinc-500 flex items-center gap-1.5">
                <User size={11} />
                <span>
                  {selectedSlot
                    ? `${selectedDate} at ${selectedSlot} – ${computeEndTime(selectedSlot, duration)}`
                    : 'Select a slot to reserve'}
                </span>
              </div>
              <button
                type="button"
                disabled={!selectedSlot || saving}
                onClick={handleConfirmBooking}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white transition-colors flex items-center gap-1.5 shadow-xs"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                {hasConfirmed ? 'Update Slot' : 'Reserve Slot'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
