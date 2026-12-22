import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Sparkles,
  Copy,
  RotateCcw,
  Search,
  Pin,
  ShieldCheck,
  AlertTriangle,
  ClipboardCopy,
  Lock,
  Bug,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { testingApi } from '../../../services/testingService';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { DeleteConfirmationModal } from '../../Common/DeleteConfirmationModal';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';
import {
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
} from '../../Settings/ConfigurePrimitives';
import { TestCaseEditorDrawer, ModuleFieldOption } from './TestCaseEditorDrawer';
import { PageLoader } from '../../UI/PageLoader';
import type {
  TestAuthProfile,
  TestAuthType,
  TestCase,
  TestCaseMode,
  TestPriority,
  TestRecording,
  TestRun,
  TestStepResult,
  TestSuite,
  TestTargetType,
} from '../../../types/testing';

const RUN_STATUS_BADGE: Record<string, string> = {
  PASSED: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
  FAILED: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
  BLOCKED: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
  RUNNING: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
  SKIPPED: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  PENDING: 'bg-amber-50/70 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/25',
  QUEUED: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
};

const MODE_LABELS: Record<TestCaseMode, string> = {
  AUTOMATED_UI: 'Automated UI',
  MANUAL: 'Manual UAT',
  API_WORKFLOW: 'API & Workflow',
  HYBRID: 'Hybrid',
};

const SCHEDULE_PRESETS = [
  { id: 'manual', label: 'Manual or Deploy Gate only', cron: '' },
  { id: 'hourly', label: 'Every hour', cron: '0 * * * *' },
  { id: 'daily', label: 'Daily at 2:00 AM', cron: '0 2 * * *' },
  { id: 'weekly', label: 'Weekly on Monday at 2:00 AM', cron: '0 2 * * 1' },
  { id: 'custom', label: 'Custom schedule (Cron)', cron: '__CUSTOM__' },
];

function formatRelative(dateStr?: string | null): string {
  if (!dateStr) return 'Never';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

function formatOffset(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
  const { tenant, environment, modules, launchWorkspaceApp } = usePlatform();
  const token = session?.access_token || '';
  const tenantId = tenant?.id || '';

  const [suiteId, setSuiteId] = useState<string | null>(initialSuiteId || null);
  const [suite, setSuite] = useState<(TestSuite & { runs?: TestRun[] }) | null>(null);
  const [loading, setLoading] = useState(Boolean(initialSuiteId));
  const [activeTab, setActiveTab] = useState<'cases' | 'runs' | 'settings' | 'auth' | 'recordings'>(
    initialSuiteId ? 'cases' : 'settings'
  );
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);

  // Suite form state
  const [name, setName] = useState(externalName || '');
  const [description, setDescription] = useState(externalDescription || '');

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
  const [linkedModuleId, setLinkedModuleId] = useState('');
  const [scheduleCron, setScheduleCron] = useState('');
  const [schedulePreset, setSchedulePreset] = useState<string>('manual');
  const [isDeployGate, setIsDeployGate] = useState(false);
  const [prodSafe, setProdSafe] = useState(false);
  const [savingSuite, setSavingSuite] = useState(false);

  // Reference lists
  const [authProfiles, setAuthProfiles] = useState<TestAuthProfile[]>([]);
  const [solutions, setSolutions] = useState<Array<{ id: string; name: string; category: string }>>([]);
  const [connectors, setConnectors] = useState<Array<{ id: string; name: string; provider: string }>>([]);
  const [recordings, setRecordings] = useState<TestRecording[]>([]);

  // Case authoring, search & filters
  const [caseSearch, setCaseSearch] = useState('');
  const [caseModeFilter, setCaseModeFilter] = useState<'ALL' | TestCaseMode>('ALL');
  const [casePriorityFilter, setCasePriorityFilter] = useState<'ALL' | TestPriority>('ALL');
  const [editingCase, setEditingCase] = useState<TestCase | null>(null);
  const [showNewCase, setShowNewCase] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState('');
  const [newCaseMode, setNewCaseMode] = useState<TestCaseMode>('AUTOMATED_UI');
  const [newCasePriority, setNewCasePriority] = useState<TestPriority>('MEDIUM');
  const [newCaseStepText, setNewCaseStepText] = useState('');
  const [caseToDelete, setCaseToDelete] = useState<TestCase | null>(null);
  const [deletingCase, setDeletingCase] = useState(false);

  // Runs & UAT sign-off
  const [running, setRunning] = useState(false);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);
  const [signOffNotes, setSignOffNotes] = useState('');
  const [defectStep, setDefectStep] = useState<TestStepResult | null>(null);
  const [defectModuleId, setDefectModuleId] = useState('');
  const [defectTitle, setDefectTitle] = useState('');
  const [defectNotes, setDefectNotes] = useState('');
  const [loggingDefect, setLoggingDefect] = useState(false);

  // Guided Auth Profile creation & guarded deletion
  const [showNewAuth, setShowNewAuth] = useState(false);
  const [newAuthName, setNewAuthName] = useState('');
  const [newAuthTarget, setNewAuthTarget] = useState<TestTargetType>('EXTERNAL_URL');
  const [newAuthType, setNewAuthType] = useState<TestAuthType>('BEARER');
  const [authToken, setAuthToken] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoginUrl, setAuthLoginUrl] = useState('');
  const [authRawSecret, setAuthRawSecret] = useState('');
  const [authToDelete, setAuthToDelete] = useState<TestAuthProfile | null>(null);
  const [authDeleteWarnings, setAuthDeleteWarnings] = useState<string[]>([]);
  const [deletingAuth, setDeletingAuth] = useState(false);

  // Recordings playback & guarded deletion
  const [selectedRec, setSelectedRec] = useState<TestRecording | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [recToDelete, setRecToDelete] = useState<TestRecording | null>(null);
  const [deletingRec, setDeletingRec] = useState(false);

  useEffect(() => {
    return () => {
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    };
  }, [videoObjectUrl]);

  const hydrateForm = (s: TestSuite) => {
    setName(s.name);
    setDescription(s.description || '');
    onDetailsChange?.({ name: s.name, description: s.description || '' });
    setCategory(s.category || 'General');
    setTargetType(s.targetType);
    setBaseUrl(s.baseUrl || '');
    setAuthProfileId(s.authProfileId || '');
    setSolutionId(s.solutionId || '');
    setLinkedModuleId(s.linkedModuleId || '');
    const cron = s.scheduleCron || '';
    setScheduleCron(cron);
    const matchedPreset = SCHEDULE_PRESETS.find((p) => p.cron === cron);
    setSchedulePreset(matchedPreset ? matchedPreset.id : cron ? 'custom' : 'manual');
    setIsDeployGate(s.isDeployGate);
    setProdSafe(s.prodSafe);
  };

  const loadSuiteData = useCallback(async (id: string | null) => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [authData, solData, connData, recData, suiteData] = await Promise.all([
        testingApi.listAuthProfiles(token, tenantId),
        testingApi.listSolutions(token, tenantId).catch((): Array<{ id: string; name: string; category: string }> => []),
        testingApi.listConnectors(token, tenantId).catch((): Array<{ id: string; name: string; provider: string }> => []),
        testingApi.listRecordings(token, tenantId),
        id ? testingApi.getSuite(token, tenantId, id) : Promise.resolve(null),
      ]);
      setAuthProfiles(authData);
      setSolutions(solData);
      setConnectors(connData);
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
    setSelectedRec(null);
    loadSuiteData(initialSuiteId || null);
  }, [initialSuiteId, loadSuiteData]);

  // Linked module field options for TestCaseEditorDrawer autocomplete
  const linkedModuleFields = useMemo<ModuleFieldOption[]>(() => {
    if (!linkedModuleId || !Array.isArray(modules)) return [];
    const mod = modules.find((m: any) => m.id === linkedModuleId);
    if (!mod || !Array.isArray((mod as any).fields)) return [];
    return ((mod as any).fields as any[])
      .filter((f) => f && (f.name || f.id))
      .map((f) => ({
        key: String(f.name || f.id),
        label: String(f.label || f.name || f.id),
      }));
  }, [linkedModuleId, modules]);

  // Filtered test cases
  const filteredCases = useMemo(() => {
    const list = suite?.testCases || [];
    const q = caseSearch.trim().toLowerCase();
    return list.filter((tc) => {
      if (caseModeFilter !== 'ALL' && tc.mode !== caseModeFilter) return false;
      if (casePriorityFilter !== 'ALL' && tc.priority !== casePriorityFilter) return false;
      if (!q) return true;
      return (
        tc.title.toLowerCase().includes(q) ||
        tc.key.toLowerCase().includes(q) ||
        (tc.description && tc.description.toLowerCase().includes(q)) ||
        (Array.isArray(tc.tags) && tc.tags.some((t) => String(t).toLowerCase().includes(q)))
      );
    });
  }, [suite?.testCases, caseSearch, caseModeFilter, casePriorityFilter]);

  const handleSaveSuite = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter a suite name.');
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
          linkedModuleId: linkedModuleId || null,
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
          solutionId: solutionId || undefined,
          linkedModuleId: linkedModuleId || undefined,
          scheduleCron: scheduleCron.trim() || undefined,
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

  const handleDuplicateCase = async (tc: TestCase) => {
    if (!suiteId) return;
    try {
      const copy = await testingApi.duplicateCase(token, tenantId, suiteId, tc.id);
      toast.success(`Duplicated as ${copy.key}`);
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to duplicate test case');
    }
  };

  const handleSaveCaseEdits = async (updates: Partial<TestCase>) => {
    if (!editingCase || !suiteId) return;
    await testingApi.updateCase(token, tenantId, editingCase.id, updates);
    toast.success(`Saved ${editingCase.key}`);
    await loadSuiteData(suiteId);
  };

  const confirmDeleteCase = async () => {
    if (!caseToDelete || !suiteId) return;
    setDeletingCase(true);
    try {
      await testingApi.deleteCase(token, tenantId, caseToDelete.id);
      toast.success(`Deleted ${caseToDelete.key}`);
      setCaseToDelete(null);
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete test case');
    } finally {
      setDeletingCase(false);
    }
  };

  const handleRunSuite = async (onlyTestCaseIds?: string[]) => {
    if (!suiteId) return;
    setRunning(true);
    try {
      const run = await testingApi.triggerRun(token, tenantId, suiteId, {
        environment: environment || suite?.environment || 'DEV',
        triggerSource: 'MANUAL',
        ...(onlyTestCaseIds && onlyTestCaseIds.length > 0 ? { testCaseIds: onlyTestCaseIds } : {}),
      });
      toast.success(`Run finished: ${run.status} (${run.passedCases}/${run.totalCases} passed)`);
      setSelectedRun(run);
      setSignOffNotes(run.signOffNotes || '');
      setActiveTab('runs');
      await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to run suite');
    } finally {
      setRunning(false);
    }
  };

  const handleRerunFailed = async () => {
    if (!selectedRun) return;
    const failedCaseIds = Array.from(
      new Set(
        (selectedRun.stepResults || [])
          .filter((sr) => sr.status === 'FAILED' || sr.status === 'BLOCKED')
          .map((sr) => sr.testCaseId)
      )
    );
    if (failedCaseIds.length === 0) {
      toast.info('No failed cases to re-run.');
      return;
    }
    await handleRunSuite(failedCaseIds);
  };

  const handleSelectRun = async (runId: string) => {
    try {
      const detail = await testingApi.getRun(token, tenantId, runId);
      setSelectedRun(detail);
      setSignOffNotes(detail.signOffNotes || '');
    } catch (err: any) {
      toast.error(err.message || 'Failed to load run details');
    }
  };

  const handleMarkStep = async (step: TestStepResult, status: 'PASSED' | 'FAILED' | 'BLOCKED') => {
    if (!selectedRun) return;
    try {
      const { stepResult, run } = await testingApi.updateStepResult(token, tenantId, selectedRun.id, step.id, {
        status,
      });
      setSelectedRun((prev) =>
        prev
          ? {
              ...prev,
              ...run,
              stepResults: (prev.stepResults || []).map((sr) => (sr.id === step.id ? { ...sr, ...stepResult } : sr)),
            }
          : null
      );
      if (suiteId) await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update step result');
    }
  };

  const handleSignOff = async (runId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const updated = await testingApi.signOffRun(token, tenantId, runId, decision, signOffNotes.trim() || undefined);
      setSelectedRun((prev) => (prev ? { ...prev, ...updated } : updated));
      toast.success(`UAT sign-off marked ${decision}`);
      if (suiteId) await loadSuiteData(suiteId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save sign-off');
    }
  };

  const handleCopyFailureSummary = (sr: TestStepResult) => {
    const summary = [
      `Test Suite: ${suite?.name || 'Unknown'}`,
      `Run Environment: ${selectedRun?.environment || 'DEV'}`,
      `Step #${sr.stepIndex + 1}: ${sr.stepTitle || sr.action}`,
      sr.expectedResult ? `Expected: ${sr.expectedResult}` : null,
      sr.actualResult ? `Actual: ${sr.actualResult}` : null,
      sr.errorMessage ? `Error: ${sr.errorMessage}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(summary);
    toast.success('Copied failure summary to clipboard');
  };

  const openLogDefectModal = (sr: TestStepResult) => {
    setDefectStep(sr);
    setDefectTitle(`Test failure: ${sr.stepTitle || sr.action || `Step #${sr.stepIndex + 1}`}`);
    setDefectNotes(sr.errorMessage || '');
    const defaultMod =
      (modules || []).find((m: any) => /bug|defect|issue|incident|ticket/i.test(String(m.name || ''))) ||
      (modules || []).find((m: any) => m.id === linkedModuleId) ||
      (modules || [])[0];
    setDefectModuleId(defaultMod?.id || '');
  };

  const handleLogDefect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRun || !defectStep || !defectModuleId) return;
    setLoggingDefect(true);
    try {
      const { record, stepResult } = await testingApi.logDefectFromStep(
        token,
        tenantId,
        selectedRun.id,
        defectStep.id,
        {
          moduleId: defectModuleId,
          title: defectTitle.trim() || undefined,
          notes: defectNotes.trim() || undefined,
        }
      );
      setSelectedRun((prev) =>
        prev
          ? {
              ...prev,
              stepResults: (prev.stepResults || []).map((sr) =>
                sr.id === defectStep.id ? { ...sr, ...stepResult } : sr
              ),
            }
          : null
      );
      toast.success(`Logged defect in "${record.moduleName}"`);
      setDefectStep(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to log defect');
    } finally {
      setLoggingDefect(false);
    }
  };

  const handleCreateAuthProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAuthName.trim()) return;

    let payload: Record<string, any> | string = '';
    if (newAuthType === 'BEARER' || newAuthType === 'AURORA_SESSION') {
      if (!authToken.trim()) {
        toast.error('Please enter a token.');
        return;
      }
      payload = { token: authToken.trim() };
    } else if (newAuthType === 'BASIC') {
      if (!authUsername.trim() || !authPassword.trim()) {
        toast.error('Please enter both username and password.');
        return;
      }
      payload = { username: authUsername.trim(), password: authPassword.trim() };
    } else if (newAuthType === 'FORM_LOGIN') {
      if (!authUsername.trim() || !authPassword.trim()) {
        toast.error('Please enter login credentials.');
        return;
      }
      payload = { loginUrl: authLoginUrl.trim(), username: authUsername.trim(), password: authPassword.trim() };
    } else if (newAuthType === 'COOKIES') {
      if (!authRawSecret.trim()) {
        toast.error('Please enter session cookies.');
        return;
      }
      payload = { cookie: authRawSecret.trim() };
    } else {
      if (!authRawSecret.trim()) {
        toast.error('Please enter custom headers JSON.');
        return;
      }
      try {
        payload = JSON.parse(authRawSecret.trim());
      } catch {
        toast.error('Custom headers must be valid JSON (e.g. {"X-API-Key": "..."}).');
        return;
      }
    }

    try {
      await testingApi.createAuthProfile(token, tenantId, {
        name: newAuthName.trim(),
        targetType: newAuthTarget,
        authType: newAuthType,
        secretPayload: payload,
      });
      toast.success('Encrypted sign-in profile saved');
      setShowNewAuth(false);
      setNewAuthName('');
      setAuthToken('');
      setAuthUsername('');
      setAuthPassword('');
      setAuthLoginUrl('');
      setAuthRawSecret('');
      const authData = await testingApi.listAuthProfiles(token, tenantId);
      setAuthProfiles(authData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save sign-in profile');
    }
  };

  const openDeleteAuthModal = async (profile: TestAuthProfile) => {
    setAuthToDelete(profile);
    setAuthDeleteWarnings([]);
    try {
      const impact = await testingApi.getAuthProfileImpact(token, tenantId, profile.id);
      setAuthDeleteWarnings(impact.warnings || []);
    } catch {
      // Fallback
    }
  };

  const confirmDeleteAuth = async () => {
    if (!authToDelete) return;
    setDeletingAuth(true);
    try {
      await testingApi.deleteAuthProfile(token, tenantId, authToDelete.id);
      setAuthProfiles((prev) => prev.filter((item) => item.id !== authToDelete.id));
      toast.success('Sign-in profile deleted');
      setAuthToDelete(null);
      setAuthDeleteWarnings([]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete sign-in profile');
    } finally {
      setDeletingAuth(false);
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
      toast.error('Unable to load recording video');
    } finally {
      setLoadingVideo(false);
    }
  };

  const handleSeekRecording = (offsetMs: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, offsetMs / 1000);
      videoRef.current.play().catch(() => {});
    }
  };

  const handleTogglePinRecording = async (rec: TestRecording) => {
    try {
      const updated = await testingApi.updateRecording(token, tenantId, rec.id, {
        pinnedForCompliance: !rec.pinnedForCompliance,
      });
      setRecordings((prev) => prev.map((item) => (item.id === rec.id ? updated : item)));
      if (selectedRec?.id === rec.id) setSelectedRec(updated);
      toast.success(updated.pinnedForCompliance ? 'Pinned for compliance (no expiry)' : 'Unpinned from compliance');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update recording');
    }
  };

  const confirmDeleteRecording = async () => {
    if (!recToDelete) return;
    setDeletingRec(true);
    try {
      await testingApi.deleteRecording(token, tenantId, recToDelete.id);
      setRecordings((prev) => prev.filter((item) => item.id !== recToDelete.id));
      if (selectedRec?.id === recToDelete.id) {
        setSelectedRec(null);
        if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
        setVideoObjectUrl(null);
      }
      toast.success('Recording deleted');
      setRecToDelete(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete recording');
    } finally {
      setDeletingRec(false);
    }
  };

  // AI Sidebar one-click proposal handler
  useEffect(() => {
    const onApplyTestProposal = async (evt: Event) => {
      const prop = (evt as CustomEvent).detail;
      if (!prop || typeof prop !== 'object') return;
      if (prop.name) setName(String(prop.name));
      if (prop.description !== undefined) setDescription(String(prop.description));
      if (prop.category) setCategory(String(prop.category));
      if (prop.targetType === 'AURORA_APP' || prop.targetType === 'EXTERNAL_URL') setTargetType(prop.targetType);
      if (prop.baseUrl !== undefined) setBaseUrl(String(prop.baseUrl));
      if (prop.scheduleCron !== undefined) {
        const cron = String(prop.scheduleCron);
        setScheduleCron(cron);
        const matched = SCHEDULE_PRESETS.find((p) => p.cron === cron);
        setSchedulePreset(matched ? matched.id : cron ? 'custom' : 'manual');
      }
      if (typeof prop.isDeployGate === 'boolean') setIsDeployGate(prop.isDeployGate);
      if (typeof prop.prodSafe === 'boolean') setProdSafe(prop.prodSafe);

      if (Array.isArray(prop.addCases) && prop.addCases.length > 0) {
        if (!suiteId) {
          toast.info('Suite metadata updated. Save the suite first, then click Apply again to add the proposed test cases.');
          return;
        }
        try {
          let added = 0;
          for (const tc of prop.addCases) {
            if (!tc?.title) continue;
            await testingApi.createCase(token, tenantId, suiteId, {
              title: String(tc.title),
              mode: (['AUTOMATED_UI', 'MANUAL', 'API_WORKFLOW', 'HYBRID'].includes(tc.mode) ? tc.mode : 'AUTOMATED_UI') as TestCaseMode,
              priority: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(tc.priority) ? tc.priority : 'MEDIUM') as TestPriority,
              steps: Array.isArray(tc.steps) ? tc.steps : [],
            });
            added++;
          }
          await loadSuiteData(suiteId);
          setActiveTab('cases');
          toast.success(`Applied AI proposal${added > 0 ? ` (${added} test ${added === 1 ? 'case' : 'cases'} added)` : ''}`);
          return;
        } catch (err: any) {
          toast.error(err?.message || 'Failed to add proposed test cases');
          return;
        }
      }
      toast.success(prop.summary || 'Applied AI proposal to Test Studio');
    };
    window.addEventListener('aurora:apply_test_suite_changes', onApplyTestProposal);
    return () => window.removeEventListener('aurora:apply_test_suite_changes', onApplyTestProposal);
  }, [suiteId, token, tenantId, loadSuiteData]);

  // Unified AI Context for StudioAICopilotDrawer
  const aiEntityContext = useMemo(
    () => ({
      domain: 'test_studio',
      id: suiteId || 'new-test-suite',
      title: name || suite?.name || 'New Test Suite',
      status: suite?.status || 'DRAFT',
      activeTab,
      keyAttributes: {
        targetType,
        baseUrl: baseUrl || undefined,
        category,
        environment: suite?.environment || environment || 'DEV',
        isDeployGate,
        prodSafe,
        solutionId: solutionId || undefined,
        linkedModuleId: linkedModuleId || undefined,
        testCaseCount: suite?.testCases?.length ?? 0,
        testCases: (suite?.testCases || []).slice(0, 15).map((tc) => ({
          key: tc.key,
          title: tc.title,
          mode: tc.mode,
          priority: tc.priority,
          stepCount: Array.isArray(tc.steps) ? tc.steps.length : 0,
        })),
        latestRun: suite?.latestRun
          ? {
              status: suite.latestRun.status,
              passedCases: suite.latestRun.passedCases,
              failedCases: suite.latestRun.failedCases,
              totalCases: suite.latestRun.totalCases,
              signOffStatus: suite.latestRun.signOffStatus,
            }
          : null,
        selectedRunErrors: (selectedRun?.stepResults || [])
          .filter((sr) => sr.status === 'FAILED')
          .slice(0, 8)
          .map((sr) => ({ step: sr.stepTitle || sr.action, error: sr.errorMessage })),
      },
    }),
    [suiteId, name, suite, activeTab, targetType, baseUrl, category, environment, isDeployGate, prodSafe, solutionId, linkedModuleId, selectedRun]
  );

  if (loading) {
    return <PageLoader label="Loading Test Studio..." />;
  }

  const latestRun = suite?.runs?.[0] || suite?.latestRun || null;
  const passRate =
    latestRun && latestRun.totalCases > 0
      ? Math.round((latestRun.passedCases / latestRun.totalCases) * 100)
      : null;

  const failedStepCaseCount = selectedRun
    ? new Set((selectedRun.stepResults || []).filter((sr) => sr.status === 'FAILED' || sr.status === 'BLOCKED').map((sr) => sr.testCaseId)).size
    : 0;

  return (
    <div className="h-full flex bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Clean Single Sub-Toolbar (Lifecycle lives in the 48px BuilderTopBar above) */}
        <div className="px-6 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-5 overflow-x-auto">
            {[
              { id: 'cases', label: `Test Cases (${suite?.testCases?.length ?? 0})`, icon: ListChecks, disabled: !suiteId },
              { id: 'runs', label: `Runs (${suite?.runs?.length ?? 0})`, icon: Clock, disabled: !suiteId },
              { id: 'settings', label: 'Suite Settings', icon: SlidersHorizontal, disabled: false },
              { id: 'auth', label: `Sign-In Profiles (${authProfiles.length})`, icon: KeyRound, disabled: false },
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
                    'py-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap',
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
              onClick={() => setIsAiDrawerOpen((v) => !v)}
              className={cn(
                'px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                isAiDrawerOpen
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
            >
              <Sparkles size={13} />
              <span>AI Assistant</span>
            </button>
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
                  onClick={() => handleRunSuite()}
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
          <div className="max-w-6xl mx-auto space-y-5">
            {/* TAB: TEST CASES */}
            {activeTab === 'cases' && suite && (
              <div className="space-y-4">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-medium">Test Cases</div>
                    <div className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {suite.testCases?.length ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-medium">Latest Pass Rate</div>
                    <div className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {passRate !== null ? `${passRate}%` : '—'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-medium">Last Run</div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white mt-1 flex items-center gap-1.5">
                      {latestRun ? (
                        <>
                          <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border', RUN_STATUS_BADGE[latestRun.status] || RUN_STATUS_BADGE.QUEUED)}>
                            {latestRun.status}
                          </span>
                          <span className="text-xs font-normal text-zinc-500">{formatRelative(latestRun.createdAt)}</span>
                        </>
                      ) : (
                        <span className="text-xs text-zinc-400">Not run yet</span>
                      )}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-medium">Deployment Gate</div>
                    <div className="text-xs font-semibold mt-1.5 flex items-center gap-1.5">
                      {suite.isDeployGate ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <ShieldCheck size={14} />
                          Enforced on Deploy
                        </span>
                      ) : (
                        <span className="text-zinc-400 font-normal">Optional</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Search & Filter Bar */}
                {(suite.testCases?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
                      <input
                        type="text"
                        value={caseSearch}
                        onChange={(e) => setCaseSearch(e.target.value)}
                        placeholder="Search test cases..."
                        className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={caseModeFilter}
                        onChange={(e) => setCaseModeFilter(e.target.value as any)}
                        className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 text-xs text-zinc-700 dark:text-zinc-200"
                      >
                        <option value="ALL">All Types</option>
                        <option value="AUTOMATED_UI">Automated UI</option>
                        <option value="MANUAL">Manual UAT</option>
                        <option value="API_WORKFLOW">API & Workflow</option>
                        <option value="HYBRID">Hybrid</option>
                      </select>
                      <select
                        value={casePriorityFilter}
                        onChange={(e) => setCasePriorityFilter(e.target.value as any)}
                        className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 text-xs text-zinc-700 dark:text-zinc-200"
                      >
                        <option value="ALL">All Priorities</option>
                        <option value="CRITICAL">Critical</option>
                        <option value="HIGH">High</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="LOW">Low</option>
                      </select>
                    </div>
                  </div>
                )}

                {(!suite.testCases || suite.testCases.length === 0) ? (
                  <div className="p-12 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-2">
                    <ListChecks size={24} className="mx-auto text-zinc-400" />
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No test cases yet</h3>
                    <p className="text-xs text-zinc-500 max-w-md mx-auto">
                      Add a manual UAT checklist or automated UI/API test case, or launch the Process Recorder to capture steps automatically.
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
                ) : filteredCases.length === 0 ? (
                  <div className="p-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-xs text-zinc-500">
                    No test cases match your search or filters.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredCases.map((tc) => (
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
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">
                              {MODE_LABELS[tc.mode] || tc.mode}
                            </span>
                            <span>·</span>
                            <span>{tc.priority}</span>
                            <span>·</span>
                            <span>{Array.isArray(tc.steps) ? tc.steps.length : 0} steps</span>
                            <span>·</span>
                            <span>{Array.isArray(tc.dataset) ? tc.dataset.length : 0} data rows</span>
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
                            onClick={() => handleDuplicateCase(tc)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                            title="Duplicate test case"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCaseToDelete(tc)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                            title="Delete test case"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: RUNS */}
            {activeTab === 'runs' && suite && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-2">
                  {(!suite.runs || suite.runs.length === 0) ? (
                    <div className="p-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-xs text-zinc-500">
                      No runs yet. Click <strong>Run Suite</strong> above to start a test run.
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
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div>
                          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Run Results</h3>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {selectedRun.environment} · {selectedRun.runnerMode} · {selectedRun.durationMs ?? 0}ms ·{' '}
                            {selectedRun.passedCases} passed, {selectedRun.failedCases} failed
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {failedStepCaseCount > 0 && (
                            <button
                              type="button"
                              disabled={running}
                              onClick={handleRerunFailed}
                              className={cn(CONFIGURE_SECONDARY_BTN, 'py-1.5 text-xs gap-1.5')}
                            >
                              <RotateCcw size={12} />
                              <span>Re-run Failed ({failedStepCaseCount})</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* UAT Sign-off Bar with Notes */}
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                            Business UAT Sign-Off
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            Status: <strong>{selectedRun.signOffStatus}</strong>
                            {selectedRun.signedOffByName ? ` · by ${selectedRun.signedOffByName}` : ''}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={signOffNotes}
                            onChange={(e) => setSignOffNotes(e.target.value)}
                            placeholder="Optional sign-off notes or release comments..."
                            className={cn(CONFIGURE_INPUT, 'flex-1 py-1.5 text-xs')}
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSignOff(selectedRun.id, 'APPROVED')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check size={13} />
                              <span>Approve</span>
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
                      </div>

                      {/* Step Results */}
                      <div className="space-y-2">
                        {(selectedRun.stepResults || []).map((sr) => (
                          <div
                            key={sr.id}
                            className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="font-medium text-zinc-900 dark:text-white">
                                #{sr.stepIndex + 1} · {sr.stepTitle || sr.action}
                              </div>
                              {sr.expectedResult && (
                                <div className="text-[11px] text-zinc-500">Expected: {sr.expectedResult}</div>
                              )}
                              {sr.actualResult && (
                                <div className="text-[11px] text-zinc-600 dark:text-zinc-400">{sr.actualResult}</div>
                              )}
                              {sr.errorMessage && (
                                <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-2 py-1 rounded">
                                  {sr.errorMessage}
                                </div>
                              )}

                              {/* Inline Manual Step Controls */}
                              {sr.status === 'PENDING' && (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleMarkStep(sr, 'PASSED')}
                                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check size={11} /> Pass
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkStep(sr, 'FAILED')}
                                    className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <X size={11} /> Fail
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkStep(sr, 'BLOCKED')}
                                    className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <AlertTriangle size={11} /> Block
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {sr.linkedDefectRecordId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const [modId, recId] = String(sr.linkedDefectRecordId).includes(':')
                                      ? String(sr.linkedDefectRecordId).split(':')
                                      : [linkedModuleId || '', String(sr.linkedDefectRecordId)];
                                    if (modId && recId) {
                                      navigate(`/workspace/module/${modId}/record/${recId}`);
                                    } else {
                                      toast.info(`Linked defect record: ${sr.linkedDefectRecordId}`);
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30 text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-rose-100 cursor-pointer"
                                  title="Open linked defect record"
                                >
                                  <Bug size={10} />
                                  <span>Defect</span>
                                  <ExternalLink size={9} />
                                </button>
                              ) : (sr.status === 'FAILED' || sr.status === 'BLOCKED') ? (
                                <button
                                  type="button"
                                  onClick={() => openLogDefectModal(sr)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 inline-flex items-center gap-1 cursor-pointer"
                                  title="Create a linked defect record in an Aurora Module"
                                >
                                  <Bug size={11} />
                                  <span>Log Defect</span>
                                </button>
                              ) : null}
                              {sr.status === 'FAILED' && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyFailureSummary(sr)}
                                  className="p-1 rounded text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                                  title="Copy failure summary"
                                >
                                  <ClipboardCopy size={13} />
                                </button>
                              )}
                              <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0', RUN_STATUS_BADGE[sr.status] || RUN_STATUS_BADGE.QUEUED)}>
                                {sr.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-xs text-zinc-500">
                      Select a run on the left to inspect step results, mark manual checks, or record UAT sign-off.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: SUITE SETTINGS */}
            {activeTab === 'settings' && (
              <form
                onSubmit={handleSaveSuite}
                className="max-w-2xl mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5"
              >
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                    {suiteId ? 'Suite Settings' : 'Create New Test Suite'}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Choose what this suite tests, link it to a Module or Solution, and configure deployment gate rules.
                  </p>
                </div>

                <div className="space-y-4">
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
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">What are you testing?</label>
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
                          <span>External Website</span>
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
                        Website Address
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
                      <p className="text-[11px] text-zinc-400 mt-1">
                        Public HTTPS websites only — internal network addresses are blocked for security.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Linked Module (optional)</label>
                      <select
                        value={linkedModuleId}
                        onChange={(e) => {
                          setLinkedModuleId(e.target.value);
                          onDirtyChange?.(true);
                        }}
                        className={CONFIGURE_INPUT}
                      >
                        <option value="">None</option>
                        {(modules || []).map((m: any) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-zinc-400 mt-1">
                        Enables Aurora field autocomplete and targeted record checks.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Linked Solution (optional)</label>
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Sign-In Profile</label>
                      <select
                        value={authProfileId}
                        onChange={(e) => {
                          setAuthProfileId(e.target.value);
                          onDirtyChange?.(true);
                        }}
                        className={CONFIGURE_INPUT}
                      >
                        <option value="">None (Use Current Session)</option>
                        {authProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.authType})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Automated Schedule
                      </label>
                      <select
                        value={schedulePreset}
                        onChange={(e) => {
                          const next = e.target.value;
                          setSchedulePreset(next);
                          const preset = SCHEDULE_PRESETS.find((p) => p.id === next);
                          if (preset && preset.cron !== '__CUSTOM__') {
                            setScheduleCron(preset.cron);
                          }
                          onDirtyChange?.(true);
                        }}
                        className={CONFIGURE_INPUT}
                      >
                        {SCHEDULE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {schedulePreset === 'custom' && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Custom Cron Expression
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
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        onDirtyChange?.(true);
                      }}
                      placeholder="Describe what business process this suite verifies..."
                      className={CONFIGURE_INPUT}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-6 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDeployGate}
                        onChange={(e) => {
                          setIsDeployGate(e.target.checked);
                          onDirtyChange?.(true);
                        }}
                      />
                      <span>Deployment Gate (block promotion if failing)</span>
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
                      <span>Safe for Production (Read-Only)</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <button type="submit" disabled={savingSuite} className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}>
                    <Save size={13} />
                    <span>{savingSuite ? 'Saving...' : suiteId ? 'Save Suite Settings' : 'Create & Open Suite'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* TAB: SIGN-IN PROFILES */}
            {activeTab === 'auth' && (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>Encrypted Sign-In Profiles</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        <Lock size={10} /> Encrypted at rest
                      </span>
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Store credentials securely for automated tests against Aurora or external websites. Secrets are never shown again after saving.
                    </p>
                  </div>
                  <button type="button" onClick={() => setShowNewAuth(true)} className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5 shrink-0')}>
                    <Plus size={13} />
                    <span>New Sign-In Profile</span>
                  </button>
                </div>
                {authProfiles.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                    No sign-in profiles configured yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {authProfiles.map((p) => (
                      <div key={p.id} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-zinc-900 dark:text-white">{p.name}</div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">
                            {p.targetType === 'EXTERNAL_URL' ? 'External Website' : 'Aurora App'} · {p.authType} · Key hint:{' '}
                            <code className="font-mono">{p.keyHint}</code>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openDeleteAuthModal(p)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                          title="Delete sign-in profile"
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
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Process Recordings</h3>
                      <p className="text-xs text-zinc-500">Click any recording to watch playback and step timestamps.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => launchWorkspaceApp('qa-hub', 'side_dock', navigate, location.pathname)}
                      className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5 py-1.5 text-xs shrink-0')}
                    >
                      <Video size={13} />
                      <span>Record</span>
                    </button>
                  </div>
                  {recordings.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                      No recordings captured yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {recordings.map((rec) => (
                        <div
                          key={rec.id}
                          onClick={() => handleSelectRecording(rec)}
                          className={cn(
                            'p-3.5 rounded-xl border flex items-start justify-between gap-2 transition-colors cursor-pointer',
                            selectedRec?.id === rec.id
                              ? 'bg-indigo-50/60 dark:bg-indigo-500/10 border-indigo-400'
                              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                          )}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{rec.title}</span>
                              {rec.pinnedForCompliance && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium shrink-0">
                                  Pinned
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {rec.stepTimestamps?.length || 0} steps · {formatRelative(rec.createdAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleTogglePinRecording(rec)}
                              className={cn(
                                'p-1.5 rounded-lg cursor-pointer',
                                rec.pinnedForCompliance
                                  ? 'text-amber-600 bg-amber-50 dark:bg-amber-500/15'
                                  : 'text-zinc-400 hover:text-amber-600 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              )}
                              title={rec.pinnedForCompliance ? 'Unpin from compliance retention' : 'Pin for compliance (prevent auto-expiry & deletion)'}
                            >
                              <Pin size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={rec.pinnedForCompliance}
                              onClick={() => setRecToDelete(rec)}
                              className={cn(
                                'p-1.5 rounded-lg',
                                rec.pinnedForCompliance
                                  ? 'text-zinc-300 dark:text-zinc-700 cursor-not-allowed'
                                  : 'text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer'
                              )}
                              title={rec.pinnedForCompliance ? 'Unpin before deleting' : 'Delete recording'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
                  {selectedRec ? (
                    <>
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-zinc-900 dark:text-white truncate">{selectedRec.title}</h4>
                          <p className="text-xs text-zinc-500">
                            {selectedRec.targetType === 'EXTERNAL_URL' ? 'External Website' : 'Aurora App'} · Captured {formatRelative(selectedRec.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleTogglePinRecording(selectedRec)}
                          className={cn(CONFIGURE_SECONDARY_BTN, 'py-1.5 text-xs gap-1.5 shrink-0')}
                        >
                          <Pin size={12} />
                          <span>{selectedRec.pinnedForCompliance ? 'Unpin' : 'Pin for Compliance'}</span>
                        </button>
                      </div>

                      {loadingVideo ? (
                        <div className="h-56 rounded-xl bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">
                          Loading video playback...
                        </div>
                      ) : videoObjectUrl ? (
                        <video
                          ref={videoRef}
                          src={videoObjectUrl}
                          controls
                          className="w-full max-h-72 rounded-xl bg-black border border-zinc-200 dark:border-zinc-800"
                        />
                      ) : (
                        <div className="p-8 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
                          No video file attached — step timeline recorded below.
                        </div>
                      )}

                      {Array.isArray(selectedRec.stepTimestamps) && selectedRec.stepTimestamps.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                            Step Timeline (click to jump)
                          </div>
                          <div className="max-h-52 overflow-y-auto space-y-1">
                            {selectedRec.stepTimestamps.map((ts, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleSeekRecording(ts.offsetMs)}
                                className="w-full text-left px-3 py-2 rounded-lg border border-zinc-200/70 dark:border-zinc-800 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 flex items-center gap-2.5 text-xs cursor-pointer"
                              >
                                <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 shrink-0">
                                  {formatOffset(ts.offsetMs)}
                                </span>
                                <span className="text-zinc-800 dark:text-zinc-200 truncate">{ts.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-xs text-zinc-500 gap-2">
                      <Video size={22} className="text-zinc-400" />
                      <p>Select a recording on the left to play video and inspect step timestamps.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Right-Docked Workspace AI Assistant (Same Engine as Module Studio & Solution Studio) */}
      <StudioAICopilotDrawer
        isOpen={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
        entityContext={aiEntityContext}
      />

      {/* Visual Step & Dataset Editor Drawer */}
      {editingCase && (
        <TestCaseEditorDrawer
          testCase={editingCase}
          moduleFields={linkedModuleFields}
          connectors={connectors}
          onClose={() => setEditingCase(null)}
          onSave={handleSaveCaseEdits}
        />
      )}

      {/* Add Test Case Modal (Standardized AuroraModal) */}
      <AuroraModal isOpen={showNewCase} onClose={() => setShowNewCase(false)} size="lg">
        <form onSubmit={handleCreateCase}>
          <AuroraModalHeader
            title="Add Test Case"
            subtitle="Define an automated UI, API/workflow, or manual UAT check for this suite."
            icon={<ListChecks size={18} />}
            onClose={() => setShowNewCase(false)}
          />
          <div className="p-5 space-y-3">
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
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Test Type</label>
                <select value={newCaseMode} onChange={(e) => setNewCaseMode(e.target.value as TestCaseMode)} className={CONFIGURE_INPUT}>
                  <option value="AUTOMATED_UI">Automated UI</option>
                  <option value="MANUAL">Manual UAT</option>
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
                placeholder={"Open Invoices module\nClick New Invoice\nSubmit and verify Pending Approval"}
                className={CONFIGURE_INPUT}
              />
            </div>
          </div>
          <AuroraModalFooter>
            <button type="button" onClick={() => setShowNewCase(false)} className={AURORA_MODAL_CANCEL_BTN}>
              Cancel
            </button>
            <button type="submit" className={AURORA_MODAL_PRIMARY_BTN}>
              Add Test Case
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* New Sign-In Profile Modal (Guided Credentials per Auth Type) */}
      <AuroraModal isOpen={showNewAuth} onClose={() => setShowNewAuth(false)} size="md">
        <form onSubmit={handleCreateAuthProfile}>
          <AuroraModalHeader
            title="New Encrypted Sign-In Profile"
            subtitle="Credentials are encrypted at rest and masked in all test logs."
            icon={<KeyRound size={18} />}
            onClose={() => setShowNewAuth(false)}
          />
          <div className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Profile Name</label>
              <input
                required
                value={newAuthName}
                onChange={(e) => setNewAuthName(e.target.value)}
                placeholder="e.g. Staging Finance Approver"
                className={CONFIGURE_INPUT}
              />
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
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Sign-In Method</label>
                <select value={newAuthType} onChange={(e) => setNewAuthType(e.target.value as TestAuthType)} className={CONFIGURE_INPUT}>
                  <option value="BEARER">Bearer Token</option>
                  <option value="BASIC">Username & Password (Basic)</option>
                  <option value="FORM_LOGIN">Website Login Form</option>
                  <option value="COOKIES">Session Cookies</option>
                  <option value="CUSTOM_HEADERS">Custom HTTP Headers</option>
                  <option value="AURORA_SESSION">Aurora Session Token</option>
                </select>
              </div>
            </div>

            {(newAuthType === 'BEARER' || newAuthType === 'AURORA_SESSION') && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {newAuthType === 'BEARER' ? 'Bearer Token' : 'Session Token'}
                </label>
                <input
                  required
                  type="password"
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                  placeholder="Paste secret token..."
                  className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
                />
              </div>
            )}

            {(newAuthType === 'BASIC' || newAuthType === 'FORM_LOGIN') && (
              <>
                {newAuthType === 'FORM_LOGIN' && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Login Page URL</label>
                    <input
                      type="url"
                      value={authLoginUrl}
                      onChange={(e) => setAuthLoginUrl(e.target.value)}
                      placeholder="https://example.com/login"
                      className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Username / Email</label>
                    <input
                      required
                      value={authUsername}
                      onChange={(e) => setAuthUsername(e.target.value)}
                      className={CONFIGURE_INPUT}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Password</label>
                    <input
                      required
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className={CONFIGURE_INPUT}
                    />
                  </div>
                </div>
              </>
            )}

            {(newAuthType === 'COOKIES' || newAuthType === 'CUSTOM_HEADERS') && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {newAuthType === 'COOKIES' ? 'Cookie Header Value' : 'Headers JSON'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={authRawSecret}
                  onChange={(e) => setAuthRawSecret(e.target.value)}
                  placeholder={newAuthType === 'COOKIES' ? 'session_id=abc123; theme=light' : '{"X-API-Key": "your-secret-key"}'}
                  className={cn(CONFIGURE_INPUT, 'font-mono text-xs')}
                />
              </div>
            )}
          </div>
          <AuroraModalFooter>
            <button type="button" onClick={() => setShowNewAuth(false)} className={AURORA_MODAL_CANCEL_BTN}>
              Cancel
            </button>
            <button type="submit" className={AURORA_MODAL_PRIMARY_BTN}>
              Save Encrypted Profile
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Log Defect Modal */}
      <AuroraModal isOpen={Boolean(defectStep)} onClose={() => setDefectStep(null)} size="md">
        <form onSubmit={handleLogDefect}>
          <AuroraModalHeader
            title="Log Defect Record"
            subtitle="Creates a real record in an Aurora Module and links it to this failed step."
            icon={<Bug size={18} />}
            tone="rose"
            onClose={() => setDefectStep(null)}
          />
          <div className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Target Module</label>
              <select
                required
                value={defectModuleId}
                onChange={(e) => setDefectModuleId(e.target.value)}
                className={CONFIGURE_INPUT}
              >
                <option value="">Choose a Module...</option>
                {(modules || []).map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Defect Title</label>
              <input
                required
                value={defectTitle}
                onChange={(e) => setDefectTitle(e.target.value)}
                className={CONFIGURE_INPUT}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Additional Notes</label>
              <textarea
                rows={3}
                value={defectNotes}
                onChange={(e) => setDefectNotes(e.target.value)}
                placeholder="Optional reproduction details or assignment notes..."
                className={CONFIGURE_INPUT}
              />
            </div>
          </div>
          <AuroraModalFooter>
            <button type="button" onClick={() => setDefectStep(null)} className={AURORA_MODAL_CANCEL_BTN}>
              Cancel
            </button>
            <button type="submit" disabled={loggingDefect || !defectModuleId} className={AURORA_MODAL_PRIMARY_BTN}>
              {loggingDefect ? 'Logging...' : 'Create & Link Defect'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Guarded Delete Modals */}
      <DeleteConfirmationModal
        isOpen={Boolean(caseToDelete)}
        onClose={() => setCaseToDelete(null)}
        onConfirm={confirmDeleteCase}
        title="Delete Test Case"
        description="Are you sure you want to permanently delete this test case and its steps?"
        itemName={caseToDelete ? `${caseToDelete.key}: ${caseToDelete.title}` : undefined}
        isDeleting={deletingCase}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(authToDelete)}
        onClose={() => {
          setAuthToDelete(null);
          setAuthDeleteWarnings([]);
        }}
        onConfirm={confirmDeleteAuth}
        title="Delete Sign-In Profile"
        description={
          authDeleteWarnings.length > 0
            ? `Deleting this profile has the following impact:\n• ${authDeleteWarnings.join('\n• ')}`
            : 'Are you sure you want to permanently delete this encrypted sign-in profile?'
        }
        itemName={authToDelete?.name}
        isDeleting={deletingAuth}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(recToDelete)}
        onClose={() => setRecToDelete(null)}
        onConfirm={confirmDeleteRecording}
        title="Delete Recording"
        description="Are you sure you want to permanently delete this recording and its video file?"
        itemName={recToDelete?.title}
        isDeleting={deletingRec}
      />
    </div>
  );
};
