import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import {
  TestingService,
  getRunnerRuntimeConfig,
  maskSensitiveText,
  testRunnerAdapter,
} from '../services/testingService';

const router = express.Router();
const ALLOWED_RECORDING_MIMES = new Set(['video/webm', 'video/mp4', 'image/png', 'image/webp']);
const MAX_RECORDING_MB = Math.min(100, Math.max(5, Number(process.env.TEST_RECORDING_MAX_MB) || 50));

// =========================================================================
// OVERVIEW SUMMARY
// =========================================================================
router.get('/summary', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const environment = (req.query.environment as string) || undefined;

    const suiteWhere: any = { tenantId, status: { not: 'ARCHIVED' } };
    if (environment) suiteWhere.environment = environment;

    const [
      totalSuites,
      totalCases,
      totalRuns,
      deployGateSuites,
      externalUrlSuites,
      pendingSignOffs,
      recentRuns,
    ] = await Promise.all([
      db.testSuite.count({ where: suiteWhere }),
      db.testCase.count({ where: { tenantId, status: { not: 'DEPRECATED' } } }),
      db.testRun.count({ where: { tenantId, ...(environment ? { environment } : {}) } }),
      db.testSuite.count({ where: { ...suiteWhere, isDeployGate: true } }),
      db.testSuite.count({ where: { ...suiteWhere, targetType: 'EXTERNAL_URL' } }),
      db.testRun.count({ where: { tenantId, signOffStatus: 'PENDING' } }),
      db.testRun.findMany({
        where: { tenantId, status: { in: ['PASSED', 'FAILED', 'BLOCKED'] } },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: { passedCases: true, totalCases: true },
      }),
    ]);

    const aggTotal = recentRuns.reduce((sum, r) => sum + (r.totalCases || 0), 0);
    const aggPassed = recentRuns.reduce((sum, r) => sum + (r.passedCases || 0), 0);
    const passRate = aggTotal > 0 ? Math.round((aggPassed / aggTotal) * 100) : 100;

    res.json({
      totalSuites,
      totalCases,
      totalRuns,
      passRate,
      deployGateSuites,
      externalUrlSuites,
      pendingSignOffs,
      runnerConfig: getRunnerRuntimeConfig(),
    });
  } catch (err: any) {
    console.error('[TestingRoutes] GET /summary Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load testing summary' });
  }
});

// =========================================================================
// TEST SUITES
// =========================================================================
router.get('/suites', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { environment, targetType, solutionId, status } = req.query as Record<string, string>;

    const where: any = { tenantId };
    if (environment && environment !== 'ALL') where.environment = environment;
    if (targetType && targetType !== 'ALL') where.targetType = targetType;
    if (solutionId) where.solutionId = solutionId;
    if (status && status !== 'ALL') where.status = status;

    const suites = await db.testSuite.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        authProfile: {
          select: {
            id: true,
            name: true,
            targetType: true,
            authType: true,
            keyHint: true,
          },
        },
        _count: {
          select: { testCases: true, runs: true },
        },
        runs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    const formatted = suites.map(({ runs, ...rest }) => ({
      ...rest,
      latestRun: runs[0] || null,
    }));

    res.json(formatted);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /suites Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list test suites' });
  }
});

router.post('/suites', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const {
      name,
      description,
      category,
      environment,
      targetType,
      baseUrl,
      solutionId,
      linkedModuleId,
      authProfileId,
      tags,
      isDeployGate,
      prodSafe,
      scheduleCron,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Suite name is required.' });
    }

    const resolvedTargetType = targetType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'AURORA_APP';
    await TestingService.validateTargetUrl(resolvedTargetType, baseUrl);

    const created = await db.testSuite.create({
      data: {
        tenantId,
        environment: environment || 'DEV',
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        category: category ? String(category).trim() : 'General',
        targetType: resolvedTargetType,
        baseUrl: baseUrl ? String(baseUrl).trim() : null,
        solutionId: solutionId || null,
        linkedModuleId: linkedModuleId || null,
        authProfileId: authProfileId || null,
        tags: Array.isArray(tags) ? tags : [],
        isDeployGate: Boolean(isDeployGate),
        prodSafe: Boolean(prodSafe),
        scheduleCron: scheduleCron || null,
        createdBy: userId || null,
      },
      include: {
        _count: { select: { testCases: true, runs: true } },
      },
    });

    res.status(201).json({ ...created, latestRun: null });
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites Error:', err);
    const status = err.message?.includes('restricted') || err.message?.includes('disabled') || err.message?.includes('required') ? 400 : 500;
    res.status(status).json({ error: err.message || 'Failed to create test suite' });
  }
});

// List tenant Nexus Connectors for API_REQUEST steps
router.get('/connectors', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const rows = await db.tenantConnector.findMany({
      where: { tenantId, isActive: true },
      orderBy: { displayName: 'asc' },
      include: {
        connector: {
          select: { id: true, name: true, category: true, isCustom: true },
        },
      },
    });
    const connectors = rows.map((row) => ({
      id: row.connectorId,
      name: row.displayName || row.connector?.name || row.connectorId,
      provider: row.connector?.name || (row.connector?.isCustom ? 'Custom' : 'Nexus'),
      category: row.connector?.category ?? null,
    }));
    res.json(connectors);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /connectors Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list connectors' });
  }
});

// List tenant Solutions for Test Studio linking & scaffolding
router.get('/solutions', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;

    const solutions = await db.solutionBlueprint.findMany({
      where: { tenantId, status: { not: 'ARCHIVED' } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        category: true,
        status: true,
        artifacts: true,
      },
    });

    res.json(
      solutions.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        status: s.status,
        artifactCount: Array.isArray(s.artifacts) ? s.artifacts.length : 0,
      }))
    );
  } catch (err: any) {
    console.error('[TestingRoutes] GET /solutions Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list solutions' });
  }
});

// Auto-scaffold a Deploy Gate Test Suite + draft Test Cases from a Solution Blueprint
router.post('/suites/scaffold-from-solution', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const { solutionId, environment } = req.body || {};

    if (!solutionId) {
      return res.status(400).json({ error: 'solutionId is required.' });
    }

    const blueprint = await db.solutionBlueprint.findFirst({
      where: { id: solutionId, tenantId },
    });

    if (!blueprint) {
      return res.status(404).json({ error: 'Solution blueprint not found.' });
    }

    const artifacts = Array.isArray(blueprint.artifacts) ? (blueprint.artifacts as any[]) : [];

    const suite = await db.testSuite.create({
      data: {
        tenantId,
        environment: environment || 'DEV',
        name: `${blueprint.name} — Regression & Deploy Gate`,
        description: `Auto-scaffolded from Solution Blueprint "${blueprint.name}" (${artifacts.length} artifacts).`,
        category: blueprint.category || 'Solution Regression',
        targetType: 'AURORA_APP',
        solutionId: blueprint.id,
        isDeployGate: true,
        prodSafe: false,
        tags: ['solution-scaffold', blueprint.category || 'general'],
        createdBy: userId || null,
      },
    });

    const draftCases: Array<{
      title: string;
      description: string;
      mode: string;
      priority: string;
      steps: any[];
    }> = [];

    for (const art of artifacts) {
      const artName = art?.name || 'Untitled Artifact';
      const artType = String(art?.type || '').toUpperCase();

      if (artType === 'MODULE') {
        draftCases.push({
          title: `Module CRUD & Schema: ${artName}`,
          description: `Verify create, read, update, and required field constraints on ${artName}.`,
          mode: 'AUTOMATED_UI',
          priority: 'HIGH',
          steps: [
            { id: `st_${Date.now()}_1`, action: 'NAVIGATE', instruction: `Open ${artName} module list view`, url: '/workspace' },
            { id: `st_${Date.now()}_2`, action: 'CLICK', instruction: `Click "New ${artName}" button` },
            { id: `st_${Date.now()}_3`, action: 'FILL', instruction: `Populate required fields using dataset`, value: '{{dataset.sampleName}}' },
            { id: `st_${Date.now()}_4`, action: 'CLICK', instruction: 'Submit and save record' },
            { id: `st_${Date.now()}_5`, action: 'ASSERT_VISIBLE', instruction: `Confirm new ${artName} record appears in list`, expected: 'Record persisted with valid status' },
          ],
        });
      } else if (artType === 'FORM') {
        draftCases.push({
          title: `Form Submission & Validation: ${artName}`,
          description: `Verify validation errors on empty submit and successful submission for ${artName}.`,
          mode: 'AUTOMATED_UI',
          priority: 'HIGH',
          steps: [
            { id: `st_${Date.now()}_1`, action: 'NAVIGATE', instruction: `Open form "${artName}"` },
            { id: `st_${Date.now()}_2`, action: 'CLICK', instruction: 'Attempt submit with empty required fields' },
            { id: `st_${Date.now()}_3`, action: 'ASSERT_TEXT', instruction: 'Verify required-field validation messages appear', expected: 'Required' },
            { id: `st_${Date.now()}_4`, action: 'FILL', instruction: 'Fill valid form fields from dataset', value: '{{dataset.validPayload}}' },
            { id: `st_${Date.now()}_5`, action: 'CLICK', instruction: 'Submit completed form' },
            { id: `st_${Date.now()}_6`, action: 'ASSERT_VISIBLE', instruction: 'Confirm submission confirmation toast / screen', expected: 'Submitted' },
          ],
        });
      } else if (artType === 'WORKFLOW') {
        draftCases.push({
          title: `Workflow Lifecycle Transitions: ${artName}`,
          description: `Verify stage progression, guards, and approval decisions in ${artName}.`,
          mode: 'API_WORKFLOW',
          priority: 'CRITICAL',
          steps: [
            { id: `st_${Date.now()}_1`, action: 'API_REQUEST', instruction: `Create initial record attached to workflow "${artName}"` },
            { id: `st_${Date.now()}_2`, action: 'ASSERT_RECORD', instruction: 'Assert initial stage is set correctly', expected: 'Initial Stage' },
            { id: `st_${Date.now()}_3`, action: 'CLICK', instruction: 'Trigger primary transition / approval action' },
            { id: `st_${Date.now()}_4`, action: 'ASSERT_RECORD', instruction: 'Verify record advanced to next workflow stage', expected: 'Next Stage' },
          ],
        });
      } else if (artType === 'VALIDATION') {
        draftCases.push({
          title: `Validation Ruleset Enforcement: ${artName}`,
          description: `Ensure business rules in "${artName}" block invalid data and allow valid payloads.`,
          mode: 'API_WORKFLOW',
          priority: 'HIGH',
          steps: [
            { id: `st_${Date.now()}_1`, action: 'API_REQUEST', instruction: `Submit invalid payload violating "${artName}"` },
            { id: `st_${Date.now()}_2`, action: 'ASSERT_TEXT', instruction: 'Verify validation rule blocks save with clear message', expected: 'Validation failed' },
          ],
        });
      } else if (artType === 'SITE' || artType === 'PAGE') {
        draftCases.push({
          title: `Portal / Page Smoke Check: ${artName}`,
          description: `Verify "${artName}" renders cleanly without console or layout errors.`,
          mode: 'AUTOMATED_UI',
          priority: 'MEDIUM',
          steps: [
            { id: `st_${Date.now()}_1`, action: 'NAVIGATE', instruction: `Navigate to "${artName}"` },
            { id: `st_${Date.now()}_2`, action: 'ASSERT_VISIBLE', instruction: 'Verify primary widgets and navigation render', expected: 'Visible' },
          ],
        });
      }
    }

    // Always include a UAT sign-off checklist if blueprint had few or no typed artifacts
    draftCases.push({
      title: `UAT Business Sign-Off Walkthrough: ${blueprint.name}`,
      description: 'End-to-end manual business acceptance check before promoting to UAT/PROD.',
      mode: 'MANUAL',
      priority: 'HIGH',
      steps: [
        { id: `st_${Date.now()}_u1`, action: 'MANUAL_CHECK', instruction: 'Walk through the primary user journey end-to-end with realistic data', expected: 'All screens, notifications, and permissions behave as expected' },
        { id: `st_${Date.now()}_u2`, action: 'MANUAL_CHECK', instruction: 'Verify audit trail, roles, and field masking for standard vs admin users', expected: 'No unauthorized fields or actions exposed' },
      ],
    });

    const createdCases = [];
    for (let i = 0; i < draftCases.length; i++) {
      const key = await TestingService.generateNextCaseKey(db, tenantId);
      const tc = await db.testCase.create({
        data: {
          tenantId,
          suiteId: suite.id,
          key,
          title: draftCases[i].title,
          description: draftCases[i].description,
          mode: draftCases[i].mode,
          priority: draftCases[i].priority,
          steps: draftCases[i].steps,
          orderIndex: i,
          createdBy: userId || null,
        },
      });
      createdCases.push(tc);
    }

    res.status(201).json({
      ...suite,
      testCases: createdCases,
      _count: { testCases: createdCases.length, runs: 0 },
      latestRun: null,
    });
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites/scaffold-from-solution Error:', err);
    res.status(500).json({ error: err.message || 'Failed to scaffold test suite from solution' });
  }
});

router.get('/suites/:id/impact', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const impact = await TestingService.getSuiteImpact(db, tenantId, req.params.id);
    if (!impact) {
      return res.status(404).json({ error: 'Test suite not found' });
    }
    res.json(impact);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /suites/:id/impact Error:', err);
    res.status(500).json({ error: err.message || 'Failed to inspect test suite impact' });
  }
});

router.get('/suites/:id', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const suite = await db.testSuite.findFirst({
      where: { id, tenantId },
      include: {
        authProfile: {
          select: {
            id: true,
            name: true,
            targetType: true,
            authType: true,
            keyHint: true,
          },
        },
        testCases: {
          orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
        },
        runs: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: { testCases: true, runs: true },
        },
      },
    });

    if (!suite) {
      return res.status(404).json({ error: 'Test suite not found' });
    }

    res.json({
      ...suite,
      latestRun: suite.runs[0] || null,
    });
  } catch (err: any) {
    console.error('[TestingRoutes] GET /suites/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load test suite' });
  }
});

router.patch('/suites/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testSuite.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test suite not found' });
    }

    const nextTargetType = req.body.targetType ?? existing.targetType;
    const nextBaseUrl = req.body.baseUrl !== undefined ? req.body.baseUrl : existing.baseUrl;
    await TestingService.validateTargetUrl(nextTargetType, nextBaseUrl);

    const updated = await db.testSuite.update({
      where: { id },
      data: {
        ...(req.body.name !== undefined ? { name: String(req.body.name).trim() } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description ? String(req.body.description).trim() : null } : {}),
        ...(req.body.category !== undefined ? { category: String(req.body.category).trim() } : {}),
        ...(req.body.environment !== undefined ? { environment: req.body.environment } : {}),
        ...(req.body.targetType !== undefined ? { targetType: nextTargetType } : {}),
        ...(req.body.baseUrl !== undefined ? { baseUrl: nextBaseUrl ? String(nextBaseUrl).trim() : null } : {}),
        ...(req.body.solutionId !== undefined ? { solutionId: req.body.solutionId || null } : {}),
        ...(req.body.linkedModuleId !== undefined ? { linkedModuleId: req.body.linkedModuleId || null } : {}),
        ...(req.body.authProfileId !== undefined ? { authProfileId: req.body.authProfileId || null } : {}),
        ...(req.body.tags !== undefined ? { tags: Array.isArray(req.body.tags) ? req.body.tags : [] } : {}),
        ...(req.body.isDeployGate !== undefined ? { isDeployGate: Boolean(req.body.isDeployGate) } : {}),
        ...(req.body.prodSafe !== undefined ? { prodSafe: Boolean(req.body.prodSafe) } : {}),
        ...(req.body.scheduleCron !== undefined ? { scheduleCron: req.body.scheduleCron || null } : {}),
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
      },
      include: {
        _count: { select: { testCases: true, runs: true } },
      },
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[TestingRoutes] PATCH /suites/:id Error:', err);
    const status = err.message?.includes('restricted') || err.message?.includes('disabled') || err.message?.includes('required') ? 400 : 500;
    res.status(status).json({ error: err.message || 'Failed to update test suite' });
  }
});

router.delete('/suites/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testSuite.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test suite not found' });
    }

    await db.testSuite.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[TestingRoutes] DELETE /suites/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete test suite' });
  }
});

// =========================================================================
// TEST CASES
// =========================================================================
router.post('/suites/:suiteId/cases', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const { suiteId } = req.params;
    const { title, description, mode, priority, preconditions, steps, dataset, tags } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Test case title is required.' });
    }

    const suite = await db.testSuite.findFirst({ where: { id: suiteId, tenantId } });
    if (!suite) {
      return res.status(404).json({ error: 'Test suite not found.' });
    }

    const [key, count] = await Promise.all([
      TestingService.generateNextCaseKey(db, tenantId),
      db.testCase.count({ where: { tenantId, suiteId } }),
    ]);

    const created = await db.testCase.create({
      data: {
        tenantId,
        suiteId,
        key,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        mode: mode || 'AUTOMATED_UI',
        priority: priority || 'MEDIUM',
        preconditions: preconditions ? String(preconditions).trim() : null,
        steps: Array.isArray(steps) ? steps : [],
        dataset: Array.isArray(dataset) ? dataset : [],
        tags: Array.isArray(tags) ? tags : [],
        orderIndex: count,
        createdBy: userId || null,
      },
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites/:suiteId/cases Error:', err);
    res.status(500).json({ error: err.message || 'Failed to create test case' });
  }
});

router.post('/suites/:suiteId/cases/:caseId/duplicate', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const { suiteId, caseId } = req.params;

    const existing = await db.testCase.findFirst({ where: { id: caseId, suiteId, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test case not found.' });
    }

    const [key, count] = await Promise.all([
      TestingService.generateNextCaseKey(db, tenantId),
      db.testCase.count({ where: { tenantId, suiteId } }),
    ]);

    const copy = await db.testCase.create({
      data: {
        tenantId,
        suiteId,
        key,
        title: `${existing.title} (Copy)`,
        description: existing.description,
        mode: existing.mode,
        priority: existing.priority,
        status: existing.status,
        preconditions: existing.preconditions,
        steps: existing.steps as any,
        dataset: existing.dataset as any,
        tags: existing.tags as any,
        orderIndex: count,
        createdBy: userId || null,
      },
    });

    res.status(201).json(copy);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites/:suiteId/cases/:caseId/duplicate Error:', err);
    res.status(500).json({ error: err.message || 'Failed to duplicate test case' });
  }
});

router.patch('/cases/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testCase.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test case not found.' });
    }

    const bumpVersion = req.body.steps !== undefined;

    const updated = await db.testCase.update({
      where: { id },
      data: {
        ...(req.body.title !== undefined ? { title: String(req.body.title).trim() } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description ? String(req.body.description).trim() : null } : {}),
        ...(req.body.mode !== undefined ? { mode: req.body.mode } : {}),
        ...(req.body.priority !== undefined ? { priority: req.body.priority } : {}),
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
        ...(req.body.preconditions !== undefined ? { preconditions: req.body.preconditions ? String(req.body.preconditions).trim() : null } : {}),
        ...(req.body.steps !== undefined ? { steps: Array.isArray(req.body.steps) ? req.body.steps : [] } : {}),
        ...(req.body.dataset !== undefined ? { dataset: Array.isArray(req.body.dataset) ? req.body.dataset : [] } : {}),
        ...(req.body.tags !== undefined ? { tags: Array.isArray(req.body.tags) ? req.body.tags : [] } : {}),
        ...(req.body.orderIndex !== undefined ? { orderIndex: Number(req.body.orderIndex) } : {}),
        ...(bumpVersion ? { version: existing.version + 1 } : {}),
      },
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[TestingRoutes] PATCH /cases/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update test case' });
  }
});

router.delete('/cases/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testCase.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test case not found.' });
    }

    await db.testCase.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[TestingRoutes] DELETE /cases/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete test case' });
  }
});

// =========================================================================
// TEST RUNS & EXECUTION
// =========================================================================
router.get('/runs', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { suiteId, environment, status, limit } = req.query as Record<string, string>;

    const where: any = { tenantId };
    if (suiteId) where.suiteId = suiteId;
    if (environment && environment !== 'ALL') where.environment = environment;
    if (status && status !== 'ALL') where.status = status;

    const runs = await db.testRun.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, Number(limit) || 30)),
      include: {
        suite: {
          select: { id: true, name: true, targetType: true, category: true },
        },
      },
    });

    res.json(runs);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /runs Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list test runs' });
  }
});

router.post('/suites/:suiteId/runs', requireApiScope('execute:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const userName = req.user?.email || 'Workspace User';
    const { suiteId } = req.params;
    const { environment, triggerSource, testCaseIds } = req.body || {};

    const suite = await db.testSuite.findFirst({
      where: { id: suiteId, tenantId },
      include: {
        testCases: {
          where: {
            status: 'ACTIVE',
            ...(Array.isArray(testCaseIds) && testCaseIds.length > 0 ? { id: { in: testCaseIds } } : {}),
          },
          orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!suite) {
      return res.status(404).json({ error: 'Test suite not found.' });
    }

    const targetEnv = environment || suite.environment || 'DEV';

    // PROD Safety Guard (see Production Readiness TO-DOs)
    if (targetEnv === 'PROD' && !suite.prodSafe) {
      return res.status(403).json({
        error: 'Blocked by PROD Safety Guard: mark this suite as "PROD Safe (read-only)" before running against PROD.',
      });
    }

    if (suite.targetType === 'EXTERNAL_URL') {
      await TestingService.validateTargetUrl(suite.targetType, suite.baseUrl);
    }

    const run = await db.testRun.create({
      data: {
        tenantId,
        suiteId: suite.id,
        environment: targetEnv,
        triggerSource: triggerSource || 'MANUAL',
        runnerMode: testRunnerAdapter.mode,
        status: 'QUEUED',
        totalCases: suite.testCases.length,
        triggeredBy: userId || null,
        triggeredByName: userName,
      },
    });

    await testRunnerAdapter.executeRun({
      tenantId,
      runId: run.id,
      suite,
      testCases: suite.testCases,
      db,
    });

    const completedRun = await db.testRun.findFirst({
      where: { id: run.id, tenantId },
      include: {
        suite: { select: { id: true, name: true, targetType: true, category: true } },
        stepResults: { orderBy: [{ testCaseId: 'asc' }, { stepIndex: 'asc' }] },
      },
    });

    res.status(201).json(completedRun);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites/:suiteId/runs Error:', err);
    const status = err.message?.includes('restricted') || err.message?.includes('disabled') ? 400 : 500;
    res.status(status).json({ error: err.message || 'Failed to execute test run' });
  }
});

// Persist results from an In-App Live Browser Replay run
router.post('/suites/:suiteId/runs/in-app', requireApiScope('execute:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const userName = req.user?.email || 'Workspace User';
    const { suiteId } = req.params;
    const { environment, durationMs, outcomes } = req.body || {};

    const suite = await db.testSuite.findFirst({
      where: { id: suiteId, tenantId },
      include: { testCases: { select: { id: true } } },
    });
    if (!suite) {
      return res.status(404).json({ error: 'Test suite not found.' });
    }

    const targetEnv = environment || suite.environment || 'DEV';
    if (targetEnv === 'PROD' && !suite.prodSafe) {
      return res.status(403).json({
        error: 'Blocked by Production Safety Guard: mark this suite as "Safe for Production (Read-Only)" before running against PROD.',
      });
    }

    const validCaseIds = new Set(suite.testCases.map((tc) => tc.id));
    const stepList: any[] = Array.isArray(outcomes)
      ? outcomes.filter((o) => o && typeof o.testCaseId === 'string' && validCaseIds.has(o.testCaseId))
      : [];
    const run = await db.testRun.create({
      data: {
        tenantId,
        suiteId,
        environment: targetEnv,
        triggerSource: 'MANUAL',
        runnerMode: 'IN_APP',
        status: 'RUNNING',
        startedAt: new Date(Date.now() - (Number(durationMs) || 0)),
        durationMs: Number(durationMs) || 0,
        triggeredBy: userId || null,
        triggeredByName: userName,
      },
    });

    if (stepList.length > 0) {
      await db.testStepResult.createMany({
        data: stepList.map((o) => ({
          tenantId,
          runId: run.id,
          testCaseId: o.testCaseId,
          stepIndex: Number(o.stepIndex) || 0,
          stepTitle: maskSensitiveText(o.stepTitle),
          action: o.action || null,
          status: o.status || 'PASSED',
          expectedResult: maskSensitiveText(o.expectedResult),
          actualResult: maskSensitiveText(o.actualResult),
          errorMessage: maskSensitiveText(o.errorMessage),
          durationMs: Number(o.durationMs) || 0,
        })),
      });
    }

    await TestingService.recomputeRunSummary(db, tenantId, run.id);

    const savedRun = await db.testRun.findFirst({
      where: { id: run.id, tenantId },
      include: {
        suite: { select: { id: true, name: true, targetType: true, category: true } },
        stepResults: { orderBy: [{ testCaseId: 'asc' }, { stepIndex: 'asc' }] },
      },
    });

    res.status(201).json(savedRun);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /suites/:suiteId/runs/in-app Error:', err);
    res.status(500).json({ error: err.message || 'Failed to save in-app replay run' });
  }
});

// Evaluate Solution Deploy Gate status before environment promotion
router.get('/deploy-gates/:solutionId', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { solutionId } = req.params;
    const gateStatus = await TestingService.evaluateDeployGates(db, tenantId, solutionId);
    res.json(gateStatus);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /deploy-gates/:solutionId Error:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate deploy gates' });
  }
});

router.get('/runs/:id', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const run = await db.testRun.findFirst({
      where: { id, tenantId },
      include: {
        suite: { select: { id: true, name: true, targetType: true, category: true } },
        stepResults: { orderBy: [{ testCaseId: 'asc' }, { stepIndex: 'asc' }] },
        recordings: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!run) {
      return res.status(404).json({ error: 'Test run not found.' });
    }

    res.json(run);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /runs/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load test run' });
  }
});

router.patch('/runs/:runId/steps/:stepResultId', requireApiScope('execute:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { runId, stepResultId } = req.params;
    const { status, actualResult, errorMessage, screenshotUrl, videoOffsetMs, linkedDefectRecordId } = req.body || {};

    const existing = await db.testStepResult.findFirst({
      where: { id: stepResultId, runId, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Test step result not found.' });
    }

    const updatedStep = await db.testStepResult.update({
      where: { id: stepResultId },
      data: {
        ...(status !== undefined ? { status } : {}),
        ...(actualResult !== undefined ? { actualResult: maskSensitiveText(actualResult) } : {}),
        ...(errorMessage !== undefined ? { errorMessage: maskSensitiveText(errorMessage) } : {}),
        ...(screenshotUrl !== undefined ? { screenshotUrl } : {}),
        ...(videoOffsetMs !== undefined ? { videoOffsetMs: Number(videoOffsetMs) } : {}),
        ...(linkedDefectRecordId !== undefined ? { linkedDefectRecordId } : {}),
      },
    });

    const updatedRun = await TestingService.recomputeRunSummary(db, tenantId, runId);

    res.json({ stepResult: updatedStep, run: updatedRun });
  } catch (err: any) {
    console.error('[TestingRoutes] PATCH /runs/:runId/steps/:stepResultId Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update step result' });
  }
});

router.post('/runs/:runId/steps/:stepResultId/log-defect', requireApiScope('execute:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { runId, stepResultId } = req.params;
    const { moduleId, title, notes } = req.body || {};

    if (!moduleId || !String(moduleId).trim()) {
      return res.status(400).json({ error: 'Target moduleId is required to log a defect.' });
    }

    const [mod, stepResult] = await Promise.all([
      db.module.findFirst({ where: { id: String(moduleId), tenantId }, select: { id: true, name: true } }),
      db.testStepResult.findFirst({
        where: { id: stepResultId, runId, tenantId },
        include: {
          run: {
            select: {
              id: true,
              environment: true,
              suite: { select: { id: true, name: true } },
            },
          },
          testCase: { select: { key: true, title: true } },
        },
      }),
    ]);

    if (!mod) {
      return res.status(404).json({ error: 'Target module not found.' });
    }
    if (!stepResult) {
      return res.status(404).json({ error: 'Test step result not found.' });
    }

    const defectTitle =
      String(title || '').trim() ||
      `[${stepResult.testCase?.key || 'TEST'}] ${stepResult.stepTitle || stepResult.action || 'Failed test step'}`;

    const descriptionLines = [
      `Logged from Test Studio (${stepResult.run?.suite?.name || 'Test Suite'} · ${stepResult.run?.environment || 'DEV'})`,
      stepResult.testCase ? `Test Case: ${stepResult.testCase.key} — ${stepResult.testCase.title}` : null,
      `Failed Step #${stepResult.stepIndex + 1}: ${stepResult.stepTitle || stepResult.action || 'Step'}`,
      stepResult.expectedResult ? `Expected: ${stepResult.expectedResult}` : null,
      stepResult.actualResult ? `Actual: ${stepResult.actualResult}` : null,
      stepResult.errorMessage ? `Error: ${stepResult.errorMessage}` : null,
      notes ? `\nNotes:\n${String(notes).trim()}` : null,
    ].filter(Boolean);

    const record = await db.record.create({
      data: {
        tenantId,
        moduleId: mod.id,
        status: 'active',
        data: {
          title: defectTitle,
          name: defectTitle,
          description: descriptionLines.join('\n'),
          status: 'Open',
          priority: 'High',
          source: 'Test Studio',
          testRunId: runId,
          testStepResultId: stepResultId,
          testSuiteId: stepResult.run?.suite?.id || null,
        },
      },
    });

    const linkRef = `${mod.id}:${record.id}`;
    const updatedStep = await db.testStepResult.update({
      where: { id: stepResultId },
      data: { linkedDefectRecordId: linkRef },
    });

    res.status(201).json({
      record: { id: record.id, moduleId: mod.id, moduleName: mod.name, title: defectTitle },
      stepResult: updatedStep,
    });
  } catch (err: any) {
    console.error('[TestingRoutes] POST /runs/:runId/steps/:stepResultId/log-defect Error:', err);
    res.status(500).json({ error: err.message || 'Failed to log defect record' });
  }
});

router.post('/runs/:id/signoff', authorize('manage:settings'), requireApiScope('execute:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const userName = req.user?.email || 'Workspace Approver';
    const { id } = req.params;
    const { decision, notes } = req.body || {};

    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      return res.status(400).json({ error: 'decision must be APPROVED or REJECTED.' });
    }

    const existing = await db.testRun.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Test run not found.' });
    }

    const updated = await db.testRun.update({
      where: { id },
      data: {
        signOffStatus: decision,
        signedOffBy: userId || null,
        signedOffByName: userName,
        signedOffAt: new Date(),
        signOffNotes: notes ? String(notes).trim() : null,
      },
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /runs/:id/signoff Error:', err);
    res.status(500).json({ error: err.message || 'Failed to record UAT sign-off' });
  }
});

// =========================================================================
// AUTH PROFILES (ENCRYPTED AT REST, MASKED ON READ)
// =========================================================================
router.get('/auth-profiles', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;

    const profiles = await db.testAuthProfile.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        tenantId: true,
        name: true,
        description: true,
        targetType: true,
        authType: true,
        keyHint: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json(profiles);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /auth-profiles Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list auth profiles' });
  }
});

router.post('/auth-profiles', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const { name, description, targetType, authType, secretPayload } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Auth profile name is required.' });
    }
    if (!secretPayload) {
      return res.status(400).json({ error: 'secretPayload is required.' });
    }

    const created = await TestingService.createAuthProfile(db, tenantId, userId, {
      name,
      description,
      targetType,
      authType,
      secretPayload,
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /auth-profiles Error:', err);
    res.status(500).json({ error: err.message || 'Failed to create auth profile' });
  }
});

router.get('/auth-profiles/:id/impact', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const impact = await TestingService.getAuthProfileImpact(db, tenantId, req.params.id);
    res.json(impact);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /auth-profiles/:id/impact Error:', err);
    res.status(500).json({ error: err.message || 'Failed to inspect sign-in profile impact' });
  }
});

router.delete('/auth-profiles/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testAuthProfile.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Auth profile not found.' });
    }

    await db.testAuthProfile.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[TestingRoutes] DELETE /auth-profiles/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete auth profile' });
  }
});

// =========================================================================
// RECORDINGS REGISTRY (PHASE 3 RECORDER HOOKS)
// =========================================================================
router.get('/recordings', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { testCaseId, runId } = req.query as Record<string, string>;

    const recordings = await db.testRecording.findMany({
      where: {
        tenantId,
        ...(testCaseId ? { testCaseId } : {}),
        ...(runId ? { runId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json(recordings);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /recordings Error:', err);
    res.status(500).json({ error: err.message || 'Failed to list recordings' });
  }
});

router.post('/recordings', requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const userId = req.user?.id;
    const userName = req.user?.email || 'Workspace User';
    const {
      title,
      testCaseId,
      runId,
      targetType,
      targetUrl,
      mediaUrl,
      thumbnailUrl,
      mimeType,
      durationMs,
      fileSizeBytes,
      stepTimestamps,
      viewport,
      pinnedForCompliance,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Recording title is required.' });
    }

    const retentionDays = Number(process.env.TEST_RETENTION_DAYS) || 30;
    const expiresAt = pinnedForCompliance
      ? null
      : new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    const created = await db.testRecording.create({
      data: {
        tenantId,
        testCaseId: testCaseId || null,
        runId: runId || null,
        title: String(title).trim(),
        targetType: targetType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'AURORA_APP',
        targetUrl: targetUrl || null,
        mediaUrl: mediaUrl || null,
        thumbnailUrl: thumbnailUrl || null,
        mimeType: mimeType || 'video/webm',
        durationMs: durationMs ? Number(durationMs) : null,
        fileSizeBytes: fileSizeBytes ? Number(fileSizeBytes) : null,
        stepTimestamps: Array.isArray(stepTimestamps) ? stepTimestamps : [],
        viewport: viewport || null,
        pinnedForCompliance: Boolean(pinnedForCompliance),
        expiresAt,
        createdBy: userId || null,
        createdByName: userName,
      },
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('[TestingRoutes] POST /recordings Error:', err);
    res.status(500).json({ error: err.message || 'Failed to save recording' });
  }
});

// Upload raw WebM/MP4/PNG recording media (tenant-isolated, MIME & size validated)
router.post(
  '/recordings/:id/media',
  requireApiScope('write:testing'),
  express.raw({
    type: ['video/webm', 'video/mp4', 'image/png', 'image/webp'],
    limit: `${MAX_RECORDING_MB}mb`,
  }),
  async (req: TenantRequest, res) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const existing = await db.testRecording.findFirst({ where: { id, tenantId } });
      if (!existing) {
        return res.status(404).json({ error: 'Recording not found.' });
      }

      const rawContentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_RECORDING_MIMES.has(rawContentType)) {
        return res.status(400).json({ error: `Unsupported media type: ${rawContentType}` });
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Empty media payload.' });
      }
      if (buffer.length > MAX_RECORDING_MB * 1024 * 1024) {
        return res.status(413).json({ error: `Recording exceeds ${MAX_RECORDING_MB}MB limit.` });
      }

      const extMap: Record<string, string> = {
        'video/webm': 'webm',
        'video/mp4': 'mp4',
        'image/png': 'png',
        'image/webp': 'webp',
      };
      const ext = extMap[rawContentType] || 'webm';
      const safeTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const dir = path.join(process.cwd(), 'uploads', safeTenant, 'test-recordings');
      fs.mkdirSync(dir, { recursive: true });

      const filename = `rec_${id}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const fullPath = path.join(dir, filename);
      fs.writeFileSync(fullPath, buffer);

      const mediaUrl = `/api/testing/recordings/${id}/media`;
      const updated = await db.testRecording.update({
        where: { id },
        data: {
          mediaUrl,
          mimeType: rawContentType,
          fileSizeBytes: buffer.length,
          thumbnailUrl: filename, // internal filename reference for tenant-scoped streaming
        },
      });

      res.json(updated);
    } catch (err: any) {
      console.error('[TestingRoutes] POST /recordings/:id/media Error:', err);
      res.status(500).json({ error: err.message || 'Failed to upload recording media' });
    }
  }
);

// Stream tenant-isolated recording media
router.get('/recordings/:id/media', requireApiScope('read:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testRecording.findFirst({ where: { id, tenantId } });
    if (!existing || !existing.thumbnailUrl) {
      return res.status(404).json({ error: 'Recording media not found.' });
    }

    const safeTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeFile = path.basename(existing.thumbnailUrl);
    const fullPath = path.join(process.cwd(), 'uploads', safeTenant, 'test-recordings', safeFile);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Recording file not found on disk.' });
    }

    res.setHeader('Content-Type', existing.mimeType || 'video/webm');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    fs.createReadStream(fullPath).pipe(res);
  } catch (err: any) {
    console.error('[TestingRoutes] GET /recordings/:id/media Error:', err);
    res.status(500).json({ error: err.message || 'Failed to stream recording media' });
  }
});

router.patch('/recordings/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { pinnedForCompliance, title } = req.body || {};

    const existing = await db.testRecording.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Recording not found.' });
    }

    const retentionDays = Number(process.env.TEST_RETENTION_DAYS) || 30;
    const nextPinned = pinnedForCompliance !== undefined ? Boolean(pinnedForCompliance) : existing.pinnedForCompliance;

    const updated = await db.testRecording.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        pinnedForCompliance: nextPinned,
        expiresAt: nextPinned ? null : existing.expiresAt || new Date(Date.now() + retentionDays * 86400000),
      },
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[TestingRoutes] PATCH /recordings/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update recording' });
  }
});

router.delete('/recordings/:id', authorize('manage:settings'), requireApiScope('write:testing'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.testRecording.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Recording not found.' });
    }
    if (existing.pinnedForCompliance) {
      return res.status(409).json({
        error: 'This recording is pinned for compliance. Unpin it before deleting.',
      });
    }

    if (existing.thumbnailUrl) {
      const safeTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fullPath = path.join(process.cwd(), 'uploads', safeTenant, 'test-recordings', path.basename(existing.thumbnailUrl));
      if (fs.existsSync(fullPath)) {
        try { fs.unlinkSync(fullPath); } catch {}
      }
    }

    await db.testRecording.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[TestingRoutes] DELETE /recordings/:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete recording' });
  }
});

export default router;
