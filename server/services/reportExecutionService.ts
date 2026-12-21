import { Type } from '@google/genai';
import { globalPrisma } from '../lib/prisma';
import {
  executeConnectorQuery,
  executeRawTenantQuery,
  executeSavedQuery,
  getTenantQueryableSchema,
  QueryExecutionUser,
} from './queryExecutionService';
import { resolveTenantAIClient, executeAICompletion } from './aiProviderService';
import { evaluateReportFormula } from '../../src/lib/safeReportFormula';
import type {
  ReportConfig,
  ReportDateRangeConfig,
  ReportDependencyItem,
  ReportExecutionResult,
  ReportFieldMeta,
  ReportWidget,
  ReportWidgetResult,
} from '../../src/types/report';

function toLabel(key: string): string {
  return String(key || '')
    .replace(/^.*\./, (prefix) => `${prefix.replace('.', '')} · `)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function flattenRecordRow(rec: any): Record<string, any> {
  const dataObj = rec?.data && typeof rec.data === 'object' ? rec.data : {};
  return {
    id: rec.id,
    module_id: rec.moduleId || rec.module_id,
    status: rec.status || dataObj.status || 'Active',
    created_at: rec.createdAt ? new Date(rec.createdAt).toISOString() : rec.created_at,
    updated_at: rec.updatedAt ? new Date(rec.updatedAt).toISOString() : rec.updated_at,
    ...dataObj,
  };
}

async function fetchLocalTableRows(
  db: any,
  tenantId: string,
  tableName: string,
  maxRows: number
): Promise<Record<string, any>[]> {
  if (!tableName) return [];

  if (tableName.startsWith('module:')) {
    const modId = tableName.replace('module:', '');
    const rows = await db.record.findMany({
      where: { tenantId, moduleId: modId },
      orderBy: { createdAt: 'desc' },
      take: maxRows,
    });
    return rows.map(flattenRecordRow);
  }

  switch (tableName) {
    case 'records': {
      const rows = await db.record.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: maxRows,
      });
      return rows.map(flattenRecordRow);
    }
    case 'tenant_members': {
      const [members, groups] = await Promise.all([
        db.tenantMember.findMany({
          where: { tenantId },
          include: { permissionGroups: true },
          take: maxRows,
        }),
        db.permissionGroup
          ? db.permissionGroup.findMany({ where: { tenantId } }).catch(() => [])
          : Promise.resolve([]),
      ]);
      const groupMap = new Map<string, string>(
        (groups || []).map((g: any) => [g.id, g.name || g.id])
      );
      return members.map((m: any) => {
        const groupNames = Array.isArray(m.permissionGroups)
          ? m.permissionGroups
              .map((pg: any) => groupMap.get(pg.permissionGroupId) || pg.permissionGroupId)
              .filter(Boolean)
          : [];
        const roleLabel =
          groupNames[0] ||
          (m.roleId === 'admin'
            ? 'Workspace Admin'
            : m.roleId === 'member'
              ? 'Standard Member'
              : toLabel(m.roleId || 'Member'));
        return {
          id: m.id,
          first_name: m.firstName || '',
          family_name: m.familyName || '',
          full_name: [m.firstName, m.familyName].filter(Boolean).join(' ') || m.email || m.id,
          email: m.email || '',
          status: m.status || 'Active',
          role_id: m.roleId || 'member',
          role_name: roleLabel,
          licence_type: m.licenceType || 'Standard',
          department: m.department || '',
          job_title: m.jobTitle || '',
          created_at: m.createdAt ? new Date(m.createdAt).toISOString() : undefined,
        };
      });
    }
    case 'teams': {
      const rows = await db.team.findMany({ where: { tenantId }, take: maxRows });
      return rows.map((t: any) => ({
        id: t.id,
        name: t.name,
        description: t.description || '',
        created_at: t.createdAt ? new Date(t.createdAt).toISOString() : undefined,
      }));
    }
    case 'parties': {
      const rows = await db.party.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: maxRows,
      });
      return rows.map((p: any) => ({
        id: p.id,
        party_type: p.partyType || p.type || 'PERSON',
        display_name: p.displayName || p.name || p.id,
        email: p.email || '',
        phone: p.phone || '',
        status: p.status || 'Active',
        country: p.country || '',
        created_at: p.createdAt ? new Date(p.createdAt).toISOString() : undefined,
      }));
    }
    case 'service_desk_sessions': {
      const rows = await db.serviceDeskSession.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: maxRows,
      });
      return rows.map((s: any) => ({
        id: s.id,
        channel_type: s.channelType || 'chat',
        site_name: s.siteName || 'Default',
        status: s.status || 'OPEN',
        priority: s.priority || 'MEDIUM',
        visitor_name: s.visitorName || 'Anonymous',
        allocated_assignee_type: s.allocatedAssigneeType || 'UNASSIGNED',
        allocated_member_name: s.allocatedMemberName || '',
        allocated_agent_name: s.allocatedAgentName || '',
        wrap_up_outcome: s.wrapUpOutcome || '',
        wrap_up_topic: s.wrapUpTopic || '',
        wrap_up_subtopic: s.wrapUpSubtopic || '',
        wrap_up_sentiment: s.wrapUpSentiment || '',
        first_contact_resolution: s.firstContactResolution ?? null,
        handle_duration_seconds: Number(s.handleDurationSeconds || 0),
        acw_duration_seconds: Number(s.acwDurationSeconds || 0),
        csat_score: s.csatScore !== null && s.csatScore !== undefined ? Number(s.csatScore) : null,
        sla_status: s.slaStatus || 'ON_TRACK',
        created_at: s.createdAt ? new Date(s.createdAt).toISOString() : undefined,
        resolved_at: s.resolvedAt ? new Date(s.resolvedAt).toISOString() : undefined,
      }));
    }
    case 'service_desk_wrap_ups': {
      const rows = await db.serviceDeskWrapUp.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: maxRows,
      });
      return rows.map((w: any) => ({
        id: w.id,
        session_id: w.sessionId,
        channel_type: w.channelType || 'chat',
        site_name: w.siteName || 'Default',
        outcome: w.outcome || 'Resolved',
        topic: w.topic || '',
        subtopic: w.subtopic || '',
        sentiment: w.sentiment || 'NEUTRAL',
        first_contact_resolution: w.firstContactResolution ?? null,
        wrapped_up_by_type: w.wrappedUpByType || 'MEMBER',
        wrapped_up_by_name: w.wrappedUpByName || '',
        handle_duration_seconds: Number(w.handleDurationSeconds || 0),
        acw_duration_seconds: Number(w.acwDurationSeconds || 0),
        csat_score: w.csatScore !== null && w.csatScore !== undefined ? Number(w.csatScore) : null,
        created_at: w.createdAt ? new Date(w.createdAt).toISOString() : undefined,
      }));
    }
    case 'automations': {
      const rows = await db.automation.findMany({ where: { tenantId }, take: maxRows });
      return rows.map((a: any) => ({
        id: a.id,
        name: a.name,
        trigger_type: a.triggerType || a.trigger?.type || 'MANUAL',
        enabled: a.enabled ? 'Enabled' : 'Disabled',
        created_at: a.createdAt ? new Date(a.createdAt).toISOString() : undefined,
      }));
    }
    case 'automation_runs': {
      const rows = await db.automationRun.findMany({
        where: { tenantId },
        orderBy: { startedAt: 'desc' },
        take: maxRows,
      });
      return rows.map((r: any) => ({
        id: r.id,
        automation_id: r.automationId,
        status: r.status || 'COMPLETED',
        started_at: r.startedAt ? new Date(r.startedAt).toISOString() : undefined,
        completed_at: r.completedAt ? new Date(r.completedAt).toISOString() : undefined,
        created_at: r.startedAt ? new Date(r.startedAt).toISOString() : undefined,
      }));
    }
    case 'catalog_items': {
      const rows = await db.catalogItem.findMany({ where: { tenantId }, take: maxRows });
      return rows.map((c: any) => ({
        id: c.id,
        name: c.name,
        sku: c.sku || '',
        type: c.type || 'PRODUCT',
        base_price: Number(c.basePrice ?? c.unitPrice ?? 0),
        currency: c.currency || 'USD',
        status: c.status || 'ACTIVE',
        created_at: c.createdAt ? new Date(c.createdAt).toISOString() : undefined,
      }));
    }
    case 'invoices': {
      const rows = await db.invoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: maxRows,
      });
      return rows.map((inv: any) => ({
        id: inv.id,
        invoice_number: inv.invoiceNumber || inv.id,
        status: inv.status || 'DRAFT',
        total_amount: Number(inv.totalAmount ?? inv.total ?? 0),
        amount_due: Number(inv.amountDue ?? 0),
        currency: inv.currency || 'USD',
        issue_date: inv.issueDate ? new Date(inv.issueDate).toISOString() : undefined,
        due_date: inv.dueDate ? new Date(inv.dueDate).toISOString() : undefined,
        created_at: inv.createdAt ? new Date(inv.createdAt).toISOString() : undefined,
      }));
    }
    case 'audit_logs': {
      const rows = await db.auditLog.findMany({
        where: { tenantId },
        orderBy: { timestamp: 'desc' },
        take: maxRows,
      });
      return rows.map((l: any) => ({
        id: l.id,
        action: l.action,
        entity_type: l.entityType || '',
        actor_email: l.actorEmail || l.userId || 'System',
        timestamp: l.timestamp ? new Date(l.timestamp).toISOString() : undefined,
        created_at: l.timestamp ? new Date(l.timestamp).toISOString() : undefined,
      }));
    }
    default:
      return [];
  }
}

function resolveDateRangeWindow(dateRange?: ReportDateRangeConfig): { start: number | null; end: number | null } {
  if (!dateRange || !dateRange.preset || dateRange.preset === 'all') {
    return { start: null, end: null };
  }
  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();

  switch (dateRange.preset) {
    case '7d':
      return { start: endOfToday - 7 * 86400_000, end: endOfToday };
    case '30d':
      return { start: endOfToday - 30 * 86400_000, end: endOfToday };
    case '90d':
      return { start: endOfToday - 90 * 86400_000, end: endOfToday };
    case 'this_month':
      return { start: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), end: endOfToday };
    case 'this_quarter': {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      return { start: new Date(now.getFullYear(), qMonth, 1).getTime(), end: endOfToday };
    }
    case 'ytd':
      return { start: new Date(now.getFullYear(), 0, 1).getTime(), end: endOfToday };
    case 'custom': {
      const s = dateRange.startDate ? Date.parse(dateRange.startDate) : NaN;
      const e = dateRange.endDate ? Date.parse(dateRange.endDate) + 86399_999 : NaN;
      return {
        start: Number.isNaN(s) ? null : s,
        end: Number.isNaN(e) ? null : e,
      };
    }
    default:
      return { start: null, end: null };
  }
}

function inferFieldMeta(rows: Record<string, any>[], calculatedNames: Set<string>): ReportFieldMeta[] {
  const seen = new Map<string, string>();
  const sample = rows.slice(0, 25);
  for (const row of sample) {
    for (const [k, v] of Object.entries(row)) {
      if (k === 'data' && v && typeof v === 'object') continue;
      if (!seen.has(k)) {
        let type = 'string';
        if (calculatedNames.has(k)) type = 'calculated';
        else if (typeof v === 'number') type = 'number';
        else if (typeof v === 'boolean') type = 'boolean';
        else if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) type = 'date';
        seen.set(k, type);
      }
    }
  }
  return Array.from(seen.entries()).map(([name, type]) => ({
    name,
    label: toLabel(name),
    type,
  }));
}

function aggregateWidget(widget: ReportWidget, rows: Record<string, any>[]): ReportWidgetResult {
  const xKey = widget.properties?.xAxisKey || 'status';
  const yKey = widget.properties?.yAxisKey || 'id';
  const aggregate = widget.properties?.aggregate || 'count';

  // Compute true overall KPI value directly across all filtered rows (fixes avg/min/max bug!)
  const allNumericValues: number[] = [];
  for (const r of rows) {
    const raw = r[yKey];
    const num = Number(raw);
    if (!Number.isNaN(num) && raw !== null && raw !== undefined && raw !== '') {
      allNumericValues.push(num);
    }
  }

  let kpiValue = 0;
  if (aggregate === 'count') {
    kpiValue = rows.length;
  } else if (allNumericValues.length > 0) {
    if (aggregate === 'sum') kpiValue = allNumericValues.reduce((a, b) => a + b, 0);
    else if (aggregate === 'avg') kpiValue = allNumericValues.reduce((a, b) => a + b, 0) / allNumericValues.length;
    else if (aggregate === 'min') kpiValue = Math.min(...allNumericValues);
    else if (aggregate === 'max') kpiValue = Math.max(...allNumericValues);
  }

  // Group by xAxisKey for charts & tables
  const groups: Record<string, { values: number[]; count: number }> = {};
  for (const row of rows) {
    const rawX = row[xKey];
    const groupKey =
      rawX === null || rawX === undefined || rawX === ''
        ? 'Unspecified'
        : String(rawX);
    if (!groups[groupKey]) {
      groups[groupKey] = { values: [], count: 0 };
    }
    groups[groupKey].count += 1;
    const rawY = row[yKey];
    const numY = Number(rawY);
    if (!Number.isNaN(numY) && rawY !== null && rawY !== undefined && rawY !== '') {
      groups[groupKey].values.push(numY);
    }
  }

  let data = Object.entries(groups).map(([name, g]) => {
    let val = 0;
    if (aggregate === 'count') {
      val = g.count;
    } else if (g.values.length > 0) {
      if (aggregate === 'sum') val = g.values.reduce((a, b) => a + b, 0);
      else if (aggregate === 'avg') val = g.values.reduce((a, b) => a + b, 0) / g.values.length;
      else if (aggregate === 'min') val = Math.min(...g.values);
      else if (aggregate === 'max') val = Math.max(...g.values);
    }
    return { name, value: Number(val.toFixed(2)), count: g.count };
  });

  // Sort order
  const sortOrder = widget.properties?.sortOrder || 'none';
  if (sortOrder === 'value_desc') data.sort((a, b) => b.value - a.value);
  else if (sortOrder === 'value_asc') data.sort((a, b) => a.value - b.value);
  else if (sortOrder === 'label_asc') data.sort((a, b) => a.name.localeCompare(b.name));
  else if (sortOrder === 'label_desc') data.sort((a, b) => b.name.localeCompare(a.name));

  // Top-N limit
  const topN = Number(widget.properties?.topN || 0);
  if (topN > 0 && data.length > topN) {
    data = data.slice(0, topN);
  }

  return {
    data,
    kpiValue: Number(kpiValue.toFixed(2)),
    rowCount: rows.length,
  };
}

export async function executeReportConfig(opts: {
  db: any;
  tenantId: string;
  user: QueryExecutionUser;
  config: ReportConfig;
  filters?: Record<string, string>;
  dateRange?: ReportDateRangeConfig;
  maxRows?: number;
}): Promise<ReportExecutionResult> {
  const { db, tenantId, user, config, filters = {}, maxRows = 2000 } = opts;
  const startTime = Date.now();
  const advisories: string[] = [];

  const ds = config?.dataSource || { type: 'local', tables: [] };
  let rawRows: Record<string, any>[] = [];

  if (ds.type === 'saved_query') {
    if (ds.queryId) {
      const exec = await executeSavedQuery({
        db,
        tenantId,
        user,
        queryIdOrSlug: ds.queryId,
        maxRows,
      });
      rawRows = exec.rows || [];
      advisories.push(...(exec.advisories || []));
    } else if (ds.querySql) {
      const exec = await executeRawTenantQuery({
        db,
        tenantId,
        user,
        sql: ds.querySql,
        maxRows,
      });
      rawRows = exec.rows || [];
      advisories.push(...(exec.advisories || []));
    }
  } else if (ds.type === 'external') {
    if (ds.connectorId) {
      const exec = await executeConnectorQuery({
        tenantId,
        connectorId: ds.connectorId,
        connectorEndpoint: ds.connectorEndpoint || '',
        maxRows,
      });
      rawRows = exec.rows || [];
      advisories.push(...(exec.advisories || []));
    } else {
      advisories.push('Select an active Connector to load external data.');
    }
  } else {
    const primaryTable = ds.tables?.[0] || (config.sourceModuleId ? `module:${config.sourceModuleId}` : '');
    if (primaryTable) {
      rawRows = await fetchLocalTableRows(db, tenantId, primaryTable, maxRows);
    }

    // Apply relational joins on local data
    const relationships = ds.relationships || [];
    for (const rel of relationships) {
      if (!rel.joinTable || !rel.primaryKey || !rel.foreignKey) continue;
      const targetRows = await fetchLocalTableRows(db, tenantId, rel.joinTable, maxRows);
      const lookup = new Map<string, Record<string, any>>();
      for (const tr of targetRows) {
        const k = tr[rel.foreignKey];
        if (k !== undefined && k !== null) {
          lookup.set(String(k), tr);
        }
      }

      const joined: Record<string, any>[] = [];
      for (const row of rawRows) {
        const pkVal = row[rel.primaryKey];
        const match = pkVal !== undefined && pkVal !== null ? lookup.get(String(pkVal)) : undefined;
        if (match) {
          const merged = { ...row };
          for (const [k, v] of Object.entries(match)) {
            if (k !== 'id' && k !== 'data') {
              merged[`${rel.joinTable}.${k}`] = v;
            }
          }
          joined.push(merged);
        } else if (rel.type === 'left') {
          joined.push(row);
        }
      }
      rawRows = joined;
    }
  }

  // Evaluate Calculated Fields safely (zero eval / zero new Function)
  const calcFields = config?.calculatedFields || [];
  const calcNames = new Set<string>(calcFields.map((cf) => cf.name).filter(Boolean));
  if (calcFields.length > 0 && rawRows.length > 0) {
    rawRows = rawRows.map((row) => {
      const next = { ...row };
      for (const cf of calcFields) {
        if (cf.name && cf.formula) {
          next[cf.name] = evaluateReportFormula(cf.formula, next);
        }
      }
      return next;
    });
  }

  const totalRows = rawRows.length;
  const fields = inferFieldMeta(rawRows, calcNames);

  // Build slicer dropdown options from full (unfiltered) dataset
  const slicerFields = config?.slicers || [];
  const slicerOptions: Record<string, string[]> = {};
  for (const sf of slicerFields) {
    const vals = new Set<string>();
    for (const row of rawRows) {
      const v = row[sf];
      if (v !== null && v !== undefined && v !== '') {
        vals.add(String(v));
      }
    }
    slicerOptions[sf] = Array.from(vals).sort((a, b) => a.localeCompare(b));
  }

  // Apply Date Range filter (override or config default)
  const effectiveDateRange = opts.dateRange || config?.dateRange;
  const { start, end } = resolveDateRangeWindow(effectiveDateRange);
  let filteredRows = rawRows;
  if (effectiveDateRange?.field && (start !== null || end !== null)) {
    const dateField = effectiveDateRange.field;
    filteredRows = filteredRows.filter((row) => {
      const raw = row[dateField];
      if (!raw) return false;
      const ts = Date.parse(String(raw));
      if (Number.isNaN(ts)) return false;
      if (start !== null && ts < start) return false;
      if (end !== null && ts > end) return false;
      return true;
    });
  }

  // Apply Slicer & Cross-Filter values
  const activeFilterEntries = Object.entries(filters).filter(([, v]) => v && v !== 'ALL');
  if (activeFilterEntries.length > 0) {
    filteredRows = filteredRows.filter((row) =>
      activeFilterEntries.every(([field, expected]) => String(row[field] ?? '') === String(expected))
    );
  }

  // Aggregate each widget
  const widgets: Record<string, ReportWidgetResult> = {};
  for (const widget of config?.widgets || []) {
    if (widget.type === 'global_metric') continue;
    widgets[widget.id] = aggregateWidget(widget, filteredRows);
  }

  return {
    rows: filteredRows.slice(0, 500), // cap payload returned for drill-down/table preview
    totalRows,
    filteredRows: filteredRows.length,
    fields,
    slicerOptions,
    widgets,
    durationMs: Date.now() - startTime,
    advisories,
  };
}

export async function getReportDependencies(
  db: any,
  tenantId: string,
  reportId: string
): Promise<ReportDependencyItem[]> {
  const deps: ReportDependencyItem[] = [];

  // 1. Scan Workspace Pages (modules with type === 'PAGE')
  const pages = await db.module.findMany({
    where: { tenantId, type: 'PAGE' },
  });
  for (const page of pages) {
    const cfg = (page.config || {}) as any;
    const widgets: any[] = Array.isArray(cfg.widgets) ? cfg.widgets : [];
    const usesReport = widgets.some(
      (w: any) =>
        w?.type === 'report' &&
        (w?.properties?.reportId === reportId || w?.reportId === reportId)
    );
    if (usesReport) {
      deps.push({
        id: page.id,
        type: 'workspace',
        name: page.name,
        location: 'Workspace Page',
        route: `/workspace/settings/builder/page/${page.id}`,
        status: page.status || 'ACTIVE',
      });
    }
  }

  // 2. Scan Automations referencing reportId in trigger/actions JSON
  const automations = await db.automation.findMany({
    where: { tenantId },
    select: { id: true, name: true, enabled: true, actions: true, trigger: true },
  });
  for (const auto of automations) {
    const serialized = JSON.stringify({ trigger: auto.trigger, actions: auto.actions });
    if (serialized.includes(reportId)) {
      deps.push({
        id: auto.id,
        type: 'automation',
        name: auto.name,
        location: 'Automation Rule',
        route: `/workspace/settings/automations`,
        status: auto.enabled ? 'Enabled' : 'Disabled',
      });
    }
  }

  return deps;
}

export function formatReportExportCsv(rows: Record<string, any>[]): string {
  if (!rows.length) return '';
  const keys = Array.from(
    rows.reduce((set, r) => {
      Object.keys(r).forEach((k) => {
        if (k !== 'data') set.add(k);
      });
      return set;
    }, new Set<string>())
  );

  const escapeCell = (val: any) => {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [keys.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(keys.map((k) => escapeCell(row[k])).join(','));
  }
  return lines.join('\r\n');
}

/**
 * Dynamically grounded Report AI Generator (uses the tenant's real Modules, People & Organisations,
 * Saved Queries, and Connectors instead of a hardcoded 9-table list).
 */
export async function generateReportWithAI(opts: {
  db: any;
  tenantId: string;
  prompt: string;
}): Promise<{ name: string; description: string; config: ReportConfig }> {
  const { db, tenantId, prompt } = opts;

  const [schemaInfo, savedQueries, connectors] = await Promise.all([
    getTenantQueryableSchema(db).catch(() => ({ modules: [], tables: [] })),
    globalPrisma.savedQuery
      .findMany({
        where: { tenantId },
        select: { id: true, name: true, description: true },
        take: 20,
      })
      .catch(() => []),
    globalPrisma.tenantConnector
      .findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true },
        take: 15,
      })
      .catch(() => []),
  ]);

  const moduleLines = (schemaInfo.modules || [])
    .slice(0, 25)
    .map((m: any) => {
      const fNames = (m.fields || []).slice(0, 12).map((f: any) => f.id || f.name).join(', ');
      return `- 'module:${m.id}' (${m.name}): fields [${fNames || 'status, created_at'}]`;
    })
    .join('\n');

  const queryLines = (savedQueries || [])
    .map((q: any) => `- queryId '${q.id}' (${q.name}): ${q.description || 'Saved query'}`)
    .join('\n');

  const connectorLines = (connectors || [])
    .map((c: any) => `- connectorId '${c.id}' (${c.name})`)
    .join('\n');

  const client = await resolveTenantAIClient(tenantId);

  const promptText = `You are Aurora Report Studio AI, an expert business intelligence designer.
Design a clean, executive-ready report based on the user's request: "${prompt}".

Available Aurora Modules in this workspace (use table name 'module:<id>' when relevant):
${moduleLines || '- (No custom modules yet)'}

Available Platform Data Sources:
- 'records': All module records (id, status, module_id, created_at)
- 'parties': People & Organisations (id, party_type, display_name, email, status, country, created_at)
- 'tenant_members': Staff & Workforce (id, full_name, email, status, role_name, licence_type, department, job_title, created_at)
- 'teams': Teams (id, name, description, created_at)
- 'service_desk_sessions': Service Desk Interactions (id, channel_type, site_name, status, priority, wrap_up_outcome, wrap_up_topic, wrap_up_sentiment, handle_duration_seconds, csat_score, sla_status, created_at)
- 'service_desk_wrap_ups': Service Desk Wrap-Ups (id, channel_type, outcome, topic, sentiment, first_contact_resolution, csat_score, created_at)
- 'automations': Automations (id, name, trigger_type, enabled, created_at)
- 'automation_runs': Automation Runs (id, automation_id, status, started_at)
- 'catalog_items': Pricing Catalog (id, name, sku, type, base_price, currency, status)
- 'invoices': Invoices (id, invoice_number, status, total_amount, amount_due, currency, issue_date, due_date)
- 'audit_logs': Audit Logs (id, action, entity_type, actor_email, timestamp)

Available Saved Queries (use dataSource.type = 'saved_query' and queryId if directly requested):
${queryLines || '- (None)'}

Available Active Connectors:
${connectorLines || '- (None)'}

Rules:
1. Create 2 to 4 complementary widgets (e.g., 1-2 KPI cards + 1-2 charts + optional breakdown table) using 12-column widths (w: 4, 6, 8, or 12).
2. Use plain, clear business titles (never raw snake_case table names).
3. Set appropriate numberFormat ('number', 'currency', 'percent', 'compact') and sortOrder ('value_desc', 'label_asc', etc.).
4. Add 1-2 helpful slicers and an optional dateRange ({ field: 'created_at', preset: '30d' }) when time-based analysis is requested.
5. Only use safe calculatedFields formulas like TIMESPAN("days", {created_at}, TODAY()) or IF({status} == "Closed", 1, 0).

Return valid JSON matching the schema.`;

  const response = await executeAICompletion(client, {
    contents: [{ role: 'user', parts: [{ text: promptText }] }],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          config: {
            type: Type.OBJECT,
            properties: {
              dataSource: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, enum: ['local', 'external', 'saved_query'] },
                  tables: { type: Type.ARRAY, items: { type: Type.STRING } },
                  queryId: { type: Type.STRING },
                  connectorId: { type: Type.STRING },
                },
                required: ['type', 'tables'],
              },
              widgets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ['bar', 'line', 'area', 'pie', 'kpi', 'table'] },
                    title: { type: Type.STRING },
                    w: { type: Type.INTEGER },
                    h: { type: Type.INTEGER },
                    properties: {
                      type: Type.OBJECT,
                      properties: {
                        xAxisKey: { type: Type.STRING },
                        yAxisKey: { type: Type.STRING },
                        aggregate: { type: Type.STRING, enum: ['count', 'sum', 'avg', 'min', 'max'] },
                        color: { type: Type.STRING },
                        numberFormat: { type: Type.STRING, enum: ['number', 'currency', 'percent', 'compact'] },
                        sortOrder: { type: Type.STRING, enum: ['none', 'value_desc', 'value_asc', 'label_asc', 'label_desc'] },
                        topN: { type: Type.INTEGER },
                        showLegend: { type: Type.BOOLEAN },
                        showGridlines: { type: Type.BOOLEAN },
                        showTooltip: { type: Type.BOOLEAN },
                      },
                      required: ['xAxisKey', 'yAxisKey', 'aggregate'],
                    },
                  },
                  required: ['id', 'type', 'title', 'w', 'properties'],
                },
              },
              slicers: { type: Type.ARRAY, items: { type: Type.STRING } },
              dateRange: {
                type: Type.OBJECT,
                properties: {
                  field: { type: Type.STRING },
                  preset: {
                    type: Type.STRING,
                    enum: ['all', '7d', '30d', '90d', 'this_month', 'this_quarter', 'ytd'],
                  },
                },
              },
              calculatedFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    formula: { type: Type.STRING },
                  },
                  required: ['id', 'name', 'formula'],
                },
              },
            },
            required: ['dataSource', 'widgets'],
          },
        },
        required: ['name', 'description', 'config'],
      },
    },
  });

  const resultText = response.text;
  if (!resultText) {
    throw new Error('Empty response from Aurora AI');
  }
  return JSON.parse(resultText);
}
