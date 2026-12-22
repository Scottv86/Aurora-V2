import { globalPrisma } from '../lib/prisma';

export type SystemMapZone = 'external_in' | 'internal' | 'external_out';
export type SystemMapBand = 'data' | 'logic' | 'experience' | 'inbound' | 'outbound';

export type SystemMapCategory =
  | 'site'
  | 'form'
  | 'mailbox'
  | 'api_inbound'
  | 'module'
  | 'global_list'
  | 'validation_rule'
  | 'page'
  | 'queue'
  | 'report'
  | 'kpi'
  | 'document_template'
  | 'automation'
  | 'workflow'
  | 'agent'
  | 'scheduled_job'
  | 'connector'
  | 'webhook'
  | 'payment'
  | 'ai_provider'
  | 'external_manual';

export interface ManualExternalNodeInput {
  id?: string;
  label: string;
  subtitle?: string;
  description?: string;
  zone: 'external_in' | 'external_out';
  linkedNodeIds?: string[];
  linkLabel?: string;
}

export interface StoredManualExternalNode {
  id: string;
  label: string;
  subtitle: string;
  description?: string;
  zone: 'external_in' | 'external_out';
  linkedNodeIds: string[];
  linkLabel: string;
  createdAt: string;
}

export type SystemMapNodeStatus = 'active' | 'inactive' | 'warning' | 'error';

export interface SystemMapNode {
  id: string;
  entityId: string;
  zone: SystemMapZone;
  band: SystemMapBand;
  category: SystemMapCategory;
  label: string;
  subtitle: string;
  description?: string;
  status: SystemMapNodeStatus;
  healthNote?: string;
  badge?: string;
  editorRoute?: string;
  meta?: Record<string, any>;
}

export interface SystemMapEdge {
  id: string;
  source: string;
  target: string;
  kind: 'data_link' | 'trigger' | 'intake' | 'sync' | 'outbound' | 'ai' | 'experience' | 'governance';
  label: string;
  plainLabel: string;
  animated?: boolean;
}

export interface SystemMapPayload {
  tenantId: string;
  generatedAt: string;
  nodes: SystemMapNode[];
  edges: SystemMapEdge[];
  summary: {
    internalCount: number;
    externalInCount: number;
    externalOutCount: number;
    connectionCount: number;
    attentionCount: number;
  };
}

const safe = <T>(promise: Promise<T>, fallback: T): Promise<T> =>
  promise.catch((err) => {
    console.warn('[SystemMapService] Non-fatal query error:', err?.message || err);
    return fallback;
  });

function extractFieldsFromModule(mod: { config?: any }): any[] {
  const cfg = mod?.config || {};
  if (Array.isArray(cfg.layout) && cfg.layout.length > 0) return cfg.layout;
  if (Array.isArray(cfg.schema?.fields)) return cfg.schema.fields;
  if (Array.isArray(cfg.fields)) return cfg.fields;
  return [];
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url.slice(0, 36);
  }
}

/**
 * Recursively collects string values from a JSON structure (bounded depth)
 * to infer cross-entity references safely without crashing on cyclic or huge blobs.
 */
function collectStringsFromJson(value: any, out: Set<string>, depth = 0): void {
  if (depth > 6 || value == null || out.size > 400) return;
  if (typeof value === 'string') {
    if (value.length >= 4 && value.length <= 120) {
      out.add(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStringsFromJson(item, out, depth + 1);
    return;
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      collectStringsFromJson(value[key], out, depth + 1);
    }
  }
}

function jsonContainsKeyword(value: any, keywords: string[]): boolean {
  try {
    const str = JSON.stringify(value || '').toLowerCase();
    return keywords.some((k) => str.includes(k));
  } catch {
    return false;
  }
}

function formatProviderName(provider: string): string {
  const map: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic Claude',
    google: 'Google Gemini',
    xai: 'xAI Grok',
    deepseek: 'DeepSeek',
    azure_openai: 'Azure OpenAI',
    aws_bedrock: 'AWS Bedrock',
    ollama: 'Ollama',
    openrouter: 'OpenRouter',
    GMAIL: 'Gmail',
    OUTLOOK: 'Outlook',
    IMAP: 'IMAP / SMTP',
    YAHOO: 'Yahoo Mail',
    ICLOUD: 'iCloud Mail',
    STRIPE: 'Stripe',
    SQUARE: 'Square',
    TYRO: 'Tyro',
    CYBERSOURCE: 'Cybersource',
  };
  return map[provider] || map[provider?.toLowerCase()] || provider || 'External Service';
}

export async function buildTenancySystemMap(tenantId: string): Promise<SystemMapPayload> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    tenantRecord,
    modules,
    globalLists,
    validationRules,
    forms,
    sites,
    automations,
    failedAutoRuns,
    workflows,
    failedWorkflowRuns,
    agents,
    scheduledJobs,
    connectors,
    connectorMappings,
    webhooks,
    mailboxes,
    paymentGateways,
    posRegistersCount,
    aiKeys,
    apiKeys,
    queues,
    reports,
    kpis,
    documentTemplates,
  ] = await Promise.all([
    safe(
      globalPrisma.tenant.findUnique({
        where: { id: tenantId },
        select: { workspaceSettings: true },
      }),
      null
    ),
    safe(
      globalPrisma.module.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          type: true,
          category: true,
          enabled: true,
          icon: true,
          config: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.globalList.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          isSystem: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.validationRuleset.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          moduleId: true,
          ruleType: true,
          status: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.form.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          moduleId: true,
          status: true,
          isGlobal: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.site.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          type: true,
          domain: true,
          status: true,
          access: true,
          pagesConfig: true,
          navConfig: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.automation.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          moduleId: true,
          isActive: true,
          status: true,
          triggers: true,
          actions: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.automationRun.findMany({
        where: {
          tenantId,
          startedAt: { gte: sevenDaysAgo },
          status: { in: ['FAILED', 'ERROR', 'failed', 'error'] },
        },
        select: { automationId: true, errorMessage: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
        take: 200,
      }),
      []
    ),
    safe(
      globalPrisma.workflow.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          moduleId: true,
          triggerType: true,
          status: true,
          nodes: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.workflowRun.findMany({
        where: {
          tenantId,
          startedAt: { gte: sevenDaysAgo },
          status: { in: ['FAILED', 'ERROR', 'failed', 'error'] },
        },
        select: { workflowId: true, errorMessage: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
        take: 200,
      }),
      []
    ),
    safe(
      globalPrisma.agent.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          modelType: true,
          config: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.scheduledJob.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          cronExpression: true,
          actionType: true,
          targetId: true,
          isActive: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.tenantConnector.findMany({
        where: { tenantId },
        include: {
          connector: {
            select: { id: true, name: true, category: true, icon: true },
          },
        },
        orderBy: { displayName: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.connectorMapping.findMany({
        where: { tenantId },
        select: {
          id: true,
          connectorId: true,
          moduleId: true,
          sourceEntity: true,
          targetEntity: true,
        },
      }),
      []
    ),
    safe(
      globalPrisma.webhookSubscription.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          url: true,
          eventTypes: true,
          isActive: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.inboxAccount.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          email: true,
          provider: true,
          isShared: true,
          status: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.paymentGatewayConnection.findMany({
        where: { tenantId },
        select: {
          id: true,
          provider: true,
          displayName: true,
          isEnabled: true,
          isTestMode: true,
          healthStatus: true,
          enableForPortal: true,
          enableForPos: true,
          enableForInvoice: true,
        },
        orderBy: { displayName: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.posRegister.count({ where: { tenantId, isActive: true } }),
      0
    ),
    safe(
      globalPrisma.tenantAIKey.findMany({
        where: { tenantId },
        select: {
          id: true,
          provider: true,
          alias: true,
          isDefault: true,
          status: true,
        },
        orderBy: { provider: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.tenantApiKey.findMany({
        where: { tenantId, revokedAt: null },
        select: { id: true, name: true, scopes: true },
      }),
      []
    ),
    safe(
      globalPrisma.workQueue.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          moduleId: true,
          moduleIds: true,
          routingStrategy: true,
          isUnifiedQueue: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.report.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          config: true,
          status: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.kpiDefinition.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          sourceType: true,
          sourceConfig: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
    safe(
      globalPrisma.documentTemplate.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          description: true,
          type: true,
          moduleId: true,
          status: true,
        },
        orderBy: { name: 'asc' },
      }),
      []
    ),
  ]);

  const nodes: SystemMapNode[] = [];
  const edges: SystemMapEdge[] = [];
  const edgeIds = new Set<string>();
  const addEdgeUnique = (edge: SystemMapEdge) => {
    if (edge.source === edge.target) return;
    if (edgeIds.has(edge.id)) return;
    edgeIds.add(edge.id);
    edges.push(edge);
  };

  // Lookup indices for cross-entity resolution
  const dataModules = modules.filter((m) => m.type !== 'PAGE' && m.type !== 'SITE');
  const pageModules = modules.filter((m) => m.type === 'PAGE');
  const moduleIdSet = new Set(dataModules.map((m) => m.id));
  const formIdSet = new Set(forms.map((f) => f.id));
  const globalListIdSet = new Set(globalLists.map((l) => l.id));
  const automationIdSet = new Set(automations.map((a) => a.id));
  const agentIdSet = new Set(agents.map((a) => a.id));
  const templateIdSet = new Set(documentTemplates.map((t) => t.id));
  const primaryMailboxNodeId = mailboxes.length > 0 ? `mailbox:${mailboxes[0].id}` : null;

  // Pre-build connector lookup maps
  const connectorNodeByConnectorId = new Map<string, string>();
  const connectorNodeByTenantConnId = new Map<string, string>();
  for (const tc of connectors) {
    const nodeId = `connector:${tc.id}`;
    connectorNodeByConnectorId.set(tc.connectorId, nodeId);
    connectorNodeByTenantConnId.set(tc.id, nodeId);
  }

  // Pre-build AI provider lookup maps
  const aiProviderNodeByProvider = new Map<string, string>();
  let defaultAiNodeId: string | null = null;
  for (const key of aiKeys) {
    const nodeId = `ai:${key.id}`;
    aiProviderNodeByProvider.set(key.provider.toLowerCase(), nodeId);
    if (key.isDefault || !defaultAiNodeId) defaultAiNodeId = nodeId;
  }

  // 1. INSIDE AURORA — Core Data Modules
  for (const mod of dataModules) {
    const fields = extractFieldsFromModule(mod);
    const relCount = fields.filter((f: any) =>
      ['lookup', 'relationship', 'sub_module', 'relationship_m2m'].includes(f?.type)
    ).length;

    nodes.push({
      id: `module:${mod.id}`,
      entityId: mod.id,
      zone: 'internal',
      band: 'data',
      category: 'module',
      label: mod.name,
      subtitle: `${fields.length} field${fields.length === 1 ? '' : 's'}${relCount > 0 ? ` · ${relCount} link${relCount === 1 ? '' : 's'}` : ''}`,
      description: `Core data module storing ${mod.name} records inside Aurora.`,
      status: mod.enabled ? 'active' : 'inactive',
      badge: mod.category || 'Module',
      editorRoute: `/workspace/settings/builder/${mod.id}`,
      meta: {
        moduleId: mod.id,
        fieldCount: fields.length,
        fields: fields.slice(0, 80),
        icon: mod.icon,
      },
    });

    for (const f of fields) {
      // Module-to-module links
      const targetId =
        f?.targetModuleId ||
        f?.lookupConfig?.targetModuleId ||
        f?.relationshipConfig?.targetModuleId;
      if (
        targetId &&
        moduleIdSet.has(targetId) &&
        ['lookup', 'relationship', 'sub_module', 'relationship_m2m'].includes(f?.type)
      ) {
        const label = f.label || f.name || 'links to';
        addEdgeUnique({
          id: `e_mod_${mod.id}_${targetId}_${f.id || f.name || label}`,
          source: `module:${mod.id}`,
          target: `module:${targetId}`,
          kind: 'data_link',
          label,
          plainLabel: f.type === 'sub_module' ? `contains ${label}` : `links to ${label}`,
        });
      }

      // GlobalList links referenced by dropdown/select fields
      const listId = f?.globalListId || f?.listId || f?.optionsSource?.listId || f?.lookupConfig?.globalListId;
      if (listId && globalListIdSet.has(listId)) {
        addEdgeUnique({
          id: `e_list_${listId}_mod_${mod.id}`,
          source: `global_list:${listId}`,
          target: `module:${mod.id}`,
          kind: 'governance',
          label: 'choices',
          plainLabel: 'supplies dropdown choices to',
        });
      }
    }
  }

  // 2. INSIDE AURORA — Global Lists
  for (const list of globalLists) {
    nodes.push({
      id: `global_list:${list.id}`,
      entityId: list.id,
      zone: 'internal',
      band: 'data',
      category: 'global_list',
      label: list.name,
      subtitle: list.isSystem ? 'System Choice List' : 'Reusable Choice List',
      description: list.description || 'Shared lookup options used across Aurora modules and forms.',
      status: 'active',
      badge: 'Global List',
      editorRoute: '/workspace/settings/platform-modules/global-lists',
    });
  }

  // 3. INSIDE AURORA — Validation Rulesets
  for (const rule of validationRules) {
    const isActive = rule.status === 'ACTIVE' || rule.status === 'PUBLISHED';
    nodes.push({
      id: `validation_rule:${rule.id}`,
      entityId: rule.id,
      zone: 'internal',
      band: 'data',
      category: 'validation_rule',
      label: rule.name,
      subtitle: `${rule.ruleType || 'Validation'} · ${rule.status}`,
      description: rule.description || 'Data quality and governance ruleset enforced on records.',
      status: isActive ? 'active' : 'inactive',
      badge: 'Validation Rule',
      editorRoute: '/workspace/settings/platform-modules/validations-library',
    });

    if (rule.moduleId && moduleIdSet.has(rule.moduleId)) {
      addEdgeUnique({
        id: `e_rule_${rule.id}_mod_${rule.moduleId}`,
        source: `validation_rule:${rule.id}`,
        target: `module:${rule.moduleId}`,
        kind: 'governance',
        label: 'validates',
        plainLabel: 'validates records in',
      });
    }
  }

  // 4. INSIDE AURORA — Workspace Pages
  for (const page of pageModules) {
    nodes.push({
      id: `page:${page.id}`,
      entityId: page.id,
      zone: 'internal',
      band: 'experience',
      category: 'page',
      label: page.name,
      subtitle: 'Workspace Page / Dashboard',
      description: 'Internal staff page or dashboard built inside Aurora.',
      status: page.enabled ? 'active' : 'inactive',
      badge: 'Page',
      editorRoute: '/workspace/settings/pages',
    });

    const refs = new Set<string>();
    collectStringsFromJson(page.config, refs);
    for (const ref of refs) {
      if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_mod_${ref}_page_${page.id}`,
          source: `module:${ref}`,
          target: `page:${page.id}`,
          kind: 'experience',
          label: 'displayed on',
          plainLabel: 'shown on dashboard',
        });
      }
    }
  }

  // 5. INSIDE AURORA — Work Queues
  for (const q of queues) {
    nodes.push({
      id: `queue:${q.id}`,
      entityId: q.id,
      zone: 'internal',
      band: 'experience',
      category: 'queue',
      label: q.name,
      subtitle: q.isUnifiedQueue ? 'Unified Work Queue' : `Queue · ${q.routingStrategy || 'Manual'}`,
      description: q.description || 'Routes and organizes incoming work items for staff.',
      status: 'active',
      badge: 'Queue',
      editorRoute: '/workspace/settings/platform-modules/queues-management',
    });

    const linkedModIds = new Set<string>();
    if (q.moduleId && moduleIdSet.has(q.moduleId)) linkedModIds.add(q.moduleId);
    if (Array.isArray(q.moduleIds)) {
      for (const mid of q.moduleIds as any[]) {
        if (typeof mid === 'string' && moduleIdSet.has(mid)) linkedModIds.add(mid);
      }
    }
    for (const mid of linkedModIds) {
      addEdgeUnique({
        id: `e_mod_${mid}_queue_${q.id}`,
        source: `module:${mid}`,
        target: `queue:${q.id}`,
        kind: 'experience',
        label: 'feeds queue',
        plainLabel: 'routes work into',
      });
    }
  }

  // 6. INSIDE AURORA — Reports
  for (const rep of reports) {
    const isPublished = rep.status?.toLowerCase() === 'published';
    nodes.push({
      id: `report:${rep.id}`,
      entityId: rep.id,
      zone: 'internal',
      band: 'experience',
      category: 'report',
      label: rep.name,
      subtitle: `Report · ${rep.status || 'Draft'}`,
      description: rep.description || 'Analytics report visualizing Aurora data.',
      status: isPublished ? 'active' : 'inactive',
      badge: 'Report',
      editorRoute: '/workspace/settings/platform-modules/report-management',
    });

    const refs = new Set<string>();
    collectStringsFromJson(rep.config, refs);
    for (const ref of refs) {
      if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_mod_${ref}_report_${rep.id}`,
          source: `module:${ref}`,
          target: `report:${rep.id}`,
          kind: 'experience',
          label: 'feeds report',
          plainLabel: 'analyzed by report',
        });
      }
    }
  }

  // 7. INSIDE AURORA — KPIs / Metrics
  for (const kpi of kpis) {
    nodes.push({
      id: `kpi:${kpi.id}`,
      entityId: kpi.id,
      zone: 'internal',
      band: 'experience',
      category: 'kpi',
      label: kpi.name,
      subtitle: `Metric · ${kpi.category || 'KPI'}`,
      description: kpi.description || 'Tracked KPI metric measuring tenancy performance.',
      status: 'active',
      badge: 'Metric',
      editorRoute: '/workspace/settings/platform-modules/kpi-management',
    });

    const refs = new Set<string>();
    collectStringsFromJson(kpi.sourceConfig, refs);
    for (const ref of refs) {
      if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_mod_${ref}_kpi_${kpi.id}`,
          source: `module:${ref}`,
          target: `kpi:${kpi.id}`,
          kind: 'experience',
          label: 'measures',
          plainLabel: 'measured by KPI',
        });
      }
    }
  }

  // 8. INSIDE AURORA — Document Templates
  for (const tpl of documentTemplates) {
    const isPublished = tpl.status?.toLowerCase() === 'published' || tpl.status?.toLowerCase() === 'active';
    nodes.push({
      id: `document_template:${tpl.id}`,
      entityId: tpl.id,
      zone: 'internal',
      band: 'experience',
      category: 'document_template',
      label: tpl.name,
      subtitle: `${tpl.type || 'Template'} · ${tpl.status || 'Draft'}`,
      description: tpl.description || 'PDF, letter, or email template generated from Aurora records.',
      status: isPublished ? 'active' : 'inactive',
      badge: 'Content',
      editorRoute: '/workspace/settings/platform-modules/document-generation',
    });

    if (tpl.moduleId && moduleIdSet.has(tpl.moduleId)) {
      addEdgeUnique({
        id: `e_mod_${tpl.moduleId}_tpl_${tpl.id}`,
        source: `module:${tpl.moduleId}`,
        target: `document_template:${tpl.id}`,
        kind: 'experience',
        label: 'generates',
        plainLabel: 'merges into document',
      });
    }
  }

  // 9. INSIDE AURORA — Automations (with deep trigger/action inference & run health)
  const autoFailures = new Map<string, { count: number; lastError?: string | null }>();
  for (const run of failedAutoRuns) {
    const prev = autoFailures.get(run.automationId);
    autoFailures.set(run.automationId, {
      count: (prev?.count || 0) + 1,
      lastError: prev?.lastError || run.errorMessage,
    });
  }

  for (const auto of automations) {
    const actionsArr = Array.isArray(auto.actions) ? (auto.actions as any[]) : [];
    const autoNodeId = `automation:${auto.id}`;
    const failure = autoFailures.get(auto.id);
    const status: SystemMapNodeStatus = !auto.isActive
      ? 'inactive'
      : failure
        ? 'error'
        : 'active';
    nodes.push({
      id: autoNodeId,
      entityId: auto.id,
      zone: 'internal',
      band: 'logic',
      category: 'automation',
      label: auto.name,
      subtitle: `${auto.isActive ? 'Active' : 'Paused'} · ${actionsArr.length} action${actionsArr.length === 1 ? '' : 's'}`,
      description: auto.description || 'Automated rule that reacts to events and runs actions.',
      status,
      healthNote: failure
        ? `${failure.count} failed run${failure.count === 1 ? '' : 's'} in the last 7 days${failure.lastError ? `: ${failure.lastError.slice(0, 120)}` : ''}`
        : undefined,
      badge: 'Automation',
      editorRoute: '/workspace/settings/platform-modules/automation-management',
    });

    if (auto.moduleId && moduleIdSet.has(auto.moduleId)) {
      addEdgeUnique({
        id: `e_mod_${auto.moduleId}_auto_${auto.id}`,
        source: `module:${auto.moduleId}`,
        target: autoNodeId,
        kind: 'trigger',
        label: 'triggers',
        plainLabel: 'triggers automation',
        animated: auto.isActive,
      });
    }

    // Deep-parse triggers JSON
    const triggerRefs = new Set<string>();
    collectStringsFromJson(auto.triggers, triggerRefs);
    for (const ref of triggerRefs) {
      if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_mod_${ref}_auto_${auto.id}`,
          source: `module:${ref}`,
          target: autoNodeId,
          kind: 'trigger',
          label: 'triggers',
          plainLabel: 'triggers automation',
          animated: auto.isActive,
        });
      }
      if (formIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_form_${ref}_auto_${auto.id}`,
          source: `form:${ref}`,
          target: autoNodeId,
          kind: 'intake',
          label: 'triggers',
          plainLabel: 'triggers automation on submit',
          animated: auto.isActive,
        });
      }
    }

    // Deep-parse actions JSON (modules, connectors, templates, email, AI, webhooks)
    const actionRefs = new Set<string>();
    collectStringsFromJson(auto.actions, actionRefs);
    for (const ref of actionRefs) {
      if (moduleIdSet.has(ref) && ref !== auto.moduleId) {
        addEdgeUnique({
          id: `e_auto_${auto.id}_mod_${ref}`,
          source: autoNodeId,
          target: `module:${ref}`,
          kind: 'trigger',
          label: 'updates',
          plainLabel: 'creates or updates records in',
          animated: auto.isActive,
        });
      }
      const connNode = connectorNodeByConnectorId.get(ref) || connectorNodeByTenantConnId.get(ref);
      if (connNode) {
        addEdgeUnique({
          id: `e_auto_${auto.id}_${connNode}`,
          source: autoNodeId,
          target: connNode,
          kind: 'sync',
          label: 'calls integration',
          plainLabel: 'sends data to',
          animated: auto.isActive,
        });
      }
      if (templateIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_auto_${auto.id}_tpl_${ref}`,
          source: autoNodeId,
          target: `document_template:${ref}`,
          kind: 'experience',
          label: 'generates',
          plainLabel: 'generates document from',
        });
      }
      if (agentIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_auto_${auto.id}_agent_${ref}`,
          source: autoNodeId,
          target: `agent:${ref}`,
          kind: 'ai',
          label: 'invokes agent',
          plainLabel: 'runs AI agent',
          animated: auto.isActive,
        });
      }
    }

    if (primaryMailboxNodeId && jsonContainsKeyword(auto.actions, ['send_email', 'email_notification', 'sendemail'])) {
      addEdgeUnique({
        id: `e_auto_${auto.id}_mail`,
        source: autoNodeId,
        target: primaryMailboxNodeId,
        kind: 'outbound',
        label: 'sends email',
        plainLabel: 'sends email via',
      });
    }

    if (defaultAiNodeId && jsonContainsKeyword(auto.actions, ['ai_prompt', 'ai_summarize', 'ai_agent'])) {
      addEdgeUnique({
        id: `e_auto_${auto.id}_ai`,
        source: autoNodeId,
        target: defaultAiNodeId,
        kind: 'ai',
        label: 'uses AI',
        plainLabel: 'calls AI model from',
      });
    }
  }

  // 10. INSIDE AURORA — Workflows (with deep node reference parsing & run health)
  const wfFailures = new Map<string, { count: number; lastError?: string | null }>();
  for (const run of failedWorkflowRuns) {
    const prev = wfFailures.get(run.workflowId);
    wfFailures.set(run.workflowId, {
      count: (prev?.count || 0) + 1,
      lastError: prev?.lastError || run.errorMessage,
    });
  }

  for (const wf of workflows) {
    const stepCount = Array.isArray(wf.nodes) ? (wf.nodes as any[]).length : 0;
    const isActive = wf.status === 'PUBLISHED' || wf.status === 'ACTIVE';
    const wfNodeId = `workflow:${wf.id}`;
    const failure = wfFailures.get(wf.id);
    const status: SystemMapNodeStatus = !isActive
      ? 'inactive'
      : failure
        ? 'error'
        : 'active';
    nodes.push({
      id: wfNodeId,
      entityId: wf.id,
      zone: 'internal',
      band: 'logic',
      category: 'workflow',
      label: wf.name,
      subtitle: `${stepCount} step${stepCount === 1 ? '' : 's'} · ${wf.status}`,
      description: wf.description || 'Multi-step business process or approval flow.',
      status,
      healthNote: failure
        ? `${failure.count} failed workflow run${failure.count === 1 ? '' : 's'} in the last 7 days${failure.lastError ? `: ${failure.lastError.slice(0, 120)}` : ''}`
        : undefined,
      badge: 'Workflow',
      editorRoute: '/workspace/settings/platform-modules/workflows-library',
    });

    if (wf.moduleId && moduleIdSet.has(wf.moduleId)) {
      addEdgeUnique({
        id: `e_mod_${wf.moduleId}_wf_${wf.id}`,
        source: `module:${wf.moduleId}`,
        target: wfNodeId,
        kind: 'trigger',
        label: 'runs process',
        plainLabel: 'moves through workflow',
        animated: isActive,
      });
    }

    const wfRefs = new Set<string>();
    collectStringsFromJson(wf.nodes, wfRefs);
    for (const ref of wfRefs) {
      if (moduleIdSet.has(ref) && ref !== wf.moduleId) {
        addEdgeUnique({
          id: `e_wf_${wf.id}_mod_${ref}`,
          source: wfNodeId,
          target: `module:${ref}`,
          kind: 'trigger',
          label: 'updates',
          plainLabel: 'reads or updates records in',
        });
      }
      if (automationIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_wf_${wf.id}_auto_${ref}`,
          source: wfNodeId,
          target: `automation:${ref}`,
          kind: 'trigger',
          label: 'triggers',
          plainLabel: 'runs automation',
        });
      }
      if (agentIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_wf_${wf.id}_agent_${ref}`,
          source: wfNodeId,
          target: `agent:${ref}`,
          kind: 'ai',
          label: 'delegates to',
          plainLabel: 'delegates step to AI agent',
        });
      }
      const connNode = connectorNodeByConnectorId.get(ref) || connectorNodeByTenantConnId.get(ref);
      if (connNode) {
        addEdgeUnique({
          id: `e_wf_${wf.id}_${connNode}`,
          source: wfNodeId,
          target: connNode,
          kind: 'sync',
          label: 'calls integration',
          plainLabel: 'integrates with',
        });
      }
      if (templateIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_wf_${wf.id}_tpl_${ref}`,
          source: wfNodeId,
          target: `document_template:${ref}`,
          kind: 'experience',
          label: 'generates',
          plainLabel: 'generates document from',
        });
      }
    }
  }

  // 11. INSIDE AURORA — Scheduled Jobs
  for (const job of scheduledJobs) {
    const jobNodeId = `scheduled_job:${job.id}`;
    nodes.push({
      id: jobNodeId,
      entityId: job.id,
      zone: 'internal',
      band: 'logic',
      category: 'scheduled_job',
      label: job.name,
      subtitle: `Schedule · ${job.cronExpression}`,
      description: job.description || `Recurring scheduled job (${job.actionType}).`,
      status: job.isActive ? 'active' : 'inactive',
      badge: 'Schedule',
      editorRoute: '/workspace/settings/platform-modules/automation-management',
    });

    if (automationIdSet.has(job.targetId)) {
      addEdgeUnique({
        id: `e_job_${job.id}_auto_${job.targetId}`,
        source: jobNodeId,
        target: `automation:${job.targetId}`,
        kind: 'trigger',
        label: 'runs on schedule',
        plainLabel: 'runs on schedule',
        animated: job.isActive,
      });
    } else {
      const connNode = connectorNodeByConnectorId.get(job.targetId) || connectorNodeByTenantConnId.get(job.targetId);
      if (connNode) {
        addEdgeUnique({
          id: `e_job_${job.id}_${connNode}`,
          source: jobNodeId,
          target: connNode,
          kind: 'sync',
          label: 'syncs on schedule',
          plainLabel: 'triggers scheduled sync with',
          animated: job.isActive,
        });
      }
    }
  }

  // 12. OUTSIDE AURORA (Outbound) — AI Providers
  for (const key of aiKeys) {
    nodes.push({
      id: `ai:${key.id}`,
      entityId: key.id,
      zone: 'external_out',
      band: 'outbound',
      category: 'ai_provider',
      label: key.alias || formatProviderName(key.provider),
      subtitle: `${formatProviderName(key.provider)}${key.isDefault ? ' · Default' : ''}`,
      description: 'External AI model provider connected via BYOK.',
      status: key.status === 'active' ? 'active' : 'warning',
      badge: 'AI Provider',
      editorRoute: '/workspace/settings/ai-services',
    });
  }

  // 13. INSIDE AURORA — AI Agents (with config module inference)
  for (const agent of agents) {
    const agentNodeId = `agent:${agent.id}`;
    nodes.push({
      id: agentNodeId,
      entityId: agent.id,
      zone: 'internal',
      band: 'logic',
      category: 'agent',
      label: agent.name,
      subtitle: `AI Agent · ${agent.modelType || 'Default Model'}`,
      description: 'Autonomous digital coworker operating inside Aurora.',
      status: 'active',
      badge: 'AI Agent',
      editorRoute: '/workspace/settings/platform-modules/agents',
    });

    const modelLower = (agent.modelType || '').toLowerCase();
    let matchedAiNode: string | undefined;
    for (const [prov, nid] of aiProviderNodeByProvider.entries()) {
      if (
        modelLower.includes(prov) ||
        (prov === 'google' && modelLower.includes('gemini')) ||
        (prov === 'anthropic' && modelLower.includes('claude')) ||
        (prov === 'openai' && modelLower.includes('gpt'))
      ) {
        matchedAiNode = nid;
        break;
      }
    }
    const aiTarget = matchedAiNode || defaultAiNodeId;
    if (aiTarget) {
      addEdgeUnique({
        id: `e_agent_${agent.id}_ai_${aiTarget}`,
        source: agentNodeId,
        target: aiTarget,
        kind: 'ai',
        label: 'powered by',
        plainLabel: 'uses AI model from',
      });
    }

    const agentRefs = new Set<string>();
    collectStringsFromJson(agent.config, agentRefs);
    for (const ref of agentRefs) {
      if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_agent_${agent.id}_mod_${ref}`,
          source: agentNodeId,
          target: `module:${ref}`,
          kind: 'ai',
          label: 'works with',
          plainLabel: 'reads & assists with',
        });
      }
    }
  }

  // 14. OUTSIDE AURORA (Inbound) — Public Sites & Portals (with embedded form/module inference)
  for (const site of sites) {
    const isExternal = site.category !== 'internal' || site.access === 'Public';
    const siteNodeId = `site:${site.id}`;
    nodes.push({
      id: siteNodeId,
      entityId: site.id,
      zone: isExternal ? 'external_in' : 'internal',
      band: isExternal ? 'inbound' : 'experience',
      category: 'site',
      label: site.name,
      subtitle: `${site.type || 'Portal'} · ${site.access}`,
      description: site.description || `Web portal hosted at ${site.domain}.`,
      status: site.status === 'active' ? 'active' : 'inactive',
      badge: site.access === 'Public' ? 'Public Portal' : 'Portal',
      editorRoute: '/workspace/settings/platform-modules/sites',
      meta: { domain: site.domain },
    });

    const siteRefs = new Set<string>();
    collectStringsFromJson(site.pagesConfig, siteRefs);
    collectStringsFromJson(site.navConfig, siteRefs);
    for (const ref of siteRefs) {
      if (formIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_site_${site.id}_form_${ref}`,
          source: siteNodeId,
          target: `form:${ref}`,
          kind: 'intake',
          label: 'hosts form',
          plainLabel: 'embeds form',
        });
      } else if (moduleIdSet.has(ref)) {
        addEdgeUnique({
          id: `e_site_${site.id}_mod_${ref}`,
          source: siteNodeId,
          target: `module:${ref}`,
          kind: 'intake',
          label: 'exposes',
          plainLabel: 'connects portal visitors to',
        });
      }
    }
  }

  // 15. OUTSIDE AURORA (Inbound) — Public / Intake Forms
  for (const form of forms) {
    const isActive = form.status === 'PUBLISHED' || form.status === 'ACTIVE';
    nodes.push({
      id: `form:${form.id}`,
      entityId: form.id,
      zone: 'external_in',
      band: 'inbound',
      category: 'form',
      label: form.name,
      subtitle: `${form.isGlobal ? 'Public / Standalone Form' : 'Module Form'} · ${form.status}`,
      description: form.description || 'Captures submissions and feeds data into Aurora.',
      status: isActive ? 'active' : 'inactive',
      badge: 'Form',
      editorRoute: '/workspace/settings/platform-modules/forms-library',
    });

    if (form.moduleId && moduleIdSet.has(form.moduleId)) {
      addEdgeUnique({
        id: `e_form_${form.id}_mod_${form.moduleId}`,
        source: `form:${form.id}`,
        target: `module:${form.moduleId}`,
        kind: 'intake',
        label: 'submits into',
        plainLabel: 'creates records in',
        animated: isActive,
      });
    }
  }

  // 16. OUTSIDE AURORA (Inbound) — Connected Mailboxes
  for (const mb of mailboxes) {
    const statusMap: Record<string, SystemMapNodeStatus> = {
      CONNECTED: 'active',
      SYNCING: 'active',
      ERROR: 'error',
      DISCONNECTED: 'warning',
    };
    nodes.push({
      id: `mailbox:${mb.id}`,
      entityId: mb.id,
      zone: 'external_in',
      band: 'inbound',
      category: 'mailbox',
      label: mb.name || mb.email,
      subtitle: `${formatProviderName(mb.provider)} · ${mb.isShared ? 'Shared Inbox' : 'Mailbox'}`,
      description: `Connected email account (${mb.email}) for inbound & outbound messages.`,
      status: statusMap[mb.status] || 'warning',
      healthNote:
        mb.status === 'ERROR'
          ? 'Mailbox connection is in an error state and may not be syncing email.'
          : mb.status === 'DISCONNECTED'
            ? 'Mailbox is currently disconnected.'
            : undefined,
      badge: 'Email',
      editorRoute: '/workspace/settings/email-connections',
      meta: { email: mb.email },
    });
  }

  // 17. OUTSIDE AURORA (Inbound) — Inbound API Gateway
  if (apiKeys.length > 0) {
    nodes.push({
      id: 'api_inbound:gateway',
      entityId: 'gateway',
      zone: 'external_in',
      band: 'inbound',
      category: 'api_inbound',
      label: 'External API Clients',
      subtitle: `${apiKeys.length} active API key${apiKeys.length === 1 ? '' : 's'}`,
      description: 'External applications reading or writing Aurora data via REST API keys.',
      status: 'active',
      badge: 'Inbound API',
      editorRoute: '/workspace/settings/platform-modules/api-management',
    });
  }

  // 18. OUTSIDE AURORA (Outbound) — 3rd-Party Connectors
  for (const tc of connectors) {
    nodes.push({
      id: `connector:${tc.id}`,
      entityId: tc.id,
      zone: 'external_out',
      band: 'outbound',
      category: 'connector',
      label: tc.displayName || tc.connector?.name || 'Integration',
      subtitle: `${tc.connector?.category || 'External App'} · ${tc.isActive ? 'Connected' : 'Inactive'}`,
      description: `Third-party integration syncing data with ${tc.connector?.name || tc.displayName}.`,
      status: tc.isActive ? 'active' : 'inactive',
      badge: 'Integration',
      editorRoute: `/workspace/settings/platform-modules/integration-management/${tc.id}`,
    });
  }

  for (const mapping of connectorMappings) {
    const connNodeId = connectorNodeByConnectorId.get(mapping.connectorId);
    if (connNodeId && mapping.moduleId && moduleIdSet.has(mapping.moduleId)) {
      addEdgeUnique({
        id: `e_mod_${mapping.moduleId}_conn_${connNodeId}`,
        source: `module:${mapping.moduleId}`,
        target: connNodeId,
        kind: 'sync',
        label: `syncs ${mapping.targetEntity || 'data'}`,
        plainLabel: 'syncs records with',
        animated: true,
      });
    }
  }

  // 19. OUTSIDE AURORA (Outbound) — Outbound Webhooks
  for (const wh of webhooks) {
    const events = Array.isArray(wh.eventTypes) ? (wh.eventTypes as string[]) : [];
    nodes.push({
      id: `webhook:${wh.id}`,
      entityId: wh.id,
      zone: 'external_out',
      band: 'outbound',
      category: 'webhook',
      label: wh.name || safeHostname(wh.url),
      subtitle: `${safeHostname(wh.url)} · ${events.length} event${events.length === 1 ? '' : 's'}`,
      description: `Sends real-time event notifications to ${wh.url}.`,
      status: wh.isActive ? 'active' : 'inactive',
      badge: 'Webhook',
      editorRoute: '/workspace/settings/platform-modules/api-management',
    });
  }

  // 20. OUTSIDE AURORA (Outbound) — Payment Gateways
  for (const pg of paymentGateways) {
    const isUnhealthy = pg.healthStatus && pg.healthStatus !== 'HEALTHY';
    const channels = [
      pg.enableForPortal ? 'Portal' : null,
      pg.enableForInvoice ? 'Invoices' : null,
      pg.enableForPos && posRegistersCount > 0 ? `POS (${posRegistersCount})` : null,
    ].filter(Boolean);

    nodes.push({
      id: `payment:${pg.id}`,
      entityId: pg.id,
      zone: 'external_out',
      band: 'outbound',
      category: 'payment',
      label: pg.displayName || formatProviderName(String(pg.provider)),
      subtitle: `${formatProviderName(String(pg.provider))}${pg.isTestMode ? ' (Sandbox)' : ''}${channels.length ? ` · ${channels.join(', ')}` : ''}`,
      description: 'External payment processor handling customer payments and settlements.',
      status: !pg.isEnabled ? 'inactive' : isUnhealthy ? 'error' : 'active',
      healthNote: isUnhealthy ? `Payment gateway health check reported: ${pg.healthStatus}` : undefined,
      badge: 'Payments',
      editorRoute: '/workspace/settings/platform-modules/payment-gateways',
    });
  }

  // 21. OUTSIDE AURORA — Manual / Pinned External Systems (persisted in workspaceSettings)
  const wsSettings = (tenantRecord?.workspaceSettings || {}) as Record<string, any>;
  const manualNodes: StoredManualExternalNode[] = Array.isArray(wsSettings.systemMapManualNodes)
    ? wsSettings.systemMapManualNodes
    : [];
  const allExistingNodeIds = new Set(nodes.map((n) => n.id));

  for (const mn of manualNodes) {
    if (!mn?.id || !mn?.label) continue;
    const nodeId = `manual:${mn.id}`;
    const zone: SystemMapZone = mn.zone === 'external_in' ? 'external_in' : 'external_out';
    nodes.push({
      id: nodeId,
      entityId: mn.id,
      zone,
      band: zone === 'external_in' ? 'inbound' : 'outbound',
      category: 'external_manual',
      label: mn.label,
      subtitle: mn.subtitle || 'Manual / Offline External System',
      description: mn.description || 'Pinned external system documented on the System Map.',
      status: 'active',
      badge: 'Manual Pin',
      meta: {
        isManual: true,
        manualId: mn.id,
        linkedNodeIds: mn.linkedNodeIds || [],
        linkLabel: mn.linkLabel || 'connects with',
      },
    });

    for (const targetId of mn.linkedNodeIds || []) {
      if (!allExistingNodeIds.has(targetId)) continue;
      const isInbound = zone === 'external_in';
      addEdgeUnique({
        id: `e_manual_${mn.id}_${targetId}`,
        source: isInbound ? nodeId : targetId,
        target: isInbound ? targetId : nodeId,
        kind: isInbound ? 'intake' : 'outbound',
        label: mn.linkLabel || 'connects with',
        plainLabel: mn.linkLabel || 'connects with',
      });
    }
  }

  const internalCount = nodes.filter((n) => n.zone === 'internal').length;
  const externalInCount = nodes.filter((n) => n.zone === 'external_in').length;
  const externalOutCount = nodes.filter((n) => n.zone === 'external_out').length;
  const attentionCount = nodes.filter((n) => n.status === 'error' || n.status === 'warning').length;

  return {
    tenantId,
    generatedAt: new Date().toISOString(),
    nodes,
    edges,
    summary: {
      internalCount,
      externalInCount,
      externalOutCount,
      connectionCount: edges.length,
      attentionCount,
    },
  };
}

export async function upsertManualExternalNode(
  tenantId: string,
  input: ManualExternalNodeInput
): Promise<StoredManualExternalNode> {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  const wsSettings = ((tenant?.workspaceSettings || {}) as Record<string, any>);
  const existing: StoredManualExternalNode[] = Array.isArray(wsSettings.systemMapManualNodes)
    ? wsSettings.systemMapManualNodes
    : [];

  const nodeId = input.id?.trim() || `ext_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: StoredManualExternalNode = {
    id: nodeId,
    label: input.label.trim(),
    subtitle: (input.subtitle || 'External System').trim(),
    description: input.description?.trim() || undefined,
    zone: input.zone === 'external_in' ? 'external_in' : 'external_out',
    linkedNodeIds: Array.isArray(input.linkedNodeIds) ? input.linkedNodeIds.filter(Boolean) : [],
    linkLabel: (input.linkLabel || 'connects with').trim(),
    createdAt: new Date().toISOString(),
  };

  const next = [
    ...existing.filter((n) => n.id !== nodeId),
    record,
  ];

  await globalPrisma.tenant.update({
    where: { id: tenantId },
    data: {
      workspaceSettings: {
        ...wsSettings,
        systemMapManualNodes: next,
      },
    },
  });

  return record;
}

export async function deleteManualExternalNode(tenantId: string, nodeId: string): Promise<void> {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  const wsSettings = ((tenant?.workspaceSettings || {}) as Record<string, any>);
  const existing: StoredManualExternalNode[] = Array.isArray(wsSettings.systemMapManualNodes)
    ? wsSettings.systemMapManualNodes
    : [];

  const next = existing.filter((n) => n.id !== nodeId);

  await globalPrisma.tenant.update({
    where: { id: tenantId },
    data: {
      workspaceSettings: {
        ...wsSettings,
        systemMapManualNodes: next,
      },
    },
  });
}
