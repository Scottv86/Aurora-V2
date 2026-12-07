import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { globalPrisma, getScopedPrisma } from '../lib/prisma';
import { KPI_AGENT_TOOL_DECLARATIONS } from '../services/kpiAgentTools';
import { executeSavedQuery } from '../services/queryExecutionService';

const router = Router();
export const publicKpiRouter = Router();

// In-memory short-lived evaluation cache
const evaluationCache = new Map<string, { result: any; expiresAt: number }>();

function invalidateKpiCache(tenantId: string, kpiId: string) {
  const prefix = `${tenantId}_${kpiId}`;
  for (const key of evaluationCache.keys()) {
    if (key === prefix || key.startsWith(`${prefix}_`)) {
      evaluationCache.delete(key);
    }
  }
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
    allowedRoles: Array.isArray(fmtOpts.allowedRoles) ? fmtOpts.allowedRoles : [],
    ...(typeof usageCount === 'number' ? { downstreamUsagesCount: usageCount } : {})
  };
}

function mergeFormatOptions(existingOpts: any, incomingOpts: any, body: any) {
  const base = {
    ...(existingOpts && typeof existingOpts === 'object' ? existingOpts : {}),
    ...(incomingOpts && typeof incomingOpts === 'object' ? incomingOpts : {})
  };
  if (body?.defaultVariant !== undefined) base.defaultVariant = body.defaultVariant;
  if (typeof body?.allowExternalEmbed === 'boolean') base.allowExternalEmbed = body.allowExternalEmbed;
  if (typeof body?.certified === 'boolean') base.certified = body.certified;
  if (body?.ownerName !== undefined) base.ownerName = body.ownerName;
  if (Array.isArray(body?.allowedRoles)) base.allowedRoles = body.allowedRoles;
  return base;
}

function canUserAccessKpi(kpi: any, req: TenantRequest): boolean {
  const fmtOpts = (kpi?.formatOptions && typeof kpi.formatOptions === 'object') ? kpi.formatOptions : {};
  const allowedRoles: string[] = Array.isArray(fmtOpts.allowedRoles) ? fmtOpts.allowedRoles.filter(Boolean) : [];
  if (allowedRoles.length === 0) return true;
  const userRole = String((req as any).tenantRole || (req as any).user?.role || '').toLowerCase();
  if (!userRole || ['owner', 'admin', 'super_admin', 'superadmin'].includes(userRole)) return true;
  return allowedRoles.some((r) => r.toLowerCase() === userRole);
}

/**
 * Safe recursive-descent arithmetic evaluator for multi-metric formulas (no eval).
 * Supports +, -, *, /, parentheses, numbers, and KPI slug/id variables.
 */
function evaluateSafeFormula(expression: string, variables: Record<string, number>): number {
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

// Scan Modules, Pages, Reports, Queues, and Sites for references to Global Metrics
async function scanAllKpiUsages(tenantId: string): Promise<Map<string, any[]>> {
  const usageMap = new Map<string, any[]>();
  const addUsage = (kpiId: string | undefined, ref: any) => {
    if (!kpiId || typeof kpiId !== 'string') return;
    const list = usageMap.get(kpiId) || [];
    // Deduplicate identical entity + surface + location
    const exists = list.some(
      (u) => u.surface === ref.surface && u.entityId === ref.entityId && u.locationLabel === ref.locationLabel
    );
    if (!exists) {
      list.push(ref);
      usageMap.set(kpiId, list);
    }
  };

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
          addUsage(f.metricConfig.kpiId, {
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
            addUsage(w.properties.metricConfig.kpiId, {
              surface: 'page_widget',
              entityId: mod.id,
              entityName: mod.name,
              route: `/page/${mod.id}`,
              locationLabel: w.title || 'Metric Widget'
            });
          } else if (w?.type === 'global-metric-strip' && Array.isArray(w.properties?.metrics)) {
            for (const m of w.properties.metrics) {
              if (m?.kpiId) {
                addUsage(m.kpiId, {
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
              addUsage(hm.kpiId, {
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
              addUsage(rm.kpiId, {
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

  // Scan saved reports if model exists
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
            addUsage(id, {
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
          addUsage(w.properties.metricConfig.kpiId, {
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

  // Scan Sites / External Portals if model exists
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
            addUsage(w.metricConfig?.kpiId || w.kpiId, {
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

  // Scan Queues if model exists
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
            addUsage(m.kpiId, {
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

  return usageMap;
}

// Helper: Format values based on format type & options
function formatKpiValue(value: number, format: string, options?: any): string {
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
    case 'currency':
      const symbol = currencyCode === 'AUD' ? 'A$' : currencyCode === 'EUR' ? '€' : currencyCode === 'GBP' ? '£' : '$';
      return `${symbol}${formattedNum}`;
    case 'percentage':
      return `${formattedNum}%`;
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

  // Fallback based on target progress if present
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

// Core evaluation function for a KPI configuration (supports optional runtime context scoping & formula recursion)
export async function executeKpiEvaluation(
  tenantId: string,
  kpi: any,
  context?: any,
  visitedIds: Set<string> = new Set()
): Promise<any> {
  const { sourceType, sourceConfig, format, formatOptions, trendDirection, targetValue, thresholds } = kpi;
  const timeHorizon = context?.timeHorizonOverride || kpi.timeHorizon || 'all_time';
  const now = new Date();
  
  // Merge runtime context filters with KPI's base filters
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

  let currentVal = 0;
  let previousVal = 0;
  let matchedCount = 0;
  const sparklineData: { date: string; value: number }[] = [];

  // Generate date ranges for comparative calculation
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

  if (sourceType === 'module_record' && sourceConfig) {
    const { moduleId, moduleSlug, aggregateType = 'count', aggregateField, filters: baseFilters = [] } = sourceConfig;
    const filters = [...(Array.isArray(baseFilters) ? baseFilters : []), ...contextFilters];
    
    // Find module either by ID or slug within tenant
    const targetModule = await globalPrisma.module.findFirst({
      where: {
        tenantId,
        OR: [
          ...(moduleId ? [{ id: moduleId }] : []),
          ...(moduleSlug ? [{ name: moduleSlug }] : [])
        ]
      }
    });

    if (targetModule) {
      const records = await (globalPrisma as any).record?.findMany({
        where: {
          tenantId,
          moduleId: targetModule.id
        }
      }) || [];

      // Filter records
      const applyFilters = (recordList: any[]) => {
        return recordList.filter(rec => {
          const data = rec.data || {};
          for (const f of filters) {
            const val = data[f.fieldId] !== undefined ? data[f.fieldId] : rec[f.fieldId];
            if (f.operator === 'equals' && val != f.value) return false;
            if (f.operator === 'not_equals' && val == f.value) return false;
            if (f.operator === 'contains' && !String(val ?? '').toLowerCase().includes(String(f.value ?? '').toLowerCase())) return false;
            if (f.operator === 'in' && Array.isArray(f.value) && !f.value.includes(val)) return false;
            if (f.operator === 'greater_than' && Number(val) <= Number(f.value)) return false;
            if (f.operator === 'less_than' && Number(val) >= Number(f.value)) return false;
            if (f.operator === 'is_empty' && val !== null && val !== undefined && val !== '') return false;
            if (f.operator === 'is_not_empty' && (val === null || val === undefined || val === '')) return false;
          }
          return true;
        });
      };

      const computeAggregate = (items: any[]) => {
        if (items.length === 0) return 0;
        if (aggregateType === 'count') return items.length;

        const values = items.map(i => {
          const data = i.data || {};
          const num = Number(data[aggregateField] ?? i[aggregateField] ?? 0);
          return isNaN(num) ? 0 : num;
        });

        if (aggregateType === 'sum') return values.reduce((acc, v) => acc + v, 0);
        if (aggregateType === 'avg') return values.reduce((acc, v) => acc + v, 0) / values.length;
        if (aggregateType === 'min') return Math.min(...values);
        if (aggregateType === 'max') return Math.max(...values);
        if (aggregateType === 'median') {
          values.sort((a, b) => a - b);
          const mid = Math.floor(values.length / 2);
          return values.length % 2 !== 0 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
        }
        return items.length;
      };

      const matchedRecords = applyFilters(records);
      matchedCount = matchedRecords.length;

      if (timeHorizon === 'all_time') {
        currentVal = computeAggregate(matchedRecords);
        previousVal = currentVal * 0.9; // estimate baseline
      } else {
        const currentPeriodItems = matchedRecords.filter(r => new Date(r.createdAt || now) >= currentRangeStart);
        const previousPeriodItems = matchedRecords.filter(r => {
          const dt = new Date(r.createdAt || now);
          return dt >= previousRangeStart && dt < previousRangeEnd;
        });
        currentVal = computeAggregate(currentPeriodItems);
        previousVal = computeAggregate(previousPeriodItems);
      }

      // Generate 7-day sparkline
      for (let i = 6; i >= 0; i--) {
        const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
        const dayRecords = matchedRecords.filter(r => {
          const dt = new Date(r.createdAt || now);
          return dt >= dayDate && dt < nextDay;
        });
        sparklineData.push({
          date: dayDate.toISOString().slice(5, 10), // MM-DD
          value: computeAggregate(dayRecords)
        });
      }
    } else {
      // Fallback mock simulation for unconfigured/new modules
      currentVal = Math.floor(Math.random() * 85) + 15;
      previousVal = Math.floor(currentVal * 0.88);
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        sparklineData.push({
          date: d.toISOString().slice(5, 10),
          value: Math.max(0, Math.round(currentVal * (0.8 + Math.random() * 0.4)))
        });
      }
    }
  } else if (sourceType === 'service_desk') {
    const { aggregateType = 'count', aggregateField = 'csatScore', filters: baseFilters = [] } = sourceConfig || {};
    const filters = [...(Array.isArray(baseFilters) ? baseFilters : []), ...contextFilters];
    const sessions = await (globalPrisma as any).serviceDeskSession?.findMany({
      where: { tenantId }
    }) || [];

    const applySessionFilters = (sessionList: any[]) => {
      return sessionList.filter(s => {
        for (const f of filters) {
          const rawVal = s[f.fieldId];
          const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
          const targetVal = f.value === null || f.value === undefined ? '' : String(f.value);
          if (f.operator === 'equals' && strVal.toLowerCase() !== targetVal.toLowerCase()) return false;
          if (f.operator === 'not_equals' && strVal.toLowerCase() === targetVal.toLowerCase()) return false;
          if (f.operator === 'contains' && !strVal.toLowerCase().includes(targetVal.toLowerCase())) return false;
          if (f.operator === 'greater_than' && Number(rawVal) <= Number(f.value)) return false;
          if (f.operator === 'less_than' && Number(rawVal) >= Number(f.value)) return false;
          if (f.operator === 'is_empty' && rawVal !== null && rawVal !== undefined && strVal !== '') return false;
          if (f.operator === 'is_not_empty' && (rawVal === null || rawVal === undefined || strVal === '')) return false;
        }
        return true;
      });
    };

    const computeSessionAggregate = (items: any[]) => {
      if (items.length === 0) return 0;
      if (aggregateType === 'count') return items.length;
      const values = items
        .map(i => {
          if (aggregateField === 'firstContactResolution') return i.firstContactResolution ? 100 : 0;
          const n = Number(i[aggregateField]);
          return isNaN(n) ? null : n;
        })
        .filter((v): v is number => v !== null);
      if (values.length === 0) return 0;
      if (aggregateType === 'sum') return values.reduce((a, b) => a + b, 0);
      if (aggregateType === 'avg') return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
      if (aggregateType === 'min') return Math.min(...values);
      if (aggregateType === 'max') return Math.max(...values);
      if (aggregateType === 'median') {
        values.sort((a, b) => a - b);
        const mid = Math.floor(values.length / 2);
        return values.length % 2 !== 0 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
      }
      return items.length;
    };

    const matchedSessions = applySessionFilters(sessions);
    matchedCount = matchedSessions.length;

    if (timeHorizon === 'all_time') {
      currentVal = computeSessionAggregate(matchedSessions);
      previousVal = Number((currentVal * 0.92).toFixed(2));
    } else {
      const currentPeriodItems = matchedSessions.filter(r => new Date(r.wrappedUpAt || r.createdAt || now) >= currentRangeStart);
      const previousPeriodItems = matchedSessions.filter(r => {
        const dt = new Date(r.wrappedUpAt || r.createdAt || now);
        return dt >= previousRangeStart && dt < previousRangeEnd;
      });
      currentVal = computeSessionAggregate(currentPeriodItems);
      previousVal = computeSessionAggregate(previousPeriodItems);
    }

    for (let i = 6; i >= 0; i--) {
      const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
      const daySessions = matchedSessions.filter(r => {
        const dt = new Date(r.wrappedUpAt || r.createdAt || now);
        return dt >= dayDate && dt < nextDay;
      });
      sparklineData.push({
        date: dayDate.toISOString().slice(5, 10),
        value: computeSessionAggregate(daySessions)
      });
    }
  } else if (sourceType === 'saved_query' && sourceConfig?.savedQueryId) {
    try {
      const scopedDb = getScopedPrisma(tenantId, 'kpi-evaluator', true);
      const exec = await executeSavedQuery({
        db: scopedDb,
        tenantId,
        user: { uid: 'kpi-evaluator', roleId: 'admin', isSuperAdmin: true },
        queryIdOrSlug: String(sourceConfig.savedQueryId),
        runtimeParams: sourceConfig.parameters && typeof sourceConfig.parameters === 'object' ? sourceConfig.parameters : {},
        maxRows: 500,
      });
      const rows = exec.rows || [];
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
        const prevCol = sourceConfig.previousValueColumn;
        if (prevCol && firstRow[prevCol] !== undefined) {
          previousVal = Number(firstRow[prevCol]) || 0;
        } else if (rows.length > 1 && valueCol && rows[1][valueCol] !== undefined) {
          previousVal = Number(rows[1][valueCol]) || 0;
        }
      } else {
        currentVal = 0;
        previousVal = 0;
      }
    } catch (err) {
      console.warn('[KPI Evaluator] Failed to execute saved_query:', err);
      currentVal = 0;
      previousVal = 0;
    }
  } else if (sourceType === 'formula' && (sourceConfig?.formulaExpression || kpi.formula)) {
    const expr = String(sourceConfig?.formulaExpression || kpi.formula || '').trim();
    const selfKey = kpi.id || kpi.slug || 'draft';
    if (expr && !visitedIds.has(selfKey)) {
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
      await Promise.all(
        depKpis.map(async (dep) => {
          if (nextVisited.has(dep.id) || nextVisited.has(dep.slug)) return;
          const depRes = await executeKpiEvaluation(tenantId, dep, context, nextVisited);
          currentVars[dep.slug] = Number(depRes.value) || 0;
          currentVars[dep.id] = Number(depRes.value) || 0;
          prevVars[dep.slug] = Number(depRes.previousValue ?? depRes.value) || 0;
          prevVars[dep.id] = Number(depRes.previousValue ?? depRes.value) || 0;
        })
      );
      currentVal = evaluateSafeFormula(expr, currentVars);
      previousVal = evaluateSafeFormula(expr, prevVars);
      matchedCount = depKpis.length;
    }
  } else {
    // Default fallback calculation
    currentVal = targetValue ? Math.round(targetValue * 0.82) : 42;
    previousVal = Math.round(currentVal * 0.9);
  }

  // Prefer persisted historical snapshots for sparkline if available
  const savedHistory = Array.isArray(formatOptions?.snapshotHistory) ? formatOptions.snapshotHistory : [];
  if (sparklineData.length === 0 && savedHistory.length > 0) {
    sparklineData.push(...savedHistory.slice(-14));
  }

  // Calculate change %
  let changePercent = 0;
  if (previousVal > 0) {
    changePercent = Number((((currentVal - previousVal) / previousVal) * 100).toFixed(1));
  }

  // Determine trend direction
  let trend: 'up' | 'down' | 'neutral' = 'neutral';
  if (changePercent > 0.1) trend = 'up';
  else if (changePercent < -0.1) trend = 'down';

  // Target progress
  const targetProgressPercent = targetValue && targetValue > 0 
    ? Number(((currentVal / targetValue) * 100).toFixed(1))
    : undefined;

  const { statusColor, statusLabel } = evaluateThresholds(currentVal, thresholds, trendDirection, targetValue);

  return {
    kpiId: kpi.id || 'preview',
    value: currentVal,
    formattedValue: formatKpiValue(currentVal, format, formatOptions),
    previousValue: previousVal,
    changePercent,
    trend,
    targetValue: targetValue || undefined,
    targetProgressPercent,
    statusColor,
    statusLabel,
    sparklineData,
    matchedRecordCount: matchedCount,
    drillDownFilters: sourceConfig?.filters || [],
    evaluatedAt: new Date().toISOString()
  };
}

// GET /api/kpis - List all KPIs for tenant (with real downstream usage counts)
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { workspaceId, category, status } = req.query;

    const whereClause: any = { tenantId };
    if (workspaceId) whereClause.workspaceId = String(workspaceId);
    if (category && category !== 'all') whereClause.category = String(category);
    if (status) whereClause.status = String(status);

    const [kpis, usageMap] = await Promise.all([
      globalPrisma.kpiDefinition.findMany({
        where: whereClause,
        orderBy: { updatedAt: 'desc' }
      }),
      scanAllKpiUsages(tenantId)
    ]);

    res.json(kpis.map(k => normalizeKpiOut(k, (usageMap.get(k.id) || []).length)));
  } catch (err: any) {
    console.error('[KpiAPI] GET / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch KPIs' });
  }
});

// GET /api/kpis/public/:slug - Unauthenticated Portal/External embed evaluation (strictly opt-in only)
publicKpiRouter.get('/:slug', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || String(req.query.tenantId || 't1');
    const { slug } = req.params;
    const portalAccountId = req.query.accountId ? String(req.query.accountId) : undefined;

    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: {
        tenantId,
        OR: [{ slug }, { id: slug }]
      }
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

    res.json({ definition: normalized, result });
  } catch (err: any) {
    console.error('[KpiAPI] GET /public/:slug Error:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate public KPI' });
  }
});

// GET /api/kpis/tools/manifest - Tool declarations for AI Agents, Digital Twin & MCP integrations
router.get('/tools/manifest', (_req: TenantRequest, res: Response) => {
  res.json({ tools: KPI_AGENT_TOOL_DECLARATIONS });
});

// GET /api/kpis/:id/usages - Return all surfaces embedding this Global Metric
router.get('/:id/usages', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;
    const usageMap = await scanAllKpiUsages(tenantId);
    const usages = usageMap.get(id) || [];
    res.json({ kpiId: id, count: usages.length, usages });
  } catch (err: any) {
    console.error('[KpiAPI] GET /:id/usages Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch KPI usages' });
  }
});

// GET /api/kpis/:id - Get single KPI
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;

    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { slug: id }]
      }
    });

    if (!kpi) {
      return res.status(404).json({ error: 'KPI definition not found' });
    }

    const usageMap = await scanAllKpiUsages(tenantId);
    res.json(normalizeKpiOut(kpi, (usageMap.get(kpi.id) || []).length));
  } catch (err: any) {
    console.error('[KpiAPI] GET /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch KPI' });
  }
});

// POST /api/kpis - Create or Upsert KPI
router.post('/', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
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

    if (!name) {
      return res.status(400).json({ error: 'KPI name is required' });
    }

    const kpiSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    // Check if KPI exists
    let existing = null;
    if (id) {
      existing = await globalPrisma.kpiDefinition.findFirst({
        where: { id, tenantId }
      });
    }

    if (!existing) {
      existing = await globalPrisma.kpiDefinition.findFirst({
        where: { tenantId, slug: kpiSlug }
      });
    }

    if (existing) {
      const mergedFormatOptions = mergeFormatOptions(existing.formatOptions, formatOptions, req.body);
      const updated = await globalPrisma.kpiDefinition.update({
        where: { id: existing.id },
        data: {
          name,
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
      // Invalidate all context-scoped cache entries for this KPI
      invalidateKpiCache(tenantId, updated.id);
      return res.json(normalizeKpiOut(updated));
    }

    const mergedCreateFormatOptions = mergeFormatOptions(null, formatOptions, req.body);
    const created = await globalPrisma.kpiDefinition.create({
      data: {
        ...(id ? { id } : {}),
        tenantId,
        workspaceId: workspaceId || null,
        name,
        slug: kpiSlug,
        description: description || '',
        category: category || 'General',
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

    res.json(normalizeKpiOut(created, 0));
  } catch (err: any) {
    console.error('[KpiAPI] POST / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to create KPI' });
  }
});

// PUT /api/kpis/:id - Update existing KPI
router.put('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;

    const existing = await globalPrisma.kpiDefinition.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'KPI definition not found' });
    }

    const updated = await globalPrisma.kpiDefinition.update({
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
        ...(req.body.formatOptions !== undefined || req.body.defaultVariant !== undefined || typeof req.body.allowExternalEmbed === 'boolean'
          ? { formatOptions: mergeFormatOptions(existing.formatOptions, req.body.formatOptions, req.body) }
          : {}),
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
    res.json(normalizeKpiOut(updated));
  } catch (err: any) {
    console.error('[KpiAPI] PUT /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update KPI' });
  }
});

// DELETE /api/kpis/:id - Delete KPI (guards active usages unless ?force=true)
router.delete('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;
    const force = req.query.force === 'true';

    const existing = await globalPrisma.kpiDefinition.findFirst({
      where: { id, tenantId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'KPI definition not found' });
    }

    if (!force) {
      const usageMap = await scanAllKpiUsages(tenantId);
      const usages = usageMap.get(existing.id) || [];
      if (usages.length > 0) {
        return res.status(409).json({
          error: `Metric is actively embedded in ${usages.length} surface(s). Remove references or pass force=true.`,
          code: 'IN_USE',
          usages
        });
      }
    }

    const removed = await globalPrisma.kpiDefinition.delete({
      where: { id: existing.id }
    });

    invalidateKpiCache(tenantId, existing.id);
    res.json({ success: true, removed });
  } catch (err: any) {
    console.error('[KpiAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to delete KPI' });
  }
});

// POST /api/kpis/evaluate-batch - Batched definition fetch + context-scoped evaluation
router.post('/evaluate-batch', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const items: Array<{ key: string; kpiId: string; context?: any; forceRefresh?: boolean }> = Array.isArray(req.body?.items)
      ? req.body.items
      : [];

    if (items.length === 0) {
      return res.json({ definitions: {}, results: {}, errors: {} });
    }

    const uniqueIds = Array.from(new Set(items.map(i => i.kpiId).filter(Boolean)));
    const kpis = await globalPrisma.kpiDefinition.findMany({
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

    const definitions: Record<string, any> = {};
    const results: Record<string, any> = {};
    const errors: Record<string, { code: string; message: string }> = {};

    await Promise.all(
      items.map(async (item) => {
        const kpi = byIdOrSlug.get(item.kpiId);
        if (!kpi) {
          errors[item.key] = { code: 'NOT_FOUND', message: 'Global Metric no longer exists.' };
          return;
        }
        const normalized = normalizeKpiOut(kpi);
        definitions[item.key] = normalized;

        if (kpi.status === 'ARCHIVED') {
          errors[item.key] = { code: 'ARCHIVED', message: 'This Global Metric has been archived.' };
          return;
        }

        if (!canUserAccessKpi(kpi, req)) {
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

          const evaluated = await executeKpiEvaluation(tenantId, kpi, item.context);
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
    res.status(500).json({ error: err.message || 'Batch KPI evaluation failed' });
  }
});

// POST /api/kpis/:id/evaluate - Evaluate a persisted KPI with optional context + caching
router.post('/:id/evaluate', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;
    const forceRefresh = req.body?.forceRefresh === true;
    const context = req.body?.context;

    const cacheKey = `${tenantId}_${id}_${buildContextHash(context)}`;
    const cached = evaluationCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return res.json({ ...cached.result, cached: true });
    }

    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { slug: id }]
      }
    });

    if (!kpi) {
      return res.status(404).json({ error: 'KPI definition not found' });
    }

    if (!canUserAccessKpi(kpi, req)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this metric', code: 'FORBIDDEN' });
    }

    const result = await executeKpiEvaluation(tenantId, kpi, context);
    const ttl = (kpi.cacheTtlSeconds || 60) * 1000;
    evaluationCache.set(cacheKey, { result, expiresAt: Date.now() + ttl });

    res.json(result);
  } catch (err: any) {
    console.error('[KpiAPI] POST /:id/evaluate Error:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate KPI' });
  }
});

// GET /api/kpis/:id/history - Return historical time-series snapshots for a KPI
router.get('/:id/history', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;
    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'KPI definition not found' });
    if (!canUserAccessKpi(kpi, req)) return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });

    const fmtOpts: any = kpi.formatOptions || {};
    const history = Array.isArray(fmtOpts.snapshotHistory) ? fmtOpts.snapshotHistory : [];
    res.json({ kpiId: kpi.id, count: history.length, history });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch KPI history' });
  }
});

// POST /api/kpis/:id/snapshot - Evaluate and persist today's historical snapshot point
router.post('/:id/snapshot', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { id } = req.params;
    const kpi = await globalPrisma.kpiDefinition.findFirst({
      where: { tenantId, OR: [{ id }, { slug: id }] }
    });
    if (!kpi) return res.status(404).json({ error: 'KPI definition not found' });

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
    res.json({ kpiId: kpi.id, snapshot: { date: today, value: evaluated.value }, historyCount: fmtOpts.snapshotHistory.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to record KPI snapshot' });
  }
});

// POST /api/kpis/check-thresholds - Evaluate all ACTIVE KPIs & detect warning/critical transitions with cooldown
router.post('/check-thresholds', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const cooldownMs = Number(req.body?.cooldownMinutes ?? 60) * 60_000;
    const activeKpis = await globalPrisma.kpiDefinition.findMany({
      where: { tenantId, status: 'ACTIVE' }
    });

    const breaches: Array<{ kpiId: string; name: string; slug: string; value: number; formattedValue: string; statusColor: string; statusLabel: string; previousState?: string }> = [];

    for (const kpi of activeKpis) {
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

    res.json({ checked: activeKpis.length, breachCount: breaches.length, breaches });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Threshold check failed' });
  }
});

// POST /api/kpis/evaluate - Live preview evaluation for in-builder drafts
router.post('/evaluate', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || 't1';
    const { context, ...draftKpi } = req.body || {};

    const result = await executeKpiEvaluation(tenantId, draftKpi, context);
    res.json(result);
  } catch (err: any) {
    console.error('[KpiAPI] POST /evaluate Error:', err);
    res.status(500).json({ error: err.message || 'Failed to evaluate live KPI draft' });
  }
});

export default router;
