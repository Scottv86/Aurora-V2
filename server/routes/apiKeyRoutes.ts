import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize } from '../middleware/authorize';
import { generateTenantApiKey } from '../lib/workflowSecurity';

const router = Router();

// GET /api/api-keys - List tenant developer API keys (prefixes + scopes only)
router.get('/', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const keys = await db.tenantApiKey.findMany({
      where: { tenantId, revokedAt: null },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        createdBy: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(keys);
  } catch (err: any) {
    console.error('[ApiKeysAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to load API keys' });
  }
});

// POST /api/api-keys - Mint a new scoped developer API key (raw key returned once)
router.post('/', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { name, scopes = ['read:workflows', 'execute:workflows'], expiresInDays } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'API key name is required' });
    }

    const { rawKey, keyPrefix, keyHash } = generateTenantApiKey();
    const expiresAt = expiresInDays
      ? new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000)
      : null;

    const created = await db.tenantApiKey.create({
      data: {
        tenantId,
        name: name.trim(),
        keyPrefix,
        keyHash,
        scopes: Array.isArray(scopes) ? scopes : ['read:workflows'],
        createdBy: req.user?.email || req.user?.uid || 'Admin',
        expiresAt
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        expiresAt: true,
        createdAt: true
      }
    });

    res.status(201).json({
      ...created,
      rawKey,
      warning: 'Store this key securely now. It will not be shown again.'
    });
  } catch (err: any) {
    console.error('[ApiKeysAPI] POST / Error:', err);
    res.status(500).json({ error: 'Failed to create API key' });
  }
});

// DELETE /api/api-keys/:id - Revoke an API key
router.delete('/:id', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await db.tenantApiKey.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'API key not found' });

    await db.tenantApiKey.update({
      where: { id },
      data: { revokedAt: new Date() }
    });

    res.json({ success: true, message: 'API key revoked' });
  } catch (err: any) {
    console.error('[ApiKeysAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to revoke API key' });
  }
});

export default router;
