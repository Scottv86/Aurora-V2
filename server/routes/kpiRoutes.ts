import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize } from '../middleware/authorize';
import { globalPrisma, getScopedPrisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { KPI_AGENT_TOOL_DECLARATIONS } from '../services/kpiAgentTools';
import { executeSavedQuery } from '../services/queryExecutionService';

const router = Router();
export const publicKpiRouter = Router();

// In-memory short-lived evaluation cache (strictly keyed by tenantId + kpiId + context)
const evaluationCache = new Map<string, { result: any; expiresAt: number }>();

function invalidateKpiCache(tenantId: string, kpiId: string) {
  const prefix = `${tenantId}_${kpiId}`;
  for (const key of evaluationCache.keys()) {
    if (key === prefix || key.startsWith(`${prefix}_`)) {
      evaluationCache.delete(key);
    }
  }
}

function getRequiredTenantId(req: TenantRequest, res: Response): string | null {
  const tenantId = req.tenantId;
  if (!tenantId || typeof tenantId !== 'string') {
    res.status(400).json({ error: 'Missing tenant context' });
    return null;
  }
  return tenantId;
}

function buildContextHash(context?: any): string {
  if (!context || typeof context !== 'object') return 'global';
  const normalized = {
    recordId: context.recordId || '',
    moduleId: context.moduleId || '',
    userId: context.userId || '',
    portalAccountId: context.portalAccountId || '',
    linkFieldId: context.linkFieldId || '',
    timeHorizonOverride: context.timeHorizonOverride || '',
    extraFilters: Array.isArray(context.extraFilters) ? context.extraFilters : []
  };
  return JSON.stringify(normalized);
}

export function normalizeKpiOut(kpi: any, usageCount?: number) {
  if (!kpi) return kpi;
  const fmtOpts = (kpi.formatOptions && typeof kpi.formatOptions === 'object') ? kpi.formatOptions : {};
  return {
    ...kpi,
    defaultVariant: fmtOpts.defaultVariant || 'standard',
    allowExternalEmbed: Boolean(fmtOpts.allowExternalEmbed),
    certified: Boolean(fmtOpts.certified),
    ownerName: fmtOpts.ownerName || undefined,
    ownerId: fmtOpts.ownerId || undefined,
    allowedRoles: Array.isArray(fmtOpts.allowedRoles) ? fmtOpts.allowedRoles : [],
    breakdownDimensions: Array.isArray(fmtOpts.breakdownDimensions) ? fmtOpts.breakdownDimensions : [],
    versionCount: Array.isArray(fmtOpts.versionHistory) ? fmtOpts.versionHistory.length : 0,
    ...(typeof usageCount === 'number' ? { downstreamUsagesCount: usageCount } : {})
  };
}

function stripPublicKpiDefinition(normalized: any) {
  return {
    id: normalized.id,
    name: normalized.name,
    slug: normalized.slug,
    description: normalized.description,
    category: normalized.category,
    iconName: normalized.iconName,
    format: normalized.format,
    formatOptions: {
      currencyCode: normalized.formatOptions?.currencyCode,
      decimalPrecision: normalized.formatOptions?.decimalPrecision,
      prefix: normalized.formatOptions?.prefix,
      suffix: normalized.formatOptions?.suffix,
      compactNotation: normalized.formatOptions?.compactNotation,
      useGrouping: normalized.formatOptions?.useGrouping,
    },
    trendDirection: normalized.trendDirection,
    targetValue: normalized.targetValue,
    timeHorizon: normalized.timeHorizon,
    defaultVariant: normalized.defaultVariant,
    certified: normalized.certified,
    status: normalized.status
  };
}

function mergeFormatOptions(existingOpts: any, incomingOpts: any, body: any) {
  const existing = existingOpts && typeof existingOpts === 'object' ? existingOpts : {};
  const incoming = incomingOpts && typeof incomingOpts === 'object' ? incomingOpts : {};
  // Preserve server-managed arrays unless explicitly updated by server helpers
  const base: any = {
    ...existing,
    ...incoming,
    snapshotHistory: existing.snapshotHistory ?? incoming.snapshotHistory,
    versionHistory: existing.versionHistory ?? incoming.versionHistory,
    lastThresholdState: existing.lastThresholdState,
    lastBreachAlertAt: existing.lastBreachAlertAt,
  };
  if (body?.defaultVariant !== undefined) base.defaultVariant = body.defaultVariant;
  if (typeof body?.allowExternalEmbed === 'boolean') base.allowExternalEmbed = body.allowExternalEmbed;
  if (typeof body?.certified === 'boolean') base.certified = body.certified;
  if (body?.ownerName !== undefined) base.ownerName = body.ownerName;
  if (body?.ownerId !== undefined) base.ownerId = body.ownerId;
  if (Array.isArray(body?.allowedRoles)) base.allowedRoles = body.allowedRoles;
  if (Array.isArray(body?.breakdownDimensions)) base.breakdownDimensions = body.breakdownDimensions;
  return base;
}

function buildVersionSnapshot(kpi: any) {
  return {
    name: kpi.name,
    slug: kpi.slug,
    description: kpi.description,
    category: kpi.category,
    iconName: kpi.iconName,
    sourceType: kpi.sourceType,
    sourceConfig: kpi.sourceConfig,
    formula: kpi.formula,
    format: kpi.format,
    formatOptions: {
      currencyCode: kpi.formatOptions?.currencyCode,
      decimalPrecision: kpi.formatOptions?.decimalPrecision,
      prefix: kpi.formatOptions?.prefix,
      suffix: kpi.formatOptions?.suffix,
      compactNotation: kpi.formatOptions?.compactNotation,
      defaultVariant: kpi.formatOptions?.defaultVariant,
      allowExternalEmbed: kpi.formatOptions?.allowExternalEmbed,
      certified: kpi.formatOptions?.certified,
      ownerName: kpi.formatOptions?.ownerName,
      ownerId: kpi.formatOptions?.ownerId,
      allowedRoles: kpi.formatOptions?.allowedRoles,
      breakdownDimensions: kpi.formatOptions?.breakdownDimensions,
    },
    trendDirection: kpi.trendDirection,
    targetValue: kpi.targetValue,
    targetConfig: kpi.targetConfig,
    thresholds: kpi.thresholds,
    timeHorizon: kpi.timeHorizon,
    status: kpi.status,
    cacheTtlSeconds: kpi.cacheTtlSeconds,
  };
}

/**
 * Strict fail-closed RBAC check for metric visibility.
 * Checks SuperAdmin, Tenant Admin, member.roleId, and PermissionGroup IDs/names.
 */
export async function canUserAccessKpi(kpi: any, req: TenantRequest): Promise<boolean> {
  const fmtOpts = (kpi?.formatOptions && typeof kpi.formatOptions === 'object') ? kpi.formatOptions : {};
  const allowedRoles: string[] = Array.isArray(fmtOpts.allowedRoles)
    ? fmtOpts.allowedRoles.map((r: any) => String(r).trim()).filter(Boolean)
    : [];
  if (allowedRoles.length === 0) return true;

  const user: any = (req as any).user;
  if (user?.isSuperAdmin) return true;

  const tenantId = req.tenantId;
  const uid = user?.uid || user?.id;
  if (!tenantId || !uid) return false; // Fail closed

  try {
    const db = req.db || globalPrisma;
    const member = await db.tenantMember.findFirst({
      where: { tenantId, userId: uid },
      include: {
        permissionGroups: {
          include: { permissionGroup: { select: { id: true, name: true } } }
        }
      }
    });
    if (!member) return false;

    const memberRole = String(member.roleId || '').toLowerCase();
    if (['owner', 'admin', 'super_admin', 'superadmin', 'tenant_admin'].includes(memberRole)) {
      return true;
    }

    const userIdentifiers = new Set<string>([memberRole]);
    for (const pg of (member.permissionGroups || [])) {
      if (pg.permissionGroupId) userIdentifiers.add(String(pg.permissionGroupId).toLowerCase());
      if (pg.permissionGroup?.name) userIdentifiers.add(String(pg.permissionGroup.name).toLowerCase());
    }

    return allowedRoles.some((r) => userIdentifiers.has(r.toLowerCase()));
  } catch (err) {
    console.warn('[KpiAPI] RBAC lookup failed, failing closed:', err);
    return false;
  }
}

/**
 * Safe recursive-descent arithmetic evaluator for multi-metric formulas (no eval).
 * Supports +, -, *, /, parentheses, numbers, and KPI slug/id variables.
 */
export function evaluateSafeFormula(expression: string, variables: Record<string, number>): number {
  const tokens = (expression || '')
    .replace(/\s+/g, '')
    .match(/([a-zA-Z_][a-zA-Z0-9_-]*|\d+\.?\d*|[+\-*/()])/g);
  if (!tokens || tokens.length === 0) return 0;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      left = op === '*' ? left * right : (right === 0 ? 0 : left / right);
    }
    return left;
  };

  const parseFactor = (): number => {
    const tok = peek();
    if (tok === '-') {
      consume();
      return -parseFactor();
    }
    if (tok === '(') {
      consume();
      const val = parseExpr();
      if (peek() === ')') consume();
      return val;
    }
    if (!tok) return 0;
    consume();
    const num = Number(tok);
    if (!isNaN(num)) return num;
    return variables[tok] ?? 0;
  };

  const result = parseExpr();
  return isFinite(result) ? Number(result.toFixed(4)) : 0;
}

// Scan Modules, Pages, Reports, Queues, Sites, Formula KPIs, and Automations for references
async function scanAllKpiUsages(tenantId: string): Promise<Map<string, any[]>> {
  const usageMap = new Map<string, any[]>();
  const addUsage = (kpiId: string | undefined, ref: any) => {
    if (!kpiId || typeof kpiId !== 'string') return;
    const list = usageMap.get(kpiId) || [];
    const exists = list.some(
      (u) => u.surface === ref.surface && u.entityId === ref.entityId && u.locationLabel === ref.locationLabel
    );
    if (!exists) {
      list.push(ref);
      usageMap.set(kpiId, list);
    }
  };

  // Load KPI id/slug lookup so formula and automation references by slug map back to kpi.id
  const allKpis = await globalPrisma.kpiDefinition.findMany({
    where: { tenantId },
    select: { id: true, slug: true, name: true, sourceType: true, formula: true, sourceConfig: true }
  }).catch(() => []);

  const slugToId = new Map<string, string>();
  for (const k of allKpis) {
    slugToId.set(k.id, k.id);
    if (k.slug) slugToId.set(k.slug, k.id);
  }
  const resolveKpiId = (idOrSlug?: string) => (idOrSlug ? slugToId.get(idOrSlug) || idOrSlug : undefined);

  // Scan dependent Formula KPIs & Dynamic Target KPIs
  for (const k of allKpis) {
    const cfg: any = k.sourceConfig || {};
    if (k.sourceType === 'formula') {
      const expr = String(cfg.formulaExpression || k.formula || '');
      const ids = Array.from(new Set(expr.match(/[a-zA-Z_][a-zA-Z0-9_-]*/g) || []));
      for (const token of ids) {
        const targetId = slugToId.get(token);
        if (targetId && targetId !== k.id) {
          addUsage(targetId, {
            surface: 'formula_kpi',
            entityId: k.id,
            entityName: k.name,
            route: `/workspace/settings/platform-modules/kpi-management`,
            locationLabel: 'Formula Metric Dependency'
          });
        }
      }
    }
  }

  // Scan Modules & Pages
  try {
    const modules = await globalPrisma.module.findMany({
      where: { tenantId },
      select: { id: true, name: true, type: true, config: true }
    });

    const walkFields = (fields: any[], mod: any) => {
      if (!Array.isArray(fields)) return;
      for (const f of fields) {
        if (!f || typeof f !== 'object') continue;
        if (f.type === 'global_metric' && f.metricConfig?.kpiId) {
          addUsage(resolveKpiId(f.metricConfig.kpiId), {
            surface: 'module_block',
            entityId: mod.id,
            entityName: mod.name,
            route: `/module/${mod.id}`,
            locationLabel: f.label || 'Metric Block'
          });
        }
        if (Array.isArray(f.fields)) walkFields(f.fields, mod);
      }
    };

    for (const mod of modules) {
      const cfg: any = mod.config || {};
      if (mod.type === 'PAGE') {
        const widgets = Array.isArray(cfg.widgets) ? cfg.widgets : [];
        for (const w of widgets) {
          if (w?.type === 'global-metric' && w.properties?.metricConfig?.kpiId) {
            addUsage(resolveKpiId(w.properties.metricConfig.kpiId), {
              surface: 'page_widget',
              entityId: mod.id,
              entityName: mod.name,
              route: `/page/${mod.id}`,
              locationLabel: w.title || 'Metric Widget'
            });
          } else if (w?.type === 'global-metric-strip' && Array.isArray(w.properties?.metrics)) {
            for (const m of w.properties.metrics) {
              if (m?.kpiId) {
                addUsage(resolveKpiId(m.kpiId), {
                  surface: 'page_widget',
                  entityId: mod.id,
                  entityName: mod.name,
                  route: `/page/${mod.id}`,
                  locationLabel: w.title || 'Metric Strip'
                });
              }
            }
          }
        }
      } else {
        walkFields(cfg.fields || [], mod);
        if (Array.isArray(cfg.sections)) {
          for (const sec of cfg.sections) walkFields(sec?.fields || [], mod);
        }
        if (Array.isArray(cfg.headerMetrics)) {
          for (const hm of cfg.headerMetrics) {
            if (hm?.kpiId) {
              addUsage(resolveKpiId(hm.kpiId), {
                surface: 'module_ribbon',
                entityId: mod.id,
                entityName: mod.name,
                route: `/module/${mod.id}`,
                locationLabel: 'List Header Ribbon'
              });
            }
          }
        }
        if (Array.isArray(cfg.recordHeaderMetrics)) {
          for (const rm of cfg.recordHeaderMetrics) {
            if (rm?.kpiId) {
              addUsage(resolveKpiId(rm.kpiId), {
                surface: 'record_header',
                entityId: mod.id,
                entityName: mod.name,
                route: `/module/${mod.id}`,
                locationLabel: 'Record Header Strip'
              });
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[KpiAPI] Usage scan modules warning:', err);
  }

  // Scan saved reports
  try {
    const reports = await (globalPrisma as any).report?.findMany?.({
      where: { tenantId },
      select: { id: true, name: true, config: true }
    }) || [];
    for (const r of reports) {
      const kpiMetrics = r.config?.headerMetrics || r.config?.kpiMetrics || [];
      if (Array.isArray(kpiMetrics)) {
        for (const m of kpiMetrics) {
          const id = typeof m === 'string' ? m : m?.kpiId;
          if (id) {
            addUsage(resolveKpiId(id), {
              surface: 'report',
              entityId: r.id,
              entityName: r.name || 'Report',
              route: `/reports/${r.id}`,
              locationLabel: 'Report KPI Row'
            });
          }
        }
      }
      const reportWidgets = Array.isArray(r.config?.widgets) ? r.config.widgets : [];
      for (const w of reportWidgets) {
        if (w?.type === 'global_metric' && w.properties?.metricConfig?.kpiId) {
          addUsage(resolveKpiId(w.properties.metricConfig.kpiId), {
            surface: 'report',
            entityId: r.id,
            entityName: r.name || 'Report',
            route: `/reports/${r.id}`,
            locationLabel: w.title || 'Global Metric Widget'
          });
        }
      }
    }
  } catch { /* optional model */ }

  // Scan Sites / External Portals
  try {
    const sites = await (globalPrisma as any).site?.findMany?.({
      where: { tenantId },
      select: { id: true, name: true, config: true }
    }) || [];
    for (const s of sites) {
      const pages = Array.isArray(s.config?.pages) ? s.config.pages : [];
      for (const p of pages) {
        const widgets = Array.isArray(p?.widgets) ? p.widgets : [];
        for (const w of widgets) {
          if (w?.type === 'global_metric' && (w.metricConfig?.kpiId || w.kpiId)) {
            addUsage(resolveKpiId(w.metricConfig?.kpiId || w.kpiId), {
              surface: 'site_portal',
              entityId: s.id,
              entityName: s.name || 'Site',
              route: `/workspace/settings/sites/${s.id}`,
              locationLabel: p.title || 'Portal Page'
            });
          }
        }
      }
    }
  } catch { /* optional model */ }

  // Scan Queues
  try {
    const queues = await (globalPrisma as any).queue?.findMany?.({
      where: { tenantId },
      select: { id: true, name: true, queueConfig: true }
    }) || [];
    for (const q of queues) {
      const hm = q.queueConfig?.headerMetrics;
      if (Array.isArray(hm)) {
        for (const m of hm) {
          if (m?.kpiId) {
            addUsage(resolveKpiId(m.kpiId), {
              surface: 'queue_ribbon',
              entityId: q.id,
              entityName: q.name || 'Work Queue',
              route: `/workspace/settings/platform-modules/queues-management`,
              locationLabel: 'Queue KPI Ribbon'
            });
          }
        }
      }
    }
  } catch { /* optional model */ }

  // Scan Automations subscribed to KPI_THRESHOLD_BREACH
  try {
    const automations = await globalPrisma.automation.findMany({
      where: { tenantId },
      select: { id: true, name: true, triggers: true }
    });
    for (const a of automations) {
      const triggers = Array.isArray(a.triggers) ? (a.triggers as any[]) : [];
      for (const t of triggers) {
        if (t?.type === 'KPI_THRESHOLD_BREACH' && (t.kpiId || t.config?.kpiId)) {
          addUsage(resolveKpiId(t.kpiId || t.config?.kpiId), {
            surface: 'automation',
            entityId: a.id,
            entityName: a.name || 'Automation',
            route: `/workspace/settings/automations`,
            locationLabel: 'Threshold Breach Trigger'
          });
        }
      }
    }
  } catch { /* optional */ }

  return usageMap;
}

// Helper: Format values based on format type & options
export function formatKpiValue(value: number, format: string, options?: any): string {
  if (isNaN(value) || value === null || value === undefined) return '0';

  const precision = options?.decimalPrecision ?? (Number.isInteger(value) ? 0 : 2);
  const prefix = options?.prefix || '';
  const suffix = options?.suffix || '';
  const currencyCode = options?.currencyCode || 'USD';
  const isCompact = options?.compactNotation || false;

  let formattedNum = '';

  if (isCompact && Math.abs(value) >= 1000) {
    if (Math.abs(value) >= 1_000_000) {
      formattedNum = (value / 1_000_000).toFixed(1) + 'M';
    } else {
      formattedNum = (value / 1_000).toFixed(1) + 'K';
    }
  } else if (options?.useGrouping !== false) {
    formattedNum = value.toLocaleString('en-US', {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision
    });
  } else {
    formattedNum = value.toFixed(precision);
  }

  switch (format) {
    case 'currency': {
      const symbol = currencyCode === 'AUD' ? 'A$' : currencyCode === 'EUR' ? '€' : currencyCode === 'GBP' ? '£' : '$';
      return `${prefix}${symbol}${formattedNum}${suffix}`;
    }
    case 'percentage':
      return `${prefix}${formattedNum}%${suffix}`;
    case 'duration':
      if (value < 60) return `${Math.round(value)}s`;
      if (value < 3600) return `${Math.round(value / 60)}m`;
      return `${(value / 3600).toFixed(1)}h`;
    case 'bytes':
      if (value < 1024) return `${value} B`;
      if (value < 1048576) return `${(value / 1024).toFixed(1)} KB`;
      return `${(value / 1048576).toFixed(1)} MB`;
    default:
      return `${prefix}${formattedNum}${suffix}`;
  }
}

// Helper: Determine status color and label from thresholds
function evaluateThresholds(
  value: number,
  thresholds: any[],
  trendDirection: string = 'higher_is_better',
  targetValue?: number | null
): { statusColor: string; statusLabel: string } {
  if (Array.isArray(thresholds) && thresholds.length > 0) {
    for (const rule of thresholds) {
      const target = Number(rule.value);
      let matches = false;
      switch (rule.condition) {
        case 'gt': matches = value > target; break;
        case 'gte': matches = value >= target; break;
        case 'lt': matches = value < target; break;
        case 'lte': matches = value <= target; break;
        case 'eq': matches = Math.abs(value - target) < 0.0001; break;
      }
      if (matches) {
        return {
          statusColor: rule.color || 'blue',
          statusLabel: rule.label || (rule.color === 'emerald' ? 'On Track' : rule.color === 'rose' ? 'Critical' : 'Warning')
        };
      }
    }
  }

  if (targetValue && targetValue > 0) {
    const progress = (value / targetValue) * 100;
    if (trendDirection === 'higher_is_better') {
      if (progress >= 100) return { statusColor: 'emerald', statusLabel: 'Goal Met' };
      if (progress >= 75) return { statusColor: 'blue', statusLabel: 'On Track' };
      if (progress >= 50) return { statusColor: 'amber', statusLabel: 'Behind' };
      return { statusColor: 'rose', statusLabel: 'At Risk' };
    } else if (trendDirection === 'lower_is_better') {
      if (value <= targetValue) return { statusColor: 'emerald', statusLabel: 'Optimal' };
      if (value <= targetValue * 1.25) return { statusColor: 'amber', statusLabel: 'Approaching Limit' };
      return { statusColor: 'rose', statusLabel: 'Exceeded Limit' };
    }
  }

  return { statusColor: 'zinc', statusLabel: 'Active' };
}

function matchesSingleFilter(rawVal: any, f: any): boolean {
  const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
  const targetStr = f.value === null || f.value === undefined ? '' : String(f.value);
  switch (f.operator) {
    case 'equals':
      return strVal.toLowerCase() === targetStr.toLowerCase();
    case 'not_equals':
      return strVal.toLowerCase() !== targetStr.toLowerCase();
    case 'contains':
      return strVal.toLowerCase().includes(targetStr.toLowerCase());
    case 'in': {
      const list = Array.isArray(f.value)
        ? f.value.map((v: any) => String(v).trim().toLowerCase())
        : targetStr.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
      return list.includes(strVal.toLowerCase());
    }
    case 'greater_than':
      return !isNaN(Number(rawVal)) && Number(rawVal) > Number(f.value);
    case 'less_than':
      return !isNaN(Number(rawVal)) && Number(rawVal) < Number(f.value);
    case 'is_empty':
      return rawVal === null || rawVal === undefined || strVal.trim() === '';
    case 'is_not_empty':
      return rawVal !== null && rawVal !== undefined && strVal.trim() !== '';
    default:
      return true;
  }
}

function applyRecordFilters(
  items: any[],
  baseFilters: any[],
  contextFilters: any[],
  filterLogic: 'AND' | 'OR',
  getFieldVal: (item: any, fieldId: string) => any
): any[] {
  return items.filter((item) => {
    // Context filters always apply as AND
    for (const cf of contextFilters) {
      if (!matchesSingleFilter(getFieldVal(item, cf.fieldId), cf)) return false;
    }
    if (baseFilters.length === 0) return true;
    if (filterLogic === 'OR') {
      return baseFilters.some((f) => matchesSingleFilter(getFieldVal(item, f.fieldId), f));
    }
    return baseFilters.every((f) => matchesSingleFilter(getFieldVal(item, f.fieldId), f));
  });
}

function getDateRange(timeHorizon: string, now: Date) {
  let currentRangeStart = new Date(0);
  let previousRangeStart = new Date(0);
  let previousRangeEnd = new Date(0);

  if (timeHorizon === 'today') {
    currentRangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    previousRangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    previousRangeEnd = new Date(currentRangeStart);
  } else if (timeHorizon === 'this_week') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    currentRangeStart = new Date(now.getFullYear(), now.getMonth(), diff);
    previousRangeStart = new Date(currentRangeStart.getTime() - 7 * 86400000);
    previousRangeEnd = new Date(currentRangeStart);
  } else if (timeHorizon === 'mtd') {
    currentRangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
    previousRangeStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    previousRangeEnd = new Date(currentRangeStart);
  } else if (timeHorizon === 'qtd') {
    const quarterMonth = Math.floor(now.getMonth() / 3) * 3;
    currentRangeStart = new Date(now.getFullYear(), quarterMonth, 1);
    previousRangeStart = new Date(now.getFullYear(), quarterMonth - 3, 1);
    previousRangeEnd = new Date(currentRangeStart);
  } else if (timeHorizon === 'ytd') {
    currentRangeStart = new Date(now.getFullYear(), 0, 1);
    previousRangeStart = new Date(now.getFullYear() - 1, 0, 1);
    previousRangeEnd = new Date(currentRangeStart);
  } else if (timeHorizon === 'trailing_30d') {
    currentRangeStart = new Date(now.getTime() - 30 * 86400000);
    previousRangeStart = new Date(now.getTime() - 60 * 86400000);
    previousRangeEnd = new Date(currentRangeStart);
  }
  return { currentRangeStart, previousRangeStart, previousRangeEnd };
}

function buildContextFilters(context?: any): any[] {
  const contextFilters: any[] = Array.isArray(context?.extraFilters) ? [...context.extraFilters] : [];
  if (context?.recordId) {
    const linkField = context.linkFieldId || 'parentId';
    contextFilters.push({ id: '__ctx_record', fieldId: linkField, operator: 'equals', value: context.recordId });
  }
  if (context?.userId) {
    const userField = context.linkFieldId || 'assignedTo';
    contextFilters.push({ id: '__ctx_user', fieldId: userField, operator: 'equals', value: context.userId });
  }
  if (context?.portalAccountId) {
    const portalField = context.linkFieldId || 'accountId';
    contextFilters.push({ id: '__ctx_portal', fieldId: portalField, operator: 'equals', value: context.portalAccountId });
  }
  return contextFilters;
}

const SAFE_JSON_KEY_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function buildSqlFilterClauses(
  filters: any[],
  params: any[]
): { clauses: string[]; supported: boolean } {
  const clauses: string[] = [];
  for (const f of filters) {
    const fieldId = String(f?.fieldId || '');
    if (!SAFE_JSON_KEY_RE.test(fieldId)) return { clauses: [], supported: false };
    const colExpr = fieldId === 'status'
      ? `COALESCE(data->>'status', status, '')`
      : `COALESCE(data->>'${fieldId}', '')`;
    switch (f.operator) {
      case 'equals':
        params.push(String(f.value ?? '').toLowerCase());
        clauses.push(`LOWER(${colExpr}) = $${params.length}`);
        break;
      case 'not_equals':
        params.push(String(f.value ?? '').toLowerCase());
        clauses.push(`LOWER(${colExpr}) <> $${params.length}`);
        break;
      case 'contains':
        params.push(`%${String(f.value ?? '').toLowerCase()}%`);
        clauses.push(`LOWER(${colExpr}) LIKE $${params.length}`);
        break;
      case 'is_empty':
        clauses.push(`TRIM(${colExpr}) = ''`);
        break;
      case 'is_not_empty':
        clauses.push(`TRIM(${colExpr}) <> ''`);
        break;
      case 'greater_than':
        if (isNaN(Number(f.value))) return { clauses: [], supported: false };
        params.push(Number(f.value));
        clauses.push(`NULLIF(regexp_replace(${colExpr}, '[^0-9.-]', '', 'g'), '')::numeric > $${params.length}`);
        break;
      case 'less_than':
        if (isNaN(Number(f.value))) return { clauses: [], supported: false };
        params.push(Number(f.value));
        clauses.push(`NULLIF(regexp_replace(${colExpr}, '[^0-9.-]', '', 'g'), '')::numeric < $${params.length}`);
        break;
      default:
        return { clauses: [], supported: false };
    }
  }
  return { clauses, supported: true };
}

/**
 * High-scale PostgreSQL JSONB pushdown aggregation for module_record metrics.
 * Scales to 500k+ records without loading rows into Node memory.
 * Falls back cleanly to Prisma when median, OR logic, or custom dateField is used.
 */
async function tryPostgresModuleAggregate(opts: {
  tenantId: string;
  moduleId: string;
  aggregateType: string;
  aggregateField?: string;
  filters: any[];
  filterLogic: 'AND' | 'OR';
  dateField?: string;
  timeHorizon: string;
  currentRangeStart: Date;
  previousRangeStart: Date;
  previousRangeEnd: Date;
}): Promise<{ currentVal: number; previousVal?: number; matchedCount: number; sparklineData: { date: string; value: number }[] } | null> {
  const { tenantId, moduleId, aggregateType, aggregateField, filters, filterLogic, dateField, timeHorizon, currentRangeStart, previousRangeStart, previousRangeEnd } = opts;
  if (filterLogic !== 'AND' || dateField) return null;
  if (!['count', 'sum', 'avg', 'min', 'max'].includes(aggregateType)) return null;
  if (aggregateType !== 'count' && (!aggregateField || !SAFE_JSON_KEY_RE.test(aggregateField))) return null;

  const params: any[] = [tenantId, moduleId];
  const { clauses, supported } = buildSqlFilterClauses(filters, params);
  if (!supported) return null;

  const whereSql = [`tenant_id = $1`, `module_id = $2`, ...clauses].join(' AND ');
  const numExpr = aggregateType === 'count'
    ? '1'
    : `NULLIF(regexp_replace(COALESCE(data->>'${aggregateField}', ''), '[^0-9.-]', '', 'g'), '')::numeric`;

  const aggSql = aggregateType === 'count'
    ? 'COUNT(*)::float'
    : aggregateType === 'sum'
      ? `COALESCE(SUM(${numExpr}), 0)::float`
      : aggregateType === 'avg'
        ? `COALESCE(AVG(${numExpr}), 0)::float`
        : aggregateType === 'min'
          ? `COALESCE(MIN(${numExpr}), 0)::float`
          : `COALESCE(MAX(${numExpr}), 0)::float`;

  try {
    const countRows: any[] = await globalPrisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int AS cnt FROM public.records WHERE ${whereSql}`,
      ...params
    );
    const matchedCount = Number(countRows?.[0]?.cnt || 0);

    let currentVal = 0;
    let previousVal: number | undefined = undefined;

    if (timeHorizon === 'all_time') {
      const res: any[] = await globalPrisma.$queryRawUnsafe(
        `SELECT ${aggSql} AS val FROM public.records WHERE ${whereSql}`,
        ...params
      );
      currentVal = Number(res?.[0]?.val || 0);
    } else {
      const pCur = [...params, currentRangeStart];
      const curRes: any[] = await globalPrisma.$queryRawUnsafe(
        `SELECT ${aggSql} AS val FROM public.records WHERE ${whereSql} AND created_at >= $${pCur.length}`,
        ...pCur
      );
      currentVal = Number(curRes?.[0]?.val || 0);

      const pPrev = [...params, previousRangeStart, previousRangeEnd];
      const prevRes: any[] = await globalPrisma.$queryRawUnsafe(
        `SELECT ${aggSql} AS val FROM public.records WHERE ${whereSql} AND created_at >= $${pPrev.length - 1} AND created_at < $${pPrev.length}`,
        ...pPrev
      );
      previousVal = Number(prevRes?.[0]?.val || 0);
    }

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const pSpark = [...params, sevenDaysAgo];
    const sparkRows: any[] = await globalPrisma.$queryRawUnsafe(
      `SELECT TO_CHAR(DATE_TRUNC('day', created_at), 'MM-DD') AS day, ${aggSql} AS val
       FROM public.records
       WHERE ${whereSql} AND created_at >= $${pSpark.length}
       GROUP BY 1 ORDER BY 1 ASC`,
      ...pSpark
    );
    const byDay = new Map<string, number>();
    for (const r of sparkRows || []) byDay.set(String(r.day), Number(r.val || 0));
    const sparklineData: { date: string; value: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.toISOString().slice(5, 10);
      sparklineData.push({ date: key, value: byDay.get(key) ?? 0 });
    }

    return {
      currentVal: aggregateType === 'avg' ? Number(currentVal.toFixed(2)) : currentVal,
      previousVal: previousVal !== undefined ? (aggregateType === 'avg' ? Number(previousVal.toFixed(2)) : previousVal) : undefined,
      matchedCount,
      sparklineData
    };
  } catch (err) {
    console.warn('[KPI SQL Pushdown] Falling back to Prisma:', err);
    return null;
  }
}

function computePaceProjection(
  currentVal: number,
  resolvedTarget: number | null | undefined,
  timeHorizon: string,
  aggregateType: string,
  format: string,
  formatOptions: any,
  now: Date
) {
  if (!resolvedTarget || resolvedTarget <= 0) return undefined;
  if (!['this_week', 'mtd', 'qtd', 'ytd'].includes(timeHorizon)) return undefined;
  if (!['count', 'sum', 'formula'].includes(aggregateType)) return undefined;

  let start = new Date(now);
  let end = new Date(now);
  if (timeHorizon === 'this_week') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    start = new Date(now.getFullYear(), now.getMonth(), diff);
    end = new Date(start.getTime() + 7 * 86400000);
  } else if (timeHorizon === 'mtd') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  } else if (timeHorizon === 'qtd') {
    const qm = Math.floor(now.getMonth() / 3) * 3;
    start = new Date(now.getFullYear(), qm, 1);
    end = new Date(now.getFullYear(), qm + 3, 1);
  } else if (timeHorizon === 'ytd') {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear() + 1, 0, 1);
  }

  const totalMs = end.getTime() - start.getTime();
  const elapsedMs = now.getTime() - start.getTime();
  const elapsedFraction = totalMs > 0 ? elapsedMs / totalMs : 0;
  if (elapsedFraction < 0.05 || elapsedFraction > 0.98) return undefined;

  const projectedValue = Number((currentVal / elapsedFraction).toFixed(2));
  const projectedTargetPercent = Number(((projectedValue / resolvedTarget) * 100).toFixed(1));
  const projectedFormatted = formatKpiValue(projectedValue, format, formatOptions);
  const paceStatus: 'on_pace' | 'slightly_behind' | 'off_pace' =
    projectedTargetPercent >= 100 ? 'on_pace' : projectedTargetPercent >= 85 ? 'slightly_behind' : 'off_pace';

  return {
    projectedValue,
    projectedFormatted,
    projectedTargetPercent,
    paceStatus,
    label: `Pace: ${projectedFormatted} (${projectedTargetPercent}% of goal)`
  };
}

function computeAnomalyFlag(currentVal: number, series: Array<{ date: string; value: number }>) {
  if (!Array.isArray(series) || series.length < 4) return undefined;
  const baseline = series.slice(-14, -1).map((p) => Number(p.value)).filter((n) => !isNaN(n));
  if (baseline.length < 3) return undefined;
  const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;
  const variance = baseline.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / baseline.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev < 0.0001) return undefined;
  const zScore = (currentVal - mean) / stdDev;
  if (Math.abs(zScore) < 2.0) return undefined;
  const direction: 'spike' | 'drop' = zScore > 0 ? 'spike' : 'drop';
  return {
    direction,
    zScore: Number(zScore.toFixed(2)),
    baselineMean: Number(mean.toFixed(2)),
    label: direction === 'spike' ? `Spike (+${zScore.toFixed(1)}σ)` : `Drop (${zScore.toFixed(1)}σ)`
  };
}

function computeAggregateFromValues(values: number[], aggregateType: string, itemCount: number): number {
  if (itemCount === 0) return 0;
  if (aggregateType === 'count') return itemCount;
  if (values.length === 0) return 0;
  if (aggregateType === 'sum') return values.reduce((acc, v) => acc + v, 0);
  if (aggregateType === 'avg') return Number((values.reduce((acc, v) => acc + v, 0) / values.length).toFixed(2));
  if (aggregateType === 'min') return Math.min(...values);
  if (aggregateType === 'max') return Math.max(...values);
  if (aggregateType === 'median') {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return itemCount;
}

// Core evaluation function (zero fabricated fallback numbers; supports dynamic targets & real user context)
export async function executeKpiEvaluation(
  tenantId: string,
  kpi: any,
  context?: any,
  visitedIds: Set<string> = new Set(),
  requestingUser?: { uid: string; roleId?: string; isSuperAdmin?: boolean }
): Promise<any> {
  const { sourceType, sourceConfig, format, formatOptions, trendDirection, thresholds } = kpi;
  const timeHorizon = context?.timeHorizonOverride || kpi.timeHorizon || 'all_time';
  const now = new Date();
  const contextFilters = buildContextFilters(context);
  const filterLogic: 'AND' | 'OR' = sourceConfig?.filterLogic === 'OR' ? 'OR' : 'AND';

  let currentVal = 0;
  let previousVal: number | undefined = undefined;
  let matchedCount = 0;
  let evaluationWarning: string | undefined = undefined;
  const sparklineData: { date: string; value: number }[] = [];

  const { currentRangeStart, previousRangeStart, previousRangeEnd } = getDateRange(timeHorizon, now);

  if (sourceType === 'module_record' && sourceConfig) {
    const { moduleId, moduleSlug, aggregateType = 'count', aggregateField, dateField, filters: baseFilters = [] } = sourceConfig;

    const targetModule = (moduleId || moduleSlug)
      ? await globalPrisma.module.findFirst({
          where: {
            tenantId,
            OR: [
              ...(moduleId ? [{ id: moduleId }] : []),
              ...(moduleSlug ? [{ name: moduleSlug }] : [])
            ]
          }
        })
      : null;

    if (!targetModule) {
      evaluationWarning = 'Select a valid Target Module to calculate this metric.';
    } else {
      const combinedFilters = [...(Array.isArray(baseFilters) ? baseFilters : []), ...contextFilters];
      const pushdown = await tryPostgresModuleAggregate({
        tenantId,
        moduleId: targetModule.id,
        aggregateType,
        aggregateField,
        filters: combinedFilters,
        filterLogic,
        dateField,
        timeHorizon,
        currentRangeStart,
        previousRangeStart,
        previousRangeEnd
      });

      if (pushdown) {
        currentVal = pushdown.currentVal;
        previousVal = pushdown.previousVal;
        matchedCount = pushdown.matchedCount;
        sparklineData.push(...pushdown.sparklineData);
      } else {
        const records = await (globalPrisma as any).record?.findMany({
          where: { tenantId, moduleId: targetModule.id },
          take: 10000
        }) || [];

        const getRecField = (rec: any, fieldId: string) => {
          const data = rec.data || {};
          return data[fieldId] !== undefined ? data[fieldId] : rec[fieldId];
        };

        const getRecDate = (rec: any): Date => {
          if (dateField) {
            const raw = getRecField(rec, dateField);
            if (raw) {
              const parsed = new Date(raw);
              if (!isNaN(parsed.getTime())) return parsed;
            }
          }
          return new Date(rec.createdAt || now);
        };

        const computeRecAgg = (items: any[]) => {
          if (aggregateType === 'count') return items.length;
          const vals = items
            .map((i) => {
              const raw = getRecField(i, aggregateField);
              const num = Number(raw);
              return raw === null || raw === undefined || raw === '' || isNaN(num) ? null : num;
            })
            .filter((v): v is number => v !== null);
          return computeAggregateFromValues(vals, aggregateType, items.length);
        };

        const matchedRecords = applyRecordFilters(
          records,
          Array.isArray(baseFilters) ? baseFilters : [],
          contextFilters,
          filterLogic,
          getRecField
        );
        matchedCount = matchedRecords.length;

        if (timeHorizon === 'all_time') {
          currentVal = computeRecAgg(matchedRecords);
        } else {
          const currentPeriodItems = matchedRecords.filter((r) => getRecDate(r) >= currentRangeStart);
          const previousPeriodItems = matchedRecords.filter((r) => {
            const dt = getRecDate(r);
            return dt >= previousRangeStart && dt < previousRangeEnd;
          });
          currentVal = computeRecAgg(currentPeriodItems);
          previousVal = computeRecAgg(previousPeriodItems);
        }

        for (let i = 6; i >= 0; i--) {
          const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
          const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
          const dayRecords = matchedRecords.filter((r) => {
            const dt = getRecDate(r);
            return dt >= dayDate && dt < nextDay;
          });
          sparklineData.push({
            date: dayDate.toISOString().slice(5, 10),
            value: computeRecAgg(dayRecords)
          });
        }
      }
    }
  } else if (sourceType === 'service_desk') {
    const { aggregateType = 'count', aggregateField = 'csatScore', dateField, filters: baseFilters = [] } = sourceConfig || {};
    const sessions = await (globalPrisma as any).serviceDeskSession?.findMany({
      where: { tenantId },
      take: 10000
    }) || [];

    const getSessField = (s: any, fieldId: string) => s[fieldId];
    const getSessDate = (s: any): Date => {
      if (dateField && s[dateField]) {
        const parsed = new Date(s[dateField]);
        if (!isNaN(parsed.getTime())) return parsed;
      }
      return new Date(s.wrappedUpAt || s.createdAt || now);
    };

    const computeSessAgg = (items: any[]) => {
      if (aggregateType === 'count') return items.length;
      const vals = items
        .map((i) => {
          if (aggregateField === 'firstContactResolution') return i.firstContactResolution ? 100 : 0;
          const n = Number(i[aggregateField]);
          return isNaN(n) ? null : n;
        })
        .filter((v): v is number => v !== null);
      return computeAggregateFromValues(vals, aggregateType, items.length);
    };

    const matchedSessions = applyRecordFilters(
      sessions,
      Array.isArray(baseFilters) ? baseFilters : [],
      contextFilters,
      filterLogic,
      getSessField
    );
    matchedCount = matchedSessions.length;

    if (timeHorizon === 'all_time') {
      currentVal = computeSessAgg(matchedSessions);
    } else {
      const currentPeriodItems = matchedSessions.filter((r) => getSessDate(r) >= currentRangeStart);
      const previousPeriodItems = matchedSessions.filter((r) => {
        const dt = getSessDate(r);
        return dt >= previousRangeStart && dt < previousRangeEnd;
      });
      currentVal = computeSessAgg(currentPeriodItems);
      previousVal = computeSessAgg(previousPeriodItems);
    }

    for (let i = 6; i >= 0; i--) {
      const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
      const daySessions = matchedSessions.filter((r) => {
        const dt = getSessDate(r);
        return dt >= dayDate && dt < nextDay;
      });
      sparklineData.push({
        date: dayDate.toISOString().slice(5, 10),
        value: computeSessAgg(daySessions)
      });
    }
  } else if (sourceType === 'saved_query') {
    if (!sourceConfig?.savedQueryId) {
      evaluationWarning = 'Select a published Saved Query to calculate this metric.';
    } else {
      try {
        const effectiveUser = requestingUser || { uid: 'kpi-system', roleId: 'member', isSuperAdmin: false };
        const scopedDb = getScopedPrisma(tenantId, effectiveUser.uid, Boolean(effectiveUser.isSuperAdmin));
        const exec = await executeSavedQuery({
          db: scopedDb,
          tenantId,
          user: effectiveUser,
          queryIdOrSlug: String(sourceConfig.savedQueryId),
          runtimeParams: sourceConfig.parameters && typeof sourceConfig.parameters === 'object' ? sourceConfig.parameters : {},
          maxRows: 500,
        });
        const rows = exec.rows || [];
        matchedCount = rows.length;
        if (rows.length > 0) {
          const valueCol = sourceConfig.valueColumn || sourceConfig.aggregateField;
          const firstRow = rows[0];
          if (valueCol && firstRow[valueCol] !== undefined) {
            currentVal = Number(firstRow[valueCol]) || 0;
          } else {
            const firstNumericKey = Object.keys(firstRow).find(
              (k) => typeof firstRow[k] === 'number' || (typeof firstRow[k] === 'string' && firstRow[k].trim() !== '' && !Number.isNaN(Number(firstRow[k])))
            );
            currentVal = firstNumericKey ? Number(firstRow[firstNumericKey]) || 0 : rows.length;
          }
          const prevCol = sourceConfig.comparisonValueColumn || sourceConfig.previousValueColumn;
          if (prevCol && firstRow[prevCol] !== undefined) {
            previousVal = Number(firstRow[prevCol]) || 0;
          } else if (rows.length > 1 && valueCol && rows[1][valueCol] !== undefined) {
            previousVal = Number(rows[1][valueCol]) || 0;
          }
        }
      } catch (err: any) {
        console.warn('[KPI Evaluator] Failed to execute saved_query:', err);
        evaluationWarning = err?.message || 'Failed to execute Saved Query.';
      }
    }
  } else if (sourceType === 'formula') {
    const expr = String(sourceConfig?.formulaExpression || kpi.formula || '').trim();
    const selfKey = kpi.id || kpi.slug || 'draft';
    if (!expr) {
      evaluationWarning = 'Enter a formula expression referencing one or more metrics.';
    } else if (visitedIds.has(selfKey)) {
      evaluationWarning = 'Circular metric formula dependency detected.';
    } else {
      const nextVisited = new Set(visitedIds);
      nextVisited.add(selfKey);
      const identifiers = Array.from(new Set((expr.match(/[a-zA-Z_][a-zA-Z0-9_-]*/g) || [])));
      const depKpis = identifiers.length > 0
        ? await globalPrisma.kpiDefinition.findMany({
            where: {
              tenantId,
              OR: [{ slug: { in: identifiers } }, { id: { in: identifiers } }]
            }
          })
        : [];
      const currentVars: Record<string, number> = {};
      const prevVars: Record<string, number> = {};
      let hasPrev = false;
      await Promise.all(
        depKpis.map(async (dep) => {
          if (nextVisited.has(dep.id) || nextVisited.has(dep.slug)) return;
          const depRes = await executeKpiEvaluation(tenantId, dep, context, nextVisited, requestingUser);
          currentVars[dep.slug] = Number(depRes.value) || 0;
          currentVars[dep.id] = Number(depRes.value) || 0;
          if (depRes.previousValue !== undefined) {
            hasPrev = true;
            prevVars[dep.slug] = Number(depRes.previousValue) || 0;
            prevVars[dep.id] = Number(depRes.previousValue) || 0;
          } else {
            prevVars[dep.slug] = Number(depRes.value) || 0;
            prevVars[dep.id] = Number(depRes.value) || 0;
          }
        })
      );
      currentVal = evaluateSafeFormula(expr, currentVars);
      if (hasPrev) previousVal = evaluateSafeFormula(expr, prevVars);
      matchedCount = depKpis.length;
    }
  } else {
    evaluationWarning = 'Metric data source is not configured.';
  }

  // Resolve Dynamic Targets if configured
  let resolvedTarget: number | null | undefined = kpi.targetValue;
  const targetCfg = kpi.targetConfig;
  if (targetCfg && typeof targetCfg === 'object') {
    if (targetCfg.type === 'dynamic_kpi' && targetCfg.dynamicKpiId) {
      const selfKey = kpi.id || kpi.slug || 'draft';
      if (!visitedIds.has(targetCfg.dynamicKpiId) && targetCfg.dynamicKpiId !== selfKey) {
        const targetKpi = await globalPrisma.kpiDefinition.findFirst({
          where: { tenantId, OR: [{ id: targetCfg.dynamicKpiId }, { slug: targetCfg.dynamicKpiId }] }
        });
        if (targetKpi) {
          const nextVisited = new Set(visitedIds);
          nextVisited.add(selfKey);
          const tRes = await executeKpiEvaluation(tenantId, targetKpi, context, nextVisited, requestingUser);
          const pct = typeof targetCfg.targetPercent === 'number' ? targetCfg.targetPercent / 100 : 1;
          resolvedTarget = Number(((Number(tRes.value) || 0) * pct).toFixed(2));
        }
      }
    } else if (targetCfg.type === 'monthly_budget' && Array.isArray(targetCfg.monthlyTargets)) {
      const mVal = Number(targetCfg.monthlyTargets[now.getMonth()]);
      if (!isNaN(mVal) && mVal > 0) resolvedTarget = mVal;
    }
  }

  // Prefer persisted historical snapshots for sparkline if live sparkline is empty
  const savedHistory = Array.isArray(formatOptions?.snapshotHistory) ? formatOptions.snapshotHistory : [];
  if (sparklineData.length === 0 && savedHistory.length > 0) {
    sparklineData.push(...savedHistory.slice(-14));
  }
  // If all_time has no period comparison, compare against previous historical snapshot if available
  if (previousVal === undefined && savedHistory.length >= 2) {
    previousVal = Number(savedHistory[savedHistory.length - 2].value);
  }

  let changePercent: number | undefined = undefined;
  let trend: 'up' | 'down' | 'neutral' = 'neutral';
  if (previousVal !== undefined && previousVal > 0) {
    changePercent = Number((((currentVal - previousVal) / previousVal) * 100).toFixed(1));
    if (changePercent > 0.1) trend = 'up';
    else if (changePercent < -0.1) trend = 'down';
  }

  const targetProgressPercent = resolvedTarget && resolvedTarget > 0
    ? Number(((currentVal / resolvedTarget) * 100).toFixed(1))
    : undefined;

  const { statusColor, statusLabel } = evaluateThresholds(currentVal, thresholds, trendDirection, resolvedTarget);
  const effectiveAggType = sourceType === 'formula' ? 'formula' : (sourceConfig?.aggregateType || 'count');
  const paceProjection = evaluationWarning
    ? undefined
    : computePaceProjection(currentVal, resolvedTarget, timeHorizon, effectiveAggType, format, formatOptions, now);
  const anomalySeries = savedHistory.length >= 4 ? savedHistory : sparklineData;
  const anomaly = evaluationWarning ? undefined : computeAnomalyFlag(currentVal, anomalySeries);

  return {
    kpiId: kpi.id || 'preview',
    value: currentVal,
    formattedValue: formatKpiValue(currentVal, format, formatOptions),
    previousValue: previousVal,
    changePercent,
    trend,
    targetValue: resolvedTarget || undefined,
    targetProgressPercent,
    statusColor: evaluationWarning ? 'zinc' : statusColor,
    statusLabel: evaluationWarning ? 'Needs Setup' : statusLabel,
    sparklineData,
    matchedRecordCount: matchedCount,
    drillDownFilters: sourceConfig?.filters || [],
    ...(paceProjection ? { paceProjection } : {}),
    ...(anomaly ? { anomaly } : {}),
    ...(evaluationWarning ? { warning: evaluationWarning } : {}),
    evaluatedAt: new Date().toISOString()
  };
}

/**
 * Reusable threshold breach evaluation engine (shared by POST /check-thresholds and Scheduler).
 */
export async function evaluateKpiThresholdBreaches(tenantId: string, cooldownMinutes: number = 60) {
  const cooldownMs = cooldownMinutes * 60_000;
  const activeKpis = await globalPrisma.kpiDefinition.findMany({
    where: { tenantId, status: 'ACTIVE' }
  });

  const breaches: Array<{
    kpiId: string;
    name: string;
    slug: string;
    value: number;
    formattedValue: string;
    targetValue?: number;
    statusColor: string;
    statusLabel: string;
    previousState?: string;
  }> = [];

  for (const kpi of activeKpis) {
    if (!Array.isArray(kpi.thresholds) || kpi.thresholds.length === 0) continue;
    const evaluated = await executeKpiEvaluation(tenantId, kpi);
    const fmtOpts: any = (kpi.formatOptions && typeof kpi.formatOptions === 'object') ? { ...kpi.formatOptions } : {};
    const prevState = fmtOpts.lastThresholdState || 'emerald';
    const lastAlertAt = fmtOpts.lastBreachAlertAt ? new Date(fmtOpts.lastBreachAlertAt).getTime() : 0;
    const isAlertBand = evaluated.statusColor === 'rose' || evaluated.statusColor === 'amber';
    const transitioned = isAlertBand && (prevState !== evaluated.statusColor || Date.now() - lastAlertAt > cooldownMs);

    if (transitioned) {
      breaches.push({
        kpiId: kpi.id,
        name: kpi.name,
        slug: kpi.slug,
        value: evaluated.value,
        formattedValue: evaluated.formattedValue,
        targetValue: evaluated.targetValue,
        statusColor: evaluated.statusColor,
        statusLabel: evaluated.statusLabel,
        previousState: prevState
      });
      fmtOpts.lastBreachAlertAt = new Date().toISOString();
    }

    if (fmtOpts.lastThresholdState !== evaluated.statusColor || transitioned) {
      fmtOpts.lastThresholdState = evaluated.statusColor;
      await globalPrisma.kpiDefinition.update({
        where: { id: kpi.id },
        data: { formatOptions: fmtOpts }
      });
    }
  }

  return { checked: activeKpis.length, breachCount: breaches.length, breaches };
}

/**
 * Reusable snapshot recorder (shared by POST /:id/snapshot and daily Scheduler job).
 */
export async function recordKpiSnapshotForTenant(tenantId: string, kpi: any) {
  const evaluated = await executeKpiEvaluation(tenantId, kpi);
  const today = new Date().toISOString().slice(0, 10);
  const fmtOpts: any = (kpi.formatOptions && typeof kpi.formatOptions === 'object') ? { ...kpi.formatOptions } : {};
  const existingHistory: Array<{ date: string; value: number }> = Array.isArray(fmtOpts.snapshotHistory)
    ? [...fmtOpts.snapshotHistory]
    : [];
  const idx = existingHistory.findIndex((p) => p.date === today);
  if (idx >= 0) existingHistory[idx] = { date: today, value: evaluated.value };
  else existingHistory.push({ date: today, value: evaluated.value });

  fmtOpts.snapshotHistory = existingHistory.slice(-365);
  await globalPrisma.kpiDefinition.update({
    where: { id: kpi.id },
    data: { formatOptions: fmtOpts, updatedAt: new Date() }
  });
  invalidateKpiCache(tenantId, kpi.id);
  return { snapshot: { date: today, value: evaluated.value }, historyCount: fmtOpts.snapshotHistory.length };
}

// ============================================================================
// PUBLIC / EXTERNAL EMBED ROUTE (strictly opt-in, explicit tenantId required)
// ============================================================================
publicKpiRouter.get('/:slug', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.query.tenantId ? String(req.query.tenantId) : '');
    if (!tenantId) {
      return res.status(400).json({ error: 'tenantId is required', code: 'BAD_REQUEST' });
    }
    const { slug } = req.params;
    const portalAccountId = req.query.accountId ? String(req.query.accountId) : undefined;

    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ slug }, { id: slug }] }
    });

    if (!kpi) {
      return res.status(404).json({ error: 'Metric not found', code: 'NOT_FOUND' });
    }

    const normalized = normalizeKpiOut(kpi);
    if (kpi.status !== 'ACTIVE') {
      return res.status(410).json({ error: 'Metric is not active', code: 'ARCHIVED' });
    }
    if (!normalized.allowExternalEmbed) {
      return res.status(403).json({ error: 'External embedding is disabled for this metric', code: 'FORBIDDEN' });
    }

    const context = portalAccountId ? { portalAccountId } : undefined;
    const cacheKey = `${tenantId}_${kpi.id}_${buildContextHash(context)}`;
    const cached = evaluationCache.get(cacheKey);
    let result: any;
    if (cached && cached.expiresAt > Date.now()) {
      result = { ...cached.result, cached: true };
    } else {
      result = await executeKpiEvaluation(tenantId, kpi, context);
      const ttl = (kpi.cacheTtlSeconds || 60) * 1000;
      evaluationCache.set(cacheKey, { result, expiresAt: Date.now() + ttl });
    }

    const { drillDownFilters: _df, ...safeResult } = result;
    res.json({ definition: stripPublicKpiDefinition(normalized), result: safeResult });
  } catch (err: any) {
    console.error('[KpiAPI] GET /public/:slug Error:', err);
    res.status(500).json({ error: 'Failed to evaluate public metric' });
  }
});

// ============================================================================
// EXECUTIVE SCORECARDS (persisted in Tenant.workspaceSettings.metricScorecards)
// ============================================================================
router.get('/scorecards', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const settings: any = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? tenant.workspaceSettings
      : {};
    res.json(Array.isArray(settings.metricScorecards) ? settings.metricScorecards : []);
  } catch (err: any) {
    console.error('[KpiAPI] GET /scorecards Error:', err);
    res.status(500).json({ error: 'Failed to load scorecards' });
  }
});

router.post('/scorecards', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const body = req.body || {};
    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ error: 'Scorecard name is required' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const settings: any = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? { ...(tenant.workspaceSettings as any) }
      : {};
    const existing: any[] = Array.isArray(settings.metricScorecards) ? [...settings.metricScorecards] : [];

    const nowIso = new Date().toISOString();
    const scorecardId = body.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const idx = existing.findIndex((s) => s.id === scorecardId);
    const saved = {
      id: scorecardId,
      name: String(body.name).trim(),
      description: String(body.description || ''),
      ownerName: body.ownerName || undefined,
      ownerId: body.ownerId || undefined,
      items: Array.isArray(body.items) ? body.items : [],
      createdAt: idx >= 0 ? existing[idx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (idx >= 0) existing[idx] = saved;
    else existing.unshift(saved);

    settings.metricScorecards = existing;
    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: settings }
    });

    recordAudit(req, idx >= 0 ? 'SCORECARD_UPDATED' : 'SCORECARD_CREATED', 'KPI_SCORECARD', saved.id, {
      name: saved.name,
      itemCount: saved.items.length
    }).catch(() => {});

    res.json(saved);
  } catch (err: any) {
    console.error('[KpiAPI] POST /scorecards Error:', err);
    res.status(500).json({ error: 'Failed to save scorecard' });
  }
});

router.delete('/scorecards/:scorecardId', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { scorecardId } = req.params;

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const settings: any = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? { ...(tenant.workspaceSettings as any) }
      : {};
    const existing: any[] = Array.isArray(settings.metricScorecards) ? settings.metricScorecards : [];
    settings.metricScorecards = existing.filter((s) => s.id !== scorecardId);

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: { workspaceSettings: settings }
    });

    recordAudit(req, 'SCORECARD_DELETED', 'KPI_SCORECARD', scorecardId, { scorecardId }).catch(() => {});

    res.json({ success: true });
  } catch (err: any) {
    console.error('[KpiAPI] DELETE /scorecards/:scorecardId Error:', err);
    res.status(500).json({ error: 'Failed to delete scorecard' });
  }
});

// POST /api/kpis/scorecards/:scorecardId/schedule-digest - Create a scheduled CRON Automation emailing the Scorecard summary
router.post('/scorecards/:scorecardId/schedule-digest', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { scorecardId } = req.params;
    const recipients = String(req.body?.recipients || '').trim();
    const schedule = String(req.body?.schedule || '0 9 * * 1').trim(); // Default: Mondays 9:00 AM
    if (!recipients) {
      return res.status(400).json({ error: 'Recipient email address(es) required' });
    }

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true, name: true }
    });
    const settings: any = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? tenant.workspaceSettings
      : {};
    const scorecards: any[] = Array.isArray(settings.metricScorecards) ? settings.metricScorecards : [];
    const sc = scorecards.find((s) => s.id === scorecardId);
    if (!sc) return res.status(404).json({ error: 'Scorecard not found' });

    const kpiIds = (sc.items || []).map((i: any) => i.kpiId).filter(Boolean);
    const kpis = kpiIds.length > 0
      ? await globalPrisma.kpiDefinition.findMany({ where: { tenantId, id: { in: kpiIds } } })
      : [];
    const kpiById = new Map(kpis.map((k) => [k.id, k]));

    const rowsHtml = (sc.items || [])
      .map((item: any) => {
        const k = kpiById.get(item.kpiId);
        if (!k) return '';
        const latestNote = item.checkIns?.[0]?.note ? ` — <em>${item.checkIns[0].note}</em>` : '';
        return `<li><strong>${k.name}:</strong> {{kpi.${k.slug}.formatted}} (Status: {{kpi.${k.slug}.status}})${latestNote}</li>`;
      })
      .filter(Boolean)
      .join('\n');

    const automation = await globalPrisma.automation.create({
      data: {
        tenantId,
        name: `Scorecard Digest: ${sc.name}`,
        description: `Automated executive metrics digest for "${sc.name}" (${schedule}).`,
        isActive: true,
        triggers: [{ type: 'CRON', schedule }],
        actions: [
          {
            id: `act_digest_${Date.now()}`,
            type: 'SEND_EMAIL',
            config: {
              to: recipients,
              subject: `[${tenant?.name || 'Aurora'}] ${sc.name} — Metrics Digest`,
              body: `<h2>${sc.name}</h2><p>${sc.description || 'Scheduled executive metrics summary.'}</p><ul>${rowsHtml || '<li>No metrics configured.</li>'}</ul>`
            }
          }
        ]
      }
    });

    recordAudit(req, 'SCORECARD_DIGEST_SCHEDULED', 'KPI_SCORECARD', scorecardId, {
      scorecardName: sc.name,
      automationId: automation.id,
      recipients,
      schedule
    }).catch(() => {});

    res.json({ success: true, automationId: automation.id, automationName: automation.name, schedule });
  } catch (err: any) {
    console.error('[KpiAPI] POST /scorecards/:scorecardId/schedule-digest Error:', err);
    res.status(500).json({ error: err.message || 'Failed to schedule digest automation' });
  }
});

// ============================================================================
// CORE METRICS CRUD, EVALUATION, BREAKDOWNS, VERSIONS & ALERTS
// ============================================================================

// GET /api/kpis - List all accessible KPIs for tenant (with real downstream usage counts)
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { workspaceId, category, status } = req.query;

    const whereClause: any = { tenantId };
    if (workspaceId) whereClause.workspaceId = String(workspaceId);
    if (category && category !== 'all') whereClause.category = String(category);
    if (status) whereClause.status = String(status);

    const db = req.db || globalPrisma;
    const [kpis, usageMap] = await Promise.all([
      db.kpiDefinition.findMany({
        where: whereClause,
        orderBy: { updatedAt: 'desc' }
      }),
      scanAllKpiUsages(tenantId)
    ]);

    const accessible: any[] = [];
    for (const k of kpis) {
      if (await canUserAccessKpi(k, req)) {
        accessible.push(normalizeKpiOut(k, (usageMap.get(k.id) || []).length));
      }
    }

    res.json(accessible);
  } catch (err: any) {
    console.error('[KpiAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch metrics' });
  }
});

// GET /api/kpis/tools/manifest - Tool declarations for AI Agents, Digital Twin & MCP
router.get('/tools/manifest', (_req: TenantRequest, res: Response) => {
  res.json({ tools: KPI_AGENT_TOOL_DECLARATIONS });
});

// POST /api/kpis/evaluate-batch - Batched definition fetch + context-scoped evaluation
router.post('/evaluate-batch', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const items: Array<{ key: string; kpiId: string; context?: any; forceRefresh?: boolean }> = Array.isArray(req.body?.items)
      ? req.body.items
      : [];

    if (items.length === 0) {
      return res.json({ definitions: {}, results: {}, errors: {} });
    }

    const uniqueIds = Array.from(new Set(items.map(i => i.kpiId).filter(Boolean)));
    const db = req.db || globalPrisma;
    const kpis = await db.kpiDefinition.findMany({
      where: {
        tenantId,
        OR: [{ id: { in: uniqueIds } }, { slug: { in: uniqueIds } }]
      }
    });

    const byIdOrSlug = new Map<string, any>();
    for (const k of kpis) {
      byIdOrSlug.set(k.id, k);
      byIdOrSlug.set(k.slug, k);
    }

    const reqUser = (req as any).user
      ? { uid: (req as any).user.uid, roleId: (req as any).tenantRole || 'member', isSuperAdmin: Boolean((req as any).user.isSuperAdmin) }
      : undefined;

    const definitions: Record<string, any> = {};
    const results: Record<string, any> = {};
    const errors: Record<string, { code: string; message: string }> = {};

    await Promise.all(
      items.map(async (item) => {
        const kpi = byIdOrSlug.get(item.kpiId);
        if (!kpi) {
          errors[item.key] = { code: 'NOT_FOUND', message: 'Metric no longer exists.' };
          return;
        }
        const normalized = normalizeKpiOut(kpi);
        definitions[item.key] = normalized;

        if (kpi.status === 'ARCHIVED') {
          errors[item.key] = { code: 'ARCHIVED', message: 'This metric has been archived.' };
          return;
        }

        if (!(await canUserAccessKpi(kpi, req))) {
          errors[item.key] = { code: 'FORBIDDEN', message: 'Your role does not have permission to view this metric.' };
          return;
        }

        try {
          const cacheKey = `${tenantId}_${kpi.id}_${buildContextHash(item.context)}`;
          const cached = evaluationCache.get(cacheKey);
          if (!item.forceRefresh && cached && cached.expiresAt > Date.now()) {
            results[item.key] = { ...cached.result, cached: true };
            return;
          }

          const evaluated = await executeKpiEvaluation(tenantId, kpi, item.context, new Set(), reqUser);
          const ttl = (kpi.cacheTtlSeconds || 60) * 1000;
          evaluationCache.set(cacheKey, { result: evaluated, expiresAt: Date.now() + ttl });
          results[item.key] = evaluated;
        } catch (evalErr: any) {
          errors[item.key] = { code: 'EVALUATION_ERROR', message: evalErr?.message || 'Evaluation failed' };
        }
      })
    );

    res.json({ definitions, results, errors });
  } catch (err: any) {
    console.error('[KpiAPI] POST /evaluate-batch Error:', err);
    res.status(500).json({ error: 'Batch metric evaluation failed' });
  }
});

// POST /api/kpis/check-thresholds - Evaluate all ACTIVE KPIs & detect breaches with cooldown
router.post('/check-thresholds', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const cooldownMinutes = Number(req.body?.cooldownMinutes ?? 60);
    const report = await evaluateKpiThresholdBreaches(tenantId, cooldownMinutes);
    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Threshold check failed' });
  }
});

// POST /api/kpis/evaluate - Live preview evaluation for in-builder drafts
router.post('/evaluate', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { context, ...draftKpi } = req.body || {};
    const reqUser = (req as any).user
      ? { uid: (req as any).user.uid, roleId: (req as any).tenantRole || 'member', isSuperAdmin: Boolean((req as any).user.isSuperAdmin) }
      : undefined;

    const result = await executeKpiEvaluation(tenantId, draftKpi, context, new Set(), reqUser);
    res.json(result);
  } catch (err: any) {
    console.error('[KpiAPI] POST /evaluate Error:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate live metric draft' });
  }
});

// GET /api/kpis/:id/usages - Return all surfaces embedding or depending on this Metric
router.get('/:id/usages', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const usageMap = await scanAllKpiUsages(tenantId);
    const usages = usageMap.get(id) || [];
    res.json({ kpiId: id, count: usages.length, usages });
  } catch (err: any) {
    console.error('[KpiAPI] GET /:id/usages Error:', err);
    res.status(500).json({ error: 'Failed to fetch metric usages' });
  }
});

// GET /api/kpis/:id/automations - Return Automations linked to this metric's threshold breaches
router.get('/:id/automations', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] },
      select: { id: true, slug: true }
    });
    if (!kpi) return res.status(404).json({ error: 'Metric not found' });

    const automations = await globalPrisma.automation.findMany({
      where: { tenantId },
      select: { id: true, name: true, description: true, isActive: true, triggers: true, actions: true, updatedAt: true }
    });

    const linked = automations.filter((a) => {
      const triggers = Array.isArray(a.triggers) ? (a.triggers as any[]) : [];
      return triggers.some((t) => {
        if (t?.type !== 'KPI_THRESHOLD_BREACH') return false;
        const target = t.kpiId || t.config?.kpiId;
        return !target || target === kpi.id || target === kpi.slug;
      });
    });

    res.json(linked);
  } catch (err: any) {
    console.error('[KpiAPI] GET /:id/automations Error:', err);
    res.status(500).json({ error: 'Failed to fetch linked automations' });
  }
});

// GET /api/kpis/:id/versions - Return definition version history
router.get('/:id/versions', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'Metric not found' });
    if (!(await canUserAccessKpi(kpi, req))) return res.status(403).json({ error: 'Forbidden' });

    const fmtOpts: any = kpi.formatOptions || {};
    const versions = Array.isArray(fmtOpts.versionHistory) ? fmtOpts.versionHistory : [];
    res.json({ kpiId: kpi.id, versions });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch version history' });
  }
});

// POST /api/kpis/:id/rollback - Restore a previous version of a metric definition
router.post('/:id/rollback', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const targetVersion = Number(req.body?.version);
    const db = req.db || globalPrisma;
    const existing = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!existing) return res.status(404).json({ error: 'Metric not found' });

    const fmtOpts: any = (existing.formatOptions && typeof existing.formatOptions === 'object') ? { ...(existing.formatOptions as any) } : {};
    const history: any[] = Array.isArray(fmtOpts.versionHistory) ? [...fmtOpts.versionHistory] : [];
    const match = history.find((v) => v.version === targetVersion);
    if (!match || !match.snapshot) {
      return res.status(404).json({ error: `Version v${targetVersion} not found` });
    }

    const nextVersionNum = (history[0]?.version || history.length) + 1;
    const userLabel = (req as any).user?.email || (req as any).user?.uid || 'Admin';
    history.unshift({
      version: nextVersionNum,
      savedAt: new Date().toISOString(),
      savedBy: userLabel,
      summary: `Before rollback to v${targetVersion}`,
      snapshot: buildVersionSnapshot(existing),
    });

    const snap = match.snapshot;
    const restoredFmtOpts = {
      ...(snap.formatOptions || {}),
      snapshotHistory: fmtOpts.snapshotHistory,
      lastThresholdState: fmtOpts.lastThresholdState,
      lastBreachAlertAt: fmtOpts.lastBreachAlertAt,
      versionHistory: history.slice(0, 25),
    };

    const updated = await db.kpiDefinition.update({
      where: { id: existing.id },
      data: {
        name: snap.name || existing.name,
        description: snap.description ?? existing.description,
        category: snap.category || existing.category,
        iconName: snap.iconName || existing.iconName,
        sourceType: snap.sourceType || existing.sourceType,
        sourceConfig: snap.sourceConfig ?? existing.sourceConfig,
        formula: snap.formula ?? existing.formula,
        format: snap.format || existing.format,
        formatOptions: restoredFmtOpts,
        trendDirection: snap.trendDirection || existing.trendDirection,
        targetValue: snap.targetValue ?? existing.targetValue,
        targetConfig: snap.targetConfig ?? existing.targetConfig,
        thresholds: Array.isArray(snap.thresholds) ? snap.thresholds : existing.thresholds,
        timeHorizon: snap.timeHorizon || existing.timeHorizon,
        status: snap.status || existing.status,
        cacheTtlSeconds: typeof snap.cacheTtlSeconds === 'number' ? snap.cacheTtlSeconds : existing.cacheTtlSeconds,
        updatedAt: new Date()
      }
    });

    invalidateKpiCache(tenantId, updated.id);
    recordAudit(req, 'KPI_ROLLED_BACK', 'KPI', updated.id, {
      name: updated.name,
      restoredVersion: targetVersion
    }).catch(() => {});
    res.json(normalizeKpiOut(updated));
  } catch (err: any) {
    console.error('[KpiAPI] POST /:id/rollback Error:', err);
    res.status(500).json({ error: 'Failed to rollback metric version' });
  }
});

// POST /api/kpis/:id/breakdown - Dimension slice / group-by breakdown
router.post('/:id/breakdown', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const dimensionFieldId = String(req.body?.dimensionFieldId || '').trim();
    const context = req.body?.context;

    if (!dimensionFieldId) {
      return res.status(400).json({ error: 'dimensionFieldId is required' });
    }

    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'Metric not found' });
    if (!(await canUserAccessKpi(kpi, req))) return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });

    const sourceConfig: any = kpi.sourceConfig || {};
    const timeHorizon = context?.timeHorizonOverride || kpi.timeHorizon || 'all_time';
    const now = new Date();
    const { currentRangeStart } = getDateRange(timeHorizon, now);
    const contextFilters = buildContextFilters(context);
    const filterLogic: 'AND' | 'OR' = sourceConfig.filterLogic === 'OR' ? 'OR' : 'AND';
    const aggregateType = sourceConfig.aggregateType || 'count';
    const aggregateField = sourceConfig.aggregateField;

    let rows: any[] = [];
    let getField = (item: any, fieldId: string) => item[fieldId];
    let getDate = (item: any) => new Date(item.createdAt || now);

    if (kpi.sourceType === 'module_record' && (sourceConfig.moduleId || sourceConfig.moduleSlug)) {
      const targetModule = await globalPrisma.module.findFirst({
        where: {
          tenantId,
          OR: [
            ...(sourceConfig.moduleId ? [{ id: sourceConfig.moduleId }] : []),
            ...(sourceConfig.moduleSlug ? [{ name: sourceConfig.moduleSlug }] : [])
          ]
        }
      });
      if (targetModule) {
        rows = await (globalPrisma as any).record?.findMany({
          where: { tenantId, moduleId: targetModule.id },
          take: 10000
        }) || [];
        getField = (rec, fieldId) => {
          const data = rec.data || {};
          return data[fieldId] !== undefined ? data[fieldId] : rec[fieldId];
        };
        getDate = (rec) => {
          if (sourceConfig.dateField) {
            const raw = getField(rec, sourceConfig.dateField);
            if (raw) {
              const parsed = new Date(raw);
              if (!isNaN(parsed.getTime())) return parsed;
            }
          }
          return new Date(rec.createdAt || now);
        };
      }
    } else if (kpi.sourceType === 'service_desk') {
      rows = await (globalPrisma as any).serviceDeskSession?.findMany({
        where: { tenantId },
        take: 10000
      }) || [];
      getDate = (s) => new Date(s.wrappedUpAt || s.createdAt || now);
    } else {
      return res.json({ kpiId: kpi.id, dimensionFieldId, slices: [], total: 0 });
    }

    let matched = applyRecordFilters(
      rows,
      Array.isArray(sourceConfig.filters) ? sourceConfig.filters : [],
      contextFilters,
      filterLogic,
      getField
    );
    if (timeHorizon !== 'all_time') {
      matched = matched.filter((r) => getDate(r) >= currentRangeStart);
    }

    const groups = new Map<string, any[]>();
    for (const item of matched) {
      const rawDim = getField(item, dimensionFieldId);
      const key = rawDim === null || rawDim === undefined || String(rawDim).trim() === ''
        ? 'Unassigned'
        : String(rawDim);
      const list = groups.get(key) || [];
      list.push(item);
      groups.set(key, list);
    }

    const rawSlices = Array.from(groups.entries()).map(([key, items]) => {
      const vals = aggregateType === 'count'
        ? []
        : items
            .map((i) => {
              if (kpi.sourceType === 'service_desk' && aggregateField === 'firstContactResolution') {
                return i.firstContactResolution ? 100 : 0;
              }
              const n = Number(getField(i, aggregateField));
              return isNaN(n) ? null : n;
            })
            .filter((v): v is number => v !== null);
      const val = computeAggregateFromValues(vals, aggregateType, items.length);
      return {
        key,
        label: key,
        value: val,
        formattedValue: formatKpiValue(val, kpi.format, kpi.formatOptions),
        count: items.length,
      };
    });

    rawSlices.sort((a, b) => b.value - a.value);
    const total = rawSlices.reduce((acc, s) => acc + Math.max(0, s.value), 0);
    const slices = rawSlices.slice(0, 20).map((s) => ({
      ...s,
      sharePercent: total > 0 ? Number(((Math.max(0, s.value) / total) * 100).toFixed(1)) : 0
    }));

    res.json({ kpiId: kpi.id, dimensionFieldId, total, slices });
  } catch (err: any) {
    console.error('[KpiAPI] POST /:id/breakdown Error:', err);
    res.status(500).json({ error: 'Failed to compute metric breakdown' });
  }
});

// GET /api/kpis/:id - Get single KPI (RBAC enforced)
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });

    if (!kpi) {
      return res.status(404).json({ error: 'Metric not found' });
    }

    if (!(await canUserAccessKpi(kpi, req))) {
      return res.status(403).json({ error: 'Insufficient role permissions for this metric', code: 'FORBIDDEN' });
    }

    const usageMap = await scanAllKpiUsages(tenantId);
    res.json(normalizeKpiOut(kpi, (usageMap.get(kpi.id) || []).length));
  } catch (err: any) {
    console.error('[KpiAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to fetch metric' });
  }
});

// POST /api/kpis - Create or Upsert KPI (RBAC protected + automatic version snapshot)
router.post('/', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const {
      id,
      workspaceId,
      name,
      slug,
      description,
      category,
      tags,
      iconName,
      sourceType,
      sourceConfig,
      formula,
      format,
      formatOptions,
      trendDirection,
      targetValue,
      targetConfig,
      thresholds,
      timeHorizon,
      isGlobal,
      status,
      cacheTtlSeconds
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Metric name is required' });
    }

    const kpiSlug = (slug || String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')) || `metric-${Date.now()}`;
    const db = req.db || globalPrisma;

    let existing = null;
    if (id) {
      existing = await db.kpiDefinition.findFirst({ where: { id, tenantId } });
    }
    if (!existing) {
      existing = await db.kpiDefinition.findFirst({ where: { tenantId, slug: kpiSlug } });
    }

    if (existing) {
      const mergedFormatOptions = mergeFormatOptions(existing.formatOptions, formatOptions, req.body);
      const history: any[] = Array.isArray(mergedFormatOptions.versionHistory) ? [...mergedFormatOptions.versionHistory] : [];
      const nextVersion = (history[0]?.version || history.length) + 1;
      const userLabel = (req as any).user?.email || (req as any).user?.uid || 'Admin';
      history.unshift({
        version: nextVersion,
        savedAt: new Date().toISOString(),
        savedBy: userLabel,
        summary: `Updated "${name}"`,
        snapshot: buildVersionSnapshot(existing),
      });
      mergedFormatOptions.versionHistory = history.slice(0, 25);

      const updated = await db.kpiDefinition.update({
        where: { id: existing.id },
        data: {
          name: String(name).trim(),
          slug: kpiSlug,
          workspaceId: workspaceId !== undefined ? workspaceId : existing.workspaceId,
          description: description !== undefined ? description : existing.description,
          category: category || existing.category,
          tags: Array.isArray(tags) ? tags : existing.tags,
          iconName: iconName || existing.iconName,
          sourceType: sourceType || existing.sourceType,
          sourceConfig: sourceConfig !== undefined ? sourceConfig : existing.sourceConfig,
          formula: formula !== undefined ? formula : existing.formula,
          format: format || existing.format,
          formatOptions: mergedFormatOptions,
          trendDirection: trendDirection || existing.trendDirection,
          targetValue: targetValue !== undefined ? targetValue : existing.targetValue,
          targetConfig: targetConfig !== undefined ? targetConfig : existing.targetConfig,
          thresholds: Array.isArray(thresholds) ? thresholds : existing.thresholds,
          timeHorizon: timeHorizon || existing.timeHorizon,
          isGlobal: typeof isGlobal === 'boolean' ? isGlobal : existing.isGlobal,
          status: status || existing.status,
          cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : existing.cacheTtlSeconds,
          updatedAt: new Date()
        }
      });
      invalidateKpiCache(tenantId, updated.id);
      recordAudit(req, 'KPI_UPDATED', 'KPI', updated.id, {
        name: updated.name,
        slug: updated.slug,
        sourceType: updated.sourceType,
        status: updated.status
      }).catch(() => {});
      return res.json(normalizeKpiOut(updated));
    }

    const mergedCreateFormatOptions = mergeFormatOptions(null, formatOptions, req.body);
    const created = await db.kpiDefinition.create({
      data: {
        ...(id ? { id } : {}),
        tenantId,
        workspaceId: workspaceId || null,
        name: String(name).trim(),
        slug: kpiSlug,
        description: description || '',
        category: category || 'Operations',
        tags: Array.isArray(tags) ? tags : [],
        iconName: iconName || 'Target',
        sourceType: sourceType || 'module_record',
        sourceConfig: sourceConfig || {},
        formula: formula || null,
        format: format || 'number',
        formatOptions: mergedCreateFormatOptions,
        trendDirection: trendDirection || 'higher_is_better',
        targetValue: typeof targetValue === 'number' ? targetValue : null,
        targetConfig: targetConfig || null,
        thresholds: Array.isArray(thresholds) ? thresholds : [],
        timeHorizon: timeHorizon || 'all_time',
        isGlobal: typeof isGlobal === 'boolean' ? isGlobal : true,
        status: status || 'ACTIVE',
        cacheTtlSeconds: typeof cacheTtlSeconds === 'number' ? cacheTtlSeconds : 60,
        downstreamUsagesCount: 0
      }
    });

    recordAudit(req, 'KPI_CREATED', 'KPI', created.id, {
      name: created.name,
      slug: created.slug,
      sourceType: created.sourceType,
      status: created.status
    }).catch(() => {});

    res.json(normalizeKpiOut(created, 0));
  } catch (err: any) {
    console.error('[KpiAPI] POST / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to save metric' });
  }
});

// PUT /api/kpis/:id - Update existing KPI (RBAC protected + all governance fields preserved + version snapshot)
router.put('/:id', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const db = req.db || globalPrisma;

    const existing = await db.kpiDefinition.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Metric not found' });
    }

    const mergedFormatOptions = mergeFormatOptions(existing.formatOptions, req.body.formatOptions, req.body);
    const history: any[] = Array.isArray(mergedFormatOptions.versionHistory) ? [...mergedFormatOptions.versionHistory] : [];
    const nextVersion = (history[0]?.version || history.length) + 1;
    const userLabel = (req as any).user?.email || (req as any).user?.uid || 'Admin';
    history.unshift({
      version: nextVersion,
      savedAt: new Date().toISOString(),
      savedBy: userLabel,
      summary: `Updated "${req.body.name || existing.name}"`,
      snapshot: buildVersionSnapshot(existing),
    });
    mergedFormatOptions.versionHistory = history.slice(0, 25);

    const updated = await db.kpiDefinition.update({
      where: { id: existing.id },
      data: {
        ...(req.body.name ? { name: req.body.name } : {}),
        ...(req.body.slug ? { slug: req.body.slug } : {}),
        ...(req.body.workspaceId !== undefined ? { workspaceId: req.body.workspaceId } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description } : {}),
        ...(req.body.category ? { category: req.body.category } : {}),
        ...(req.body.tags ? { tags: req.body.tags } : {}),
        ...(req.body.iconName ? { iconName: req.body.iconName } : {}),
        ...(req.body.sourceType ? { sourceType: req.body.sourceType } : {}),
        ...(req.body.sourceConfig !== undefined ? { sourceConfig: req.body.sourceConfig } : {}),
        ...(req.body.formula !== undefined ? { formula: req.body.formula } : {}),
        ...(req.body.format ? { format: req.body.format } : {}),
        formatOptions: mergedFormatOptions,
        ...(req.body.trendDirection ? { trendDirection: req.body.trendDirection } : {}),
        ...(req.body.targetValue !== undefined ? { targetValue: req.body.targetValue } : {}),
        ...(req.body.targetConfig !== undefined ? { targetConfig: req.body.targetConfig } : {}),
        ...(req.body.thresholds ? { thresholds: req.body.thresholds } : {}),
        ...(req.body.timeHorizon ? { timeHorizon: req.body.timeHorizon } : {}),
        ...(typeof req.body.isGlobal === 'boolean' ? { isGlobal: req.body.isGlobal } : {}),
        ...(req.body.status ? { status: req.body.status } : {}),
        ...(typeof req.body.cacheTtlSeconds === 'number' ? { cacheTtlSeconds: req.body.cacheTtlSeconds } : {}),
        updatedAt: new Date()
      }
    });

    invalidateKpiCache(tenantId, updated.id);
    recordAudit(req, 'KPI_UPDATED', 'KPI', updated.id, {
      name: updated.name,
      slug: updated.slug,
      status: updated.status
    }).catch(() => {});
    res.json(normalizeKpiOut(updated));
  } catch (err: any) {
    console.error('[KpiAPI] PUT /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update metric' });
  }
});

// DELETE /api/kpis/:id - Delete KPI (RBAC protected; guards active usages unless ?force=true)
router.delete('/:id', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const force = req.query.force === 'true';
    const db = req.db || globalPrisma;

    const existing = await db.kpiDefinition.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Metric not found' });
    }

    if (!force) {
      const usageMap = await scanAllKpiUsages(tenantId);
      const usages = usageMap.get(existing.id) || [];
      if (usages.length > 0) {
        return res.status(409).json({
          error: `Metric is actively used in ${usages.length} place(s). Remove references or confirm force delete.`,
          code: 'IN_USE',
          usages
        });
      }
    }

    const removed = await db.kpiDefinition.delete({ where: { id: existing.id } });
    invalidateKpiCache(tenantId, existing.id);
    recordAudit(req, 'KPI_DELETED', 'KPI', existing.id, {
      name: existing.name,
      slug: existing.slug,
      force
    }).catch(() => {});
    res.json({ success: true, removed });
  } catch (err: any) {
    console.error('[KpiAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete metric' });
  }
});

// POST /api/kpis/:id/evaluate - Evaluate a persisted KPI (RBAC checked BEFORE cache lookup!)
router.post('/:id/evaluate', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const forceRefresh = req.body?.forceRefresh === true;
    const context = req.body?.context;

    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });

    if (!kpi) {
      return res.status(404).json({ error: 'Metric not found' });
    }

    // CRITICAL: Always enforce RBAC BEFORE reading from shared cache
    if (!(await canUserAccessKpi(kpi, req))) {
      return res.status(403).json({ error: 'Insufficient role permissions for this metric', code: 'FORBIDDEN' });
    }

    const cacheKey = `${tenantId}_${kpi.id}_${buildContextHash(context)}`;
    const cached = evaluationCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return res.json({ ...cached.result, cached: true });
    }

    const reqUser = (req as any).user
      ? { uid: (req as any).user.uid, roleId: (req as any).tenantRole || 'member', isSuperAdmin: Boolean((req as any).user.isSuperAdmin) }
      : undefined;

    const result = await executeKpiEvaluation(tenantId, kpi, context, new Set(), reqUser);
    const ttl = (kpi.cacheTtlSeconds || 60) * 1000;
    evaluationCache.set(cacheKey, { result, expiresAt: Date.now() + ttl });

    res.json(result);
  } catch (err: any) {
    console.error('[KpiAPI] POST /:id/evaluate Error:', err);
    res.status(500).json({ error: 'Failed to evaluate metric' });
  }
});

// GET /api/kpis/:id/history - Return historical time-series snapshots for a KPI
router.get('/:id/history', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'Metric not found' });
    if (!(await canUserAccessKpi(kpi, req))) return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });

    const fmtOpts: any = kpi.formatOptions || {};
    const history = Array.isArray(fmtOpts.snapshotHistory) ? fmtOpts.snapshotHistory : [];
    res.json({ kpiId: kpi.id, count: history.length, history });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch metric history' });
  }
});

// POST /api/kpis/:id/snapshot - Evaluate and persist today's historical snapshot point
router.post('/:id/snapshot', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = getRequiredTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const db = req.db || globalPrisma;
    const kpi = await db.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'Metric not found' });

    const out = await recordKpiSnapshotForTenant(tenantId, kpi);
    res.json({ kpiId: kpi.id, ...out });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to record metric snapshot' });
  }
});

export default router;
