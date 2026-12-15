import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { getStudioLifecycleConfig } from '../config/studioLifecycleRegistry';
import { studioLifecycleApi, LifecycleAuthContext } from '../services/studioLifecycleService';
import { useAuth } from './useAuth';
import { usePlatform } from './usePlatform';
import {
  ArtifactLifecycleStatus,
  LifecycleEnvironment,
  PreflightMessage,
  StudioArtifactVersionRecord,
  StudioDeploymentRecord,
  StudioLifecycleConfig,
  StudioLifecycleSummary,
  StudioPreflightReport,
  StudioType,
} from '../types/studioLifecycle';

export interface UseStudioLifecycleOptions<TSnapshot = any> {
  studioType: StudioType;
  /** Stable artifact ID (pass null/undefined while creating a brand-new unsaved artifact) */
  artifactId?: string | null;
  /** Human-readable name of the artifact */
  artifactName: string;
  /** Returns the current working draft state to snapshot/diff/deploy */
  getSnapshot: () => TSnapshot;
  /** Applies a restored/rolled-back snapshot back into the studio's working state */
  onApplySnapshot?: (snapshot: TSnapshot, version: StudioArtifactVersionRecord) => Promise<void> | void;
  /** Optional hook to persist the working draft before creating a version or deploying (returns resolved artifactId if newly created) */
  onPersistDraft?: () => Promise<string | void> | string | void;
  /** Optional studio-specific post-deploy hook (e.g., refresh caches, update live status flag) */
  onAfterDeploy?: (version: StudioArtifactVersionRecord, deployment: StudioDeploymentRecord) => Promise<void> | void;
  /** Optional studio-specific preflight validator */
  customPreflight?: (snapshot: TSnapshot) => Promise<PreflightMessage[]> | PreflightMessage[];
  /** Whether the studio currently has unsaved changes */
  isDirty?: boolean;
  /** Target environment (defaults to PROD) */
  environment?: LifecycleEnvironment;
  /** Parent solution ID for Test Studio deploy gates & bundle manifests */
  solutionId?: string | null;
  /** Disable mutations in read-only mode */
  readOnly?: boolean;
}

export interface StudioLifecycleController<TSnapshot = any> {
  config: StudioLifecycleConfig;
  studioType: StudioType;
  artifactId: string | null;
  artifactName: string;
  environment: LifecycleEnvironment;
  readOnly: boolean;
  isDirty: boolean;
  isLoading: boolean;
  isBusy: boolean;
  summary: StudioLifecycleSummary | null;
  versions: StudioArtifactVersionRecord[];
  liveVersion: StudioArtifactVersionRecord | null;
  latestVersion: StudioArtifactVersionRecord | null;
  scheduledDeployment: StudioDeploymentRecord | null;
  status: ArtifactLifecycleStatus;
  refresh: () => Promise<void>;
  createVersion: (opts?: {
    versionTag?: string;
    summary?: string;
    releaseNotes?: string;
  }) => Promise<StudioArtifactVersionRecord | null>;
  runPreflight: (opts?: { versionId?: string }) => Promise<StudioPreflightReport | null>;
  deploy: (opts?: {
    versionId?: string;
    versionTag?: string;
    releaseNotes?: string;
    mode?: 'IMMEDIATE' | 'SCHEDULED' | 'QUICK_PUBLISH';
    scheduledFor?: string | null;
    bypassTestGates?: boolean;
  }) => Promise<boolean>;
  quickPublish: (releaseNotes?: string) => Promise<boolean>;
  rollbackToVersion: (versionId: string, releaseNotes?: string) => Promise<boolean>;
  restoreVersionToDraft: (versionId: string) => Promise<boolean>;
  cancelScheduledDeployment: (deploymentId: string) => Promise<boolean>;
  getVersionPayload: (versionId: string) => Promise<StudioArtifactVersionRecord | null>;
  getSnapshot: () => TSnapshot;
  canRestore: boolean;
}

export function useStudioLifecycle<TSnapshot = any>(
  options: UseStudioLifecycleOptions<TSnapshot>
): StudioLifecycleController<TSnapshot> {
  const config = getStudioLifecycleConfig(options.studioType);
  const environment = options.environment || config.defaultEnvironment;
  const artifactId = options.artifactId || null;

  const { session } = useAuth();
  const { tenant } = usePlatform();
  const authRef = useRef<LifecycleAuthContext>({});
  authRef.current = {
    token: session?.access_token || null,
    tenantId: tenant?.id || null,
  };

  const [summary, setSummary] = useState<StudioLifecycleSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const refresh = useCallback(async () => {
    const id = optionsRef.current.artifactId;
    if (!id) {
      setSummary(null);
      return;
    }
    setIsLoading(true);
    try {
      const data = await studioLifecycleApi.getSummary(optionsRef.current.studioType, id, {
        environment: optionsRef.current.environment || config.defaultEnvironment,
        solutionId: optionsRef.current.solutionId || undefined,
        auth: authRef.current,
      });
      setSummary(data);
    } catch (err) {
      console.warn('[useStudioLifecycle] Failed to load summary:', err);
    } finally {
      setIsLoading(false);
    }
  }, [config.defaultEnvironment]);

  useEffect(() => {
    refresh();
  }, [artifactId, options.studioType, environment, options.solutionId, tenant?.id, refresh]);

  const persistIfNeededAndResolveId = useCallback(
    async (forcePersist: boolean): Promise<string | null> => {
      let resolvedId = optionsRef.current.artifactId || null;

      if ((forcePersist || !resolvedId) && optionsRef.current.onPersistDraft) {
        const maybeId = await optionsRef.current.onPersistDraft();
        if (typeof maybeId === 'string' && maybeId.trim()) {
          resolvedId = maybeId.trim();
        } else if (optionsRef.current.artifactId) {
          resolvedId = optionsRef.current.artifactId;
        }
      }

      if (!resolvedId) {
        toast.error(
          `Please save the ${config.artifactNoun.toLowerCase()} first before creating a version or deploying.`
        );
        return null;
      }

      return resolvedId;
    },
    [config.artifactNoun]
  );

  const createVersion = useCallback(
    async (opts?: { versionTag?: string; summary?: string; releaseNotes?: string }) => {
      if (optionsRef.current.readOnly) return null;
      setIsBusy(true);
      try {
        const id = await persistIfNeededAndResolveId(Boolean(optionsRef.current.isDirty));
        if (!id) return null;

        const payload = optionsRef.current.getSnapshot();
        const created = await studioLifecycleApi.createVersion(
          optionsRef.current.studioType,
          id,
          {
            artifactName: optionsRef.current.artifactName || `Untitled ${config.artifactNoun}`,
            payload,
            versionTag: opts?.versionTag,
            summary: opts?.summary,
            releaseNotes: opts?.releaseNotes,
            environment,
            solutionId: optionsRef.current.solutionId || undefined,
          },
          authRef.current
        );
        toast.success(`Saved snapshot ${created.versionTag}`);
        void refresh();
        return created;
      } catch (err: any) {
        toast.error(err?.message || 'Failed to create version snapshot');
        return null;
      } finally {
        setIsBusy(false);
      }
    },
    [config.artifactNoun, persistIfNeededAndResolveId, environment, refresh]
  );

  const runPreflight = useCallback(
    async (opts?: { versionId?: string }): Promise<StudioPreflightReport | null> => {
      const id = optionsRef.current.artifactId;
      if (!id) return null;
      try {
        const snapshot = optionsRef.current.getSnapshot();
        const report = await studioLifecycleApi.runPreflight(
          optionsRef.current.studioType,
          id,
          {
            versionId: opts?.versionId,
            payload: opts?.versionId ? undefined : snapshot,
            environment,
            solutionId: optionsRef.current.solutionId || undefined,
          },
          authRef.current
        );

        if (optionsRef.current.customPreflight) {
          const customMsgs = await optionsRef.current.customPreflight(snapshot);
          for (const msg of customMsgs) {
            if (msg.severity === 'blocker') report.blockers.push(msg);
            else report.warnings.push(msg);
          }
          report.ready = report.blockers.length === 0;
        }
        return report;
      } catch (err) {
        console.warn('[useStudioLifecycle] Preflight failed:', err);
        return null;
      }
    },
    [environment]
  );

  const deploy = useCallback(
    async (opts?: {
      versionId?: string;
      versionTag?: string;
      releaseNotes?: string;
      mode?: 'IMMEDIATE' | 'SCHEDULED' | 'QUICK_PUBLISH';
      scheduledFor?: string | null;
      bypassTestGates?: boolean;
    }): Promise<boolean> => {
      if (optionsRef.current.readOnly) return false;
      setIsBusy(true);
      try {
        const shouldPersist = !opts?.versionId && (Boolean(optionsRef.current.isDirty) || !optionsRef.current.artifactId);
        const id = await persistIfNeededAndResolveId(shouldPersist);
        if (!id) return false;

        const payload = opts?.versionId ? undefined : optionsRef.current.getSnapshot();
        const result = await studioLifecycleApi.deploy(
          optionsRef.current.studioType,
          id,
          {
            artifactName: optionsRef.current.artifactName || `Untitled ${config.artifactNoun}`,
            versionId: opts?.versionId,
            payload,
            versionTag: opts?.versionTag,
            releaseNotes: opts?.releaseNotes,
            environment,
            mode: opts?.mode || (config.mode === 'quick' ? 'QUICK_PUBLISH' : 'IMMEDIATE'),
            scheduledFor: opts?.scheduledFor || null,
            solutionId: optionsRef.current.solutionId || undefined,
            bypassTestGates: opts?.bypassTestGates,
          },
          authRef.current
        );

        if (result.deployment.status === 'SCHEDULED') {
          toast.success(
            `Scheduled ${result.version.versionTag} for ${new Date(
              result.deployment.scheduledFor || ''
            ).toLocaleString()}`
          );
        } else {
          if (opts?.versionId && optionsRef.current.onApplySnapshot && result.version.payload) {
            await optionsRef.current.onApplySnapshot(result.version.payload, result.version);
          }
          if (optionsRef.current.onAfterDeploy) {
            try {
              await optionsRef.current.onAfterDeploy(result.version, result.deployment);
            } catch (hookErr) {
              console.warn('[useStudioLifecycle] onAfterDeploy hook warning:', hookErr);
            }
          }
          toast.success(
            `${config.deployVerb === 'Publish' ? 'Published' : 'Deployed'} ${result.version.versionTag} to ${environment}`
          );
        }

        void refresh();
        return true;
      } catch (err: any) {
        toast.error(err?.message || `Failed to ${config.deployVerb.toLowerCase()}`);
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [config.artifactNoun, config.deployVerb, config.mode, persistIfNeededAndResolveId, environment, refresh]
  );

  const quickPublish = useCallback(
    async (releaseNotes?: string) => {
      return deploy({
        mode: 'QUICK_PUBLISH',
        releaseNotes,
      });
    },
    [deploy]
  );

  const rollbackToVersion = useCallback(
    async (versionId: string, releaseNotes?: string): Promise<boolean> => {
      if (optionsRef.current.readOnly) return false;
      const id = optionsRef.current.artifactId;
      if (!id) return false;
      setIsBusy(true);
      try {
        const result = await studioLifecycleApi.rollback(
          optionsRef.current.studioType,
          id,
          {
            artifactName: optionsRef.current.artifactName || `Untitled ${config.artifactNoun}`,
            versionId,
            releaseNotes,
            environment,
          },
          authRef.current
        );

        if (optionsRef.current.onApplySnapshot && result.version.payload !== undefined) {
          await optionsRef.current.onApplySnapshot(result.version.payload, result.version);
        }
        if (optionsRef.current.onAfterDeploy) {
          try {
            await optionsRef.current.onAfterDeploy(result.version, result.deployment);
          } catch (hookErr) {
            console.warn('[useStudioLifecycle] onAfterDeploy rollback hook warning:', hookErr);
          }
        }
        toast.success(`Rolled back to ${result.version.versionTag}`);
        void refresh();
        return true;
      } catch (err: any) {
        toast.error(err?.message || 'Rollback failed');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [config.artifactNoun, environment, refresh]
  );

  const restoreVersionToDraft = useCallback(
    async (versionId: string): Promise<boolean> => {
      if (optionsRef.current.readOnly || !optionsRef.current.onApplySnapshot) return false;
      const id = optionsRef.current.artifactId;
      if (!id) return false;
      setIsBusy(true);
      try {
        const fullVersion = await studioLifecycleApi.getVersion(
          optionsRef.current.studioType,
          id,
          versionId,
          authRef.current
        );
        await optionsRef.current.onApplySnapshot(fullVersion.payload, fullVersion);
        toast.success(`Restored ${fullVersion.versionTag} into working draft`);
        return true;
      } catch (err: any) {
        toast.error(err?.message || 'Failed to restore version to draft');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    []
  );

  const cancelScheduledDeployment = useCallback(
    async (deploymentId: string): Promise<boolean> => {
      setIsBusy(true);
      try {
        await studioLifecycleApi.cancelScheduledDeployment(deploymentId, authRef.current);
        toast.success('Scheduled deployment cancelled');
        void refresh();
        return true;
      } catch (err: any) {
        toast.error(err?.message || 'Failed to cancel scheduled deployment');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [refresh]
  );

  const getVersionPayload = useCallback(
    async (versionId: string): Promise<StudioArtifactVersionRecord | null> => {
      const id = optionsRef.current.artifactId;
      if (!id) return null;
      try {
        return await studioLifecycleApi.getVersion(
          optionsRef.current.studioType,
          id,
          versionId,
          authRef.current
        );
      } catch {
        return null;
      }
    },
    []
  );

  // Derive live status incorporating local isDirty flag
  let status: ArtifactLifecycleStatus = summary?.lifecycleStatus || 'draft';
  if (summary?.scheduledDeployment) {
    status = 'scheduled';
  } else if (summary?.liveVersion && options.isDirty) {
    status = 'unpublished_changes';
  } else if (summary?.liveVersion) {
    status = 'live';
  } else {
    status = 'draft';
  }

  return {
    config,
    studioType: options.studioType,
    artifactId,
    artifactName: options.artifactName,
    environment,
    readOnly: Boolean(options.readOnly),
    isDirty: Boolean(options.isDirty),
    isLoading,
    isBusy,
    summary,
    versions: summary?.versions || [],
    liveVersion: summary?.liveVersion || null,
    latestVersion: summary?.latestVersion || null,
    scheduledDeployment: summary?.scheduledDeployment || null,
    status,
    refresh,
    createVersion,
    runPreflight,
    deploy,
    quickPublish,
    rollbackToVersion,
    restoreVersionToDraft,
    cancelScheduledDeployment,
    getVersionPayload,
    getSnapshot: options.getSnapshot,
    canRestore: Boolean(options.onApplySnapshot),
  };
}
