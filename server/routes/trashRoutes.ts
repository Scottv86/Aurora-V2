import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize } from '../middleware/authorize';
import { emitTenantUpdate } from '../socket';
import { globalPrisma } from '../lib/prisma';
import { syncModuleBuilderEntities } from '../services/builderSyncService';

const router = express.Router();

const SENSITIVE_PAYLOAD_KEYS = ['credentials', 'secrets', 'apiKey', 'api_key', 'token', 'accessToken', 'refreshToken', 'password', 'clientSecret', 'privateKey'];

function sanitizeTrashPayload(payload: any): any {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (SENSITIVE_PAYLOAD_KEYS.includes(key)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

const ADMIN_TRASH_TYPES = new Set(['MODULE', 'PAGE', 'AUTOMATION', 'CONNECTOR', 'SITE', 'BRAND_KIT', 'GLOBAL_LIST']);

const getTrashModel = (db: any) => {
  return db?.recyclingBinItem || (globalPrisma as any)?.recyclingBinItem || db?._client?.recyclingBinItem;
};

// GET all items in recycling bin for tenant
router.get('/', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const model = getTrashModel(db);

    if (!model) {
      return res.json([]);
    }

    // Auto-clean expired items (older than 30 days)
    const now = new Date();
    try {
      const expiredTrash = await model.findMany({
        where: { tenantId, expiresAt: { lt: now } }
      });
      for (const item of expiredTrash) {
        if (item.itemType === 'DOCUMENT') {
          try {
            const { DocumentService } = await import('../services/documentService');
            await DocumentService.deleteDocument(item.itemId, 'System Auto-Purge (Expired Trash)', true);
          } catch {}
        }
      }
      await model.deleteMany({
        where: {
          tenantId,
          expiresAt: { lt: now }
        }
      });
    } catch {}

    const items = await model.findMany({
      where: { tenantId },
      orderBy: { deletedAt: 'desc' }
    });

    res.json(items.map((item: any) => ({ ...item, payload: sanitizeTrashPayload(item.payload) })));
  } catch (err: any) {
    console.error('[TrashRoutes] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch recycling bin items' });
  }
});

// POST soft-delete item into recycling bin
router.post('/', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const model = getTrashModel(db);
    const { itemType, itemId, title, subtitle, payload, deletedBy } = req.body;

    if (!itemType || !title) {
      return res.status(400).json({ error: 'itemType and title are required' });
    }

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days retention

    const item = await model.create({
      data: {
        tenantId,
        itemType,
        itemId: itemId || `item_${Date.now()}`,
        title,
        subtitle: subtitle || null,
        payload: sanitizeTrashPayload(payload || {}),
        deletedBy: deletedBy || (req as any).user?.email || 'User',
        deletedAt: new Date(),
        expiresAt
      }
    });

    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'add', item });
    res.json(item);
  } catch (err: any) {
    console.error('[TrashRoutes] POST / Error:', err);
    res.status(500).json({ error: 'Failed to add item to recycling bin' });
  }
});

// POST restore item from recycling bin
router.post('/:id/restore', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const model = getTrashModel(db);
    const { id } = req.params;

    const item = await model.findFirst({
      where: { id, tenantId }
    });

    if (!item) {
      return res.status(404).json({ error: 'Recycling bin item not found' });
    }

    if (ADMIN_TRASH_TYPES.has(String(item.itemType))) {
      let authorized = false;
      await new Promise<void>((resolve) => {
        authorize('manage:settings')(req, res, () => {
          authorized = true;
          resolve();
        });
      });
      if (!authorized) return;
    }

    const payload = item.payload || {};

    // Restore to target table based on itemType
    try {
      const resolvedModuleId = payload.moduleId || payload.module?.id || payload.module_id;
      if (item.itemType === 'RECORD' && resolvedModuleId) {
        await db.record.create({
          data: {
            id: item.itemId,
            tenantId,
            moduleId: resolvedModuleId,
            data: payload.data || payload,
            status: payload.status || 'active',
            associations: payload.associations || [],
            path: payload.path || null,
            workflowState: payload.workflowState || null
          }
        });
        emitTenantUpdate(tenantId, 'record_added', { id: item.itemId, ...payload });
      } else if (item.itemType === 'MODULE' || item.itemType === 'PAGE') {
        if (db.module) {
          let workspaceId = payload.workspaceId;
          if (!workspaceId) {
            const ws = await db.workspace.findFirst({ where: { tenantId } });
            workspaceId = ws?.id || 'default';
          }
          await db.module.create({
            data: {
              id: item.itemId,
              tenantId,
              workspaceId,
              name: payload.name || item.title,
              category: payload.category || (item.itemType === 'PAGE' ? 'Workspace Pages' : 'Custom'),
              icon: payload.icon || payload.iconName || 'Folder',
              type: payload.type || (item.itemType === 'PAGE' ? 'PAGE' : 'RECORD'),
              enabled: payload.enabled ?? true,
              config: payload.config || {}
            }
          });
          await syncModuleBuilderEntities(db, tenantId, item.itemId, payload.name || item.title, payload.config || {}).catch(() => {});
        }
        emitTenantUpdate(tenantId, 'module_added', { id: item.itemId, ...payload });
      } else if (item.itemType === 'AUTOMATION') {
        if (db.automation) {
          await db.automation.create({
            data: {
              id: item.itemId,
              tenantId,
              name: payload.name || item.title,
              triggers: payload.triggers || [],
              actions: payload.actions || [],
              conditions: payload.conditions || null,
              isActive: payload.isActive ?? true,
              moduleId: payload.moduleId || null
            }
          });
        }
      } else if (item.itemType === 'CONNECTOR') {
        if (db.tenantConnector) {
          await db.tenantConnector.create({
            data: {
              id: item.itemId,
              tenantId,
              connectorId: payload.connectorId || 'custom_connector',
              displayName: payload.displayName || item.title,
              authType: payload.authType || 'NONE',
              credentials: {},
              config: payload.config || {},
              isActive: false
            }
          });
        }
      } else if (item.itemType === 'SITE') {
        if (db.site) {
          await db.site.create({
            data: {
              id: item.itemId,
              tenantId,
              brandId: payload.brandId || null,
              name: payload.name || item.title,
              description: payload.description || '',
              domain: payload.domain || '',
              category: payload.category || 'public',
              type: payload.type || 'Customer Portal',
              status: payload.status || 'draft',
              access: payload.access || 'Public',
              branding: payload.branding || payload.theme || {},
              navConfig: payload.navConfig || [],
              pagesConfig: payload.pagesConfig || payload.pages || []
            }
          });
        }
      } else if (item.itemType === 'CHAT_SESSION') {
        const restoredSession = await db.antigravitySession.create({
          data: {
            id: item.itemId,
            tenantId,
            title: payload.title || item.title,
            metadata: payload.metadata || {}
          }
        });
        if (Array.isArray(payload.messages) && payload.messages.length > 0) {
          for (const msg of payload.messages) {
            await db.antigravityMessage.create({
              data: {
                id: msg.id,
                sessionId: restoredSession.id,
                role: msg.role,
                content: msg.content,
                steps: msg.steps || undefined,
                promptTokens: msg.promptTokens,
                completionTokens: msg.completionTokens,
                model: msg.model,
                provider: msg.provider,
                isBYOK: msg.isBYOK,
                keyHint: msg.keyHint,
                createdAt: msg.createdAt ? new Date(msg.createdAt) : new Date()
              }
            }).catch(() => {});
          }
        }
      } else if (item.itemType === 'CHAT_MESSAGE') {
        let targetSessionId = payload.sessionId;
        let sess = await db.antigravitySession.findUnique({ where: { id: targetSessionId } });
        if (!sess) {
          sess = await db.antigravitySession.create({
            data: {
              id: targetSessionId || `session_${Date.now()}`,
              tenantId,
              title: 'Restored Conversation'
            }
          });
          targetSessionId = sess.id;
        }
        await db.antigravityMessage.create({
          data: {
            id: item.itemId,
            sessionId: targetSessionId,
            role: payload.role || 'user',
            content: payload.content || '',
            steps: payload.steps || undefined,
            promptTokens: payload.promptTokens,
            completionTokens: payload.completionTokens,
            model: payload.model,
            provider: payload.provider,
            isBYOK: payload.isBYOK,
            keyHint: payload.keyHint,
            createdAt: payload.createdAt ? new Date(payload.createdAt) : new Date()
          }
        });
      } else if (item.itemType === 'DOCUMENT') {
        await globalPrisma.universalDocument.update({
          where: { id: item.itemId },
          data: { status: 'ACTIVE' }
        });
        await globalPrisma.universalDocumentAuditLog.create({
          data: {
            documentId: item.itemId,
            tenantId,
            action: 'RESTORED',
            actor: (req as any).user?.email || 'User',
            details: 'Restored document from Recycling Bin back to Active Vault'
          }
        });
        emitTenantUpdate(tenantId, 'document_updated', { id: item.itemId, status: 'ACTIVE' });
      } else if (item.itemType === 'BRAND_KIT') {
        if ((db as any).brandKit) {
          const existingCount = await (db as any).brandKit.count({ where: { tenantId } });
          const baseSlug = (payload.slug || 'restored-brand').toString().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'brand';
          let uniqueSlug = baseSlug;
          let counter = 1;
          while (await (db as any).brandKit.findFirst({ where: { tenantId, slug: uniqueSlug } })) {
            uniqueSlug = `${baseSlug}-${counter++}`;
          }
          await (db as any).brandKit.create({
            data: {
              id: item.itemId,
              tenantId,
              name: payload.name || item.title || 'Restored Brand',
              slug: uniqueSlug,
              description: payload.description || null,
              isDefault: existingCount === 0,
              assets: payload.assets || {},
              colors: payload.colors || {},
              typography: payload.typography || {},
              styling: payload.styling || {},
              voiceAndTone: payload.voiceAndTone || {},
              emailDefaults: payload.emailDefaults || {},
              metadata: payload.metadata || {}
            }
          });
          emitTenantUpdate(tenantId, 'brand_updated', { id: item.itemId, action: 'restored' });
        }
      } else if (item.itemType === 'GLOBAL_LIST') {
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const listData: any = {
          tenantId,
          name: payload.name || item.title || 'Restored List',
          description: payload.description || null,
          columns: Array.isArray(payload.columns) && payload.columns.length > 0
            ? payload.columns
            : [{ id: 'col_title', name: 'Title', type: 'text', required: true }],
          isSystem: false,
        };
        if (uuidRe.test(item.itemId)) {
          listData.id = item.itemId;
        }
        const restoredList = await globalPrisma.globalList.create({ data: listData });
        if (Array.isArray(payload.items) && payload.items.length > 0) {
          await globalPrisma.globalListItem.createMany({
            data: payload.items.map((row: any, idx: number) => ({
              ...(row.id && uuidRe.test(row.id) ? { id: row.id } : {}),
              listId: restoredList.id,
              tenantId,
              data: row.data && typeof row.data === 'object' ? row.data : (row || {}),
              sortOrder: typeof row.sort_order === 'number' ? row.sort_order : (typeof row.sortOrder === 'number' ? row.sortOrder : idx),
              isActive: row.is_active !== false && row.isActive !== false,
              validFrom: row.valid_from || row.validFrom ? new Date(row.valid_from || row.validFrom) : new Date(),
              validTo: row.valid_to || row.validTo ? new Date(row.valid_to || row.validTo) : null,
            })),
            skipDuplicates: true,
          });
        }
        emitTenantUpdate(tenantId, 'global_list_restored', { id: restoredList.id, name: restoredList.name });
      }
    } catch (restoreErr: any) {
      console.error('[TrashRoutes] Direct table restore failed:', restoreErr);
      return res.status(500).json({ error: 'Unable to restore this item because its target record could not be recreated. The item remains in the Recycling Bin.' });
    }

    // Remove from recycling bin only after restore succeeds
    await model.delete({
      where: { id }
    });

    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'restore', id, itemType: item.itemType });
    res.json({ success: true, message: `Restored ${item.title} successfully` });
  } catch (err: any) {
    console.error('[TrashRoutes] POST /:id/restore Error:', err);
    res.status(500).json({ error: 'Failed to restore item' });
  }
});

// DELETE permanently single item
router.delete('/:id', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const model = getTrashModel(db);
    const { id } = req.params;

    const item = await model.findFirst({
      where: { id, tenantId }
    });

    if (item && item.itemType === 'DOCUMENT') {
      try {
        const { DocumentService } = await import('../services/documentService');
        await DocumentService.deleteDocument(item.itemId, (req as any).user?.email || 'Recycling Bin Shredder', true);
      } catch (docErr: any) {
        console.warn('[TrashRoutes] Document physical purge error:', docErr?.message || docErr);
      }
    }

    await model.deleteMany({
      where: { id, tenantId }
    });

    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'delete', id });
    res.json({ success: true, message: 'Item permanently deleted' });
  } catch (err: any) {
    console.error('[TrashRoutes] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to permanently delete item' });
  }
});

// DELETE empty entire recycling bin
router.delete('/', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const model = getTrashModel(db);

    const items = await model.findMany({
      where: { tenantId }
    });

    for (const item of items) {
      if (item.itemType === 'DOCUMENT') {
        try {
          const { DocumentService } = await import('../services/documentService');
          await DocumentService.deleteDocument(item.itemId, (req as any).user?.email || 'Recycling Bin Shredder', true);
        } catch (docErr: any) {
          console.warn('[TrashRoutes] Document physical purge error:', docErr?.message || docErr);
        }
      }
    }

    await model.deleteMany({
      where: { tenantId }
    });

    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'empty' });
    res.json({ success: true, message: 'Recycling bin emptied successfully' });
  } catch (err: any) {
    console.error('[TrashRoutes] DELETE / Error:', err);
    res.status(500).json({ error: 'Failed to empty recycling bin' });
  }
});

export default router;
