import { globalPrisma } from '../lib/prisma';
import { safeFetch } from '../lib/ssrfGuard';
import { decryptSecret } from '../lib/crypto';
import crypto from 'crypto';

export interface WebhookDeliveryResult {
  subscriptionId: string;
  success: boolean;
  httpStatus: number;
  durationMs: number;
  attempts: number;
  error?: string;
}

function resolveSigningSecret(storedSecret: string | null | undefined): string {
  if (!storedSecret) return '';
  try {
    return decryptSecret(storedSecret);
  } catch {
    return storedSecret;
  }
}

/**
 * Deliver a single webhook event with exponential backoff retries (up to 3 attempts)
 * and persist a redacted delivery audit entry in ConnectorLog (connectorId: `webhook_${sub.id}`).
 */
export async function deliverWebhookEvent(
  sub: { id: string; tenantId: string; name: string; url: string; secret?: string | null },
  eventType: string,
  payload: any,
  opts?: { maxRetries?: number; isTest?: boolean; isReplay?: boolean }
): Promise<WebhookDeliveryResult> {
  const maxRetries = Math.min(Math.max(opts?.maxRetries ?? 2, 0), 4);
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  const bodyObj = {
    event: eventType,
    timestamp,
    data: payload,
  };
  const bodyString = JSON.stringify(bodyObj);

  const plainSecret = resolveSigningSecret(sub.secret);
  const signature = plainSecret
    ? crypto.createHmac('sha256', plainSecret).update(bodyString).digest('hex')
    : '';

  let httpStatus = 0;
  let attempts = 0;
  let lastError: string | undefined;
  let responseBody: any = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    attempts = attempt;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await safeFetch(sub.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-aurora-event': eventType,
            'x-aurora-timestamp': timestamp,
            ...(signature ? { 'x-aurora-signature': `sha256=${signature}` } : {}),
          },
          body: bodyString,
          signal: controller.signal,
        });
        httpStatus = res.status;
        const text = await res.text().catch(() => '');
        try {
          responseBody = text ? JSON.parse(text) : { status: res.status };
        } catch {
          responseBody = { status: res.status, body: text.slice(0, 1000) };
        }

        if (res.ok) {
          lastError = undefined;
          break;
        }

        lastError = `HTTP ${res.status}: ${text.slice(0, 300)}`;
        const retryable = res.status === 429 || res.status >= 500;
        if (retryable && attempt <= maxRetries) {
          await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt - 1)));
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    } catch (err: any) {
      lastError = err?.name === 'AbortError' ? 'Webhook delivery timed out (12s)' : (err?.message || String(err));
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt - 1)));
        continue;
      }
      break;
    }
  }

  const durationMs = Date.now() - startedAt;
  const success = !lastError;

  // Persist delivery audit log in ConnectorLog (never logs signing secret)
  try {
    await globalPrisma.connectorLog.create({
      data: {
        tenantId: sub.tenantId,
        connectorId: `webhook_${sub.id}`,
        connectorName: sub.name,
        payload: {
          params: bodyObj,
          metadata: {
            eventType,
            targetUrl: sub.url,
            httpStatus,
            durationMs,
            attempts,
            isTest: Boolean(opts?.isTest),
            isReplay: Boolean(opts?.isReplay),
          },
        },
        response: responseBody,
        status: success ? 'SUCCESS' : 'ERROR',
        errorMessage: lastError || null,
      },
    });
  } catch (logErr) {
    console.error('[WebhookService] Failed to log delivery:', logErr);
  }

  return {
    subscriptionId: sub.id,
    success,
    httpStatus,
    durationMs,
    attempts,
    error: lastError,
  };
}

/**
 * Fires outgoing webhooks asynchronously for active tenant subscriptions.
 */
export async function triggerWebhooks(tenantId: string, eventType: string, payload: any) {
  try {
    const subscriptions = await globalPrisma.webhookSubscription.findMany({
      where: {
        tenantId,
        isActive: true,
      },
    });

    for (const sub of subscriptions) {
      const eventTypes = Array.isArray(sub.eventTypes) ? sub.eventTypes : [];
      if (eventTypes.includes(eventType) || eventTypes.includes('*')) {
        deliverWebhookEvent(sub, eventType, payload).catch((err: any) => {
          console.error(`[WebhookService] Delivery failed for ${sub.url}:`, err?.message || err);
        });
      }
    }
  } catch (err) {
    console.error('[WebhookService] Error executing triggerWebhooks:', err);
  }
}
