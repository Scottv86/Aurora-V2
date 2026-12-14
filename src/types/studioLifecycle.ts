export type StudioType =
  | 'module'
  | 'workflow'
  | 'automation'
  | 'agent'
  | 'role'
  | 'integration'
  | 'site'
  | 'page'
  | 'menu'
  | 'brand'
  | 'content'
  | 'form'
  | 'rule'
  | 'list'
  | 'query'
  | 'search'
  | 'metric'
  | 'queue'
  | 'report'
  | 'solution'
  | 'test';

export type StudioLifecycleMode = 'full' | 'quick' | 'version_only' | 'meta';
export type LifecycleEnvironment = 'DEV' | 'QA' | 'UAT' | 'PROD';
export type ArtifactLifecycleStatus = 'draft' | 'live' | 'unpublished_changes' | 'scheduled';

export interface StudioLifecycleConfig {
  studioType: StudioType;
  label: string;
  artifactNoun: string;
  mode: StudioLifecycleMode;
  supportsSchedule: boolean;
  supportsRollback: boolean;
  supportsTestGates: boolean;
  defaultEnvironment: LifecycleEnvironment;
  deployVerb: string;
}

export interface DiffChangeItem {
  path: string;
  type: 'added' | 'modified' | 'removed';
  before?: any;
  after?: any;
}

export interface StructuralDiffSummary {
  added: number;
  modified: number;
  removed: number;
  total: number;
  changes: DiffChangeItem[];
}

export interface StudioArtifactVersionRecord {
  id: string;
  studioType: StudioType;
  artifactId: string;
  artifactName: string;
  versionNumber: number;
  versionTag: string;
  status: 'SNAPSHOT' | 'DEPLOYED' | 'SUPERSEDED' | 'ROLLED_BACK';
  environment: LifecycleEnvironment;
  summary?: string | null;
  releaseNotes?: string | null;
  payload?: any;
  diffSummary?: StructuralDiffSummary | null;
  checksum?: string | null;
  solutionId?: string | null;
  createdById?: string | null;
  createdByName?: string | null;
  createdAt: string;
  deployedAt?: string | null;
}

export interface StudioDeploymentRecord {
  id: string;
  studioType: StudioType;
  artifactId: string;
  artifactName: string;
  versionId: string;
  versionTag: string;
  previousVersionId?: string | null;
  environment: LifecycleEnvironment;
  status: 'SCHEDULED' | 'DEPLOYING' | 'DEPLOYED' | 'FAILED' | 'CANCELLED' | 'ROLLED_BACK';
  mode: 'IMMEDIATE' | 'SCHEDULED' | 'ROLLBACK' | 'QUICK_PUBLISH';
  scheduledFor?: string | null;
  executedAt?: string | null;
  releaseNotes?: string | null;
  preflightReport?: any;
  testGateStatus?: TestGateSummary | null;
  errorMessage?: string | null;
  deployedById?: string | null;
  deployedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestGateBlockingSuite {
  suiteId: string;
  suiteName: string;
  latestStatus: string;
  latestRunId?: string | null;
}

export interface TestGateSummary {
  passed: boolean;
  totalGates: number;
  blockingSuites: TestGateBlockingSuite[];
}

export interface PreflightMessage {
  id: string;
  severity: 'blocker' | 'warning' | 'info';
  title: string;
  detail: string;
  source?: string;
}

export interface StudioPreflightReport {
  ready: boolean;
  environment: LifecycleEnvironment;
  liveVersionTag: string | null;
  candidateVersionTag: string | null;
  diff: StructuralDiffSummary;
  testGates: TestGateSummary;
  blockers: PreflightMessage[];
  warnings: PreflightMessage[];
}

export interface StudioLifecycleSummary {
  studioType: StudioType;
  artifactId: string;
  environment: LifecycleEnvironment;
  lifecycleStatus: ArtifactLifecycleStatus;
  liveVersion: StudioArtifactVersionRecord | null;
  latestVersion: StudioArtifactVersionRecord | null;
  versionCount: number;
  scheduledDeployment: StudioDeploymentRecord | null;
  recentDeployments: StudioDeploymentRecord[];
  testGates: TestGateSummary;
  versions: StudioArtifactVersionRecord[];
}
