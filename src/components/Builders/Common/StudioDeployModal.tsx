import React, { useState, useEffect, useMemo } from 'react';
import {
  Rocket,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Calendar,
  Loader2,
  FlaskConical,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { StudioLifecycleController } from '../../../hooks/useStudioLifecycle';
import { StudioPreflightReport } from '../../../types/studioLifecycle';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';

const CURRENT_DRAFT_OPTION = '__current_draft__';

export interface StudioDeployModalProps {
  isOpen: boolean;
  onClose: () => void;
  lifecycle: StudioLifecycleController<any>;
  initialVersionId?: string | null;
}

export const StudioDeployModal: React.FC<StudioDeployModalProps> = ({
  isOpen,
  onClose,
  lifecycle,
  initialVersionId,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string>(CURRENT_DRAFT_OPTION);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [timing, setTiming] = useState<'now' | 'schedule'>('now');
  const [scheduledFor, setScheduledFor] = useState<string>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [preflight, setPreflight] = useState<StudioPreflightReport | null>(null);
  const [loadingPreflight, setLoadingPreflight] = useState(false);
  const [showDiffDetails, setShowDiffDetails] = useState(false);
  const [bypassTestGates, setBypassTestGates] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedTarget(initialVersionId || CURRENT_DRAFT_OPTION);
    setReleaseNotes('');
    setTiming('now');
    setBypassTestGates(false);
    setShowDiffDetails(false);
  }, [isOpen, initialVersionId]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadingPreflight(true);
    const versionId = selectedTarget === CURRENT_DRAFT_OPTION ? undefined : selectedTarget;
    lifecycle.runPreflight({ versionId }).then((report) => {
      if (!cancelled) {
        setPreflight(report);
        setLoadingPreflight(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedTarget]);

  const selectedVersionObj = useMemo(
    () => lifecycle.versions.find((v) => v.id === selectedTarget) || null,
    [lifecycle.versions, selectedTarget]
  );

  const isRollback = Boolean(
    selectedVersionObj &&
      lifecycle.liveVersion &&
      selectedVersionObj.versionNumber < lifecycle.liveVersion.versionNumber
  );

  const hasBlockers = Boolean(
    preflight &&
      !preflight.ready &&
      !(bypassTestGates && preflight.blockers.every((b) => b.id === 'test-gates-blocked'))
  );

  const handleConfirm = async () => {
    if (isRollback && selectedVersionObj) {
      const ok = await lifecycle.rollbackToVersion(
        selectedVersionObj.id,
        releaseNotes.trim() || undefined
      );
      if (ok) onClose();
      return;
    }

    const ok = await lifecycle.deploy({
      versionId: selectedTarget === CURRENT_DRAFT_OPTION ? undefined : selectedTarget,
      releaseNotes: releaseNotes.trim() || undefined,
      mode: timing === 'schedule' ? 'SCHEDULED' : 'IMMEDIATE',
      scheduledFor: timing === 'schedule' ? new Date(scheduledFor).toISOString() : null,
      bypassTestGates,
    });
    if (ok) onClose();
  };

  if (!isOpen) return null;

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose}>
      <AuroraModalHeader
        icon={isRollback ? <RotateCcw size={16} /> : <Rocket size={16} />}
        tone={isRollback ? 'amber' : 'indigo'}
        title={
          isRollback
            ? `Rollback ${lifecycle.config.artifactNoun}`
            : `${lifecycle.config.deployVerb} ${lifecycle.config.artifactNoun}`
        }
        subtitle={`${lifecycle.artifactName || lifecycle.config.artifactNoun} · Target: ${lifecycle.environment}`}
        onClose={onClose}
      />

      <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
        {/* Version Target Picker */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Version to {isRollback ? 'Rollback To' : lifecycle.config.deployVerb}
          </label>
          <select
            value={selectedTarget}
            onChange={(e) => setSelectedTarget(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value={CURRENT_DRAFT_OPTION}>
              Current Working Draft (creates v{(lifecycle.latestVersion?.versionNumber || 0) + 1} automatically)
            </option>
            {lifecycle.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.versionTag} — {v.status === 'DEPLOYED' ? 'CURRENTLY LIVE' : v.summary || 'Snapshot'} (
                {new Date(v.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>

        {/* Rollback banner */}
        {isRollback && selectedVersionObj && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <RotateCcw size={15} className="shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Rolling back from {lifecycle.liveVersion?.versionTag} to {selectedVersionObj.versionTag}</div>
              <p className="text-[11px] opacity-90 mt-0.5">
                This restores the live configuration to {selectedVersionObj.versionTag} and records a rollback event in the audit trail.
              </p>
            </div>
          </div>
        )}

        {/* Preflight & Test Gates */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Preflight & Impact Checks
            </span>
            {loadingPreflight ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Loader2 size={12} className="animate-spin" />
                Checking...
              </span>
            ) : preflight?.ready ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={13} />
                Ready to {lifecycle.config.deployVerb.toLowerCase()}
              </span>
            ) : preflight ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                <ShieldAlert size={13} />
                {preflight.blockers.length} blocker{preflight.blockers.length === 1 ? '' : 's'}
              </span>
            ) : null}
          </div>

          {preflight && (
            <>
              {/* Diff summary */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    +{preflight.diff.added} added
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    ~{preflight.diff.modified} modified
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300">
                    -{preflight.diff.removed} removed
                  </span>
                </div>
                {preflight.diff.changes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDiffDetails((v) => !v)}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    {showDiffDetails ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    {showDiffDetails ? 'Hide changes' : 'View changes'}
                  </button>
                )}
              </div>

              {showDiffDetails && preflight.diff.changes.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {preflight.diff.changes.slice(0, 25).map((ch, idx) => (
                    <div key={`${ch.path}-${idx}`} className="px-2.5 py-1.5 text-[11px] font-mono flex items-center justify-between gap-2">
                      <span className="truncate text-zinc-700 dark:text-zinc-300">{ch.path}</span>
                      <span
                        className={cn(
                          'text-[10px] uppercase font-sans font-semibold shrink-0',
                          ch.type === 'added' && 'text-emerald-600',
                          ch.type === 'modified' && 'text-amber-600',
                          ch.type === 'removed' && 'text-rose-600'
                        )}
                      >
                        {ch.type}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Test Studio Deploy Gates */}
              {lifecycle.config.supportsTestGates && preflight.testGates.totalGates > 0 && (
                <div
                  className={cn(
                    'p-2.5 rounded-lg border text-xs flex items-start gap-2',
                    preflight.testGates.passed
                      ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                  )}
                >
                  <FlaskConical size={14} className="shrink-0 mt-0.5" />
                  <div className="space-y-1 flex-1">
                    <div className="font-semibold">
                      Test Studio Deploy Gates ({preflight.testGates.totalGates - preflight.testGates.blockingSuites.length}/{preflight.testGates.totalGates} passed)
                    </div>
                    {!preflight.testGates.passed && (
                      <>
                        <ul className="list-disc list-inside text-[11px] space-y-0.5">
                          {preflight.testGates.blockingSuites.map((s) => (
                            <li key={s.suiteId}>
                              {s.suiteName} — <span className="font-medium">{s.latestStatus}</span>
                            </li>
                          ))}
                        </ul>
                        <label className="inline-flex items-center gap-1.5 pt-1 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bypassTestGates}
                            onChange={(e) => setBypassTestGates(e.target.checked)}
                            className="rounded border-rose-300"
                          />
                          <span>Override failing test gates (logged in audit trail)</span>
                        </label>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Blockers & Warnings */}
              {preflight.blockers
                .filter((b) => b.id !== 'test-gates-blocked')
                .map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
                  >
                    <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">{b.title}</div>
                      <div className="text-[11px] opacity-90">{b.detail}</div>
                    </div>
                  </div>
                ))}

              {preflight.warnings.map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">{w.title}</div>
                    <div className="text-[11px] opacity-90">{w.detail}</div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Release Notes */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Release Notes <span className="text-zinc-400 font-normal">(optional)</span>
          </label>
          <textarea
            rows={2}
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            placeholder="Summarize what changed in this release for the audit log..."
            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-none"
          />
        </div>

        {/* Rollout Timing */}
        {lifecycle.config.supportsSchedule && !isRollback && (
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Rollout Timing</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTiming('now')}
                className={cn(
                  'p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2',
                  timing === 'now'
                    ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                )}
              >
                <Rocket size={14} />
                <div>
                  <div className="text-xs font-semibold">Deploy Now</div>
                  <div className="text-[10px] opacity-80">Promote immediately</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTiming('schedule')}
                className={cn(
                  'p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2',
                  timing === 'schedule'
                    ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                )}
              >
                <Clock size={14} />
                <div>
                  <div className="text-xs font-semibold">Schedule</div>
                  <div className="text-[10px] opacity-80">Promote at a future time</div>
                </div>
              </button>
            </div>

            {timing === 'schedule' && (
              <div className="flex items-center gap-2 pt-1">
                <Calendar size={14} className="text-zinc-400 shrink-0" />
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="flex-1 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            )}
          </div>
        )}
      </div>

      <AuroraModalFooter>
        <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
          Cancel
        </button>
        <button
          type="button"
          disabled={lifecycle.isBusy || hasBlockers}
          onClick={handleConfirm}
          className={cn(
            AURORA_MODAL_PRIMARY_BTN,
            isRollback && 'bg-amber-600 hover:bg-amber-700',
            'inline-flex items-center gap-1.5 disabled:opacity-50'
          )}
        >
          {lifecycle.isBusy ? (
            <Loader2 size={13} className="animate-spin" />
          ) : isRollback ? (
            <RotateCcw size={13} />
          ) : timing === 'schedule' ? (
            <Clock size={13} />
          ) : (
            <Rocket size={13} />
          )}
          <span>
            {isRollback
              ? `Rollback to ${selectedVersionObj?.versionTag}`
              : timing === 'schedule'
                ? 'Schedule Deployment'
                : `${lifecycle.config.deployVerb} to ${lifecycle.environment}`}
          </span>
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
