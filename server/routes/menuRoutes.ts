import express, { Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { requireApiScope } from '../middleware/authorize';
import { globalPrisma } from '../lib/prisma';
import { emitTenantUpdate } from '../socket';
import {
  auditMenuHealth,
  resolveEffectiveMenuForUser,
  validateScopeMenuPayload,
} from '../services/menuValidationService';

const router = express.Router();

const VALID_SCOPES = new Set(['default', 'role', 'team', 'position', 'user', 'app']);

async function canManageTenantMenus(req: TenantRequest, tenantId: string): Promise<boolean> {
  const user = req.user;
  if (!user) return false;
  if (user.isSuperAdmin || user.isApiKey) return true;

  const membership = await globalPrisma.tenantMember.findUnique({
    where: { userId_tenantId: { userId: user.uid, tenantId } },
    select: { licenceType: true, roleId: true },
  });

  const roleLower = String(membership?.roleId || '').toLowerCase();
  if (
    membership?.licenceType === 'Developer' ||
    ['admin', 'tenant_admin', 'owner', 'superadmin'].includes(roleLower)
  ) {
    return true;
  }

  return false;
}

/**
 * GET /api/menus
 * Lists all menu scopes (default, roles, teams, positions, users, solutionMenus),
 * layout settings, and affected seat counts per scope.
 */
router.get('/', requireApiScope('read:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const allowed = await canManageTenantMenus(req, tenantId);
    if (!allowed) {
      return res.status(403).json({
        error: 'An Admin role or Developer licence seat is required to inspect all tenant menus.',
      });
    }

    const [tenant, members] = await Promise.all([
      globalPrisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, menuConfig: true, branding: true },
      }),
      globalPrisma.tenantMember.findMany({
        where: { tenantId },
        select: {
          id: true,
          roleId: true,
          licenceType: true,
          teamId: true,
          positionId: true,
          permissionGroups: { select: { permissionGroupId: true } },
        },
      }),
    ]);

    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const raw = (tenant.menuConfig && typeof tenant.menuConfig === 'object' ? tenant.menuConfig : {}) as any;
    const defaultScope = raw.default || (Array.isArray(raw.sections) ? { sections: raw.sections } : { sections: [] });
    const roles = raw.roles && typeof raw.roles === 'object' ? raw.roles : {};
    const teams = raw.teams && typeof raw.teams === 'object' ? raw.teams : {};
    const positions = raw.positions && typeof raw.positions === 'object' ? raw.positions : {};
    const users = raw.users && typeof raw.users === 'object' ? raw.users : {};
    const apps = raw.apps && typeof raw.apps === 'object' ? raw.apps : {};
    const solutionMenus = Array.isArray(raw.solutionMenus) ? raw.solutionMenus : [];

    // Compute affected member counts per scope
    const impactCounts: Record<string, number> = {
      default: members.length,
    };
    for (const roleKey of Object.keys(roles)) {
      const lower = roleKey.toLowerCase();
      impactCounts[`role:${roleKey}`] = members.filter(
        (m: any) =>
          String(m.roleId || '').toLowerCase() === lower ||
          String(m.licenceType || '').toLowerCase() === lower ||
          (m.permissionGroups || []).some((pg: any) => pg.permissionGroupId === roleKey)
      ).length;
    }
    for (const teamId of Object.keys(teams)) {
      impactCounts[`team:${teamId}`] = members.filter((m: any) => m.teamId === teamId).length;
    }
    for (const posId of Object.keys(positions)) {
      impactCounts[`position:${posId}`] = members.filter((m: any) => m.positionId === posId).length;
    }
    for (const userId of Object.keys(users)) {
      impactCounts[`user:${userId}`] = members.some((m: any) => m.id === userId) ? 1 : 0;
    }

    const branding = (tenant.branding && typeof tenant.branding === 'object' ? tenant.branding : {}) as any;

    res.json({
      tenantId: tenant.id,
      layoutStyle: branding.layout_style || 'sidebar',
      showBreadcrumbs: branding.show_breadcrumbs !== false,
      default: defaultScope,
      roles,
      teams,
      positions,
      users,
      apps,
      solutionMenus,
      impactCounts,
      totalMembers: members.length,
    });
  } catch (error: any) {
    console.error('[MenuAPI] GET /api/menus error:', error);
    res.status(500).json({ error: error.message || 'Failed to load menus' });
  }
});

/**
 * GET /api/menus/resolved
 * Resolves the effective menu for the authenticated user, OR (for Admins/Developers/API keys)
 * simulates resolution for ?userId=, ?roleId=, ?teamId=, or ?positionId=.
 */
router.get('/resolved', requireApiScope('read:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const { userId, roleId, teamId, positionId, appId } = req.query as Record<string, string | undefined>;
    const isSimulating = Boolean(userId || roleId || teamId || positionId);

    if (isSimulating) {
      const allowed = await canManageTenantMenus(req, tenantId);
      if (!allowed) {
        return res.status(403).json({ error: 'Admin or Developer access is required to simulate another user menu.' });
      }
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true, branding: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    let simMemberId: string | null = null;
    let simTeamId: string | null = teamId || null;
    let simPositionId: string | null = positionId || null;
    let simRoleId: string | null = roleId || null;
    let simLicenceType: string | null = null;
    let simGroupIds: string[] = roleId ? [roleId] : [];
    let simGroupNames: string[] = [];
    let simMemberMenu: any = null;
    let simIsAdmin = false;

    if (userId) {
      const targetMember = await globalPrisma.tenantMember.findFirst({
        where: { tenantId, OR: [{ id: userId }, { userId }] },
        include: {
          permissionGroups: { include: { permissionGroup: { select: { id: true, name: true } } } },
        },
      });
      if (targetMember) {
        simMemberId = targetMember.id;
        simTeamId = targetMember.teamId;
        simPositionId = targetMember.positionId;
        simRoleId = targetMember.roleId;
        simLicenceType = targetMember.licenceType;
        simMemberMenu = targetMember.menuConfig;
        simGroupIds = targetMember.permissionGroups.map((pg: any) => pg.permissionGroupId);
        simGroupNames = targetMember.permissionGroups
          .map((pg: any) => pg.permissionGroup?.name)
          .filter(Boolean);
        simIsAdmin = ['admin', 'tenant_admin', 'owner'].includes(String(targetMember.roleId || '').toLowerCase());
      }
    } else if (!isSimulating && req.user && !req.user.isApiKey) {
      const selfMember = await globalPrisma.tenantMember.findUnique({
        where: { userId_tenantId: { userId: req.user.uid, tenantId } },
        include: {
          permissionGroups: { include: { permissionGroup: { select: { id: true, name: true } } } },
        },
      });
      if (selfMember) {
        simMemberId = selfMember.id;
        simTeamId = selfMember.teamId;
        simPositionId = selfMember.positionId;
        simRoleId = selfMember.roleId;
        simLicenceType = selfMember.licenceType;
        simMemberMenu = selfMember.menuConfig;
        simGroupIds = selfMember.permissionGroups.map((pg: any) => pg.permissionGroupId);
        simGroupNames = selfMember.permissionGroups
          .map((pg: any) => pg.permissionGroup?.name)
          .filter(Boolean);
        simIsAdmin =
          Boolean(req.user.isSuperAdmin) ||
          ['admin', 'tenant_admin', 'owner'].includes(String(selfMember.roleId || '').toLowerCase());
      }
    } else if (roleId) {
      const pg = await globalPrisma.permissionGroup.findFirst({
        where: { tenantId, OR: [{ id: roleId }, { name: roleId }] },
        select: { id: true, name: true },
      });
      if (pg) {
        simGroupIds = [pg.id];
        simGroupNames = [pg.name];
      }
      simIsAdmin = ['admin', 'tenant_admin', 'owner'].includes(roleId.toLowerCase());
    }

    const { menuConfig, matchedScope } = resolveEffectiveMenuForUser({
      tenantMenuConfig: tenant.menuConfig,
      memberMenuConfig: simMemberMenu,
      memberId: simMemberId,
      teamId: simTeamId,
      positionId: simPositionId,
      roleId: simRoleId,
      licenceType: simLicenceType,
      permissionGroupIds: simGroupIds,
      permissionGroupNames: simGroupNames,
      isAdmin: simIsAdmin,
      appId: appId || null,
    });

    const branding = (tenant.branding && typeof tenant.branding === 'object' ? tenant.branding : {}) as any;

    res.json({
      matchedScope,
      layoutStyle: branding.layout_style || 'sidebar',
      showBreadcrumbs: branding.show_breadcrumbs !== false,
      menuConfig: menuConfig || { sections: [] },
    });
  } catch (error: any) {
    console.error('[MenuAPI] GET /api/menus/resolved error:', error);
    res.status(500).json({ error: error.message || 'Failed to resolve menu' });
  }
});

/**
 * GET /api/menus/health
 * Audits all menu scopes for broken/orphaned links (deleted modules, pages, queues, reports, sites, searches).
 */
router.get('/health', requireApiScope('read:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const allowed = await canManageTenantMenus(req, tenantId);
    if (!allowed) {
      return res.status(403).json({ error: 'Admin or Developer access is required to run menu health audits.' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const report = await auditMenuHealth(tenantId, tenant.menuConfig);
    res.json(report);
  } catch (error: any) {
    console.error('[MenuAPI] GET /api/menus/health error:', error);
    res.status(500).json({ error: error.message || 'Failed to audit menu health' });
  }
});

/**
 * GET /api/menus/apps
 * Returns App Menu Profiles accessible to the authenticated user (powers the Multi-App Switcher).
 */
router.get('/apps', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const [tenant, membership] = await Promise.all([
      globalPrisma.tenant.findUnique({
        where: { id: tenantId },
        select: { menuConfig: true },
      }),
      req.user && !req.user.isApiKey
        ? globalPrisma.tenantMember.findUnique({
            where: { userId_tenantId: { userId: req.user.uid, tenantId } },
            include: {
              permissionGroups: { include: { permissionGroup: { select: { id: true, name: true } } } },
            },
          })
        : Promise.resolve(null),
    ]);

    const raw = (tenant?.menuConfig && typeof tenant.menuConfig === 'object' ? tenant.menuConfig : {}) as any;
    const appsMap = raw.apps && typeof raw.apps === 'object' ? raw.apps : {};

    const isAdmin =
      Boolean(req.user?.isSuperAdmin || req.user?.isApiKey) ||
      ['admin', 'tenant_admin', 'owner'].includes(String(membership?.roleId || '').toLowerCase());
    const userTokens = new Set<string>(
      [
        membership?.roleId,
        membership?.licenceType,
        ...(membership?.permissionGroups?.map((pg: any) => pg.permissionGroupId) || []),
        ...(membership?.permissionGroups?.map((pg: any) => pg.permissionGroup?.name) || []),
      ]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase())
    );

    const visibleApps = Object.entries(appsMap)
      .map(([id, cfg]: [string, any]) => ({
        id,
        name: cfg?.name || cfg?.title || id,
        description: cfg?.description || '',
        iconName: cfg?.iconName || 'Compass',
        color: cfg?.color || 'indigo',
        layoutStyle: cfg?.layoutStyle || 'sidebar',
        visibleToRoles: Array.isArray(cfg?.visibleToRoles) ? cfg.visibleToRoles : [],
        sections: Array.isArray(cfg?.sections) ? cfg.sections : [],
      }))
      .filter((app) => {
        if (isAdmin || app.visibleToRoles.length === 0) return true;
        return app.visibleToRoles.some((r: string) => userTokens.has(r.toLowerCase()));
      });

    res.json({ apps: visibleApps });
  } catch (error: any) {
    console.error('[MenuAPI] GET /api/menus/apps error:', error);
    res.status(500).json({ error: error.message || 'Failed to load app menus' });
  }
});

/**
 * POST /api/menus/analytics/track
 * Lightweight fire-and-forget click tracker for workspace navigation items.
 */
router.post('/analytics/track', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const { itemId, label, to } = req.body || {};
    const key = String(itemId || to || '').trim().slice(0, 160);
    if (!key) return res.status(400).json({ error: 'itemId or to is required' });

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const ws = (tenant.workspaceSettings && typeof tenant.workspaceSettings === 'object' ? { ...(tenant.workspaceSettings as any) } : {}) as any;
    const analytics = ws.menuAnalytics && typeof ws.menuAnalytics === 'object' ? { ...ws.menuAnalytics } : {};
    const itemsMap = analytics.items && typeof analytics.items === 'object' ? { ...analytics.items } : {};

    const prev = itemsMap[key] || { clicks: 0 };
    itemsMap[key] = {
      itemId: String(itemId || key).slice(0, 120),
      label: String(label || prev.label || key).slice(0, 120),
      to: String(to || prev.to || '').slice(0, 240),
      clicks: (Number(prev.clicks) || 0) + 1,
      lastClickedAt: new Date().toISOString(),
    };

    ws.menuAnalytics = {
      totalClicks: (Number(analytics.totalClicks) || 0) + 1,
      updatedAt: new Date().toISOString(),
      items: itemsMap,
    };

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: ws },
    });

    res.json({ success: true });
  } catch (error: any) {
    console.error('[MenuAPI] POST /api/menus/analytics/track error:', error);
    res.status(500).json({ error: 'Failed to track menu click' });
  }
});

/**
 * GET /api/menus/analytics
 * Returns click analytics per menu item, top-used items, and zero-click unused items.
 */
router.get('/analytics', requireApiScope('read:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const allowed = await canManageTenantMenus(req, tenantId);
    if (!allowed) {
      return res.status(403).json({ error: 'Admin or Developer access is required to view menu analytics.' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true, workspaceSettings: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const ws = (tenant.workspaceSettings && typeof tenant.workspaceSettings === 'object' ? tenant.workspaceSettings : {}) as any;
    const analytics = ws.menuAnalytics || { totalClicks: 0, items: {} };
    const itemsMap: Record<string, any> = analytics.items || {};

    const ranked = Object.values(itemsMap).sort((a: any, b: any) => (b.clicks || 0) - (a.clicks || 0));

    // Find zero-click items in the default menu
    const cfg = (tenant.menuConfig && typeof tenant.menuConfig === 'object' ? tenant.menuConfig : {}) as any;
    const defaultSections: any[] = cfg.default?.sections || (Array.isArray(cfg.sections) ? cfg.sections : []);
    const unusedItems: Array<{ sectionId: string; sectionTitle: string; itemId: string; label: string; to: string }> = [];

    const walk = (sec: any, list: any[]) => {
      for (const it of list || []) {
        if (!it || it.isSubtitle) continue;
        const clicks = itemsMap[it.id]?.clicks || (it.to ? itemsMap[it.to]?.clicks : 0) || 0;
        if (clicks === 0) {
          unusedItems.push({
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: it.id,
            label: it.label,
            to: it.to || '',
          });
        }
        if (Array.isArray(it.children)) walk(sec, it.children);
      }
    };
    for (const sec of defaultSections) walk(sec, sec.items || []);

    res.json({
      totalClicks: Number(analytics.totalClicks) || 0,
      updatedAt: analytics.updatedAt || null,
      items: itemsMap,
      topItems: ranked.slice(0, 15),
      unusedItems,
    });
  } catch (error: any) {
    console.error('[MenuAPI] GET /api/menus/analytics error:', error);
    res.status(500).json({ error: error.message || 'Failed to load menu analytics' });
  }
});

/**
 * PUT /api/menus/:scopeType/:scopeId?
 * Validated update for a single menu scope while preserving all other scopes and solutionMenus.
 */
router.put('/:scopeType/:scopeId?', requireApiScope('write:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const allowed = await canManageTenantMenus(req, tenantId);
    if (!allowed) {
      return res.status(403).json({
        error: 'An Admin role or Developer licence seat is required to update menus.',
      });
    }

    const scopeType = String(req.params.scopeType || '').toLowerCase();
    const scopeId = req.params.scopeId ? decodeURIComponent(req.params.scopeId) : '';

    if (!VALID_SCOPES.has(scopeType)) {
      return res.status(400).json({ error: `Invalid scopeType "${scopeType}". Expected: default, role, team, position, or user.` });
    }
    if (scopeType !== 'default' && !scopeId) {
      return res.status(400).json({ error: `scopeId is required for scopeType "${scopeType}"` });
    }

    let validatedScope: ReturnType<typeof validateScopeMenuPayload>;
    try {
      validatedScope = validateScopeMenuPayload(req.body);
    } catch (validationErr: any) {
      return res.status(400).json({ error: validationErr.message || 'Invalid menu payload' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true, branding: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const current = (tenant.menuConfig && typeof tenant.menuConfig === 'object' ? { ...(tenant.menuConfig as any) } : {}) as any;
    if (!current.default) {
      current.default = Array.isArray(current.sections) ? { sections: current.sections } : { sections: [] };
    }
    current.roles = current.roles && typeof current.roles === 'object' ? { ...current.roles } : {};
    current.teams = current.teams && typeof current.teams === 'object' ? { ...current.teams } : {};
    current.positions = current.positions && typeof current.positions === 'object' ? { ...current.positions } : {};
    current.users = current.users && typeof current.users === 'object' ? { ...current.users } : {};
    current.apps = current.apps && typeof current.apps === 'object' ? { ...current.apps } : {};

    if (scopeType === 'default') {
      current.default = { ...(current.default || {}), ...validatedScope };
    } else if (scopeType === 'role') {
      current.roles[scopeId] = validatedScope;
    } else if (scopeType === 'team') {
      current.teams[scopeId] = validatedScope;
    } else if (scopeType === 'position') {
      current.positions[scopeId] = validatedScope;
    } else if (scopeType === 'user') {
      current.users[scopeId] = validatedScope;
    } else if (scopeType === 'app') {
      current.apps[scopeId] = {
        ...(current.apps[scopeId] || {}),
        id: scopeId,
        ...validatedScope,
        name: validatedScope.name || validatedScope.title || current.apps[scopeId]?.name || scopeId,
      };
    }

    const updateData: Record<string, any> = { menuConfig: current };
    if (scopeType === 'default' && (req.body.layoutStyle !== undefined || req.body.showBreadcrumbs !== undefined)) {
      const existingBranding = (tenant.branding && typeof tenant.branding === 'object' ? tenant.branding : {}) as any;
      const nextBranding = { ...existingBranding };
      if (['sidebar', 'slim', 'top'].includes(req.body.layoutStyle)) {
        nextBranding.layout_style = req.body.layoutStyle;
      }
      if (typeof req.body.showBreadcrumbs === 'boolean') {
        nextBranding.show_breadcrumbs = req.body.showBreadcrumbs;
      }
      updateData.branding = nextBranding;
    }

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: updateData,
    });

    await globalPrisma.auditLog.create({
      data: {
        tenantId,
        actorId: req.user?.uid || 'api-key',
        action: 'MENU_UPDATED',
        resourceId: scopeType === 'default' ? 'menu:default' : `menu:${scopeType}:${scopeId}`,
        newValue: {
          scopeType,
          scopeId: scopeId || 'default',
          sectionCount: validatedScope.sections.length,
          title: validatedScope.title,
        },
      },
    }).catch(() => {});

    emitTenantUpdate(tenantId, 'menu:updated', { scopeType, scopeId });

    res.json({
      success: true,
      scopeType,
      scopeId: scopeId || 'default',
      menu: validatedScope,
    });
  } catch (error: any) {
    console.error('[MenuAPI] PUT /api/menus error:', error);
    res.status(500).json({ error: error.message || 'Failed to update menu' });
  }
});

/**
 * DELETE /api/menus/:scopeType/:scopeId
 * Resets/removes a targeted menu override so affected users revert to the default menu.
 */
router.delete('/:scopeType/:scopeId', requireApiScope('write:menus'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const allowed = await canManageTenantMenus(req, tenantId);
    if (!allowed) {
      return res.status(403).json({
        error: 'An Admin role or Developer licence seat is required to delete menu overrides.',
      });
    }

    const scopeType = String(req.params.scopeType || '').toLowerCase();
    const scopeId = decodeURIComponent(req.params.scopeId || '');

    if (!['role', 'team', 'position', 'user', 'app'].includes(scopeType) || !scopeId) {
      return res.status(400).json({ error: 'Cannot delete default menu. Specify role, team, position, user, or app with a valid scopeId.' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const current = (tenant.menuConfig && typeof tenant.menuConfig === 'object' ? { ...(tenant.menuConfig as any) } : {}) as any;
    const mapKey =
      scopeType === 'role'
        ? 'roles'
        : scopeType === 'team'
          ? 'teams'
          : scopeType === 'position'
            ? 'positions'
            : scopeType === 'app'
              ? 'apps'
              : 'users';

    if (current[mapKey] && typeof current[mapKey] === 'object') {
      const nextMap = { ...current[mapKey] };
      delete nextMap[scopeId];
      current[mapKey] = nextMap;
    }

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: { menuConfig: current },
    });

    await globalPrisma.auditLog.create({
      data: {
        tenantId,
        actorId: req.user?.uid || 'api-key',
        action: 'MENU_OVERRIDE_DELETED',
        resourceId: `menu:${scopeType}:${scopeId}`,
        oldValue: { scopeType, scopeId },
      },
    }).catch(() => {});

    emitTenantUpdate(tenantId, 'menu:updated', { scopeType, scopeId, deleted: true });

    res.json({ success: true, scopeType, scopeId });
  } catch (error: any) {
    console.error('[MenuAPI] DELETE /api/menus error:', error);
    res.status(500).json({ error: error.message || 'Failed to delete menu override' });
  }
});

export default router;
