import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { TestingService } from './testingService';

export const STUDIO_TYPES = [
  'module',
  'workflow',
  'automation',
  'agent',
  'role',
  'integration',
  'site',
  'page',
  'menu',
  'brand',
  'content',
  'form',
  'rule',
  'list',
  'query',
  'search',
  'metric',
  'queue',
  'report',
  'solution',
  'test',
] as const;

export type StudioType = (typeof STUDIO_TYPES)[number];
export type LifecycleEnvironment = 'DEV' | 'QA' | 'UAT' | 'PROD';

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

export interface PreflightMessage {
  id: string;
  severity: 'blocker' | 'warning' | 'info';
  title: string;
  detail: string;
  source?: string;
}

function canonicalize(value: any): any {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === 'object') {
    const sorted: Record<string, any> = {};
    for (const key of Object.keys(value).sort()) {
      const v = value[key];
      if (v !== undefined) sorted[key] = canonicalize(v);
    }
    return sorted;
  }
  return value;
}

export function computePayloadChecksum(payload: any): string {
  const json = JSON.stringify(canonicalize(payload ?? {}));
  return crypto.createHash('sha256').update(json).digest('hex').slice(0, 16);
}

function summarizeVal(v: any): any {
  if (v === null || v === undefined) return v;
  if (typeof v === 'string') return v.length > 160 ? `${v.slice(0, 160)}…` : v;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return `[${v.length} items]`;
  if (typeof v === 'object') return `{${Object.keys(v).length} keys}`;
  return String(v);
}

export function computeStructuralDiff(
  before: any,
  after: any,
  maxChanges = 120
): StructuralDiffSummary {
  const changes: DiffChangeItem[] = [];
  let added = 0;
  let modified = 0;
  let removed = 0;

  const pushChange = (item: DiffChangeItem) => {
    if (item.type === 'added') added++;
    else if (item.type === 'modified') modified++;
    else removed++;
    if (changes.length < maxChanges) {
      changes.push(item);
    }
  };

  const walk = (a: any, b: any, path: string, depth: number) => {
    if (a === b) return;
    if (a === undefined && b !== undefined) {
      pushChange({ path: path || 'root', type: 'added', after: summarizeVal(b) });
      return;
    }
    if (a !== undefined && b === undefined) {
      pushChange({ path: path || 'root', type: 'removed', before: summarizeVal(a) });
      return;
    }
    if (a === null || b === null || typeof a !== typeof b) {
      pushChange({
        path: path || 'root',
        type: 'modified',
        before: summarizeVal(a),
        after: summarizeVal(b),
      });
      return;
    }

    if (Array.isArray(a) && Array.isArray(b)) {
      if (depth >= 4 || (a.length > 40 && b.length > 40)) {
        if (computePayloadChecksum(a) !== computePayloadChecksum(b)) {
          pushChange({
            path: path || 'root',
            type: 'modified',
            before: `[${a.length} items]`,
            after: `[${b.length} items]`,
          });
        }
        return;
      }

      // Match array items by id/key/name if objects have stable identifiers
      const canKeyById =
        a.every((x) => x && typeof x === 'object' && (x.id || x.key)) &&
        b.every((x) => x && typeof x === 'object' && (x.id || x.key));

      if (canKeyById && (a.length > 0 || b.length > 0)) {
        const mapA = new Map<string, any>();
        const mapB = new Map<string, any>();
        for (const item of a) mapA.set(String(item.id ?? item.key), item);
        for (const item of b) mapB.set(String(item.id ?? item.key), item);

        for (const [k, itemB] of mapB.entries()) {
          const label = itemB.name || itemB.label || itemB.title || k;
          const itemPath = path ? `${path}[${label}]` : `[${label}]`;
          if (!mapA.has(k)) {
            pushChange({ path: itemPath, type: 'added', after: summarizeVal(itemB) });
          } else {
            walk(mapA.get(k), itemB, itemPath, depth + 1);
          }
        }
        for (const [k, itemA] of mapA.entries()) {
          if (!mapB.has(k)) {
            const label = itemA.name || itemA.label || itemA.title || k;
            const itemPath = path ? `${path}[${label}]` : `[${label}]`;
            pushChange({ path: itemPath, type: 'removed', before: summarizeVal(itemA) });
          }
        }
        return;
      }

      const maxLen = Math.max(a.length, b.length);
      for (let i = 0; i < maxLen; i++) {
        const itemPath = path ? `${path}[${i}]` : `[${i}]`;
        if (i >= a.length) {
          pushChange({ path: itemPath, type: 'added', after: summarizeVal(b[i]) });
        } else if (i >= b.length) {
          pushChange({ path: itemPath, type: 'removed', before: summarizeVal(a[i]) });
        } else {
          walk(a[i], b[i], itemPath, depth + 1);
        }
      }
      return;
    }

    if (typeof a === 'object' && typeof b === 'object') {
      if (depth >= 5) {
        if (computePayloadChecksum(a) !== computePayloadChecksum(b)) {
          pushChange({
            path: path || 'root',
            type: 'modified',
            before: summarizeVal(a),
            after: summarizeVal(b),
          });
        }
        return;
      }
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of keys) {
        // Ignore volatile timestamp/meta noise
        if (k === 'updatedAt' || k === 'updated_at' || k === 'createdAt' || k === 'created_at') {
          continue;
        }
        const nextPath = path ? `${path}.${k}` : k;
        walk(a[k], b[k], nextPath, depth + 1);
      }
      return;
    }

    if (a !== b) {
      pushChange({
        path: path || 'root',
        type: 'modified',
        before: summarizeVal(a),
        after: summarizeVal(b),
      });
    }
  };

  walk(before ?? {}, after ?? {}, '', 0);
  return { added, modified, removed, total: added + modified + removed, changes };
}

function safeAuditLog(
  db: PrismaClient,
  tenantId: string,
  action: string,
  resourceId: string,
  resourceTitle: string,
  resourceKey: string,
  description: string,
  actorId?: string,
  actorName?: string,
  details?: any
) {
  try {
    const anyDb = db as any;
    if (!anyDb.auditLog) return;
    // Fire-and-forget using exact AuditLog schema so deploy latency is never impacted
    Promise.resolve(
      anyDb.auditLog.create({
        data: {
          tenantId,
          actorId: actorId || 'system',
          action,
          resourceId,
          newValue: {
            category: 'STUDIO_LIFECYCLE',
            resourceTitle,
            resourceKey,
            description,
            actorName: actorName || 'System',
            ...(details && typeof details === 'object' ? details : {}),
          },
        },
      })
    ).catch((err: any) => {
      console.warn('[StudioLifecycle] Non-blocking audit log warning:', err?.message || err);
    });
  } catch {
    // Non-blocking audit trail
  }
}

export class StudioLifecycleService {
  static isValidStudioType(type: string): type is StudioType {
    return (STUDIO_TYPES as readonly string[]).includes(type);
  }

  /**
   * Automatically promote any due scheduled deployments for a tenant (optionally scoped to an artifact).
   */
  static async processDueScheduledDeployments(
    db: PrismaClient,
    tenantId: string,
    studioType?: string,
    artifactId?: string
  ) {
    const now = new Date();
    const due = await db.studioDeployment.findMany({
      where: {
        tenantId,
        status: 'SCHEDULED',
        scheduledFor: { lte: now },
        ...(studioType ? { studioType } : {}),
        ...(artifactId ? { artifactId } : {}),
      },
      orderBy: { scheduledFor: 'asc' },
    });

    for (const dep of due) {
      try {
        await db.studioArtifactVersion.updateMany({
          where: {
            tenantId,
            studioType: dep.studioType,
            artifactId: dep.artifactId,
            environment: dep.environment,
            status: 'DEPLOYED',
          },
          data: { status: 'SUPERSEDED' },
        });

        await db.studioArtifactVersion.update({
          where: { id: dep.versionId },
          data: { status: 'DEPLOYED', deployedAt: now },
        });

        await db.studioDeployment.update({
          where: { id: dep.id },
          data: { status: 'DEPLOYED', executedAt: now },
        });

        safeAuditLog(
          db,
          tenantId,
          'STUDIO_SCHEDULED_DEPLOY_EXECUTED',
          dep.artifactId,
          dep.artifactName,
          `${dep.studioType}:${dep.artifactId}`,
          `Scheduled deployment of ${dep.studioType} "${dep.artifactName}" (${dep.versionTag}) executed for ${dep.environment}.`,
          dep.deployedById || undefined,
          dep.deployedByName || undefined
        );
      } catch (err: any) {
        await db.studioDeployment.update({
          where: { id: dep.id },
          data: { status: 'FAILED', errorMessage: err?.message || 'Scheduled deployment failed' },
        });
      }
    }
  }

  /**
   * Evaluate linked Test Studio deploy gates for an artifact or its parent solution.
   */
  static async evaluateArtifactTestGates(
    db: PrismaClient,
    tenantId: string,
    studioType: string,
    artifactId: string,
    solutionId?: string | null
  ) {
    try {
      if (solutionId) {
        return await TestingService.evaluateDeployGates(db, tenantId, solutionId);
      }

      // Also check any active deploy-gate TestSuite tagged with `<studioType>:<artifactId>`
      const tagNeedle = `${studioType}:${artifactId}`;
      const suites = await db.testSuite.findMany({
        where: {
          tenantId,
          isDeployGate: true,
          status: 'ACTIVE',
        },
        include: {
          runs: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      const matching = suites.filter((s: any) => {
        const tags = Array.isArray(s.tags) ? s.tags : [];
        return tags.includes(tagNeedle) || tags.includes(artifactId);
      });

      const blockingSuites = matching
        .filter((s: any) => {
          const latest = s.runs[0];
          return !latest || latest.status !== 'PASSED';
        })
        .map((s: any) => ({
          suiteId: s.id,
          suiteName: s.name,
          latestStatus: s.runs[0]?.status || 'NEVER_RUN',
          latestRunId: s.runs[0]?.id || null,
        }));

      return {
        passed: blockingSuites.length === 0,
        totalGates: matching.length,
        blockingSuites,
      };
    } catch {
      return { passed: true, totalGates: 0, blockingSuites: [] };
    }
  }

  static async getSummary(
    db: PrismaClient,
    tenantId: string,
    studioType: string,
    artifactId: string,
    options?: { environment?: string; currentChecksum?: string; solutionId?: string }
  ) {
    const environment = (options?.environment || 'PROD').toUpperCase();
    await this.processDueScheduledDeployments(db, tenantId, studioType, artifactId);

    const [versions, versionCount, scheduledDeployment, recentDeployments, testGates] =
      await Promise.all([
        db.studioArtifactVersion.findMany({
          where: { tenantId, studioType, artifactId },
          orderBy: { versionNumber: 'desc' },
          take: 25,
          select: {
            id: true,
            studioType: true,
            artifactId: true,
            artifactName: true,
            versionNumber: true,
            versionTag: true,
            status: true,
            environment: true,
            summary: true,
            releaseNotes: true,
            diffSummary: true,
            checksum: true,
            solutionId: true,
            createdById: true,
            createdByName: true,
            createdAt: true,
            deployedAt: true,
          },
        }),
        db.studioArtifactVersion.count({
          where: { tenantId, studioType, artifactId },
        }),
        db.studioDeployment.findFirst({
          where: {
            tenantId,
            studioType,
            artifactId,
            environment,
            status: 'SCHEDULED',
          },
          orderBy: { scheduledFor: 'asc' },
        }),
        db.studioDeployment.findMany({
          where: { tenantId, studioType, artifactId },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.evaluateArtifactTestGates(db, tenantId, studioType, artifactId, options?.solutionId),
      ]);

    const liveVersion =
      versions.find((v) => v.status === 'DEPLOYED' && v.environment === environment) ||
      versions.find((v) => v.status === 'DEPLOYED') ||
      null;
    const latestVersion = versions[0] || null;

    const hasDraftChanges = Boolean(
      options?.currentChecksum &&
        (!liveVersion || liveVersion.checksum !== options.currentChecksum)
    );

    let lifecycleStatus: 'draft' | 'live' | 'unpublished_changes' | 'scheduled' = 'draft';
    if (scheduledDeployment) {
      lifecycleStatus = 'scheduled';
    } else if (liveVersion && hasDraftChanges) {
      lifecycleStatus = 'unpublished_changes';
    } else if (liveVersion) {
      lifecycleStatus = 'live';
    }

    return {
      studioType,
      artifactId,
      environment,
      lifecycleStatus,
      liveVersion,
      latestVersion,
      versionCount,
      scheduledDeployment,
      recentDeployments,
      testGates,
      versions,
    };
  }

  static async listVersions(
    db: PrismaClient,
    tenantId: string,
    studioType: string,
    artifactId: string
  ) {
    await this.processDueScheduledDeployments(db, tenantId, studioType, artifactId);
    return db.studioArtifactVersion.findMany({
      where: { tenantId, studioType, artifactId },
      orderBy: { versionNumber: 'desc' },
      take: 100,
    });
  }

  static async createVersion(
    db: PrismaClient,
    tenantId: string,
    params: {
      studioType: string;
      artifactId: string;
      artifactName: string;
      payload: any;
      versionTag?: string;
      summary?: string;
      releaseNotes?: string;
      environment?: string;
      solutionId?: string;
      createdById?: string;
      createdByName?: string;
    }
  ) {
    const environment = (params.environment || 'PROD').toUpperCase();
    const latest = await db.studioArtifactVersion.findFirst({
      where: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
      },
      orderBy: { versionNumber: 'desc' },
    });

    const nextVersionNumber = (latest?.versionNumber || 0) + 1;
    const versionTag = params.versionTag?.trim() || `v${nextVersionNumber}`;
    const checksum = computePayloadChecksum(params.payload);
    const diffSummary = computeStructuralDiff(latest?.payload ?? null, params.payload);

    const created = await db.studioArtifactVersion.create({
      data: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
        artifactName: params.artifactName || 'Untitled',
        versionNumber: nextVersionNumber,
        versionTag,
        status: 'SNAPSHOT',
        environment,
        summary:
          params.summary?.trim() ||
          (latest
            ? `${diffSummary.added} added, ${diffSummary.modified} modified, ${diffSummary.removed} removed`
            : 'Initial snapshot'),
        releaseNotes: params.releaseNotes?.trim() || null,
        payload: params.payload ?? {},
        diffSummary: diffSummary as any,
        checksum,
        solutionId: params.solutionId || null,
        createdById: params.createdById || null,
        createdByName: params.createdByName || 'Builder',
      },
    });

    safeAuditLog(
      db,
      tenantId,
      'STUDIO_VERSION_CREATED',
      params.artifactId,
      params.artifactName,
      `${params.studioType}:${params.artifactId}`,
      `Created snapshot ${versionTag} for ${params.studioType} "${params.artifactName}".`,
      params.createdById,
      params.createdByName
    );

    return created;
  }

  static async runPreflight(
    db: PrismaClient,
    tenantId: string,
    params: {
      studioType: string;
      artifactId: string;
      versionId?: string;
      payload?: any;
      environment?: string;
      solutionId?: string;
    }
  ) {
    const environment = (params.environment || 'PROD').toUpperCase();
    const liveVersion = await db.studioArtifactVersion.findFirst({
      where: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
        environment,
        status: 'DEPLOYED',
      },
      orderBy: { deployedAt: 'desc' },
    });

    let candidatePayload = params.payload;
    let candidateVersionTag: string | null = null;
    if (params.versionId) {
      const targetVer = await db.studioArtifactVersion.findFirst({
        where: { id: params.versionId, tenantId },
      });
      if (targetVer) {
        candidatePayload = targetVer.payload;
        candidateVersionTag = targetVer.versionTag;
      }
    }

    const diff = computeStructuralDiff(liveVersion?.payload ?? {}, candidatePayload ?? {});
    const testGates = await this.evaluateArtifactTestGates(
      db,
      tenantId,
      params.studioType,
      params.artifactId,
      params.solutionId
    );

    const blockers: PreflightMessage[] = [];
    const warnings: PreflightMessage[] = [];

    if (!testGates.passed && testGates.blockingSuites.length > 0) {
      blockers.push({
        id: 'test-gates-blocked',
        severity: 'blocker',
        title: `${testGates.blockingSuites.length} Test Studio deploy gate${testGates.blockingSuites.length === 1 ? '' : 's'} not passing`,
        detail: testGates.blockingSuites
          .map((s: any) => `${s.suiteName || s.name || s.suiteId} (${s.latestStatus})`)
          .join(', '),
        source: 'Test Studio',
      });
    }

    if (diff.removed > 0) {
      warnings.push({
        id: 'removed-items',
        severity: 'warning',
        title: `${diff.removed} configuration item${diff.removed === 1 ? '' : 's'} removed`,
        detail: 'Verify downstream modules, workflows, or pages do not depend on removed items.',
        source: 'Structural Diff',
      });
    }

    if (liveVersion && diff.total === 0) {
      warnings.push({
        id: 'no-changes-detected',
        severity: 'info' as any,
        title: 'No structural changes detected vs. live version',
        detail: `Matches currently live ${liveVersion.versionTag}.`,
        source: 'Structural Diff',
      });
    }

    return {
      ready: blockers.length === 0,
      environment,
      liveVersionTag: liveVersion?.versionTag || null,
      candidateVersionTag,
      diff,
      testGates,
      blockers,
      warnings,
    };
  }

  static async deploy(
    db: PrismaClient,
    tenantId: string,
    params: {
      studioType: string;
      artifactId: string;
      artifactName: string;
      versionId?: string;
      payload?: any;
      versionTag?: string;
      releaseNotes?: string;
      environment?: string;
      mode?: 'IMMEDIATE' | 'SCHEDULED' | 'QUICK_PUBLISH' | 'ROLLBACK';
      scheduledFor?: string | null;
      solutionId?: string;
      bypassTestGates?: boolean;
      deployedById?: string;
      deployedByName?: string;
    }
  ) {
    const environment = (params.environment || 'PROD').toUpperCase();
    const mode = params.mode || 'IMMEDIATE';

    // Check test gates unless explicitly bypassed or rollback
    const testGates = await this.evaluateArtifactTestGates(
      db,
      tenantId,
      params.studioType,
      params.artifactId,
      params.solutionId
    );
    if (!testGates.passed && !params.bypassTestGates && mode !== 'ROLLBACK') {
      const err: any = new Error(
        `Deployment blocked by ${testGates.blockingSuites.length} Test Studio deploy gate(s).`
      );
      err.status = 409;
      err.testGates = testGates;
      throw err;
    }

    // Resolve or auto-create target version
    let targetVersion = params.versionId
      ? await db.studioArtifactVersion.findFirst({
          where: { id: params.versionId, tenantId },
        })
      : null;

    if (!targetVersion) {
      if (params.payload === undefined) {
        const err: any = new Error('Either versionId or payload is required to deploy.');
        err.status = 400;
        throw err;
      }
      targetVersion = await this.createVersion(db, tenantId, {
        studioType: params.studioType,
        artifactId: params.artifactId,
        artifactName: params.artifactName,
        payload: params.payload,
        versionTag: params.versionTag,
        releaseNotes: params.releaseNotes,
        environment,
        solutionId: params.solutionId,
        createdById: params.deployedById,
        createdByName: params.deployedByName,
      });
    }

    const currentLive = await db.studioArtifactVersion.findFirst({
      where: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
        environment,
        status: 'DEPLOYED',
      },
      orderBy: { deployedAt: 'desc' },
    });

    const scheduledDate = params.scheduledFor ? new Date(params.scheduledFor) : null;
    const isScheduled =
      mode === 'SCHEDULED' && scheduledDate && scheduledDate.getTime() > Date.now();

    if (isScheduled) {
      // Cancel any existing pending scheduled deploy for the same artifact + environment
      await db.studioDeployment.updateMany({
        where: {
          tenantId,
          studioType: params.studioType,
          artifactId: params.artifactId,
          environment,
          status: 'SCHEDULED',
        },
        data: { status: 'CANCELLED' },
      });

      const deployment = await db.studioDeployment.create({
        data: {
          tenantId,
          studioType: params.studioType,
          artifactId: params.artifactId,
          artifactName: params.artifactName || targetVersion.artifactName,
          versionId: targetVersion.id,
          versionTag: targetVersion.versionTag,
          previousVersionId: currentLive?.id || null,
          environment,
          status: 'SCHEDULED',
          mode: 'SCHEDULED',
          scheduledFor: scheduledDate,
          releaseNotes: params.releaseNotes?.trim() || targetVersion.releaseNotes || null,
          testGateStatus: testGates as any,
          deployedById: params.deployedById || null,
          deployedByName: params.deployedByName || 'Builder',
        },
      });

      safeAuditLog(
        db,
        tenantId,
        'STUDIO_DEPLOY_SCHEDULED',
        params.artifactId,
        params.artifactName,
        `${params.studioType}:${params.artifactId}`,
        `Scheduled ${params.studioType} "${params.artifactName}" (${targetVersion.versionTag}) for ${scheduledDate.toISOString()}.`,
        params.deployedById,
        params.deployedByName
      );

      return { deployment, version: targetVersion };
    }

    const now = new Date();
    // Avoid nested db.$transaction on the RLS-extended Prisma client (which already wraps writes)
    await db.studioArtifactVersion.updateMany({
      where: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
        environment,
        status: 'DEPLOYED',
        id: { not: targetVersion.id },
      },
      data: { status: 'SUPERSEDED' },
    });

    const refreshedVersion = await db.studioArtifactVersion.update({
      where: { id: targetVersion.id },
      data: {
        status: 'DEPLOYED',
        environment,
        deployedAt: now,
        ...(params.releaseNotes?.trim() ? { releaseNotes: params.releaseNotes.trim() } : {}),
      },
    });

    const deployment = await db.studioDeployment.create({
      data: {
        tenantId,
        studioType: params.studioType,
        artifactId: params.artifactId,
        artifactName: params.artifactName || targetVersion.artifactName,
        versionId: targetVersion.id,
        versionTag: targetVersion.versionTag,
        previousVersionId: currentLive?.id || null,
        environment,
        status: 'DEPLOYED',
        mode,
        executedAt: now,
        releaseNotes: params.releaseNotes?.trim() || targetVersion.releaseNotes || null,
        testGateStatus: testGates as any,
        deployedById: params.deployedById || null,
        deployedByName: params.deployedByName || 'Builder',
      },
    });

    // Write back live Module definition when deploying or rolling back a Module Studio version (7.5)
    if (params.studioType === 'module' && targetVersion.payload && typeof targetVersion.payload === 'object') {
      try {
        const existingMod = await (db as any).module.findFirst({
          where: { id: params.artifactId, tenantId },
        });
        if (existingMod) {
          const snapshot = targetVersion.payload as any;
          const existingConfig = (existingMod.config && typeof existingMod.config === 'object')
            ? (existingMod.config as Record<string, any>)
            : {};
          const ms = snapshot.moduleSettings || {};
          const nextConfig: Record<string, any> = {
            ...existingConfig,
            ...ms,
            ...(snapshot.layout !== undefined ? { layout: snapshot.layout } : {}),
            ...(snapshot.tabs !== undefined ? { tabs: snapshot.tabs } : {}),
            ...(snapshot.forms !== undefined ? { forms: snapshot.forms } : {}),
            ...(snapshot.validationRules !== undefined ? { validationRules: snapshot.validationRules } : {}),
            ...(snapshot.fieldSecurity !== undefined ? { fieldSecurity: snapshot.fieldSecurity } : {}),
            ...(snapshot.connectorMappings !== undefined ? { connectorMappings: snapshot.connectorMappings } : {}),
            ...(snapshot.interfaceSettings !== undefined ? { interfaceSettings: snapshot.interfaceSettings } : {}),
            ...(snapshot.dataPopulationRules !== undefined ? { dataPopulationRules: snapshot.dataPopulationRules } : {}),
            ...(snapshot.workflows !== undefined ? { workflows: snapshot.workflows } : {}),
            ...(snapshot.accessControl !== undefined ? { accessControl: snapshot.accessControl } : {}),
            __liveVersionId: targetVersion.id,
            __liveVersionTag: targetVersion.versionTag,
            __lastPromotedAt: now.toISOString(),
          };
          const updatedMod = await (db as any).module.update({
            where: { id: existingMod.id },
            data: {
              name: ms.name || existingMod.name,
              category: ms.category || existingMod.category,
              icon: ms.iconName || existingMod.icon,
              type: ms.type || existingMod.type,
              enabled: ms.status !== undefined ? ms.status === 'ACTIVE' : existingMod.enabled,
              config: nextConfig,
            },
          });
          const { syncModuleBuilderEntities } = await import('./builderSyncService');
          await syncModuleBuilderEntities(db as any, tenantId, updatedMod.id, updatedMod.name, nextConfig);
          const { emitTenantUpdate } = await import('../socket');
          emitTenantUpdate(tenantId, 'module_updated', { ...nextConfig, id: updatedMod.id, name: updatedMod.name });
        }
      } catch (wbErr: any) {
        console.warn('[StudioLifecycle] Non-blocking module write-back warning:', wbErr?.message || wbErr);
      }
    }

    // Write back live Form definition when deploying or rolling back a Form Studio version
    if (params.studioType === 'form' && targetVersion.payload && typeof targetVersion.payload === 'object') {
      try {
        const existingForm = await (db as any).form.findFirst({
          where: { id: params.artifactId, tenantId },
        });
        if (existingForm) {
          const payloadObj = targetVersion.payload as any;
          const nextSchema =
            payloadObj.schema && typeof payloadObj.schema === 'object'
              ? payloadObj.schema
              : payloadObj;
          const nextModuleId =
            payloadObj.moduleId !== undefined ? (payloadObj.moduleId || null) : existingForm.moduleId;
          await (db as any).form.update({
            where: { id: existingForm.id },
            data: {
              name: payloadObj.name || existingForm.name,
              description: payloadObj.description !== undefined ? payloadObj.description : existingForm.description,
              moduleId: nextModuleId,
              schema: nextSchema,
              status: 'PUBLISHED',
              version: existingForm.version + 1,
            },
          });
          if (nextModuleId) {
            const { syncStandaloneToModuleConfig } = await import('./builderSyncService');
            await syncStandaloneToModuleConfig(db as any, tenantId, nextModuleId);
          }
        }
      } catch (wbErr: any) {
        console.warn('[StudioLifecycle] Non-blocking form write-back warning:', wbErr?.message || wbErr);
      }
    }

    safeAuditLog(
      db,
      tenantId,
      mode === 'ROLLBACK' ? 'STUDIO_ROLLBACK' : 'STUDIO_DEPLOYED',
      params.artifactId,
      params.artifactName,
      `${params.studioType}:${params.artifactId}`,
      `${mode === 'ROLLBACK' ? 'Rolled back' : 'Deployed'} ${params.studioType} "${params.artifactName}" to ${targetVersion.versionTag} (${environment}).`,
      params.deployedById,
      params.deployedByName
    );

    return { deployment, version: refreshedVersion || targetVersion };
  }

  static async processAllDueScheduledDeployments(db: PrismaClient): Promise<number> {
    const dueRows = await db.studioDeployment.findMany({
      where: {
        status: 'SCHEDULED',
        scheduledFor: { lte: new Date() },
      },
      select: { tenantId: true, studioType: true, artifactId: true },
      take: 100,
    }).catch(() => []);

    const seen = new Set<string>();
    let processed = 0;
    for (const row of dueRows) {
      const key = `${row.tenantId}:${row.studioType}:${row.artifactId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        await this.processDueScheduledDeployments(db, row.tenantId, row.studioType, row.artifactId);
        processed++;
      } catch (err: any) {
        console.warn('[StudioLifecycle] Scheduled deployment tick error:', err?.message || err);
      }
    }
    return processed;
  }

  static async listScheduledDeployments(
    db: PrismaClient,
    tenantId: string,
    filters?: { studioType?: string; artifactId?: string }
  ) {
    await this.processDueScheduledDeployments(db, tenantId, filters?.studioType, filters?.artifactId);
    return db.studioDeployment.findMany({
      where: {
        tenantId,
        status: 'SCHEDULED',
        ...(filters?.studioType ? { studioType: filters.studioType } : {}),
        ...(filters?.artifactId ? { artifactId: filters.artifactId } : {}),
      },
      orderBy: { scheduledFor: 'asc' },
    });
  }

  static async cancelScheduledDeployment(
    db: PrismaClient,
    tenantId: string,
    deploymentId: string
  ) {
    const existing = await db.studioDeployment.findFirst({
      where: { id: deploymentId, tenantId, status: 'SCHEDULED' },
    });
    if (!existing) {
      const err: any = new Error('Scheduled deployment not found or already executed.');
      err.status = 404;
      throw err;
    }
    return db.studioDeployment.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' },
    });
  }

  /**
   * Collect pinned live/latest artifact versions belonging to a Solution for atomic Solution releases.
   */
  static async getSolutionBundleManifest(
    db: PrismaClient,
    tenantId: string,
    solutionId: string
  ) {
    const versions = await db.studioArtifactVersion.findMany({
      where: { tenantId, solutionId },
      orderBy: [{ studioType: 'asc' }, { versionNumber: 'desc' }],
      select: {
        id: true,
        studioType: true,
        artifactId: true,
        artifactName: true,
        versionNumber: true,
        versionTag: true,
        status: true,
        environment: true,
        checksum: true,
        deployedAt: true,
        createdAt: true,
      },
    });

    // Deduplicate to latest deployed (or latest snapshot) per studioType+artifactId
    const pinned = new Map<string, (typeof versions)[number]>();
    for (const v of versions) {
      const key = `${v.studioType}:${v.artifactId}`;
      const existing = pinned.get(key);
      if (!existing || (v.status === 'DEPLOYED' && existing.status !== 'DEPLOYED')) {
        pinned.set(key, v);
      }
    }

    return Array.from(pinned.values());
  }
}
