import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { AutomationEngine } from '../services/automationEngine';
import { WorkflowEngine } from '../services/workflowEngine';
import { maskWorkflowNodeSecrets, preserveMaskedWorkflowSecrets } from '../lib/workflowSecurity';

const router = express.Router();
const MASK_MARKER = '••••••••';

function maskAutomationRecord(aut: any) {
  if (!aut) return aut;
  const maskedTriggers = Array.isArray(aut.triggers)
    ? aut.triggers.map((t: any) => {
        if (!t || typeof t !== 'object') return t;
        const next = { ...t };
        if (next.secret) next.secret = MASK_MARKER;
        if (next.config?.secret) next.config = { ...next.config, secret: MASK_MARKER };
        return next;
      })
    : aut.triggers;
  const maskedActions = Array.isArray(aut.actions) ? maskWorkflowNodeSecrets(aut.actions) : aut.actions;
  return { ...aut, triggers: maskedTriggers, actions: maskedActions };
}

function preserveAutomationSecrets(incomingTriggers: any[], existingTriggers: any[]) {
  if (!Array.isArray(incomingTriggers)) return incomingTriggers;
  return incomingTriggers.map((t, idx) => {
    const prev = Array.isArray(existingTriggers) ? existingTriggers[idx] : undefined;
    if (!t || typeof t !== 'object') return t;
    const next = { ...t };
    if (next.secret === MASK_MARKER && prev?.secret) next.secret = prev.secret;
    if (next.config?.secret === MASK_MARKER && prev?.config?.secret) {
      next.config = { ...next.config, secret: prev.config.secret };
    }
    return next;
  });
}

// ============================================================================
// STATIC ROUTES (Quarantine, Durable Job Queue, Run Inspection & Replay)
// Registered BEFORE /:id to prevent Express route shadowing
// ============================================================================

// GET all quarantined records
router.get('/quarantine', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const records = await db.quarantineRecord.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(records);
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /quarantine Error:', err);
    res.status(500).json({ error: 'Failed to load quarantined records' });
  }
});

// DELETE a quarantined record
router.delete('/quarantine/:id', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const existing = await db.quarantineRecord.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Quarantined record not found' });
    await db.quarantineRecord.delete({ where: { id: existing.id } });
    res.json({ success: true, message: 'Quarantined record deleted' });
  } catch (err: any) {
    console.error('[AutomationRoutes] DELETE /quarantine/:id Error:', err);
    res.status(500).json({ error: 'Failed to delete quarantined record' });
  }
});

// REJECT a quarantined record (marks REJECTED without deleting audit trail)
router.post('/quarantine/:id/reject', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const existing = await db.quarantineRecord.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Quarantined record not found' });
    const updated = await db.quarantineRecord.update({
      where: { id: existing.id },
      data: { status: 'REJECTED' }
    });
    res.json({ success: true, record: updated });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /quarantine/:id/reject Error:', err);
    res.status(500).json({ error: 'Failed to reject quarantined record' });
  }
});

// RELEASE a quarantined record (supports optional edited payload & double-release guard)
router.post('/quarantine/:id/release', authorize('manage:settings'), requireApiScope('execute:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const editedPayload = req.body?.payload;

    const qRecord: any = await db.quarantineRecord.findFirst({
      where: { id, tenantId }
    });

    if (!qRecord) {
      return res.status(404).json({ error: 'Quarantined record not found' });
    }
    if (qRecord.status === 'RELEASED') {
      return res.status(409).json({ error: 'This quarantined item has already been released.' });
    }

    const effectivePayload = (editedPayload && typeof editedPayload === 'object' ? editedPayload : qRecord.payload) || {};

    if (qRecord.sourceChannel === 'Webhook') {
      const automation = qRecord.automationId
        ? await db.automation.findFirst({ where: { id: qRecord.automationId, tenantId, isActive: true } })
        : await db.automation.findFirst({ where: { tenantId, name: qRecord.sourceName, isActive: true } });

      if (!automation) {
        return res.status(404).json({ error: 'Active target automation not found for webhook release' });
      }

      AutomationEngine.runPipeline(automation, null, effectivePayload as Record<string, any>, 'QUARANTINE_RELEASE', db).catch(err => {
        console.error('[AutomationRoutes] Failed to run released pipeline:', err);
      });
    } else {
      const triageModule = await db.module.findFirst({
        where: {
          tenantId,
          config: { path: ['isIntakeTriage'], equals: true }
        }
      });

      if (!triageModule) {
        return res.status(400).json({ error: 'Work Distribution module not active for this tenant' });
      }

      // 2. Format customer ref if configured
      let customerRef = undefined;
      const sourceModule = await db.module.findFirst({
        where: { tenantId, name: qRecord.sourceName }
      });

      if (sourceModule) {
        const origConfig = (sourceModule.config || {}) as any;
        const forms = origConfig.forms || [];
        const payloadObj = (qRecord.payload || {}) as any;
        const submittedFormId = payloadObj._formId || sourceModule.id;
        const form = forms.find((f: any) => f.id === submittedFormId);

        let prefix = undefined;
        let suffix = '';
        let nextNum = 10001;
        let isFormSpecific = false;

        if (form && form.settings && form.settings.customerRefPrefix) {
          prefix = form.settings.customerRefPrefix;
          suffix = form.settings.customerRefSuffix || '';
          nextNum = form.settings.customerRefNextNumber !== undefined ? Number(form.settings.customerRefNextNumber) : 10001;
          isFormSpecific = true;
        } else if (origConfig.customerRefPrefix) {
          prefix = origConfig.customerRefPrefix;
          suffix = origConfig.customerRefSuffix || '';
          nextNum = origConfig.customerRefNextNumber !== undefined ? Number(origConfig.customerRefNextNumber) : 10001;
        }

        if (prefix) {
          customerRef = `${prefix}-${nextNum}${suffix}`;

          if (isFormSpecific) {
            const updatedForms = forms.map((f: any) => {
              if (f.id === submittedFormId) {
                return {
                  ...f,
                  settings: {
                    ...(f.settings || {}),
                    customerRefNextNumber: nextNum + 1
                  }
                };
              }
              return f;
            });

            await db.module.update({
              where: { id: sourceModule.id },
              data: {
                config: {
                  ...origConfig,
                  forms: updatedForms
                }
              }
            });
          } else {
            await db.module.update({
              where: { id: sourceModule.id },
              data: {
                config: {
                  ...origConfig,
                  customerRefNextNumber: nextNum + 1
                }
              }
            });
          }
        }
      }

      const submissionData = {
        ...(qRecord.payload as any || {}),
        _originalModuleId: sourceModule?.id || triageModule.id,
        _submissionSource: 'Public Form',
        _releasedFromQuarantine: true,
        ...(customerRef ? { _customerRef: customerRef } : {})
      };

      // 3. Create normal triage queue record
      await db.record.create({
        data: {
          tenantId,
          moduleId: triageModule.id,
          status: 'New',
          data: submissionData
        }
      });
    }

    // Update status of the quarantine record
    await db.quarantineRecord.update({
      where: { id: qRecord.id },
      data: {
        status: 'RELEASED',
        ...(editedPayload && typeof editedPayload === 'object' ? { payload: editedPayload } : {})
      }
    });

    res.json({ success: true, message: 'Record successfully released to queue' });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /quarantine/:id/release Error:', err);
    res.status(500).json({ error: 'Failed to release quarantined record' });
  }
});

// GET all automations for the tenant (and optionally module-specific)
router.get('/', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const moduleId = req.query.moduleId as string;
    const tenantId = req.tenantId!;

    const whereClause: any = { tenantId };
    if (moduleId) {
      try {
        const targetMod = await db.module.findFirst({
          where: {
            tenantId,
            OR: [
              { id: moduleId },
              { name: { equals: moduleId, mode: 'insensitive' } }
            ]
          }
        });

        if (targetMod) {
          whereClause.OR = [
            { moduleId: targetMod.id },
            { moduleId: targetMod.name },
            { moduleId: moduleId }
          ];
        } else {
          whereClause.moduleId = moduleId;
        }
      } catch (modErr) {
        console.warn('[AutomationRoutes] Target module resolution fallback to moduleId:', modErr);
        whereClause.moduleId = moduleId;
      }
    }

    const automations = await db.automation.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' }
    });

    res.json(automations.map(maskAutomationRecord));
  } catch (err: any) {
    console.error('[AutomationRoutes] GET / Error:', err);
    res.status(500).json({ error: 'Failed to load automations' });
  }
});

// GET /queue - Fetch all queued and dead-letter jobs (registered before /:id)
router.get('/queue', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const wsSettings = (tenant?.workspaceSettings as any) || {};
    const queue = Array.isArray(wsSettings.durableJobQueue) ? wsSettings.durableJobQueue : [];
    res.json(queue);
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /queue Error:', err);
    res.status(500).json({ error: 'Failed to load job queue' });
  }
});

// POST /queue/enqueue - Enqueue a durable delayed job (strictly bound to req.tenantId)
router.post('/queue/enqueue', authorize('manage:settings'), requireApiScope('execute:automations'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { DurableJobQueue } = await import('../services/durableJobQueue');
    const { tenantId: _ignoredTenantId, ...safeBody } = req.body || {};
    const job = await DurableJobQueue.enqueue({
      ...safeBody,
      tenantId
    });
    res.status(201).json(job);
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /queue/enqueue Error:', err);
    res.status(500).json({ error: 'Failed to enqueue job' });
  }
});

// POST /queue/:id/replay - Replay dead-letter job
router.post('/queue/:id/replay', authorize('manage:settings'), requireApiScope('execute:automations'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const { id } = req.params;

    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const wsSettings = (tenant?.workspaceSettings as any) || {};
    const queue = Array.isArray(wsSettings.durableJobQueue) ? wsSettings.durableJobQueue : [];

    const updatedQueue = queue.map((job: any) => {
      if (job.id === id) {
        return {
          ...job,
          ...(req.body?.payload ? { payload: req.body.payload } : {}),
          status: 'PENDING',
          retryCount: 0,
          runAt: new Date().toISOString(),
          lastError: undefined
        };
      }
      return job;
    });

    await db.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: { ...wsSettings, durableJobQueue: updatedQueue } }
    });

    res.json({ success: true, message: `Job ${id} re-enqueued for immediate execution` });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /queue/:id/replay Error:', err);
    res.status(500).json({ error: 'Failed to replay job' });
  }
});

// DELETE /queue/:id - Cancel/Delete queued job
router.delete('/queue/:id', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const { id } = req.params;
    const tenant = await db.tenant.findUnique({ where: { id: tenantId }, select: { workspaceSettings: true } });
    const wsSettings = (tenant?.workspaceSettings as any) || {};
    const queue = Array.isArray(wsSettings.durableJobQueue) ? wsSettings.durableJobQueue : [];
    const updatedQueue = queue.filter((job: any) => job.id !== id);
    await db.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: { ...wsSettings, durableJobQueue: updatedQueue } }
    });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[AutomationRoutes] DELETE /queue/:id Error:', err);
    res.status(500).json({ error: 'Failed to delete job' });
  }
});

// GET /runs/:runId - Inspect single automation run
router.get('/runs/:runId', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { runId } = req.params;
    const run = await db.automationRun.findFirst({
      where: { id: runId, tenantId },
      include: { automation: { select: { id: true, name: true, version: true } } }
    });
    if (!run) return res.status(404).json({ error: 'Automation run not found' });
    res.json(run);
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /runs/:runId Error:', err);
    res.status(500).json({ error: 'Failed to load automation run' });
  }
});

// POST /runs/:runId/replay - Replay a historical run with optional edited inputData
router.post('/runs/:runId/replay', authorize('manage:settings'), requireApiScope('execute:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { runId } = req.params;
    const run = await db.automationRun.findFirst({
      where: { id: runId, tenantId },
      include: { automation: true }
    });
    if (!run || !run.automation) return res.status(404).json({ error: 'Automation run not found' });

    const replayInputs = (req.body?.inputData && typeof req.body.inputData === 'object')
      ? req.body.inputData
      : ((run.inputData as Record<string, any>) || {});

    let targetRecord: any = null;
    if (run.targetRecordId) {
      targetRecord = await db.record.findFirst({ where: { id: run.targetRecordId, tenantId } });
    }

    const result = await AutomationEngine.runPipeline(run.automation, targetRecord, replayInputs, 'REPLAY', db);
    res.status(201).json({ success: true, result });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /runs/:runId/replay Error:', err);
    res.status(500).json({ error: 'Failed to replay automation run' });
  }
});

// GET specific automation details
router.get('/:id', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const automation = await db.automation.findFirst({
      where: { id, tenantId }
    });

    if (!automation) {
      return res.status(404).json({ error: 'Automation not found' });
    }

    res.json(maskAutomationRecord(automation));
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to load automation' });
  }
});

// GET /:id/impact - Destructive action impact awareness
router.get('/:id/impact', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const automation = await db.automation.findFirst({ where: { id, tenantId } });
    if (!automation) return res.status(404).json({ error: 'Automation not found' });

    const recentRuns = await db.automationRun.count({
      where: { automationId: id, tenantId }
    }).catch(() => 0);

    const workflows = await db.workflow.findMany({ where: { tenantId }, select: { id: true, name: true, nodes: true } }).catch(() => []);
    const referencingWorkflows = workflows.filter((w: any) =>
      Array.isArray(w.nodes) && w.nodes.some((n: any) => n?.config?.automationId === id)
    );

    res.json({
      automationId: id,
      automationName: automation.name,
      recentRunCount: recentRuns,
      referencingWorkflows: referencingWorkflows.map((w: any) => ({ id: w.id, name: w.name })),
      hasLiveImpact: referencingWorkflows.length > 0 || recentRuns > 0
    });
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /:id/impact Error:', err);
    res.status(500).json({ error: 'Failed to inspect automation impact' });
  }
});

// POST /:id/simulate - Safe server-side dry-run for any automation
router.post('/:id/simulate', requireApiScope('execute:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { input = {}, automation: draftAutomation } = req.body || {};

    let targetAutomation = draftAutomation;
    if (!targetAutomation) {
      targetAutomation = await db.automation.findFirst({ where: { id, tenantId } });
    }
    if (!targetAutomation) return res.status(404).json({ error: 'Automation not found' });

    const result = await AutomationEngine.simulate(targetAutomation, input, db, tenantId);
    res.json(result);
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /:id/simulate Error:', err);
    res.status(500).json({ error: 'Failed to simulate automation' });
  }
});

// POST /:id/publish - Snapshot version and publish automation
router.post('/:id/publish', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { notes } = req.body || {};

    const existing = await db.automation.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Automation not found' });

    const nextVersion = (existing.version || 1) + 1;
    const existingVersions = Array.isArray(existing.versions) ? existing.versions : [];
    const snapshot = {
      version: nextVersion,
      triggers: existing.triggers || [],
      conditions: existing.conditions || null,
      actions: existing.actions || [],
      notes: notes || `Published v${nextVersion}`,
      publishedAt: new Date().toISOString(),
      publishedBy: req.user?.name || req.user?.email || 'Admin'
    };

    const updated = await db.automation.update({
      where: { id: existing.id },
      data: {
        status: 'PUBLISHED',
        isActive: true,
        version: nextVersion,
        versions: [...existingVersions.slice(-19), snapshot]
      }
    });

    res.json(maskAutomationRecord(updated));
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /:id/publish Error:', err);
    res.status(500).json({ error: 'Failed to publish automation' });
  }
});

// CREATE automation
router.post('/', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { name, description, moduleId, inputs, actions, triggers, isActive, conditions, slaConfig } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Automation name is required' });
    }

    const automation = await db.automation.create({
      data: {
        tenantId,
        name: name.trim(),
        description: description || null,
        moduleId: moduleId || null,
        inputs: inputs || {},
        actions: actions || [],
        triggers: triggers || [],
        isActive: isActive !== undefined ? Boolean(isActive) : true,
        conditions: conditions || null,
        slaConfig: slaConfig || undefined,
        version: 1,
        versions: [{
          version: 1,
          triggers: triggers || [],
          conditions: conditions || null,
          actions: actions || [],
          notes: 'Initial version',
          publishedAt: new Date().toISOString(),
          publishedBy: req.user?.name || req.user?.email || 'Admin'
        }]
      }
    });

    res.status(201).json(maskAutomationRecord(automation));
  } catch (err: any) {
    console.error('[AutomationRoutes] POST / Error:', err);
    res.status(500).json({ error: 'Failed to create automation' });
  }
});

// UPDATE automation
router.put('/:id', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { name, description, moduleId, inputs, actions, triggers, isActive, conditions, status, slaConfig } = req.body;

    const existing = await db.automation.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Automation not found' });

    const mergedTriggers = triggers !== undefined
      ? preserveAutomationSecrets(triggers, (existing.triggers as any[]) || [])
      : existing.triggers;
    const mergedActions = actions !== undefined
      ? preserveMaskedWorkflowSecrets(actions, (existing.actions as any[]) || [])
      : existing.actions;

    const automation = await db.automation.update({
      where: { id: existing.id },
      data: {
        name: (name && typeof name === 'string' && name.trim()) ? name.trim() : existing.name,
        description: description !== undefined ? description : existing.description,
        moduleId: moduleId !== undefined ? (moduleId || null) : existing.moduleId,
        inputs: inputs !== undefined ? inputs : existing.inputs,
        actions: mergedActions,
        triggers: mergedTriggers,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        conditions: conditions !== undefined ? conditions : existing.conditions,
        status: status !== undefined ? status : existing.status,
        slaConfig: slaConfig !== undefined ? slaConfig : existing.slaConfig,
      }
    });

    res.json(maskAutomationRecord(automation));
  } catch (err: any) {
    console.error('[AutomationRoutes] PUT /:id Error:', err);
    res.status(500).json({ error: 'Failed to update automation' });
  }
});

// DELETE automation
router.delete('/:id', authorize('manage:settings'), requireApiScope('write:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.automation.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Automation not found' });

    await db.automation.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[AutomationRoutes] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete automation' });
  }
});

// GET run logs for automation
router.get('/:id/runs', requireApiScope('read:automations'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const runs = await db.automationRun.findMany({
      where: { automationId: id, tenantId },
      orderBy: { startedAt: 'desc' },
      take: 50 // Limit to last 50 runs for performance
    });

    res.json(runs);
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /:id/runs Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// TRIGGER automation manually (for QUICK_ACTION / Button click)
router.post('/:id/trigger', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const { recordId, inputs } = req.body;

    const automation = await db.automation.findUnique({
      where: { id }
    });

    if (!automation) {
      return res.status(404).json({ error: 'Automation not found' });
    }

    if (!automation.isActive) {
      return res.status(400).json({ error: 'Automation is inactive' });
    }

    let record = null;
    if (recordId) {
      record = await db.record.findUnique({
        where: { id: recordId }
      });
      if (!record) {
        return res.status(404).json({ error: `Record ${recordId} not found` });
      }
    }

    console.log(`[AutomationRoutes] Triggering automation "${automation.name}" manually via trigger source QUICK_ACTION`);

    // Run pipeline asynchronously to prevent UI block
    AutomationEngine.runPipeline(automation, record, inputs || {}, 'QUICK_ACTION', db)
      .catch((err) => {
        console.error(`[AutomationRoutes] Asynchronous manual trigger failed for ${automation.id}:`, err);
      });

    res.json({ success: true, message: 'Automation triggered successfully' });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /:id/trigger Error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/run-triage', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;

    // 1. Find the triage/intake module for this tenant
    const triageModule = await db.module.findFirst({
      where: {
        tenantId,
        config: { path: ['isIntakeTriage'], equals: true }
      }
    });

    if (!triageModule) {
      return res.status(404).json({ error: 'Central Triage module not enabled for this tenant' });
    }

    // 2. Fetch all active automations (rules) for this triage module
    const automations = await db.automation.findMany({
      where: {
        tenantId,
        moduleId: triageModule.id,
        isActive: true
      }
    });

    if (automations.length === 0) {
      return res.json({ success: true, processedCount: 0, message: 'No active triage rules configured' });
    }

    // 3. Retrieve all pending records in this module
    const pendingRecords = await db.record.findMany({
      where: {
        moduleId: triageModule.id,
        tenantId,
        status: { in: ['New', 'new', 'active', 'Pending', 'pending'] }
      }
    });

    if (pendingRecords.length === 0) {
      return res.json({ success: true, processedCount: 0, message: 'No pending records in the triage queue' });
    }

    console.log(`[AutomationRoutes] Manual run: processing ${pendingRecords.length} records across ${automations.length} rules`);

    let processedCount = 0;
    // 4. Run matching automations for each record sequentially (to prevent DB race conditions on assignee load-balancing)
    for (const record of pendingRecords) {
      const recordData = { id: record.id, ...(record.data as any || {}) };
      
      for (const automation of automations) {
        // Filter by source formId if specified in trigger
        const trigger = automation.triggers?.[0] as any;
        if (trigger && trigger.formId && trigger.formId !== 'public_form') {
          const recordOriginalModuleId = record.data && (record.data as any)._originalModuleId;
          const recordFormId = record.data && (record.data as any)._formId;
          if (recordOriginalModuleId !== trigger.formId && recordFormId !== trigger.formId) {
            continue;
          }
        }

        // Evaluate conditions on the record
        const isMatched = WorkflowEngine.evaluateCondition(
          recordData,
          automation.conditions,
          null
        );

        if (isMatched) {
          console.log(`[AutomationRoutes] Manual run matched rule "${automation.name}" for record ${record.id}`);
          await AutomationEngine.runPipeline(automation, record, {}, 'MANUAL_RUN', db);
          processedCount++;
          // Break so we don't route the same record multiple times if multiple rules match
          break;
        }
      }
    }

    res.json({
      success: true,
      processedCount,
      message: `Queue processed successfully. Routed ${processedCount} records.`
    });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /run-triage Error:', err);
    res.status(500).json({ error: 'Failed to process triage queue' });
  }
});

// POST /simulate - Dry-run rule matching simulator
router.post('/simulate', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { payload, rules } = req.body;

    if (!payload) {
      return res.status(400).json({ error: 'Payload is required for simulation' });
    }

    let automationsToRun = rules;
    if (!automationsToRun) {
      const triageModule = await db.module.findFirst({
        where: {
          tenantId,
          config: { path: ['isIntakeTriage'], equals: true }
        }
      });
      if (triageModule) {
        automationsToRun = await db.automation.findMany({
          where: {
            tenantId,
            moduleId: triageModule.id,
            isActive: true
          }
        });
      } else {
        automationsToRun = [];
      }
    }

    const { WorkflowEngine } = await import('../services/workflowEngine');
    const simulationLogs: any[] = [];
    let matchedRuleId = null;
    let mappedData = null;
    let targetModuleId = null;

    const recordData = { id: 'sim-record-id', ...payload };

    for (const automation of automationsToRun) {
      const trigger = automation.triggers?.[0] as any;
      let formFilterMatch = true;
      if (trigger && trigger.formId && trigger.formId !== 'public_form') {
        const payloadOriginalModuleId = payload._originalModuleId;
        const payloadFormId = payload._formId;
        if (payloadOriginalModuleId !== trigger.formId && payloadFormId !== trigger.formId) {
          formFilterMatch = false;
        }
      }

      if (!formFilterMatch) {
        simulationLogs.push({
          ruleId: automation.id,
          name: automation.name,
          matched: false,
          reason: `Skipped: Trigger form mismatch (expected ${trigger.formId})`
        });
        continue;
      }

      const isMatched = WorkflowEngine.evaluateCondition(
        recordData,
        automation.conditions,
        null
      );

      simulationLogs.push({
        ruleId: automation.id,
        name: automation.name,
        matched: isMatched,
        reason: isMatched ? 'Condition matched successfully' : 'Condition did not match'
      });

      if (isMatched) {
        matchedRuleId = automation.id;
        
        const routeAction = (automation.actions as any[])?.find((a: any) => a.type === 'ROUTE_TO_MODULE');
        if (routeAction) {
          targetModuleId = routeAction.config?.targetModuleId;
          const fieldMapping = routeAction.config?.fieldMapping || {};
          const simulatedMappedData: Record<string, any> = {};

          for (const [targetKey, sourceExpr] of Object.entries(fieldMapping)) {
            if (typeof sourceExpr === 'string' && sourceExpr.startsWith('{{') && sourceExpr.endsWith('}}')) {
              const path = sourceExpr.replace(/[{}]/g, '').trim();
              const parts = path.split('.');
              let current: any = recordData;
              for (const part of parts) {
                if (part === 'trigger' || part === 'record') continue;
                if (current === null || current === undefined) break;
                current = current[part];
              }
              simulatedMappedData[targetKey] = current !== undefined ? current : '';
            } else {
              simulatedMappedData[targetKey] = sourceExpr;
            }
          }
          mappedData = simulatedMappedData;
        }
        break;
      }
    }

    res.json({
      success: true,
      simulationLogs,
      matchedRuleId,
      targetModuleId,
      mappedData
    });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /simulate Error:', err);
    res.status(500).json({ error: err.message || 'Simulation failed' });
  }
});

// POST /rules/:id/publish - Promote DRAFT rule to PUBLISHED
router.post('/rules/:id/publish', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;

    const draftRule = await db.automation.findUnique({
      where: { id }
    });

    if (!draftRule) {
      return res.status(404).json({ error: 'Rule not found' });
    }

    if (draftRule.parentRuleId) {
      await db.automation.updateMany({
        where: {
          parentRuleId: draftRule.parentRuleId,
          isActive: true
        },
        data: {
          isActive: false,
          status: 'ARCHIVED'
        }
      });
    }

    const publishedRule = await db.automation.update({
      where: { id },
      data: {
        isActive: true,
        status: 'PUBLISHED'
      }
    });

    res.json({ success: true, rule: publishedRule });
  } catch (err: any) {
    console.error('[AutomationRoutes] POST /rules/:id/publish Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /runs/record/:recordId - Fetch runs for a specific record
router.get('/runs/record/:recordId', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { recordId } = req.params;

    const runs = await db.automationRun.findMany({
      where: {
        OR: [
          { targetRecordId: recordId },
          {
            inputData: {
              path: ['triggerRecordId'],
              equals: recordId
            }
          }
        ]
      },
      orderBy: { startedAt: 'desc' }
    });

    res.json(runs);
  } catch (err: any) {
    console.error('[AutomationRoutes] GET /runs/record/:recordId Error:', err);
    res.status(500).json({ error: 'Failed to load record runs' });
  }
});

export default router;
