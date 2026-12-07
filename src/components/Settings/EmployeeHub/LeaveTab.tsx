import React, { useState } from 'react';
import { Plus, UploadCloud, Trash2 } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { MemberHRData } from './types';

interface LeaveTabProps {
  hrData: MemberHRData;
  onSubmitLeave: (payload: {
    leaveType: string;
    startDate: string;
    endDate: string;
    isHalfDay?: boolean;
    halfDayPeriod?: 'AM' | 'PM';
    reason?: string;
    handoverMemberId?: string;
    handoverTo?: string;
    enableTwinHandover?: boolean;
    attachmentName?: string;
  }) => Promise<boolean>;
  onWithdrawLeave?: (leaveId: string) => Promise<boolean>;
}

function calculateWorkingDays(startStr: string, endStr: string, isHalfDay: boolean): number {
  if (!startStr) return 0;
  if (isHalfDay) return 0.5;
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${(endStr || startStr)}T00:00:00`);
  if (end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const d = cur.getDay();
    if (d !== 0 && d !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

export const LeaveTab: React.FC<LeaveTabProps> = ({
  hrData,
  onSubmitLeave,
  onWithdrawLeave
}) => {
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<'AM' | 'PM'>('AM');
  const [reason, setReason] = useState('');
  const [handoverMemberId, setHandoverMemberId] = useState('');
  const [enableTwinHandover, setEnableTwinHandover] = useState(true);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const colleagues = hrData.teamMembers || [];
  const teamAway = hrData.teamAway || [];
  const workingDays = calculateWorkingDays(startDate, endDate, isHalfDay);

  const resetForm = () => {
    setLeaveType('Annual Leave');
    setStartDate('');
    setEndDate('');
    setIsHalfDay(false);
    setHalfDayPeriod('AM');
    setReason('');
    setHandoverMemberId('');
    setAttachmentName('');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate) return;

    const selectedColleague = colleagues.find(c => c.id === handoverMemberId);
    setIsSubmitting(true);
    const success = await onSubmitLeave({
      leaveType,
      startDate,
      endDate: isHalfDay ? startDate : (endDate || startDate),
      isHalfDay,
      halfDayPeriod: isHalfDay ? halfDayPeriod : undefined,
      reason,
      handoverMemberId: handoverMemberId || undefined,
      handoverTo: selectedColleague ? selectedColleague.name : (handoverMemberId === 'TEAM' ? 'Shared Team Queue' : undefined),
      enableTwinHandover,
      attachmentName: attachmentName || undefined
    });

    setIsSubmitting(false);
    if (success) {
      setShowApplyModal(false);
      resetForm();
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Leave
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            View accrued balances, lodge time off, and coordinate coverage with your team.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowApplyModal(true)}
          className={`${primaryBtnClass} self-start sm:self-auto`}
        >
          <Plus size={14} />
          Apply for leave
        </button>
      </div>

      {/* Leave Balances Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
        {hrData.leaveBalances.map((bal) => {
          const remaining = Math.max(0, bal.accrued - bal.used);
          const percentLeft = Math.min(100, Math.max(0, (remaining / Math.max(1, bal.accrued)) * 100));

          return (
            <div key={bal.id || bal.type} className={`${cardClass} p-5 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  {bal.type}
                </span>
                <span className="text-[11px] font-mono text-zinc-400">
                  {bal.accrued}d
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {remaining.toFixed(1)}
                  </span>
                  <span className="text-xs text-zinc-500">days left</span>
                </div>
                <div className="mt-2.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-zinc-900 dark:bg-zinc-200 h-full rounded-full transition-all"
                    style={{ width: `${percentLeft}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span>Used: {bal.used}d</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Accruing
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Columns: Leave History + Team Away */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Left Column: Leave History */}
        <div className={`xl:col-span-8 ${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Leave history
            </h4>
            <span className="text-[11px] text-zinc-400">
              Balances deduct upon approval
            </span>
          </div>

          {hrData.leaveRequests && hrData.leaveRequests.length > 0 ? (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {hrData.leaveRequests.map((req) => (
                <div
                  key={req.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {req.type}
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {new Date(req.startDate).toLocaleDateString()}
                        {!req.isHalfDay && ` – ${new Date(req.endDate).toLocaleDateString()}`}
                      </span>
                      {req.workingDays !== undefined && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {req.workingDays}d{req.isHalfDay && req.halfDayPeriod ? ` (${req.halfDayPeriod})` : ''}
                        </span>
                      )}
                    </div>
                    {req.reason && (
                      <p className="text-[11px] text-zinc-500 line-clamp-2">
                        {req.reason}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-zinc-400 flex-wrap">
                      {req.handoverName && <span>Handover: {req.handoverName}</span>}
                      {req.approvedByName && (
                        <span>
                          {req.status} by {req.approvedByName}
                          {req.approvedAt ? ` · ${new Date(req.approvedAt).toLocaleDateString()}` : ''}
                        </span>
                      )}
                    </div>
                    {req.reviewerNotes && (
                      <p className="text-[11px] text-zinc-500 bg-zinc-50 dark:bg-zinc-950/60 px-2.5 py-1.5 rounded-lg border border-zinc-100 dark:border-zinc-800">
                        Manager note: {req.reviewerNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        req.status === 'Approved'
                          ? 'bg-emerald-500'
                          : req.status === 'Declined' || req.status === 'Rejected'
                          ? 'bg-red-500'
                          : 'bg-amber-500'
                      }`} />
                      {req.status}
                    </span>

                    {req.status === 'Pending' && onWithdrawLeave && (
                      <button
                        type="button"
                        onClick={() => onWithdrawLeave(req.id)}
                        title="Withdraw request"
                        className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-full transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-xs text-zinc-500">
              No leave requests yet. Click &ldquo;Apply for leave&rdquo; to submit one.
            </div>
          )}
        </div>

        {/* Right Column: Team Away */}
        <div className={`xl:col-span-4 ${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Team away
            </h4>
            <span className="text-[11px] text-zinc-400">Next 30 days</span>
          </div>

          {teamAway.length > 0 ? (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {teamAway.map((t) => (
                <div key={t.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">{t.name}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                      {t.type}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>{t.role}</span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                      {new Date(t.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – {new Date(t.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-xs text-zinc-500">
              No upcoming team absences in the next 30 days.
            </div>
          )}
        </div>
      </div>

      {/* Apply for Leave Modal */}
      <AuroraModal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Apply for leave"
          subtitle="Submit time off for manager approval. Balances are deducted once approved."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowApplyModal(false)}
        />
        <form onSubmit={handleFormSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Leave type
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className={inputClass}
                >
                  <option value="Annual Leave">Annual Leave</option>
                  <option value="Sick & Carer's Leave">Sick & Carer&apos;s Leave</option>
                  <option value="Time In Lieu (TOIL)">Time In Lieu (TOIL)</option>
                  <option value="Compassionate Leave">Compassionate Leave</option>
                  <option value="Study & Exam Leave">Study & Exam Leave</option>
                  <option value="Unpaid Leave">Unpaid Leave</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Start date
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  End date
                </label>
                <input
                  type="date"
                  disabled={isHalfDay}
                  min={startDate || undefined}
                  value={isHalfDay ? startDate : endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`${inputClass} disabled:opacity-50`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={isHalfDay}
                    onChange={(e) => setIsHalfDay(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                  />
                  Half-day leave (0.5d)
                </label>

                {isHalfDay && (
                  <div className="inline-flex rounded-full border border-zinc-200 dark:border-zinc-800 p-0.5 text-[11px]">
                    {(['AM', 'PM'] as const).map((period) => (
                      <button
                        key={period}
                        type="button"
                        onClick={() => setHalfDayPeriod(period)}
                        className={`px-2.5 py-0.5 rounded-full font-medium transition-colors ${
                          halfDayPeriod === period
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'text-zinc-500'
                        }`}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {startDate && (
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-3 py-1 rounded-full">
                  {workingDays} working day{workingDays === 1 ? '' : 's'} (excl. weekends)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Team handover
                </label>
                <select
                  value={handoverMemberId}
                  onChange={(e) => setHandoverMemberId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">None specified</option>
                  {colleagues.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.role})
                    </option>
                  ))}
                  <option value="TEAM">Shared Team Queue</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Supporting document (optional)
                </label>
                <label className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white dark:bg-zinc-950/60 border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer flex items-center justify-center gap-1.5 truncate transition-colors">
                  <UploadCloud size={14} className="shrink-0" />
                  <span className="truncate">{attachmentName || 'Attach medical cert / doc'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setAttachmentName(f.name);
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Brief handover notes or context for your manager..."
                className={inputClass}
              />
            </div>

            <label className="p-3.5 rounded-xl bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Auto-arm Digital Twin handover</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Handle status updates, route urgent issues, and prepare your return digest while away.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableTwinHandover}
                onChange={(e) => setEnableTwinHandover(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
              />
            </label>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowApplyModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !startDate || workingDays <= 0}
              className={primaryBtnClass}
            >
              {isSubmitting ? 'Submitting...' : 'Submit request'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
