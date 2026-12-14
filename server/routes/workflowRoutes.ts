import { Router, Response } from 'express';
import crypto from 'crypto';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import {
  ensureTenantBuilderEntitiesMigrated,
  resolveModuleName,
  syncStandaloneToModuleConfig,
} from '../services/builderSyncService';
import { WorkflowEngine } from '../services/workflowEngine';
import { maskWorkflowNodeSecrets, preserveMaskedWorkflowSecrets } from '../lib/workflowSecurity';
import { emitTenantUpdate } from '../socket';

const router = Router();

const PLATFORM_MODULE_IDS = new Set([
  'people-organisations', 'pricing-catalog', 'inventory-manager', 'transactions',
  'global-lists', 'documents', 'service-desk', 'approvals', 'queues'
]);

async function validateTenantModuleId(db: any, tenantId: string, moduleId: string | null): Promise<boolean> {
  if (!moduleId) return true;
  if (PLATFORM_MODULE_IDS.has(moduleId)) return true;
  const mod = await db.module.findFirst({ where: { id: moduleId, tenantId }, select: { id: true } });
  return Boolean(mod);
}

// ============================================================================
// RUN OBSERVABILITY & HUMAN-IN-THE-LOOP CONTROL (mounted before /:id)
// ============================================================================

// GET /api/workflows/runs/:runId - Inspect a specific workflow run
router.get('/runs/:runId', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { runId } = req.params;

    const run = await db.workflowRun.findFirst({
      where: { id: runId, tenantId },
      include: { workflow: { select: { id: true, name: true, version: true } } }
    });
    if (!run) return res.status(404).json({ error: 'Workflow run not found' });
    res.json(run);
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET /runs/:runId Error:', err);
    res.status(500).json({ error: 'Failed to load workflow run' });
  }
});

// POST /api/workflows/runs/:runId/transition - Advance a run to a target stage
router.post('/runs/:runId/transition', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { runId } = req.params;
    const { targetNodeId, targetStage, comment } = req.body || {};

    const run = await db.workflowRun.findFirst({
      where: { id: runId, tenantId },
      include: { workflow: true }
    });
    if (!run || !run.workflow) return res.status(404).json({ error: 'Workflow run not found' });

    const wfNodes = (run.workflow.nodes as any[]) || [];
    const wfEdges = (run.workflow.edges as any[]) || [];
    const targetNode = wfNodes.find((n: any) => n.id === targetNodeId || n.name === targetStage);
    if (!targetNode) return res.status(400).json({ error: 'Target workflow step not found' });

    // Enforce workflowPolicies.allowedTransitions if configured on user
    const allowedTransitions = req.user?.effectivePolicies?.workflowPolicies?.allowedTransitions;
    if (Array.isArray(allowedTransitions) && allowedTransitions.length > 0 && !req.user?.isSuperAdmin) {
      if (!allowedTransitions.includes(targetNode.id) && !allowedTransitions.includes(targetNode.name)) {
        return res.status(403).json({ error: 'Forbidden: Your role is not permitted to perform this workflow transition' });
      }
    }

    const wfDef = { id: run.workflow.id, name: run.workflow.name, nodes: wfNodes, edges: wfEdges };
    const existingLogs = Array.isArray(run.stepLogs) ? [...run.stepLogs] : [];
    const prevState = {
      currentNodeId: targetNode.id,
      activeNodeIds: [targetNode.id],
      stepOutputs: (run.stepOutputs as Record<string, any>) || {},
      history: [
        ...existingLogs,
        {
          nodeId: targetNode.id,
          timestamp: new Date().toISOString(),
          action: 'API Transition',
          triggeredBy: req.user?.name || req.user?.email || 'API',
          overrideReason: comment || undefined
        }
      ]
    };

    const evaluated = await WorkflowEngine.evaluate(
      { ...(run.inputData as any), id: run.recordId || undefined, tenantId, moduleId: run.moduleId || undefined },
      wfDef,
      prevState
    );

    const nextStatus = evaluated.status || (targetNode.type === 'END' ? 'COMPLETED' : 'RUNNING');
    const updatedRun = await db.workflowRun.update({
      where: { id: run.id },
      data: {
        status: nextStatus,
        currentNodeId: evaluated.currentNodeId,
        activeNodeIds: evaluated.activeNodeIds || [evaluated.currentNodeId],
        stepLogs: evaluated.history as any,
        stepOutputs: (evaluated.stepOutputs || {}) as any,
        completedAt: nextStatus === 'COMPLETED' ? new Date() : null
      }
    });

    if (run.recordId) {
      const finalNode = wfNodes.find((n: any) => n.id === evaluated.currentNodeId);
      await db.record.updateMany({
        where: { id: run.recordId, tenantId },
        data: { workflowState: evaluated as any, ...(finalNode?.name ? { status: finalNode.name } : {}) }
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: run.recordId, moduleId: run.moduleId });
    }

    res.json(updatedRun);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /runs/:runId/transition Error:', err);
    res.status(500).json({ error: 'Failed to transition workflow run' });
  }
});

// POST /api/workflows/runs/:runId/resume - Resume a paused DELAY or APPROVAL run
router.post('/runs/:runId/resume', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { runId } = req.params;
    const { decision, comment, payload } = req.body || {};

    const run = await db.workflowRun.findFirst({
      where: { id: runId, tenantId },
      include: { workflow: true }
    });
    if (!run || !run.workflow) return res.status(404).json({ error: 'Workflow run not found' });

    const wfNodes = (run.workflow.nodes as any[]) || [];
    const wfEdges = (run.workflow.edges as any[]) || [];
    const wfDef = { id: run.workflow.id, name: run.workflow.name, nodes: wfNodes, edges: wfEdges };

    const outgoing = wfEdges.filter((e: any) => e.source === run.currentNodeId);
    let nextEdge = outgoing[0];
    if (decision && outgoing.length > 1) {
      const dLower = String(decision).toLowerCase();
      nextEdge = outgoing.find((e: any) =>
        String(e.label || e.actionButtonLabel || e.condition || '').toLowerCase().includes(dLower)
      ) || outgoing[0];
    }

    const nextNodeId = nextEdge?.target || run.currentNodeId;
    const mergedInput = { ...(run.inputData as any), ...(payload || {}), approvalDecision: decision || 'RESUMED' };
    const prevState = {
      currentNodeId: nextNodeId,
      activeNodeIds: nextNodeId ? [nextNodeId] : [],
      stepOutputs: (run.stepOutputs as Record<string, any>) || {},
      history: [
        ...(Array.isArray(run.stepLogs) ? run.stepLogs : []),
        {
          nodeId: nextNodeId,
          timestamp: new Date().toISOString(),
          action: decision ? `Resumed (${decision})` : 'Resumed',
          triggeredBy: req.user?.name || req.user?.email || 'API',
          overrideReason: comment || undefined
        }
      ]
    };

    const evaluated = await WorkflowEngine.evaluate(
      { ...mergedInput, id: run.recordId || undefined, tenantId, moduleId: run.moduleId || undefined },
      wfDef,
      prevState
    );

    const finalNode = wfNodes.find((n: any) => n.id === evaluated.currentNodeId);
    const nextStatus = evaluated.status || (finalNode?.type === 'END' ? 'COMPLETED' : 'RUNNING');

    const updatedRun = await db.workflowRun.update({
      where: { id: run.id },
      data: {
        status: nextStatus,
        currentNodeId: evaluated.currentNodeId,
        activeNodeIds: evaluated.activeNodeIds || [evaluated.currentNodeId],
        inputData: mergedInput as any,
        stepLogs: evaluated.history as any,
        stepOutputs: (evaluated.stepOutputs || {}) as any,
        completedAt: nextStatus === 'COMPLETED' ? new Date() : null
      }
    });

    if (run.recordId) {
      await db.record.updateMany({
        where: { id: run.recordId, tenantId },
        data: { workflowState: evaluated as any, ...(finalNode?.name ? { status: finalNode.name } : {}) }
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: run.recordId, moduleId: run.moduleId });
    }

    res.json(updatedRun);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /runs/:runId/resume Error:', err);
    res.status(500).json({ error: 'Failed to resume workflow run' });
  }
});

// POST /api/workflows/runs/:runId/cancel - Cancel an active workflow run
router.post('/runs/:runId/cancel', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { runId } = req.params;

    const run = await db.workflowRun.findFirst({ where: { id: runId, tenantId } });
    if (!run) return res.status(404).json({ error: 'Workflow run not found' });

    const updated = await db.workflowRun.update({
      where: { id: run.id },
      data: {
        status: 'CANCELLED',
        completedAt: new Date(),
        stepLogs: [
          ...(Array.isArray(run.stepLogs) ? run.stepLogs : []),
          {
            nodeId: run.currentNodeId || 'system',
            timestamp: new Date().toISOString(),
            action: 'Run Cancelled',
            triggeredBy: req.user?.name || req.user?.email || 'API'
          }
        ] as any
      }
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /runs/:runId/cancel Error:', err);
    res.status(500).json({ error: 'Failed to cancel workflow run' });
  }
});

// POST /api/workflows/runs/:runId/replay - Replay a historical run from its input or a failed step
router.post('/runs/:runId/replay', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { runId } = req.params;
    const { fromNodeId } = req.body || {};

    const originalRun = await db.workflowRun.findFirst({
      where: { id: runId, tenantId },
      include: { workflow: true }
    });
    if (!originalRun || !originalRun.workflow) return res.status(404).json({ error: 'Workflow run not found' });

    const wf = originalRun.workflow;
    const wfDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
    const startState = fromNodeId
      ? {
          currentNodeId: fromNodeId,
          activeNodeIds: [fromNodeId],
          stepOutputs: (originalRun.stepOutputs as Record<string, any>) || {},
          history: [{ nodeId: fromNodeId, timestamp: new Date().toISOString(), action: `Replayed from run ${originalRun.id}` }]
        }
      : undefined;

    const evaluated = await WorkflowEngine.evaluate(
      { ...(originalRun.inputData as any), id: originalRun.recordId || undefined, tenantId, moduleId: originalRun.moduleId || undefined },
      wfDef,
      startState
    );

    const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
    const nextStatus = evaluated.status || (finalNode?.type === 'END' ? 'COMPLETED' : 'RUNNING');

    const replayedRun = await db.workflowRun.create({
      data: {
        workflowId: wf.id,
        tenantId,
        workflowVersion: wf.version || 1,
        recordId: originalRun.recordId || null,
        moduleId: originalRun.moduleId || null,
        status: nextStatus,
        triggerSource: 'REPLAY',
        currentNodeId: evaluated.currentNodeId,
        activeNodeIds: (evaluated.activeNodeIds || [evaluated.currentNodeId]) as any,
        inputData: originalRun.inputData as any,
        stepLogs: evaluated.history as any,
        stepOutputs: (evaluated.stepOutputs || {}) as any,
        completedAt: nextStatus === 'COMPLETED' ? new Date() : null
      }
    });

    res.status(201).json(replayedRun);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /runs/:runId/replay Error:', err);
    res.status(500).json({ error: 'Failed to replay workflow run' });
  }
});

// ============================================================================
// WORKFLOW DEFINITION CRUD, LIFECYCLE, IMPACT & SIMULATION
// ============================================================================

// GET /api/workflows - List all workflows
router.get('/', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId } = req.query;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const where: any = { tenantId };
    if (moduleId) {
      where.moduleId = String(moduleId);
    }

    const workflows = await db.workflow.findMany({
      where,
      orderBy: { updatedAt: 'desc' }
    });

    // Respect workflowPolicies.allowedWorkflowIds if set
    const allowedWorkflowIds = req.user?.effectivePolicies?.workflowPolicies?.allowedWorkflowIds;
    const visibleWorkflows = (Array.isArray(allowedWorkflowIds) && allowedWorkflowIds.length > 0 && !req.user?.isSuperAdmin)
      ? workflows.filter((w: any) => allowedWorkflowIds.includes(w.id))
      : workflows;

    const enriched = visibleWorkflows.map((w: any) => ({
      ...w,
      nodes: maskWorkflowNodeSecrets(w.nodes as any[]),
      webhookSecret: w.webhookSecret ? '••••••••' : null,
      moduleName: resolveModuleName(w.moduleId, modulesMap),
    }));

    res.json(enriched);
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to load workflows' });
  }
});

// GET /api/workflows/:id - Get single workflow
router.get('/:id', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const workflow = await db.workflow.findFirst({
      where: { id, tenantId }
    });

    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    res.json({
      ...workflow,
      nodes: maskWorkflowNodeSecrets(workflow.nodes as any[]),
      webhookSecret: (workflow as any).webhookSecret ? '••••••••' : null,
      moduleName: resolveModuleName(workflow.moduleId, modulesMap),
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to load workflow' });
  }
});

// GET /api/workflows/:id/impact - Destructive action impact awareness
router.get('/:id/impact', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const workflow = await db.workflow.findFirst({ where: { id, tenantId } });
    if (!workflow) return res.status(404).json({ error: 'Workflow not found' });

    let activeRecordCount = 0;
    let moduleName: string | null = null;
    if (workflow.moduleId && !PLATFORM_MODULE_IDS.has(workflow.moduleId)) {
      const mod = await db.module.findFirst({ where: { id: workflow.moduleId, tenantId }, select: { name: true } });
      moduleName = mod?.name || null;
      activeRecordCount = await db.record.count({
        where: { tenantId, moduleId: workflow.moduleId, NOT: { workflowState: null } }
      }).catch(() => 0);
    }

    const activeRunCount = await db.workflowRun.count({
      where: { tenantId, workflowId: id, status: { in: ['RUNNING', 'WAITING', 'WAITING_APPROVAL'] } }
    }).catch(() => 0);

    res.json({
      workflowId: id,
      workflowName: workflow.name,
      linkedModuleId: workflow.moduleId,
      linkedModuleName: moduleName,
      activeRecordCount,
      activeRunCount,
      hasLiveImpact: Boolean(workflow.moduleId) || activeRecordCount > 0 || activeRunCount > 0
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET /:id/impact Error:', err);
    res.status(500).json({ error: 'Failed to check workflow impact' });
  }
});

// POST /api/workflows - Create workflow
router.post('/', authorize('manage:settings'), requireApiScope('write:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { name, description, moduleId, triggerType, nodes, edges, isGlobal, status } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Workflow name is required' });
    }

    const resolvedModuleId = moduleId || null;
    if (!(await validateTenantModuleId(db, tenantId, resolvedModuleId))) {
      return res.status(400).json({ error: 'Selected module does not belong to this workspace' });
    }

    const resolvedIsGlobal = isGlobal !== undefined ? Boolean(isGlobal) : !resolvedModuleId;
    const webhookSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`;

    const initialVersionSnapshot = {
      version: 1,
      nodes: nodes || [],
      edges: edges || [],
      notes: 'Initial version',
      publishedAt: new Date().toISOString(),
      publishedBy: req.user?.name || req.user?.email || 'Admin'
    };

    const workflow = await (db.workflow as any).create({
      data: {
        tenantId,
        name: name.trim(),
        description: description || '',
        moduleId: resolvedModuleId,
        triggerType: triggerType || 'RECORD_EVENT',
        nodes: nodes || [],
        edges: edges || [],
        isGlobal: resolvedIsGlobal,
        status: status || 'PUBLISHED',
        version: 1,
        versions: [initialVersionSnapshot],
        webhookSecret
      }
    });

    if (resolvedModuleId && !PLATFORM_MODULE_IDS.has(resolvedModuleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, resolvedModuleId);
    }

    res.status(201).json({
      ...workflow,
      nodes: maskWorkflowNodeSecrets(workflow.nodes as any[]),
      webhookSecret: '••••••••'
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST / Error:', err);
    res.status(500).json({ error: 'Failed to create workflow' });
  }
});

// PUT /api/workflows/:id - Update workflow
router.put('/:id', authorize('manage:settings'), requireApiScope('write:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { name, description, moduleId, triggerType, nodes, edges, isGlobal, status, versionNotes } = req.body;

    const existing = await db.workflow.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    const nextModuleId = moduleId !== undefined ? (moduleId || null) : existing.moduleId;
    if (!(await validateTenantModuleId(db, tenantId, nextModuleId))) {
      return res.status(400).json({ error: 'Selected module does not belong to this workspace' });
    }

    const nextIsGlobal = isGlobal !== undefined ? Boolean(isGlobal) : !nextModuleId;
    const mergedNodes = nodes !== undefined
      ? preserveMaskedWorkflowSecrets(nodes, (existing.nodes as any[]) || [])
      : existing.nodes;
    const nextEdges = edges !== undefined ? edges : existing.edges;
    const nextVersion = existing.version + 1;

    const existingVersions = Array.isArray((existing as any).versions) ? (existing as any).versions : [];
    const nextVersions = [
      ...existingVersions.slice(-19),
      {
        version: nextVersion,
        nodes: mergedNodes,
        edges: nextEdges,
        notes: versionNotes || `Saved v${nextVersion}`,
        publishedAt: new Date().toISOString(),
        publishedBy: req.user?.name || req.user?.email || 'Admin'
      }
    ];

    const updated = await (db.workflow as any).update({
      where: { id },
      data: {
        name: (name && typeof name === 'string' && name.trim()) ? name.trim() : existing.name,
        description: description !== undefined ? description : existing.description,
        moduleId: nextModuleId,
        triggerType: triggerType || existing.triggerType,
        nodes: mergedNodes,
        edges: nextEdges,
        isGlobal: nextIsGlobal,
        status: status || existing.status,
        version: nextVersion,
        versions: nextVersions
      }
    });

    if (existing.moduleId && existing.moduleId !== nextModuleId && !PLATFORM_MODULE_IDS.has(existing.moduleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }
    if (nextModuleId && !PLATFORM_MODULE_IDS.has(nextModuleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, nextModuleId);
    }

    res.json({
      ...updated,
      nodes: maskWorkflowNodeSecrets(updated.nodes as any[]),
      webhookSecret: updated.webhookSecret ? '••••••••' : null
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] PUT /:id Error:', err);
    res.status(500).json({ error: 'Failed to update workflow' });
  }
});

// POST /api/workflows/:id/publish - Publish version with optional in-flight migration policy
router.post('/:id/publish', authorize('manage:settings'), requireApiScope('write:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { notes, migrationPolicy = 'keep_existing' } = req.body || {};

    const existing = await db.workflow.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Workflow not found' });

    const nextVersion = (existing.version || 1) + 1;
    const existingVersions = Array.isArray(existing.versions) ? existing.versions : [];
    const snapshot = {
      version: nextVersion,
      nodes: existing.nodes || [],
      edges: existing.edges || [],
      notes: notes || `Published v${nextVersion}`,
      publishedAt: new Date().toISOString(),
      publishedBy: req.user?.name || req.user?.email || 'Admin'
    };

    const updated = await db.workflow.update({
      where: { id },
      data: {
        status: 'PUBLISHED',
        version: nextVersion,
        versions: [...existingVersions.slice(-19), snapshot]
      }
    });

    if (migrationPolicy === 'migrate_in_place') {
      await db.workflowRun.updateMany({
        where: { tenantId, workflowId: id, status: { in: ['RUNNING', 'WAITING', 'WAITING_APPROVAL'] } },
        data: { workflowVersion: nextVersion }
      }).catch(() => {});
    }

    if (existing.moduleId && !PLATFORM_MODULE_IDS.has(existing.moduleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }

    res.json({
      ...updated,
      migrationPolicy,
      nodes: maskWorkflowNodeSecrets(updated.nodes as any[]),
      webhookSecret: updated.webhookSecret ? '••••••••' : null
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /:id/publish Error:', err);
    res.status(500).json({ error: 'Failed to publish workflow' });
  }
});

// POST /api/workflows/:id/archive - Archive a workflow
router.post('/:id/archive', authorize('manage:settings'), requireApiScope('write:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.workflow.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Workflow not found' });

    const updated = await db.workflow.update({
      where: { id },
      data: { status: 'ARCHIVED' }
    });

    if (existing.moduleId && !PLATFORM_MODULE_IDS.has(existing.moduleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }

    res.json(updated);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /:id/archive Error:', err);
    res.status(500).json({ error: 'Failed to archive workflow' });
  }
});

// GET /api/workflows/:id/versions - List version snapshots
router.get('/:id/versions', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const wf = await db.workflow.findFirst({
      where: { id, tenantId },
      select: { id: true, name: true, version: true, status: true, versions: true }
    });
    if (!wf) return res.status(404).json({ error: 'Workflow not found' });

    res.json({
      workflowId: wf.id,
      currentVersion: wf.version,
      status: wf.status,
      versions: Array.isArray(wf.versions) ? wf.versions : []
    });
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET /:id/versions Error:', err);
    res.status(500).json({ error: 'Failed to load workflow versions' });
  }
});

// POST /api/workflows/:id/simulate - Safe server-side dry-run & isolated step tester
router.post('/:id/simulate', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { input = {}, nodes: draftNodes, edges: draftEdges, targetNodeId } = req.body || {};

    let wfDef: any = null;
    if (Array.isArray(draftNodes) && Array.isArray(draftEdges)) {
      wfDef = { id, name: req.body?.name || 'Draft Workflow', nodes: draftNodes, edges: draftEdges };
    } else {
      const wf = await db.workflow.findFirst({ where: { id, tenantId } });
      if (!wf) return res.status(404).json({ error: 'Workflow not found' });
      wfDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
    }

    let layout: any[] = [];
    if (req.body?.moduleId && !PLATFORM_MODULE_IDS.has(req.body.moduleId)) {
      const mod = await db.module.findFirst({ where: { id: req.body.moduleId, tenantId }, select: { layout: true } });
      if (mod?.layout) layout = mod.layout as any[];
    }

    const result = await WorkflowEngine.simulate(wfDef, input, layout, { tenantId, db, targetNodeId });
    res.json(result);
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /:id/simulate Error:', err);
    res.status(500).json({ error: 'Failed to simulate workflow' });
  }
});

// POST /api/workflows/:id/trigger - Execute a workflow on a record or payload & persist a WorkflowRun
router.post('/:id/trigger', requireApiScope('execute:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { recordId, input = {}, triggerSource = 'API' } = req.body || {};

    const wf = await db.workflow.findFirst({ where: { id, tenantId } });
    if (!wf) return res.status(404).json({ error: 'Workflow not found' });
    if (wf.status === 'ARCHIVED') return res.status(400).json({ error: 'Cannot trigger an archived workflow' });

    let recordContext: Record<string, any> = { ...input, tenantId, moduleId: wf.moduleId || undefined };
    let layout: any[] = [];

    if (recordId) {
      const rec = await db.record.findFirst({ where: { id: String(recordId), tenantId } });
      if (!rec) return res.status(404).json({ error: 'Target record not found in this workspace' });
      recordContext = {
        id: rec.id,
        tenantId: rec.tenantId,
        moduleId: rec.moduleId,
        status: rec.status,
        ...((rec.data as Record<string, any>) || {}),
        ...input
      };
      const mod = await db.module.findFirst({ where: { id: rec.moduleId, tenantId }, select: { layout: true } });
      if (mod?.layout) layout = mod.layout as any[];
    }

    const wfDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
    const evaluated = await WorkflowEngine.evaluate(recordContext, wfDef, undefined, layout);
    const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
    const runStatus = evaluated.status || (finalNode?.type === 'END' ? 'COMPLETED' : 'RUNNING');

    const run = await db.workflowRun.create({
      data: {
        workflowId: wf.id,
        tenantId,
        workflowVersion: wf.version || 1,
        recordId: recordId ? String(recordId) : null,
        moduleId: wf.moduleId || recordContext.moduleId || null,
        status: runStatus,
        triggerSource: String(triggerSource),
        currentNodeId: evaluated.currentNodeId,
        activeNodeIds: (evaluated.activeNodeIds || [evaluated.currentNodeId]) as any,
        inputData: input as any,
        stepLogs: evaluated.history as any,
        stepOutputs: (evaluated.stepOutputs || {}) as any,
        completedAt: runStatus === 'COMPLETED' ? new Date() : null
      }
    });

    if (recordId) {
      await db.record.updateMany({
        where: { id: String(recordId), tenantId },
        data: {
          workflowState: evaluated as any,
          ...(finalNode?.name ? { status: finalNode.name } : {})
        }
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: String(recordId), moduleId: recordContext.moduleId });
    }

    res.status(201).json({ runId: run.id, status: run.status, currentNodeId: run.currentNodeId, run });
  } catch (err: any) {
    console.error('[WorkflowsAPI] POST /:id/trigger Error:', err);
    res.status(500).json({ error: 'Failed to trigger workflow' });
  }
});

// GET /api/workflows/:id/runs - Paginated run history
router.get('/:id/runs', requireApiScope('read:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { status, limit = '25' } = req.query;

    const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 25));
    const where: any = { workflowId: id, tenantId };
    if (status) where.status = String(status);

    const runs = await db.workflowRun.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take
    }).catch(() => []);

    res.json(runs);
  } catch (err: any) {
    console.error('[WorkflowsAPI] GET /:id/runs Error:', err);
    res.status(500).json({ error: 'Failed to load workflow runs' });
  }
});

// DELETE /api/workflows/:id - Delete workflow
router.delete('/:id', authorize('manage:settings'), requireApiScope('write:workflows'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.workflow.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    await db.workflow.delete({
      where: { id }
    });

    if (existing.moduleId && !PLATFORM_MODULE_IDS.has(existing.moduleId)) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }

    res.json({ success: true, message: 'Workflow deleted' });
  } catch (err: any) {
    console.error('[WorkflowsAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete workflow' });
  }
});

export default router;
