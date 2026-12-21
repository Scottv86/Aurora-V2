import { Router, Response } from 'express';
import dns from 'dns';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { emitTenantUpdate } from '../socket';
import { triggerWebhooks } from '../services/webhookService';

const router = Router();

const VALID_CATEGORIES = new Set(['internal', 'external', 'public']);
const VALID_STATUSES = new Set(['active', 'draft', 'offline']);
const VALID_ACCESS = new Set(['Public', 'Authenticated', 'Restricted', 'Admin Only']);

const getStrictTenantContext = (req: TenantRequest, res: Response): { db: any; tenantId: string } | null => {
  if (!req.db || !req.tenantId) {
    res.status(401).json({ error: 'Workspace context is required' });
    return null;
  }
  return { db: req.db as any, tenantId: req.tenantId };
};

const unpackSiteConfigs = (site: any) => {
  if (!site) return site;
  const brandingObj = (site.branding && typeof site.branding === 'object') ? site.branding : {};
  return {
    ...site,
    chatConfig: site.chatConfig || brandingObj.chatConfig || undefined,
    seoConfig: site.seoConfig || brandingObj.seoConfig || undefined,
    typographyConfig: site.typographyConfig || brandingObj.typographyConfig || undefined,
    customCode: site.customCode || brandingObj.customCode || undefined,
    localizationConfig: site.localizationConfig || brandingObj.localizationConfig || undefined,
    authConfig: site.authConfig || brandingObj.authConfig || undefined,
    appExportConfig: site.appExportConfig || brandingObj.appExportConfig || undefined
  };
};

const recordAudit = async (db: any, req: TenantRequest, tenantId: string, action: string, entityId: string, details: Record<string, any>) => {
  try {
    if (db.auditLog?.create) {
      await db.auditLog.create({
        data: {
          tenantId,
          userId: req.user?.uid || 'system',
          action,
          entityType: 'SITE',
          entityId,
          details,
        }
      });
    }
  } catch {
    // Non-fatal audit log fallback
  }
};

const validateBrandOwnership = async (db: any, tenantId: string, brandId?: string | null): Promise<boolean> => {
  if (!brandId) return true;
  const brand = await db.brandKit?.findFirst({
    where: { id: brandId, tenantId },
    select: { id: true }
  });
  return Boolean(brand);
};

const normalizeDomain = (raw: string): string =>
  String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

// GET all sites for the current tenant
router.get('/', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { category, status } = req.query;

    const whereClause: any = { tenantId };
    if (category && category !== 'all') {
      whereClause.category = String(category);
    }
    if (status && status !== 'all') {
      whereClause.status = String(status);
    }

    const sites = await db.site.findMany({
      where: whereClause,
      include: { brand: true },
      orderBy: { updatedAt: 'desc' }
    });

    res.json(sites.map(unpackSiteConfigs));
  } catch (err: any) {
    console.error('[SitesAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch sites' });
  }
});

// GET single site by ID
router.get('/:id', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const site = await db.site.findFirst({
      where: { id, tenantId },
      include: { brand: true }
    });

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    res.json(unpackSiteConfigs(site));
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to fetch site details' });
  }
});

// GET /:id/dependencies — Where-Used impact inspection before delete/unpublish
router.get('/:id/dependencies', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const site = await db.site.findFirst({
      where: { id, tenantId },
      include: { brand: { select: { id: true, name: true } } }
    });
    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    const pages = Array.isArray(site.pagesConfig) ? site.pagesConfig : [];
    const embeddedFormIds = new Set<string>();
    const boundModuleIds = new Set<string>();
    for (const p of pages) {
      for (const w of (Array.isArray(p?.widgets) ? p.widgets : [])) {
        if (w?.formId) embeddedFormIds.add(String(w.formId));
        if (w?.targetModuleId) boundModuleIds.add(String(w.targetModuleId));
      }
    }

    const activeChatSessions = await db.serviceDeskSession?.count({
      where: { tenantId, siteId: site.id, status: { notIn: ['ARCHIVED', 'CLOSED', 'RESOLVED'] } }
    }).catch(() => 0) || 0;

    res.json({
      siteId: site.id,
      name: site.name,
      status: site.status,
      access: site.access,
      isLive: site.status === 'active',
      activeChatSessions,
      pageCount: pages.length,
      embeddedFormIds: Array.from(embeddedFormIds),
      boundModuleIds: Array.from(boundModuleIds),
      brandKit: site.brand || null,
    });
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: 'Failed to inspect site dependencies' });
  }
});

// GET /:id/analytics — Real traffic, submissions & chat telemetry for this site
router.get('/:id/analytics', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const site = await db.site.findFirst({ where: { id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const pages = Array.isArray(site.pagesConfig) ? site.pagesConfig : [];
    const formIds = new Set<string>();
    for (const p of pages) {
      for (const w of (Array.isArray(p?.widgets) ? p.widgets : [])) {
        if (w?.formId) formIds.add(String(w.formId));
      }
    }

    const [totalChatSessions, activeChatSessions, formSubmissionCount] = await Promise.all([
      db.serviceDeskSession?.count({ where: { tenantId, siteId: site.id } }).catch(() => 0) || 0,
      db.serviceDeskSession?.count({ where: { tenantId, siteId: site.id, status: { notIn: ['ARCHIVED', 'CLOSED', 'RESOLVED'] } } }).catch(() => 0) || 0,
      formIds.size > 0
        ? (db.record?.count({
            where: {
              tenantId,
              OR: Array.from(formIds).map((fid) => ({ data: { path: ['_formId'], equals: fid } }))
            }
          }).catch(() => 0) || 0)
        : 0
    ]);

    res.json({
      siteId: site.id,
      status: site.status,
      pageCount: pages.length,
      embeddedFormsCount: formIds.size,
      totalChatSessions,
      activeChatSessions,
      formSubmissionCount,
      pages: pages.map((p: any) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        widgetCount: Array.isArray(p.widgets) ? p.widgets.length : 0,
        visibility: p.visibility || 'public',
      })),
      updatedAt: site.updatedAt,
    });
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id/analytics Error:', err);
    res.status(500).json({ error: 'Failed to load site analytics' });
  }
});

// GET /:id/submissions — Real form submissions collected via forms embedded on this site
router.get('/:id/submissions', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const site = await db.site.findFirst({ where: { id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const pages = Array.isArray(site.pagesConfig) ? site.pagesConfig : [];
    const formIds = new Set<string>();
    const moduleIds = new Set<string>();
    for (const p of pages) {
      for (const w of (Array.isArray(p?.widgets) ? p.widgets : [])) {
        if (w?.formId) formIds.add(String(w.formId));
        if (w?.targetModuleId) moduleIds.add(String(w.targetModuleId));
      }
    }

    if (formIds.size === 0 && moduleIds.size === 0) {
      return res.json([]);
    }

    const records = await db.record.findMany({
      where: {
        tenantId,
        ...(moduleIds.size > 0 ? { moduleId: { in: Array.from(moduleIds) } } : {})
      },
      take: 50,
      orderBy: { createdAt: 'desc' },
      select: { id: true, moduleId: true, status: true, data: true, createdAt: true }
    });

    const filtered = records
      .filter((r: any) => {
        const d = (r.data || {}) as Record<string, any>;
        if (formIds.size > 0 && d._formId && formIds.has(String(d._formId))) return true;
        if (moduleIds.size > 0 && moduleIds.has(r.moduleId)) return true;
        return false;
      })
      .map((r: any) => {
        const d = (r.data || {}) as Record<string, any>;
        return {
          id: r.id,
          moduleId: r.moduleId,
          formName: d._formName || 'Portal Submission',
          sender: d.name || d.fullName || d.submitted_by || d.applicantName || 'Portal Visitor',
          email: d.email || d.senderEmail || '',
          date: r.createdAt,
          status: r.status || 'New',
          payload: d,
        };
      });

    res.json(filtered);
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id/submissions Error:', err);
    res.status(500).json({ error: 'Failed to load site submissions' });
  }
});

// POST create new site
router.post('/', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const {
      name,
      description,
      category,
      type,
      domain,
      status,
      access,
      brandId,
      branding,
      navConfig,
      pagesConfig,
      metrics,
      chatConfig,
      seoConfig,
      typographyConfig,
      customCode,
      localizationConfig,
      authConfig,
      appExportConfig
    } = req.body;

    if (!name || !String(name).trim() || !domain || !String(domain).trim()) {
      return res.status(400).json({ error: 'Site name and URL/Domain are required' });
    }

    const siteCategory = category || 'external';
    const siteStatus = status || 'draft';
    const siteAccess = access || 'Public';

    if (!VALID_CATEGORIES.has(siteCategory)) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${Array.from(VALID_CATEGORIES).join(', ')}` });
    }
    if (!VALID_STATUSES.has(siteStatus)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${Array.from(VALID_STATUSES).join(', ')}` });
    }
    if (!VALID_ACCESS.has(siteAccess)) {
      return res.status(400).json({ error: `Invalid access level. Must be one of: ${Array.from(VALID_ACCESS).join(', ')}` });
    }

    const cleanDomain = normalizeDomain(domain);
    const domainConflict = await db.site.findFirst({
      where: { domain: cleanDomain },
      select: { id: true, tenantId: true }
    });
    if (domainConflict) {
      return res.status(409).json({ error: `Domain "${cleanDomain}" is already in use by another site.` });
    }

    if (brandId && !(await validateBrandOwnership(db, tenantId, brandId))) {
      return res.status(400).json({ error: 'Selected Brand Kit does not belong to this workspace.' });
    }

    const defaultMetricMapping: Record<string, { metricLabel: string; metricValue: string }> = {
      internal: { metricLabel: 'Active Members', metricValue: '1' },
      external: { metricLabel: 'Pages', metricValue: '3' },
      public: { metricLabel: 'Pages', metricValue: '3' }
    };

    const siteType = type || (siteCategory === 'internal' ? 'Intranet Hub' : siteCategory === 'external' ? 'Customer Portal' : 'Landing Page');

    const baseBranding = {
      accentColor: '#4f46e5',
      logoUrl: '',
      headerTitle: String(name).trim(),
      footerText: `© ${new Date().getFullYear()} ${String(name).trim()}`,
      themeConfig: {
        bgMode: 'light_clean',
        cardStyle: 'bordered',
        borderRadius: 'rounded-xl',
        fontFamily: 'Inter',
        headerLayout: 'minimal_left',
        navLinkStyle: 'pill',
      },
      ...(branding || {}),
      ...(chatConfig !== undefined ? { chatConfig } : {}),
      ...(seoConfig !== undefined ? { seoConfig } : {}),
      ...(typographyConfig !== undefined ? { typographyConfig } : {}),
      ...(customCode !== undefined ? { customCode } : {}),
      ...(localizationConfig !== undefined ? { localizationConfig } : {}),
      ...(authConfig !== undefined ? { authConfig } : {}),
      ...(appExportConfig !== undefined ? { appExportConfig } : {}),
    };

    const defaultNavConfig = navConfig || [
      { id: 'nav-1', label: 'Home', path: '/' },
      { id: 'nav-2', label: 'Help & Knowledge', path: '/help' },
      { id: 'nav-3', label: 'Contact', path: '/contact' }
    ];

    const defaultPages = [
      {
        id: 'page-home',
        title: 'Home',
        slug: '/',
        description: 'Main portal home page.',
        isHome: true,
        visibility: 'public',
        widgets: [
          { id: 'w-hero', type: 'hero', enabled: true, title: `Welcome to ${String(name).trim()}`, subtitle: description || 'Explore services, submit requests, and track updates in one place.' },
          { id: 'w-quick-links', type: 'quick_links', enabled: true, title: 'Quick Links' }
        ]
      },
      {
        id: 'page-help',
        title: 'Help & Knowledge',
        slug: '/help',
        description: 'Search help articles and guides.',
        isHome: false,
        visibility: 'public',
        widgets: [
          { id: 'w-kb-search', type: 'kb_search', enabled: true, title: 'Search Knowledge Base' }
        ]
      },
      {
        id: 'page-contact',
        title: 'Contact & Support',
        slug: '/contact',
        description: 'Submit an inquiry or support request.',
        isHome: false,
        visibility: 'public',
        widgets: [
          { id: 'w-contact-form', type: 'ticket_form', enabled: true, title: 'Submit a Request' }
        ]
      }
    ];

    const site = await db.site.create({
      data: {
        tenantId,
        brandId: brandId || null,
        name: String(name).trim(),
        description: description || '',
        category: siteCategory,
        type: siteType,
        domain: cleanDomain,
        status: siteStatus,
        access: siteAccess,
        branding: baseBranding,
        navConfig: defaultNavConfig,
        pagesConfig: pagesConfig || defaultPages,
        metrics: metrics || defaultMetricMapping[siteCategory] || { metricLabel: 'Pages', metricValue: '3' }
      },
      include: { brand: true }
    });

    const unpacked = unpackSiteConfigs(site);
    await recordAudit(db, req, tenantId, 'SITE_CREATED', site.id, { name: site.name, domain: site.domain, category: site.category });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'created', siteId: site.id });
    triggerWebhooks(tenantId, 'site.created', { id: site.id, name: site.name, domain: site.domain, status: site.status, access: site.access });

    res.status(201).json(unpacked);
  } catch (err: any) {
    console.error('[SitesAPI] POST / Error:', err);
    res.status(500).json({ error: 'Failed to create site' });
  }
});

// PUT update site details, branding, and widget pages
router.put('/:id', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;
    const {
      name,
      description,
      category,
      type,
      domain,
      status,
      access,
      brandId,
      branding,
      navConfig,
      pagesConfig,
      metrics,
      chatConfig,
      seoConfig,
      typographyConfig,
      customCode,
      localizationConfig,
      authConfig,
      appExportConfig
    } = req.body;

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Site not found' });
    }

    if (category !== undefined && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid site category' });
    }
    if (status !== undefined && !VALID_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid site status' });
    }
    if (access !== undefined && !VALID_ACCESS.has(access)) {
      return res.status(400).json({ error: 'Invalid site access level' });
    }

    let nextDomain = existing.domain;
    if (domain !== undefined) {
      nextDomain = normalizeDomain(domain);
      if (nextDomain && nextDomain !== existing.domain) {
        const conflict = await db.site.findFirst({
          where: { domain: nextDomain, id: { not: id } },
          select: { id: true }
        });
        if (conflict) {
          return res.status(409).json({ error: `Domain "${nextDomain}" is already in use.` });
        }
      }
    }

    if (brandId !== undefined && brandId !== null && !(await validateBrandOwnership(db, tenantId, brandId))) {
      return res.status(400).json({ error: 'Selected Brand Kit does not belong to this workspace.' });
    }

    const existingBranding = (existing.branding && typeof existing.branding === 'object') ? existing.branding : {};
    const mergedBranding = {
      ...existingBranding,
      ...(branding || {}),
      ...(chatConfig !== undefined ? { chatConfig } : {}),
      ...(seoConfig !== undefined ? { seoConfig } : {}),
      ...(typographyConfig !== undefined ? { typographyConfig } : {}),
      ...(customCode !== undefined ? { customCode } : {}),
      ...(localizationConfig !== undefined ? { localizationConfig } : {}),
      ...(authConfig !== undefined ? { authConfig } : {}),
      ...(appExportConfig !== undefined ? { appExportConfig } : {})
    };

    const updated = await db.site.update({
      where: { id },
      data: {
        name: name !== undefined ? String(name).trim() : existing.name,
        description: description !== undefined ? description : existing.description,
        category: category !== undefined ? category : existing.category,
        type: type !== undefined ? type : existing.type,
        domain: nextDomain,
        status: status !== undefined ? status : existing.status,
        access: access !== undefined ? access : existing.access,
        brandId: brandId !== undefined ? (brandId || null) : existing.brandId,
        branding: mergedBranding,
        navConfig: navConfig !== undefined ? navConfig : existing.navConfig,
        pagesConfig: pagesConfig !== undefined ? pagesConfig : existing.pagesConfig,
        metrics: metrics !== undefined ? metrics : existing.metrics
      },
      include: { brand: true }
    });

    await recordAudit(db, req, tenantId, 'SITE_UPDATED', updated.id, { name: updated.name, status: updated.status });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'updated', siteId: updated.id });
    triggerWebhooks(tenantId, 'site.updated', { id: updated.id, name: updated.name, domain: updated.domain, status: updated.status, access: updated.access });

    res.json(unpackSiteConfigs(updated));
  } catch (err: any) {
    console.error('[SitesAPI] PUT /:id Error:', err);
    res.status(500).json({ error: 'Failed to update site' });
  }
});

// PATCH update site status
router.patch('/:id/status', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !VALID_STATUSES.has(status)) {
      return res.status(400).json({ error: `Status must be one of: ${Array.from(VALID_STATUSES).join(', ')}` });
    }

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Site not found' });
    }

    const updated = await db.site.update({
      where: { id },
      data: { status },
      include: { brand: true }
    });

    await recordAudit(db, req, tenantId, 'SITE_STATUS_CHANGED', updated.id, { from: existing.status, to: status });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'status_changed', siteId: updated.id, status });

    res.json(unpackSiteConfigs(updated));
  } catch (err: any) {
    console.error('[SitesAPI] PATCH /:id/status Error:', err);
    res.status(500).json({ error: 'Failed to update site status' });
  }
});

// POST /:id/publish & /:id/unpublish
router.post('/:id/publish', authorize('manage:sites'), requireApiScope('publish:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Site not found' });

    const updated = await db.site.update({
      where: { id },
      data: { status: 'active' },
      include: { brand: true }
    });

    await recordAudit(db, req, tenantId, 'SITE_PUBLISHED', updated.id, { name: updated.name, domain: updated.domain });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'published', siteId: updated.id });
    triggerWebhooks(tenantId, 'site.published', { id: updated.id, name: updated.name, domain: updated.domain, status: updated.status, access: updated.access });
    res.json(unpackSiteConfigs(updated));
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/publish Error:', err);
    res.status(500).json({ error: 'Failed to publish site' });
  }
});

router.post('/:id/unpublish', authorize('manage:sites'), requireApiScope('publish:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Site not found' });

    const updated = await db.site.update({
      where: { id },
      data: { status: 'offline' },
      include: { brand: true }
    });

    await recordAudit(db, req, tenantId, 'SITE_UNPUBLISHED', updated.id, { name: updated.name });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'unpublished', siteId: updated.id });
    triggerWebhooks(tenantId, 'site.unpublished', { id: updated.id, name: updated.name, domain: updated.domain, status: updated.status });
    res.json(unpackSiteConfigs(updated));
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/unpublish Error:', err);
    res.status(500).json({ error: 'Failed to unpublish site' });
  }
});

// POST /:id/duplicate — Clone an existing site as a draft
router.post('/:id/duplicate', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Site not found' });

    const suffix = Math.random().toString(36).slice(2, 6);
    const copyName = req.body?.name ? String(req.body.name).trim() : `${existing.name} (Copy)`;
    const copyDomain = req.body?.domain
      ? normalizeDomain(req.body.domain)
      : `${normalizeDomain(existing.domain || 'site')}-copy-${suffix}`;

    const clone = await db.site.create({
      data: {
        tenantId,
        brandId: existing.brandId,
        name: copyName,
        description: existing.description,
        category: existing.category,
        type: existing.type,
        domain: copyDomain,
        status: 'draft',
        access: existing.access,
        branding: existing.branding || {},
        navConfig: existing.navConfig || [],
        pagesConfig: existing.pagesConfig || [],
        metrics: existing.metrics || {},
      },
      include: { brand: true }
    });

    await recordAudit(db, req, tenantId, 'SITE_DUPLICATED', clone.id, { sourceSiteId: existing.id, name: clone.name });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'created', siteId: clone.id });
    res.status(201).json(unpackSiteConfigs(clone));
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/duplicate Error:', err);
    res.status(500).json({ error: 'Failed to duplicate site' });
  }
});

// Granular Page & Navigation APIs (Headless CMS write)
router.get('/:id/pages', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });
    res.json(Array.isArray(site.pagesConfig) ? site.pagesConfig : []);
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id/pages Error:', err);
    res.status(500).json({ error: 'Failed to fetch site pages' });
  }
});

router.post('/:id/pages', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const { title, slug, description, visibility, widgets } = req.body;
    if (!title || !slug) {
      return res.status(400).json({ error: 'Page title and slug are required' });
    }
    const pages = Array.isArray(site.pagesConfig) ? [...site.pagesConfig] : [];
    const newPage = {
      id: `page-${Date.now()}`,
      title: String(title).trim(),
      slug: String(slug).startsWith('/') ? String(slug) : `/${slug}`,
      description: description || '',
      isHome: pages.length === 0,
      visibility: visibility || 'public',
      widgets: Array.isArray(widgets) ? widgets : [],
    };
    pages.push(newPage);
    await db.site.update({ where: { id: site.id }, data: { pagesConfig: pages } });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'page_added', siteId: site.id });
    res.status(201).json(newPage);
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/pages Error:', err);
    res.status(500).json({ error: 'Failed to add page' });
  }
});

router.put('/:id/pages/:pageId', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const pages = Array.isArray(site.pagesConfig) ? [...site.pagesConfig] : [];
    const idx = pages.findIndex((p: any) => p.id === req.params.pageId);
    if (idx === -1) return res.status(404).json({ error: 'Page not found' });

    pages[idx] = { ...pages[idx], ...req.body, id: req.params.pageId };
    await db.site.update({ where: { id: site.id }, data: { pagesConfig: pages } });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'page_updated', siteId: site.id });
    res.json(pages[idx]);
  } catch (err: any) {
    console.error('[SitesAPI] PUT /:id/pages/:pageId Error:', err);
    res.status(500).json({ error: 'Failed to update page' });
  }
});

router.delete('/:id/pages/:pageId', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const pages = Array.isArray(site.pagesConfig) ? [...site.pagesConfig] : [];
    if (pages.length <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last remaining page on a site.' });
    }
    const nextPages = pages.filter((p: any) => p.id !== req.params.pageId);
    if (nextPages.length === pages.length) return res.status(404).json({ error: 'Page not found' });

    await db.site.update({ where: { id: site.id }, data: { pagesConfig: nextPages } });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'page_deleted', siteId: site.id });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[SitesAPI] DELETE /:id/pages/:pageId Error:', err);
    res.status(500).json({ error: 'Failed to delete page' });
  }
});

router.put('/:id/navigation', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const navItems = Array.isArray(req.body?.navConfig) ? req.body.navConfig : Array.isArray(req.body) ? req.body : null;
    if (!navItems) return res.status(400).json({ error: 'Expected an array of navigation items' });

    const updated = await db.site.update({
      where: { id: site.id },
      data: { navConfig: navItems },
      include: { brand: true }
    });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'navigation_updated', siteId: site.id });
    res.json(unpackSiteConfigs(updated));
  } catch (err: any) {
    console.error('[SitesAPI] PUT /:id/navigation Error:', err);
    res.status(500).json({ error: 'Failed to update navigation' });
  }
});

// GET & POST Custom Domain DNS Verification (Real DNS CNAME/TXT lookup)
const verifyDomainDns = async (domain: string) => {
  const cleanHost = normalizeDomain(domain).split('/')[0];
  if (!cleanHost || cleanHost.endsWith('.aurora.app') || cleanHost.endsWith('.aurora.local') || cleanHost === 'localhost') {
    return {
      domain: cleanHost,
      isCustomDomain: false,
      dnsVerified: true,
      sslStatus: 'managed',
      cnameRecords: [],
      message: 'Managed Aurora subdomain — SSL is automatically provisioned.'
    };
  }

  try {
    const cnameRecords = await dns.promises.resolveCname(cleanHost).catch(() => [] as string[]);
    const txtRecords = await dns.promises.resolveTxt(cleanHost).catch(() => [] as string[][]);
    const flattenedTxt = txtRecords.map((r) => r.join(''));
    const verified = cnameRecords.some((r) => r.toLowerCase().includes('aurora')) || flattenedTxt.some((t) => t.includes('aurora-verify='));
    return {
      domain: cleanHost,
      isCustomDomain: true,
      dnsVerified: verified,
      sslStatus: verified ? 'active' : 'pending_dns',
      cnameRecords,
      txtRecords: flattenedTxt,
      expectedCname: 'edge.aurora.app',
      message: verified
        ? 'DNS record verified and SSL is active.'
        : 'Add a CNAME record pointing to edge.aurora.app and click Verify DNS.'
    };
  } catch {
    return {
      domain: cleanHost,
      isCustomDomain: true,
      dnsVerified: false,
      sslStatus: 'pending_dns',
      cnameRecords: [],
      expectedCname: 'edge.aurora.app',
      message: 'DNS record not found yet. Add a CNAME record pointing to edge.aurora.app.'
    };
  }
};

router.get('/:id/domain/status', requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });
    const status = await verifyDomainDns(site.domain);
    res.json(status);
  } catch (err: any) {
    console.error('[SitesAPI] GET /:id/domain/status Error:', err);
    res.status(500).json({ error: 'Failed to check domain status' });
  }
});

router.post('/:id/domain/verify', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const site = await db.site.findFirst({ where: { id: req.params.id, tenantId } });
    if (!site) return res.status(404).json({ error: 'Site not found' });
    const targetDomain = req.body?.domain ? normalizeDomain(req.body.domain) : site.domain;
    const result = await verifyDomainDns(targetDomain);
    res.json(result);
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/domain/verify Error:', err);
    res.status(500).json({ error: 'Failed to verify custom domain' });
  }
});

// DELETE a site (soft-delete into Recycling Bin before removing from active sites)
router.delete('/:id', authorize('manage:sites'), requireApiScope('write:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;

    const existing = await db.site.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Site not found' });
    }

    // Archive into Recycling Bin if not already archived by caller
    try {
      const alreadyTrashed = await db.recyclingBinItem?.findFirst({
        where: { tenantId, itemType: 'SITE', itemId: existing.id }
      });
      if (!alreadyTrashed && db.recyclingBinItem?.create) {
        await db.recyclingBinItem.create({
          data: {
            tenantId,
            itemType: 'SITE',
            itemId: existing.id,
            title: existing.name,
            deletedBy: req.user?.uid || 'system',
            payload: existing,
          }
        });
      }
    } catch {
      // Proceed even if recycling bin model is unavailable
    }

    await db.site.delete({ where: { id } });

    await recordAudit(db, req, tenantId, 'SITE_DELETED', existing.id, { name: existing.name, domain: existing.domain });
    emitTenantUpdate(tenantId, 'site_updated', { action: 'deleted', siteId: existing.id });
    triggerWebhooks(tenantId, 'site.deleted', { id: existing.id, name: existing.name, domain: existing.domain });

    res.json({ success: true, message: `Site "${existing.name}" moved to Recycling Bin.` });
  } catch (err: any) {
    console.error('[SitesAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete site' });
  }
});

// POST /api/sites/:id/export-mobile-bundle
router.post('/:id/export-mobile-bundle', authorize('manage:sites'), requireApiScope('read:sites'), async (req: TenantRequest, res: Response) => {
  try {
    const ctx = getStrictTenantContext(req, res);
    if (!ctx) return;
    const { db, tenantId } = ctx;
    const { id } = req.params;
    const { config } = req.body;

    const site = await db.site.findFirst({ where: { id, tenantId } });
    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    const appId = config?.appId || `com.aurora.${site.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const appName = config?.appName || site.name;
    const version = config?.version || '1.0.0';

    const mobileManifest = {
      generator: 'Aurora Sites Studio Mobile Manifest v2.0',
      timestamp: new Date().toISOString(),
      siteId: site.id,
      app: {
        appId,
        appName,
        version,
        buildNumber: config?.buildNumber || 1,
        platform: config?.platform || 'all',
        entryUrl: `https://${site.domain || 'portal.aurora.app'}/portal/${site.id}`,
        branding: site.branding || {},
        pushEnabled: !!config?.pushNotificationsEnabled,
        cameraEnabled: !!config?.cameraAccessEnabled,
        biometricsEnabled: !!config?.biometricsEnabled
      },
      capacitorConfig: {
        appId,
        appName,
        webDir: 'dist',
        server: {
          url: `https://${site.domain || 'portal.aurora.app'}/portal/${site.id}`,
          cleartext: false
        },
        plugins: {
          PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
          SplashScreen: { backgroundColor: config?.splashBgColor || '#ffffff', launchShowDuration: 2000 }
        }
      },
      reactNativeExpoConfig: {
        name: appName,
        slug: appName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        version,
        orientation: 'portrait',
        icon: config?.iconUrl || './assets/icon.png',
        userInterfaceStyle: 'automatic',
        splash: {
          image: config?.iconUrl || './assets/splash.png',
          resizeMode: 'contain',
          backgroundColor: config?.splashBgColor || '#ffffff'
        },
        ios: { supportsTablet: true, bundleIdentifier: appId },
        android: {
          adaptiveIcon: {
            foregroundImage: config?.iconUrl || './assets/adaptive-icon.png',
            backgroundColor: config?.splashBgColor || '#ffffff'
          },
          package: appId
        }
      },
      buildCommands: {
        capacitorAndroid: 'npx cap add android && npx cap open android',
        capacitorIos: 'npx cap add ios && npx cap open ios',
        expoBuild: 'npx eas build --platform all'
      }
    };

    res.json({
      success: true,
      message: 'Mobile app manifest exported successfully.',
      manifest: mobileManifest
    });
  } catch (err: any) {
    console.error('[SitesAPI] POST /:id/export-mobile-bundle Error:', err);
    res.status(500).json({ error: 'Failed to generate mobile export manifest' });
  }
});

export default router;
