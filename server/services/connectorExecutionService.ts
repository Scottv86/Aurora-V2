import { globalPrisma } from '../lib/prisma';
import { safeFetch } from '../lib/ssrfGuard';
import { decryptSecret } from '../lib/crypto';

export interface ConnectorRetryPolicy {
  maxRetries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  retryStatusCodes?: number[];
}

export interface ConnectorAuthConfig {
  type?: 'none' | 'bearer' | 'apikey' | 'basic' | 'oauth2_client_credentials' | 'custom_headers';
  headerName?: string;
  queryParamName?: string;
  prefix?: string;
  secretKey?: string;
  usernameSecretKey?: string;
  passwordSecretKey?: string;
  tokenUrl?: string;
  scope?: string;
}

export interface ConnectorActionDef {
  id: string;
  name: string;
  description?: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: any;
  inputs?: Array<{ name: string; label: string; type: string; required?: boolean; description?: string }>;
  outputs?: Array<{ name: string; label: string; type: string; description?: string }>;
}

export interface ExecuteConnectorOptions {
  db: any;
  tenantId: string;
  connectorId: string;
  payload?: Record<string, any>;
  moduleId?: string;
  actionId?: string;
  test?: boolean;
  noReshape?: boolean;
  allowInactiveForTest?: boolean;
  source?: 'proxy' | 'automation' | 'workflow' | 'test';
}

export interface ExecuteConnectorResult {
  success: boolean;
  connectorId: string;
  connectorName: string;
  actionId?: string;
  httpStatus: number;
  durationMs: number;
  attempts: number;
  timestamp: string;
  data: any;
  reshaped?: boolean;
  originalData?: any;
  requestPreview?: {
    method: string;
    url: string;
    headers: Record<string, string>;
  };
  error?: string;
}

const SENSITIVE_HEADER_KEYS = new Set([
  'authorization',
  'x-api-key',
  'api-key',
  'apikey',
  'x-auth-token',
  'x-access-token',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-aurora-signature',
]);

// In-memory short-lived OAuth2 client_credentials token cache keyed by tenantId:connectorId
const oauthTokenCache = new Map<string, { accessToken: string; expiresAt: number }>();

export function redactString(input: string, secretValues: string[]): string {
  if (!input || typeof input !== 'string') return input;
  let result = input;
  for (const secret of secretValues) {
    if (secret && secret.length >= 4) {
      result = result.split(secret).join('••••••••');
    }
  }
  return result;
}

export function redactHeaders(
  headers: Record<string, string>,
  secretValues: string[]
): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lower = k.toLowerCase();
    if (
      SENSITIVE_HEADER_KEYS.has(lower) ||
      lower.includes('secret') ||
      lower.includes('token') ||
      lower.includes('password') ||
      lower.includes('key')
    ) {
      safe[k] = '•••••••• (redacted)';
    } else {
      safe[k] = redactString(String(v), secretValues);
    }
  }
  return safe;
}

export function redactUrl(rawUrl: string, secretValues: string[]): string {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    for (const [key] of parsed.searchParams.entries()) {
      const lower = key.toLowerCase();
      if (
        lower.includes('key') ||
        lower.includes('token') ||
        lower.includes('secret') ||
        lower.includes('password') ||
        lower.includes('auth')
      ) {
        parsed.searchParams.set(key, 'REDACTED');
      }
    }
    return redactString(parsed.toString(), secretValues);
  } catch {
    return redactString(rawUrl, secretValues);
  }
}

export const TENANT_CONFIG_OVERRIDE_KEY = '__tenant_config_override__';

/**
 * Real declarative HTTP defaults for built-in Official connectors when DB config is blank.
 */
export function getOfficialConnectorDefaultConfig(connector: { id?: string; name?: string }): Record<string, any> {
  const haystack = `${connector.id || ''} ${connector.name || ''}`.toLowerCase();
  if (haystack.includes('google') && haystack.includes('map')) {
    return {
      url: 'https://maps.googleapis.com/maps/api/geocode/json?address={{address}}&key={{apiKey}}',
      method: 'GET',
      auth: { type: 'apikey', queryParamName: 'key', secretKey: 'apiKey' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('stripe')) {
    return {
      url: 'https://api.stripe.com/v1/payment_intents',
      method: 'POST',
      auth: { type: 'bearer', secretKey: 'secretKey' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('slack')) {
    return {
      url: 'https://slack.com/api/chat.postMessage',
      method: 'POST',
      auth: { type: 'bearer', secretKey: 'botToken' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('sendgrid')) {
    return {
      url: 'https://api.sendgrid.com/v3/mail/send',
      method: 'POST',
      auth: { type: 'bearer', secretKey: 'apiKey' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('salesforce')) {
    return {
      url: 'https://{{instanceUrl}}/services/data/v59.0/query?q={{query}}',
      method: 'GET',
      auth: { type: 'oauth2_client_credentials' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('zipcode') || haystack.includes('zip-code') || haystack.includes('zip code')) {
    return {
      url: 'http://api.zippopotam.us/us/{{zipcode}}',
      method: 'GET',
      auth: { type: 'none' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('open-meteo') || haystack.includes('weather')) {
    return {
      url: 'https://api.open-meteo.com/v1/forecast?latitude={{latitude}}&longitude={{longitude}}&current_weather=true',
      method: 'GET',
      auth: { type: 'none' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  if (haystack.includes('webhook')) {
    return {
      url: '{{targetUrl}}',
      method: 'POST',
      auth: { type: 'none' },
      version: '1.0.0',
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    };
  }
  return {};
}

export function extractTenantConfigOverride(secrets: Array<{ secretKey: string; secretValue: string }> = []): {
  config?: Record<string, any>;
  ioSchema?: Record<string, any>;
} | null {
  const row = secrets.find((s) => s.secretKey === TENANT_CONFIG_OVERRIDE_KEY);
  if (!row?.secretValue) return null;
  try {
    const raw = decryptSecret(row.secretValue);
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(row.secretValue);
    } catch {
      return null;
    }
  }
}

export function mergeConnectorEffectiveConfig(
  connector: any,
  override?: { config?: Record<string, any>; ioSchema?: Record<string, any> } | null
) {
  const officialDefaults = !connector?.isCustom ? getOfficialConnectorDefaultConfig(connector) : {};
  const baseConfig = sanitizeConnectorConfig(connector?.config);
  const overrideConfig = override?.config ? sanitizeConnectorConfig(override.config) : {};
  const mergedConfig = {
    ...officialDefaults,
    ...baseConfig,
    ...overrideConfig,
    ...(overrideConfig.auth || baseConfig.auth || officialDefaults.auth
      ? { auth: { ...(officialDefaults.auth || {}), ...(baseConfig.auth || {}), ...(overrideConfig.auth || {}) } }
      : {}),
    ...(overrideConfig.retryPolicy || baseConfig.retryPolicy || officialDefaults.retryPolicy
      ? {
          retryPolicy: {
            ...(officialDefaults.retryPolicy || {}),
            ...(baseConfig.retryPolicy || {}),
            ...(overrideConfig.retryPolicy || {}),
          },
        }
      : {}),
  };
  const mergedIoSchema = {
    ...((connector?.ioSchema as any) || {}),
    ...(override?.ioSchema || {}),
  };
  return { config: mergedConfig, ioSchema: mergedIoSchema };
}

export function sanitizeConnectorConfig(rawConfig: any): Record<string, any> {
  const cfg = rawConfig && typeof rawConfig === 'object' ? { ...rawConfig } : {};
  // Strip any legacy arbitrary code execution field
  if ('edgeFunctionLogic' in cfg) {
    delete cfg.edgeFunctionLogic;
  }
  return cfg;
}

function replacePlaceholders(
  str: string,
  payload: Record<string, any>,
  secrets: Record<string, string>
): string {
  if (!str || typeof str !== 'string') return str;
  let temp = str;
  for (const [k, v] of Object.entries(payload || {})) {
    if (v === undefined || v === null) continue;
    const val = typeof v === 'object' ? JSON.stringify(v) : String(v);
    temp = temp.replace(new RegExp(`{{\\s*${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*}}`, 'g'), val);
  }
  for (const [k, v] of Object.entries(secrets || {})) {
    if (v === undefined || v === null) continue;
    temp = temp.replace(new RegExp(`{{\\s*${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*}}`, 'g'), String(v));
  }
  return temp;
}

async function resolveOAuth2ClientCredentialsToken(
  tenantId: string,
  connectorId: string,
  auth: ConnectorAuthConfig,
  secrets: Record<string, string>
): Promise<string> {
  const cacheKey = `${tenantId}:${connectorId}`;
  const cached = oauthTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 30_000) {
    return cached.accessToken;
  }

  const tokenUrl = auth.tokenUrl || secrets.tokenUrl || secrets.token_url;
  const clientId = secrets.clientId || secrets.client_id;
  const clientSecret = secrets.clientSecret || secrets.client_secret;

  if (!tokenUrl || !clientId || !clientSecret) {
    throw new Error('OAuth 2.0 configuration incomplete: tokenUrl, clientId, and clientSecret are required.');
  }

  const form = new URLSearchParams();
  form.set('grant_type', 'client_credentials');
  form.set('client_id', clientId);
  form.set('client_secret', clientSecret);
  if (auth.scope) form.set('scope', auth.scope);

  const tokenRes = await safeFetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`OAuth 2.0 token exchange failed (HTTP ${tokenRes.status}): ${errText.slice(0, 200)}`);
  }

  const tokenJson: any = await tokenRes.json();
  if (!tokenJson.access_token) {
    throw new Error('OAuth 2.0 token endpoint did not return an access_token.');
  }

  const expiresInSec = Number(tokenJson.expires_in) || 3600;
  oauthTokenCache.set(cacheKey, {
    accessToken: tokenJson.access_token,
    expiresAt: Date.now() + expiresInSec * 1000,
  });

  return tokenJson.access_token;
}

async function createRedactedConnectorLog(
  db: any,
  tenantId: string,
  connectorId: string,
  connectorName: string,
  moduleId: string | undefined,
  payload: any,
  response: any,
  status: 'SUCCESS' | 'ERROR',
  errorMessage?: string,
  metadata?: any,
  secretValues: string[] = []
) {
  try {
    let moduleName: string | null = null;
    if (moduleId) {
      const moduleRecord = await db.module.findUnique({
        where: { id: moduleId },
        select: { name: true },
      });
      if (moduleRecord) moduleName = moduleRecord.name;
    }

    const safePayloadStr = redactString(JSON.stringify(payload || {}), secretValues);
    const safePayload = JSON.parse(safePayloadStr);

    let safeResponse: any = null;
    if (response !== null && response !== undefined) {
      const respStr = redactString(JSON.stringify(response), secretValues);
      // Cap logged response size at 32KB to prevent DB bloat
      safeResponse = respStr.length > 32768
        ? { _truncated: true, preview: respStr.slice(0, 4096) }
        : JSON.parse(respStr);
    }

    await db.connectorLog.create({
      data: {
        tenantId,
        connectorId,
        connectorName,
        moduleId: moduleId || null,
        moduleName,
        payload: {
          params: safePayload,
          metadata: metadata || {},
        },
        response: safeResponse,
        status,
        errorMessage: errorMessage ? redactString(errorMessage, secretValues) : null,
      },
    });
  } catch (logErr) {
    console.error('[ConnectorLog] Failed to persist log entry:', logErr);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await safeFetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function executeConnectorRequest(
  opts: ExecuteConnectorOptions
): Promise<ExecuteConnectorResult> {
  const {
    db,
    tenantId,
    connectorId,
    payload = {},
    moduleId,
    actionId,
    test = false,
    noReshape = false,
    allowInactiveForTest = false,
    source = 'proxy',
  } = opts;

  const startedAt = Date.now();

  // 1. Fetch connector with strict tenant isolation
  const connector = await globalPrisma.nexusConnector.findUnique({
    where: { id: connectorId },
  });

  if (!connector || (connector.tenantId !== null && connector.tenantId !== tenantId)) {
    throw Object.assign(new Error('Connector not found'), { status: 404 });
  }

  // 2. Fetch tenant activation and secrets
  const tenantConnector = await db.tenantConnector.findUnique({
    where: { tenantId_connectorId: { tenantId, connectorId } },
    include: { secrets: true },
  });

  if (!tenantConnector?.isActive && !(test && allowInactiveForTest)) {
    throw Object.assign(
      new Error(`Connector "${connector.name}" is not active for this workspace. Activate it in Integrations Studio first.`),
      { status: 403 }
    );
  }

  const tenantOverride = extractTenantConfigOverride(tenantConnector?.secrets || []);
  const secrets: Record<string, string> = {};
  const secretValues: string[] = [];
  (tenantConnector?.secrets || []).forEach((s: any) => {
    if (s.secretKey === TENANT_CONFIG_OVERRIDE_KEY) return;
    let decrypted = s.secretValue;
    try {
      decrypted = decryptSecret(s.secretValue);
    } catch {
      // Legacy plaintext fallback
    }
    secrets[s.secretKey] = decrypted;
    if (decrypted) secretValues.push(decrypted);
  });

  const { config: connectorConfig, ioSchema } = mergeConnectorEffectiveConfig(connector, tenantOverride);

  // Resolve target action (supports multi-action connectors or default single endpoint)
  const actions: ConnectorActionDef[] = Array.isArray(connectorConfig.actions) ? connectorConfig.actions : [];
  const selectedAction = actionId ? actions.find((a) => a.id === actionId) : actions[0];

  const rawEndpointUrl =
    selectedAction?.url ||
    connectorConfig.url ||
    ioSchema.endpointUrl ||
    secrets.targetUrl ||
    '';

  if (!rawEndpointUrl || typeof rawEndpointUrl !== 'string') {
    const msg = `Connector "${connector.name}" does not have a valid HTTP endpoint URL configured. Configure the endpoint in Integrations Studio -> Endpoints & Schema.`;
    await createRedactedConnectorLog(
      db,
      tenantId,
      connectorId,
      connector.name,
      moduleId,
      payload,
      null,
      'ERROR',
      msg,
      { isTest: test, source, actionId, durationMs: Date.now() - startedAt, httpStatus: 400 },
      secretValues
    );
    throw Object.assign(new Error(msg), { status: 400 });
  }

  const connectorHaystack = `${connector.id || ''} ${connector.name || ''}`.toLowerCase();
  const isOfficialZipcodeConnector =
    !connector.isCustom &&
    (connectorHaystack.includes('zipcode') ||
      connectorHaystack.includes('zip-code') ||
      connectorHaystack.includes('zip code'));

  const effectivePayload: Record<string, any> = { ...(payload || {}) };
  if (isOfficialZipcodeConnector) {
    const rawZip = effectivePayload.zipcode ?? effectivePayload.zip ?? effectivePayload.query ?? (test ? '90210' : '');
    const trimmedZip = String(rawZip ?? '').trim();
    if (!trimmedZip) {
      return {
        success: true,
        connectorId: connector.id,
        connectorName: connector.name,
        actionId: selectedAction?.id || actionId,
        httpStatus: 200,
        durationMs: Date.now() - startedAt,
        attempts: 0,
        timestamp: new Date().toISOString(),
        data: [],
      };
    }
    effectivePayload.zipcode = encodeURIComponent(trimmedZip);
  }

  const method = (selectedAction?.method || connectorConfig.method || ioSchema.method || 'GET').toUpperCase();
  let targetUrlStr = replacePlaceholders(rawEndpointUrl, effectivePayload, secrets);

  // Build headers
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (method !== 'GET' && method !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
  }

  // Apply structured authentication
  const authConfig: ConnectorAuthConfig = connectorConfig.auth || {
    type: ioSchema.authType || 'none',
  };

  if (authConfig.type === 'bearer') {
    const tokenKey = authConfig.secretKey || 'api_token';
    const tokenVal = secrets[tokenKey] || secrets.botToken || secrets.apiKey || secrets.secretKey || secrets.token;
    if (tokenVal) {
      headers['Authorization'] = `${authConfig.prefix || 'Bearer'} ${tokenVal}`.trim();
    }
  } else if (authConfig.type === 'apikey') {
    const keyName = authConfig.secretKey || 'api_key';
    const keyVal = secrets[keyName] || secrets.apiKey || secrets.api_key;
    if (keyVal) {
      if (authConfig.queryParamName) {
        const u = new URL(targetUrlStr);
        u.searchParams.set(authConfig.queryParamName, keyVal);
        targetUrlStr = u.toString();
      } else {
        headers[authConfig.headerName || 'X-API-Key'] = keyVal;
      }
    }
  } else if (authConfig.type === 'basic') {
    const userVal = secrets[authConfig.usernameSecretKey || 'username'] || '';
    const passVal = secrets[authConfig.passwordSecretKey || 'password'] || '';
    if (userVal || passVal) {
      const encoded = Buffer.from(`${userVal}:${passVal}`).toString('base64');
      headers['Authorization'] = `Basic ${encoded}`;
      secretValues.push(encoded);
    }
  } else if (authConfig.type === 'oauth2_client_credentials') {
    const accessToken = await resolveOAuth2ClientCredentialsToken(tenantId, connectorId, authConfig, secrets);
    secretValues.push(accessToken);
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  // Merge custom headers (connector-level then action-level)
  const rawHeaders = {
    ...(connectorConfig.headers && typeof connectorConfig.headers === 'object' ? connectorConfig.headers : {}),
    ...(selectedAction?.headers && typeof selectedAction.headers === 'object' ? selectedAction.headers : {}),
  };
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (v !== undefined && v !== null) {
      headers[k] = replacePlaceholders(String(v), payload, secrets);
    }
  }

  // Build request body
  let body: string | undefined = undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const templateBody = selectedAction?.body !== undefined ? selectedAction.body : connectorConfig.body;
    if (templateBody !== undefined && templateBody !== null && templateBody !== '') {
      if (typeof templateBody === 'string') {
        body = replacePlaceholders(templateBody, payload, secrets);
      } else {
        body = replacePlaceholders(JSON.stringify(templateBody), payload, secrets);
      }
    } else if (payload && Object.keys(payload).length > 0) {
      body = JSON.stringify(payload);
    }
  }

  // Retry & timeout policy
  const retryPolicy: ConnectorRetryPolicy = connectorConfig.retryPolicy || {};
  const maxRetries = Math.min(Math.max(Number(retryPolicy.maxRetries ?? 2), 0), 5);
  const baseDelayMs = Math.min(Math.max(Number(retryPolicy.baseDelayMs ?? 500), 100), 5000);
  const timeoutMs = Math.min(Math.max(Number(retryPolicy.timeoutMs ?? 15000), 1000), 60000);
  const retryStatusCodes = new Set(retryPolicy.retryStatusCodes || [429, 500, 502, 503, 504]);

  const safeUrlPreview = redactUrl(targetUrlStr, secretValues);
  const safeHeadersPreview = redactHeaders(headers, secretValues);

  let lastError: Error | null = null;
  let httpStatus = 0;
  let attempts = 0;
  let rawResultData: any = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    attempts = attempt;
    try {
      const fetchRes = await fetchWithTimeout(targetUrlStr, { method, headers, body }, timeoutMs);
      httpStatus = fetchRes.status;

      if (!fetchRes.ok) {
        const errText = await fetchRes.text().catch(() => '');
        const shouldRetry = retryStatusCodes.has(fetchRes.status) && attempt <= maxRetries;
        if (shouldRetry) {
          const delay = baseDelayMs * Math.pow(2, attempt - 1);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw new Error(`Upstream API returned HTTP ${fetchRes.status}: ${errText.slice(0, 500)}`);
      }

      const contentType = fetchRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        rawResultData = await fetchRes.json();
      } else {
        const textBody = await fetchRes.text();
        try {
          rawResultData = JSON.parse(textBody);
        } catch {
          rawResultData = { rawText: textBody };
        }
      }
      lastError = null;
      break;
    } catch (err: any) {
      lastError = err?.name === 'AbortError'
        ? new Error(`Request timed out after ${timeoutMs}ms`)
        : err;
      const isNetworkOrTimeout = err?.name === 'AbortError' || err?.code === 'ECONNRESET' || err?.code === 'ETIMEDOUT';
      if (isNetworkOrTimeout && attempt <= maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      break;
    }
  }

  const durationMs = Date.now() - startedAt;
  const logMeta = {
    isTest: test,
    source,
    actionId: selectedAction?.id || actionId || null,
    httpStatus,
    durationMs,
    attempts,
    requestMethod: method,
    requestUrl: safeUrlPreview,
    requestHeaders: safeHeadersPreview,
  };

  if (lastError) {
    await createRedactedConnectorLog(
      db,
      tenantId,
      connectorId,
      connector.name,
      moduleId,
      payload,
      null,
      'ERROR',
      lastError.message || String(lastError),
      logMeta,
      secretValues
    );
    throw Object.assign(new Error(lastError.message || 'Connector execution failed'), {
      status: httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502,
      durationMs,
      attempts,
      requestPreview: { method, url: safeUrlPreview, headers: safeHeadersPreview },
    });
  }

  if (
    isOfficialZipcodeConnector &&
    rawResultData &&
    Array.isArray(rawResultData.places) &&
    rawResultData.places.length > 0
  ) {
    const place = rawResultData.places[0];
    rawResultData = {
      ...rawResultData,
      placeName: place['place name'] || '',
      state: place.state || '',
      stateAbbreviation: place['state abbreviation'] || '',
      latitude: place.latitude || '',
      longitude: place.longitude || '',
      postCode: rawResultData['post code'] || '',
      country: rawResultData.country || '',
      countryAbbreviation: rawResultData['country abbreviation'] || '',
    };
  }

  const baseResult: ExecuteConnectorResult = {
    success: true,
    connectorId: connector.id,
    connectorName: connector.name,
    actionId: selectedAction?.id || actionId,
    httpStatus: httpStatus || 200,
    durationMs,
    attempts,
    timestamp: new Date().toISOString(),
    data: rawResultData,
    requestPreview: {
      method,
      url: safeUrlPreview,
      headers: safeHeadersPreview,
    },
  };

  // Apply module field mappings when moduleId is provided and noReshape is false
  if (moduleId && !noReshape && rawResultData && typeof rawResultData === 'object') {
    const moduleRec = await db.module.findUnique({ where: { id: moduleId } });
    if (moduleRec) {
      const modCfg = (moduleRec.config as any) || {};
      const mappings = modCfg.connectorMappings?.[connectorId];
      if (mappings && typeof mappings === 'object') {
        const reshapedData: Record<string, any> = {};
        for (const [sourceKey, targetFieldId] of Object.entries(mappings)) {
          if (targetFieldId && rawResultData[sourceKey] !== undefined) {
            reshapedData[String(targetFieldId)] = rawResultData[sourceKey];
          }
        }
        baseResult.reshaped = true;
        baseResult.originalData = rawResultData;
        baseResult.data = reshapedData;
      }
    }
  }

  await createRedactedConnectorLog(
    db,
    tenantId,
    connectorId,
    connector.name,
    moduleId,
    payload,
    baseResult.data,
    'SUCCESS',
    undefined,
    logMeta,
    secretValues
  );

  return baseResult;
}

/**
 * Parse a cURL command into a declarative REST connector configuration.
 */
export function parseCurlCommand(curlStr: string) {
  const cleaned = curlStr.replace(/\\\r?\n/g, ' ').trim();
  const urlMatch = cleaned.match(/https?:\/\/[^\s'"]+/);
  const url = urlMatch ? urlMatch[0] : '';

  let method = 'GET';
  const methodMatch = cleaned.match(/(?:-X|--request)\s+['"]?([A-Z]+)['"]?/i);
  if (methodMatch) {
    method = methodMatch[1].toUpperCase();
  } else if (/(?:-d|--data|--data-raw|--data-binary)\s+/.test(cleaned)) {
    method = 'POST';
  }

  const headers: Record<string, string> = {};
  const headerRegex = /(?:-H|--header)\s+['"]([^'"]+)['"]/g;
  let hMatch: RegExpExecArray | null;
  let authType: ConnectorAuthConfig['type'] = 'none';
  let authHeaderName = 'X-API-Key';

  while ((hMatch = headerRegex.exec(cleaned)) !== null) {
    const idx = hMatch[1].indexOf(':');
    if (idx > 0) {
      const k = hMatch[1].slice(0, idx).trim();
      const v = hMatch[1].slice(idx + 1).trim();
      const lower = k.toLowerCase();
      if (lower === 'authorization' && /^bearer\s+/i.test(v)) {
        authType = 'bearer';
      } else if (lower === 'authorization' && /^basic\s+/i.test(v)) {
        authType = 'basic';
      } else if (lower === 'x-api-key' || lower === 'api-key' || lower === 'apikey') {
        authType = 'apikey';
        authHeaderName = k;
      } else {
        headers[k] = v;
      }
    }
  }

  let body: any = undefined;
  const dataMatch = cleaned.match(/(?:-d|--data|--data-raw|--data-binary)\s+'([^']*)'/) ||
    cleaned.match(/(?:-d|--data|--data-raw|--data-binary)\s+"([^"]*)"/);
  if (dataMatch) {
    try {
      body = JSON.parse(dataMatch[1]);
    } catch {
      body = dataMatch[1];
    }
  }

  // Infer inputs from JSON body keys or query params
  const inputs: Array<{ name: string; label: string; type: string; required?: boolean }> = [];
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    for (const [k, v] of Object.entries(body)) {
      inputs.push({
        name: k,
        label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        type: typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string',
        required: false,
      });
    }
  }

  let suggestedName = 'Imported REST Connector';
  if (url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^api\./, '').split('.')[0];
      suggestedName = `${host.charAt(0).toUpperCase() + host.slice(1)} API`;
    } catch {}
  }

  return {
    name: suggestedName,
    method,
    url,
    headers,
    body,
    auth: { type: authType, headerName: authHeaderName },
    inputs,
  };
}

/**
 * Parse an OpenAPI 3.x or Swagger 2.0 JSON document into a multi-action connector definition.
 */
export function parseOpenApiSpec(spec: any) {
  if (!spec || typeof spec !== 'object' || !spec.paths) {
    throw new Error('Invalid OpenAPI specification: missing "paths" object.');
  }

  const title = spec.info?.title || 'OpenAPI Connector';
  const version = spec.info?.version || '1.0.0';
  const description = spec.info?.description || `Imported from OpenAPI ${version}`;

  let baseUrl = '';
  if (Array.isArray(spec.servers) && spec.servers[0]?.url) {
    baseUrl = String(spec.servers[0].url).replace(/\/$/, '');
  } else if (spec.host) {
    const scheme = Array.isArray(spec.schemes) && spec.schemes[0] ? spec.schemes[0] : 'https';
    baseUrl = `${scheme}://${spec.host}${spec.basePath || ''}`.replace(/\/$/, '');
  }

  // Detect security scheme
  let auth: ConnectorAuthConfig = { type: 'none' };
  const secSchemes = spec.components?.securitySchemes || spec.securityDefinitions || {};
  const firstScheme: any = Object.values(secSchemes)[0];
  if (firstScheme) {
    if (firstScheme.type === 'http' && firstScheme.scheme === 'bearer') {
      auth = { type: 'bearer' };
    } else if (firstScheme.type === 'http' && firstScheme.scheme === 'basic') {
      auth = { type: 'basic' };
    } else if (firstScheme.type === 'apiKey') {
      auth = {
        type: 'apikey',
        headerName: firstScheme.in === 'header' ? firstScheme.name : undefined,
        queryParamName: firstScheme.in === 'query' ? firstScheme.name : undefined,
      };
    } else if (firstScheme.type === 'oauth2') {
      const tokenUrl =
        firstScheme.flows?.clientCredentials?.tokenUrl ||
        firstScheme.tokenUrl ||
        '';
      auth = { type: 'oauth2_client_credentials', tokenUrl };
    }
  }

  const actions: ConnectorActionDef[] = [];
  const validMethods = ['get', 'post', 'put', 'patch', 'delete'];

  for (const [pathKey, pathItem] of Object.entries<any>(spec.paths)) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    for (const method of validMethods) {
      const op = pathItem[method];
      if (!op) continue;
      if (actions.length >= 25) break;

      const opId = op.operationId || `${method}_${pathKey.replace(/[^a-zA-Z0-9]+/g, '_')}`;
      const normalizedPath = pathKey.replace(/\{([^}]+)\}/g, '{{$1}}');
      const fullUrl = baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;

      const inputs: Array<{ name: string; label: string; type: string; required?: boolean; description?: string }> = [];
      for (const param of op.parameters || []) {
        if (!param?.name) continue;
        inputs.push({
          name: param.name,
          label: param.name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
          type: param.schema?.type || param.type || 'string',
          required: Boolean(param.required),
          description: param.description,
        });
      }

      const reqProps =
        op.requestBody?.content?.['application/json']?.schema?.properties || {};
      for (const [propName, propDef] of Object.entries<any>(reqProps)) {
        inputs.push({
          name: propName,
          label: propName.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
          type: propDef?.type || 'string',
          required: Array.isArray(op.requestBody?.content?.['application/json']?.schema?.required)
            ? op.requestBody.content['application/json'].schema.required.includes(propName)
            : false,
          description: propDef?.description,
        });
      }

      const outputs: Array<{ name: string; label: string; type: string; description?: string }> = [];
      const respSchema =
        op.responses?.['200']?.content?.['application/json']?.schema ||
        op.responses?.['201']?.content?.['application/json']?.schema ||
        op.responses?.['200']?.schema;
      const respProps = respSchema?.properties || respSchema?.items?.properties || {};
      for (const [propName, propDef] of Object.entries<any>(respProps)) {
        outputs.push({
          name: propName,
          label: propName.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
          type: propDef?.type || 'string',
          description: propDef?.description,
        });
      }

      actions.push({
        id: opId,
        name: op.summary || `${method.toUpperCase()} ${pathKey}`,
        description: op.description,
        method: method.toUpperCase(),
        url: fullUrl,
        inputs,
        outputs,
      });
    }
  }

  const primary = actions[0];
  return {
    name: title,
    version,
    description,
    category: 'OpenAPI Integration',
    icon: 'Globe',
    config: {
      url: primary?.url || baseUrl,
      method: primary?.method || 'GET',
      auth,
      version,
      actions,
      retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    },
    ioSchema: {
      inputs: primary?.inputs || [],
      outputs: primary?.outputs || [],
      config:
        auth.type === 'bearer'
          ? [{ name: 'api_token', label: 'Bearer Token', type: 'password', description: 'Authorization Bearer token' }]
          : auth.type === 'apikey'
            ? [{ name: 'api_key', label: 'API Key', type: 'password', description: `${auth.headerName || auth.queryParamName || 'X-API-Key'} value` }]
            : auth.type === 'basic'
              ? [
                  { name: 'username', label: 'Username', type: 'text', description: 'Basic auth username' },
                  { name: 'password', label: 'Password', type: 'password', description: 'Basic auth password' },
                ]
              : auth.type === 'oauth2_client_credentials'
                ? [
                    { name: 'clientId', label: 'OAuth Client ID', type: 'text', description: 'OAuth 2.0 Client ID' },
                    { name: 'clientSecret', label: 'OAuth Client Secret', type: 'password', description: 'OAuth 2.0 Client Secret' },
                    { name: 'tokenUrl', label: 'Token URL', type: 'text', description: auth.tokenUrl || 'https://auth.example.com/oauth/token' },
                  ]
                : [],
    },
  };
}
