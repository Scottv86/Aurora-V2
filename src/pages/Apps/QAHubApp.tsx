import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FlaskConical,
  Video,
  Play,
  Check,
  X,
  AlertTriangle,
  Pin,
  Trash2,
  Clock,
  RefreshCw,
  ListChecks,
  CheckCircle2,
  ExternalLink,
  Zap,
  Square,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { testingApi } from '../../services/testingService';
import { ProcessRecorderPanel } from '../../components/Builders/TestStudio/ProcessRecorderPanel';
import { PageLoader } from '../../components/UI/PageLoader';
import { runInAppLiveReplay, ReplayProgressEvent } from '../../utils/inAppTestReplay';
import type { TestRecording, TestRun, TestStepResult, TestSuite } from '../../types/testing';

interface QAHubAppProps {
  compact?: boolean;
}

export const QAHubApp: React.FC<QAHubAppProps> = ({ compact = false }) => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { tenant, environment } = usePlatform();
  const token = session?.access_token || '';
  const tenantId = tenant?.id || '';

  const [activeTab, setActiveTab] = useState<'recorder' | 'uat' | 'recordings'>('recorder');
  const [loading, setLoading] = useState(true);
  const [suites, setSuites] = useState<TestSuite[]>([]);
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [activeRun, setActiveRun] = useState<TestRun | null>(null);
  const [recordings, setRecordings] = useState<TestRecording[]>([]);

  const [selectedRec, setSelectedRec] = useState<TestRecording | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isReplaying, setIsReplaying] = useState(false);
  const [replayProgress, setReplayProgress] = useState<ReplayProgressEvent | null>(null);
  const replayAbortRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async () => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [suitesData, runsData, recData] = await Promise.all([
        testingApi.listSuites(token, tenantId),
        testingApi.listRuns(token, tenantId),
        testingApi.listRecordings(token, tenantId),
      ]);
      setSuites(suitesData);
      setRuns(runsData);
      setRecordings(recData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load QA Hub');
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    };
  }, [videoObjectUrl]);

  const handleStartUatRun = async (suiteId: string) => {
    try {
      const run = await testingApi.triggerRun(token, tenantId, suiteId, {
        environment: environment || 'DEV',
        triggerSource: 'MANUAL',
      });
      setActiveRun(run);
      toast.success('Test run started');
      const runsData = await testingApi.listRuns(token, tenantId);
      setRuns(runsData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to start test run');
    }
  };

  const handleStopReplay = () => {
    replayAbortRef.current?.abort();
    setIsReplaying(false);
    setReplayProgress(null);
    toast.info('Live replay stopped');
  };

  const handleLiveReplaySuite = async (suiteId: string) => {
    if (isReplaying) return;
    try {
      const fullSuite = await testingApi.getSuite(token, tenantId, suiteId);
      const activeCases = (fullSuite.testCases || []).filter((c) => c.status === 'ACTIVE');
      if (activeCases.length === 0) {
        toast.error('This suite has no active test cases to replay.');
        return;
      }

      const controller = new AbortController();
      replayAbortRef.current = controller;
      setIsReplaying(true);
      toast.info(`Replaying "${fullSuite.name}" live in browser...`);

      const { outcomes, durationMs } = await runInAppLiveReplay({
        testCases: activeCases,
        navigate: (to) => navigate(to),
        signal: controller.signal,
        onProgress: (ev) => setReplayProgress(ev),
      });

      setIsReplaying(false);
      setReplayProgress(null);

      if (outcomes.length > 0) {
        const savedRun = await testingApi.saveInAppReplayRun(token, tenantId, suiteId, {
          environment: environment || fullSuite.environment || 'DEV',
          durationMs,
          outcomes,
        });
        setActiveRun(savedRun);
        const runsData = await testingApi.listRuns(token, tenantId);
        setRuns(runsData);
        toast.success(`Live replay finished: ${savedRun.status} (${savedRun.passedCases}/${savedRun.totalCases} passed)`);
      }
    } catch (err: any) {
      setIsReplaying(false);
      setReplayProgress(null);
      toast.error(err.message || 'Live replay failed');
    }
  };

  const handleOpenRun = async (runId: string) => {
    try {
      const detail = await testingApi.getRun(token, tenantId, runId);
      setActiveRun(detail);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load run');
    }
  };

  const handleMarkStep = async (
    step: TestStepResult,
    status: 'PASSED' | 'FAILED' | 'BLOCKED'
  ) => {
    if (!activeRun) return;
    try {
      const { stepResult, run } = await testingApi.updateStepResult(
        token,
        tenantId,
        activeRun.id,
        step.id,
        { status }
      );
      setActiveRun((prev) =>
        prev
          ? {
              ...prev,
              ...run,
              stepResults: (prev.stepResults || []).map((sr) =>
                sr.id === step.id ? { ...sr, ...stepResult } : sr
              ),
            }
          : null
      );
    } catch (err: any) {
      toast.error(err.message || 'Failed to update step');
    }
  };

  const handleSignOff = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!activeRun) return;
    try {
      const updated = await testingApi.signOffRun(token, tenantId, activeRun.id, decision);
      setActiveRun((prev) => (prev ? { ...prev, ...updated } : updated));
      toast.success(`UAT sign-off recorded: ${decision}`);
      const runsData = await testingApi.listRuns(token, tenantId);
      setRuns(runsData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit sign-off');
    }
  };

  const handleSelectRecording = async (rec: TestRecording) => {
    setSelectedRec(rec);
    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
      setVideoObjectUrl(null);
    }
    if (!rec.mediaUrl) return;
    setLoadingVideo(true);
    try {
      const url = await testingApi.fetchRecordingBlobUrl(token, tenantId, rec.id);
      setVideoObjectUrl(url);
    } catch {
      toast.error('Unable to stream recording media');
    } finally {
      setLoadingVideo(false);
    }
  };

  const handleSeek = (offsetMs: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, offsetMs / 1000);
      videoRef.current.play().catch(() => {});
    }
  };

  const handleTogglePin = async (rec: TestRecording) => {
    try {
      const updated = await testingApi.updateRecording(token, tenantId, rec.id, {
        pinnedForCompliance: !rec.pinnedForCompliance,
      });
      setRecordings((prev) => prev.map((r) => (r.id === rec.id ? updated : r)));
      if (selectedRec?.id === rec.id) setSelectedRec(updated);
      toast.success(updated.pinnedForCompliance ? 'Pinned for compliance (no expiry)' : 'Unpinned');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update recording');
    }
  };

  const handleDeleteRecording = async (recId: string) => {
    try {
      await testingApi.deleteRecording(token, tenantId, recId);
      setRecordings((prev) => prev.filter((r) => r.id !== recId));
      if (selectedRec?.id === recId) {
        setSelectedRec(null);
        if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
        setVideoObjectUrl(null);
      }
      toast.success('Recording deleted');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete recording');
    }
  };

  if (loading && suites.length === 0) {
    return <PageLoader variant={compact ? 'compact' : 'panel'} label="Loading QA Hub..." icon={FlaskConical} />;
  }

  return (
    <div
      data-aurora-recorder-ui="true"
      className="h-full flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
    >
      {/* Header — omitted in compact/docked mode because SideDockedAppPanel already renders the title bar */}
      {!compact && (
        <div className="px-4 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
              <FlaskConical size={16} />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">QA Hub</h1>
              <p className="text-[11px] text-zinc-500 truncate">
                Process Recorder · Guided UAT Runs · Evidence Playback
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadData}
              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw size={14} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/testing')}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Tests</span>
              <ExternalLink size={11} />
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className={cn('bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0', compact ? 'px-3' : 'px-4')}>
        <div className={cn('flex items-center', compact ? 'gap-3 flex-1' : 'gap-4')}>
          {[
            { id: 'recorder', label: compact ? 'Record' : 'Record Process', icon: Video },
            { id: 'uat', label: compact ? `UAT (${runs.length})` : `UAT Runs (${runs.length})`, icon: ListChecks },
            { id: 'recordings', label: compact ? `Videos (${recordings.length})` : `Recordings (${recordings.length})`, icon: Play },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={cn(
                  'py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                  activeTab === t.id
                    ? 'border-violet-600 text-violet-600 dark:text-violet-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Icon size={12} className="shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {compact && (
          <button
            type="button"
            onClick={loadData}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            title="Refresh QA Hub"
          >
            <RefreshCw size={12} />
          </button>
        )}
      </div>

      {/* Body */}
      <div className={cn('flex-1 overflow-y-auto', compact ? 'p-3' : 'p-4')}>
        {activeTab === 'recorder' && (
          <div className="max-w-3xl mx-auto">
            <ProcessRecorderPanel
              token={token}
              tenantId={tenantId}
              suites={suites}
              compact={compact}
              onSaved={loadData}
            />
          </div>
        )}

        {activeTab === 'uat' && (
          <div className={cn('grid gap-4', compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12 max-w-6xl mx-auto')}>
            {/* Live Replay Banner */}
            {isReplaying && (
              <div className={cn(!compact && 'lg:col-span-12', 'rounded-xl border border-violet-300 dark:border-violet-500/40 bg-violet-50 dark:bg-violet-500/10 p-3 flex items-center justify-between gap-2')}>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                    <Zap size={12} className="animate-pulse shrink-0" />
                    <span className="truncate">
                      {replayProgress
                        ? `${replayProgress.testCaseKey} · Step ${replayProgress.stepIndex + 1}/${replayProgress.totalSteps}`
                        : 'Replaying live...'}
                    </span>
                  </div>
                  {replayProgress && (
                    <div className="text-[11px] text-violet-600/80 dark:text-violet-300/80 truncate">
                      {replayProgress.instruction}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleStopReplay}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Square size={10} className="fill-white" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {/* Suites to Start + Recent Runs */}
            <div className={cn(compact ? '' : 'lg:col-span-5', 'space-y-4')}>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Run or Replay Suite
                </div>
                {suites.length === 0 ? (
                  <p className="text-xs text-zinc-500">Create a suite in Tests Studio to start running tests.</p>
                ) : (
                  <div className="space-y-1.5">
                    {suites.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{s.name}</div>
                          <div className="text-[10px] text-zinc-500">{s._count?.testCases ?? 0} cases · {s.targetType === 'EXTERNAL_URL' ? 'External' : 'Aurora'}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {s.targetType === 'AURORA_APP' && (
                            <button
                              type="button"
                              disabled={isReplaying}
                              onClick={() => handleLiveReplaySuite(s.id)}
                              className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title="Take control of this browser tab and replay recorded steps live"
                            >
                              <Zap size={11} />
                              <span>Replay</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartUatRun(s.id)}
                            className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title="Run suite via backend runner / start manual UAT checklist"
                          >
                            <Play size={11} />
                            <span>Run</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Recent Runs
                </div>
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {runs.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleOpenRun(r.id)}
                      className={cn(
                        'w-full text-left p-2.5 rounded-lg border text-xs cursor-pointer transition-colors',
                        activeRun?.id === r.id
                          ? 'border-violet-500 bg-violet-50/60 dark:bg-violet-500/10'
                          : 'border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{r.suite?.name || 'Suite'}</span>
                        <span className="text-[10px] font-bold">{r.status}</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        {r.passedCases}/{r.totalCases} passed · Sign-off: {r.signOffStatus}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Active Guided Checklist */}
            <div className={cn(compact ? '' : 'lg:col-span-7')}>
              {activeRun ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div>
                      <h3 className="text-sm font-bold">{activeRun.suite?.name || 'Active Run'}</h3>
                      <p className="text-[11px] text-zinc-500">
                        Status: <strong>{activeRun.status}</strong> · {activeRun.passedCases}/{activeRun.totalCases} passed · Sign-off: {activeRun.signOffStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSignOff('APPROVED')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 size={12} />
                        <span>Approve UAT</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSignOff('REJECTED')}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X size={12} />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {(activeRun.stepResults || []).map((sr) => (
                      <div
                        key={sr.id}
                        className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold">
                            #{sr.stepIndex + 1} · {sr.stepTitle || sr.action}
                          </div>
                          {sr.expectedResult && (
                            <div className="text-[11px] text-zinc-500">Expected: {sr.expectedResult}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMarkStep(sr, 'PASSED')}
                            className={cn(
                              'p-1.5 rounded-md border cursor-pointer',
                              sr.status === 'PASSED'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-emerald-600'
                            )}
                            title="Mark Passed"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkStep(sr, 'FAILED')}
                            className={cn(
                              'p-1.5 rounded-md border cursor-pointer',
                              sr.status === 'FAILED'
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600'
                            )}
                            title="Mark Failed"
                          >
                            <X size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkStep(sr, 'BLOCKED')}
                            className={cn(
                              'p-1.5 rounded-md border cursor-pointer',
                              sr.status === 'BLOCKED'
                                ? 'bg-amber-500 text-white border-amber-500'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-amber-600'
                            )}
                            title="Mark Blocked"
                          >
                            <AlertTriangle size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-xs text-zinc-500">
                  Start or select a run to step through the guided UAT checklist side-by-side with Aurora.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'recordings' && (
          <div className={cn('grid gap-4', compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12 max-w-6xl mx-auto')}>
            <div className={cn(compact ? '' : 'lg:col-span-5', 'space-y-2')}>
              {recordings.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-zinc-500">
                  No recordings captured yet. Switch to <strong>Record Process</strong> to capture your first walkthrough.
                </div>
              ) : (
                recordings.map((rec) => (
                  <div
                    key={rec.id}
                    onClick={() => handleSelectRecording(rec)}
                    className={cn(
                      'p-3.5 rounded-xl border cursor-pointer transition-colors flex items-start justify-between gap-2',
                      selectedRec?.id === rec.id
                        ? 'border-violet-500 bg-violet-50/60 dark:bg-violet-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{rec.title}</div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        {rec.targetType} · {rec.stepTimestamps?.length || 0} steps
                        {rec.pinnedForCompliance && ' · Pinned'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleTogglePin(rec)}
                        className={cn(
                          'p-1.5 rounded-md cursor-pointer',
                          rec.pinnedForCompliance
                            ? 'text-violet-600 bg-violet-50 dark:bg-violet-500/20'
                            : 'text-zinc-400 hover:text-violet-600'
                        )}
                        title="Pin for compliance (prevent auto-expiry)"
                      >
                        <Pin size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRecording(rec.id)}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 cursor-pointer"
                        title="Delete recording"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className={cn(compact ? '' : 'lg:col-span-7')}>
              {selectedRec ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold">{selectedRec.title}</h3>
                    <p className="text-[11px] text-zinc-500">
                      {selectedRec.targetUrl || selectedRec.targetType}
                    </p>
                  </div>

                  {loadingVideo ? (
                    <div className="h-48 rounded-lg bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">
                      Loading video stream...
                    </div>
                  ) : videoObjectUrl ? (
                    <video
                      ref={videoRef}
                      src={videoObjectUrl}
                      controls
                      className="w-full max-h-80 rounded-lg bg-black border border-zinc-200 dark:border-zinc-800"
                    />
                  ) : (
                    <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                      DOM-only recording (no WebM video track attached).
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Clickable Step Timeline
                    </div>
                    {(selectedRec.stepTimestamps || []).map((st, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSeek(st.offsetMs)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-violet-400 text-xs flex items-center gap-2 cursor-pointer"
                      >
                        <span className="text-[10px] font-mono text-violet-600 dark:text-violet-400 flex items-center gap-0.5 shrink-0">
                          <Clock size={10} />
                          {Math.floor(st.offsetMs / 1000)}s
                        </span>
                        <span className="truncate">{st.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-xs text-zinc-500">
                  Select a recording to play video and jump to individual captured steps.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
