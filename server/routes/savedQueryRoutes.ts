import { Router, Response } from 'express';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import {
  compileVisualQueryToSql,
  executeConnectorQuery,
  executeSavedQuery,
  getSavedQueryDependencies,
  invalidateQueryCache,
} from '../services/queryExecutionService';

const router = Router();

const SNIPPET_CATEGORY = '__SQL_SNIPPET__';

// GET /api/saved-queries/snippets - List reusable tenant SQL snippets
router.get('/snippets', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const snippets = await globalPrisma.savedQuery.findMany({
      where: { tenantId, category: SNIPPET_CATEGORY },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(
      snippets.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description || '',
        sql: s.sql,
        tags: Array.isArray(s.tags) ? s.tags : [],
        updatedAt: s.updatedAt,
      }))
    );
  } catch (err: any) {
    console.error('[SavedQueriesAPI] GET /snippets Error:', err);
    res.status(500).json({ error: 'Failed to load SQL snippets.' });
  }
});

// POST /api/saved-queries/snippets - Save a reusable SQL snippet
router.post('/snippets', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { name, description, sql, tags } = req.body || {};
    if (!name || !sql) {
      return res.status(400).json({ error: 'Snippet name and SQL content are required.' });
    }
    const baseSlug = `snippet-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36)}`;
    const created = await globalPrisma.savedQuery.create({
      data: {
        tenantId,
        name: String(name).trim(),
        slug: uniqueSlug,
        description: String(description || '').trim(),
        category: SNIPPET_CATEGORY,
        tags: Array.isArray(tags) ? tags : ['snippet'],
        iconName: 'Code',
        sql: String(sql),
        parameters: [],
        columnsConfig: [],
        status: 'PUBLISHED',
        isSearchEnabled: false,
      },
    });
    res.status(201).json({
      id: created.id,
      name: created.name,
      description: created.description || '',
      sql: created.sql,
      tags: created.tags,
      updatedAt: created.updatedAt,
    });
  } catch (err: any) {
    console.error('[SavedQueriesAPI] POST /snippets Error:', err);
    res.status(500).json({ error: 'Failed to save SQL snippet.' });
  }
});

// DELETE /api/saved-queries/snippets/:snippetId - Delete a reusable SQL snippet
router.delete('/snippets/:snippetId', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { snippetId } = req.params;
    const existing = await globalPrisma.savedQuery.findFirst({
      where: { id: snippetId, tenantId, category: SNIPPET_CATEGORY },
    });
    if (!existing) {
      return res.status(404).json({ error: 'SQL snippet not found.' });
    }
    await globalPrisma.savedQuery.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err: any) {
    console.error('[SavedQueriesAPI] DELETE /snippets/:snippetId Error:', err);
    res.status(500).json({ error: 'Failed to delete SQL snippet.' });
  }
});

// POST /api/saved-queries/test-connector - Test an unsaved external connector query
router.post('/test-connector', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { connectorId, connectorEndpoint, parameters, maxRows } = req.body || {};
    if (!connectorId) {
      return res.status(400).json({ error: 'A connectorId is required to test a connector query.' });
    }
    const result = await executeConnectorQuery({
      tenantId,
      connectorId: String(connectorId),
      connectorEndpoint: String(connectorEndpoint || ''),
      runtimeParams: parameters && typeof parameters === 'object' ? parameters : {},
      maxRows: typeof maxRows === 'number' ? Math.min(Math.max(maxRows, 1), 1000) : 1000,
    });
    res.json({
      success: true,
      rows: result.rows,
      results: result.rows,
      rowCount: result.rowCount,
      truncated: result.truncated,
      durationMs: result.durationMs,
      advisories: result.advisories,
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: err.message || 'Failed to test connector query.',
    });
  }
});

// POST /api/saved-queries/compile-visual - Compile Visual Query Builder config to preview SQL
router.post('/compile-visual', async (req: TenantRequest, res: Response) => {
  try {
    const visualConfig = req.body?.visualConfig || req.body;
    if (!visualConfig || !visualConfig.sourceName) {
      return res.status(400).json({ error: 'A source table or module name is required to compile visual queries.' });
    }
    const sql = compileVisualQueryToSql(visualConfig);
    res.json({ sql });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to compile visual query.' });
  }
});

// GET /api/saved-queries - List queries for tenant (excludes Federated Searches and Snippets by default)
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const includeSearches = req.query.includeSearches === 'true';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category : undefined;

    const where: any = {
      tenantId,
      category: categoryFilter || { not: SNIPPET_CATEGORY },
    };
    if (!includeSearches) {
      where.isSearchEnabled = false;
    }
    if (statusFilter && ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(statusFilter)) {
      where.status = statusFilter;
    }

    const queries = await globalPrisma.savedQuery.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
    res.json(queries);
  } catch (err: any) {
    console.error('[SavedQueriesAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch saved queries.' });
  }
});

// GET /api/saved-queries/:id - Get single query by ID or slug
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const found = await globalPrisma.savedQuery.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { slug: id }],
      },
    });

    if (!found) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }

    res.json(found);
  } catch (err: any) {
    console.error('[SavedQueriesAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to fetch saved query.' });
  }
});

// POST /api/saved-queries/:id/execute - Execute a saved query with runtime parameters, RBAC, and TTL caching
router.post('/:id/execute', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const user = req.user!;
    const db = req.db!;
    const { id } = req.params;
    const { parameters, skipCache, maxRows } = req.body || {};

    const result = await executeSavedQuery({
      db,
      tenantId,
      user,
      queryIdOrSlug: id,
      runtimeParams: parameters && typeof parameters === 'object' ? parameters : {},
      skipCache: Boolean(skipCache),
      maxRows: typeof maxRows === 'number' ? Math.min(Math.max(maxRows, 1), 1000) : 1000,
    });

    res.json({
      success: true,
      queryId: result.query.id,
      queryName: result.query.name,
      rows: result.rows,
      results: result.rows,
      rowCount: result.rowCount,
      truncated: result.truncated,
      durationMs: result.durationMs,
      cached: Boolean(result.cached),
      advisories: result.advisories,
      columnsConfig: result.query.columnsConfig || [],
    });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: err.message || 'Failed to execute saved query.',
    });
  }
});

// GET /api/saved-queries/:id/dependencies - Where Used impact awareness
router.get('/:id/dependencies', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const found = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
      select: { id: true, slug: true, name: true },
    });

    if (!found) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }

    const dependencies = await getSavedQueryDependencies(tenantId, found.id, found.slug);
    res.json({
      queryId: found.id,
      queryName: found.name,
      count: dependencies.length,
      dependencies,
    });
  } catch (err: any) {
    console.error('[SavedQueriesAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: 'Failed to inspect query dependencies.' });
  }
});

// GET /api/saved-queries/:id/versions - List version history snapshots
router.get('/:id/versions', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const found = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
    });
    if (!found) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }
    const cfg = (found.searchConfig || {}) as Record<string, any>;
    const versions = Array.isArray(cfg.versions) ? cfg.versions : [];
    res.json({ versions });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load query versions.' });
  }
});

// POST /api/saved-queries/:id/versions/:versionId/restore - Restore a saved query version
router.post('/:id/versions/:versionId/restore', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id, versionId } = req.params;
    const found = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
    });
    if (!found) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }
    const cfg = (found.searchConfig || {}) as Record<string, any>;
    const versions: any[] = Array.isArray(cfg.versions) ? cfg.versions : [];
    const target = versions.find((v) => v.id === versionId);
    if (!target) {
      return res.status(404).json({ error: 'Version snapshot not found.' });
    }

    const updated = await globalPrisma.savedQuery.update({
      where: { id: found.id },
      data: {
        sql: target.sql ?? found.sql,
        parameters: target.parameters ?? found.parameters,
        columnsConfig: target.columnsConfig ?? found.columnsConfig,
        searchConfig: {
          ...cfg,
          queryMode: target.queryMode ?? cfg.queryMode,
          visualConfig: target.visualConfig ?? cfg.visualConfig,
          restoredFromVersionId: versionId,
        },
        updatedAt: new Date(),
      },
    });
    invalidateQueryCache(tenantId);
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to restore query version.' });
  }
});

// GET /api/saved-queries/:id/history - Recent execution history
router.get('/:id/history', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const found = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
    });
    if (!found) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }
    const cfg = (found.searchConfig || {}) as Record<string, any>;
    const history = Array.isArray(cfg.executionHistory) ? cfg.executionHistory : [];
    res.json({ history });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load execution history.' });
  }
});

function buildVersionedSearchConfig(existingCfg: any, incomingCfg: any, snapshotPayload: any, shouldSnapshot: boolean) {
  const base = {
    ...(existingCfg && typeof existingCfg === 'object' ? existingCfg : {}),
    ...(incomingCfg && typeof incomingCfg === 'object' ? incomingCfg : {}),
  };
  const existingVersions: any[] = Array.isArray(base.versions) ? base.versions : [];
  if (shouldSnapshot) {
    const nextVersionNum = existingVersions.length > 0 ? (existingVersions[0]?.versionNumber || existingVersions.length) + 1 : 1;
    const snapshot = {
      id: `v_${Date.now()}`,
      versionNumber: nextVersionNum,
      tag: `v${nextVersionNum}`,
      createdAt: new Date().toISOString(),
      createdBy: snapshotPayload.actorEmail || 'Admin',
      sql: snapshotPayload.sql,
      parameters: snapshotPayload.parameters,
      columnsConfig: snapshotPayload.columnsConfig,
      queryMode: base.queryMode || 'sql',
      visualConfig: base.visualConfig || null,
      status: snapshotPayload.status,
    };
    base.versions = [snapshot, ...existingVersions].slice(0, 25);
  }
  return base;
}

// POST /api/saved-queries - Create or Update query (requires Tenant Admin)
router.post('/', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const {
      id,
      name,
      slug,
      description,
      category,
      tags,
      iconName,
      sql,
      parameters,
      columnsConfig,
      status,
      cacheTtlSeconds,
      isSearchEnabled,
      scopeType,
      targetModuleIds,
      searchConfig,
      allowedRoleIds,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Query name is required.' });
    }

    const baseSlug =
      (slug ? String(slug) : String(name))
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `query-${Date.now()}`;

    let existing = null;
    if (id) {
      existing = await globalPrisma.savedQuery.findFirst({
        where: { id, tenantId },
      });
    }

    const actorEmail = req.user?.email || req.user?.uid || 'Admin';

    if (existing) {
      const nextStatus = status || existing.status;
      const shouldSnapshot = nextStatus === 'PUBLISHED' && (sql !== existing.sql || existing.status !== 'PUBLISHED');
      const mergedSearchConfig = buildVersionedSearchConfig(
        existing.searchConfig,
        searchConfig,
        {
          actorEmail,
          sql: sql !== undefined ? sql : existing.sql,
          parameters: Array.isArray(parameters) ? parameters : existing.parameters,
          columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : existing.columnsConfig,
          status: nextStatus,
        },
        shouldSnapshot
      );

      // Avoid slug collision with another query
      let finalSlug = existing.slug;
      if (baseSlug !== existing.slug) {
        const collision = await globalPrisma.savedQuery.findFirst({
          where: { tenantId, slug: baseSlug, NOT: { id: existing.id } },
        });
        finalSlug = collision ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
      }

      const updated = await globalPrisma.savedQuery.update({
        where: { id: existing.id },
        data: {
          name: String(name).trim(),
          slug: finalSlug,
          description: description !== undefined ? description : existing.description,
          category: category || existing.category,
          tags: Array.isArray(tags) ? tags : existing.tags,
          iconName: iconName || existing.iconName,
          sql: sql !== undefined ? sql : existing.sql,
          parameters: Array.isArray(parameters) ? parameters : existing.parameters,
          columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : existing.columnsConfig,
          status: nextStatus,
          cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : existing.cacheTtlSeconds,
          isSearchEnabled: isSearchEnabled !== undefined ? isSearchEnabled : existing.isSearchEnabled,
          scopeType: scopeType || existing.scopeType,
          targetModuleIds: Array.isArray(targetModuleIds) ? targetModuleIds : existing.targetModuleIds,
          searchConfig: mergedSearchConfig,
          allowedRoleIds: Array.isArray(allowedRoleIds) ? allowedRoleIds : existing.allowedRoleIds,
          updatedAt: new Date(),
        },
      });
      invalidateQueryCache(tenantId);
      return res.json(updated);
    }

    // Creating a NEW query: never silently overwrite an existing query with the same slug!
    let uniqueSlug = baseSlug;
    const slugConflict = await globalPrisma.savedQuery.findFirst({
      where: { tenantId, slug: uniqueSlug },
    });
    if (slugConflict) {
      uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const initialStatus = status || 'DRAFT';
    const initialSearchConfig = buildVersionedSearchConfig(
      {},
      searchConfig,
      {
        actorEmail,
        sql: sql || 'SELECT id, status, created_at FROM records ORDER BY created_at DESC LIMIT 50;',
        parameters: Array.isArray(parameters) ? parameters : [],
        columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : [],
        status: initialStatus,
      },
      initialStatus === 'PUBLISHED'
    );

    const created = await globalPrisma.savedQuery.create({
      data: {
        ...(id ? { id } : {}),
        tenantId,
        name: String(name).trim(),
        slug: uniqueSlug,
        description: description || '',
        category: category || 'General',
        tags: Array.isArray(tags) ? tags : [],
        iconName: iconName || 'Database',
        sql: sql || 'SELECT id, status, created_at FROM records ORDER BY created_at DESC LIMIT 50;',
        parameters: Array.isArray(parameters) ? parameters : [],
        columnsConfig: Array.isArray(columnsConfig) ? columnsConfig : [],
        status: initialStatus,
        cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : 0,
        isSearchEnabled: isSearchEnabled ?? false,
        scopeType: scopeType || 'MULTI_MODULE',
        targetModuleIds: Array.isArray(targetModuleIds) ? targetModuleIds : [],
        searchConfig: initialSearchConfig,
        allowedRoleIds: Array.isArray(allowedRoleIds) ? allowedRoleIds : [],
      },
    });

    invalidateQueryCache(tenantId);
    res.status(201).json(created);
  } catch (err: any) {
    console.error('[SavedQueriesAPI] POST / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to save query.' });
  }
});

// PUT /api/saved-queries/:id - Update existing query (requires Tenant Admin)
router.put('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.savedQuery.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }

    const updated = await globalPrisma.savedQuery.update({
      where: { id: existing.id },
      data: {
        ...(req.body.name ? { name: req.body.name } : {}),
        ...(req.body.slug ? { slug: req.body.slug } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description } : {}),
        ...(req.body.category ? { category: req.body.category } : {}),
        ...(req.body.tags ? { tags: req.body.tags } : {}),
        ...(req.body.iconName ? { iconName: req.body.iconName } : {}),
        ...(req.body.sql !== undefined ? { sql: req.body.sql } : {}),
        ...(req.body.parameters ? { parameters: req.body.parameters } : {}),
        ...(req.body.columnsConfig ? { columnsConfig: req.body.columnsConfig } : {}),
        ...(req.body.status ? { status: req.body.status } : {}),
        ...(typeof req.body.cacheTtlSeconds === 'number' ? { cacheTtlSeconds: req.body.cacheTtlSeconds } : {}),
        ...(req.body.isSearchEnabled !== undefined ? { isSearchEnabled: req.body.isSearchEnabled } : {}),
        ...(req.body.scopeType ? { scopeType: req.body.scopeType } : {}),
        ...(Array.isArray(req.body.targetModuleIds) ? { targetModuleIds: req.body.targetModuleIds } : {}),
        ...(req.body.searchConfig !== undefined ? { searchConfig: req.body.searchConfig } : {}),
        ...(Array.isArray(req.body.allowedRoleIds) ? { allowedRoleIds: req.body.allowedRoleIds } : {}),
        updatedAt: new Date(),
      },
    });

    invalidateQueryCache(tenantId);
    res.json(updated);
  } catch (err: any) {
    console.error('[SavedQueriesAPI] PUT /:id Error:', err);
    res.status(500).json({ error: 'Failed to update saved query.' });
  }
});

// DELETE /api/saved-queries/:id - Delete query (requires Tenant Admin)
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await globalPrisma.savedQuery.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Saved query not found.' });
    }

    const removed = await globalPrisma.savedQuery.delete({
      where: { id: existing.id },
    });

    invalidateQueryCache(tenantId);
    res.json({ success: true, removed });
  } catch (err: any) {
    console.error('[SavedQueriesAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete saved query.' });
  }
});

export default router;
