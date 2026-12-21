import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { renderTemplateServer } from '../services/contentRenderService';
import { SmtpClient, autoDetectEmailSettings } from '../services/emailEngine';

const router = express.Router();

const VALID_TYPES = new Set(['email', 'letter', 'page', 'message']);

function normalizeTemplateRow(row: any) {
  let descText = row.description || '';
  let type = row.type || 'letter';
  let metadata = (row.metadata && typeof row.metadata === 'object') ? row.metadata : {};

  // Backward-compatible unpacking if legacy JSON-in-description exists
  if (typeof row.description === 'string' && row.description.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.description);
      if (parsed && typeof parsed === 'object' && ('text' in parsed || 'type' in parsed || 'metadata' in parsed)) {
        descText = parsed.text || '';
        if (!row.type && parsed.type) type = parsed.type;
        if ((!row.metadata || Object.keys(row.metadata).length === 0) && parsed.metadata) {
          metadata = parsed.metadata;
        }
      }
    } catch {
      // keep raw description
    }
  }

  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: descText,
    type: VALID_TYPES.has(type) ? type : 'letter',
    moduleId: row.moduleId || undefined,
    brandKitId: row.brandKitId || undefined,
    slug: row.slug || metadata?.slug || undefined,
    folder: row.folder || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    fontFamily: row.fontFamily || 'Inter',
    blocks: Array.isArray(row.blocks) ? row.blocks : undefined,
    metadata,
    content: row.content || '',
    status: row.status || 'Draft',
    version: row.version || 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdBy: row.createdBy || 'user',
  };
}

/**
 * GET /api/content/templates
 * List content templates for the active tenant (supports ?type=, ?status=, ?moduleId=, ?q=)
 */
router.get('/templates', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { type, status, moduleId, q } = req.query;

    const where: any = { tenantId };
    if (type && VALID_TYPES.has(String(type))) where.type = String(type);
    if (status) where.status = String(status);
    if (moduleId) where.moduleId = String(moduleId);

    const rows = await db.documentTemplate.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    let normalized = rows.map(normalizeTemplateRow);
    if (q && String(q).trim()) {
      const needle = String(q).trim().toLowerCase();
      normalized = normalized.filter(
        (t) =>
          t.name.toLowerCase().includes(needle) ||
          (t.description && t.description.toLowerCase().includes(needle)) ||
          (t.metadata?.subject && String(t.metadata.subject).toLowerCase().includes(needle))
      );
    }

    res.json(normalized);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list content templates' });
  }
});

/**
 * GET /api/content/templates/:id
 */
router.get('/templates/:id', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const row = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!row) return res.status(404).json({ error: 'Content template not found' });
    res.json(normalizeTemplateRow(row));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load content template' });
  }
});

/**
 * POST /api/content/templates
 * Create (or upsert if id matches tenant's existing record) a content template
 */
router.post('/templates', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const {
      id,
      name,
      description,
      type,
      moduleId,
      brandKitId,
      slug,
      folder,
      tags,
      fontFamily,
      blocks,
      metadata,
      content,
      status,
      createdBy,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Template name is required' });
    }

    const safeType = VALID_TYPES.has(String(type || 'letter')) ? String(type || 'letter') : 'letter';
    const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};
    const safeBlocks = Array.isArray(blocks) ? blocks : undefined;
    const safeTags = Array.isArray(tags) ? tags : undefined;

    let saved: any = null;
    if (id) {
      const existing = await db.documentTemplate.findFirst({
        where: { id: String(id), tenantId },
      });
      if (existing) {
        saved = await db.documentTemplate.update({
          where: { id: existing.id },
          data: {
            name: String(name).trim(),
            description: description !== undefined ? String(description || '') : existing.description,
            type: safeType,
            moduleId: moduleId !== undefined ? moduleId || null : existing.moduleId,
            brandKitId: brandKitId !== undefined ? brandKitId || null : existing.brandKitId,
            slug: slug !== undefined ? slug || null : safeMetadata.slug || existing.slug,
            folder: folder !== undefined ? folder || null : existing.folder,
            tags: safeTags !== undefined ? safeTags : existing.tags ?? undefined,
            fontFamily: fontFamily !== undefined ? fontFamily || 'Inter' : existing.fontFamily,
            blocks: safeBlocks !== undefined ? safeBlocks : existing.blocks ?? undefined,
            metadata: safeMetadata,
            content: content !== undefined ? String(content) : existing.content,
            status: status ?? existing.status,
            version: (existing.version || 1) + 1,
          },
        });
      }
    }

    if (!saved) {
      saved = await db.documentTemplate.create({
        data: {
          ...(id ? { id: String(id) } : {}),
          tenantId,
          name: String(name).trim(),
          description: description ? String(description) : '',
          type: safeType,
          moduleId: moduleId || null,
          brandKitId: brandKitId || null,
          slug: slug || safeMetadata.slug || null,
          folder: folder || null,
          tags: safeTags ?? [],
          fontFamily: fontFamily || 'Inter',
          blocks: safeBlocks ?? [],
          metadata: safeMetadata,
          content: content ? String(content) : '',
          status: status || 'Draft',
          version: 1,
          createdBy: createdBy || (req as any).user?.email || (req as any).user?.uid || 'user',
        },
      });
    }

    res.status(id ? 200 : 201).json(normalizeTemplateRow(saved));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to save content template' });
  }
});

/**
 * PATCH /api/content/templates/:id
 */
router.patch('/templates/:id', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const existing = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: 'Content template not found' });

    const body = req.body || {};
    const safeType = body.type && VALID_TYPES.has(String(body.type)) ? String(body.type) : existing.type;

    const updated = await db.documentTemplate.update({
      where: { id: existing.id },
      data: {
        name: body.name !== undefined ? String(body.name).trim() : existing.name,
        description: body.description !== undefined ? String(body.description || '') : existing.description,
        type: safeType,
        moduleId: body.moduleId !== undefined ? body.moduleId || null : existing.moduleId,
        brandKitId: body.brandKitId !== undefined ? body.brandKitId || null : existing.brandKitId,
        slug: body.slug !== undefined ? body.slug || null : existing.slug,
        folder: body.folder !== undefined ? body.folder || null : existing.folder,
        tags: Array.isArray(body.tags) ? body.tags : existing.tags ?? undefined,
        fontFamily: body.fontFamily !== undefined ? body.fontFamily || 'Inter' : existing.fontFamily,
        blocks: Array.isArray(body.blocks) ? body.blocks : existing.blocks ?? undefined,
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : existing.metadata ?? undefined,
        content: body.content !== undefined ? String(body.content) : existing.content,
        status: body.status !== undefined ? String(body.status) : existing.status,
        version: (existing.version || 1) + 1,
      },
    });

    res.json(normalizeTemplateRow(updated));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update content template' });
  }
});

/**
 * POST /api/content/templates/:id/duplicate
 */
router.post('/templates/:id/duplicate', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const existing = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: 'Content template not found' });

    const norm = normalizeTemplateRow(existing);
    const copyName = req.body?.name ? String(req.body.name).trim() : `${norm.name} (Copy)`;

    const created = await db.documentTemplate.create({
      data: {
        tenantId,
        name: copyName,
        description: norm.description || '',
        type: norm.type,
        moduleId: norm.moduleId || null,
        brandKitId: norm.brandKitId || null,
        slug: norm.slug ? `${norm.slug}-copy-${Date.now().toString(36).slice(-4)}` : null,
        folder: norm.folder || null,
        tags: norm.tags ?? [],
        fontFamily: norm.fontFamily || 'Inter',
        blocks: norm.blocks ?? [],
        metadata: norm.metadata ?? {},
        content: norm.content || '',
        status: 'Draft',
        version: 1,
        createdBy: (req as any).user?.email || (req as any).user?.uid || 'user',
      },
    });

    res.status(201).json(normalizeTemplateRow(created));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to duplicate content template' });
  }
});

/**
 * DELETE /api/content/templates/:id
 */
router.delete('/templates/:id', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const deleted = await db.documentTemplate.deleteMany({
      where: { id: req.params.id, tenantId },
    });
    if (deleted.count === 0) {
      return res.status(404).json({ error: 'Content template not found' });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete content template' });
  }
});

/**
 * GET /api/content/templates/:id/dependencies
 * Blast-radius check across Workflows, Automations, Forms, and Solutions
 */
router.get('/templates/:id/dependencies', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const templateId = req.params.id;

    const existing = await db.documentTemplate.findFirst({
      where: { id: templateId, tenantId },
      select: { id: true, name: true },
    });
    if (!existing) return res.status(404).json({ error: 'Content template not found' });

    const dependencies: Array<{ kind: string; id: string; name: string; detail?: string }> = [];

    const [workflows, automations, forms, generatedCount] = await Promise.all([
      db.workflow.findMany({ where: { tenantId }, select: { id: true, name: true, nodes: true, steps: true } }).catch(() => []),
      db.automationRule.findMany({ where: { tenantId }, select: { id: true, name: true, actions: true } }).catch(() => []),
      db.form.findMany({ where: { tenantId }, select: { id: true, name: true, settings: true } }).catch(() => []),
      db.generatedDocument.count({ where: { tenantId, templateId } }).catch(() => 0),
    ]);

    for (const wf of workflows as any[]) {
      const hay = JSON.stringify({ nodes: wf.nodes, steps: wf.steps });
      if (hay.includes(templateId)) {
        dependencies.push({ kind: 'Workflow', id: wf.id, name: wf.name, detail: 'Referenced in workflow action' });
      }
    }

    for (const auto of automations as any[]) {
      const hay = JSON.stringify(auto.actions || []);
      if (hay.includes(templateId)) {
        dependencies.push({ kind: 'Automation', id: auto.id, name: auto.name, detail: 'Referenced in automation action' });
      }
    }

    for (const form of forms as any[]) {
      const hay = JSON.stringify(form.settings || {});
      if (hay.includes(templateId)) {
        dependencies.push({ kind: 'Form', id: form.id, name: form.name, detail: 'Configured as post-submit document' });
      }
    }

    res.json({
      templateId,
      templateName: existing.name,
      generatedDocumentCount: generatedCount,
      dependencies,
      totalDependencies: dependencies.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to inspect template dependencies' });
  }
});

/**
 * POST /api/content/templates/:id/render
 * Stateless template rendering with optional recordId lookup or JSON data payload + Brand Kit
 */
router.post('/templates/:id/render', requireApiScope('execute:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const row = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!row) return res.status(404).json({ error: 'Content template not found' });

    const template = normalizeTemplateRow(row);
    const { recordId, data = {}, format = 'html', evaluateConditions = true, brandKitId } = req.body || {};

    let mergedData: Record<string, any> = { ...(typeof data === 'object' && data ? data : {}) };

    if (recordId) {
      const rec = await db.record.findFirst({
        where: { id: String(recordId), tenantId },
      }).catch(() => null);
      if (rec) {
        const recFields = (rec.data && typeof rec.data === 'object') ? (rec.data as Record<string, any>) : {};
        mergedData = {
          record_id: rec.id,
          'record.id': rec.id,
          createdAt: rec.createdAt,
          ...recFields,
          ...mergedData,
        };
      }
    }

    const effectiveBrandKitId = brandKitId || template.brandKitId;
    let brandKit: any = null;
    if (effectiveBrandKitId) {
      brandKit = await (db as any).brandKit?.findFirst({
        where: { id: String(effectiveBrandKitId), tenantId },
      }).catch(() => null);
    }

    const rendered = renderTemplateServer(template, {
      data: mergedData,
      evaluateConditions: evaluateConditions !== false,
      brandKit,
      globalFont: template.fontFamily,
    });

    res.json({
      templateId: template.id,
      templateName: template.name,
      type: template.type,
      version: template.version,
      subject: rendered.subject,
      html: format === 'text' ? undefined : rendered.html,
      text: rendered.text,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to render content template' });
  }
});

/**
 * POST /api/content/templates/:id/generate
 * Render + persist a GeneratedDocument row
 */
router.post('/templates/:id/generate', requireApiScope('execute:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const row = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!row) return res.status(404).json({ error: 'Content template not found' });

    const template = normalizeTemplateRow(row);
    const { recordId, moduleId, data = {}, name, status = 'Generated', brandKitId } = req.body || {};

    let mergedData: Record<string, any> = { ...(typeof data === 'object' && data ? data : {}) };
    if (recordId) {
      const rec = await db.record.findFirst({
        where: { id: String(recordId), tenantId },
      }).catch(() => null);
      if (rec) {
        const recFields = (rec.data && typeof rec.data === 'object') ? (rec.data as Record<string, any>) : {};
        mergedData = {
          record_id: rec.id,
          'record.id': rec.id,
          createdAt: rec.createdAt,
          ...recFields,
          ...mergedData,
        };
      }
    }

    const effectiveBrandKitId = brandKitId || template.brandKitId;
    let brandKit: any = null;
    if (effectiveBrandKitId) {
      brandKit = await (db as any).brandKit?.findFirst({
        where: { id: String(effectiveBrandKitId), tenantId },
      }).catch(() => null);
    }

    const rendered = renderTemplateServer(template, {
      data: mergedData,
      evaluateConditions: true,
      brandKit,
      globalFont: template.fontFamily,
    });

    const doc = await db.generatedDocument.create({
      data: {
        tenantId,
        templateId: template.id,
        templateVersion: template.version || 1,
        recordId: recordId ? String(recordId) : null,
        moduleId: moduleId ? String(moduleId) : template.moduleId || null,
        name: name ? String(name).trim() : `${template.name}_${recordId || Date.now()}`,
        status: String(status),
        generatedBy: (req as any).user?.email || (req as any).user?.uid || 'api',
        dataSnapshot: mergedData,
        content: rendered.html,
      },
    });

    res.status(201).json(doc);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to generate document' });
  }
});

/**
 * POST /api/content/templates/:id/send-test
 * Render an email template with test/record data and send a test email via the tenant's configured SMTP account
 */
router.post('/templates/:id/send-test', requireApiScope('execute:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const row = await db.documentTemplate.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!row) return res.status(404).json({ error: 'Content template not found' });

    const { to, data = {}, brandKitId } = req.body || {};
    const recipient = String(to || (req as any).user?.email || '').trim();
    if (!recipient || !recipient.includes('@')) {
      return res.status(400).json({ error: 'A valid recipient email address is required.' });
    }

    const template = normalizeTemplateRow(row);
    const effectiveBrandKitId = brandKitId || template.brandKitId;
    let brandKit: any = null;
    if (effectiveBrandKitId) {
      brandKit = await (db as any).brandKit?.findFirst({
        where: { id: String(effectiveBrandKitId), tenantId },
      }).catch(() => null);
    }

    const rendered = renderTemplateServer(template, {
      data: typeof data === 'object' && data ? data : {},
      evaluateConditions: true,
      brandKit,
      globalFont: template.fontFamily,
    });

    const subject = `[Test] ${rendered.subject || template.name}`;
    let smtpSent = false;

    const account = await db.inboxAccount.findFirst({ where: { tenantId } }).catch(() => null);
    if (account) {
      const accConfig = (account.config as any) || {};
      if (accConfig.password || process.env.SMTP_PASS) {
        const client = new SmtpClient({
          email: account.email,
          password: accConfig.password || process.env.SMTP_PASS,
          ...autoDetectEmailSettings(account.email),
          ...(accConfig.smtpHost
            ? { smtpHost: accConfig.smtpHost, smtpPort: accConfig.smtpPort, smtpSecure: accConfig.smtpSecure }
            : {}),
        });
        const sendRes = await client.sendEmail({
          from: account.email,
          fromName: template.metadata?.senderName || account.name || 'Aurora',
          to: [recipient],
          subject,
          bodyHtml: rendered.html,
          bodyText: rendered.text,
        });
        smtpSent = Boolean(sendRes?.success);
      }

      await db.inboxThread
        .create({
          data: {
            tenantId,
            accountId: account.id,
            subject,
            snippet: rendered.text.slice(0, 140),
            folder: 'sent',
            isRead: true,
            status: 'OPEN',
          },
        })
        .catch(() => null);
    }

    res.json({
      success: true,
      to: recipient,
      subject,
      smtpSent,
      simulated: !smtpSent,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to send test email' });
  }
});

/**
 * GET /api/content/documents
 */
router.get('/documents', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { recordId, templateId } = req.query;
    const where: any = { tenantId };
    if (recordId) where.recordId = String(recordId);
    if (templateId) where.templateId = String(templateId);

    const docs = await db.generatedDocument.findMany({
      where,
      orderBy: { generatedAt: 'desc' },
    });
    res.json(docs);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list generated documents' });
  }
});

/**
 * GET /api/content/documents/:id
 */
router.get('/documents/:id', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const doc = await db.generatedDocument.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!doc) return res.status(404).json({ error: 'Generated document not found' });
    res.json(doc);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load generated document' });
  }
});

/**
 * DELETE /api/content/documents/:id
 */
router.delete('/documents/:id', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const deleted = await db.generatedDocument.deleteMany({
      where: { id: req.params.id, tenantId },
    });
    if (deleted.count === 0) return res.status(404).json({ error: 'Generated document not found' });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete generated document' });
  }
});

export default router;
