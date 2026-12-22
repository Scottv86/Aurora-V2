import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { StudioLifecycleService } from '../services/studioLifecycleService';

const router = express.Router();

const requireStudioLifecycleRead = (req: TenantRequest, res: express.Response, next: express.NextFunction) => {
  const studioType = req.params.studioType || (req.query.studioType ? String(req.query.studioType) : '');
  const scope = studioType === 'module' ? 'read:modules' : 'view:settings';
  return requireApiScope(scope)(req, res, next);
};

const requireStudioLifecycleWrite = (req: TenantRequest, res: express.Response, next: express.NextFunction) => {
  const studioType = req.params.studioType || (req.query.studioType ? String(req.query.studioType) : '');
  const capability = studioType === 'module' ? 'manage:modules' : 'manage:settings';
  return authorize(capability)(req, res, next);
};

function resolveActor(req: TenantRequest) {
  const user: any = (req as any).user || {};
  return {
    id: user.id || user.userId || undefined,
    name: user.name || user.fullName || user.email || 'Builder',
  };
}

// List all scheduled deployments across studios (optionally filtered)
router.get('/deployments/scheduled', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const studioType = req.query.studioType ? String(req.query.studioType) : undefined;
    const artifactId = req.query.artifactId ? String(req.query.artifactId) : undefined;
    const items = await StudioLifecycleService.listScheduledDeployments(db, tenantId, {
      studioType,
      artifactId,
    });
    res.json(items);
  } catch (err: any) {
    console.error('[StudioLifecycle] GET /deployments/scheduled error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to load scheduled deployments' });
  }
});

// Cancel a scheduled deployment
router.delete('/deployments/:deploymentId', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const cancelled = await StudioLifecycleService.cancelScheduledDeployment(
      db,
      tenantId,
      req.params.deploymentId
    );
    res.json(cancelled);
  } catch (err: any) {
    console.error('[StudioLifecycle] DELETE /deployments/:deploymentId error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to cancel scheduled deployment' });
  }
});

// Solution bundle manifest (pinned artifact versions for a solution)
router.get('/solutions/:solutionId/manifest', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const manifest = await StudioLifecycleService.getSolutionBundleManifest(
      db,
      tenantId,
      req.params.solutionId
    );
    res.json({ solutionId: req.params.solutionId, artifacts: manifest });
  } catch (err: any) {
    console.error('[StudioLifecycle] GET /solutions/:solutionId/manifest error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to load solution manifest' });
  }
});

// Lifecycle summary for a specific studio artifact
router.get('/:studioType/:artifactId/summary', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    const summary = await StudioLifecycleService.getSummary(
      req.db!,
      req.tenantId!,
      studioType,
      artifactId,
      {
        environment: req.query.environment ? String(req.query.environment) : undefined,
        currentChecksum: req.query.checksum ? String(req.query.checksum) : undefined,
        solutionId: req.query.solutionId ? String(req.query.solutionId) : undefined,
      }
    );
    res.json(summary);
  } catch (err: any) {
    console.error('[StudioLifecycle] GET summary error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to fetch lifecycle summary' });
  }
});

// List full versions for an artifact
router.get('/:studioType/:artifactId/versions', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    const versions = await StudioLifecycleService.listVersions(
      req.db!,
      req.tenantId!,
      studioType,
      artifactId
    );
    res.json(versions);
  } catch (err: any) {
    console.error('[StudioLifecycle] GET versions error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to list versions' });
  }
});

// Get single version (including full payload)
router.get('/:studioType/:artifactId/versions/:versionId', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const version = await req.db!.studioArtifactVersion.findFirst({
      where: {
        id: req.params.versionId,
        tenantId: req.tenantId!,
        studioType: req.params.studioType,
        artifactId: req.params.artifactId,
      },
    });
    if (!version) {
      return res.status(404).json({ error: 'Version not found' });
    }
    res.json(version);
  } catch (err: any) {
    console.error('[StudioLifecycle] GET single version error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to load version' });
  }
});

// Create immutable version snapshot
router.post('/:studioType/:artifactId/versions', requireStudioLifecycleWrite, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    const actor = resolveActor(req);
    const created = await StudioLifecycleService.createVersion(req.db!, req.tenantId!, {
      studioType,
      artifactId,
      artifactName: req.body.artifactName || 'Untitled',
      payload: req.body.payload ?? {},
      versionTag: req.body.versionTag,
      summary: req.body.summary,
      releaseNotes: req.body.releaseNotes,
      environment: req.body.environment,
      solutionId: req.body.solutionId,
      createdById: actor.id,
      createdByName: actor.name,
    });
    res.status(201).json(created);
  } catch (err: any) {
    console.error('[StudioLifecycle] POST versions error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to create version snapshot' });
  }
});

// Run preflight checks (structural diff + Test Studio deploy gates)
router.post('/:studioType/:artifactId/preflight', requireStudioLifecycleRead, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    const report = await StudioLifecycleService.runPreflight(req.db!, req.tenantId!, {
      studioType,
      artifactId,
      versionId: req.body.versionId,
      payload: req.body.payload,
      environment: req.body.environment,
      solutionId: req.body.solutionId,
    });
    res.json(report);
  } catch (err: any) {
    console.error('[StudioLifecycle] POST preflight error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to run preflight checks' });
  }
});

// Deploy a version (or auto-snapshot + deploy current draft)
router.post('/:studioType/:artifactId/deploy', requireStudioLifecycleWrite, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    const actor = resolveActor(req);
    const result = await StudioLifecycleService.deploy(req.db!, req.tenantId!, {
      studioType,
      artifactId,
      artifactName: req.body.artifactName || 'Untitled',
      versionId: req.body.versionId,
      payload: req.body.payload,
      versionTag: req.body.versionTag,
      releaseNotes: req.body.releaseNotes,
      environment: req.body.environment,
      mode: req.body.mode,
      scheduledFor: req.body.scheduledFor,
      solutionId: req.body.solutionId,
      bypassTestGates: Boolean(req.body.bypassTestGates),
      deployedById: actor.id,
      deployedByName: actor.name,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[StudioLifecycle] POST deploy error:', err);
    res.status(err.status || 500).json({
      error: err.message || 'Failed to deploy version',
      ...(err.testGates ? { testGates: err.testGates } : {}),
    });
  }
});

// Rollback to a prior version
router.post('/:studioType/:artifactId/rollback', requireStudioLifecycleWrite, async (req: TenantRequest, res) => {
  try {
    const { studioType, artifactId } = req.params;
    if (!StudioLifecycleService.isValidStudioType(studioType)) {
      return res.status(400).json({ error: `Unsupported studioType: ${studioType}` });
    }
    if (!req.body.versionId) {
      return res.status(400).json({ error: 'versionId is required for rollback' });
    }
    const actor = resolveActor(req);
    const result = await StudioLifecycleService.deploy(req.db!, req.tenantId!, {
      studioType,
      artifactId,
      artifactName: req.body.artifactName || 'Untitled',
      versionId: req.body.versionId,
      releaseNotes: req.body.releaseNotes || 'Rollback to previous version',
      environment: req.body.environment,
      mode: 'ROLLBACK',
      bypassTestGates: true,
      deployedById: actor.id,
      deployedByName: actor.name,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[StudioLifecycle] POST rollback error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Failed to rollback version' });
  }
});

export default router;
