import React, { useState } from 'react';
import { Plus, CheckCircle2 } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { TrainingAssignmentItem, TrainingCourseItem } from './useHRModules';

interface TrainingTabProps {
  courses: TrainingCourseItem[];
  assignments: TrainingAssignmentItem[];
  onEnrollTraining: (payload: {
    courseId?: string;
    title?: string;
    category?: string;
    provider?: string;
    completedAt?: string;
    certificateRef?: string;
    notes?: string;
  }) => Promise<boolean>;
  onCompleteTraining: (id: string, payload?: { certificateRef?: string; score?: number }) => Promise<boolean>;
}

const CATEGORY_LABELS: Record<string, string> = {
  INDUCTION: 'Induction',
  COMPLIANCE: 'Compliance',
  WORKPLACE: 'Workplace',
  EXTERNAL: 'External'
};

export const TrainingTab: React.FC<TrainingTabProps> = ({
  courses,
  assignments,
  onEnrollTraining,
  onCompleteTraining
}) => {
  const [showLogModal, setShowLogModal] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('EXTERNAL');
  const [provider, setProvider] = useState('');
  const [completedAt, setCompletedAt] = useState('');
  const [certificateRef, setCertificateRef] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [completingItem, setCompletingItem] = useState<TrainingAssignmentItem | null>(null);
  const [completeCertRef, setCompleteCertRef] = useState('');

  const completedCount = assignments.filter(a => a.status === 'Completed').length;
  const assignedCount = assignments.filter(a => a.status !== 'Completed').length;
  const complianceRate = assignments.length > 0 ? Math.round((completedCount / assignments.length) * 100) : 100;

  const enrolledCourseIds = new Set(assignments.map(a => a.courseId).filter(Boolean));
  const availableCourses = courses.filter(c => !enrolledCourseIds.has(c.id));

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);
    const ok = await onEnrollTraining({
      title: title.trim(),
      category,
      provider: provider.trim() || undefined,
      completedAt: completedAt || undefined,
      certificateRef: certificateRef.trim() || undefined,
      notes: notes.trim() || undefined
    });
    setIsSaving(false);
    if (ok) {
      setShowLogModal(false);
      setTitle('');
      setProvider('');
      setCompletedAt('');
      setCertificateRef('');
      setNotes('');
    }
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingItem) return;
    setIsSaving(true);
    const ok = await onCompleteTraining(completingItem.id, {
      certificateRef: completeCertRef.trim() || undefined
    });
    setIsSaving(false);
    if (ok) {
      setCompletingItem(null);
      setCompleteCertRef('');
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const secondaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Training
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Inductions, mandatory compliance courses, workplace education programs, and learning history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowLogModal(true)}
          className={`${primaryBtnClass} self-start sm:self-auto`}
        >
          <Plus size={14} />
          Log training
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`${cardClass} p-5 space-y-2`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Compliance rate</span>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{complianceRate}%</div>
          <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
            <div className="bg-zinc-900 dark:bg-zinc-200 h-full rounded-full" style={{ width: `${complianceRate}%` }} />
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-2`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Assigned &amp; due</span>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{assignedCount}</div>
          <p className="text-[11px] text-zinc-500">Inductions &amp; mandatory modules</p>
        </div>

        <div className={`${cardClass} p-5 space-y-2`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Completed</span>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{completedCount}</div>
          <p className="text-[11px] text-zinc-500">Recorded on your learning transcript</p>
        </div>
      </div>

      {/* Assigned & Completed Training */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            My training &amp; inductions ({assignments.length})
          </h4>
          <span className="text-[11px] text-zinc-400">Auto-tracks renewal dates</span>
        </div>

        {assignments.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {assignments.map((item) => {
              const isCompleted = item.status === 'Completed';
              const isOverdue = !isCompleted && item.dueDate && new Date(item.dueDate) < new Date();
              const dotClass = isCompleted ? 'bg-emerald-500' : isOverdue ? 'bg-red-500' : 'bg-amber-500';

              return (
                <div
                  key={item.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-zinc-500 flex-wrap">
                      {item.provider && <span>{item.provider}</span>}
                      {item.dueDate && !isCompleted && (
                        <>
                          <span>·</span>
                          <span className="font-mono">Due {new Date(item.dueDate).toLocaleDateString()}</span>
                        </>
                      )}
                      {item.completedAt && (
                        <>
                          <span>·</span>
                          <span className="font-mono">Completed {new Date(item.completedAt).toLocaleDateString()}</span>
                        </>
                      )}
                      {item.expiryDate && (
                        <>
                          <span>·</span>
                          <span className="font-mono">Renews {new Date(item.expiryDate).toLocaleDateString()}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                      {isOverdue ? 'Overdue' : item.status}
                    </span>

                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => setCompletingItem(item)}
                        className={secondaryBtnClass}
                      >
                        <CheckCircle2 size={12} />
                        Mark complete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No training assignments yet.
          </div>
        )}
      </div>

      {/* Workplace Course Catalog */}
      {availableCourses.length > 0 && (
        <div className={`${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Workplace learning catalog
            </h4>
            <span className="text-[11px] text-zinc-400">Self-enroll anytime</span>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {availableCourses.map((c) => (
              <div key={c.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">{c.title}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                      {c.durationMinutes} min
                    </span>
                  </div>
                  {c.description && <p className="text-[11px] text-zinc-500 line-clamp-1">{c.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => onEnrollTraining({ courseId: c.id })}
                  className={secondaryBtnClass}
                >
                  Enroll
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Log External / Workplace Training Modal */}
      <AuroraModal
        isOpen={showLogModal}
        onClose={() => setShowLogModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Log training"
          subtitle="Record an external course, conference workshop, or workplace education program."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowLogModal(false)}
        />
        <form onSubmit={handleLogSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Program / course title
              </label>
              <input
                type="text"
                required
                placeholder="e.g. First Aid HLTAID011 or Executive Communication Workshop"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Category
                </label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  <option value="INDUCTION">Induction</option>
                  <option value="COMPLIANCE">Compliance</option>
                  <option value="WORKPLACE">Workplace program</option>
                  <option value="EXTERNAL">External course</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Provider
                </label>
                <input
                  type="text"
                  placeholder="e.g. St John Ambulance, Coursera"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Completion date (leave blank if in progress)
                </label>
                <input
                  type="date"
                  value={completedAt}
                  onChange={(e) => setCompletedAt(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Certificate / reference ID
                </label>
                <input
                  type="text"
                  placeholder="Optional reference number"
                  value={certificateRef}
                  onChange={(e) => setCertificateRef(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key takeaways or relevance to your role..."
                className={inputClass}
              />
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowLogModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving || !title.trim()} className={primaryBtnClass}>
              {isSaving ? 'Saving...' : 'Save training'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Mark Complete Modal */}
      <AuroraModal
        isOpen={Boolean(completingItem)}
        onClose={() => setCompletingItem(null)}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Complete training"
          subtitle={completingItem?.title}
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setCompletingItem(null)}
        />
        <form onSubmit={handleConfirmComplete} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Confirm you have completed this induction or training module. Any recurring renewal date will be scheduled automatically.
            </p>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Certificate / completion reference (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. CERT-2026-904"
                value={completeCertRef}
                onChange={(e) => setCompleteCertRef(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setCompletingItem(null)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className={primaryBtnClass}>
              {isSaving ? 'Saving...' : 'Confirm completion'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
