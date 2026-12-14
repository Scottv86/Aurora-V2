import crypto from 'crypto';
import net from 'net';

/**
 * Validates that an outbound HTTP/HTTPS URL does not target localhost,
 * private RFC1918 networks, link-local / cloud metadata IPs, or non-HTTP schemes.
 */
export function assertSafeOutboundUrl(rawUrl: string): URL {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Outbound URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid outbound URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked outbound URL protocol "${parsed.protocol}". Only http and https are allowed.`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  // Block localhost and internal hostnames
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error(`Blocked outbound request to restricted host "${host}".`);
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    const isBlocked =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) || // Cloud metadata / link-local
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127); // CGNAT
    if (isBlocked) {
      throw new Error(`Blocked outbound request to private or link-local IP "${host}".`);
    }
  } else if (ipVersion === 6) {
    const normalized = host.toLowerCase();
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:169.254.') ||
      normalized.startsWith('::ffff:192.168.')
    ) {
      throw new Error(`Blocked outbound request to private IPv6 address "${host}".`);
    }
  }

  return parsed;
}

const SECRET_HEADER_PATTERNS = [/authorization/i, /api[-_]?key/i, /token/i, /secret/i, /cookie/i, /password/i];
const PII_KEY_PATTERNS = [/password/i, /ssn/i, /tax[_-]?id/i, /credit[_-]?card/i, /cvv/i, /secret/i, /token/i, /api[_-]?key/i];
const REDACTED_MARKER = '••••••••';

/**
 * Strips sensitive query parameters (token, key, secret, sig) from a URL before logging.
 */
export function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    for (const key of Array.from(u.searchParams.keys())) {
      if (SECRET_HEADER_PATTERNS.some((rx) => rx.test(key))) {
        u.searchParams.set(key, '[REDACTED]');
      }
    }
    return u.toString();
  } catch {
    return '[invalid-url]';
  }
}

/**
 * Redacts sensitive fields from a record/payload before writing to connector logs or AI prompts.
 */
export function redactSensitivePayload(input: any, depth = 0): any {
  if (depth > 5 || input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.slice(0, 50).map((item) => redactSensitivePayload(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (PII_KEY_PATTERNS.some((rx) => rx.test(k))) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitivePayload(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}

/**
 * Masks sensitive config values (webhook auth headers, webhook tokens) on workflow nodes
 * when returning definitions to clients.
 */
export function maskWorkflowNodeSecrets(nodes: any[]): any[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((node) => {
    if (!node || typeof node !== 'object' || !node.config) return node;
    const cfg = { ...node.config };
    if (cfg.headers && typeof cfg.headers === 'object') {
      const maskedHeaders: Record<string, any> = {};
      for (const [hk, hv] of Object.entries(cfg.headers)) {
        if (SECRET_HEADER_PATTERNS.some((rx) => rx.test(hk)) && typeof hv === 'string' && hv.length > 0) {
          maskedHeaders[hk] = REDACTED_MARKER;
        } else {
          maskedHeaders[hk] = hv;
        }
      }
      cfg.headers = maskedHeaders;
    }
    return { ...node, config: cfg };
  });
}

/**
 * Restores previously saved secrets if the client submits the redacted marker unchanged.
 */
export function preserveMaskedWorkflowSecrets(incomingNodes: any[], existingNodes: any[]): any[] {
  if (!Array.isArray(incomingNodes)) return [];
  const existingById = new Map<string, any>();
  for (const n of Array.isArray(existingNodes) ? existingNodes : []) {
    if (n?.id) existingById.set(n.id, n);
  }
  return incomingNodes.map((node) => {
    if (!node?.config?.headers || typeof node.config.headers !== 'object') return node;
    const prevHeaders = existingById.get(node.id)?.config?.headers || {};
    const mergedHeaders: Record<string, any> = {};
    for (const [hk, hv] of Object.entries(node.config.headers)) {
      if (hv === REDACTED_MARKER && prevHeaders[hk]) {
        mergedHeaders[hk] = prevHeaders[hk];
      } else {
        mergedHeaders[hk] = hv;
      }
    }
    return { ...node, config: { ...node.config, headers: mergedHeaders } };
  });
}

/**
 * Generates a new scoped developer API key (`aurora_sk_<hex>`) and its SHA-256 hash.
 */
export function generateTenantApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const randomPart = crypto.randomBytes(24).toString('hex');
  const rawKey = `aurora_sk_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 16) + '...';
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
  return { rawKey, keyPrefix, keyHash };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function verifyWebhookSignature(rawBody: string, secret: string, signatureHeader?: string): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = signatureHeader.replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}
