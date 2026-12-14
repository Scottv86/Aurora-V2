import { Router, Response } from 'express';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { getSavedQueryDependencies, executeSavedQuery } from '../services/queryExecutionService';

const router = Router();

const SAFE_IDENT_RE = /^[a-zA-Z0-9_]+$/;
const sanitizeIdent = (raw: string): string => String(raw || '').replace(/[^a-zA-Z0-9_]/g, '');

const isAdminUser = (user: any): boolean => {
  if (!user) return false;
  if (user.isSuperAdmin || user.isTenantAdmin) return true;
  const role = String(user.roleId || user.role || '').toLowerCase();
  return role === 'admin' || role === 'tenant admin' || role === 'owner';
};

const userHasSearchAccess = (user: any, allowedRoleIds: any): boolean => {
  if (isAdminUser(user)) return true;
  if (!Array.isArray(allowedRoleIds) || allowedRoleIds.length === 0) return true;
  const userCandidates = [
    user?.roleId,
    user?.role,
    user?.permissionGroupId,
    user?.permissionGroupName,
    ...(Array.isArray(user?.permissionGroupIds) ? user.permissionGroupIds : []),
  ]
    .filter(Boolean)
    .map((v: any) => String(v).toLowerCase());

  if (userCandidates.length === 0) return false;
  return allowedRoleIds.some((r: string) => {
    const roleLower = String(r || '').toLowerCase();
    return userCandidates.includes(roleLower);
  });
};

// Helper: Compile visual search configuration into readable preview SQL
export const compileSearchToSql = (config: {
  scopeType?: string;
  targetModuleIds?: string[];
  exposedControls?: any[];
  fieldAliases?: any[];
  entityTarget?: 'records' | 'files';
  defaultSort?: { key: string; direction: 'asc' | 'desc' };
}): string => {
  const {
    scopeType = 'MULTI_MODULE',
    targetModuleIds = [],
    exposedControls = [],
    fieldAliases = [],
    entityTarget = 'records',
    defaultSort,
  } = config;

  const whereClauses: string[] = ['r.tenant_id = :tenantId', "r.status != 'archived'"];

  if (scopeType !== 'PLATFORM' && targetModuleIds.length > 0) {
    const formattedIds = targetModuleIds.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(', ');
    whereClauses.push(`r.module_id IN (${formattedIds})`);
  }

  // Parameterized filters
  exposedControls.forEach((ctrl) => {
    const pName = sanitizeIdent(ctrl.parameterName || ctrl.id) || 'param';
    const fKey = sanitizeIdent(ctrl.fieldKey || ctrl.id) || pName;

    if (pName === 'query' || fKey === 'query') {
      whereClauses.push(
        `(:${pName} IS NULL OR :${pName} = '' OR r.data->>'title' ILIKE '%' || :${pName} || '%' OR r.data->>'name' ILIKE '%' || :${pName} || '%' OR r.data::text ILIKE '%' || :${pName} || '%')`
      );
    } else if (fKey === 'status') {
      whereClauses.push(
        `(:${pName} IS NULL OR :${pName} = '' OR r.status = ANY(string_to_array(:${pName}, ',')) OR r.status ILIKE :${pName})`
      );
    } else if (fKey === 'assigneeId' || fKey === 'assignedTo') {
      whereClauses.push(
        `(:${pName} IS NULL OR :${pName} = '' OR r.data->>'assigneeId' = :${pName} OR r.data->>'assignedTo' = :${pName})`
      );
    } else if (ctrl.controlType === 'date_preset' || ctrl.controlType === 'date_range') {
      const col =
        fKey === 'datePreset' || fKey === 'createdAt' || fKey === 'created_at'
          ? 'r.created_at'
          : fKey === 'updatedAt' || fKey === 'updated_at'
            ? 'r.updated_at'
            : `(r.data->>'${fKey}')::timestamp`;
      whereClauses.push(
        `(:${pName}From IS NULL OR ${col} >= :${pName}From) AND (:${pName}To IS NULL OR ${col} <= :${pName}To)`
      );
    } else if (ctrl.controlType === 'number_range') {
      whereClauses.push(
        `(:${pName}Min IS NULL OR NULLIF(regexp_replace(r.data->>'${fKey}', '[^0-9.-]', '', 'g'), '')::numeric >= :${pName}Min) AND (:${pName}Max IS NULL OR NULLIF(regexp_replace(r.data->>'${fKey}', '[^0-9.-]', '', 'g'), '')::numeric <= :${pName}Max)`
      );
    } else if (ctrl.controlType === 'boolean') {
      whereClauses.push(
        `(:${pName} IS NULL OR :${pName} = '' OR (r.data->>'${fKey}')::boolean = (:${pName} = 'true'))`
      );
    } else {
      whereClauses.push(
        `(:${pName} IS NULL OR :${pName} = '' OR r.data->>'${fKey}' ILIKE '%' || :${pName} || '%' OR r.data->>'${fKey}' = ANY(string_to_array(:${pName}, ',')))`
      );
    }
  });

  // Cross-module field aliases
  fieldAliases.forEach((alias) => {
    const pName = sanitizeIdent((alias.aliasName || alias.label || alias.id || '').toLowerCase());
    if (!pName) return;
    const orParts = (alias.mappings || [])
      .filter((m: any) => m?.moduleId && m?.fieldKey)
      .map((m: any) => {
        const safeMod = String(m.moduleId).replace(/'/g, "''");
        const safeKey = sanitizeIdent(m.fieldKey);
        return `(r.module_id = '${safeMod}' AND r.data->>'${safeKey}' ILIKE '%' || :${pName} || '%')`;
      });
    if (orParts.length > 0) {
      whereClauses.push(`(:${pName} IS NULL OR :${pName} = '' OR (${orParts.join(' OR ')}))`);
    }
  });

  const selectFields = [
    'r.id',
    'r.module_id',
    'm.name AS module_name',
    'm.icon AS module_icon',
    'r.status',
    "COALESCE(r.data->>'title', r.data->>'name', r.id) AS title",
    "r.data->>'assigneeId' AS assignee_id",
    "COALESCE(tm.first_name || ' ' || tm.family_name, r.data->>'assigneeName', 'Unassigned') AS assignee_name",
    "r.associations->'files' AS files",
    'r.data',
    'r.created_at',
    'r.updated_at',
  ];

  if (entityTarget === 'files') {
    whereClauses.push(
      "(r.associations->'files' IS NOT NULL AND jsonb_array_length(CASE WHEN jsonb_typeof(r.associations->'files') = 'array' THEN r.associations->'files' ELSE '[]'::jsonb END) > 0)"
    );
  }

  let orderBy = 'r.created_at DESC';
  if (defaultSort?.key) {
    const safeSort = sanitizeIdent(defaultSort.key);
    const dir = defaultSort.direction === 'asc' ? 'ASC' : 'DESC';
    if (['id', 'status', 'created_at', 'updated_at'].includes(safeSort)) {
      orderBy = `r.${safeSort} ${dir}`;
    } else if (safeSort === 'module_name') {
      orderBy = `m.name ${dir}`;
    } else if (safeSort) {
      orderBy = `r.data->>'${safeSort}' ${dir}`;
    }
  }

  return `SELECT
  ${selectFields.join(',\n  ')}
FROM records r
JOIN modules m ON m.id = r.module_id
LEFT JOIN tenant_members tm ON tm.id = (r.data->>'assigneeId')
WHERE
  ${whereClauses.join('\n  AND ')}
ORDER BY ${orderBy};`;
};

// GET /api/searches - List all searches visible to the current user
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }

    const isSearchOnly = req.query.searchOnly !== 'false';
    const includeDrafts = req.query.includeDrafts === 'true' && isAdminUser(req.user);

    const where: any = { tenantId };
    if (isSearchOnly) {
      where.isSearchEnabled = true;
    }
    if (!includeDrafts) {
      where.status = 'PUBLISHED';
    }

    const searches = await globalPrisma.savedQuery.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    const visibleSearches = searches.filter((s: any) =>
      userHasSearchAccess(req.user, s.allowedRoleIds)
    );

    res.json(visibleSearches);
  } catch (err: any) {
    console.error('[SearchesAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to load searches.' });
  }
});

// GET /api/searches/:id/dependencies - Where Used impact awareness
router.get('/:id/dependencies', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }
    const { id } = req.params;

    const found = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
      select: { id: true, slug: true, name: true },
    });

    if (!found) {
      return res.status(404).json({ error: 'Search not found.' });
    }

    const dependencies = await getSavedQueryDependencies(tenantId, found.id, found.slug);
    res.json({
      searchId: found.id,
      searchName: found.name,
      count: dependencies.length,
      dependencies,
    });
  } catch (err: any) {
    console.error('[SearchesAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: 'Failed to inspect search dependencies.' });
  }
});

// ============================================================================
// SERVER-PERSISTED PERSONAL & SHARED PRESETS (SavedView scopeType='SEARCH_PRESET')
// ============================================================================

router.get('/:id/presets', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');

    const views = await globalPrisma.savedView.findMany({
      where: {
        tenantId,
        scopeType: 'SEARCH_PRESET',
        scopeId: id,
        OR: [{ isShared: true }, ...(userId ? [{ userId }] : [])],
      },
      orderBy: [{ isShared: 'desc' }, { createdAt: 'asc' }],
    });

    res.json(
      views.map((v: any) => ({
        id: v.id,
        searchId: v.scopeId,
        userId: v.userId,
        name: v.name,
        parameters: (v.filterState as any)?.parameters || {},
        keyword: (v.filterState as any)?.keyword || '',
        isShared: Boolean(v.isShared),
        isDefault: Boolean(v.isDefault),
        createdAt: v.createdAt?.toISOString?.(),
      }))
    );
  } catch (err: any) {
    console.error('[SearchesAPI] GET /:id/presets Error:', err);
    res.status(500).json({ error: 'Failed to load search presets.' });
  }
});

router.post('/:id/presets', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');
    const { name, parameters = {}, keyword = '', isShared = false } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Preset name is required.' });
    }

    const canShare = Boolean(isShared) && isAdminUser(req.user);

    const created = await globalPrisma.savedView.create({
      data: {
        tenantId,
        userId: userId || null,
        scopeType: 'SEARCH_PRESET',
        scopeId: id,
        name: String(name).trim(),
        icon: canShare ? 'Users' : 'Bookmark',
        filterState: { parameters, keyword },
        isShared: canShare,
        isDefault: false,
      },
    });

    res.status(201).json({
      id: created.id,
      searchId: created.scopeId,
      userId: created.userId,
      name: created.name,
      parameters,
      keyword,
      isShared: created.isShared,
      isDefault: created.isDefault,
      createdAt: created.createdAt.toISOString(),
    });
  } catch (err: any) {
    console.error('[SearchesAPI] POST /:id/presets Error:', err);
    res.status(500).json({ error: 'Failed to save search preset.' });
  }
});

router.delete('/:id/presets/:presetId', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id, presetId } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');

    const existing = await globalPrisma.savedView.findFirst({
      where: { id: presetId, tenantId, scopeType: 'SEARCH_PRESET', scopeId: id },
    });
    if (!existing) return res.status(404).json({ error: 'Preset not found.' });

    if (existing.userId !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: 'You can only delete your own presets.' });
    }

    await globalPrisma.savedView.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[SearchesAPI] DELETE /:id/presets/:presetId Error:', err);
    res.status(500).json({ error: 'Failed to delete preset.' });
  }
});

// ============================================================================
// SAVED SEARCH SUBSCRIPTIONS & ALERTS (SavedView scopeType='SEARCH_ALERT')
// ============================================================================

const mapAlertView = (v: any) => {
  const fs = (v.filterState as any) || {};
  return {
    id: v.id,
    searchId: v.scopeId,
    userId: v.userId,
    name: v.name,
    frequency: fs.frequency || 'daily',
    channel: fs.channel || 'email',
    notifyEmail: fs.notifyEmail || '',
    automationId: fs.automationId || '',
    parameters: fs.parameters || {},
    keyword: fs.keyword || '',
    isActive: fs.isActive !== false,
    lastTriggeredAt: fs.lastTriggeredAt || null,
    lastMatchCount: typeof fs.lastMatchCount === 'number' ? fs.lastMatchCount : null,
    createdAt: v.createdAt?.toISOString?.(),
  };
};

router.get('/:id/alerts', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');

    const where: any = {
      tenantId,
      scopeType: 'SEARCH_ALERT',
      scopeId: id,
    };
    if (!isAdminUser(req.user) && userId) {
      where.userId = userId;
    }

    const views = await globalPrisma.savedView.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json(views.map(mapAlertView));
  } catch (err: any) {
    console.error('[SearchesAPI] GET /:id/alerts Error:', err);
    res.status(500).json({ error: 'Failed to load alert subscriptions.' });
  }
});

router.post('/:id/alerts', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');
    const userEmail = String((req.user as any)?.email || '');

    const {
      id: alertId,
      name,
      frequency = 'daily',
      channel = 'email',
      notifyEmail,
      automationId,
      parameters = {},
      keyword = '',
      isActive = true,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Alert name is required.' });
    }

    const validFreq = ['instant', 'daily', 'weekly'].includes(frequency) ? frequency : 'daily';
    const validChannel = ['email', 'in_app', 'automation'].includes(channel) ? channel : 'email';

    const statePayload = {
      frequency: validFreq,
      channel: validChannel,
      notifyEmail: notifyEmail || userEmail,
      automationId: automationId || '',
      parameters,
      keyword,
      isActive: Boolean(isActive),
      lastTriggeredAt: null,
      lastMatchCount: null,
    };

    if (alertId) {
      const existing = await globalPrisma.savedView.findFirst({
        where: { id: alertId, tenantId, scopeType: 'SEARCH_ALERT', scopeId: id },
      });
      if (!existing) return res.status(404).json({ error: 'Alert subscription not found.' });
      if (existing.userId !== userId && !isAdminUser(req.user)) {
        return res.status(403).json({ error: 'You can only update your own alert subscriptions.' });
      }
      const prevFs = (existing.filterState as any) || {};
      const updated = await globalPrisma.savedView.update({
        where: { id: existing.id },
        data: {
          name: String(name).trim(),
          filterState: {
            ...statePayload,
            lastTriggeredAt: prevFs.lastTriggeredAt || null,
            lastMatchCount: prevFs.lastMatchCount ?? null,
          },
          updatedAt: new Date(),
        },
      });
      return res.json(mapAlertView(updated));
    }

    const created = await globalPrisma.savedView.create({
      data: {
        tenantId,
        userId: userId || null,
        scopeType: 'SEARCH_ALERT',
        scopeId: id,
        name: String(name).trim(),
        icon: 'Bell',
        filterState: statePayload,
        isShared: false,
        isDefault: false,
      },
    });

    res.status(201).json(mapAlertView(created));
  } catch (err: any) {
    console.error('[SearchesAPI] POST /:id/alerts Error:', err);
    res.status(500).json({ error: 'Failed to save alert subscription.' });
  }
});

router.post('/:id/alerts/:alertId/test', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id, alertId } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');

    const alertView = await globalPrisma.savedView.findFirst({
      where: { id: alertId, tenantId, scopeType: 'SEARCH_ALERT', scopeId: id },
    });
    if (!alertView) return res.status(404).json({ error: 'Alert subscription not found.' });
    if (alertView.userId !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: 'You can only test your own alert subscriptions.' });
    }

    const searchDef = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
    });
    const targetModuleIds: string[] =
      searchDef?.scopeType !== 'PLATFORM' && Array.isArray(searchDef?.targetModuleIds)
        ? (searchDef.targetModuleIds as string[])
        : [];

    const fs = (alertView.filterState as any) || {};
    const countWhere: any = { tenantId, status: { not: 'archived' } };
    if (targetModuleIds.length > 0) {
      countWhere.moduleId = { in: targetModuleIds };
    }
    if (fs.parameters?.status) {
      const stList = String(fs.parameters.status)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (stList.length > 0) countWhere.status = { in: stList };
    }

    const matchCount = await globalPrisma.record.count({ where: countWhere });
    const triggeredAt = new Date().toISOString();

    await globalPrisma.savedView.update({
      where: { id: alertView.id },
      data: {
        filterState: {
          ...fs,
          lastTriggeredAt: triggeredAt,
          lastMatchCount: matchCount,
        },
        updatedAt: new Date(),
      },
    });

    res.json({
      matchCount,
      triggeredAt,
      message: `Alert "${alertView.name}" evaluated successfully: ${matchCount} matching ${matchCount === 1 ? 'record' : 'records'} found.`,
    });
  } catch (err: any) {
    console.error('[SearchesAPI] POST /:id/alerts/:alertId/test Error:', err);
    res.status(500).json({ error: 'Failed to test alert subscription.' });
  }
});

router.delete('/:id/alerts/:alertId', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required.' });
    const { id, alertId } = req.params;
    const userId = String((req.user as any)?.uid || (req.user as any)?.id || '');

    const existing = await globalPrisma.savedView.findFirst({
      where: { id: alertId, tenantId, scopeType: 'SEARCH_ALERT', scopeId: id },
    });
    if (!existing) return res.status(404).json({ error: 'Alert subscription not found.' });
    if (existing.userId !== userId && !isAdminUser(req.user)) {
      return res.status(403).json({ error: 'You can only delete your own alert subscriptions.' });
    }

    await globalPrisma.savedView.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[SearchesAPI] DELETE /:id/alerts/:alertId Error:', err);
    res.status(500).json({ error: 'Failed to delete alert subscription.' });
  }
});

// GET /api/searches/:id - Get single search by ID or slug
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }
    const { id } = req.params;

    const found = await globalPrisma.savedQuery.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { slug: id }],
      },
    });

    if (!found) {
      return res.status(404).json({ error: 'Search not found.' });
    }

    if (found.status === 'DRAFT' && !isAdminUser(req.user)) {
      return res.status(403).json({ error: 'This search is still a draft and not yet published.' });
    }

    if (!userHasSearchAccess(req.user, found.allowedRoleIds)) {
      return res.status(403).json({ error: 'You do not have permission to view or run this search.' });
    }

    res.json(found);
  } catch (err: any) {
    console.error('[SearchesAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to load search.' });
  }
});

// POST /api/searches - Create or Upsert search (Admin only)
router.post('/', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }

    const {
      id,
      name,
      slug,
      description,
      category,
      tags,
      iconName,
      isSearchEnabled = true,
      scopeType = 'MULTI_MODULE',
      targetModuleIds = [],
      searchConfig = {},
      allowedRoleIds = [],
      sql,
      parameters = [],
      columnsConfig = [],
      status = 'PUBLISHED',
      cacheTtlSeconds = 0,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Search name is required.' });
    }

    const normalizedStatus = status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    const searchSlug =
      slug ||
      String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      `search-${Date.now()}`;

    const finalSql =
      sql ||
      compileSearchToSql({
        scopeType,
        targetModuleIds,
        exposedControls: searchConfig?.exposedControls || [],
        fieldAliases: searchConfig?.fieldAliases || [],
        entityTarget: searchConfig?.entityTarget || 'records',
        defaultSort: searchConfig?.defaultSort,
      });

    let existing = null;
    if (id) {
      existing = await globalPrisma.savedQuery.findFirst({ where: { id, tenantId } });
    }
    if (!existing && !id) {
      existing = await globalPrisma.savedQuery.findFirst({ where: { tenantId, slug: searchSlug } });
    }

    if (existing) {
      const updated = await globalPrisma.savedQuery.update({
        where: { id: existing.id },
        data: {
          name: String(name).trim(),
          slug: searchSlug,
          description: description !== undefined ? description : existing.description,
          category: category || existing.category,
          tags: Array.isArray(tags) ? tags : existing.tags,
          iconName: iconName || existing.iconName,
          isSearchEnabled: isSearchEnabled !== undefined ? isSearchEnabled : existing.isSearchEnabled,
          scopeType: scopeType || existing.scopeType,
          targetModuleIds: Array.isArray(targetModuleIds) ? targetModuleIds : existing.targetModuleIds,
          searchConfig: searchConfig || existing.searchConfig,
          allowedRoleIds: Array.isArray(allowedRoleIds) ? allowedRoleIds : existing.allowedRoleIds,
          sql: finalSql,
          parameters: Array.isArray(parameters) ? parameters : existing.parameters,
          columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : existing.columnsConfig,
          status: normalizedStatus,
          cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : existing.cacheTtlSeconds,
          updatedAt: new Date(),
        },
      });
      return res.json(updated);
    }

    const created = await globalPrisma.savedQuery.create({
      data: {
        ...(id ? { id } : {}),
        tenantId,
        name: String(name).trim(),
        slug: searchSlug,
        description: description || '',
        category: category || 'Operations',
        tags: Array.isArray(tags) ? tags : [],
        iconName: iconName || 'Search',
        isSearchEnabled: isSearchEnabled !== undefined ? isSearchEnabled : true,
        scopeType,
        targetModuleIds: Array.isArray(targetModuleIds) ? targetModuleIds : [],
        searchConfig,
        allowedRoleIds: Array.isArray(allowedRoleIds) ? allowedRoleIds : [],
        sql: finalSql,
        parameters: Array.isArray(parameters) ? parameters : [],
        columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : [],
        status: normalizedStatus,
        cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : 0,
      },
    });

    res.json(created);
  } catch (err: any) {
    console.error('[SearchesAPI] POST / Error:', err);
    res.status(500).json({ error: 'Failed to save search.' });
  }
});

// POST /api/searches/compile - Preview generated SQL from visual config
router.post('/compile', (req: TenantRequest, res: Response) => {
  try {
    const { scopeType, targetModuleIds, exposedControls, fieldAliases, entityTarget, defaultSort } = req.body;
    const sql = compileSearchToSql({
      scopeType,
      targetModuleIds,
      exposedControls,
      fieldAliases,
      entityTarget,
      defaultSort,
    });
    res.json({ sql });
  } catch (err: any) {
    console.error('[SearchesAPI] POST /compile Error:', err);
    res.status(500).json({ error: 'Failed to compile search preview.' });
  }
});

// POST /api/searches/bulk-update - Bulk update record status from search view (Admin only)
router.post('/bulk-update', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }

    const { recordIds, updates = {} } = req.body;

    if (!Array.isArray(recordIds) || recordIds.length === 0) {
      return res.status(400).json({ error: 'Please select at least one record to update.' });
    }
    if (recordIds.length > 500) {
      return res.status(400).json({ error: 'Bulk updates are limited to 500 records at a time.' });
    }

    const cleanIds = recordIds.filter((id) => typeof id === 'string' && id.trim().length > 0);
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'No valid record IDs provided.' });
    }

    if (!updates.status || typeof updates.status !== 'string' || !updates.status.trim()) {
      return res.status(400).json({ error: 'A valid target status is required.' });
    }

    const updated = await globalPrisma.record.updateMany({
      where: {
        tenantId,
        id: { in: cleanIds },
      },
      data: {
        status: updates.status.trim(),
        updatedAt: new Date(),
      },
    });

    res.json({ success: true, count: updated.count });
  } catch (err: any) {
    console.error('[SearchesAPI] bulk-update Error:', err);
    res.status(500).json({ error: 'Failed to bulk update records.' });
  }
});

// POST /api/searches/execute - Execute parameterized search with strict RLS & RBAC
router.post('/execute', async (req: TenantRequest, res: Response) => {
  const startTime = Date.now();
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }
    const user = req.user;
    const userId = String((user as any)?.uid || (user as any)?.id || '');

    const {
      searchId,
      parameters = {},
      page = 1,
      pageSize = 25,
      sortKey,
      sortDirection,
      keyword,
      entityTarget: reqEntityTarget,
      fieldAliases: reqFieldAliases,
      synonyms: reqSynonyms,
      rankingRules: reqRankingRules,
      aggregateColumns: reqAggregateColumns,
      scopeType: reqScopeType,
      sourceQueryId: reqSourceQueryId,
    } = req.body;

    let targetSearch: any = null;
    if (searchId && searchId !== 'draft-search' && searchId !== 'generic-search') {
      targetSearch = await globalPrisma.savedQuery.findFirst({
        where: {
          tenantId,
          OR: [{ id: searchId }, { slug: searchId }],
        },
      });

      if (!targetSearch) {
        return res.status(404).json({ error: 'Search definition not found.' });
      }
      if (targetSearch.status === 'DRAFT' && !isAdminUser(user)) {
        return res.status(403).json({ error: 'This search is still a draft and cannot be run yet.' });
      }
      if (!userHasSearchAccess(user, targetSearch.allowedRoleIds)) {
        return res.status(403).json({ error: 'You do not have permission to run this search.' });
      }
    }

    // If powered by a Query Studio Saved Query, delegate execution to queryExecutionService (RBAC + RLS + Connector safe)
    const effectiveSourceQueryId =
      targetSearch?.searchConfig?.sourceQueryId || reqSourceQueryId || '';
    if (effectiveSourceQueryId) {
      try {
        const qRes = await executeSavedQuery({
          db: (req as any).prisma || globalPrisma,
          tenantId,
          user: (user || {}) as any,
          queryIdOrSlug: String(effectiveSourceQueryId),
          runtimeParams: { ...(parameters || {}), ...(keyword ? { keyword, query: keyword } : {}) },
          maxRows: 1000,
        });

        let allRows: any[] = Array.isArray(qRes.rows) ? qRes.rows : [];

        // Apply keyword filter over returned rows if query didn't consume it
        if (keyword && typeof keyword === 'string' && keyword.trim()) {
          const kwLower = keyword.trim().toLowerCase();
          allRows = allRows.filter((r) => JSON.stringify(r).toLowerCase().includes(kwLower));
        }

        // Apply sorting if requested
        if (sortKey) {
          const dir = (sortDirection || 'desc').toLowerCase() === 'asc' ? 1 : -1;
          allRows = [...allRows].sort((a, b) => {
            const av = a?.[sortKey] ?? a?.data?.[sortKey] ?? '';
            const bv = b?.[sortKey] ?? b?.data?.[sortKey] ?? '';
            return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
          });
        }

        const totalCount = allRows.length;
        const limit = Math.min(Math.max(Number(pageSize) || 25, 1), 100);
        const pageNum = Math.max(Number(page) || 1, 1);
        const offset = (pageNum - 1) * limit;
        const pagedRows = allRows.slice(offset, offset + limit).map((row, i) => ({
          id: row.id || `qrow_${offset + i}`,
          module_name: row.module_name || qRes.query?.name || 'Saved Query',
          title: row.title || row.name || row.id || `Row ${offset + i + 1}`,
          status: row.status || 'Active',
          ...row,
        }));

        const cols = (qRes.columns || []).map((c: any) => ({
          name: typeof c === 'string' ? c : c.name,
          type: typeof c === 'string' ? 'string' : c.type || 'string',
        }));

        return res.json({
          success: true,
          rows: pagedRows,
          rowCount: pagedRows.length,
          totalCount,
          page: pageNum,
          pageSize: limit,
          durationMs: Date.now() - startTime,
          aggregates: {
            moduleCounts: { [qRes.query?.name || 'Saved Query']: totalCount },
            numericAggregates: {},
          },
          columns: cols,
        });
      } catch (qErr: any) {
        const status = qErr.statusCode || 500;
        return res.status(status).json({
          error: qErr.message || 'Failed to run underlying Saved Query.',
        });
      }
    }

    const effectiveScopeType = targetSearch?.scopeType || reqScopeType || 'MULTI_MODULE';
    const effectiveEntityTarget: 'records' | 'files' =
      targetSearch?.searchConfig?.entityTarget || reqEntityTarget || 'records';
    const effectiveFieldAliases: any[] =
      targetSearch?.searchConfig?.fieldAliases || (Array.isArray(reqFieldAliases) ? reqFieldAliases : []);
    const effectiveSynonyms: Array<{ id?: string; terms: string[] }> =
      targetSearch?.searchConfig?.synonyms || (Array.isArray(reqSynonyms) ? reqSynonyms : []);
    const effectiveRankingRules: Array<{ fieldKey: string; weight: number }> =
      targetSearch?.searchConfig?.rankingRules || (Array.isArray(reqRankingRules) ? reqRankingRules : []);
    const exposedControlsList: any[] = targetSearch?.searchConfig?.exposedControls || [];

    let targetModuleIds: string[] = [];
    if (effectiveScopeType !== 'PLATFORM') {
      if (targetSearch?.targetModuleIds && Array.isArray(targetSearch.targetModuleIds)) {
        targetModuleIds = targetSearch.targetModuleIds;
      } else if (Array.isArray(req.body.targetModuleIds)) {
        targetModuleIds = req.body.targetModuleIds;
      }
    }

    // Build fully parameterized WHERE query ($1, $2, ...)
    const sqlParams: any[] = [];
    const addParam = (value: any): string => {
      sqlParams.push(value);
      return `$${sqlParams.length}`;
    };

    const whereConditions: string[] = [
      `r.tenant_id = ${addParam(tenantId)}`,
      `r.status != 'archived'`,
    ];

    // Module scoping
    if (effectiveScopeType !== 'PLATFORM' && targetModuleIds.length > 0) {
      whereConditions.push(`r.module_id = ANY(${addParam(targetModuleIds)}::text[])`);
    }

    // Entity target: files only
    if (effectiveEntityTarget === 'files') {
      whereConditions.push(
        `(r.associations->'files' IS NOT NULL AND jsonb_array_length(CASE WHEN jsonb_typeof(r.associations->'files') = 'array' THEN r.associations->'files' ELSE '[]'::jsonb END) > 0)`
      );
    }

    // Synonym expansion helper
    const expandTermsWithSynonyms = (rawKw: string): string[] => {
      const trimmed = rawKw.trim();
      if (!trimmed) return [];
      const termsSet = new Set<string>([trimmed]);
      const lower = trimmed.toLowerCase();
      for (const group of effectiveSynonyms) {
        if (!Array.isArray(group?.terms)) continue;
        const normalized = group.terms.map((t) => String(t || '').trim()).filter(Boolean);
        if (normalized.some((t) => t.toLowerCase() === lower)) {
          normalized.forEach((t) => termsSet.add(t));
        }
      }
      return Array.from(termsSet);
    };

    const activeKeywordTerms: string[] = [];

    // Helper to append keyword omnisearch (with synonym expansion)
    const appendKeywordSearch = (rawKw: string) => {
      const expanded = expandTermsWithSynonyms(rawKw);
      if (expanded.length === 0) return;
      expanded.forEach((t) => activeKeywordTerms.push(t));
      const orClauses = expanded.map((term) => {
        const kwParam = addParam(`%${term}%`);
        return `(r.id ILIKE ${kwParam} OR r.data->>'title' ILIKE ${kwParam} OR r.data->>'name' ILIKE ${kwParam} OR r.data::text ILIKE ${kwParam})`;
      });
      whereConditions.push(`(${orClauses.join(' OR ')})`);
    };

    if (keyword && typeof keyword === 'string') {
      appendKeywordSearch(keyword);
    }

    // Build alias lookup map by normalized aliasName
    const aliasMap = new Map<string, any>();
    for (const alias of effectiveFieldAliases) {
      const norm = sanitizeIdent((alias?.aliasName || '').toLowerCase());
      if (norm) aliasMap.set(norm, alias);
    }

    const resolveDateColumn = (rawKey: string): string | null => {
      if (rawKey === 'datePreset' || rawKey === 'createdAt' || rawKey === 'created_at') {
        return 'r.created_at';
      }
      if (rawKey === 'updatedAt' || rawKey === 'updated_at') {
        return 'r.updated_at';
      }
      if (!SAFE_IDENT_RE.test(rawKey)) return null;
      return `(NULLIF(r.data->>'${rawKey}', ''))::timestamp`;
    };

    // Dynamic parameter bindings
    const safeParamsObj = parameters && typeof parameters === 'object' ? parameters : {};
    Object.entries(safeParamsObj).forEach(([key, val]) => {
      if (val === undefined || val === null || val === '') return;

      let resolvedVal: any = val;
      if (typeof val === 'string' && (val === '@me' || val === ':currentUser')) {
        resolvedVal = userId;
      }

      // 1. Standard keyword control (`query`)
      if (key === 'query') {
        appendKeywordSearch(String(resolvedVal));
        return;
      }

      // 2. Cross-module field alias
      const normalizedKeyLower = sanitizeIdent(key.toLowerCase());
      const matchedAlias = aliasMap.get(normalizedKeyLower);
      if (matchedAlias && Array.isArray(matchedAlias.mappings) && matchedAlias.mappings.length > 0) {
        const kwParam = addParam(`%${String(resolvedVal).trim()}%`);
        const orParts: string[] = [];
        for (const m of matchedAlias.mappings) {
          const safeField = sanitizeIdent(m?.fieldKey || '');
          if (m?.moduleId && safeField) {
            const modParam = addParam(String(m.moduleId));
            orParts.push(`(r.module_id = ${modParam} AND r.data->>'${safeField}' ILIKE ${kwParam})`);
          }
        }
        if (orParts.length > 0) {
          whereConditions.push(`(${orParts.join(' OR ')})`);
        }
        return;
      }

      // 3. Status filter
      if (key === 'status') {
        const statuses = Array.isArray(resolvedVal)
          ? resolvedVal.map(String).filter(Boolean)
          : typeof resolvedVal === 'string' && resolvedVal.includes(',')
            ? resolvedVal.split(',').map((s) => s.trim()).filter(Boolean)
            : [String(resolvedVal).trim()].filter(Boolean);

        if (statuses.length > 1) {
          whereConditions.push(`LOWER(r.status) = ANY(${addParam(statuses.map((s) => s.toLowerCase()))}::text[])`);
        } else if (statuses.length === 1) {
          whereConditions.push(`r.status ILIKE ${addParam(statuses[0])}`);
        }
        return;
      }

      // 4. Assignee filter
      if (key === 'assigneeId' || key === 'assignedTo' || key === 'allocatedTo') {
        const p = addParam(String(resolvedVal));
        whereConditions.push(`(r.data->>'assigneeId' = ${p} OR r.data->>'assignedTo' = ${p})`);
        return;
      }

      // 4b. People & Organisations (party) filter
      const matchedCtrl = exposedControlsList.find(
        (c: any) => c.parameterName === key || c.fieldKey === key
      );
      if (
        matchedCtrl?.controlType === 'party' ||
        ['partyId', 'contactId', 'organisationId', 'organizationId'].includes(key)
      ) {
        const cleanKey = sanitizeIdent(matchedCtrl?.fieldKey || key);
        const pExact = addParam(String(resolvedVal));
        const pLike = addParam(`%${String(resolvedVal)}%`);
        const partyParts = [`(r.associations->'parties')::text ILIKE ${pLike}`];
        if (cleanKey) {
          partyParts.push(`r.data->>'${cleanKey}' = ${pExact}`);
          partyParts.push(`r.data->>'${cleanKey}' ILIKE ${pLike}`);
        }
        whereConditions.push(`(${partyParts.join(' OR ')})`);
        return;
      }

      // 5. Number range filter (object `{ min, max }` or string `range:min,max`)
      if (
        (typeof resolvedVal === 'object' &&
          !Array.isArray(resolvedVal) &&
          ('min' in resolvedVal || 'max' in resolvedVal)) ||
        (typeof resolvedVal === 'string' && resolvedVal.startsWith('range:'))
      ) {
        const cleanKey = sanitizeIdent(key);
        if (!cleanKey) return;
        let minVal: number | null = null;
        let maxVal: number | null = null;
        if (typeof resolvedVal === 'string') {
          const [minStr, maxStr] = resolvedVal.replace('range:', '').split(',');
          if (minStr !== undefined && minStr.trim() !== '' && !isNaN(Number(minStr))) minVal = Number(minStr);
          if (maxStr !== undefined && maxStr.trim() !== '' && !isNaN(Number(maxStr))) maxVal = Number(maxStr);
        } else {
          if (resolvedVal.min !== undefined && resolvedVal.min !== '' && !isNaN(Number(resolvedVal.min))) {
            minVal = Number(resolvedVal.min);
          }
          if (resolvedVal.max !== undefined && resolvedVal.max !== '' && !isNaN(Number(resolvedVal.max))) {
            maxVal = Number(resolvedVal.max);
          }
        }
        const numExpr = `NULLIF(regexp_replace(r.data->>'${cleanKey}', '[^0-9.-]', '', 'g'), '')::numeric`;
        if (minVal !== null) {
          whereConditions.push(`${numExpr} >= ${addParam(minVal)}`);
        }
        if (maxVal !== null) {
          whereConditions.push(`${numExpr} <= ${addParam(maxVal)}`);
        }
        return;
      }

      // 6. Date presets & custom date ranges
      const knownPresets = [
        'all_time',
        'today',
        'yesterday',
        'this_week',
        'this_month',
        'past_7_days',
        'past_30_days',
        'past_90_days',
        '7d',
        '30d',
        '90d',
      ];
      if (
        key === 'datePreset' ||
        (typeof resolvedVal === 'string' &&
          (resolvedVal.startsWith('custom:') || knownPresets.includes(resolvedVal))) ||
        (typeof resolvedVal === 'object' &&
          !Array.isArray(resolvedVal) &&
          ('from' in resolvedVal || 'to' in resolvedVal))
      ) {
        if (resolvedVal === 'all_time') return;
        const dateColumn = resolveDateColumn(key);
        if (!dateColumn) return;

        const now = new Date();
        if (typeof resolvedVal === 'string' && resolvedVal.startsWith('custom:')) {
          const parts = resolvedVal.replace('custom:', '').split(',');
          const from = parts[0]?.trim();
          const to = parts[1]?.trim();
          if (from) {
            const fromIso = from.includes('T') ? from : `${from}T00:00:00.000Z`;
            whereConditions.push(`${dateColumn} >= ${addParam(fromIso)}::timestamp`);
          }
          if (to) {
            const toIso = to.includes('T') ? to : `${to}T23:59:59.999Z`;
            whereConditions.push(`${dateColumn} <= ${addParam(toIso)}::timestamp`);
          }
        } else if (typeof resolvedVal === 'object' && resolvedVal) {
          if (resolvedVal.from) {
            const fromIso = String(resolvedVal.from).includes('T')
              ? String(resolvedVal.from)
              : `${resolvedVal.from}T00:00:00.000Z`;
            whereConditions.push(`${dateColumn} >= ${addParam(fromIso)}::timestamp`);
          }
          if (resolvedVal.to) {
            const toIso = String(resolvedVal.to).includes('T')
              ? String(resolvedVal.to)
              : `${resolvedVal.to}T23:59:59.999Z`;
            whereConditions.push(`${dateColumn} <= ${addParam(toIso)}::timestamp`);
          }
        } else if (resolvedVal === 'today') {
          const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(start)}::timestamp`);
        } else if (resolvedVal === 'yesterday') {
          const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toISOString();
          const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, -1).toISOString();
          whereConditions.push(
            `${dateColumn} >= ${addParam(start)}::timestamp AND ${dateColumn} <= ${addParam(end)}::timestamp`
          );
        } else if (resolvedVal === 'this_week') {
          const day = now.getDay();
          const diff = now.getDate() - day + (day === 0 ? -6 : 1);
          const start = new Date(now.getFullYear(), now.getMonth(), diff).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(start)}::timestamp`);
        } else if (resolvedVal === 'this_month') {
          const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(start)}::timestamp`);
        } else if (resolvedVal === 'past_7_days' || resolvedVal === '7d') {
          const past7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(past7)}::timestamp`);
        } else if (resolvedVal === 'past_30_days' || resolvedVal === '30d') {
          const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(past30)}::timestamp`);
        } else if (resolvedVal === 'past_90_days' || resolvedVal === '90d') {
          const past90 = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
          whereConditions.push(`${dateColumn} >= ${addParam(past90)}::timestamp`);
        }
        return;
      }

      // 7. Explicit *From / *To date bounds
      if (key.endsWith('From') && key.length > 4) {
        const dateColumn = resolveDateColumn(key.slice(0, -4));
        if (!dateColumn) return;
        const fromIso = String(resolvedVal).includes('T')
          ? String(resolvedVal)
          : `${resolvedVal}T00:00:00.000Z`;
        whereConditions.push(`${dateColumn} >= ${addParam(fromIso)}::timestamp`);
        return;
      }
      if (key.endsWith('To') && key.length > 2) {
        const dateColumn = resolveDateColumn(key.slice(0, -2));
        if (!dateColumn) return;
        const toIso = String(resolvedVal).includes('T')
          ? String(resolvedVal)
          : `${resolvedVal}T23:59:59.999Z`;
        whereConditions.push(`${dateColumn} <= ${addParam(toIso)}::timestamp`);
        return;
      }

      // 8. Custom field on records.data
      const cleanKey = sanitizeIdent(key);
      if (!cleanKey) return;

      if (typeof resolvedVal === 'boolean' || resolvedVal === 'true' || resolvedVal === 'false') {
        const boolVal = String(resolvedVal) === 'true';
        whereConditions.push(`(NULLIF(r.data->>'${cleanKey}', ''))::boolean = ${addParam(boolVal)}`);
      } else if (Array.isArray(resolvedVal) || (typeof resolvedVal === 'string' && resolvedVal.includes(','))) {
        const items = Array.isArray(resolvedVal)
          ? resolvedVal.map(String).filter(Boolean)
          : resolvedVal.split(',').map((s: string) => s.trim()).filter(Boolean);
        if (items.length > 0) {
          const orConditions = items.map((it) => {
            const pLike = addParam(`%${it}%`);
            const pEq = addParam(it);
            return `(r.data->>'${cleanKey}' ILIKE ${pLike} OR r.data->>'${cleanKey}' = ${pEq})`;
          });
          whereConditions.push(`(${orConditions.join(' OR ')})`);
        }
      } else {
        whereConditions.push(`r.data->>'${cleanKey}' ILIKE ${addParam(`%${String(resolvedVal)}%`)}`);
      }
    });

    const whereClause = whereConditions.join(' AND ');

    // Order By (supports weighted relevance ranking when keyword + rankingRules are active)
    const effectiveSortKey = sortKey || targetSearch?.searchConfig?.defaultSort?.key || 'created_at';
    const effectiveSortDir =
      (sortDirection || targetSearch?.searchConfig?.defaultSort?.direction || 'desc').toLowerCase() === 'asc'
        ? 'ASC'
        : 'DESC';

    const dataExtraParams: any[] = [];
    const addDataParam = (val: any): string => {
      dataExtraParams.push(val);
      return `$${sqlParams.length + dataExtraParams.length}`;
    };

    let relevanceExpr = '';
    if (activeKeywordTerms.length > 0 && effectiveRankingRules.length > 0 && (!sortKey || sortKey === '_relevance')) {
      const scoreParts: string[] = [];
      for (const rule of effectiveRankingRules) {
        const safeField = sanitizeIdent(rule?.fieldKey || '');
        const weight = Math.min(Math.max(Number(rule?.weight) || 1, 1), 10);
        if (!safeField) continue;
        const fieldExpr =
          safeField === 'title'
            ? `COALESCE(r.data->>'title', r.data->>'name', '')`
            : `COALESCE(r.data->>'${safeField}', '')`;
        const termChecks = activeKeywordTerms.map((t) => `${fieldExpr} ILIKE ${addDataParam(`%${t}%`)}`);
        if (termChecks.length > 0) {
          scoreParts.push(`(CASE WHEN (${termChecks.join(' OR ')}) THEN ${weight} ELSE 0 END)`);
        }
      }
      if (scoreParts.length > 0) {
        relevanceExpr = scoreParts.join(' + ');
      }
    }

    let orderByClause = 'r.created_at DESC';
    if (relevanceExpr) {
      orderByClause = `(${relevanceExpr}) DESC, r.created_at DESC`;
    } else {
      const safeSortKey = sanitizeIdent(effectiveSortKey);
      if (['id', 'status', 'created_at', 'updated_at'].includes(safeSortKey)) {
        orderByClause = `r.${safeSortKey} ${effectiveSortDir}`;
      } else if (safeSortKey === 'module_name') {
        orderByClause = `m.name ${effectiveSortDir}`;
      } else if (safeSortKey === 'title') {
        orderByClause = `COALESCE(r.data->>'title', r.data->>'name', r.id) ${effectiveSortDir}`;
      } else if (safeSortKey) {
        orderByClause = `r.data->>'${safeSortKey}' ${effectiveSortDir}`;
      }
    }

    const limit = Math.min(Math.max(Number(pageSize) || 25, 1), 100);
    const offset = Math.max((Number(page) || 1) - 1, 0) * limit;

    const countSql = `SELECT COUNT(*)::int AS total FROM records r WHERE ${whereClause};`;

    // Full-set module breakdown SQL
    const moduleBreakdownSql = `
      SELECT m.name AS module_name, COUNT(*)::int AS count
      FROM records r
      JOIN modules m ON m.id = r.module_id
      WHERE ${whereClause}
      GROUP BY m.name
      ORDER BY count DESC;
    `;

    // Full-set numeric/currency KPI aggregations SQL (up to 3 columns)
    const rawCols: any[] = Array.isArray(reqAggregateColumns)
      ? reqAggregateColumns
      : Array.isArray(targetSearch?.columnsConfig)
        ? targetSearch.columnsConfig
        : [];
    const numericCols = rawCols
      .filter(
        (c: any) =>
          c &&
          c.visible !== false &&
          (c.type === 'currency' || c.type === 'number') &&
          c.name !== 'files' &&
          SAFE_IDENT_RE.test(String(c.name || ''))
      )
      .slice(0, 3);

    const numericAggSelects = numericCols.map((c: any, idx: number) => {
      const safeKey = sanitizeIdent(c.name);
      const expr = `NULLIF(regexp_replace(r.data->>'${safeKey}', '[^0-9.-]', '', 'g'), '')::numeric`;
      return `COALESCE(SUM(${expr}), 0)::float8 AS sum_${idx}, COALESCE(AVG(${expr}), 0)::float8 AS avg_${idx}, COUNT(${expr})::int AS cnt_${idx}`;
    });
    const numericAggSql =
      numericAggSelects.length > 0
        ? `SELECT ${numericAggSelects.join(', ')} FROM records r WHERE ${whereClause};`
        : null;

    const limitParamRef = addDataParam(limit);
    const offsetParamRef = addDataParam(offset);
    const dataParams = [...sqlParams, ...dataExtraParams];

    const dataSql = `
      SELECT
        r.id,
        r.module_id,
        m.name AS module_name,
        m.icon AS module_icon,
        r.status,
        COALESCE(
          NULLIF(TRIM(r.data->>'title'), ''),
          NULLIF(TRIM(r.data->>'name'), ''),
          NULLIF(TRIM(r.data->>'subject'), ''),
          NULLIF(TRIM(r.data->>'summary'), ''),
          NULLIF(TRIM(r.data->>'label'), ''),
          NULLIF(TRIM(r.data->>'full_name'), ''),
          NULLIF(TRIM(r.data->>'fullName'), ''),
          NULLIF(TRIM(r.data->>'applicant_name'), ''),
          NULLIF(TRIM(r.data->>'customer_name'), ''),
          NULLIF(TRIM(r.data->>'client_name'), ''),
          NULLIF(TRIM(r.data->>'company_name'), ''),
          NULLIF(TRIM(r.data->>'reference'), ''),
          NULLIF(TRIM(r.data->>'reference_number'), ''),
          NULLIF(TRIM(r.data->>'_record_key'), '')
        ) AS title,
        r.data->>'assigneeId' AS assignee_id,
        COALESCE(tm.first_name || ' ' || tm.family_name, r.data->>'assigneeName', 'Unassigned') AS assignee_name,
        tm.avatar_url AS assignee_avatar,
        r.associations->'files' AS files,
        r.data,
        r.created_at,
        r.updated_at
      FROM records r
      JOIN modules m ON m.id = r.module_id
      LEFT JOIN tenant_members tm ON tm.id = (r.data->>'assigneeId')
      WHERE ${whereClause}
      ORDER BY ${orderByClause}
      LIMIT ${limitParamRef} OFFSET ${offsetParamRef};
    `;

    // Execute via parameterized raw queries inside tenant RLS transaction
    const [countResult, rowsResult, modBreakdownResult, numericAggResult] = await globalPrisma.$transaction(
      async (tx: any) => {
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
        await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;

        const countRes = await tx.$queryRawUnsafe(countSql, ...sqlParams);
        const rowsRes = await tx.$queryRawUnsafe(dataSql, ...dataParams);
        const modRes = await tx.$queryRawUnsafe(moduleBreakdownSql, ...sqlParams);
        const numRes = numericAggSql ? await tx.$queryRawUnsafe(numericAggSql, ...sqlParams) : null;
        return [countRes, rowsRes, modRes, numRes];
      }
    );

    // Ensure every row has a human-readable title (never a raw CUID)
    const IGNORED_TITLE_KEYS = new Set([
      'id', 'status', 'assigneeId', 'assigneeName', 'assignedTo',
      'createdAt', 'updatedAt', 'created_at', 'updated_at', 'tenantId', 'tenant_id',
    ]);
    const CUID_LIKE_RE = /^c[a-z0-9]{20,}$/i;
    const normalizedRows = (rowsResult || []).map((row: any) => {
      let resolvedTitle = row.title;
      if (!resolvedTitle && row.data && typeof row.data === 'object') {
        for (const [k, v] of Object.entries(row.data)) {
          if (IGNORED_TITLE_KEYS.has(k) || k.startsWith('_')) continue;
          if (typeof v === 'string') {
            const trimmed = v.trim();
            if (trimmed.length > 0 && trimmed.length <= 120 && !CUID_LIKE_RE.test(trimmed)) {
              resolvedTitle = trimmed;
              break;
            }
          }
        }
      }
      if (!resolvedTitle) {
        const shortRef = String(row.id || '').slice(-6).toUpperCase();
        resolvedTitle = `${row.module_name || 'Record'} #${shortRef}`;
      }
      return { ...row, title: resolvedTitle };
    });

    const totalCount = Number(countResult?.[0]?.total || 0);
    const moduleCounts: Record<string, number> = {};
    for (const row of modBreakdownResult || []) {
      if (row?.module_name) moduleCounts[row.module_name] = Number(row.count || 0);
    }

    const numericAggregates: Record<
      string,
      { label: string; sum: number; avg: number; count: number; isCurrency: boolean }
    > = {};
    if (numericAggResult?.[0]) {
      const aggRow = numericAggResult[0];
      numericCols.forEach((c: any, idx: number) => {
        numericAggregates[c.name] = {
          label: c.label || c.name,
          sum: Number(aggRow[`sum_${idx}`] || 0),
          avg: Number(aggRow[`avg_${idx}`] || 0),
          count: Number(aggRow[`cnt_${idx}`] || 0),
          isCurrency: c.type === 'currency',
        };
      });
    }

    const duration = Date.now() - startTime;

    res.json({
      success: true,
      rows: normalizedRows,
      rowCount: normalizedRows.length,
      totalCount,
      page: Number(page) || 1,
      pageSize: limit,
      durationMs: duration,
      aggregates: {
        moduleCounts,
        numericAggregates,
      },
      columns: [
        { name: 'id', type: 'string' },
        { name: 'module_name', type: 'string' },
        { name: 'title', type: 'string' },
        { name: 'status', type: 'badge' },
        { name: 'assignee_name', type: 'user' },
        { name: 'created_at', type: 'date' },
        { name: 'files', type: 'files' },
      ],
    });
  } catch (err: any) {
    console.error('[SearchesAPI] POST /execute Error:', err);
    res.status(500).json({ error: 'Search execution failed. Please check your filter values and try again.' });
  }
});

// DELETE /api/searches/:id - Delete search (Admin only)
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required.' });
    }
    const { id } = req.params;

    const existing = await globalPrisma.savedQuery.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Search not found.' });
    }

    const removed = await globalPrisma.savedQuery.delete({
      where: { id: existing.id },
    });

    res.json({ success: true, removed });
  } catch (err: any) {
    console.error('[SearchesAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete search.' });
  }
});

export default router;
