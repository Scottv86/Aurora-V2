import { Router } from 'express';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import {
  RESTRICTED_SYSTEM_TABLES,
  PHYSICAL_TABLES_WHITELIST,
  getIntrospectedSchema,
  getTenantQueryableSchema,
  executeRawTenantQuery,
} from '../services/queryExecutionService';

const router = Router();

/**
 * GET /api/query-explorer/schema
 * Returns the whitelisted schema, foreign keys, and flattened custom module definitions.
 */
router.get('/schema', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const schema = await getTenantQueryableSchema(db);
    res.json({
      physicalTables: schema.physicalTables,
      customModules: schema.customModules,
      foreignKeyMap: schema.foreignKeyMap,
      columnToFkMap: schema.columnToFkMap,
    });
  } catch (error: any) {
    console.error('[QueryExplorer API] Failed to fetch schema:', error);
    res.status(500).json({ error: 'Failed to retrieve workspace schema definitions.' });
  }
});

/**
 * GET /api/query-explorer/referenced-record
 * Fetches a single record referenced by a foreign key for inline preview (read-only).
 */
router.get('/referenced-record', async (req: TenantRequest, res) => {
  try {
    const { table, column, value } = req.query;
    const tenantId = req.tenantId!;
    const user = req.user!;
    const db = req.db!;

    if (!table || !column || !value) {
      return res.status(400).json({ error: 'Missing table, column, or value parameter.' });
    }

    const tableName = String(table).toLowerCase().trim();
    const columnName = String(column).toLowerCase().trim();
    const val = String(value).trim();

    const FORBIDDEN_TABLES = ['information_schema', ...RESTRICTED_SYSTEM_TABLES];
    if (FORBIDDEN_TABLES.includes(tableName)) {
      return res.status(403).json({ error: 'Access to this table is restricted.' });
    }

    if (!/^[a-zA-Z0-9_]+$/.test(tableName) || !/^[a-zA-Z0-9_]+$/.test(columnName)) {
      return res.status(400).json({ error: 'Invalid table or column identifier.' });
    }

    const introspected = await getIntrospectedSchema(db);
    if (!introspected.tableWhitelist.includes(tableName) && !PHYSICAL_TABLES_WHITELIST.includes(tableName)) {
      return res.status(403).json({ error: 'Access to this table is restricted.' });
    }
    const tableDef = introspected.physicalTables.find((t) => t.name === tableName);

    const results = await db.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '5000'`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantId.replace(/'/g, "''")}'`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${user.uid.replace(/'/g, "''")}'`);
      await tx.$executeRawUnsafe(`SET LOCAL app.is_superadmin = '${user.isSuperAdmin ? 'true' : 'false'}'`);

      return await tx.$queryRawUnsafe(`SELECT * FROM "${tableName}" WHERE "${columnName}" = $1 LIMIT 1`, val);
    });

    const record = Array.isArray(results) && results.length > 0 ? results[0] : null;

    res.json({
      success: true,
      table: tableName,
      schema: 'public',
      targetColumn: columnName,
      record,
      columns: tableDef?.columns || [],
    });
  } catch (err: any) {
    console.error('[QueryExplorer API] Failed to fetch referenced record:', err);
    res.status(500).json({ error: 'Failed to load referenced record.' });
  }
});

/**
 * POST /api/query-explorer/query
 * Executes a validated, read-only SELECT/WITH query inside a tenant-scoped transaction.
 * Supports safe server-side parameter binding via `parameters` and `parameterDefs`.
 */
router.post('/query', requireTenantAdmin, async (req: TenantRequest, res) => {
  const { query, parameters, parameterDefs, maxRows } = req.body || {};
  const tenantId = req.tenantId!;
  const user = req.user!;

  if (!query || typeof query !== 'string') {
    return res.status(400).json({ error: 'Missing SQL query parameter.' });
  }

  try {
    const db = req.db!;
    const result = await executeRawTenantQuery({
      db,
      tenantId,
      user,
      sql: query,
      parameterDefs: Array.isArray(parameterDefs) ? parameterDefs : [],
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
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: error.message || 'An error occurred during query execution.',
    });
  }
});

export default router;
