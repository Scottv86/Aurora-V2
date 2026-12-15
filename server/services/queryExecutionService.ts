import crypto from 'crypto';
import { globalPrisma, ScopedPrismaClient } from '../lib/prisma';

export interface QueryParameterDef {
  id?: string;
  name: string;
  label?: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'date_range' | 'user_id' | 'module_record' | string;
  defaultValue?: any;
  required?: boolean;
  description?: string;
}

export interface VisualQueryFilter {
  id: string;
  field: string;
  operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'ILIKE' | 'IN' | 'IS NULL' | 'IS NOT NULL';
  value?: string;
  useParameter?: boolean;
  parameterName?: string;
}

export interface VisualQueryAggregation {
  id: string;
  func: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';
  field: string;
  alias?: string;
}

export interface VisualQueryJoin {
  id: string;
  joinType: 'LEFT JOIN' | 'INNER JOIN' | 'RIGHT JOIN';
  sourceType: 'module' | 'table';
  sourceName: string;
  leftField: string;
  rightField: string;
  selectedFields?: string[];
}

export interface VisualQueryConfig {
  sourceType: 'module' | 'table';
  sourceName: string;
  joins?: VisualQueryJoin[];
  selectedFields: string[];
  filters: VisualQueryFilter[];
  filterConjunction: 'AND' | 'OR';
  groupBy: string[];
  aggregations: VisualQueryAggregation[];
  orderByField?: string;
  orderByDirection?: 'ASC' | 'DESC';
  limit?: number;
}

export interface QueryExecutionUser {
  uid: string;
  email?: string;
  roleId?: string;
  isSuperAdmin?: boolean;
}

export interface QueryExecutionResponse {
  rows: any[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
  cached?: boolean;
  advisories: string[];
}

export const PHYSICAL_TABLES_WHITELIST = [
  'workspaces',
  'modules',
  'records',
  'tenant_members',
  'member_phone_numbers',
  'member_certifications',
  'member_education',
  'member_skills',
  'teams',
  'agents',
  'positions',
  'permission_groups',
  'member_permission_groups',
  'audit_logs',
  'parties',
  'persons',
  'organizations',
  'party_relationships',
  'member_successions',
  'employment_contracts',
  'global_lists',
  'global_list_items',
  'tenant_connectors',
  'automations',
  'automation_runs',
  'catalog_items',
  'service_desk_sessions',
  'service_desk_messages',
  'service_desk_wrap_ups',
];

export const RESTRICTED_SYSTEM_TABLES = [
  '_prisma_migrations',
  'users',
  'tenants',
  'tenant_ai_keys',
  'tenant_ai_mappings',
  'tenant_connector_secrets',
  'payment_gateway_connections',
  'payment_gateway_configs',
  'inbox_accounts',
  'webhook_subscriptions',
  'api_keys',
  'sso_configs',
  'oauth_tokens',
];

const FALLBACK_TABLE_SCHEMAS: Record<string, Array<{ name: string; type: string; nullable: boolean; isPrimary?: boolean }>> = {
  workspaces: [
    { name: 'id', type: 'text', nullable: false, isPrimary: true },
    { name: 'name', type: 'text', nullable: false },
    { name: 'tenant_id', type: 'text', nullable: false },
  ],
  modules: [
    { name: 'id', type: 'text', nullable: false, isPrimary: true },
    { name: 'workspace_id', type: 'text', nullable: false },
    { name: 'name', type: 'text', nullable: false },
    { name: 'category', type: 'text', nullable: false },
    { name: 'enabled', type: 'bool', nullable: false },
    { name: 'icon', type: 'text', nullable: false },
    { name: 'type', type: 'text', nullable: false },
  ],
  records: [
    { name: 'id', type: 'text', nullable: false, isPrimary: true },
    { name: 'module_id', type: 'text', nullable: false },
    { name: 'status', type: 'text', nullable: false },
    { name: 'data', type: 'json', nullable: false },
    { name: 'created_at', type: 'timestamp', nullable: false },
    { name: 'updated_at', type: 'timestamp', nullable: false },
    { name: 'created_by_member_id', type: 'text', nullable: true },
  ],
  parties: [
    { name: 'id', type: 'text', nullable: false, isPrimary: true },
    { name: 'party_type', type: 'text', nullable: false },
    { name: 'status', type: 'text', nullable: false },
    { name: 'created_at', type: 'timestamp', nullable: false },
  ],
  persons: [
    { name: 'party_id', type: 'text', nullable: false, isPrimary: true },
    { name: 'first_name', type: 'text', nullable: false },
    { name: 'last_name', type: 'text', nullable: false },
    { name: 'date_of_birth', type: 'timestamp', nullable: true },
  ],
  organizations: [
    { name: 'party_id', type: 'text', nullable: false, isPrimary: true },
    { name: 'legal_name', type: 'text', nullable: false },
    { name: 'org_structure_type', type: 'text', nullable: false },
    { name: 'incorporation_date', type: 'timestamp', nullable: true },
    { name: 'tax_identifier', type: 'text', nullable: true },
  ],
  tenant_members: [
    { name: 'id', type: 'text', nullable: false, isPrimary: true },
    { name: 'first_name', type: 'text', nullable: true },
    { name: 'family_name', type: 'text', nullable: true },
    { name: 'work_email', type: 'text', nullable: true },
    { name: 'role_id', type: 'text', nullable: false },
    { name: 'status', type: 'text', nullable: false },
    { name: 'team_id', type: 'text', nullable: true },
    { name: 'position_id', type: 'text', nullable: true },
  ],
};

export interface IntrospectedSchema {
  physicalTables: Array<{
    name: string;
    displayName?: string;
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      isPrimary?: boolean;
      foreignKey?: { targetTable: string; targetColumn: string };
    }>;
    foreignKeys: Record<string, { targetTable: string; targetColumn: string }>;
  }>;
  tableWhitelist: string[];
  foreignKeyMap: Record<string, { targetTable: string; targetColumn: string }>;
  columnToFkMap: Record<string, { targetTable: string; targetColumn: string }>;
  timestamp: number;
}

let cachedSchema: IntrospectedSchema | null = null;
const SCHEMA_CACHE_TTL = 5 * 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  response: QueryExecutionResponse;
}

const queryResultCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 500;

/**
 * Recursively flattens Aurora Module layout containers (sections, columns, tabs, groups)
 * so every field is discoverable for schema introspection and virtual module CTEs.
 */
export function flattenLayoutFields(nodes: any[]): any[] {
  if (!Array.isArray(nodes)) return [];
  const result: any[] = [];
  const seen = new Set<string>();

  const walk = (items: any[]) => {
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const key = item.name || item.id;
      const isContainer = ['section', 'columns', 'column', 'tabs', 'tab', 'divider', 'heading', 'spacer', 'card', 'container'].includes(
        String(item.type || '').toLowerCase()
      );
      if (!isContainer && key && !seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
      if (Array.isArray(item.children)) walk(item.children);
      if (Array.isArray(item.fields)) walk(item.fields);
      if (Array.isArray(item.columns)) {
        for (const col of item.columns) {
          if (Array.isArray(col)) walk(col);
          else if (col && typeof col === 'object') {
            if (Array.isArray(col.fields)) walk(col.fields);
            if (Array.isArray(col.children)) walk(col.children);
          }
        }
      }
      if (Array.isArray(item.tabs)) {
        for (const tab of item.tabs) {
          if (tab && typeof tab === 'object') {
            if (Array.isArray(tab.fields)) walk(tab.fields);
            if (Array.isArray(tab.children)) walk(tab.children);
          }
        }
      }
    }
  };

  walk(nodes);
  return result;
}

export async function getIntrospectedSchema(db: any): Promise<IntrospectedSchema> {
  const now = Date.now();
  if (cachedSchema && now - cachedSchema.timestamp < SCHEMA_CACHE_TTL) {
    return cachedSchema;
  }

  try {
    const restrictedListSql = RESTRICTED_SYSTEM_TABLES.map((t) => `'${t}'`).join(', ');
    const [tables, cols, pks, fks]: [any[], any[], any[], any[]] = await Promise.all([
      db.$queryRawUnsafe(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE'
          AND table_name NOT IN (${restrictedListSql})
        ORDER BY table_name;
      `),
      db.$queryRawUnsafe(`
        SELECT table_name, column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name NOT IN (${restrictedListSql})
        ORDER BY table_name, ordinal_position;
      `),
      db.$queryRawUnsafe(`
        SELECT tc.table_name, kcu.column_name
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema = 'public';
      `),
      db.$queryRawUnsafe(`
        SELECT
          tc.table_name AS source_table,
          kcu.column_name AS source_column,
          ccu.table_name AS target_table,
          ccu.column_name AS target_column
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage AS ccu
          ON ccu.constraint_name = tc.constraint_name
          AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = 'public';
      `),
    ]);

    const pkSet = new Set(pks.map((p) => `${p.table_name}.${p.column_name}`));
    const fkMap: Record<string, { targetTable: string; targetColumn: string }> = {};
    const columnToFkMap: Record<string, { targetTable: string; targetColumn: string }> = {};

    fks.forEach((f) => {
      const key = `${f.source_table}.${f.source_column}`;
      const val = { targetTable: f.target_table, targetColumn: f.target_column };
      fkMap[key] = val;
      if (!columnToFkMap[f.source_column]) {
        columnToFkMap[f.source_column] = val;
      }
    });

    const tableColsMap: Record<string, any[]> = {};
    cols.forEach((c) => {
      if (!tableColsMap[c.table_name]) {
        tableColsMap[c.table_name] = [];
      }
      const isPrimary = pkSet.has(`${c.table_name}.${c.column_name}`);
      const fk = fkMap[`${c.table_name}.${c.column_name}`];

      let cleanType = c.data_type.toLowerCase();
      if (cleanType.includes('character') || cleanType.includes('text')) cleanType = 'text';
      else if (cleanType.includes('timestamp')) cleanType = 'timestamp';
      else if (cleanType.includes('integer') || cleanType.includes('bigint') || cleanType.includes('smallint')) cleanType = 'int';
      else if (cleanType.includes('boolean')) cleanType = 'bool';
      else if (cleanType.includes('json')) cleanType = 'json';

      tableColsMap[c.table_name].push({
        name: c.column_name,
        type: cleanType,
        nullable: c.is_nullable === 'YES',
        isPrimary,
        foreignKey: fk || undefined,
      });
    });

    const physicalTables = tables.map((t) => {
      const tName = t.table_name;
      const tCols = tableColsMap[tName] || [];
      const tFks: Record<string, { targetTable: string; targetColumn: string }> = {};
      tCols.forEach((col) => {
        if (col.foreignKey) tFks[col.name] = col.foreignKey;
      });
      return {
        name: tName,
        displayName: tName,
        columns: tCols,
        foreignKeys: tFks,
      };
    });

    cachedSchema = {
      physicalTables,
      tableWhitelist: tables.map((t) => t.table_name),
      foreignKeyMap: fkMap,
      columnToFkMap,
      timestamp: now,
    };

    return cachedSchema;
  } catch (err) {
    console.error('[QueryExecutionService] Schema introspection failed, using fallback:', err);
    return {
      physicalTables: Object.entries(FALLBACK_TABLE_SCHEMAS).map(([name, columns]) => ({
        name,
        displayName: name,
        columns,
        foreignKeys: {},
      })),
      tableWhitelist: PHYSICAL_TABLES_WHITELIST,
      foreignKeyMap: {},
      columnToFkMap: {},
      timestamp: now,
    };
  }
}

export async function getTenantQueryableSchema(db: any) {
  const introspected = await getIntrospectedSchema(db);
  const modules = await db.module.findMany({
    where: { enabled: true },
  });

  const customModules = modules
    .filter((m: any) => m.type !== 'PAGE')
    .map((m: any) => {
      const config = (m.config || {}) as any;
      const columns: any[] = [
        { name: 'id', type: 'text', label: 'Record ID', isPrimary: true },
        { name: 'created_at', type: 'timestamp', label: 'Created At' },
        { name: 'updated_at', type: 'timestamp', label: 'Updated At' },
        { name: 'status', type: 'text', label: 'Status' },
      ];
      const moduleFks: Record<string, { targetTable: string; targetColumn: string }> = {};
      const flatFields = flattenLayoutFields(config.layout || config.fields || []);

      flatFields.forEach((f: any) => {
        const fieldKey = f.name || f.id;
        if (!fieldKey) return;
        const safeName = String(fieldKey).replace(/[^a-zA-Z0-9_]/g, '');
        if (!safeName || columns.some((c) => c.name === safeName)) return;

        let colType = 'text';
        if (f.type === 'number' || f.type === 'currency') colType = 'number';
        else if (f.type === 'date' || f.type === 'datetime') colType = 'date';
        else if (f.type === 'boolean' || f.type === 'checkbox') colType = 'bool';
        else if (f.type === 'json' || f.type === 'group') colType = 'json';

        const fk =
          (f.type === 'relation' || f.type === 'lookup') && f.targetModule
            ? { targetTable: f.targetModule, targetColumn: 'id' }
            : undefined;
        if (fk) moduleFks[safeName] = fk;

        columns.push({
          name: safeName,
          type: colType,
          label: f.label || safeName,
          foreignKey: fk,
        });
      });

      return {
        id: m.id,
        name: m.name,
        displayName: m.name,
        columns,
        foreignKeys: moduleFks,
      };
    });

  return {
    physicalTables: introspected.physicalTables,
    customModules,
    foreignKeyMap: introspected.foreignKeyMap,
    columnToFkMap: introspected.columnToFkMap,
    tableWhitelist: introspected.tableWhitelist,
  };
}

export function cleanSqlComments(query: string): string {
  let cleaned = query.replace(/--.*$/gm, '');
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');
  return cleaned.trim();
}

function stripStringLiterals(sql: string): string {
  return sql
    .replace(/\$\$[\s\S]*?\$\$/g, "''")
    .replace(/'(?:''|[^'])*'/g, "''");
}

export function extractUserCteNames(cleanedSql: string): string[] {
  const names: string[] = [];
  if (!/^\s*with\b/i.test(cleanedSql)) return names;
  const cteRegex = /(?:^with\s+(?:recursive\s+)?|,\s*)(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_]*))\s*(?:\([^)]*\))?\s+as\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = cteRegex.exec(cleanedSql)) !== null) {
    const cteName = (match[1] || match[2] || '').toLowerCase();
    if (cteName) names.push(cteName);
  }
  return names;
}

export function validateQuerySecurity(
  query: string,
  allowedModules: string[],
  allowedPhysical: string[] = PHYSICAL_TABLES_WHITELIST
): { isValid: boolean; error?: string } {
  const cleaned = cleanSqlComments(query);
  if (!cleaned) {
    return { isValid: false, error: 'Query cannot be empty.' };
  }

  const strippedStrings = stripStringLiterals(cleaned);

  // 1. Block stacked queries (allow optional single trailing semicolon)
  const semiCheck = strippedStrings.replace(/"[^"]*"/g, '');
  if (semiCheck.includes(';')) {
    const lastIdx = cleaned.lastIndexOf(';');
    const isOnlyTrailing = cleaned.substring(lastIdx + 1).trim() === '' && semiCheck.indexOf(';') === semiCheck.lastIndexOf(';');
    if (!isOnlyTrailing) {
      return { isValid: false, error: 'Multiple SQL statements separated by semicolons are not allowed.' };
    }
  }

  // 2. Must begin with SELECT or WITH
  const normalized = cleaned.toLowerCase();
  if (!normalized.startsWith('select') && !normalized.startsWith('with')) {
    return { isValid: false, error: 'Only read-only SELECT or WITH queries are permitted.' };
  }

  // 3. Block mutating commands and dangerous Postgres functions (checked on literal-stripped SQL)
  const forbiddenKeywords = [
    'insert',
    'update',
    'delete',
    'drop',
    'alter',
    'create',
    'truncate',
    'grant',
    'revoke',
    'reindex',
    'vacuum',
    'analyze',
    'set',
    'reset',
    'copy',
    'begin',
    'commit',
    'rollback',
    'do',
    'call',
    'execute',
    'prepare',
    'deallocate',
    'dblink',
    'lo_import',
    'lo_export',
    'lo_unlink',
    'query_to_xml',
    'information_schema',
    ...RESTRICTED_SYSTEM_TABLES,
  ];

  for (const keyword of forbiddenKeywords) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
    if (regex.test(strippedStrings)) {
      return {
        isValid: false,
        error: `Command, function, or table '${keyword}' is not permitted in read-only queries.`,
      };
    }
  }

  if (/\bpg_/i.test(strippedStrings)) {
    return { isValid: false, error: 'Access to PostgreSQL internal system catalogs or pg_* functions is restricted.' };
  }

  // 4. Validate table references in FROM / JOIN clauses (allowing user-defined CTEs)
  const userCteNames = extractUserCteNames(strippedStrings);
  const fromJoinRegex = /(?<!:)\b(?:from|join)\b\s+(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_]*))/gi;
  const matches = [...strippedStrings.matchAll(fromJoinRegex)];

  const SQL_SYNTAX_KEYWORDS = [
    'is',
    'null',
    'where',
    'on',
    'select',
    'case',
    'when',
    'then',
    'else',
    'end',
    'values',
    'lateral',
    'unnest',
    'jsonb_array_elements',
    'jsonb_array_elements_text',
    'json_array_elements',
    'generate_series',
  ];

  for (const match of matches) {
    const rawTableName = match[1] || match[2];
    const tableName = rawTableName.toLowerCase();

    if (SQL_SYNTAX_KEYWORDS.includes(tableName)) continue;
    if (userCteNames.includes(tableName)) continue;

    const cleanName = tableName.replace(/_/g, ' ');
    const isAllowedPhysical = allowedPhysical.includes(tableName) || PHYSICAL_TABLES_WHITELIST.includes(tableName);
    const isAllowedModule = allowedModules.includes(tableName) || allowedModules.includes(cleanName);

    if (!isAllowedPhysical && !isAllowedModule) {
      return {
        isValid: false,
        error: `Table or module '${rawTableName}' is not available or access is restricted.`,
      };
    }
  }

  return { isValid: true };
}

/**
 * Safely binds :param_name (and legacy {{param_name}}) tokens outside string literals
 * to PostgreSQL $1, $2 positional parameters.
 */
export function bindSqlParameters(
  rawSql: string,
  parameterDefs: QueryParameterDef[] = [],
  runtimeParams: Record<string, any> = {},
  context: { tenantId: string; userId: string }
): { parameterizedSql: string; values: any[] } {
  // Normalize any legacy {{param}} tokens (outside single-quoted strings) to :param
  let sql = rawSql.replace(/'(?:''|[^'])*'|\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (match, mustacheKey) => {
    if (!mustacheKey) return match;
    return `:${mustacheKey}`;
  });

  const defMap = new Map<string, QueryParameterDef>();
  for (const def of parameterDefs || []) {
    if (def?.name) defMap.set(def.name.toLowerCase(), def);
  }

  const values: any[] = [];
  const placeholderByKey = new Map<string, string>();

  const pushValue = (key: string, val: any): string => {
    if (placeholderByKey.has(key)) {
      return placeholderByKey.get(key)!;
    }
    values.push(val);
    const placeholder = `$${values.length}`;
    placeholderByKey.set(key, placeholder);
    return placeholder;
  };

  // Match either single-quoted literals, Postgres ::type casts, or :paramName tokens
  const tokenRegex = /'(?:''|[^'])*'|::[a-zA-Z_][a-zA-Z0-9_]*|:([a-zA-Z_][a-zA-Z0-9_]*)\b/g;

  const parameterizedSql = sql.replace(tokenRegex, (match, paramName: string | undefined) => {
    if (!paramName) return match; // string literal or ::cast

    const lower = paramName.toLowerCase();
    if (lower === 'tenantid' || lower === 'tenant_id') {
      return pushValue('__tenantId', context.tenantId);
    }
    if (lower === 'currentuserid' || lower === 'current_user_id') {
      return pushValue('__currentUserId', context.userId);
    }

    // Check direct runtime value or date_range suffixes (:rangeFrom / :rangeTo)
    const def = defMap.get(lower);
    let rawVal = runtimeParams[paramName];

    if (rawVal === undefined && lower.endsWith('from')) {
      const base = paramName.slice(0, -4);
      const rangeObj = runtimeParams[base];
      if (rangeObj && typeof rangeObj === 'object') rawVal = rangeObj.from;
    } else if (rawVal === undefined && lower.endsWith('to')) {
      const base = paramName.slice(0, -2);
      const rangeObj = runtimeParams[base];
      if (rangeObj && typeof rangeObj === 'object') rawVal = rangeObj.to;
    }

    if (rawVal === undefined && def) {
      if (def.type === 'user_id') {
        rawVal = def.defaultValue || context.userId;
      } else {
        rawVal = def.defaultValue;
      }
    }

    if (rawVal === '' || rawVal === undefined || rawVal === null) {
      return pushValue(paramName, null);
    }

    if (def?.type === 'number') {
      const num = Number(rawVal);
      return pushValue(paramName, Number.isFinite(num) ? num : null);
    }
    if (def?.type === 'boolean') {
      const boolVal = rawVal === true || String(rawVal).toLowerCase() === 'true';
      return pushValue(paramName, boolVal);
    }

    return pushValue(paramName, rawVal);
  });

  return { parameterizedSql, values };
}

/**
 * Deterministic Visual Query Builder → PostgreSQL SQL compiler (supports single & multi-source JOINs).
 */
export function compileVisualQueryToSql(config: VisualQueryConfig): string {
  const formatSource = (sourceType: 'module' | 'table', rawName: string) => {
    const trimmed = (rawName || 'records').trim();
    return sourceType === 'module' || trimmed.includes(' ')
      ? `"${trimmed.replace(/"/g, '')}"`
      : trimmed.replace(/[^a-zA-Z0-9_]/g, '');
  };

  const quoteIdent = (col: string) => {
    const clean = col.replace(/[^a-zA-Z0-9_]/g, '');
    return clean ? `"${clean}"` : '*';
  };

  const safeSource = formatSource(config.sourceType, config.sourceName);
  const activeJoins = (config.joins || []).filter((j) => j.sourceName && j.leftField && j.rightField);
  const hasJoins = activeJoins.length > 0;

  const colRef = (col: string) => {
    if (col === '*') return '*';
    if (col.includes('.')) {
      const [alias, field] = col.split('.');
      return `${alias.replace(/[^a-zA-Z0-9_]/g, '')}.${quoteIdent(field)}`;
    }
    return hasJoins ? `t0.${quoteIdent(col)}` : quoteIdent(col);
  };

  const selectParts: string[] = [];
  const hasAggs = Array.isArray(config.aggregations) && config.aggregations.length > 0;
  const groupCols = Array.isArray(config.groupBy) ? config.groupBy.filter(Boolean) : [];

  if (hasAggs) {
    groupCols.forEach((g) => selectParts.push(colRef(g)));
    config.aggregations.forEach((agg) => {
      const fn = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'].includes(agg.func) ? agg.func : 'COUNT';
      const target = agg.field === '*' ? '*' : colRef(agg.field);
      const expr =
        fn === 'SUM' || fn === 'AVG'
          ? `${fn}(NULLIF(${target}::text, '')::numeric)`
          : `${fn}(${target})`;
      const baseField = agg.field === '*' ? 'all' : agg.field.replace(/\./g, '_');
      const alias = (agg.alias || `${fn.toLowerCase()}_${baseField}`).replace(/[^a-zA-Z0-9_]/g, '_');
      selectParts.push(`${expr} AS ${alias}`);
    });
  } else {
    const primaryFields = Array.isArray(config.selectedFields) ? config.selectedFields : [];
    if (primaryFields.length > 0) {
      primaryFields.forEach((f) => selectParts.push(colRef(f)));
    } else {
      selectParts.push(hasJoins ? 't0.*' : '*');
    }
    if (hasJoins) {
      activeJoins.forEach((j, idx) => {
        const alias = `t${idx + 1}`;
        const prefix = j.sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '') || alias;
        (j.selectedFields || []).forEach((jf) => {
          const safeCol = jf.replace(/[^a-zA-Z0-9_]/g, '');
          if (safeCol) selectParts.push(`${alias}."${safeCol}" AS "${prefix}_${safeCol}"`);
        });
      });
    }
  }

  const lines: string[] = [];
  lines.push(`SELECT\n  ${selectParts.join(',\n  ')}`);
  lines.push(hasJoins ? `FROM ${safeSource} t0` : `FROM ${safeSource}`);

  activeJoins.forEach((j, idx) => {
    const alias = `t${idx + 1}`;
    const joinKw = ['LEFT JOIN', 'INNER JOIN', 'RIGHT JOIN'].includes(j.joinType) ? j.joinType : 'LEFT JOIN';
    const joinTarget = formatSource(j.sourceType, j.sourceName);
    lines.push(`${joinKw} ${joinTarget} ${alias} ON t0.${quoteIdent(j.leftField)} = ${alias}.${quoteIdent(j.rightField)}`);
  });

  const validFilters = (config.filters || []).filter((f) => f.field);
  if (validFilters.length > 0) {
    const conj = config.filterConjunction === 'OR' ? ' OR ' : '\n  AND ';
    const clauses = validFilters.map((f) => {
      const col = colRef(f.field);
      if (f.operator === 'IS NULL' || f.operator === 'IS NOT NULL') {
        return `${col} ${f.operator}`;
      }
      if (f.useParameter && f.parameterName) {
        const pName = f.parameterName.replace(/[^a-zA-Z0-9_]/g, '_');
        if (f.operator === 'ILIKE') {
          return `(:${pName} IS NULL OR ${col}::text ILIKE '%' || :${pName} || '%')`;
        }
        return `(:${pName} IS NULL OR ${col} ${f.operator} :${pName})`;
      }
      const val = String(f.value ?? '').replace(/'/g, "''");
      if (f.operator === 'ILIKE') {
        return `${col}::text ILIKE '%${val}%'`;
      }
      if (f.operator === 'IN') {
        const parts = val
          .split(',')
          .map((s) => `'${s.trim()}'`)
          .filter((s) => s !== "''");
        return parts.length > 0 ? `${col} IN (${parts.join(', ')})` : '1=1';
      }
      return `${col} ${f.operator} '${val}'`;
    });
    lines.push(`WHERE ${clauses.join(conj)}`);
  }

  if (hasAggs && groupCols.length > 0) {
    lines.push(`GROUP BY ${groupCols.map(colRef).join(', ')}`);
  }

  if (config.orderByField) {
    const dir = config.orderByDirection === 'ASC' ? 'ASC' : 'DESC';
    lines.push(`ORDER BY ${colRef(config.orderByField)} ${dir}`);
  }

  const limit = Math.min(Math.max(Number(config.limit) || 100, 1), 1000);
  lines.push(`LIMIT ${limit};`);

  return lines.join('\n');
}

function sanitizePgError(err: any): string {
  const raw = String(err?.message || 'Query execution failed.');
  // Strip Prisma wrapper boilerplate while keeping the useful PostgreSQL error detail
  const pgMatch = raw.match(/Message:\s*`([^`]+)`/i) || raw.match(/ERROR:\s*([^\n]+)/i);
  if (pgMatch?.[1]) return pgMatch[1].trim();
  if (raw.includes('statement timeout') || raw.includes('canceling statement due to statement timeout')) {
    return 'Query timed out after 10 seconds. Try adding a LIMIT clause or filtering by date/status.';
  }
  if (raw.includes('read-only transaction')) {
    return 'This query attempted to modify data, which is blocked in read-only mode.';
  }
  return raw.split('\n')[0].slice(0, 240);
}

/**
 * Executes a validated, read-only, tenant-isolated SQL query with positional parameter binding.
 */
export async function executeRawTenantQuery(opts: {
  db: ScopedPrismaClient | any;
  tenantId: string;
  user: QueryExecutionUser;
  sql: string;
  parameterDefs?: QueryParameterDef[];
  runtimeParams?: Record<string, any>;
  maxRows?: number;
}): Promise<QueryExecutionResponse> {
  const { db, tenantId, user, sql, parameterDefs = [], runtimeParams = {}, maxRows = 1000 } = opts;

  const modules = await db.module.findMany({ where: { enabled: true } });
  const recordModules = modules.filter((m: any) => m.type !== 'PAGE');
  const moduleNames = recordModules.map((m: any) => m.name.toLowerCase());
  const snakeModuleNames = recordModules.map((m: any) => m.name.toLowerCase().replace(/\s+/g, '_'));
  const allowedTables = Array.from(new Set([...moduleNames, ...snakeModuleNames]));

  const introspected = await getIntrospectedSchema(db);
  const security = validateQuerySecurity(sql, allowedTables, introspected.tableWhitelist);
  if (!security.isValid) {
    throw new Error(security.error || 'Query failed security validation.');
  }

  let userQuery = cleanSqlComments(sql);
  if (userQuery.endsWith(';')) {
    userQuery = userQuery.substring(0, userQuery.length - 1).trim();
  }

  const advisories: string[] = [];
  if (!/\blimit\s+\d+/i.test(userQuery)) {
    advisories.push(`No LIMIT clause detected — results are capped at ${maxRows} rows for safety.`);
  }

  // Build deduplicated CTEs for referenced custom modules (with flattened nested fields)
  const ctes: string[] = [];
  const emittedCteNames = new Set<string>();

  for (const m of recordModules) {
    const moduleName = m.name;
    const snakeName = moduleName.toLowerCase().replace(/\s+/g, '_');
    const escapedName = moduleName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const isReferenced = new RegExp(`"${escapedName}"|\\b${escapedName}\\b|\\b${snakeName}\\b`, 'i').test(userQuery);
    if (!isReferenced) continue;

    const config = (m.config || {}) as any;
    const selectCols = ['id', 'created_at AS "created_at"', 'updated_at AS "updated_at"', 'status'];
    const addedCols = new Set<string>(['id', 'created_at', 'updated_at', 'status']);
    const flatFields = flattenLayoutFields(config.layout || config.fields || []);

    for (const f of flatFields) {
      const rawKey = f.name || f.id;
      if (!rawKey) continue;
      const safeFieldName = String(rawKey).replace(/[^a-zA-Z0-9_]/g, '');
      if (!safeFieldName || addedCols.has(safeFieldName)) continue;
      addedCols.add(safeFieldName);
      selectCols.push(`data->>'${safeFieldName}' AS "${safeFieldName}"`);
    }

    const safeTenant = tenantId.replace(/'/g, "''");
    const safeModId = String(m.id).replace(/'/g, "''");
    const subquery = `SELECT ${selectCols.join(', ')} FROM records WHERE module_id = '${safeModId}' AND tenant_id = '${safeTenant}' AND status != 'archived'`;

    if (!emittedCteNames.has(moduleName)) {
      emittedCteNames.add(moduleName);
      ctes.push(`"${moduleName}" AS (${subquery})`);
    }
    if (!emittedCteNames.has(snakeName)) {
      emittedCteNames.add(snakeName);
      ctes.push(`"${snakeName}" AS (${subquery})`);
    }
  }

  let finalQuery = userQuery;
  if (ctes.length > 0) {
    if (/^\s*with\b/i.test(userQuery)) {
      const withoutWith = userQuery.replace(/^\s*with\s+(?:recursive\s+)?/i, '');
      const isRecursive = /^\s*with\s+recursive\b/i.test(userQuery);
      finalQuery = `WITH ${isRecursive ? 'RECURSIVE ' : ''}${ctes.join(',\n')},\n${withoutWith}`;
    } else {
      finalQuery = `WITH ${ctes.join(',\n')}\n${userQuery}`;
    }
  }

  const { parameterizedSql, values } = bindSqlParameters(finalQuery, parameterDefs, runtimeParams, {
    tenantId,
    userId: user.uid,
  });

  const startTime = Date.now();
  try {
    const rawRows: any[] = await db.$transaction(
      async (tx: any) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '10000'`);
        await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantId.replace(/'/g, "''")}'`);
        await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${String(user.uid || '').replace(/'/g, "''")}'`);
        await tx.$executeRawUnsafe(`SET LOCAL app.is_superadmin = '${user.isSuperAdmin ? 'true' : 'false'}'`);

        return await tx.$queryRawUnsafe(parameterizedSql, ...values);
      },
      { timeout: 12000 }
    );

    const allRows = Array.isArray(rawRows) ? rawRows : [];
    const truncated = allRows.length > maxRows;
    const rows = truncated ? allRows.slice(0, maxRows) : allRows;

    // Convert BigInt values (e.g., COUNT(*)) to safe JSON numbers
    const serializableRows = rows.map((row) => {
      if (!row || typeof row !== 'object') return row;
      const clean: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) {
        clean[k] = typeof v === 'bigint' ? Number(v) : v;
      }
      return clean;
    });

    return {
      rows: serializableRows,
      rowCount: serializableRows.length,
      truncated,
      durationMs: Date.now() - startTime,
      advisories,
    };
  } catch (err: any) {
    throw new Error(sanitizePgError(err));
  }
}

export function canUserExecuteSavedQuery(savedQuery: any, user?: QueryExecutionUser): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const role = (user.roleId || '').toLowerCase();
  if (role === 'admin' || role === 'superadmin' || role === 'tenant_admin' || role === 'owner') {
    return true;
  }
  const allowed = Array.isArray(savedQuery.allowedRoleIds) ? savedQuery.allowedRoleIds : [];
  if (allowed.length === 0) return true;
  return allowed.some((r: string) => String(r).toLowerCase() === role);
}

/**
 * Executes a read-only query against an active tenant external Connector.
 */
export async function executeConnectorQuery(opts: {
  tenantId: string;
  connectorId: string;
  connectorEndpoint: string;
  runtimeParams?: Record<string, any>;
  maxRows?: number;
}): Promise<QueryExecutionResponse> {
  const { tenantId, connectorId, connectorEndpoint, runtimeParams = {}, maxRows = 1000 } = opts;
  const startTime = Date.now();
  const connector = await globalPrisma.tenantConnector.findFirst({
    where: { id: String(connectorId), tenantId, isActive: true },
  });
  if (!connector) {
    throw new Error('The linked external connector is inactive or no longer exists.');
  }
  const connConfig = ((connector.config || {}) as Record<string, any>) || {};
  const baseUrl = String(connConfig.baseUrl || connConfig.endpoint || '').replace(/\/+$/, '');
  const endpointPath = String(connectorEndpoint || '').trim();
  if (!baseUrl) {
    throw new Error(`Connector "${connector.name}" does not have a base URL configured.`);
  }
  let resolvedUrl = endpointPath.startsWith('http') ? endpointPath : `${baseUrl}/${endpointPath.replace(/^\/+/, '')}`;
  for (const [k, v] of Object.entries(runtimeParams)) {
    resolvedUrl = resolvedUrl.replace(new RegExp(`:${k}\\b`, 'g'), encodeURIComponent(String(v ?? '')));
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (connConfig.apiKey) headers['Authorization'] = `Bearer ${connConfig.apiKey}`;
  const res = await fetch(resolvedUrl, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`External connector "${connector.name}" returned HTTP ${res.status}.`);
  }
  const payload: any = await res.json();
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.rows)
        ? payload.rows
        : Array.isArray(payload?.items)
          ? payload.items
          : [payload];

  return {
    rows: rows.slice(0, maxRows),
    rowCount: Math.min(rows.length, maxRows),
    truncated: rows.length > maxRows,
    durationMs: Date.now() - startTime,
    advisories: [`Executed via external connector: ${connector.name}`],
  };
}

/**
 * Executes a Saved Query by ID or slug with RBAC, optional external connector support,
 * TTL caching, and execution history recording.
 */
export async function executeSavedQuery(opts: {
  db: ScopedPrismaClient | any;
  tenantId: string;
  user: QueryExecutionUser;
  queryIdOrSlug: string;
  runtimeParams?: Record<string, any>;
  skipCache?: boolean;
  maxRows?: number;
}): Promise<QueryExecutionResponse & { query: any }> {
  const { db, tenantId, user, queryIdOrSlug, runtimeParams = {}, skipCache = false, maxRows = 1000 } = opts;

  const savedQuery = await globalPrisma.savedQuery.findFirst({
    where: {
      tenantId,
      OR: [{ id: queryIdOrSlug }, { slug: queryIdOrSlug }],
    },
  });

  if (!savedQuery) {
    const err: any = new Error('Saved query not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!canUserExecuteSavedQuery(savedQuery, user)) {
    const err: any = new Error('You do not have permission to run this query.');
    err.statusCode = 403;
    throw err;
  }

  const ttl = Number(savedQuery.cacheTtlSeconds || 0);
  const cacheKey = crypto
    .createHash('sha256')
    .update(`${tenantId}:${savedQuery.id}:${JSON.stringify(runtimeParams)}`)
    .digest('hex');

  if (ttl > 0 && !skipCache) {
    const hit = queryResultCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.response, cached: true, query: savedQuery };
    }
  }

  const searchCfg = ((savedQuery.searchConfig || {}) as Record<string, any>) || {};
  let execResult: QueryExecutionResponse;

  // Support External Connector REST/Query execution if connectorId is configured
  if (searchCfg.connectorId) {
    execResult = await executeConnectorQuery({
      tenantId,
      connectorId: String(searchCfg.connectorId),
      connectorEndpoint: String(searchCfg.connectorEndpoint || savedQuery.sql || ''),
      runtimeParams,
      maxRows,
    });
  } else {
    execResult = await executeRawTenantQuery({
      db,
      tenantId,
      user,
      sql: savedQuery.sql,
      parameterDefs: Array.isArray(savedQuery.parameters) ? (savedQuery.parameters as any[]) : [],
      runtimeParams,
      maxRows,
    });
  }

  if (ttl > 0) {
    if (queryResultCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = queryResultCache.keys().next().value;
      if (oldestKey) queryResultCache.delete(oldestKey);
    }
    queryResultCache.set(cacheKey, {
      expiresAt: Date.now() + ttl * 1000,
      response: execResult,
    });
  }

  // Record execution history asynchronously (non-blocking, capped at 20 entries)
  const historyEntry = {
    id: `run_${Date.now()}`,
    executedAt: new Date().toISOString(),
    durationMs: execResult.durationMs,
    rowCount: execResult.rowCount,
    status: 'success',
    actorEmail: user.email || user.uid,
  };
  const nextHistory = [historyEntry, ...(Array.isArray(searchCfg.executionHistory) ? searchCfg.executionHistory : [])].slice(0, 20);
  globalPrisma.savedQuery
    .update({
      where: { id: savedQuery.id },
      data: {
        searchConfig: {
          ...searchCfg,
          lastExecutedAt: historyEntry.executedAt,
          executionHistory: nextHistory,
        },
      },
    })
    .catch(() => {});

  return { ...execResult, query: savedQuery };
}

export function invalidateQueryCache(tenantId: string) {
  // Simple safe invalidation on save/update/delete
  for (const [k] of queryResultCache.entries()) {
    if (k) queryResultCache.delete(k);
  }
}

export interface QueryDependencyItem {
  id: string;
  name: string;
  type: 'kpi' | 'report' | 'search' | 'automation' | 'agent' | 'module' | 'workspace';
  url?: string;
  lastUpdated?: string;
}

/**
 * Finds all downstream Aurora assets referencing a Saved Query by ID or slug.
 */
export async function getSavedQueryDependencies(
  tenantId: string,
  queryId: string,
  querySlug?: string
): Promise<QueryDependencyItem[]> {
  const deps: QueryDependencyItem[] = [];
  const matchesRef = (blob: any) => {
    if (!blob) return false;
    const str = typeof blob === 'string' ? blob : JSON.stringify(blob);
    return str.includes(queryId) || (Boolean(querySlug) && str.includes(querySlug!));
  };

  const [kpis, reports, automations, agents, pages] = await Promise.all([
    globalPrisma.kpiDefinition.findMany({ where: { tenantId }, select: { id: true, name: true, sourceType: true, sourceConfig: true, updatedAt: true } }).catch(() => []),
    globalPrisma.report.findMany({ where: { tenantId }, select: { id: true, name: true, config: true, updatedAt: true } }).catch(() => []),
    globalPrisma.automation.findMany({ where: { tenantId }, select: { id: true, name: true, actions: true, updatedAt: true } }).catch(() => []),
    globalPrisma.agent.findMany({ where: { tenantId }, select: { id: true, name: true, config: true, updatedAt: true } }).catch(() => []),
    globalPrisma.module.findMany({ where: { tenantId, type: 'PAGE' }, select: { id: true, name: true, config: true, updatedAt: true } }).catch(() => []),
  ]);

  for (const k of kpis as any[]) {
    if (k.sourceType === 'saved_query' && matchesRef(k.sourceConfig)) {
      deps.push({
        id: k.id,
        name: k.name,
        type: 'kpi',
        url: '/workspace/settings/platform-modules/kpi-management',
        lastUpdated: k.updatedAt?.toISOString?.(),
      });
    }
  }

  for (const r of reports as any[]) {
    if (matchesRef(r.config)) {
      deps.push({
        id: r.id,
        name: r.name,
        type: 'report',
        url: '/workspace/settings/platform-modules/report-management',
        lastUpdated: r.updatedAt?.toISOString?.(),
      });
    }
  }

  for (const a of automations as any[]) {
    if (matchesRef(a.actions)) {
      deps.push({
        id: a.id,
        name: a.name,
        type: 'automation',
        url: '/workspace/settings/automations',
        lastUpdated: a.updatedAt?.toISOString?.(),
      });
    }
  }

  for (const ag of agents as any[]) {
    if (matchesRef(ag.config)) {
      deps.push({
        id: ag.id,
        name: ag.name,
        type: 'agent',
        url: '/workspace/settings/platform-modules/agents',
        lastUpdated: ag.updatedAt?.toISOString?.(),
      });
    }
  }

  for (const p of pages as any[]) {
    if (matchesRef(p.config)) {
      deps.push({
        id: p.id,
        name: p.name,
        type: 'workspace',
        url: `/workspace/settings/pages`,
        lastUpdated: p.updatedAt?.toISOString?.(),
      });
    }
  }

  return deps;
}
