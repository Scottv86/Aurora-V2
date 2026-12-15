import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import {
  runAgentExecution,
  assertSafeOutboundUrl,
  maskSensitiveBlueprintSecrets,
  discoverMcpTools,
  runAgentEvalSuite,
} from '../services/agentRunnerService';

const router = Router();

function formatAgentRecord(agent: any, member?: any) {
  const cfg = (agent.config && typeof agent.config === 'object' ? agent.config : {}) as any;
  const status = cfg.status || (member?.status === 'Active' ? 'ACTIVE' : 'DRAFT');
  return maskSensitiveBlueprintSecrets({
    ...cfg,
    id: agent.id,
    name: agent.name || cfg.name || 'Untitled Agent',
    roleTitle: cfg.roleTitle || member?.roleId || 'Operations Assistant',
    description: cfg.description || '',
    status,
    version: cfg.version || 'v1.0.0',
    updatedAt: cfg.updatedAt || agent.createdAt?.toISOString?.() || new Date().toISOString(),
    modelConfig: {
      model: cfg.modelConfig?.model || agent.modelType || 'gemini-2.5-flash',
      temperature: cfg.modelConfig?.temperature ?? 0.2,
      topP: cfg.modelConfig?.topP ?? 0.95,
      maxOutputTokens: cfg.modelConfig?.maxOutputTokens ?? 2048,
      systemPersona: cfg.modelConfig?.systemPersona || 'Clear, accurate, and helpful.',
    },
    systemInstructions: cfg.systemInstructions || '',
    fewShotExamples: Array.isArray(cfg.fewShotExamples) ? cfg.fewShotExamples : [],
    knowledgeSources: Array.isArray(cfg.knowledgeSources) ? cfg.knowledgeSources : [],
    tools: Array.isArray(cfg.tools) ? cfg.tools : [],
    guardrails: {
      confidenceThreshold: cfg.guardrails?.confidenceThreshold ?? 0.85,
      requireHumanApproval: cfg.guardrails?.requireHumanApproval ?? true,
      routeToApprovalsHub: cfg.guardrails?.routeToApprovalsHub ?? true,
      approvalThresholdAmount: cfg.guardrails?.approvalThresholdAmount ?? 500,
      readOnlyMode: cfg.guardrails?.readOnlyMode ?? false,
      maxTokensPerExecution: cfg.guardrails?.maxTokensPerExecution ?? 4096,
      allowedDomains: Array.isArray(cfg.guardrails?.allowedDomains) ? cfg.guardrails.allowedDomains : [],
      sensitiveDataFilter: cfg.guardrails?.sensitiveDataFilter ?? true,
      ...(cfg.guardrails?.validationRulesetId ? { validationRulesetId: cfg.guardrails.validationRulesetId } : {}),
    },
    topics: Array.isArray(cfg.topics) ? cfg.topics : [],
    evalSuite: Array.isArray(cfg.evalSuite) ? cfg.evalSuite : [],
    lastEvalSummary: cfg.lastEvalSummary || undefined,
    channels: cfg.channels || {
      portalWidget: { enabled: false, title: agent.name || 'AI Assistant', welcomeMessage: 'Hi! How can I help you today?', allowedOrigins: [] },
      inboxAutoReply: { enabled: false, autoSendAboveConfidence: 0.92 },
      apiAccess: { enabled: true },
    },
    workforceMapping: {
      assignedMemberId: member?.id || cfg.workforceMapping?.assignedMemberId,
      teamId: member?.teamId || cfg.workforceMapping?.teamId,
      teamName: member?.team?.name || cfg.workforceMapping?.teamName || '',
      role: member?.roleId || cfg.workforceMapping?.role || 'Standard Agent',
      licenceType: member?.licenceType || cfg.workforceMapping?.licenceType || 'AI Agent Seat',
    },
    queueAutoPilot: cfg.queueAutoPilot || {
      enabled: false,
      autoProcessNewItems: true,
      pollingIntervalMinutes: 5,
      autoResolveConfidenceThreshold: 0.9,
    },
    memory: cfg.memory || {
      enabled: false,
      memoryType: 'FULL_HYBRID',
      retentionDays: 90,
      autoExtractEntities: true,
      maxMemoriesInjected: 5,
      entries: [],
    },
    analytics: cfg.analytics || {
      totalExecutions: 0,
      successRate: 0,
      avgLatencyMs: 0,
      totalTokens: 0,
      hitlEscalationsCount: 0,
      recentRunLogs: [],
    },
  });
}

async function syncSyntheticMember(db: any, tenantId: string, agent: any, blueprint: any) {
  const status = String(blueprint.status || 'DRAFT').toUpperCase();
  const existing = await db.tenantMember.findFirst({
    where: { tenantId, agentId: agent.id },
  });

  if (status === 'ACTIVE') {
    const nameParts = String(agent.name || 'AI Agent').trim().split(/\s+/);
    const firstName = nameParts[0] || 'AI';
    const familyName = nameParts.slice(1).join(' ') || 'Agent';
    const roleId = blueprint.workforceMapping?.role || blueprint.roleTitle || 'Standard Agent';
    const teamId = blueprint.workforceMapping?.teamId || null;
    const licenceType = blueprint.workforceMapping?.licenceType || 'AI Agent Seat';

    if (existing) {
      return db.tenantMember.update({
        where: { id: existing.id },
        data: {
          firstName,
          familyName,
          roleId,
          teamId,
          status: 'Active',
          licenceType,
          avatarUrl: blueprint.avatarUrl || existing.avatarUrl || null,
        },
        include: { team: true },
      });
    }
    return db.tenantMember.create({
      data: {
        tenantId,
        agentId: agent.id,
        firstName,
        familyName,
        roleId,
        teamId,
        status: 'Active',
        isSynthetic: true,
        licenceType,
        avatarUrl: blueprint.avatarUrl || null,
      },
      include: { team: true },
    });
  }

  if (existing) {
    return db.tenantMember.update({
      where: { id: existing.id },
      data: { status: status === 'ARCHIVED' ? 'Inactive' : 'Draft' },
      include: { team: true },
    });
  }
  return null;
}

async function computeAgentDependencies(db: any, tenantId: string, agentId: string, agentName: string) {
  const dependencies: { type: string; id: string; name: string; detail?: string }[] = [];

  try {
    const workflows = await db.workflow.findMany({
      where: { tenantId },
      select: { id: true, name: true, nodes: true, edges: true },
    });
    for (const wf of workflows) {
      const serialized = JSON.stringify({ nodes: wf.nodes, edges: wf.edges });
      if (serialized.includes(agentId)) {
        dependencies.push({ type: 'Workflow', id: wf.id, name: wf.name, detail: 'Referenced in workflow step' });
      }
    }
  } catch {}

  try {
    if (db.automation) {
      const automations = await db.automation.findMany({
        where: { tenantId },
        select: { id: true, name: true, actions: true },
      });
      for (const auto of automations) {
        if (JSON.stringify(auto.actions || []).includes(agentId)) {
          dependencies.push({ type: 'Automation', id: auto.id, name: auto.name, detail: 'Invoked by automation action' });
        }
      }
    }
  } catch {}

  try {
    const otherAgents = await db.agent.findMany({
      where: { tenantId, NOT: { id: agentId } },
      select: { id: true, name: true, config: true },
    });
    for (const other of otherAgents) {
      if (JSON.stringify(other.config || {}).includes(agentId)) {
        dependencies.push({ type: 'Agent', id: other.id, name: other.name, detail: 'Delegated as sub-agent' });
      }
    }
  } catch {}

  try {
    if (db.solution) {
      const solutions = await db.solution.findMany({
        where: { tenantId },
        select: { id: true, name: true, artifacts: true },
      });
      for (const sol of solutions) {
        const serialized = JSON.stringify(sol.artifacts || []);
        if (serialized.includes(agentId) || (agentName && serialized.includes(`"${agentName}"`))) {
          dependencies.push({ type: 'Solution', id: sol.id, name: sol.name, detail: 'Packaged in solution' });
        }
      }
    }
  } catch {}

  return dependencies;
}

// GET /api/agents - List all tenant agents
router.get('/', requireApiScope('read:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;

    const agents = await db.agent.findMany({
      where: { tenantId },
      include: {
        memberships: {
          include: { team: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(agents.map((a: any) => formatAgentRecord(a, a.memberships?.[0])));
  } catch (err: any) {
    console.error('[AgentsAPI] GET / error:', err);
    res.status(500).json({ error: 'Failed to load agents' });
  }
});

// GET /api/agents/:id - Get single agent
router.get('/:id', requireApiScope('read:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const agent = await db.agent.findFirst({
      where: { id: req.params.id, tenantId },
      include: { memberships: { include: { team: true }, take: 1 } },
    });
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json(formatAgentRecord(agent, agent.memberships?.[0]));
  } catch (err: any) {
    console.error('[AgentsAPI] GET /:id error:', err);
    res.status(500).json({ error: 'Failed to load agent' });
  }
});

// POST /api/agents - Create new agent
router.post('/', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const body = req.body || {};

    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Agent name is required' });

    const modelType = body.modelConfig?.model || body.modelType || 'gemini-2.5-flash';
    const config = {
      ...body,
      name,
      status: body.status || 'DRAFT',
      updatedAt: new Date().toISOString(),
    };

    const created = await db.agent.create({
      data: {
        tenantId,
        name,
        modelType,
        config,
      },
    });

    const member = await syncSyntheticMember(db, tenantId, created, config);
    res.status(201).json(formatAgentRecord(created, member));
  } catch (err: any) {
    console.error('[AgentsAPI] POST / error:', err);
    res.status(500).json({ error: 'Failed to create agent' });
  }
});

// PATCH /api/agents/:id - Update agent
router.patch('/:id', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await db.agent.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Agent not found' });

    const existingCfg = (existing.config && typeof existing.config === 'object' ? existing.config : {}) as any;
    // Preserve persisted analytics if incoming payload omits or has older analytics
    const mergedConfig = {
      ...existingCfg,
      ...body,
      id: existing.id,
      analytics: existingCfg.analytics || body.analytics,
      updatedAt: new Date().toISOString(),
    };

    const nextName = String(body.name || existing.name || 'Untitled Agent').trim();
    const nextModel = body.modelConfig?.model || body.modelType || existing.modelType || 'gemini-2.5-flash';

    const updated = await db.agent.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        modelType: nextModel,
        config: mergedConfig,
      },
    });

    const member = await syncSyntheticMember(db, tenantId, updated, mergedConfig);
    res.json(formatAgentRecord(updated, member));
  } catch (err: any) {
    console.error('[AgentsAPI] PATCH /:id error:', err);
    res.status(500).json({ error: 'Failed to update agent' });
  }
});

// POST /api/agents/:id/duplicate - Clone agent as draft
router.post('/:id/duplicate', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const existing = await db.agent.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Agent not found' });

    const existingCfg = (existing.config && typeof existing.config === 'object' ? { ...(existing.config as any) } : {});
    const cloneName = `${existing.name} (Copy)`;
    delete existingCfg.id;
    delete existingCfg.analytics;

    const cloned = await db.agent.create({
      data: {
        tenantId,
        name: cloneName,
        modelType: existing.modelType,
        config: {
          ...existingCfg,
          name: cloneName,
          status: 'DRAFT',
          version: 'v1.0.0',
          updatedAt: new Date().toISOString(),
        },
      },
    });

    res.status(201).json(formatAgentRecord(cloned));
  } catch (err: any) {
    console.error('[AgentsAPI] POST /:id/duplicate error:', err);
    res.status(500).json({ error: 'Failed to duplicate agent' });
  }
});

// GET /api/agents/:id/dependencies - Where Used impact check
router.get('/:id/dependencies', requireApiScope('read:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const existing = await db.agent.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Agent not found' });

    const dependencies = await computeAgentDependencies(db, tenantId, existing.id, existing.name);
    res.json({ agentId: existing.id, dependencies });
  } catch (err: any) {
    console.error('[AgentsAPI] GET /:id/dependencies error:', err);
    res.status(500).json({ error: 'Failed to inspect agent dependencies' });
  }
});

// DELETE /api/agents/:id - Delete agent and linked synthetic member
router.delete('/:id', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const existing = await db.agent.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Agent not found' });

    await db.tenantMember.deleteMany({
      where: { tenantId, agentId: existing.id, isSynthetic: true },
    });
    await db.agent.delete({
      where: { id: existing.id },
    });

    res.json({ success: true, id: existing.id });
  } catch (err: any) {
    console.error('[AgentsAPI] DELETE /:id error:', err);
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

// POST /api/agents/:id/run - Execute agent via unified AI engine
router.post('/:id/run', requireApiScope('execute:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { prompt, history, trigger, approvedAction, blueprintOverride } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'A prompt message is required' });
    }

    const result = await runAgentExecution({
      db,
      tenantId,
      agentId: req.params.id,
      prompt: prompt.trim(),
      history: Array.isArray(history) ? history : [],
      trigger: trigger || 'MANUAL',
      userId: req.user?.uid,
      approvedAction: Boolean(approvedAction),
      blueprintOverride,
    });

    res.json(result);
  } catch (err: any) {
    console.error('[AgentsAPI] POST /:id/run error:', err);
    res.status(err?.message?.includes('not found') ? 404 : 500).json({
      error: err?.message || 'Agent execution failed',
    });
  }
});

// GET /api/agents/:id/runs - Fetch persisted run audit logs & metrics
router.get('/:id/runs', requireApiScope('read:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const existing = await db.agent.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Agent not found' });

    const cfg = (existing.config && typeof existing.config === 'object' ? existing.config : {}) as any;
    const analytics = cfg.analytics || {
      totalExecutions: 0,
      successRate: 0,
      avgLatencyMs: 0,
      totalTokens: 0,
      hitlEscalationsCount: 0,
      recentRunLogs: [],
    };

    res.json(analytics);
  } catch (err: any) {
    console.error('[AgentsAPI] GET /:id/runs error:', err);
    res.status(500).json({ error: 'Failed to load agent run history' });
  }
});

// POST /api/agents/test-tool - SSRF-safe server-side endpoint test for custom tools
router.post('/test-tool', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const { url, method = 'GET', headers = {}, bodyTemplate, allowedDomains } = req.body || {};
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Endpoint URL is required' });
    }

    const safeUrl = await assertSafeOutboundUrl(url, allowedDomains);
    const upperMethod = String(method).toUpperCase();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const start = Date.now();

    try {
      const reqHeaders: Record<string, string> = {};
      if (headers && typeof headers === 'object') {
        for (const [k, v] of Object.entries(headers)) {
          if (k.trim()) reqHeaders[k.trim()] = String(v ?? '');
        }
      }
      let body: string | undefined;
      if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
        body = String(bodyTemplate || '{}')
          .replace(/\{\{\s*query\s*\}\}/g, 'test')
          .replace(/\{\{\s*timestamp\s*\}\}/g, new Date().toISOString());
        if (!reqHeaders['Content-Type'] && !reqHeaders['content-type']) {
          reqHeaders['Content-Type'] = 'application/json';
        }
      }

      const resp = await fetch(safeUrl.toString(), {
        method: upperMethod,
        headers: reqHeaders,
        body,
        signal: controller.signal,
      });
      const text = await resp.text();
      let preview: any = text.slice(0, 1500);
      try {
        preview = JSON.parse(text);
      } catch {}

      res.json({
        ok: resp.ok,
        status: resp.status,
        latencyMs: Date.now() - start,
        body: preview,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    res.status(400).json({
      ok: false,
      status: 0,
      error: err?.message || 'Endpoint test failed',
    });
  }
});

// POST /api/agents/discover-mcp - SSRF-safe MCP server tool discovery
router.post('/discover-mcp', requireApiScope('write:agents'), authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const { serverUrl, allowedDomains } = req.body || {};
    if (!serverUrl || typeof serverUrl !== 'string') {
      return res.status(400).json({ error: 'MCP server URL is required' });
    }
    const tools = await discoverMcpTools(serverUrl.trim(), allowedDomains);
    res.json({ serverUrl: serverUrl.trim(), tools });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to discover MCP tools' });
  }
});

// POST /api/agents/:id/evals/run - Run automated evaluation suite
router.post('/:id/evals/run', requireApiScope('execute:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { evalCases, blueprintOverride } = req.body || {};

    let cases = Array.isArray(evalCases) ? evalCases : [];
    if (cases.length === 0 && !req.params.id.startsWith('agent_draft_')) {
      const existing = await db.agent.findFirst({ where: { id: req.params.id, tenantId } });
      cases = Array.isArray((existing?.config as any)?.evalSuite) ? (existing.config as any).evalSuite : [];
    }

    const summary = await runAgentEvalSuite({
      db,
      tenantId,
      agentId: req.params.id,
      evalCases: cases,
      blueprintOverride,
      userId: req.user?.uid,
    });
    res.json(summary);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Evaluation suite failed' });
  }
});

// POST /api/agents/:id/approvals/:approvalId/resume - Approve & resume a paused agent run
router.post('/:id/approvals/:approvalId/resume', requireApiScope('execute:agents'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { approvalId } = req.params;
    const { blueprintOverride } = req.body || {};

    const tenantRec = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true },
    });
    const wsSettings = (tenantRec?.workspaceSettings && typeof tenantRec.workspaceSettings === 'object'
      ? { ...(tenantRec.workspaceSettings as any) }
      : {});
    const staged: any[] = Array.isArray(wsSettings.stagedAiActions) ? [...wsSettings.stagedAiActions] : [];
    const target = staged.find((a) => a.id === approvalId);
    if (!target) {
      return res.status(404).json({ error: 'Pending approval request not found' });
    }

    const resumed = await runAgentExecution({
      db,
      tenantId,
      agentId: target.agentId || req.params.id,
      prompt: target.prompt,
      trigger: 'MANUAL',
      userId: req.user?.uid,
      approvedAction: true,
      blueprintOverride,
    });

    const updatedStaged = staged.map((a) =>
      a.id === approvalId
        ? { ...a, status: 'APPROVED', decidedBy: req.user?.email || 'Supervisor', resumedRunId: resumed.id }
        : a
    );
    await db.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: { ...wsSettings, stagedAiActions: updatedStaged } },
    });

    res.json({ approvalId, status: 'APPROVED', result: resumed });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to resume agent run' });
  }
});

export default router;
