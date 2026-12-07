import React, { useState } from 'react';
import { Plus, Trash2, CheckCircle2 } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { PerformanceGoalItem, PerformanceReviewItem } from './useHRModules';

interface PerformanceTabProps {
  goals: PerformanceGoalItem[];
  reviews: PerformanceReviewItem[];
  onCreateGoal: (payload: {
    title: string;
    category: string;
    description?: string;
    actionSteps?: string;
    successMeasure?: string;
    targetDate?: string;
  }) => Promise<boolean>;
  onUpdateGoal: (id: string, payload: { progress?: number; status?: string }) => Promise<boolean>;
  onDeleteGoal: (id: string) => Promise<boolean>;
  onCreateReview: (payload: {
    cycleName: string;
    reviewType: string;
    selfAssessment?: string;
    selfRating?: number;
  }) => Promise<boolean>;
  onSubmitSelfAssessment: (id: string, payload: { selfAssessment: string; selfRating: number }) => Promise<boolean>;
  onSignOffReview: (id: string) => Promise<boolean>;
}

export const PerformanceTab: React.FC<PerformanceTabProps> = ({
  goals,
  reviews,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
  onCreateReview,
  onSubmitSelfAssessment,
  onSignOffReview
}) => {
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState('PDP');
  const [goalDesc, setGoalDesc] = useState('');
  const [actionSteps, setActionSteps] = useState('');
  const [successMeasure, setSuccessMeasure] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [cycleName, setCycleName] = useState(`FY${new Date().getFullYear()} Performance Check-In`);
  const [reviewType, setReviewType] = useState('Check-In');
  const [selfAssessment, setSelfAssessment] = useState('');
  const [selfRating, setSelfRating] = useState(4);

  const [assessingReview, setAssessingReview] = useState<PerformanceReviewItem | null>(null);
  const [assessText, setAssessText] = useState('');
  const [assessRating, setAssessRating] = useState(4);

  const handleGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setIsSaving(true);
    const ok = await onCreateGoal({
      title: goalTitle.trim(),
      category: goalCategory,
      description: goalDesc.trim() || undefined,
      actionSteps: actionSteps.trim() || undefined,
      successMeasure: successMeasure.trim() || undefined,
      targetDate: targetDate || undefined
    });
    setIsSaving(false);
    if (ok) {
      setShowGoalModal(false);
      setGoalTitle('');
      setGoalDesc('');
      setActionSteps('');
      setSuccessMeasure('');
      setTargetDate('');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleName.trim()) return;
    setIsSaving(true);
    const ok = await onCreateReview({
      cycleName: cycleName.trim(),
      reviewType,
      selfAssessment: selfAssessment.trim() || undefined,
      selfRating
    });
    setIsSaving(false);
    if (ok) {
      setShowReviewModal(false);
      setSelfAssessment('');
    }
  };

  const handleSelfAssessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessingReview || !assessText.trim()) return;
    setIsSaving(true);
    const ok = await onSubmitSelfAssessment(assessingReview.id, {
      selfAssessment: assessText.trim(),
      selfRating: assessRating
    });
    setIsSaving(false);
    if (ok) {
      setAssessingReview(null);
      setAssessText('');
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const secondaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Performance
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Personal Development Plans (PDPs), OKRs, and routine manager performance assessments.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button type="button" onClick={() => setShowReviewModal(true)} className={secondaryBtnClass}>
            <Plus size={13} />
            Log check-in
          </button>
          <button type="button" onClick={() => setShowGoalModal(true)} className={primaryBtnClass}>
            <Plus size={14} />
            Add PDP goal
          </button>
        </div>
      </div>

      {/* Personal Development Plan (PDP) Goals */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Personal Development Plan ({goals.length})
          </h4>
          <span className="text-[11px] text-zinc-400">Goals &amp; milestones</span>
        </div>

        {goals.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {goals.map((g) => {
              const dotClass =
                g.status === 'Completed'
                  ? 'bg-emerald-500'
                  : g.status === 'At Risk'
                  ? 'bg-red-500'
                  : 'bg-zinc-900 dark:bg-zinc-200';

              return (
                <div key={g.id} className="px-5 py-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {g.title}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {g.category}
                        </span>
                        {g.targetDate && (
                          <span className="text-[11px] font-mono text-zinc-400">
                            Target {new Date(g.targetDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {g.description && <p className="text-xs text-zinc-500">{g.description}</p>}
                      {g.actionSteps && (
                        <p className="text-[11px] text-zinc-500">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">Action steps:</span> {g.actionSteps}
                        </p>
                      )}
                      {g.managerComment && (
                        <p className="text-[11px] text-zinc-500 bg-zinc-50 dark:bg-zinc-950/50 px-3 py-1.5 rounded-lg border border-zinc-100 dark:border-zinc-800">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">Manager note:</span> {g.managerComment}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                        {g.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(g.id)}
                        title="Remove goal"
                        className="p-1.5 text-zinc-400 hover:text-red-500 rounded-full hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Progress Controls */}
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={g.progress}
                      onChange={(e) => onUpdateGoal(g.id, { progress: parseInt(e.target.value, 10) })}
                      className="flex-1 accent-zinc-900 dark:accent-zinc-100 cursor-pointer h-1.5"
                    />
                    <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 w-10 text-right">
                      {g.progress}%
                    </span>
                    <select
                      value={g.status}
                      onChange={(e) => onUpdateGoal(g.id, { status: e.target.value })}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    >
                      <option value="On Track">On Track</option>
                      <option value="At Risk">At Risk</option>
                      <option value="Completed">Completed</option>
                      <option value="Deferred">Deferred</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No PDP goals yet. Click &ldquo;Add PDP goal&rdquo; to set development objectives with your manager.
          </div>
        )}
      </div>

      {/* Routine Performance Reviews & Assessments */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Performance reviews &amp; check-ins ({reviews.length})
          </h4>
          <span className="text-[11px] text-zinc-400">Self-assessment &amp; manager evaluations</span>
        </div>

        {reviews.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {reviews.map((r) => {
              const dotClass =
                r.status === 'Completed'
                  ? 'bg-emerald-500'
                  : r.status === 'Manager Review'
                  ? 'bg-indigo-500'
                  : 'bg-amber-500';

              return (
                <div key={r.id} className="px-5 py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {r.cycleName}
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        {r.reviewType}
                      </span>
                      {r.dueDate && (
                        <span className="text-[11px] font-mono text-zinc-400">
                          Due {new Date(r.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                        {r.status}
                      </span>

                      {r.status === 'Self-Assessment' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAssessingReview(r);
                            setAssessText(r.selfAssessment || '');
                            setAssessRating(r.selfRating || 4);
                          }}
                          className="px-3 py-1 rounded-full text-[11px] font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                        >
                          Complete self-assessment
                        </button>
                      )}

                      {r.managerAssessment && !r.signedOffByEmployeeAt && (
                        <button
                          type="button"
                          onClick={() => onSignOffReview(r.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                        >
                          <CheckCircle2 size={12} />
                          Acknowledge &amp; sign off
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {r.selfAssessment && (
                      <div className="p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-zinc-500">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">Self-assessment</span>
                          {r.selfRating && <span className="font-mono">Rating: {r.selfRating}/5</span>}
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-400">{r.selfAssessment}</p>
                      </div>
                    )}

                    {r.managerAssessment && (
                      <div className="p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-zinc-500">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            Manager review {r.reviewerName ? `(${r.reviewerName})` : ''}
                          </span>
                          {r.managerRating && <span className="font-mono">Rating: {r.managerRating}/5</span>}
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-400">{r.managerAssessment}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No performance reviews recorded yet. Click &ldquo;Log check-in&rdquo; or wait for HR to open a review cycle.
          </div>
        )}
      </div>

      {/* Add PDP Goal Modal */}
      <AuroraModal
        isOpen={showGoalModal}
        onClose={() => setShowGoalModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Add PDP goal"
          subtitle="Define a personal development objective, action plan, and target date."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowGoalModal(false)}
        />
        <form onSubmit={handleGoalSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Goal title</label>
              <input
                type="text"
                required
                placeholder="e.g. Lead architecture design for Q3 platform migration"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Category</label>
                <select value={goalCategory} onChange={(e) => setGoalCategory(e.target.value)} className={inputClass}>
                  <option value="PDP">Personal Development (PDP)</option>
                  <option value="OKR">Performance OKR</option>
                  <option value="SKILL">Technical / Role Skill</option>
                  <option value="LEADERSHIP">Leadership &amp; Growth</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Target date</label>
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Description</label>
              <textarea
                rows={2}
                value={goalDesc}
                onChange={(e) => setGoalDesc(e.target.value)}
                placeholder="Why this goal matters for your growth and team outcomes..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Action steps</label>
              <textarea
                rows={2}
                value={actionSteps}
                onChange={(e) => setActionSteps(e.target.value)}
                placeholder="Concrete milestones, mentoring, or training required..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Success measure</label>
              <input
                type="text"
                value={successMeasure}
                onChange={(e) => setSuccessMeasure(e.target.value)}
                placeholder="How completion will be measured"
                className={inputClass}
              />
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowGoalModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving || !goalTitle.trim()} className={primaryBtnClass}>
              {isSaving ? 'Saving...' : 'Save goal'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Log Check-in / Review Modal */}
      <AuroraModal
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Log performance check-in"
          subtitle="Record a routine 1:1 performance check-in or self-assessment for manager review."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowReviewModal(false)}
        />
        <form onSubmit={handleReviewSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Cycle / title</label>
                <input
                  type="text"
                  required
                  value={cycleName}
                  onChange={(e) => setCycleName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Review type</label>
                <select value={reviewType} onChange={(e) => setReviewType(e.target.value)} className={inputClass}>
                  <option value="Check-In">Routine Check-In</option>
                  <option value="Probation">Probation Review</option>
                  <option value="Mid-Year">Mid-Year Review</option>
                  <option value="Annual">Annual Review</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Self-rating (1–5)
              </label>
              <select
                value={selfRating}
                onChange={(e) => setSelfRating(parseInt(e.target.value, 10))}
                className={inputClass}
              >
                <option value={5}>5 — Exceptional</option>
                <option value={4}>4 — Exceeds expectations</option>
                <option value={3}>3 — Meets expectations</option>
                <option value={2}>2 — Developing</option>
                <option value={1}>1 — Needs improvement</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Self-assessment &amp; reflections
              </label>
              <textarea
                rows={4}
                required
                value={selfAssessment}
                onChange={(e) => setSelfAssessment(e.target.value)}
                placeholder="Key achievements, challenges overcome, and focus areas for the next period..."
                className={inputClass}
              />
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowReviewModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving || !cycleName.trim()} className={primaryBtnClass}>
              {isSaving ? 'Submitting...' : 'Submit for manager review'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Complete Self-Assessment Modal (for HR-assigned cycles) */}
      <AuroraModal
        isOpen={Boolean(assessingReview)}
        onClose={() => setAssessingReview(null)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Self-assessment"
          subtitle={assessingReview?.cycleName}
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setAssessingReview(null)}
        />
        <form onSubmit={handleSelfAssessSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Self-rating</label>
              <select
                value={assessRating}
                onChange={(e) => setAssessRating(parseInt(e.target.value, 10))}
                className={inputClass}
              >
                <option value={5}>5 — Exceptional</option>
                <option value={4}>4 — Exceeds expectations</option>
                <option value={3}>3 — Meets expectations</option>
                <option value={2}>2 — Developing</option>
                <option value={1}>1 — Needs improvement</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Reflection</label>
              <textarea
                rows={4}
                required
                value={assessText}
                onChange={(e) => setAssessText(e.target.value)}
                placeholder="Summarize your contributions, growth, and support needed..."
                className={inputClass}
              />
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setAssessingReview(null)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving || !assessText.trim()} className={primaryBtnClass}>
              {isSaving ? 'Submitting...' : 'Submit self-assessment'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
