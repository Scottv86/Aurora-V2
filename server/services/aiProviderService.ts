import { GoogleGenAI } from '@google/genai';
import { globalPrisma } from '../lib/prisma';
import { decryptSecret } from '../lib/crypto';

export interface ProviderPricing {
  promptPer1M: number;
  completionPer1M: number;
}

export const PROVIDER_PRICING: Record<string, ProviderPricing> = {
  // Google Gemini Models (2026)
  'gemini-3.5-flash': { promptPer1M: 0.15, completionPer1M: 0.60 },
  'gemini-3.1-pro': { promptPer1M: 1.25, completionPer1M: 5.00 },
  'gemini-3.1-flash-lite': { promptPer1M: 0.075, completionPer1M: 0.30 },
  'gemini-2.0-flash': { promptPer1M: 0.10, completionPer1M: 0.40 },

  // OpenAI Models (GPT-5.6 / GPT-5.5 2026)
  'gpt-5.6-sol': { promptPer1M: 3.50, completionPer1M: 14.00 },
  'gpt-5.6-terra': { promptPer1M: 1.20, completionPer1M: 4.80 },
  'gpt-5.6-luna': { promptPer1M: 0.20, completionPer1M: 0.80 },
  'gpt-5.5': { promptPer1M: 2.50, completionPer1M: 10.00 },
  'gpt-5.5-instant': { promptPer1M: 0.30, completionPer1M: 1.20 },
  'gpt-4o': { promptPer1M: 2.50, completionPer1M: 10.00 },
  'o3-mini': { promptPer1M: 1.10, completionPer1M: 4.40 },

  // Anthropic Claude Models (Fable 5 / Sonnet 4.6 2026)
  'claude-fable-5': { promptPer1M: 5.00, completionPer1M: 25.00 },
  'claude-sonnet-4.6': { promptPer1M: 3.00, completionPer1M: 15.00 },
  'claude-3-5-sonnet': { promptPer1M: 3.00, completionPer1M: 15.00 },
  'claude-3-5-haiku': { promptPer1M: 0.80, completionPer1M: 4.00 },

  // DeepSeek Models (V4 2026)
  'deepseek-v4-pro': { promptPer1M: 0.50, completionPer1M: 2.00 },
  'deepseek-v4-flash': { promptPer1M: 0.12, completionPer1M: 0.35 },
  'deepseek-v3': { promptPer1M: 0.14, completionPer1M: 0.28 },
  'deepseek-r1': { promptPer1M: 0.55, completionPer1M: 2.19 },

  // Groq Models
  'llama-3.3-70b-versatile': { promptPer1M: 0.59, completionPer1M: 0.79 },
  'llama-3.1-8b-instant': { promptPer1M: 0.05, completionPer1M: 0.08 },
  'mixtral-8x7b-32768': { promptPer1M: 0.24, completionPer1M: 0.24 },

  // xAI Grok Models
  'grok-4.5': { promptPer1M: 2.00, completionPer1M: 10.00 },
  'grok-2': { promptPer1M: 2.00, completionPer1M: 10.00 },

  // Local AI & Ollama (Llama 4 / Gemma 4 / Qwen 3.6 2026)
  'llama-4-maverick': { promptPer1M: 0.0, completionPer1M: 0.0 },
  'llama-4-scout': { promptPer1M: 0.0, completionPer1M: 0.0 },
  'gemma-4-26b': { promptPer1M: 0.0, completionPer1M: 0.0 },
  'qwen-3.6-35b': { promptPer1M: 0.0, completionPer1M: 0.0 },
  'ollama-local': { promptPer1M: 0.0, completionPer1M: 0.0 },
  'local': { promptPer1M: 0.0, completionPer1M: 0.0 }
};

export interface ResolvedAIClient {
  provider: string;
  model: string;
  apiKey: string;
  baseUrl?: string;
  apiExtraConfig?: any;
  zeroDataRetention: boolean;
  piiRedaction: boolean;
  isBYOK: boolean;
}

/**
 * Calculates estimated cost for token consumption
 */
export function calculateEstimatedCost(model: string, promptTokens: number, completionTokens: number): number {
  const rates = PROVIDER_PRICING[model.toLowerCase()] || { promptPer1M: 1.0, completionPer1M: 3.0 };
  const promptCost = (promptTokens / 1_000_000) * rates.promptPer1M;
  const completionCost = (completionTokens / 1_000_000) * rates.completionPer1M;
  return Number((promptCost + completionCost).toFixed(6));
}

/**
 * Resolves model name and BYOK credentials for a tenant based on requested tier or direct model identifier.
 */
export async function resolveTenantAIClient(
  tenantId: string,
  requestedModelOrTier?: string,
  customDb?: any
): Promise<ResolvedAIClient> {
  const db = customDb || globalPrisma;

  let mapping = {
    lowModel: 'gemini-3.1-flash-lite',
    mediumModel: 'claude-3-5-sonnet',
    highModel: 'gpt-4o',
    zeroDataRetention: true,
    piiRedaction: false
  };

  const getKeyModel = (client: any) => client?.tenantAIKey || client?.tenantAiKey || client?.TenantAIKey;
  const getMappingModel = (client: any) => client?.tenantAIMapping || client?.tenantAiMapping || client?.TenantAIMapping;

  try {
    const mappingModel = getMappingModel(db) || getMappingModel(globalPrisma);
    if (mappingModel) {
      const fetched = await mappingModel.findUnique({
        where: { tenantId }
      });
      if (fetched) {
        mapping = fetched as any;
      }
    }
  } catch (e) {
    console.warn('[AIProviderService] Could not fetch tenantAIMapping, using defaults:', e);
  }

  // 2. Resolve model name from tier or exact model string
  let targetModel = requestedModelOrTier || 'default';

  if (targetModel.toLowerCase() === 'default' || targetModel.toLowerCase() === 'low' || targetModel.toLowerCase() === 'fast') {
    targetModel = mapping.lowModel || 'gemini-3.1-flash-lite';
  } else if (targetModel.toLowerCase() === 'medium' || targetModel.toLowerCase() === 'balanced' || targetModel.toLowerCase() === 'smart') {
    targetModel = mapping.mediumModel || mapping.lowModel || 'claude-3-5-sonnet';
  } else if (targetModel.toLowerCase() === 'high' || targetModel.toLowerCase() === 'pro') {
    targetModel = mapping.highModel || 'gpt-4o';
  }

  // Determine target provider from model prefix or name
  let targetProvider = 'google';
  const lowerModel = targetModel.toLowerCase();
  if (lowerModel.startsWith('openrouter/') || lowerModel.startsWith('openrouter:') || lowerModel === 'openrouter') {
    targetProvider = 'openrouter';
  } else if (lowerModel.includes('gpt') || lowerModel.includes('o1') || lowerModel.includes('o3')) {
    targetProvider = 'openai';
  } else if (lowerModel.includes('claude')) {
    targetProvider = 'anthropic';
  } else if (lowerModel.includes('grok')) {
    targetProvider = 'xai';
  } else if (lowerModel.includes('deepseek')) {
    targetProvider = 'deepseek';
  } else if (lowerModel.includes('groq') || lowerModel.includes('llama') || lowerModel.includes('mixtral')) {
    targetProvider = 'groq';
  } else if (lowerModel.includes('azure')) {
    targetProvider = 'azure_openai';
  } else if (lowerModel.includes('bedrock')) {
    targetProvider = 'aws_bedrock';
  } else if (lowerModel.includes('ollama') || lowerModel.includes('local')) {
    targetProvider = 'ollama';
  }

  // 3. Search for active BYOK Key for this specific provider (or fall back to active OpenRouter key)
  try {
    const keyModel = getKeyModel(db) || getKeyModel(globalPrisma);
    if (keyModel) {
      let keyRecord = await keyModel.findFirst({
        where: {
          tenantId,
          provider: targetProvider,
          status: 'active'
        },
        orderBy: { isDefault: 'desc' }
      });

      // If no direct key for this provider, check for an active OpenRouter BYOK key
      if (!keyRecord && targetProvider !== 'openrouter') {
        keyRecord = await keyModel.findFirst({
          where: {
            tenantId,
            provider: 'openrouter',
            status: 'active'
          },
          orderBy: { isDefault: 'desc' }
        });
      }

      if (keyRecord) {
        try {
          const rawKey = decryptSecret(keyRecord.encryptedKey);
          
          // Auto-correct provider if key format unmistakably indicates a different provider
          let resolvedProvider = keyRecord.provider;
          if (rawKey.startsWith('AIzaSy') && resolvedProvider !== 'google') {
            resolvedProvider = 'google';
          } else if (rawKey.startsWith('sk-or-') && resolvedProvider !== 'openrouter') {
            resolvedProvider = 'openrouter';
          }

          return {
            provider: resolvedProvider,
            model: targetModel,
            apiKey: rawKey,
            baseUrl: keyRecord.baseUrl || undefined,
            apiExtraConfig: keyRecord.apiExtraConfig,
            zeroDataRetention: mapping.zeroDataRetention,
            piiRedaction: mapping.piiRedaction,
            isBYOK: true
          };
        } catch (decryptErr) {
          console.warn(`[AIProviderService] Stale key record ${keyRecord.id} could not be decrypted, skipping.`);
        }
      }
    }
  } catch (e) {
    console.warn('[AIProviderService] Could not fetch tenantAIKey, using fallback:', e);
  }

  // 4. Tier 1 Fallback to Aurora Native AI Baseline (Gemini Free Tier: gemini-3.1-flash-lite)
  const fallbackGeminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '';
  return {
    provider: 'google',
    model: 'gemini-3.1-flash-lite',
    apiKey: fallbackGeminiKey,
    zeroDataRetention: mapping.zeroDataRetention,
    piiRedaction: mapping.piiRedaction,
    isBYOK: false
  };
}

/**
 * Log usage metrics after an AI invocation
 */
export async function logAIUsageMetric(params: {
  tenantId: string;
  userId?: string;
  provider: string;
  model: string;
  tier?: string;
  feature?: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}) {
  try {
    const db = globalPrisma;
    const getMetricModel = (client: any) => client?.aiUsageMetric || client?.aIUsageMetric || client?.AIUsageMetric;
    const metricModel = getMetricModel(db);
    if (!metricModel) return;

    const totalTokens = params.promptTokens + params.completionTokens;
    const estimatedCost = calculateEstimatedCost(params.model, params.promptTokens, params.completionTokens);

    await metricModel.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        provider: params.provider,
        model: params.model,
        tier: params.tier || 'custom',
        feature: params.feature || 'chat',
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens,
        estimatedCost,
        latencyMs: params.latencyMs
      }
    });
  } catch (err: any) {
    console.error('[AIProviderService] Error logging usage metric:', err.message);
  }
}

/**
 * Maps generic or tier model names to valid OpenRouter API model identifiers.
 */
export function mapModelForOpenRouter(modelName: string): string {
  if (!modelName || modelName === 'default' || modelName === 'auto') {
    return 'google/gemini-2.0-flash-lite-001';
  }

  const raw = modelName.replace(/^openrouter[\/:]/i, '');

  // If already contains provider prefix (e.g., google/..., openai/..., anthropic/...)
  if (raw.includes('/')) {
    return raw;
  }

  const lower = raw.toLowerCase();

  // Gemini models
  if (lower.includes('gemini-2.0-flash-lite') || lower.includes('gemini-3.1-flash-lite') || lower.includes('gemini-3.5-flash') || lower.includes('flash-lite')) {
    return 'google/gemini-2.0-flash-lite-001';
  }
  if (lower.includes('gemini-2.0-flash') || lower.includes('gemini')) {
    return 'google/gemini-2.0-flash-lite-001';
  }
  if (lower.includes('gemini-3.1-pro') || lower.includes('gemini-pro')) {
    return 'google/gemini-pro-1.5';
  }

  // Claude models
  if (lower.includes('claude-3-5-haiku') || lower.includes('haiku')) {
    return 'anthropic/claude-3.5-haiku';
  }
  if (lower.includes('claude')) {
    return 'anthropic/claude-3.5-sonnet';
  }

  // OpenAI models
  if (lower.includes('mini') || lower.includes('instant') || lower.includes('luna')) {
    return 'openai/gpt-4o-mini';
  }
  if (lower.includes('gpt') || lower.includes('o1') || lower.includes('o3') || lower.includes('sol') || lower.includes('terra')) {
    return 'openai/gpt-4o';
  }

  // DeepSeek models
  if (lower.includes('r1')) {
    return 'deepseek/deepseek-r1';
  }
  if (lower.includes('deepseek')) {
    return 'deepseek/deepseek-chat';
  }

  // Llama / Groq models
  if (lower.includes('70b')) {
    return 'meta-llama/llama-3.3-70b-instruct';
  }
  if (lower.includes('llama') || lower.includes('mixtral')) {
    return 'meta-llama/llama-3.1-8b-instruct';
  }

  // Grok models
  if (lower.includes('grok')) {
    return 'x-ai/grok-2';
  }

  return raw;
}

/**
 * Universal execution runner supporting Google, xAI (Grok), Groq, OpenAI, Anthropic, DeepSeek, OpenRouter, and Ollama.
 */
export async function executeAICompletion(
  client: ResolvedAIClient,
  params: {
    contents: any[];
    systemInstruction?: string;
    tools?: any[];
    config?: Record<string, any>;
    signal?: AbortSignal;
  }
): Promise<{ candidates: any[]; text?: string; usageMetadata?: any }> {
  const throwIfAborted = () => {
    if (params.signal?.aborted) {
      const abortErr = new Error('The operation was aborted.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
  };
  throwIfAborted();

  // If provider is Google or key is a Google AI Studio key (AIzaSy...)
  if (client.provider === 'google' || !client.provider || (client.apiKey && client.apiKey.startsWith('AIzaSy'))) {
    const ai = new GoogleGenAI({ apiKey: client.apiKey });
    const googleModels = ['gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastGoogleError: any = null;
    
    for (const apiModel of googleModels) {
      throwIfAborted();
      try {
        const response = await ai.models.generateContent({
          model: apiModel,
          contents: params.contents,
          config: {
            ...(params.config || {}),
            systemInstruction: params.systemInstruction ?? params.config?.systemInstruction,
            tools: params.tools ?? params.config?.tools,
            ...(params.signal ? { abortSignal: params.signal } : {})
          }
        });
        return response as any;
      } catch (err: any) {
        if (params.signal?.aborted || err?.name === 'AbortError') {
          throw err;
        }
        lastGoogleError = err;
        const errMsg = String(err?.message || err || '');
        const errStatus = Number(err?.status || err?.code || 0);
        const isTransientOrUnavailable =
          errStatus === 429 ||
          errStatus === 503 ||
          errStatus === 500 ||
          errStatus === 404 ||
          errMsg.includes('429') ||
          errMsg.includes('503') ||
          errMsg.includes('UNAVAILABLE') ||
          errMsg.includes('high demand') ||
          errMsg.includes('overloaded') ||
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('NOT_FOUND') ||
          errMsg.includes('quota') ||
          errMsg.includes('rate limit');

        if (isTransientOrUnavailable) {
          console.warn(`[AIProviderService] Google API transient/capacity error on ${apiModel} (${errStatus || 'err'}). Rotating to next model...`);
          continue;
        }
        throw err;
      }
    }

    throwIfAborted();

    // If Google model buckets are rate-limited, failover to OpenRouter Stunt Double with clean headers
    console.warn('[AIProviderService] Google key buckets rate limited. Executing OpenRouter Stunt Double failover...');
    try {
      const openRouterApiKey = (client.apiKey && client.apiKey.startsWith('sk-or-'))
        ? client.apiKey
        : (process.env.OPENROUTER_API_KEY || client.apiKey);

      const openRouterClient: ResolvedAIClient = {
        provider: 'openrouter',
        model: 'google/gemini-2.0-flash-lite-001',
        apiKey: openRouterApiKey,
        zeroDataRetention: client.zeroDataRetention,
        piiRedaction: client.piiRedaction,
        isBYOK: false
      };
      return await executeAICompletion(openRouterClient, params);
    } catch (failoverErr: any) {
      console.warn('[AIProviderService] OpenRouter failover error:', failoverErr.message);
    }

    // Explicitly throw Google error to prevent fallthrough to OpenAI HTTP client
    throw lastGoogleError || new Error('Google GenAI rate limits exceeded on all available models.');
  }

  // Non-Google provider (xAI Grok, Groq, OpenAI, DeepSeek, OpenRouter, Anthropic, Ollama, etc.)
  const provider = client.provider.toLowerCase();

  // Guard against sending Google API keys to non-Google endpoints
  if (client.apiKey && client.apiKey.startsWith('AIzaSy') && provider !== 'google') {
    throw new Error('Attempted to execute non-Google endpoint with a Google AI Studio API key.');
  }

  // Resolve base endpoint
  let endpoint = client.baseUrl;
  if (!endpoint) {
    if (provider === 'xai') endpoint = 'https://api.x.ai/v1';
    else if (provider === 'groq') endpoint = 'https://api.groq.com/openai/v1';
    else if (provider === 'deepseek') endpoint = 'https://api.deepseek.com/v1';
    else if (provider === 'openrouter') endpoint = 'https://openrouter.ai/api/v1';
    else if (provider === 'ollama') endpoint = 'http://localhost:11434/v1';
    else if (provider === 'anthropic') endpoint = 'https://api.anthropic.com/v1';
    else if (provider === 'openai') endpoint = 'https://api.openai.com/v1';
    else throw new Error(`Unsupported provider '${provider}'. Please check model configuration in Settings > AI Services.`);
  }

  // Resolve model string
  let modelStr = client.model;
  if (provider === 'xai') {
    modelStr = client.model && client.model.includes('grok-2') ? client.model : 'grok-2-latest';
  } else if (provider === 'groq') {
    modelStr = client.model && (client.model.includes('llama') || client.model.includes('mixtral') || client.model.includes('deepseek')) 
      ? client.model 
      : 'llama-3.3-70b-versatile';
  } else if (provider === 'deepseek') {
    modelStr = client.model && client.model.includes('r1') ? 'deepseek-reasoner' : 'deepseek-chat';
  } else if (provider === 'openai') {
    modelStr = client.model || 'gpt-4o';
  } else if (provider === 'anthropic') {
    modelStr = client.model || 'claude-3-5-sonnet-latest';
  } else if (provider === 'openrouter') {
    modelStr = mapModelForOpenRouter(client.model);
  }

  // Convert contents + systemInstruction to OpenAI messages format
  const messages: any[] = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }

  for (const item of params.contents) {
    if (typeof item === 'string') {
      messages.push({ role: 'user', content: item });
      continue;
    }

    const isModel = item.role === 'model';
    let itemText = '';
    const toolCalls: any[] = [];
    const toolResponses: any[] = [];

    if (Array.isArray(item.parts)) {
      for (const part of item.parts) {
        if (part.text) {
          if (itemText) itemText += '\n';
          itemText += part.text;
        }
        if (part.functionCall) {
          const callId = part.functionCall.id || `call_${part.functionCall.name}`;
          toolCalls.push({
            id: callId,
            type: 'function',
            function: {
              name: part.functionCall.name,
              arguments: typeof part.functionCall.args === 'string'
                ? part.functionCall.args
                : JSON.stringify(part.functionCall.args || {})
            }
          });
        }
        if (part.functionResponse) {
          const callId = part.functionResponse.id || `call_${part.functionResponse.name}`;
          toolResponses.push({
            role: 'tool',
            tool_call_id: callId,
            name: part.functionResponse.name,
            content: typeof part.functionResponse.response === 'string'
              ? part.functionResponse.response
              : JSON.stringify(part.functionResponse.response || {})
          });
        }
      }
    } else if (typeof item.parts === 'string') {
      itemText = item.parts;
    } else if (item.text) {
      itemText = item.text;
    }

    if (isModel) {
      const msgObj: any = { role: 'assistant' };
      if (itemText) msgObj.content = itemText;
      if (toolCalls.length > 0) {
        msgObj.tool_calls = toolCalls;
        if (!itemText) msgObj.content = null;
      }
      if (itemText || toolCalls.length > 0) {
        messages.push(msgObj);
      }
    } else {
      if (toolResponses.length > 0) {
        for (const tr of toolResponses) {
          messages.push(tr);
        }
      } else if (itemText) {
        messages.push({ role: 'user', content: itemText });
      }
    }
  }

function normalizeJsonSchema(schema: any): any {
  if (!schema || typeof schema !== 'object') return schema;

  const newSchema: any = Array.isArray(schema) ? [] : {};
  for (const key of Object.keys(schema)) {
    let val = schema[key];
    if (key === 'type' && typeof val === 'string') {
      newSchema[key] = val.toLowerCase();
    } else if (typeof val === 'object' && val !== null) {
      newSchema[key] = normalizeJsonSchema(val);
    } else {
      newSchema[key] = val;
    }
  }

  if (newSchema.type === 'object' && !newSchema.properties) {
    newSchema.properties = {};
  }
  if (newSchema.type === 'array' && !newSchema.items) {
    newSchema.items = { type: 'string' };
  }

  return newSchema;
}

  // Convert tools to OpenAI format
  let openAiTools: any[] | undefined = undefined;
  if (params.tools && params.tools.length > 0 && params.tools[0].functionDeclarations) {
    openAiTools = params.tools[0].functionDeclarations.map((fn: any) => ({
      type: 'function',
      function: {
        name: fn.name,
        description: fn.description,
        parameters: normalizeJsonSchema(fn.parameters) || { type: 'object', properties: {} }
      }
    }));
  }

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (provider === 'anthropic') {
    if (client.apiKey) requestHeaders['x-api-key'] = client.apiKey;
    requestHeaders['anthropic-version'] = '2023-06-01';
  } else if (provider === 'openrouter') {
    requestHeaders['HTTP-Referer'] = 'https://aurora.platform';
    requestHeaders['X-Title'] = 'Aurora AI';
    if (client.apiKey && client.apiKey.startsWith('sk-or-')) {
      requestHeaders['Authorization'] = `Bearer ${client.apiKey}`;
    } else if (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.startsWith('sk-or-')) {
      requestHeaders['Authorization'] = `Bearer ${process.env.OPENROUTER_API_KEY}`;
    }
  } else {
    if (client.apiKey) {
      requestHeaders['Authorization'] = `Bearer ${client.apiKey}`;
    }
  }

  const url = provider === 'anthropic' ? `${endpoint}/messages` : `${endpoint}/chat/completions`;
  const bodyPayload: any = {
    model: modelStr,
    messages
  };

  if (openAiTools && openAiTools.length > 0) {
    bodyPayload.tools = openAiTools;
    bodyPayload.tool_choice = 'auto';
  }

  let response: any;
  let data: any;
  let attempt = 0;
  const maxRetries = 3;

  while (attempt <= maxRetries) {
    throwIfAborted();
    response = await fetch(url, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(bodyPayload),
      ...(params.signal ? { signal: params.signal } : {})
    });

    data = await response.json();

    if (response.ok) {
      break;
    }

    const errorMsg = data?.error?.message || data?.error || response.statusText;
    const failedGen = data?.error?.failed_generation;

    if (typeof errorMsg === 'string' && (errorMsg.includes('Failed to call a function') || errorMsg.includes('failed_generation'))) {
      if (failedGen && typeof failedGen === 'string') {
        console.warn(`[AIProviderService] Recovering from Groq failed_generation:`, failedGen);
        
        let fnName = '';
        let fnArgs: any = {};
        let isFnCall = false;

        const match1 = failedGen.match(/<function\((\w+)\)\s*(\{[\s\S]*?\})\s*>(?:<\/function>)?/i);
        const match2 = failedGen.match(/<function[= ]"?(\w+)"?>\s*(\{[\s\S]*?\})\s*(?:<\/function>)?/i);
        const match3 = failedGen.match(/<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/i);
        const match4 = failedGen.match(/(\w+)\s*\(\s*(\{[\s\S]*?\})\s*\)/i);

        if (match1) {
          fnName = match1[1];
          try { fnArgs = JSON.parse(match1[2]); } catch (e) {}
          isFnCall = true;
        } else if (match2) {
          fnName = match2[1];
          try { fnArgs = JSON.parse(match2[2]); } catch (e) {}
          isFnCall = true;
        } else if (match3) {
          try {
            const parsed = JSON.parse(match3[1]);
            fnName = parsed.name || parsed.function || '';
            fnArgs = parsed.arguments || parsed.args || {};
            if (fnName) isFnCall = true;
          } catch (e) {}
        } else if (match4) {
          fnName = match4[1];
          try { fnArgs = JSON.parse(match4[2]); } catch (e) {}
          if (fnName) isFnCall = true;
        }

        if (isFnCall && fnName) {
          return {
            candidates: [{
              content: {
                parts: [{
                  functionCall: {
                    id: `call_${fnName}_${Math.random().toString(36).substring(2, 7)}`,
                    name: fnName,
                    args: fnArgs
                  }
                }]
              }
            }]
          };
        }

        if (failedGen.trim()) {
          return {
            candidates: [{
              content: {
                parts: [{
                  text: failedGen
                }]
              }
            }]
          };
        }
      }

      if (bodyPayload.tools && attempt < maxRetries) {
        console.warn(`[AIProviderService] Groq failed to call function. Retrying prompt without native tool binding...`);
        delete bodyPayload.tools;
        delete bodyPayload.tool_choice;
        attempt++;
        continue;
      }
    }

    const is429 = response.status === 429 || (typeof errorMsg === 'string' && (errorMsg.includes('429') || errorMsg.includes('Rate limit') || errorMsg.includes('TPM')));

    if (is429) {
      if (provider !== 'openrouter') {
        const openRouterKey = (client.apiKey && client.apiKey.startsWith('sk-or-'))
          ? client.apiKey
          : (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.startsWith('sk-or-') ? process.env.OPENROUTER_API_KEY : '');

        if (openRouterKey) {
          console.warn(`[AIProviderService] ${provider.toUpperCase()} 429 rate limit hit. Attempting OpenRouter failover for model ${client.model}...`);
          try {
            const openRouterClient: ResolvedAIClient = {
              provider: 'openrouter',
              model: client.model,
              apiKey: openRouterKey,
              zeroDataRetention: client.zeroDataRetention,
              piiRedaction: client.piiRedaction,
              isBYOK: false
            };
            return await executeAICompletion(openRouterClient, params);
          } catch (failoverErr: any) {
            console.warn('[AIProviderService] OpenRouter failover error:', failoverErr.message);
          }
        }
      }

      throw new Error(`${provider.toUpperCase()} rate limit reached for model ${client.model}. Please wait 15 seconds or enter your own BYOK API key in Settings > AI Services for unlimited requests.`);
    }

    throw new Error(`[${provider.toUpperCase()} API Error ${response.status}]: ${errorMsg}`);
  }

  // Map response back to candidate structure
  const choice = data.choices?.[0];
  const parts: any[] = [];

  let rawContent = choice?.message?.content || "";

  // Check for inline function call syntax like <function(name){json}></function> or <function(name){json}/>
  const fnMatch = rawContent && rawContent.match(/<function\((\w+)\)\s*(\{[\s\S]*?\})\s*>(?:\s*<\/function>)?/i);
  if (fnMatch) {
    const fnName = fnMatch[1];
    let fnArgs = {};
    try {
      fnArgs = JSON.parse(fnMatch[2]);
    } catch (e) {}

    parts.push({
      functionCall: {
        id: `call_${fnName}_${Math.random().toString(36).substring(2, 7)}`,
        name: fnName,
        args: fnArgs
      }
    });
  }

  // Strip all <function(...)>...</function> XML tags from rawContent
  if (rawContent) {
    rawContent = rawContent
      .replace(/<function\([\s\S]*?<\/function>/gi, '')
      .replace(/<function\([\s\S]*$/gi, '')
      .replace(/<\/function>/gi, '')
      .trim();

    if (rawContent) {
      parts.unshift({ text: rawContent });
    }
  }

  if (choice?.message?.tool_calls) {
    for (const tc of choice.message.tool_calls) {
      let parsedArgs = {};
      try {
        parsedArgs = typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments) : tc.function.arguments;
      } catch (e) {}
      parts.push({
        functionCall: {
          id: tc.id,
          name: tc.function.name,
          args: parsedArgs
        }
      });
    }
  }

  if (parts.length === 0) {
    parts.push({ text: "Aurora is an enterprise operating platform with AI-driven workflow automations, custom modules, data analytics, and BYOK capabilities." });
  }

  return {
    candidates: [{
      content: { parts }
    }]
  };
}
