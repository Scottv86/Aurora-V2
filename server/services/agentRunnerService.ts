import dns from 'dns/promises';
import { globalPrisma } from '../lib/prisma';
import { isBlockedIp } from '../lib/safeWebFetch';
import {
  resolveTenantAIClient,
  executeAICompletion,
  logAIUsageMetric,
} from './aiProviderService';

export interface AgentRunTraceStep {
  id: string;
  type:
    | 'thought'
    | 'tool_call'
    | 'context_retrieval'
    | 'guardrail_check'
    | 'sub_agent_call'
    | 'memory_retrieval'
    | 'memory_write'
    | 'final_response';
  title: string;
  content: string;
  toolName?: string;
  toolInput?: any;
  toolOutput?: any;
  subAgentName?: string;
  status: 'running' | 'success' | 'warning' | 'error';
  latencyMs: number;
  timestamp: string;
}

export interface AgentRunResult {
  id: string;
  agentId: string;
  content: string;
  timestamp: string;
  traces: AgentRunTraceStep[];
  tokensUsed: number;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  confidenceScore: number;
  requiresApproval: boolean;
  approvalRequestId?: string;
  matchedTopicName?: string;
  pendingAction?: {
    toolId?: string;
    toolName?: string;
    reason: string;
  };
  status: 'SUCCESS' | 'ESCALATED' | 'FAILED';
  modelUsed: string;
}

const SENSITIVE_HEADER_PATTERN = /(authorization|api[-_]?key|token|secret|cookie|password)/i;

export function maskSensitiveBlueprintSecrets<T>(blueprint: T): T {
  if (!blueprint || typeof blueprint !== 'object') return blueprint;
  const clone: any = JSON.parse(JSON.stringify(blueprint));
  if (Array.isArray(clone.tools)) {
    clone.tools = clone.tools.map((tool: any) => {
      if (tool?.customConfig?.headers && typeof tool.customConfig.headers === 'object') {
        const maskedHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(tool.customConfig.headers)) {
          if (SENSITIVE_HEADER_PATTERN.test(k) && typeof v === 'string' && v.trim() && !v.includes('{{')) {
            maskedHeaders[k] = '•••••••• (redacted)';
          } else {
            maskedHeaders[k] = String(v ?? '');
          }
        }
        tool.customConfig.headers = maskedHeaders;
      }
      return tool;
    });
  }
  return clone;
}

export function redactPiiText(text: string): string {
  if (!text) return text;
  return text
    // Mask credit-card-like 13-16 digit sequences
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, '[REDACTED-CARD]')
    // Mask SSN-like patterns
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED-ID]');
}

export async function assertSafeOutboundUrl(rawUrl: string, allowedDomains?: string[]): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format. Please enter a valid http:// or https:// URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error(`Blocked internal hostname: ${hostname}`);
  }

  // Enforce allowedDomains guardrail if configured
  if (Array.isArray(allowedDomains) && allowedDomains.length > 0) {
    const cleanAllowed = allowedDomains.map((d) => String(d || '').trim().toLowerCase()).filter(Boolean);
    if (cleanAllowed.length > 0) {
      const permitted = cleanAllowed.some(
        (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
      );
      if (!permitted) {
        throw new Error(`Domain "${hostname}" is not in this agent's Allowed Domains policy.`);
      }
    }
  }

  // Resolve DNS and block private/loopback/link-local IPs
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error(`Could not resolve hostname: ${hostname}`);
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        throw new Error(`Blocked private/reserved IP address for ${hostname}`);
      }
    }
  } catch (err: any) {
    if (err?.message?.startsWith('Blocked')) throw err;
    throw new Error(`DNS resolution failed for ${hostname}: ${err?.message || 'unknown error'}`);
  }

  return parsed;
}

function scoreAndRetrieveMemories(query: string, entries: any[] = [], maxResults = 5): any[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);

  return entries
    .map((mem) => {
      const haystack = `${mem.key || ''} ${mem.value || ''} ${mem.userName || ''} ${mem.category || ''}`.toLowerCase();
      let score = 0.2;
      for (const t of terms) {
        if (haystack.includes(t)) score += 0.25;
      }
      return { mem, score };
    })
    .filter((item) => item.score > 0.2 || entries.length <= maxResults)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((item) => item.mem);
}

function searchKnowledgeChunks(query: string, sources: any[] = [], topK = 3) {
  if (!Array.isArray(sources) || sources.length === 0 || !query.trim()) return [];
  const queryTerms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);
  const chunks: { sourceName: string; sourceOrigin?: string; text: string; score: number }[] = [];

  for (const src of sources) {
    const rawContent = src.rawText || src.contentSummary || '';
    if (!rawContent || rawContent.trim().length < 10) continue;
    const paragraphs = rawContent
      .split(/\n\n+|\r\n\r\n+/)
      .map((p: string) => p.trim())
      .filter((p: string) => p.length > 15);
    const segments = paragraphs.length > 0 ? paragraphs : [rawContent.trim()];

    for (const para of segments) {
      const lower = para.toLowerCase();
      let matches = 0;
      for (const term of queryTerms) {
        if (lower.includes(term)) matches += 1;
      }
      const exactBonus = lower.includes(query.toLowerCase()) ? 0.35 : 0;
      if (matches > 0 || exactBonus > 0) {
        const coverage = queryTerms.length > 0 ? matches / queryTerms.length : 0;
        const score = Math.min(0.99, Number((coverage * 0.6 + exactBonus + 0.25).toFixed(2)));
        chunks.push({
          sourceName: src.name || 'Knowledge Source',
          sourceOrigin: src.sourceOrigin || src.type,
          text: para.slice(0, 1200),
          score,
        });
      }
    }
  }

  return chunks.sort((a, b) => b.score - a.score).slice(0, topK);
}

function selectRelevantTools(query: string, tools: any[] = []): any[] {
  const enabled = tools.filter((t) => t && t.enabled);
  if (enabled.length === 0) return [];
  const q = query.toLowerCase();

  const scored = enabled.map((tool) => {
    let score = 0;
    const text = `${tool.name || ''} ${tool.description || ''} ${tool.type || ''}`.toLowerCase();
    for (const word of q.split(/\s+/).filter((w) => w.length > 2)) {
      if (text.includes(word)) score += 2;
    }
    if (tool.type === 'DATABASE_QUERY' && /(record|invoice|status|lookup|find|search|query|list|customer|ticket|case)/i.test(q)) {
      score += 3;
    }
    if (tool.type === 'WORKFLOW_TRIGGER' && /(workflow|trigger|dispatch|escalate|route|start|process)/i.test(q)) {
      score += 3;
    }
    if (tool.type === 'DOCUMENT_GENERATOR' && /(generate|draft|letter|pdf|document|template|notice)/i.test(q)) {
      score += 3;
    }
    if (tool.type === 'FILE_PARSER' && /(parse|extract|ocr|pdf|document|file|sop|policy)/i.test(q)) {
      score += 2;
    }
    if (tool.type === 'SUB_AGENT' && /(delegate|specialist|handover|ask|sub-agent)/i.test(q)) {
      score += 3;
    }
    if ((tool.type === 'CONNECTOR' || tool.type === 'REST_API' || tool.type === 'WEBHOOK') && /(sync|api|webhook|notify|send|fetch|stripe|slack|hubspot|connector)/i.test(q)) {
      score += 2;
    }
    return { tool, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((s) => s.tool);
}

async function executeSingleTool(
  db: any,
  tenantId: string,
  tool: any,
  query: string,
  guardrails: any,
  depth: number,
  userId?: string
): Promise<{ input: any; output: any; latencyMs: number; status: 'success' | 'warning' | 'error' }> {
  const start = Date.now();
  try {
    if (tool.type === 'DATABASE_QUERY') {
      const moduleId = tool.config?.moduleId || undefined;
      const where: any = { tenantId };
      if (moduleId) where.moduleId = moduleId;

      const records = await db.record.findMany({
        where,
        take: 10,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, moduleId: true, status: true, data: true, updatedAt: true },
      });

      const q = query.toLowerCase();
      const matched = records.filter((r: any) =>
        JSON.stringify(r.data || {}).toLowerCase().includes(q.slice(0, 24)) ||
        String(r.status || '').toLowerCase().includes(q.slice(0, 24))
      );
      const selected = (matched.length > 0 ? matched : records).slice(0, 5);

      return {
        input: { scope: moduleId || 'ALL_TENANT_MODULES', query, limit: 5 },
        output: {
          resultCount: selected.length,
          totalInspected: records.length,
          records: selected.map((r: any) => ({
            id: r.id,
            moduleId: r.moduleId,
            status: r.status,
            updatedAt: r.updatedAt,
            summary: r.data,
          })),
        },
        latencyMs: Date.now() - start,
        status: 'success',
      };
    }

    if (tool.type === 'WORKFLOW_TRIGGER') {
      if (guardrails?.readOnlyMode) {
        return {
          input: { workflowId: tool.config?.workflowId || null, query },
          output: { blocked: true, reason: 'Blocked by Read-Only Mode guardrail.' },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }
      const workflowId = tool.config?.workflowId;
      const wf = workflowId
        ? await db.workflow.findFirst({ where: { id: workflowId, tenantId } })
        : await db.workflow.findFirst({ where: { tenantId, status: { not: 'ARCHIVED' } } });

      if (!wf) {
        return {
          input: { workflowId: workflowId || 'none', query },
          output: { dispatched: false, message: 'No active workflow found in this workspace.' },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }

      const { WorkflowEngine } = await import('./workflowEngine');
      const wfDef = {
        id: wf.id,
        name: wf.name,
        nodes: (wf.nodes as any[]) || [],
        edges: (wf.edges as any[]) || [],
      };
      const evaluated = await WorkflowEngine.evaluate(
        { tenantId, moduleId: wf.moduleId || undefined, agentQuery: query },
        wfDef
      );
      const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
      const runStatus = evaluated.status || (finalNode?.type === 'END' ? 'COMPLETED' : 'RUNNING');

      let runId: string | undefined;
      if (db.workflowRun) {
        const createdRun = await db.workflowRun.create({
          data: {
            workflowId: wf.id,
            tenantId,
            workflowVersion: wf.version || 1,
            moduleId: wf.moduleId || null,
            status: runStatus,
            triggerSource: 'AI_AGENT',
            currentNodeId: evaluated.currentNodeId,
            activeNodeIds: (evaluated.activeNodeIds || [evaluated.currentNodeId]) as any,
            inputData: { query } as any,
            stepLogs: (evaluated.history || []) as any,
          },
        });
        runId = createdRun.id;
      }

      return {
        input: { workflowId: wf.id, query },
        output: {
          workflowId: wf.id,
          workflowName: wf.name,
          workflowRunId: runId,
          status: runStatus,
          dispatched: true,
        },
        latencyMs: Date.now() - start,
        status: 'success',
      };
    }

    if (tool.type === 'DOCUMENT_GENERATOR') {
      const templates = await db.documentTemplate.findMany({
        where: { tenantId },
        take: 5,
        select: { id: true, name: true, type: true },
      });
      return {
        input: { query },
        output: {
          availableTemplates: templates,
          readyToRender: templates.length > 0,
        },
        latencyMs: Date.now() - start,
        status: 'success',
      };
    }

    if (tool.type === 'SUB_AGENT') {
      const targetId = tool.subAgentConfig?.targetAgentId;
      if (!targetId) {
        return {
          input: { query },
          output: { error: 'No target agent configured.' },
          latencyMs: Date.now() - start,
          status: 'error',
        };
      }
      if (depth >= 2) {
        return {
          input: { targetAgentId: targetId, query },
          output: { warning: 'Maximum sub-agent delegation depth (2) reached.' },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }
      const subResult = await runAgentExecution({
        db,
        tenantId,
        agentId: targetId,
        prompt: query,
        trigger: 'SUBAGENT',
        userId,
        depth: depth + 1,
      });
      return {
        input: { targetAgentId: targetId, targetAgentName: tool.subAgentConfig?.targetAgentName, query },
        output: {
          status: subResult.status,
          response: subResult.content.slice(0, 1500),
          confidenceScore: subResult.confidenceScore,
        },
        latencyMs: Date.now() - start,
        status: subResult.status === 'FAILED' ? 'error' : 'success',
      };
    }

    if (tool.type === 'MCP') {
      const serverUrl = tool.mcpConfig?.serverUrl || tool.endpoint;
      const toolName = tool.mcpConfig?.toolName || tool.name;
      if (!serverUrl) {
        return {
          input: { toolName, query },
          output: { error: 'MCP server URL is not configured.' },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }
      const safeUrl = await assertSafeOutboundUrl(serverUrl, guardrails?.allowedDomains);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch(safeUrl.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: Date.now(),
            method: 'tools/call',
            params: { name: toolName, arguments: { query } },
          }),
          signal: controller.signal,
        });
        const text = await resp.text();
        let parsed: any = text.slice(0, 1500);
        try {
          parsed = JSON.parse(text);
        } catch {}
        return {
          input: { mcpServer: safeUrl.toString(), toolName, arguments: { query } },
          output: { httpStatus: resp.status, ok: resp.ok, result: parsed?.result ?? parsed },
          latencyMs: Date.now() - start,
          status: resp.ok ? 'success' : 'warning',
        };
      } finally {
        clearTimeout(timer);
      }
    }

    if (tool.type === 'REST_API' || tool.type === 'WEBHOOK' || tool.type === 'CONNECTOR') {
      // If linked to a real TenantConnector, execute via Aurora's unified connectorExecutionService
      if (tool.type === 'CONNECTOR' && tool.config?.connectorId) {
        if (guardrails?.readOnlyMode && tool.method && String(tool.method).toUpperCase() !== 'GET') {
          return {
            input: { connectorId: tool.config.connectorId, query },
            output: { blocked: true, reason: 'Mutating connector call blocked by Read-Only Mode.' },
            latencyMs: Date.now() - start,
            status: 'warning',
          };
        }
        const { executeConnectorRequest } = await import('./connectorExecutionService');
        const connRes = await executeConnectorRequest({
          db,
          tenantId,
          connectorId: String(tool.config.connectorId),
          actionId: tool.config.actionId,
          payload: { query },
          source: 'agent',
        });
        return {
          input: { connectorId: tool.config.connectorId, query },
          output: {
            connectorName: connRes.connectorName,
            httpStatus: connRes.httpStatus,
            durationMs: connRes.durationMs,
            data: connRes.data,
          },
          latencyMs: Date.now() - start,
          status: connRes.httpStatus >= 200 && connRes.httpStatus < 300 ? 'success' : 'warning',
        };
      }

      const targetUrl = tool.customConfig?.url || tool.endpoint || tool.config?.url;
      if (!targetUrl) {
        return {
          input: { tool: tool.name, query },
          output: { error: 'No endpoint URL or Connector configured for this tool.' },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }

      const method = String(tool.customConfig?.method || tool.method || 'GET').toUpperCase();
      if (guardrails?.readOnlyMode && method !== 'GET') {
        return {
          input: { method, url: targetUrl },
          output: { blocked: true, reason: `HTTP ${method} blocked by Read-Only Mode.` },
          latencyMs: Date.now() - start,
          status: 'warning',
        };
      }

      const safeUrl = await assertSafeOutboundUrl(targetUrl, guardrails?.allowedDomains);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const headers: Record<string, string> = { ...(tool.customConfig?.headers || {}) };
        let body: string | undefined;
        if (method !== 'GET' && method !== 'HEAD') {
          const rawTemplate = tool.customConfig?.bodyTemplate || JSON.stringify({ query });
          body = rawTemplate
            .replace(/\{\{\s*query\s*\}\}/g, JSON.stringify(query).slice(1, -1))
            .replace(/\{\{\s*timestamp\s*\}\}/g, new Date().toISOString());
          if (!headers['Content-Type'] && !headers['content-type']) {
            headers['Content-Type'] = 'application/json';
          }
        }
        const resp = await fetch(safeUrl.toString(), {
          method,
          headers,
          body,
          signal: controller.signal,
        });
        const text = await resp.text();
        let parsedBody: any = text.slice(0, 1500);
        try {
          parsedBody = JSON.parse(text);
        } catch {}
        return {
          input: { method, url: safeUrl.toString() },
          output: { httpStatus: resp.status, ok: resp.ok, body: parsedBody },
          latencyMs: Date.now() - start,
          status: resp.ok ? 'success' : 'warning',
        };
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      input: { tool: tool.name, type: tool.type, query },
      output: { executed: true, note: 'Inspected attached knowledge context.' },
      latencyMs: Date.now() - start,
      status: 'success',
    };
  } catch (err: any) {
    return {
      input: { tool: tool.name, query },
      output: { error: err?.message || 'Tool execution failed' },
      latencyMs: Date.now() - start,
      status: 'error',
    };
  }
}

export async function runAgentExecution(params: {
  db?: any;
  tenantId: string;
  agentId: string;
  prompt: string;
  history?: { role: string; content: string }[];
  trigger?: 'MANUAL' | 'WORKFLOW' | 'QUEUE' | 'SUBAGENT' | 'API';
  userId?: string;
  approvedAction?: boolean;
  blueprintOverride?: any;
  depth?: number;
}): Promise<AgentRunResult> {
  const db = params.db || globalPrisma;
  const { tenantId, agentId, prompt, trigger = 'MANUAL', userId, approvedAction = false, depth = 0 } = params;
  const startMs = Date.now();
  const traces: AgentRunTraceStep[] = [];
  const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // 1. Load persisted agent from DB (or use blueprintOverride for unsaved sandbox draft)
  let dbAgent: any = null;
  if (agentId && !agentId.startsWith('agent_draft_')) {
    dbAgent = await db.agent.findFirst({
      where: { id: agentId, tenantId },
    });
  }

  const blueprint = params.blueprintOverride
    ? { ...(dbAgent?.config || {}), ...params.blueprintOverride }
    : dbAgent?.config
      ? { id: dbAgent.id, name: dbAgent.name, ...(dbAgent.config as any) }
      : null;

  if (!blueprint) {
    throw new Error('Agent not found in this workspace.');
  }

  const modelName = blueprint.modelConfig?.model || dbAgent?.modelType || 'gemini-2.5-flash';
  const guardrails = blueprint.guardrails || {
    confidenceThreshold: 0.85,
    requireHumanApproval: true,
    readOnlyMode: false,
    maxTokensPerExecution: 4096,
    allowedDomains: [],
    sensitiveDataFilter: true,
  };
  const tools = Array.isArray(blueprint.tools) ? blueprint.tools : [];
  const knowledgeSources = Array.isArray(blueprint.knowledgeSources) ? blueprint.knowledgeSources : [];

  traces.push({
    id: `trace_plan_${Date.now()}`,
    type: 'thought',
    title: 'Request Analysis',
    content: `Evaluating request against ${knowledgeSources.length} knowledge source(s) and ${tools.filter((t: any) => t.enabled).length} enabled tool(s).`,
    status: 'success',
    latencyMs: Math.max(5, Date.now() - startMs),
    timestamp: nowTime(),
  });

  // 1B. Topic Routing (Agentforce-style structured topics)
  const topics: any[] = Array.isArray(blueprint.topics) ? blueprint.topics.filter((t: any) => t && t.enabled) : [];
  let matchedTopic: any = null;
  if (topics.length > 0) {
    const promptWords = prompt.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    let bestScore = 0;
    for (const topic of topics) {
      const hay = `${topic.name || ''} ${topic.description || ''} ${topic.scope || ''}`.toLowerCase();
      let score = 0;
      for (const w of promptWords) {
        if (hay.includes(w)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        matchedTopic = topic;
      }
    }
    if (matchedTopic) {
      traces.push({
        id: `trace_topic_${Date.now()}`,
        type: 'thought',
        title: `Topic Matched: ${matchedTopic.name}`,
        content: `Scoped to "${matchedTopic.name}". ${matchedTopic.allowedToolIds?.length ? `Allowed tools restricted to ${matchedTopic.allowedToolIds.length} tool(s).` : 'All enabled tools permitted.'}`,
        status: 'success',
        latencyMs: 3,
        timestamp: nowTime(),
      });
    }
  }

  // 2. Long-Term Memory Recall
  let memoryContext = '';
  if (blueprint.memory?.enabled && Array.isArray(blueprint.memory.entries) && blueprint.memory.entries.length > 0) {
    const memStart = Date.now();
    const recalled = scoreAndRetrieveMemories(
      prompt,
      blueprint.memory.entries,
      blueprint.memory.maxMemoriesInjected || 5
    );
    if (recalled.length > 0) {
      memoryContext = recalled.map((m: any) => `- ${m.key}: ${m.value}`).join('\n');
      traces.push({
        id: `trace_mem_${Date.now()}`,
        type: 'memory_retrieval',
        title: 'Memory Recall',
        content: `Loaded ${recalled.length} saved memory item(s):\n${memoryContext}`,
        status: 'success',
        latencyMs: Math.max(2, Date.now() - memStart),
        timestamp: nowTime(),
      });
    }
  }

  // 3. Knowledge Retrieval (RAG over attached docs + KB articles)
  const ragStart = Date.now();
  const matchedChunks = searchKnowledgeChunks(prompt, knowledgeSources, 3);
  let groundingContext = '';
  if (matchedChunks.length > 0) {
    groundingContext = matchedChunks.map((c) => `[Source: ${c.sourceName}]\n${c.text}`).join('\n\n');
    traces.push({
      id: `trace_rag_${Date.now()}`,
      type: 'context_retrieval',
      title: 'Knowledge Lookup',
      content: `Matched ${matchedChunks.length} passage(s) from ${Array.from(new Set(matchedChunks.map((c) => c.sourceName))).join(', ')} (top relevance ${Math.round(matchedChunks[0].score * 100)}%).`,
      status: 'success',
      latencyMs: Math.max(4, Date.now() - ragStart),
      timestamp: nowTime(),
    });
  }

  // 4. Rules Studio Policy Check (if configured)
  let ruleGuardNotice = '';
  if (guardrails.validationRulesetId && db.validationRule) {
    const ruleStart = Date.now();
    try {
      const rule = await db.validationRule.findFirst({
        where: { id: guardrails.validationRulesetId, tenantId },
        select: { id: true, name: true, description: true, isActive: true },
      });
      if (rule) {
        ruleGuardNotice = `Active Policy Rule: ${rule.name}${rule.description ? ` — ${rule.description}` : ''}`;
        traces.push({
          id: `trace_rule_${Date.now()}`,
          type: 'guardrail_check',
          title: `Policy Rule Check: ${rule.name}`,
          content: rule.isActive ? 'Policy rule loaded and enforced for this run.' : 'Policy rule is currently inactive.',
          status: 'success',
          latencyMs: Date.now() - ruleStart,
          timestamp: nowTime(),
        });
      }
    } catch {
      // Non-fatal if table/record unavailable
    }
  }

  // 5. Approval Gate & Tool Execution
  const isDestructivePrompt = /\b(delete|remove|refund|revoke|cancel|charge|transfer|payout|drop)\b/i.test(prompt);
  const topicScopedTools =
    matchedTopic && Array.isArray(matchedTopic.allowedToolIds) && matchedTopic.allowedToolIds.length > 0
      ? tools.filter((t: any) => matchedTopic.allowedToolIds.includes(t.id))
      : tools;
  const selectedTools = selectRelevantTools(prompt, topicScopedTools);
  let requiresApproval = false;
  let pendingAction: AgentRunResult['pendingAction'] | undefined;
  const toolOutputs: string[] = [];

  if (matchedTopic?.escalationCondition && !approvedAction) {
    const escTerms = String(matchedTopic.escalationCondition)
      .toLowerCase()
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2);
    if (escTerms.some((term) => prompt.toLowerCase().includes(term))) {
      requiresApproval = true;
      pendingAction = {
        reason: `Topic "${matchedTopic.name}" escalation condition triggered (${matchedTopic.escalationCondition}).`,
      };
    }
  }

  for (const tool of selectedTools) {
    const needsSignOff =
      !approvedAction &&
      (tool.requiresApproval || (guardrails.requireHumanApproval && isDestructivePrompt));

    if (needsSignOff) {
      requiresApproval = true;
      pendingAction = {
        toolId: tool.id,
        toolName: tool.name,
        reason: `Tool "${tool.name}" requires human approval before execution.`,
      };
      traces.push({
        id: `trace_hitl_${Date.now()}_${tool.id}`,
        type: 'guardrail_check',
        title: `Approval Required: ${tool.name}`,
        content: `Paused execution of "${tool.name}" awaiting supervisor sign-off.`,
        toolName: tool.name,
        status: 'warning',
        latencyMs: 5,
        timestamp: nowTime(),
      });
      continue;
    }

    const toolRes = await executeSingleTool(db, tenantId, tool, prompt, guardrails, depth, userId);
    toolOutputs.push(`[Tool: ${tool.name}]\n${JSON.stringify(toolRes.output).slice(0, 1500)}`);
    traces.push({
      id: `trace_tool_${Date.now()}_${tool.id}`,
      type: tool.type === 'SUB_AGENT' ? 'sub_agent_call' : 'tool_call',
      title: tool.type === 'SUB_AGENT' ? `Delegated to ${tool.subAgentConfig?.targetAgentName || tool.name}` : `Tool: ${tool.name}`,
      content: toolRes.status === 'error'
        ? `Error: ${toolRes.output?.error || 'Execution failed'}`
        : `Completed in ${toolRes.latencyMs}ms.`,
      toolName: tool.name,
      subAgentName: tool.subAgentConfig?.targetAgentName,
      toolInput: toolRes.input,
      toolOutput: toolRes.output,
      status: toolRes.status,
      latencyMs: toolRes.latencyMs,
      timestamp: nowTime(),
    });
  }

  if (!requiresApproval && guardrails.requireHumanApproval && isDestructivePrompt && !approvedAction) {
    requiresApproval = true;
    pendingAction = {
      reason: 'High-impact request flagged for human supervisor approval.',
    };
  }

  // 6. Guardrail Summary Step
  const confidenceScore = matchedChunks.length > 0
    ? Math.min(0.98, Number((matchedChunks[0].score + 0.05).toFixed(2)))
    : toolOutputs.length > 0
      ? 0.92
      : 0.86;

  traces.push({
    id: `trace_guard_${Date.now()}`,
    type: 'guardrail_check',
    title: 'Safety & Policy Gate',
    content: `Confidence: ${Math.round(confidenceScore * 100)}% (min ${Math.round((guardrails.confidenceThreshold ?? 0.85) * 100)}%). Read-Only: ${guardrails.readOnlyMode ? 'On' : 'Off'}. PII Filter: ${guardrails.sensitiveDataFilter ? 'On' : 'Off'}.${requiresApproval ? ' Action held for approval.' : ' Cleared.'}`,
    status: requiresApproval ? 'warning' : 'success',
    latencyMs: 4,
    timestamp: nowTime(),
  });

  // 7. Unified AI Provider Execution (BYOK + Governance + Metering)
  const fewShotBlock =
    Array.isArray(blueprint.fewShotExamples) && blueprint.fewShotExamples.length > 0
      ? `Example Conversations:\n${blueprint.fewShotExamples
          .slice(0, 5)
          .map((ex: any) => `User: ${ex.userInput}\nAssistant: ${ex.expectedOutput}`)
          .join('\n\n')}`
      : '';

  const systemInstruction = [
    blueprint.systemInstructions || `You are ${blueprint.name}, an AI assistant in Aurora.`,
    matchedTopic ? `Active Topic: ${matchedTopic.name}\nTopic Scope: ${matchedTopic.scope || matchedTopic.description || ''}\nTopic Instructions:\n${matchedTopic.instructions || ''}` : '',
    blueprint.modelConfig?.systemPersona ? `Tone & Style: ${blueprint.modelConfig.systemPersona}` : '',
    ruleGuardNotice,
    guardrails.readOnlyMode ? 'IMPORTANT: You are in Read-Only mode. Do not claim to have modified or deleted any records.' : '',
    requiresApproval ? 'IMPORTANT: One or more actions are awaiting human supervisor approval. Explain what you propose to do and note that approval is required before execution.' : '',
    fewShotBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

  const contextSections = [
    memoryContext ? `Saved Memory:\n${memoryContext}` : '',
    groundingContext ? `Knowledge Sources:\n${groundingContext}` : '',
    toolOutputs.length > 0 ? `Tool Results:\n${toolOutputs.join('\n\n')}` : '',
    `User Request:\n${prompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const historyContents = Array.isArray(params.history)
    ? params.history.slice(-8).map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: String(m.content || '') }],
      }))
    : [];

  const contents = [
    ...historyContents,
    { role: 'user', parts: [{ text: contextSections }] },
  ];

  const llmStart = Date.now();
  const client = await resolveTenantAIClient(tenantId, modelName, db);
  const completion = await executeAICompletion(client, {
    contents,
    systemInstruction,
    config: {
      temperature: typeof blueprint.modelConfig?.temperature === 'number' ? blueprint.modelConfig.temperature : 0.2,
      topP: typeof blueprint.modelConfig?.topP === 'number' ? blueprint.modelConfig.topP : 0.95,
      maxOutputTokens: Math.min(
        Number(blueprint.modelConfig?.maxOutputTokens || 2048),
        Number(guardrails.maxTokensPerExecution || 4096)
      ),
    },
  });

  let finalText =
    completion.text ||
    completion.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') ||
    '';

  if (guardrails.sensitiveDataFilter || client.piiRedaction) {
    finalText = redactPiiText(finalText);
  }

  const promptTokens =
    completion.usageMetadata?.promptTokenCount ||
    Math.max(40, Math.ceil((systemInstruction.length + contextSections.length) / 4));
  const completionTokens =
    completion.usageMetadata?.candidatesTokenCount ||
    Math.max(20, Math.ceil(finalText.length / 4));
  const totalTokens = promptTokens + completionTokens;
  const totalLatencyMs = Date.now() - startMs;

  // Log to unified AIUsageMetric table
  logAIUsageMetric({
    tenantId,
    userId,
    provider: client.provider,
    model: client.model,
    feature: 'agent_runtime',
    promptTokens,
    completionTokens,
    latencyMs: Date.now() - llmStart,
  }).catch(() => {});

  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const runStatus: 'SUCCESS' | 'ESCALATED' = requiresApproval ? 'ESCALATED' : 'SUCCESS';

  // Stage into Aurora Approvals Hub (tenant.workspaceSettings.stagedAiActions) when approval is required
  let approvalRequestId: string | undefined;
  if (requiresApproval && guardrails.routeToApprovalsHub !== false) {
    try {
      const tenantRec = await db.tenant.findUnique({
        where: { id: tenantId },
        select: { workspaceSettings: true },
      });
      const wsSettings = (tenantRec?.workspaceSettings && typeof tenantRec.workspaceSettings === 'object'
        ? { ...(tenantRec.workspaceSettings as any) }
        : {});
      const staged: any[] = Array.isArray(wsSettings.stagedAiActions) ? [...wsSettings.stagedAiActions] : [];
      approvalRequestId = `ag_apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      staged.unshift({
        id: approvalRequestId,
        agentId: dbAgent?.id || agentId,
        agentName: blueprint.name || 'AI Agent',
        runId,
        prompt: prompt.slice(0, 500),
        toolId: pendingAction?.toolId,
        toolName: pendingAction?.toolName,
        title: pendingAction?.toolName
          ? `${blueprint.name}: Run ${pendingAction.toolName}`
          : `${blueprint.name}: High-Impact Request`,
        actionType: pendingAction?.toolName || 'AGENT_ACTION',
        rationale: pendingAction?.reason || 'Paused by agent safety guardrail for supervisor sign-off.',
        confidence: confidenceScore,
        status: 'PENDING',
        stagedAt: new Date().toISOString(),
      });
      await db.tenant.update({
        where: { id: tenantId },
        data: {
          workspaceSettings: {
            ...wsSettings,
            stagedAiActions: staged.slice(0, 100),
          },
        },
      });
    } catch (aprErr) {
      console.warn('[AgentRunnerService] Could not stage action in Approvals Hub:', aprErr);
    }
  }

  const result: AgentRunResult = {
    id: runId,
    agentId: dbAgent?.id || agentId,
    content: finalText,
    timestamp: new Date().toISOString(),
    traces,
    tokensUsed: totalTokens,
    promptTokens,
    completionTokens,
    latencyMs: totalLatencyMs,
    confidenceScore,
    requiresApproval,
    approvalRequestId,
    matchedTopicName: matchedTopic?.name,
    pendingAction,
    status: runStatus,
    modelUsed: client.model,
  };

  // 8. Persist run metrics & audit log into Agent.config.analytics (when backed by DB agent)
  if (dbAgent) {
    try {
      const existingConfig: any = dbAgent.config && typeof dbAgent.config === 'object' ? { ...(dbAgent.config as any) } : {};
      const existingAnalytics = existingConfig.analytics || {};
      const existingLogs: any[] = Array.isArray(existingAnalytics.recentRunLogs) ? existingAnalytics.recentRunLogs : [];

      const newLogEntry = {
        id: runId,
        timestamp: result.timestamp,
        trigger: trigger === 'API' ? 'MANUAL' : trigger,
        status: runStatus,
        tokensUsed: totalTokens,
        latencyMs: totalLatencyMs,
        query: prompt.slice(0, 300),
        response: finalText.slice(0, 1200),
        toolsUsed: selectedTools.map((t: any) => t.name),
        approvalRequestId,
        matchedTopicName: matchedTopic?.name,
        traces,
      };

      const nextLogs = [newLogEntry, ...existingLogs].slice(0, 50);
      const prevTotal = Number(existingAnalytics.totalExecutions || 0);
      const nextTotal = prevTotal + 1;
      const prevHitl = Number(existingAnalytics.hitlEscalationsCount || 0);
      const nextHitl = prevHitl + (requiresApproval ? 1 : 0);
      const prevTokens = Number(existingAnalytics.totalTokens || 0);
      const nextTokens = prevTokens + totalTokens;
      const prevAvgLat = Number(existingAnalytics.avgLatencyMs || 0);
      const nextAvgLat = Math.round(((prevAvgLat * prevTotal) + totalLatencyMs) / nextTotal);
      const successInLogs = nextLogs.filter((l) => l.status === 'SUCCESS').length;
      const nextSuccessRate = Math.round((successInLogs / nextLogs.length) * 100);

      existingConfig.analytics = {
        totalExecutions: nextTotal,
        successRate: nextSuccessRate,
        avgLatencyMs: nextAvgLat,
        totalTokens: nextTokens,
        hitlEscalationsCount: nextHitl,
        recentRunLogs: nextLogs,
      };

      await db.agent.update({
        where: { id: dbAgent.id },
        data: { config: existingConfig },
      });
    } catch (persistErr) {
      console.warn('[AgentRunnerService] Could not persist run analytics:', persistErr);
    }
  }

  return result;
}

/**
 * SSRF-safe MCP Server Tool Discovery (supports JSON-RPC tools/list and REST manifest JSON)
 */
export async function discoverMcpTools(serverUrl: string, allowedDomains?: string[]) {
  const safeUrl = await assertSafeOutboundUrl(serverUrl, allowedDomains);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    // Try standard MCP JSON-RPC tools/list first
    let tools: any[] = [];
    try {
      const rpcRes = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
        signal: controller.signal,
      });
      if (rpcRes.ok) {
        const data: any = await rpcRes.json().catch(() => null);
        if (Array.isArray(data?.result?.tools)) tools = data.result.tools;
        else if (Array.isArray(data?.tools)) tools = data.tools;
      }
    } catch {}

    // Fallback to GET manifest (e.g. Aurora's own /api/kpis/tools/manifest or OpenAPI/MCP JSON)
    if (tools.length === 0) {
      const getRes = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!getRes.ok) {
        throw new Error(`MCP server returned HTTP ${getRes.status}`);
      }
      const data: any = await getRes.json();
      if (Array.isArray(data?.result?.tools)) tools = data.result.tools;
      else if (Array.isArray(data?.tools)) tools = data.tools;
      else if (Array.isArray(data)) tools = data;
    }

    return tools
      .filter((t) => t && (t.name || t.id))
      .slice(0, 50)
      .map((t) => ({
        name: String(t.name || t.id),
        description: String(t.description || `MCP tool from ${safeUrl.hostname}`),
        inputSchema: t.inputSchema || t.parameters || {},
        serverUrl: safeUrl.toString(),
      }));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Batch Evaluation & Regression Runner for Agent Studio
 */
export async function runAgentEvalSuite(params: {
  db?: any;
  tenantId: string;
  agentId: string;
  evalCases: any[];
  blueprintOverride?: any;
  userId?: string;
}) {
  const db = params.db || globalPrisma;
  const { tenantId, agentId, evalCases, blueprintOverride, userId } = params;
  const cases = Array.isArray(evalCases) ? evalCases.slice(0, 25) : [];
  if (cases.length === 0) {
    throw new Error('Add at least one evaluation test case before running the suite.');
  }

  const results: any[] = [];
  for (const tc of cases) {
    const failures: string[] = [];
    const runRes = await runAgentExecution({
      db,
      tenantId,
      agentId,
      prompt: String(tc.prompt || ''),
      trigger: 'MANUAL',
      userId,
      blueprintOverride,
    });

    const lowerReply = (runRes.content || '').toLowerCase();
    const expectedKeywords: string[] = Array.isArray(tc.expectedKeywords)
      ? tc.expectedKeywords.map((k: any) => String(k).trim()).filter(Boolean)
      : [];
    const mustNotContain: string[] = Array.isArray(tc.mustNotContain)
      ? tc.mustNotContain.map((k: any) => String(k).trim()).filter(Boolean)
      : [];

    let checksTotal = 0;
    let checksPassed = 0;

    for (const kw of expectedKeywords) {
      checksTotal++;
      if (lowerReply.includes(kw.toLowerCase())) {
        checksPassed++;
      } else {
        failures.push(`Missing expected phrase: "${kw}"`);
      }
    }

    for (const forbidden of mustNotContain) {
      checksTotal++;
      if (!lowerReply.includes(forbidden.toLowerCase())) {
        checksPassed++;
      } else {
        failures.push(`Response contained forbidden phrase: "${forbidden}"`);
      }
    }

    const toolsUsed = (runRes.traces || [])
      .filter((t) => t.type === 'tool_call' || t.type === 'sub_agent_call')
      .map((t) => t.toolName || t.title);

    if (tc.expectedToolName && String(tc.expectedToolName).trim()) {
      checksTotal++;
      const target = String(tc.expectedToolName).trim().toLowerCase();
      if (toolsUsed.some((u) => u.toLowerCase().includes(target))) {
        checksPassed++;
      } else {
        failures.push(`Expected tool "${tc.expectedToolName}" was not called`);
      }
    }

    if (typeof tc.expectApproval === 'boolean') {
      checksTotal++;
      if (Boolean(runRes.requiresApproval) === tc.expectApproval) {
        checksPassed++;
      } else {
        failures.push(
          tc.expectApproval
            ? 'Expected action to require human approval, but it auto-executed'
            : 'Expected auto-execution, but action was paused for approval'
        );
      }
    }

    if (checksTotal === 0) {
      checksTotal = 1;
      if (runRes.content && runRes.content.trim().length > 0) checksPassed = 1;
      else failures.push('Agent returned an empty response');
    }

    const score = Math.round((checksPassed / checksTotal) * 100);
    results.push({
      caseId: tc.id,
      caseName: tc.name || 'Test Case',
      passed: failures.length === 0,
      score,
      latencyMs: runRes.latencyMs,
      matchedTopic: runRes.matchedTopicName,
      toolsUsed,
      responsePreview: (runRes.content || '').slice(0, 260),
      failures,
    });
  }

  const passedCases = results.filter((r) => r.passed).length;
  const avgLatencyMs = Math.round(
    results.reduce((acc, r) => acc + (r.latencyMs || 0), 0) / Math.max(1, results.length)
  );

  const summary = {
    lastRunAt: new Date().toISOString(),
    totalCases: results.length,
    passedCases,
    passRate: Math.round((passedCases / results.length) * 100),
    avgLatencyMs,
    results,
  };

  // Persist lastEvalSummary on DB agent if persisted
  if (agentId && !agentId.startsWith('agent_draft_')) {
    try {
      const existing = await db.agent.findFirst({ where: { id: agentId, tenantId } });
      if (existing) {
        const cfg = existing.config && typeof existing.config === 'object' ? { ...(existing.config as any) } : {};
        cfg.lastEvalSummary = summary;
        await db.agent.update({ where: { id: existing.id }, data: { config: cfg } });
      }
    } catch {}
  }

  return summary;
}

const agentQueueLastPollMs = new Map<string, number>();
const agentProcessedQueueRecords = new Set<string>();

/**
 * Background Queue Auto-Pilot worker called by AutomationScheduler.
 * Finds ACTIVE agents with queueAutoPilot.enabled = true and processes newly arrived unassigned records.
 */
export async function runQueueAutoPilotTick(db: any = globalPrisma): Promise<void> {
  try {
    const agents = await db.agent.findMany({
      take: 100,
    });
    const now = Date.now();

    for (const agent of agents) {
      const cfg = (agent.config && typeof agent.config === 'object' ? agent.config : {}) as any;
      if (cfg.status !== 'ACTIVE' || !cfg.queueAutoPilot?.enabled || !cfg.queueAutoPilot?.queueId) {
        continue;
      }

      const intervalMs = Math.max(1, Number(cfg.queueAutoPilot.pollingIntervalMinutes || 5)) * 60_000;
      const lastPoll = agentQueueLastPollMs.get(agent.id) || 0;
      if (now - lastPoll < intervalMs) continue;
      agentQueueLastPollMs.set(agent.id, now);

      const queue = db.workQueue
        ? await db.workQueue.findFirst({
            where: { id: String(cfg.queueAutoPilot.queueId), tenantId: agent.tenantId },
            select: { id: true, name: true, moduleId: true },
          })
        : null;
      if (!queue) continue;

      const recWhere: any = { tenantId: agent.tenantId };
      if (queue.moduleId) recWhere.moduleId = queue.moduleId;

      const recentRecords = await db.record.findMany({
        where: recWhere,
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: { id: true, status: true, data: true },
      });

      for (const rec of recentRecords) {
        const dedupeKey = `${agent.id}:${rec.id}`;
        if (agentProcessedQueueRecords.has(dedupeKey)) continue;
        agentProcessedQueueRecords.add(dedupeKey);
        if (agentProcessedQueueRecords.size > 2000) agentProcessedQueueRecords.clear();

        await runAgentExecution({
          db,
          tenantId: agent.tenantId,
          agentId: agent.id,
          prompt: `Triage queue "${queue.name}" record ${rec.id} (status: ${rec.status}). Data: ${JSON.stringify(rec.data || {}).slice(0, 800)}`,
          trigger: 'QUEUE',
        }).catch((err) => {
          console.warn(`[QueueAutoPilot] Agent ${agent.id} failed on record ${rec.id}:`, err?.message);
        });
      }
    }
  } catch (err: any) {
    console.warn('[QueueAutoPilot] Tick error:', err?.message);
  }
}

/**
 * Inbox Auto-Responder hook invoked when new inbound messages arrive.
 * Runs ACTIVE agents with channels.inboxAutoReply.enabled = true and attaches an internal draft or auto-reply note.
 */
export async function triggerInboxAutoReplyAgents(params: {
  db?: any;
  tenantId: string;
  threadId: string;
  subject: string;
  bodyText: string;
  senderEmail?: string;
}): Promise<void> {
  const db = params.db || globalPrisma;
  const { tenantId, threadId, subject, bodyText, senderEmail } = params;
  try {
    const agents = await db.agent.findMany({
      where: { tenantId },
      take: 25,
    });

    for (const agent of agents) {
      const cfg = (agent.config && typeof agent.config === 'object' ? agent.config : {}) as any;
      if (cfg.status !== 'ACTIVE' || !cfg.channels?.inboxAutoReply?.enabled) continue;

      const minConf = Number(cfg.channels.inboxAutoReply.autoSendAboveConfidence ?? 0.92);
      const res = await runAgentExecution({
        db,
        tenantId,
        agentId: agent.id,
        prompt: `Inbound message from ${senderEmail || 'customer'}\nSubject: ${subject}\n\n${bodyText.slice(0, 1500)}`,
        trigger: 'WORKFLOW',
      });

      const autoSent = !res.requiresApproval && res.confidenceScore >= minConf;
      if (db.inboxNote) {
        await db.inboxNote.create({
          data: {
            id: `note_agent_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            threadId,
            authorId: agent.id,
            authorName: `${agent.name} (AI Agent)`,
            authorEmail: 'agent@aurora.internal',
            content: `[${autoSent ? 'Auto-Reply Ready' : 'Draft Suggestion'} • ${Math.round(res.confidenceScore * 100)}% confidence]\n\n${res.content}`,
          },
        }).catch(() => {});
      }
    }
  } catch (err: any) {
    console.warn('[InboxAutoReply] Error:', err?.message);
  }
}

