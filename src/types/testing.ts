export type TestTargetType = 'AURORA_APP' | 'EXTERNAL_URL';
export type TestCaseMode = 'MANUAL' | 'AUTOMATED_UI' | 'API_WORKFLOW' | 'HYBRID';
export type TestPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type TestSuiteStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
export type TestCaseStatus = 'ACTIVE' | 'DRAFT' | 'DEPRECATED';
export type TestRunTrigger = 'MANUAL' | 'SCHEDULE' | 'DEPLOY_GATE' | 'API';
export type TestRunnerMode = 'LOCAL' | 'REMOTE' | 'IN_APP' | 'MANUAL';
export type TestRunStatus = 'QUEUED' | 'RUNNING' | 'PASSED' | 'FAILED' | 'BLOCKED' | 'CANCELLED';
export type TestStepStatus = 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED' | 'PENDING';
export type TestSignOffStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type TestAuthType =
  | 'AURORA_SESSION'
  | 'BASIC'
  | 'BEARER'
  | 'FORM_LOGIN'
  | 'COOKIES'
  | 'CUSTOM_HEADERS';

export type TestStepAction =
  | 'NAVIGATE'
  | 'CLICK'
  | 'FILL'
  | 'SELECT'
  | 'ASSERT_TEXT'
  | 'ASSERT_VISIBLE'
  | 'ASSERT_RECORD'
  | 'WAIT'
  | 'MANUAL_CHECK'
  | 'API_REQUEST';

export interface TestStepLocator {
  auroraFieldKey?: string;
  dataTestId?: string;
  ariaRole?: string;
  ariaName?: string;
  label?: string;
  cssFallback?: string;
}

export interface TestStep {
  id: string;
  action: TestStepAction;
  instruction: string;
  target?: TestStepLocator;
  url?: string;
  connectorId?: string;
  connectorActionId?: string;
  value?: string;
  expected?: string;
  timeoutMs?: number;
  optional?: boolean;
}

export interface TestAuthProfile {
  id: string;
  tenantId: string;
  name: string;
  description?: string | null;
  targetType: TestTargetType;
  authType: TestAuthType;
  keyHint: string;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestCase {
  id: string;
  tenantId: string;
  suiteId: string;
  key: string;
  title: string;
  description?: string | null;
  mode: TestCaseMode;
  priority: TestPriority;
  status: TestCaseStatus;
  preconditions?: string | null;
  steps: TestStep[];
  dataset: Record<string, any>[];
  tags: string[];
  version: number;
  orderIndex: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestSuite {
  id: string;
  tenantId: string;
  environment: string;
  name: string;
  description?: string | null;
  category: string;
  targetType: TestTargetType;
  baseUrl?: string | null;
  solutionId?: string | null;
  linkedModuleId?: string | null;
  authProfileId?: string | null;
  tags: string[];
  isDeployGate: boolean;
  prodSafe: boolean;
  scheduleCron?: string | null;
  status: TestSuiteStatus;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
  authProfile?: TestAuthProfile | null;
  testCases?: TestCase[];
  _count?: {
    testCases: number;
    runs: number;
  };
  latestRun?: TestRun | null;
}

export interface TestStepResult {
  id: string;
  tenantId: string;
  runId: string;
  testCaseId: string;
  stepIndex: number;
  stepTitle?: string | null;
  action?: string | null;
  status: TestStepStatus;
  expectedResult?: string | null;
  actualResult?: string | null;
  errorMessage?: string | null;
  durationMs?: number | null;
  screenshotUrl?: string | null;
  videoOffsetMs?: number | null;
  linkedDefectRecordId?: string | null;
  createdAt: string;
}

export interface TestRun {
  id: string;
  tenantId: string;
  suiteId: string;
  environment: string;
  triggerSource: TestRunTrigger;
  runnerMode: TestRunnerMode;
  status: TestRunStatus;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  blockedCases: number;
  skippedCases: number;
  durationMs?: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
  triggeredBy?: string | null;
  triggeredByName?: string | null;
  signOffStatus: TestSignOffStatus;
  signedOffBy?: string | null;
  signedOffByName?: string | null;
  signedOffAt?: string | null;
  signOffNotes?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
  suite?: {
    id: string;
    name: string;
    targetType: TestTargetType;
    category: string;
  };
  stepResults?: TestStepResult[];
  recordings?: TestRecording[];
}

export interface TestRecordingTimestamp {
  stepIndex: number;
  label: string;
  offsetMs: number;
}

export interface TestRecording {
  id: string;
  tenantId: string;
  testCaseId?: string | null;
  runId?: string | null;
  title: string;
  targetType: TestTargetType;
  targetUrl?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  mimeType: string;
  durationMs?: number | null;
  fileSizeBytes?: number | null;
  stepTimestamps: TestRecordingTimestamp[];
  viewport?: { width: number; height: number } | null;
  pinnedForCompliance: boolean;
  expiresAt?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestingOverviewSummary {
  totalSuites: number;
  totalCases: number;
  totalRuns: number;
  passRate: number;
  deployGateSuites: number;
  externalUrlSuites: number;
  pendingSignOffs: number;
  runnerConfig: {
    mode: 'local' | 'remote';
    externalUrlsEnabled: boolean;
  };
}
