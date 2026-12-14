import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Play,
  Plus,
  Trash2,
  Pencil,
  SlidersHorizontal,
  Clock,
  KeyRound,
  Video,
  Check,
  X,
  ListChecks,
  Globe,
  Layers,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { testingApi } from '../../../services/testingService';
import { StudioLifecycleToolbar } from '../Common/StudioLifecycleControls';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import {
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
} from '../../Settings/ConfigurePrimitives';
import { TestCaseEditorDrawer } from './TestCaseEditorDrawer';
import { PageLoader } from '../../UI/PageLoader';
import type {
  TestAuthProfile,
  TestAuthType,
  TestCase,
  TestCaseMode,
  TestPriority,
  TestRecording,
  TestRun,
  TestSuite,
  TestTargetType,
} from '../../../types/testing';

const RUN_STATUS_BADGE: Record<string, string> = {
  PASSED: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
  FAILED: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
  BLOCKED: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
  RUNNING: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
  QUEUED: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
};

function formatRelative(dateStr?: string | null): string {
  if (!dateStr) return 'Never';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

export interface TestStudioProps {
  initialSuiteId?: string | null;
  externalName?: string;
  externalDescription?: string;
  onDetailsChange?: (details: { name: string; description: string }) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSuiteSaved?: (suite: TestSuite) => void;
}

export const TestStudio: React.FC<TestStudioProps> = ({
  initialSuiteId,
  externalName,
  externalDescription,
  onDetailsChange,
  onDirtyChange,
  onSuiteSaved,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuth();
  const { tenant, environment, launchWorkspaceApp } = usePlatform();
  const token = session?.access_token || '';
  const tenantId = tenant?.id || '';

  const [suiteId, setSuiteId] = useState<string | null>(initialSuiteId || null);
  const [suite, setSuite] = useState<(TestSuite & { runs?: TestRun[] }) | null>(null);
  const [loading, setLoading] = useState(Boolean(initialSuiteId));
  const [activeTab, setActiveTab] = useState<'cases' | 'runs' | 'settings' | 'auth' | 'recordings'>(
    initialSuiteId ? 'cases' : 'settings'
  );

  // Suite form state
  const [name, setName] = useState(externalName || '');
  const [description, setDescription] = useState(externalDescription || '');

  // Sync name & description updates from host InContextBuilderModal top bar
  useEffect(() => {
    if (externalName !== undefined && externalName !== name) {
      setName(externalName);
    }
  }, [externalName]);

  useEffect(() => {
    if (externalDescription !== undefined && externalDescription !== description) {
      setDescription(externalDescription);
    }
  }, [externalDescription]);
  const [category, setCategory] = useState('Functional');
  const [targetType, setTargetType] = useState<TestTargetType>('AURORA_APP');
  const [baseUrl, setBaseUrl] = useState('');
  const [authProfileId, setAuthProfileId] = useState('');
  const [solutionId, setSolutionId] = useState('');
  const [scheduleCron, setScheduleCron] = useState('');
  const [isDeployGate, setIsDeployGate] = useState(false);
  const [prodSafe, setProdSafe] = useState(false);
  const [savingSuite, setSavingSuite] = useState(false);

  // Reference lists
  const [authProfiles, setAuthProfiles] = useState<TestAuthProfile[]>([]);
  const [solutions, setSolutions] = useState<Array<{ id: string; name: string; category: string }>>([]);
  const [recordings, setRecordings] = useState<TestRecording[]>([]);

  // Case authoring & runs
  const [editingCase, setEditingCase] = useState<TestCase | null>(null);
  const [showNewCase, setShowNewCase] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState('');
  const [newCaseMode, setNewCaseMode] = useState<TestCaseMode>('AUTOMATED_UI');
  const [newCasePriority, setNewCasePriority] = useState<TestPriority>('MEDIUM');
  const [newCaseStepText, setNewCaseStepText] = useState('');

  const [running, setRunning] = useState(false);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);

  // Auth profile creation
  const [showNewAuth, setShowNewAuth] = useState(false);
  const [newAuthName, setNewAuthName] = useState('');
  const [newAuthTarget, setNewAuthTarget] = useState<TestTargetType>('EXTERNAL_URL');
  const [newAuthType, setNewAuthType] = useState<TestAuthType>('BEARER');
  const [newAuthSecret, setNewAuthSecret] = useState('');

  const hydrateForm = (s: TestSuite) => {
    setName(s.name);
    setDescription(s.description || '');
    onDetailsChange?.({ name: s.name, description: s.description || '' });
    setCategory(s.category || 'General');
    setTargetType(s.targetType);
    setBaseUrl(s.baseUrl || '');
    setAuthProfileId(s.authProfileId || '');
    setSolutionId(s.solutionId || '');
    setScheduleCron(s.scheduleCron || '');
    setIsDeployGate(s.isDeployGate);
    setProdSafe(s.prodSafe);
  };

  const loadSuiteData = useCallback(async (id: string | null) => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [authData, solData, recData, suiteData] = await Promise.all([
        testingApi.listAuthProfiles(token, tenantId),
        testingApi.listSolutions(token, tenantId).catch(() => []),
        testingApi.listRecordings(token, tenantId),
        id ? testingApi.getSuite(token, tenantId, id) : Promise.resolve(null),
      ]);
      setAuthProfiles(authData);
      setSolutions(solData);
      setRecordings(recData);
      if (suiteData) {
        setSuite(suiteData);
        hydrateForm(suiteData);
      } else {
        setSuite(null);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to load Test Studio');
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    setSuiteId(initialSuiteId || null);
    setActiveTab(initialSuiteId ? 'cases' : 'settings');
    setSelectedRun(null);
    loadSuiteData(initialSuiteId || null);
  }, [initialSuiteId, loadSuiteData]);

  const handleSaveSuite = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      toast.error('Suite name is required');
      return;
    }
    setSavingSuite(true);
    try {
      let saved: TestSuite;
      if (suiteId) {
        saved = await testingApi.updateSuite(token, tenantId, suiteId, {
          name: name.trim(),
          description: description.trim() || null,
          category: category.trim() || 'General',
          targetType,
          baseUrl: targetType === 'EXTERNAL_URL' ? baseUrl.trim() : null,
          authProfileId: authProfileId || null,
          solutionId: solutionId || null,
          scheduleCron: scheduleCron.trim() || null,
          isDeployGate,
          prodSafe,
        });
        toast.success(`Saved "${saved.name}"`);
      } else {
        saved = await testingApi.createSuite(token, tenantId, {
          name: name.trim(),
          description: description.trim() || undefined,
          category: category.trim() || 'General',
          environment: environment || 'DEV',
          targetType,
          baseUrl: targetType === 'EXTERNAL_URL' ? baseUrl.trim() : undefined,
          authProfileId: authProfileId || undefined,
          isDeployGate,
          prodSafe,
        });
        setSuiteId(saved.id);
        setActiveTab('cases');
        toast.success(`Created test suite "${saved.name}"`);
      }
      onDirtyChange?.(false);
      onSuiteSaved?.(saved);
      await loadSuiteData(saved.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save test suite');
    } finally {
      setSavingSuite(false);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suiteId || !newCaseTitle.trim()) return;
    try {
      const steps = newCaseStepText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((instruction, idx) => ({
          id: `step_${Date.now()}_${idx}`,
          action: newCaseMode === 'MANUAL' ? ('MANUAL_CHECK' as const) : ('CLICK' as const),
          instruction,
        }));
      const created = await testingApi.createCase(token, tenantId, suiteId, {
        title: newCaseTitle.trim(),
        mode: newCaseMode,
        priority: newCasePriority,
        steps,
      });
      toast.success(`Added ${created.key}`);
      setShowNewCase(false);
      setNewCaseTitle('');
      setNewCaseStepText('');
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to add test case');
    }
  };

  const handleSaveCaseEdits = async (updates: Partial<TestCase>) => {
    if (!editingCase || !suiteId) return;
    await testingApi.updateCase(token, tenantId, editingCase.id, updates);
    toast.success(`Saved ${editingCase.key}`);
    await loadSuiteData(suiteId);
  };

  const handleDeleteCase = async (caseId: string) => {
    if (!suiteId) return;
    try {
      await testingApi.deleteCase(token, tenantId, caseId);
      toast.success('Test case deleted');
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete case');
    }
  };

  const handleRunSuite = async () => {
    if (!suiteId) return;
    setRunning(true);
    try {
      const run = await testingApi.triggerRun(token, tenantId, suiteId, {
        environment: environment || suite?.environment || 'DEV',
        triggerSource: 'MANUAL',
      });
      toast.success(`Run finished: ${run.status} (${run.passedCases}/${run.totalCases} passed)`);
      setSelectedRun(run);
      setActiveTab('runs');
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to run suite');
    } finally {
      setRunning(false);
    }
  };

  const handleSelectRun = async (runId: string) => {
    try {
      const detail = await testingApi.getRun(token, tenantId, runId);
      setSelectedRun(detail);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load run details');
    }
  };

  const handleSignOff = async (runId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const updated = await testingApi.signOffRun(token, tenantId, runId, decision);
      setSelectedRun((prev) => (prev ? { ...prev, ...updated } : updated));
      toast.success(`UAT sign-off marked ${decision}`);
      if (suiteId) await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save sign-off');
    }
  };

  const handleCreateAuthProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAuthName.trim() || !newAuthSecret.trim()) return;
    try {
      await testingApi.createAuthProfile(token, tenantId, {
        name: newAuthName.trim(),
        targetType: newAuthTarget,
        authType: newAuthType,
        secretPayload: newAuthSecret.trim(),
      });
      toast.success('Encrypted auth profile saved');
      setShowNewAuth(false);
      setNewAuthName('');
      setNewAuthSecret('');
      const authData = await testingApi.listAuthProfiles(token, tenantId);
      setAuthProfiles(authData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save auth profile');
    }
  };

  const testLifecycle = useStudioLifecycle({
    studioType: 'test',
    artifactId: suiteId || null,
    artifactName: name || suite?.name || 'Test Suite',
    solutionId: suite?.solutionId || null,
    getSnapshot: () => ({
      name,
      suite,
      testCases: suite?.testCases || [],
    }),
    onPersistDraft: async () => {
      await handleSaveSuite();
    },
  });

  if (loading) {
    return <PageLoader label="Loading Test Studio..." />;
  }

  return (
    <div className="h-full flex flex-col bg-zinc-50 dark:bg-zinc-950">
      {/* Studio Sub-Toolbar */}
      <div className="px-6 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-5">
          {[
            { id: 'cases', label: `Test Cases (${suite?.testCases?.length ?? 0})`, icon: ListChecks, disabled: !suiteId },
            { id: 'runs', label: `Runs (${suite?.runs?.length ?? 0})`, icon: Clock, disabled: !suiteId },
            { id: 'settings', label: 'Suite Settings', icon: SlidersHorizontal, disabled: false },
            { id: 'auth', label: `Auth Profiles (${authProfiles.length})`, icon: KeyRound, disabled: false },
            { id: 'recordings', label: `Recordings (${recordings.length})`, icon: Video, disabled: false },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                disabled={t.disabled}
                onClick={() => setActiveTab(t.id as any)}
                className={cn(
                  'py-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors',
                  t.disabled
                    ? 'border-transparent text-zinc-300 dark:text-zinc-700 cursor-not-allowed'
                    : activeTab === t.id
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 cursor-pointer'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer'
                )}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 py-2">
          <button
            type="button"
            onClick={() => launchWorkspaceApp('qa-hub', 'side_dock', navigate, location.pathname)}
            className={cn(CONFIGURE_SECONDARY_BTN, 'gap-1.5 py-1.5 text-xs')}
          >
            <Video size={13} />
            <span>Launch Recorder</span>
          </button>
          {suiteId && (
            <>
              <StudioLifecycleToolbar lifecycle={testLifecycle} />
              <button
                type="button"
                onClick={() => setShowNewCase(true)}
                className={cn(CONFIGURE_SECONDARY_BTN, 'gap-1.5 py-1.5 text-xs')}
              >
                <Plus size={13} />
                <span>Add Case</span>
              </button>
              <button
                type="button"
                disabled={running}
                onClick={handleRunSuite}
                className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5 py-1.5 text-xs')}
              >
                <Play size={13} />
                <span>{running ? 'Running...' : 'Run Suite'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Studio Canvas Body */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto">
          {/* TAB: TEST CASES */}
          {activeTab === 'cases' && suite && (
            <div className="space-y-3">
              {(!suite.testCases || suite.testCases.length === 0) ? (
                <div className="p-12 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-2">
                  <ListChecks size={24} className="mx-auto text-zinc-400" />
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No test cases yet</h3>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Add a manual UAT checklist or automated UI/API test case, or launch the Docked Process Recorder to capture steps automatically.
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewCase(true)}
                      className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}
                    >
                      <Plus size={13} />
                      <span>Add Test Case</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => launchWorkspaceApp('qa-hub', 'side_dock', navigate, location.pathname)}
                      className={cn(CONFIGURE_SECONDARY_BTN, 'gap-1.5')}
                    >
                      <Video size={13} />
                      <span>Record Steps</span>
                    </button>
                  </div>
                </div>
              ) : (
                suite.testCases.map((tc) => (
                  <div
                    key={tc.id}
                    className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-start justify-between gap-4 hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                          {tc.key}
                        </span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                          {tc.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-medium">{tc.mode}</span>
                        <span>·</span>
                        <span>{tc.priority}</span>
                        <span>·</span>
                        <span>{Array.isArray(tc.steps) ? tc.steps.length : 0} steps</span>
                        <span>·</span>
                        <span>{Array.isArray(tc.dataset) ? tc.dataset.length : 0} dataset rows</span>
                        <span>·</span>
                        <span>v{tc.version}</span>
                      </div>
                      {Array.isArray(tc.steps) && tc.steps.length > 0 && (
                        <ol className="mt-1 space-y-0.5 pl-4 list-decimal text-xs text-zinc-600 dark:text-zinc-400">
                          {tc.steps.slice(0, 4).map((st, idx) => (
                            <li key={st.id || idx}>{st.instruction || st.action}</li>
                          ))}
                          {tc.steps.length > 4 && (
                            <li className="list-none text-[11px] text-zinc-400">+{tc.steps.length - 4} more steps</li>
                          )}
                        </ol>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingCase(tc)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil size={12} />
                        <span>Edit Steps</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCase(tc.id)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: RUNS */}
          {activeTab === 'runs' && suite && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-2">
                {(!suite.runs || suite.runs.length === 0) ? (
                  <div className="p-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-xs text-zinc-500">
                    No runs yet. Click <strong>Run Suite</strong> above to execute.
                  </div>
                ) : (
                  suite.runs.map((run) => (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => handleSelectRun(run.id)}
                      className={cn(
                        'w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer',
                        selectedRun?.id === run.id
                          ? 'bg-indigo-50/60 dark:bg-indigo-500/10 border-indigo-400'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                          {run.environment} · {run.triggerSource}
                        </span>
                        <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border', RUN_STATUS_BADGE[run.status] || RUN_STATUS_BADGE.QUEUED)}>
                          {run.status}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-zinc-500">
                        {run.passedCases}/{run.totalCases} passed · {formatRelative(run.createdAt)} · Sign-off: {run.signOffStatus}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="lg:col-span-7">
                {selectedRun ? (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                      <div>
                        <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Run Results</h3>
                        <p className="text-xs text-zinc-500">
                          {selectedRun.environment} · {selectedRun.runnerMode} · {selectedRun.durationMs ?? 0}ms
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSignOff(selectedRun.id, 'APPROVED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={13} />
                          <span>Approve UAT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSignOff(selectedRun.id, 'REJECTED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X size={13} />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {(selectedRun.stepResults || []).map((sr) => (
                        <div
                          key={sr.id}
                          className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-medium text-zinc-900 dark:text-white">
                              #{sr.stepIndex + 1} · {sr.stepTitle || sr.action}
                            </div>
                            {sr.actualResult && <div className="text-[11px] text-zinc-500">{sr.actualResult}</div>}
                            {sr.errorMessage && <div className="text-[11px] text-rose-600">{sr.errorMessage}</div>}
                          </div>
                          <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0', RUN_STATUS_BADGE[sr.status] || RUN_STATUS_BADGE.QUEUED)}>
                            {sr.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-xs text-zinc-500">
                    Select a run to inspect step-by-step traces and UAT sign-off.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: SUITE SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={handleSaveSuite}
              className="max-w-2xl mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4"
            >
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  {suiteId ? 'Suite Configuration' : 'Create New Test Suite'}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Configure the target (Aurora app or external website), authentication profile, schedule, and deployment gate rules.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Suite Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      onDirtyChange?.(true);
                    }}
                    placeholder="e.g. Invoice Approval Regression"
                    className={CONFIGURE_INPUT}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Target Type</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetType('AURORA_APP');
                          onDirtyChange?.(true);
                        }}
                        className={cn(
                          'px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer',
                          targetType === 'AURORA_APP'
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        <Layers size={13} />
                        <span>Aurora App</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetType('EXTERNAL_URL');
                          onDirtyChange?.(true);
                        }}
                        className={cn(
                          'px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer',
                          targetType === 'EXTERNAL_URL'
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        <Globe size={13} />
                        <span>External URL</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Category</label>
                    <input
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        onDirtyChange?.(true);
                      }}
                      className={CONFIGURE_INPUT}
                    />
                  </div>
                </div>

                {targetType === 'EXTERNAL_URL' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Base URL (SSRF-guarded)
                    </label>
                    <input
                      required
                      type="url"
                      value={baseUrl}
                      onChange={(e) => {
                        setBaseUrl(e.target.value);
                        onDirtyChange?.(true);
                      }}
                      placeholder="https://example.com"
                      className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Auth Profile</label>
                    <select
                      value={authProfileId}
                      onChange={(e) => {
                        setAuthProfileId(e.target.value);
                        onDirtyChange?.(true);
                      }}
                      className={CONFIGURE_INPUT}
                    >
                      <option value="">None (Active Session)</option>
                      {authProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.authType})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Linked Solution</label>
                    <select
                      value={solutionId}
                      onChange={(e) => {
                        setSolutionId(e.target.value);
                        onDirtyChange?.(true);
                      }}
                      className={CONFIGURE_INPUT}
                    >
                      <option value="">Standalone Suite</option>
                      {solutions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Schedule Cron (optional)
                  </label>
                  <input
                    value={scheduleCron}
                    onChange={(e) => {
                      setScheduleCron(e.target.value);
                      onDirtyChange?.(true);
                    }}
                    placeholder="e.g. 0 2 * * *"
                    className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      onDirtyChange?.(true);
                    }}
                    className={CONFIGURE_INPUT}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDeployGate}
                      onChange={(e) => {
                        setIsDeployGate(e.target.checked);
                        onDirtyChange?.(true);
                      }}
                    />
                    <span>Solution Deploy Gate</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodSafe}
                      onChange={(e) => {
                        setProdSafe(e.target.checked);
                        onDirtyChange?.(true);
                      }}
                    />
                    <span>PROD Safe (read-only)</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button type="submit" disabled={savingSuite} className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}>
                  <Save size={13} />
                  <span>{savingSuite ? 'Saving...' : suiteId ? 'Save Suite Settings' : 'Create & Open Suite'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB: AUTH PROFILES */}
          {activeTab === 'auth' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Encrypted Test Auth Profiles</h3>
                  <p className="text-xs text-zinc-500">AES-256-GCM encrypted credentials for Aurora or external websites.</p>
                </div>
                <button type="button" onClick={() => setShowNewAuth(true)} className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}>
                  <Plus size={13} />
                  <span>New Auth Profile</span>
                </button>
              </div>
              {authProfiles.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                  No auth profiles configured yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {authProfiles.map((p) => (
                    <div key={p.id} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-zinc-500">
                          {p.targetType} · {p.authType} · Hint: <code className="font-mono">{p.keyHint}</code>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await testingApi.deleteAuthProfile(token, tenantId, p.id);
                          setAuthProfiles((prev) => prev.filter((item) => item.id !== p.id));
                          toast.success('Auth profile deleted');
                        }}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: RECORDINGS */}
          {activeTab === 'recordings' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Captured Process Recordings</h3>
                  <p className="text-xs text-zinc-500">Open QA Hub in side-dock mode to record new flows or play back video timelines.</p>
                </div>
                <button
                  type="button"
                  onClick={() => launchWorkspaceApp('qa-hub', 'side_dock', navigate, location.pathname)}
                  className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}
                >
                  <Video size={13} />
                  <span>Open Docked Recorder</span>
                </button>
              </div>
              {recordings.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                  No recordings captured yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {recordings.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{rec.title}</div>
                        <div className="text-[11px] text-zinc-500">
                          {rec.targetType} · {rec.stepTimestamps?.length || 0} steps · {formatRelative(rec.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await testingApi.deleteRecording(token, tenantId, rec.id);
                            setRecordings((prev) => prev.filter((item) => item.id !== rec.id));
                            toast.success('Recording deleted');
                          } catch (err: any) {
                            toast.error(err.message || 'Failed to delete recording');
                          }
                        }}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer shrink-0"
                        title="Delete recording"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Visual Step & Dataset Editor Drawer */}
      {editingCase && (
        <TestCaseEditorDrawer
          testCase={editingCase}
          onClose={() => setEditingCase(null)}
          onSave={handleSaveCaseEdits}
        />
      )}

      {/* Add Test Case Modal */}
      {showNewCase && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCase}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Add Test Case</h3>
              <button type="button" onClick={() => setShowNewCase(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Title</label>
                <input
                  required
                  value={newCaseTitle}
                  onChange={(e) => setNewCaseTitle(e.target.value)}
                  placeholder="e.g. Submit invoice over $10k triggers manager approval"
                  className={CONFIGURE_INPUT}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Mode</label>
                  <select value={newCaseMode} onChange={(e) => setNewCaseMode(e.target.value as TestCaseMode)} className={CONFIGURE_INPUT}>
                    <option value="AUTOMATED_UI">Automated UI</option>
                    <option value="MANUAL">Manual / UAT</option>
                    <option value="API_WORKFLOW">API & Workflow</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Priority</label>
                  <select value={newCasePriority} onChange={(e) => setNewCasePriority(e.target.value as TestPriority)} className={CONFIGURE_INPUT}>
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Initial Steps (one per line)</label>
                <textarea
                  rows={4}
                  value={newCaseStepText}
                  onChange={(e) => setNewCaseStepText(e.target.value)}
                  placeholder={"Navigate to Invoices\nClick New Invoice\nSubmit and verify Pending Approval"}
                  className={CONFIGURE_INPUT}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewCase(false)} className={CONFIGURE_SECONDARY_BTN}>
                Cancel
              </button>
              <button type="submit" className={CONFIGURE_PRIMARY_BTN}>
                Add Test Case
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Auth Profile Modal */}
      {showNewAuth && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAuthProfile}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">New Encrypted Auth Profile</h3>
              <button type="button" onClick={() => setShowNewAuth(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Profile Name</label>
                <input required value={newAuthName} onChange={(e) => setNewAuthName(e.target.value)} className={CONFIGURE_INPUT} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Target</label>
                  <select value={newAuthTarget} onChange={(e) => setNewAuthTarget(e.target.value as TestTargetType)} className={CONFIGURE_INPUT}>
                    <option value="EXTERNAL_URL">External Website</option>
                    <option value="AURORA_APP">Aurora App</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Auth Type</label>
                  <select value={newAuthType} onChange={(e) => setNewAuthType(e.target.value as TestAuthType)} className={CONFIGURE_INPUT}>
                    <option value="BEARER">Bearer Token</option>
                    <option value="BASIC">Basic Auth</option>
                    <option value="FORM_LOGIN">Form Login</option>
                    <option value="COOKIES">Session Cookies</option>
                    <option value="CUSTOM_HEADERS">Custom Headers</option>
                    <option value="AURORA_SESSION">Aurora Session</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Secret / JSON Credentials</label>
                <textarea required rows={3} value={newAuthSecret} onChange={(e) => setNewAuthSecret(e.target.value)} className={CONFIGURE_INPUT} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewAuth(false)} className={CONFIGURE_SECONDARY_BTN}>
                Cancel
              </button>
              <button type="submit" className={CONFIGURE_PRIMARY_BTN}>
                Save Encrypted Profile
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
