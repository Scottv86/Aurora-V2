import {
  AgentBlueprint,
  AgentToolBinding,
  AgentSandboxMessage,
  AgentAnalyticsMetrics,
  AgentEvalSummary,
} from '../types/agent';
import { API_BASE_URL } from '../config';

export interface AgentDependencyItem {
  type: string;
  id: string;
  name: string;
  detail?: string;
}

export interface AgentWorkspaceResources {
  modules: { id: string; name: string; slug?: string }[];
  connectors: { id: string; name: string; provider?: string; status?: string }[];
  workflows: { id: string; name: string; status?: string }[];
  queues: { id: string; name: string; status?: string }[];
  teams: { id: string; name: string }[];
}

export const DEFAULT_AGENT_TOOLS: AgentToolBinding[] = [
  {
    id: 'tool_db_query',
    name: 'Search Module Records',
    type: 'DATABASE_QUERY',
    description: 'Search and read records from Aurora Modules within this workspace.',
    enabled: true,
    requiresApproval: false,
    icon: 'Database',
  },
  {
    id: 'tool_doc_parser',
    name: 'Read Attached Documents',
    type: 'FILE_PARSER',
    description: 'Extract text and key details from knowledge documents attached to this agent.',
    enabled: true,
    requiresApproval: false,
    icon: 'FileText',
  },
  {
    id: 'tool_generate_document',
    name: 'Use Document Templates',
    type: 'DOCUMENT_GENERATOR',
    description: 'Look up and draft content using your workspace Templates.',
    enabled: false,
    requiresApproval: false,
    icon: 'FileText',
  },
  {
    id: 'tool_workflow_dispatch',
    name: 'Trigger Workflow',
    type: 'WORKFLOW_TRIGGER',
    description: 'Start a published Aurora Workflow when specific conditions are met.',
    enabled: false,
    requiresApproval: true,
    icon: 'GitFork',
  },
];

export const createDefaultAgentBlueprint = (name = 'Untitled Agent'): AgentBlueprint => ({
  id: `agent_draft_${Date.now()}`,
  name,
  roleTitle: 'Operations Assistant',
  description: '',
  status: 'DRAFT',
  version: 'v1.0.0',
  updatedAt: new Date().toISOString(),
  modelConfig: {
    model: 'gemini-2.5-flash',
    temperature: 0.2,
    topP: 0.95,
    maxOutputTokens: 2048,
    systemPersona: 'Clear, accurate, and helpful.',
  },
  systemInstructions: `You are an AI agent in the Aurora workspace.
Help users by answering questions accurately using your attached knowledge sources and enabled tools.

Guidelines:
1. Check relevant knowledge sources and workspace records before answering.
2. Be concise, accurate, and transparent when information is missing.
3. Ask for human approval before taking high-impact or irreversible actions.`,
  fewShotExamples: [],
  knowledgeSources: [],
  tools: DEFAULT_AGENT_TOOLS.map((t) => ({ ...t })),
  guardrails: {
    confidenceThreshold: 0.85,
    requireHumanApproval: true,
    routeToApprovalsHub: true,
    approvalThresholdAmount: 500,
    readOnlyMode: false,
    maxTokensPerExecution: 4096,
    allowedDomains: [],
    sensitiveDataFilter: true,
  },
  topics: [],
  evalSuite: [],
  channels: {
    portalWidget: {
      enabled: false,
      title: name,
      welcomeMessage: 'Hi! How can I help you today?',
      allowedOrigins: [],
    },
    inboxAutoReply: {
      enabled: false,
      autoSendAboveConfidence: 0.92,
    },
    apiAccess: {
      enabled: true,
    },
  },
  memory: {
    enabled: false,
    memoryType: 'FULL_HYBRID',
    retentionDays: 90,
    autoExtractEntities: true,
    maxMemoriesInjected: 5,
    entries: [],
  },
  queueAutoPilot: {
    enabled: false,
    autoProcessNewItems: true,
    pollingIntervalMinutes: 5,
    autoResolveConfidenceThreshold: 0.9,
  },
  workforceMapping: {
    role: 'Standard Agent',
    licenceType: 'AI Agent Seat',
    teamName: '',
  },
  analytics: {
    totalExecutions: 0,
    successRate: 0,
    avgLatencyMs: 0,
    totalTokens: 0,
    hitlEscalationsCount: 0,
    recentRunLogs: [],
  },
  sandboxMessages: [],
});

/**
 * Deep-merges any partial or AI-generated agent blueprint with safe defaults.
 */
export const normalizeAgentBlueprint = (partial?: Partial<AgentBlueprint> | null): AgentBlueprint => {
  const base = createDefaultAgentBlueprint(partial?.name || 'Untitled Agent');
  if (!partial || typeof partial !== 'object') return base;

  return {
    ...base,
    ...partial,
    id: partial.id || base.id,
    name: partial.name || base.name,
    roleTitle: partial.roleTitle || base.roleTitle,
    description: partial.description ?? base.description,
    status: partial.status || base.status,
    version: partial.version || base.version,
    updatedAt: partial.updatedAt || base.updatedAt,
    modelConfig: {
      ...base.modelConfig,
      ...(partial.modelConfig || {}),
    },
    systemInstructions:
      typeof partial.systemInstructions === 'string' && partial.systemInstructions.trim()
        ? partial.systemInstructions
        : base.systemInstructions,
    fewShotExamples: Array.isArray(partial.fewShotExamples) ? partial.fewShotExamples : base.fewShotExamples,
    knowledgeSources: Array.isArray(partial.knowledgeSources) ? partial.knowledgeSources : base.knowledgeSources,
    tools: Array.isArray(partial.tools) && partial.tools.length > 0 ? partial.tools : base.tools,
    guardrails: {
      ...base.guardrails,
      ...(partial.guardrails || {}),
      routeToApprovalsHub: partial.guardrails?.routeToApprovalsHub ?? true,
      allowedDomains: Array.isArray(partial.guardrails?.allowedDomains)
        ? partial.guardrails!.allowedDomains
        : base.guardrails.allowedDomains,
    },
    topics: Array.isArray(partial.topics) ? partial.topics : base.topics,
    evalSuite: Array.isArray(partial.evalSuite) ? partial.evalSuite : base.evalSuite,
    lastEvalSummary: partial.lastEvalSummary || base.lastEvalSummary,
    channels: {
      portalWidget: {
        ...base.channels!.portalWidget,
        ...(partial.channels?.portalWidget || {}),
        allowedOrigins: Array.isArray(partial.channels?.portalWidget?.allowedOrigins)
          ? partial.channels!.portalWidget!.allowedOrigins
          : base.channels!.portalWidget.allowedOrigins,
      },
      inboxAutoReply: {
        ...base.channels!.inboxAutoReply,
        ...(partial.channels?.inboxAutoReply || {}),
      },
      apiAccess: {
        ...base.channels!.apiAccess,
        ...(partial.channels?.apiAccess || {}),
      },
    },
    memory: {
      ...base.memory!,
      ...(partial.memory || {}),
      entries: Array.isArray(partial.memory?.entries) ? partial.memory!.entries : [],
    },
    queueAutoPilot: {
      ...base.queueAutoPilot!,
      ...(partial.queueAutoPilot || {}),
    },
    workforceMapping: {
      ...base.workforceMapping,
      ...(partial.workforceMapping || {}),
    },
    analytics: {
      ...base.analytics!,
      ...(partial.analytics || {}),
      recentRunLogs: Array.isArray(partial.analytics?.recentRunLogs)
        ? partial.analytics!.recentRunLogs
        : [],
    },
    sandboxMessages: Array.isArray(partial.sandboxMessages) ? partial.sandboxMessages : [],
  };
};

const SENSITIVE_HEADER_RE = /(authorization|api[-_]?key|token|secret|cookie|password)/i;

/**
 * Redacts sensitive HTTP header values before exporting or previewing JSON.
 */
export const sanitizeBlueprintForExport = (blueprint: AgentBlueprint): AgentBlueprint => {
  const clone: AgentBlueprint = JSON.parse(JSON.stringify(blueprint));
  if (Array.isArray(clone.tools)) {
    clone.tools = clone.tools.map((tool) => {
      if (tool.customConfig?.headers) {
        const cleanHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(tool.customConfig.headers)) {
          if (SENSITIVE_HEADER_RE.test(k) && typeof v === 'string' && v.trim() && !v.includes('{{')) {
            cleanHeaders[k] = 'REDACTED';
          } else {
            cleanHeaders[k] = v;
          }
        }
        tool.customConfig.headers = cleanHeaders;
      }
      return tool;
    });
  }
  return clone;
};

function resolveAuthHeaders(token?: string, tenantId?: string): Record<string, string> {
  let resolvedToken = token || '';
  if (!resolvedToken) {
    try {
      const authDataStr = localStorage.getItem('aurora_auth');
      if (authDataStr) {
        const parsed = JSON.parse(authDataStr);
        resolvedToken = parsed?.access_token || parsed?.token || '';
      }
    } catch {}
  }
  const resolvedTenant = tenantId || localStorage.getItem('aurora_tenant_id') || '';
  return {
    'Content-Type': 'application/json',
    ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
    ...(resolvedTenant ? { 'x-tenant-id': resolvedTenant } : {}),
  };
}

async function handleApiResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return res.json();
}

export const listAgents = async (token?: string, tenantId?: string): Promise<AgentBlueprint[]> => {
  const res = await fetch(`${API_BASE_URL}/api/agents`, {
    headers: resolveAuthHeaders(token, tenantId),
  });
  const data = await handleApiResponse<AgentBlueprint[]>(res, 'Failed to load agents');
  return Array.isArray(data) ? data.map((a) => normalizeAgentBlueprint(a)) : [];
};

export const getAgent = async (id: string, token?: string, tenantId?: string): Promise<AgentBlueprint> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}`, {
    headers: resolveAuthHeaders(token, tenantId),
  });
  const data = await handleApiResponse<AgentBlueprint>(res, 'Failed to load agent');
  return normalizeAgentBlueprint(data);
};

export const createAgent = async (
  blueprint: AgentBlueprint,
  token?: string,
  tenantId?: string
): Promise<AgentBlueprint> => {
  const res = await fetch(`${API_BASE_URL}/api/agents`, {
    method: 'POST',
    headers: resolveAuthHeaders(token, tenantId),
    body: JSON.stringify(blueprint),
  });
  const data = await handleApiResponse<AgentBlueprint>(res, 'Failed to create agent');
  return normalizeAgentBlueprint(data);
};

export const updateAgent = async (
  id: string,
  blueprint: Partial<AgentBlueprint>,
  token?: string,
  tenantId?: string
): Promise<AgentBlueprint> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: resolveAuthHeaders(token, tenantId),
    body: JSON.stringify(blueprint),
  });
  const data = await handleApiResponse<AgentBlueprint>(res, 'Failed to save agent');
  return normalizeAgentBlueprint(data);
};

export const duplicateAgent = async (
  id: string,
  token?: string,
  tenantId?: string
): Promise<AgentBlueprint> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
    headers: resolveAuthHeaders(token, tenantId),
  });
  const data = await handleApiResponse<AgentBlueprint>(res, 'Failed to duplicate agent');
  return normalizeAgentBlueprint(data);
};

export const deleteAgent = async (
  id: string,
  token?: string,
  tenantId?: string
): Promise<void> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: resolveAuthHeaders(token, tenantId),
  });
  await handleApiResponse(res, 'Failed to delete agent');
};

export const getAgentDependencies = async (
  id: string,
  token?: string,
  tenantId?: string
): Promise<AgentDependencyItem[]> => {
  if (!id || id.startsWith('agent_draft_')) return [];
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}/dependencies`, {
    headers: resolveAuthHeaders(token, tenantId),
  });
  const data = await handleApiResponse<{ dependencies: AgentDependencyItem[] }>(
    res,
    'Failed to check dependencies'
  );
  return Array.isArray(data?.dependencies) ? data.dependencies : [];
};

export const getAgentRuns = async (
  id: string,
  token?: string,
  tenantId?: string
): Promise<AgentAnalyticsMetrics> => {
  if (!id || id.startsWith('agent_draft_')) {
    return {
      totalExecutions: 0,
      successRate: 0,
      avgLatencyMs: 0,
      totalTokens: 0,
      hitlEscalationsCount: 0,
      recentRunLogs: [],
    };
  }
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(id)}/runs`, {
    headers: resolveAuthHeaders(token, tenantId),
  });
  return handleApiResponse<AgentAnalyticsMetrics>(res, 'Failed to load run history');
};

export const runAgentInSandbox = async (
  agent: AgentBlueprint,
  userMessage: string,
  history: AgentSandboxMessage[] = [],
  options?: { approvedAction?: boolean; token?: string; tenantId?: string }
): Promise<AgentSandboxMessage> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(agent.id)}/run`, {
    method: 'POST',
    headers: resolveAuthHeaders(options?.token, options?.tenantId),
    body: JSON.stringify({
      prompt: userMessage,
      history: history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      trigger: 'MANUAL',
      approvedAction: Boolean(options?.approvedAction),
      blueprintOverride: agent,
    }),
  });

  const data = await handleApiResponse<any>(res, 'Agent run failed');
  return {
    id: data.id || `msg_agent_${Date.now()}`,
    role: 'agent',
    content: data.content || '',
    timestamp: new Date(data.timestamp || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    traces: Array.isArray(data.traces) ? data.traces : [],
    tokensUsed: data.tokensUsed,
    confidenceScore: data.confidenceScore,
    requiresApproval: Boolean(data.requiresApproval),
    approvalRequestId: data.approvalRequestId,
    matchedTopicName: data.matchedTopicName,
  };
};

export const discoverMcpServerTools = async (
  serverUrl: string,
  allowedDomains?: string[],
  token?: string,
  tenantId?: string
): Promise<{ name: string; description: string; inputSchema?: Record<string, any>; serverUrl: string }[]> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/discover-mcp`, {
    method: 'POST',
    headers: resolveAuthHeaders(token, tenantId),
    body: JSON.stringify({ serverUrl, allowedDomains }),
  });
  const data = await handleApiResponse<{ tools: any[] }>(res, 'MCP discovery failed');
  return Array.isArray(data?.tools) ? data.tools : [];
};

export const runAgentEvalSuiteApi = async (
  agent: AgentBlueprint,
  token?: string,
  tenantId?: string
): Promise<AgentEvalSummary> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/${encodeURIComponent(agent.id)}/evals/run`, {
    method: 'POST',
    headers: resolveAuthHeaders(token, tenantId),
    body: JSON.stringify({
      evalCases: agent.evalSuite || [],
      blueprintOverride: agent,
    }),
  });
  return handleApiResponse<AgentEvalSummary>(res, 'Evaluation run failed');
};

export const resumeAgentApproval = async (
  agent: AgentBlueprint,
  approvalId: string,
  token?: string,
  tenantId?: string
): Promise<AgentSandboxMessage> => {
  const res = await fetch(
    `${API_BASE_URL}/api/agents/${encodeURIComponent(agent.id)}/approvals/${encodeURIComponent(approvalId)}/resume`,
    {
      method: 'POST',
      headers: resolveAuthHeaders(token, tenantId),
      body: JSON.stringify({ blueprintOverride: agent }),
    }
  );
  const data = await handleApiResponse<{ result: any }>(res, 'Failed to resume approval');
  const r = data.result || {};
  return {
    id: r.id || `msg_agent_${Date.now()}`,
    role: 'agent',
    content: r.content || '',
    timestamp: new Date(r.timestamp || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    traces: Array.isArray(r.traces) ? r.traces : [],
    tokensUsed: r.tokensUsed,
    confidenceScore: r.confidenceScore,
    requiresApproval: Boolean(r.requiresApproval),
    matchedTopicName: r.matchedTopicName,
  };
};

export const testCustomToolEndpoint = async (
  payload: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    bodyTemplate?: string;
    allowedDomains?: string[];
  },
  token?: string,
  tenantId?: string
): Promise<{ ok: boolean; status: number; latencyMs?: number; body?: any; error?: string }> => {
  const res = await fetch(`${API_BASE_URL}/api/agents/test-tool`, {
    method: 'POST',
    headers: resolveAuthHeaders(token, tenantId),
    body: JSON.stringify(payload),
  });
  return res.json();
};

export const fetchWorkspaceResourcesForAgent = async (
  token?: string,
  tenantId?: string
): Promise<AgentWorkspaceResources> => {
  const headers = resolveAuthHeaders(token, tenantId);
  const safeFetchList = async (path: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}${path}`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.data)) return data.data;
      if (Array.isArray(data?.items)) return data.items;
      if (Array.isArray(data?.queues)) return data.queues;
      if (Array.isArray(data?.workflows)) return data.workflows;
      if (Array.isArray(data?.connectors)) return data.connectors;
      return [];
    } catch {
      return [];
    }
  };

  const [modules, connectors, workflows, queues, teams] = await Promise.all([
    safeFetchList('/api/data/modules'),
    safeFetchList('/api/connectors'),
    safeFetchList('/api/workflows'),
    safeFetchList('/api/queues'),
    safeFetchList('/api/teams'),
  ]);

  return {
    modules: modules.map((m: any) => ({ id: m.id, name: m.name || m.label || m.slug || m.id, slug: m.slug })),
    connectors: connectors.map((c: any) => ({
      id: c.id,
      name: c.name || c.provider || c.id,
      provider: c.provider,
      status: c.status,
    })),
    workflows: workflows.map((w: any) => ({ id: w.id, name: w.name || w.id, status: w.status })),
    queues: queues.map((q: any) => ({ id: q.id, name: q.name || q.id, status: q.status })),
    teams: teams.map((t: any) => ({ id: t.id, name: t.name || t.id })),
  };
};
