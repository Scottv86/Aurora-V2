import express from 'express';
import crypto from 'crypto';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { encryptSecret } from '../lib/crypto';
import { validateSafeUrl } from '../lib/ssrfGuard';
import { deliverWebhookEvent } from '../services/webhookService';

const router = express.Router();

export const SUPPORTED_WEBHOOK_EVENTS = [
  'record.created',
  'record.updated',
  'record.deleted',
  'record.status_changed',
  'form.submitted',
  'approval.requested',
  'approval.decided',
  'list.row_created',
  'list.row_updated',
  'list.connector_synced',
  'invoice.created',
  'invoice.paid',
  '*',
];

function sanitizeSubscription(sub: any) {
  return {
    id: sub.id,
    tenantId: sub.tenantId,
    name: sub.name,
    url: sub.url,
    hasSecret: Boolean(sub.secret),
    eventTypes: Array.isArray(sub.eventTypes) ? sub.eventTypes : [],
    isActive: sub.isActive,
    createdAt: sub.createdAt,
    updatedAt: sub.updatedAt,
  };
}

// GET /api/webhooks — list all outbound webhook subscriptions for the tenant
router.get('/', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const subs = await globalPrisma.webhookSubscription.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      subscriptions: subs.map(sanitizeSubscription),
      supportedEvents: SUPPORTED_WEBHOOK_EVENTS,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list webhooks' });
  }
});

// POST /api/webhooks — create an outbound webhook subscription (returns generated signing secret ONCE)
router.post('/', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { name, url, eventTypes, secret, isActive = true } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Webhook name is required.' });
    }
    if (!url || !String(url).trim()) {
      return res.status(400).json({ error: 'Webhook destination URL is required.' });
    }

    await validateSafeUrl(String(url).trim());

    const plainSecret =
      secret && String(secret).trim()
        ? String(secret).trim()
        : `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const encrypted = encryptSecret(plainSecret);

    const created = await globalPrisma.webhookSubscription.create({
      data: {
        tenantId,
        name: String(name).trim(),
        url: String(url).trim(),
        secret: encrypted.encryptedKey,
        eventTypes: Array.isArray(eventTypes) && eventTypes.length > 0 ? eventTypes : ['record.created'],
        isActive: Boolean(isActive),
      },
    });

    res.status(201).json({
      subscription: sanitizeSubscription(created),
      signingSecret: plainSecret, // Shown once on creation
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create webhook subscription' });
  }
});

// PUT /api/webhooks/:id — update a webhook subscription
router.put('/:id', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { name, url, eventTypes, isActive } = req.body || {};

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    if (url !== undefined) {
      await validateSafeUrl(String(url).trim());
    }

    const updated = await globalPrisma.webhookSubscription.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(url !== undefined ? { url: String(url).trim() } : {}),
        ...(Array.isArray(eventTypes) ? { eventTypes } : {}),
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
      },
    });

    res.json({ subscription: sanitizeSubscription(updated) });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update webhook' });
  }
});

// POST /api/webhooks/:id/rotate-secret — generate and store a new encrypted HMAC signing secret
router.post('/:id/rotate-secret', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    const newSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const encrypted = encryptSecret(newSecret);

    const updated = await globalPrisma.webhookSubscription.update({
      where: { id },
      data: { secret: encrypted.encryptedKey },
    });

    res.json({
      subscription: sanitizeSubscription(updated),
      signingSecret: newSecret,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to rotate signing secret' });
  }
});

// DELETE /api/webhooks/:id — delete a webhook subscription
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    await globalPrisma.webhookSubscription.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete webhook' });
  }
});

// POST /api/webhooks/:id/test — send a live signed test ping
router.post('/:id/test', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    const result = await deliverWebhookEvent(
      existing,
      'webhook.test',
      {
        message: 'Test event from Aurora Integrations Studio',
        subscriptionId: existing.id,
        subscriptionName: existing.name,
        tenantId,
      },
      { maxRetries: 0, isTest: true }
    );

    res.status(result.success ? 200 : 502).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Webhook test failed' });
  }
});

// GET /api/webhooks/:id/deliveries — inspect recent delivery logs
router.get('/:id/deliveries', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    const deliveries = await globalPrisma.connectorLog.findMany({
      where: { tenantId, connectorId: `webhook_${id}` },
      orderBy: { timestamp: 'desc' },
      take: 50,
    });

    res.json(deliveries);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load webhook deliveries' });
  }
});

// POST /api/webhooks/:id/deliveries/:logId/replay — replay a failed or previous delivery
router.post('/:id/deliveries/:logId/replay', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id, logId } = req.params;

    const existing = await globalPrisma.webhookSubscription.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Webhook subscription not found' });
    }

    const log = await globalPrisma.connectorLog.findFirst({
      where: { id: logId, tenantId, connectorId: `webhook_${id}` },
    });
    if (!log) {
      return res.status(404).json({ error: 'Delivery log not found' });
    }

    const storedPayload = (log.payload as any) || {};
    const eventType = storedPayload.metadata?.eventType || storedPayload.params?.event || 'webhook.replay';
    const data = storedPayload.params?.data ?? storedPayload.params ?? {};

    const result = await deliverWebhookEvent(existing, eventType, data, {
      maxRetries: 1,
      isReplay: true,
    });

    res.status(result.success ? 200 : 502).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Replay failed' });
  }
});

export default router;
