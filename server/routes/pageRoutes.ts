import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { globalPrisma } from '../lib/prisma';
import { emitTenantUpdate } from '../socket';

const router = express.Router();

const slugify = (val: string) =>
  String(val || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function normalizePageWidget(w: any, index: number) {
  if (!w || typeof w !== 'object') return null;
  const x = w.x ?? w.layout?.x ?? (index % 2 === 0 ? 0 : 6);
  const y = w.y ?? w.layout?.y ?? Math.floor(index / 2) * 5;
  const width = w.w ?? w.layout?.w ?? 6;
  const height = w.h ?? w.layout?.h ?? 5;
  const { layout: _legacyLayout, ...rest } = w;
  return {
    ...rest,
    id: w.id || `${w.type || 'widget'}-${Date.now()}-${index}`,
    type: w.type || 'rich-text',
    title: w.title ?? w.name ?? '',
    x: Number(x) || 0,
    y: Number(y) || 0,
    w: Math.max(1, Math.min(12, Number(width) || 6)),
    h: Math.max(1, Number(height) || 5),
    properties: w.properties && typeof w.properties === 'object' ? w.properties : (w.config && typeof w.config === 'object' ? w.config : {}),
  };
}

function normalizePageWidgets(raw: any): any[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((w, idx) => normalizePageWidget(w, idx)).filter(Boolean);
}

function formatPageRow(mod: any, homePageId?: string | null) {
  const cfg = (mod.config && typeof mod.config === 'object') ? (mod.config as Record<string, any>) : {};
  const rawWidgets = cfg.widgets || cfg.config?.widgets || [];
  const widgets = normalizePageWidgets(rawWidgets);
  return {
    id: mod.id,
    name: mod.name,
    slug: slugify(mod.name),
    description: cfg.description || '',
    category: mod.category || 'Workspace Pages',
    iconName: mod.icon || 'Layers',
    icon: mod.icon || 'Layers',
    type: 'PAGE',
    enabled: mod.enabled !== false,
    isHomePage: homePageId === mod.id,
    widgetsCount: widgets.length,
    widgets,
    accessControl: cfg.accessControl || { mode: 'all', allowedRoles: [], allowedTeams: [] },
    globalFilters: Array.isArray(cfg.globalFilters) ? cfg.globalFilters : [],
    config: {
      ...cfg,
      description: cfg.description || '',
      widgets,
      accessControl: cfg.accessControl || { mode: 'all', allowedRoles: [], allowedTeams: [] },
      globalFilters: Array.isArray(cfg.globalFilters) ? cfg.globalFilters : [],
    },
    createdAt: mod.createdAt,
    updatedAt: mod.updatedAt,
  };
}

function isUserAuthorizedForPage(user: any, mod: any): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || user.isApiKey) return true;
  const roleStr = String(user.role || user.roleId || '').toLowerCase();
  if (roleStr === 'admin' || roleStr === 'tenant_admin' || roleStr === 'super_admin' || roleStr === 'owner') {
    return true;
  }
  const cfg = (mod.config && typeof mod.config === 'object') ? (mod.config as Record<string, any>) : {};
  const ac = cfg.accessControl;
  if (!ac || ac.mode !== 'restricted') return true;
  const allowedRoles: string[] = Array.isArray(ac.allowedRoles) ? ac.allowedRoles.map((r: any) => String(r).toLowerCase()) : [];
  const userRoles = new Set<string>([
    roleStr,
    ...(Array.isArray(user.roleIds) ? user.roleIds.map((r: any) => String(r).toLowerCase()) : []),
    ...(Array.isArray(user.permissionGroupIds) ? user.permissionGroupIds.map((r: any) => String(r).toLowerCase()) : []),
  ]);
  if (allowedRoles.some((r) => userRoles.has(r))) return true;
  const allowedTeams: string[] = Array.isArray(ac.allowedTeams) ? ac.allowedTeams.map((t: any) => String(t)) : [];
  const userTeams = new Set<string>(Array.isArray(user.teamIds) ? user.teamIds.map((t: any) => String(t)) : []);
  if (allowedTeams.some((t) => userTeams.has(t))) return true;
  return false;
}

async function findPageByIdOrSlug(db: any, tenantId: string, idOrSlug: string) {
  const byId = await db.module.findFirst({ where: { id: idOrSlug, tenantId, type: 'PAGE' } });
  if (byId) return byId;
  const allPages = await db.module.findMany({ where: { tenantId, type: 'PAGE' } });
  const target = String(idOrSlug || '').toLowerCase();
  return allPages.find((p: any) => slugify(p.name) === target || p.name?.toLowerCase() === target) || null;
}

async function computePageDependencies(db: any, tenantId: string, page: any) {
  const pageId = page.id;
  const pageSlug = slugify(page.name);
  const pagePath = `/workspace/pages/${pageSlug}`;

  const dependencies: {
    isHomePage: boolean;
    navigationItems: { section: string; label: string; path: string }[];
    solutions: { id: string; name: string }[];
    sites: { id: string; name: string }[];
  } = {
    isHomePage: false,
    navigationItems: [],
    solutions: [],
    sites: [],
  };

  const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
  const ws = (tenant?.workspaceSettings as any) || {};
  if (ws.homePageId === pageId) {
    dependencies.isHomePage = true;
  }

  const walkNav = (items: any[], sectionTitle: string) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const to = String(item?.to || item?.path || '');
      if (
        item?.pageId === pageId ||
        item?.moduleId === pageId ||
        to === pagePath ||
        to === `/workspace/pages/${pageId}`
      ) {
        dependencies.navigationItems.push({
          section: sectionTitle,
          label: item.label || item.name || page.name,
          path: to || pagePath,
        });
      }
      if (Array.isArray(item?.children)) walkNav(item.children, sectionTitle);
    }
  };

  const menuCfg = (tenant?.menuConfig as any) || {};
  const sections = menuCfg.sections || menuCfg.default?.sections || ws.menuConfig?.sections || [];
  if (Array.isArray(sections)) {
    for (const sec of sections) {
      walkNav(sec?.items || [], sec?.title || sec?.label || 'Navigation');
    }
  }

  try {
    const solutions = await (db as any).solutionBlueprint?.findMany({ where: { tenantId } }).catch(() => []) || [];
    for (const sol of solutions) {
      const arts = Array.isArray(sol.artifacts) ? sol.artifacts : [];
      const linked = arts.some(
        (a: any) =>
          a?.type === 'PAGE' &&
          (a?.id === pageId || a?.deployedId === pageId || `page_${a?.id}` === pageId || slugify(a?.name) === pageSlug)
      );
      if (linked) {
        dependencies.solutions.push({ id: sol.id, name: sol.name });
      }
    }
  } catch {
    // ignore if table absent
  }

  try {
    const sites = await (db as any).site?.findMany({ where: { tenantId } }).catch(() => []) || [];
    for (const site of sites) {
      const raw = JSON.stringify(site.config || site.pages || {});
      if (raw.includes(pageId) || raw.includes(pagePath)) {
        dependencies.sites.push({ id: site.id, name: site.name });
      }
    }
  } catch {
    // ignore
  }

  return dependencies;
}

// GET /api/pages - List all workspace pages for tenant
router.get('/', requireApiScope('read:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const [pages, tenant] = await Promise.all([
      db.module.findMany({
        where: { tenantId, type: 'PAGE' },
        orderBy: { createdAt: 'desc' },
      }),
      globalPrisma.tenant.findUnique({ where: { id: tenantId } }),
    ]);
    const homePageId = (tenant?.workspaceSettings as any)?.homePageId || null;
    const authorized = pages.filter((p: any) => isUserAuthorizedForPage(req.user, p));
    res.json(authorized.map((p: any) => formatPageRow(p, homePageId)));
  } catch (err: any) {
    console.error('[PagesAPI] List error:', err);
    res.status(500).json({ error: 'Failed to load workspace pages' });
  }
});

// GET /api/pages/:id - Retrieve a single workspace page
router.get('/:id', requireApiScope('read:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const page = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!page) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }
    if (!isUserAuthorizedForPage(req.user, page)) {
      return res.status(403).json({ error: 'You do not have permission to view this page' });
    }
    const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
    const homePageId = (tenant?.workspaceSettings as any)?.homePageId || null;
    res.json(formatPageRow(page, homePageId));
  } catch (err: any) {
    console.error('[PagesAPI] Get error:', err);
    res.status(500).json({ error: 'Failed to retrieve workspace page' });
  }
});

// GET /api/pages/:id/dependencies - Where Used impact check
router.get('/:id/dependencies', requireApiScope('read:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const page = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!page) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }
    const deps = await computePageDependencies(db, tenantId, page);
    const totalReferences =
      (deps.isHomePage ? 1 : 0) +
      deps.navigationItems.length +
      deps.solutions.length +
      deps.sites.length;
    res.json({ pageId: page.id, pageName: page.name, totalReferences, ...deps });
  } catch (err: any) {
    console.error('[PagesAPI] Dependencies error:', err);
    res.status(500).json({ error: 'Failed to check page dependencies' });
  }
});

// POST /api/pages - Create a new workspace page
router.post('/', authorize('manage:pages'), requireApiScope('write:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { name, description, iconName, icon, widgets, accessControl, globalFilters, enabled } = req.body || {};

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Page name is required' });
    }

    const existingPages = await db.module.findMany({ where: { tenantId, type: 'PAGE' } });
    const newSlug = slugify(cleanName);
    if (existingPages.some((p: any) => slugify(p.name) === newSlug)) {
      return res.status(409).json({ error: `A page named "${cleanName}" already exists.` });
    }

    let workspace = await db.workspace.findFirst();
    if (!workspace) {
      workspace = await db.workspace.create({
        data: { name: 'Main Workspace', tenantId },
      });
    }

    const normalizedWidgets = normalizePageWidgets(widgets);
    const pageConfig = {
      description: String(description || '').trim(),
      widgets: normalizedWidgets,
      accessControl: accessControl || { mode: 'all', allowedRoles: [], allowedTeams: [] },
      globalFilters: Array.isArray(globalFilters) ? globalFilters : [],
    };

    const created = await db.module.create({
      data: {
        tenantId,
        workspaceId: workspace.id,
        name: cleanName,
        category: 'Workspace Pages',
        icon: iconName || icon || 'Layers',
        type: 'PAGE',
        isGlobal: false,
        enabled: enabled !== undefined ? Boolean(enabled) : true,
        config: pageConfig as any,
      },
    });

    const formatted = formatPageRow(created, null);
    emitTenantUpdate(tenantId, 'module_added', formatted);
    res.status(201).json(formatted);
  } catch (err: any) {
    console.error('[PagesAPI] Create error:', err);
    res.status(500).json({ error: err.message || 'Failed to create workspace page' });
  }
});

// PUT / PATCH /api/pages/:id - Update a workspace page
const handleUpdatePage = async (req: TenantRequest, res: express.Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const page = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!page) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }

    const body = req.body || {};
    const existingCfg = (page.config && typeof page.config === 'object') ? (page.config as Record<string, any>) : {};

    const nextName = body.name !== undefined ? String(body.name).trim() : page.name;
    if (!nextName) {
      return res.status(400).json({ error: 'Page name cannot be empty' });
    }

    if (nextName !== page.name) {
      const existingPages = await db.module.findMany({ where: { tenantId, type: 'PAGE' } });
      const nextSlug = slugify(nextName);
      if (existingPages.some((p: any) => p.id !== page.id && slugify(p.name) === nextSlug)) {
        return res.status(409).json({ error: `A page named "${nextName}" already exists.` });
      }
    }

    const incomingWidgets = body.widgets ?? body.config?.widgets;
    const nextWidgets = incomingWidgets !== undefined
      ? normalizePageWidgets(incomingWidgets)
      : normalizePageWidgets(existingCfg.widgets || []);

    const nextConfig = {
      ...existingCfg,
      ...(body.config && typeof body.config === 'object' ? body.config : {}),
      description: body.description !== undefined ? String(body.description) : (body.config?.description ?? existingCfg.description ?? ''),
      widgets: nextWidgets,
      accessControl: body.accessControl ?? body.config?.accessControl ?? existingCfg.accessControl ?? { mode: 'all', allowedRoles: [], allowedTeams: [] },
      globalFilters: body.globalFilters ?? body.config?.globalFilters ?? existingCfg.globalFilters ?? [],
    };

    const updated = await db.module.update({
      where: { id: page.id },
      data: {
        name: nextName,
        icon: body.iconName ?? body.icon ?? page.icon,
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : page.enabled,
        config: nextConfig as any,
      },
    });

    const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
    const homePageId = (tenant?.workspaceSettings as any)?.homePageId || null;
    const formatted = formatPageRow(updated, homePageId);
    emitTenantUpdate(tenantId, 'module_updated', formatted);
    res.json(formatted);
  } catch (err: any) {
    console.error('[PagesAPI] Update error:', err);
    res.status(500).json({ error: err.message || 'Failed to update workspace page' });
  }
};

router.put('/:id', authorize('manage:pages'), requireApiScope('write:pages'), handleUpdatePage);
router.patch('/:id', authorize('manage:pages'), requireApiScope('write:pages'), handleUpdatePage);

// POST /api/pages/:id/duplicate - Duplicate a workspace page
router.post('/:id/duplicate', authorize('manage:pages'), requireApiScope('write:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const source = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!source) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }

    const existingPages = await db.module.findMany({ where: { tenantId, type: 'PAGE' } });
    const existingSlugs = new Set(existingPages.map((p: any) => slugify(p.name)));
    let candidateName = String(req.body?.name || `${source.name} (Copy)`).trim();
    let counter = 2;
    while (existingSlugs.has(slugify(candidateName))) {
      candidateName = `${source.name} (Copy ${counter++})`;
    }

    const srcCfg = (source.config && typeof source.config === 'object') ? (source.config as Record<string, any>) : {};
    const clonedWidgets = normalizePageWidgets(srcCfg.widgets || []).map((w: any, idx: number) => ({
      ...w,
      id: `${w.type}-${Date.now()}-${idx}`,
    }));

    const duplicated = await db.module.create({
      data: {
        tenantId,
        workspaceId: source.workspaceId,
        name: candidateName,
        category: source.category || 'Workspace Pages',
        icon: source.icon || 'Layers',
        type: 'PAGE',
        isGlobal: false,
        enabled: true,
        config: {
          ...srcCfg,
          widgets: clonedWidgets,
        } as any,
      },
    });

    const formatted = formatPageRow(duplicated, null);
    emitTenantUpdate(tenantId, 'module_added', formatted);
    res.status(201).json(formatted);
  } catch (err: any) {
    console.error('[PagesAPI] Duplicate error:', err);
    res.status(500).json({ error: err.message || 'Failed to duplicate workspace page' });
  }
});

// POST /api/pages/:id/set-home - Nominate default workspace home page
router.post('/:id/set-home', authorize('manage:pages'), requireApiScope('write:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const page = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!page) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }

    const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
    const ws = (tenant?.workspaceSettings as any) || {};
    const updatedSettings = { ...ws, homePageId: page.id };

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: updatedSettings },
    });

    emitTenantUpdate(tenantId, 'tenant_updated', { workspaceSettings: updatedSettings });
    res.json({ success: true, homePageId: page.id, pageName: page.name });
  } catch (err: any) {
    console.error('[PagesAPI] Set home error:', err);
    res.status(500).json({ error: err.message || 'Failed to set default home page' });
  }
});

// DELETE /api/pages/:id - Soft-delete page to Recycling Bin & clean up references
router.delete('/:id', authorize('manage:pages'), requireApiScope('write:pages'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const page = await findPageByIdOrSlug(db, tenantId, req.params.id);
    if (!page) {
      return res.status(404).json({ error: 'Workspace page not found' });
    }

    // Archive into RecyclingBinItem for recovery
    try {
      await db.recyclingBinItem.create({
        data: {
          tenantId,
          itemType: 'PAGE',
          itemId: page.id,
          title: page.name,
          subtitle: 'Workspace Page',
          payload: formatPageRow(page, null) as any,
          deletedBy: req.user?.email || req.user?.uid || 'system',
        },
      });
    } catch (trashErr) {
      console.warn('[PagesAPI] Recycling bin archival skipped:', trashErr);
    }

    await db.module.delete({ where: { id: page.id } });

    // Clear homePageId and prune stale navigation items referencing this page
    const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
    if (tenant) {
      const ws = (tenant.workspaceSettings as any) || {};
      const tenantUpdate: Record<string, any> = {};

      if (ws.homePageId === page.id) {
        const updatedSettings = { ...ws };
        delete updatedSettings.homePageId;
        tenantUpdate.workspaceSettings = updatedSettings;
      }

      const pageSlug = slugify(page.name);
      const pagePath = `/workspace/pages/${pageSlug}`;
      const pruneItems = (items: any[]): { next: any[]; changed: boolean } => {
        if (!Array.isArray(items)) return { next: items, changed: false };
        let changed = false;
        const next: any[] = [];
        for (const item of items) {
          const to = String(item?.to || item?.path || '');
          const isMatch =
            item?.pageId === page.id ||
            item?.moduleId === page.id ||
            to === pagePath ||
            to === `/workspace/pages/${page.id}`;
          if (isMatch) {
            changed = true;
            continue;
          }
          if (Array.isArray(item?.children)) {
            const childRes = pruneItems(item.children);
            if (childRes.changed) changed = true;
            next.push({ ...item, children: childRes.next });
          } else {
            next.push(item);
          }
        }
        return { next, changed };
      };

      const menuCfg = tenant.menuConfig ? JSON.parse(JSON.stringify(tenant.menuConfig)) : null;
      if (menuCfg) {
        let menuChanged = false;
        const sections: any[] | undefined = menuCfg.sections || menuCfg.default?.sections;
        if (Array.isArray(sections)) {
          for (const sec of sections) {
            if (Array.isArray(sec?.items)) {
              const res = pruneItems(sec.items);
              if (res.changed) {
                sec.items = res.next;
                menuChanged = true;
              }
            }
          }
        }
        if (menuChanged) {
          tenantUpdate.menuConfig = menuCfg;
        }
      }

      if (Object.keys(tenantUpdate).length > 0) {
        await globalPrisma.tenant.update({
          where: { id: tenantId },
          data: tenantUpdate,
        });
      }
    }

    emitTenantUpdate(tenantId, 'module_deleted', page.id);
    res.json({ success: true, id: page.id, movedToRecyclingBin: true });
  } catch (err: any) {
    console.error('[PagesAPI] Delete error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete workspace page' });
  }
});

export default router;
