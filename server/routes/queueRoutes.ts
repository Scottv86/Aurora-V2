import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { globalPrisma } from '../lib/prisma';

const router = Router();

const VALID_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const VALID_ROUTING_STRATEGIES = new Set(['MANUAL', 'ROUND_ROBIN', 'LEAST_LOADED']);
const MAX_VERSION_HISTORY = 30;

const PRIORITY_WEIGHT: Record<string, number> = {
  critical: 5,
  urgent: 4,
  high: 3,
  medium: 2,
  normal: 2,
  low: 1,
};

function slugifyQueue(raw: string): string {
  return String(raw || 'queue')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || `queue-${Date.now()}`;
}

function isMissingTableError(err: any): boolean {
  const code = err?.code;
  const msg = String(err?.message || '').toLowerCase();
  return code === 'P2021' || (msg.includes('work_queues') && msg.includes('does not exist'));
}

function normalizeQueueRecord(raw: any, tenantId: string) {
  const queueConfig = (raw.queueConfig && typeof raw.queueConfig === 'object') ? raw.queueConfig : {};
  return {
    id: raw.id,
    tenantId: raw.tenantId || tenantId,
    name: raw.name,
    slug: raw.slug || slugifyQueue(raw.name),
    description: raw.description || '',
    iconName: raw.iconName || 'ListOrdered',
    isGlobal: raw.isGlobal !== undefined ? Boolean(raw.isGlobal) : true,
    isUnifiedQueue: Boolean(raw.isUnifiedQueue),
    moduleId: raw.moduleId || null,
    moduleName: raw.moduleName || null,
    moduleIds: Array.isArray(raw.moduleIds) ? raw.moduleIds : (raw.moduleId ? [raw.moduleId] : []),
    routingStrategy: VALID_ROUTING_STRATEGIES.has(String(raw.routingStrategy || '').toUpperCase())
      ? String(raw.routingStrategy).toUpperCase()
      : 'MANUAL',
    assignedTeamIds: Array.isArray(raw.assignedTeamIds) ? raw.assignedTeamIds : [],
    allowedRoleIds: Array.isArray(raw.allowedRoleIds) ? raw.allowedRoleIds : [],
    includeRoutedRecords: raw.includeRoutedRecords !== undefined ? Boolean(raw.includeRoutedRecords) : true,
    lastAssignedIndex: Number.isFinite(Number(raw.lastAssignedIndex)) ? Number(raw.lastAssignedIndex) : 0,
    queueConfig: {
      conditions: normalizeConditions(queueConfig.conditions),
      columns: Array.isArray(queueConfig.columns) && queueConfig.columns.length > 0
        ? queueConfig.columns
        : ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'],
      defaultSort: queueConfig.defaultSort || { key: 'createdAt', direction: 'desc' },
      slaMinutes: queueConfig.slaMinutes !== undefined && queueConfig.slaMinutes !== null && queueConfig.slaMinutes !== ''
        ? Math.max(0, Number(queueConfig.slaMinutes) || 0)
        : undefined,
      slaWarningPercent: queueConfig.slaWarningPercent !== undefined
        ? Math.min(99, Math.max(10, Number(queueConfig.slaWarningPercent) || 75))
        : 75,
      formattingRules: Array.isArray(queueConfig.formattingRules) ? queueConfig.formattingRules : [],
      listLayout: queueConfig.listLayout || 'table',
      listSettings: {
        kanbanGroupBy: queueConfig.listSettings?.kanbanGroupBy || 'status',
        cardFields: Array.isArray(queueConfig.listSettings?.cardFields) && queueConfig.listSettings.cardFields.length > 0
          ? queueConfig.listSettings.cardFields
          : ['id', 'status', 'priority', 'assigneeId', 'createdAt'],
        density: queueConfig.listSettings?.density || 'standard',
      },
      detailViewMode: queueConfig.detailViewMode || (queueConfig.listLayout === 'split' ? 'split' : 'page'),
      detailLayoutType: queueConfig.detailLayoutType || 'tabs',
      showKpis: Boolean(queueConfig.showKpis),
      headerMetrics: Array.isArray(queueConfig.headerMetrics) ? queueConfig.headerMetrics : [],
    },
    version: Number(raw.version) || 1,
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    status: VALID_STATUSES.has(String(raw.status || '').toUpperCase())
      ? String(raw.status).toUpperCase()
      : 'PUBLISHED',
    createdAt: raw.createdAt instanceof Date ? raw.createdAt.toISOString() : (raw.createdAt || new Date().toISOString()),
    updatedAt: raw.updatedAt instanceof Date ? raw.updatedAt.toISOString() : (raw.updatedAt || new Date().toISOString()),
  };
}

function normalizeConditions(cond: any) {
  if (!cond) return { type: 'group', logicalOperator: 'AND', rules: [] };
  if (Array.isArray(cond)) {
    return { type: 'group', logicalOperator: 'AND', rules: cond };
  }
  return {
    type: 'group',
    logicalOperator: String(cond.logicalOperator || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND',
    rules: Array.isArray(cond.rules) ? cond.rules : [],
  };
}

// ---------- Storage Abstraction (Dedicated WorkQueue table with P2021 legacy fallback) ----------

async function loadLegacyWorkspaceQueues(tenantId: string): Promise<any[]> {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  const settings = (tenant?.workspaceSettings as any) || {};
  return Array.isArray(settings.queues) ? settings.queues : [];
}

async function saveLegacyWorkspaceQueues(tenantId: string, queues: any[]): Promise<void> {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  if (!tenant) {
    throw new Error('Tenant not found');
  }
  const settings = (tenant.workspaceSettings as any) || {};
  await globalPrisma.tenant.update({
    where: { id: tenantId },
    data: {
      workspaceSettings: {
        ...settings,
        queues,
      },
    },
  });
}

async function listTenantQueues(tenantId: string): Promise<any[]> {
  try {
    const rows = await globalPrisma.workQueue.findMany({
      where: { tenantId },
      orderBy: { updatedAt: 'desc' },
    });

    // Transparent one-time migration from legacy tenant.workspaceSettings.queues
    if (rows.length === 0) {
      const legacy = await loadLegacyWorkspaceQueues(tenantId);
      if (legacy.length > 0) {
        const migrated: any[] = [];
        for (const item of legacy) {
          if (!item?.name) continue;
          const norm = normalizeQueueRecord(item, tenantId);
          try {
            const created = await globalPrisma.workQueue.upsert({
              where: { id: norm.id },
              update: {},
              create: {
                id: norm.id,
                tenantId,
                name: norm.name,
                slug: norm.slug,
                description: norm.description,
                iconName: norm.iconName,
                isGlobal: norm.isGlobal,
                isUnifiedQueue: norm.isUnifiedQueue,
                moduleId: norm.moduleId,
                moduleName: norm.moduleName,
                moduleIds: norm.moduleIds,
                queueConfig: norm.queueConfig,
                routingStrategy: norm.routingStrategy,
                assignedTeamIds: norm.assignedTeamIds,
                allowedRoleIds: norm.allowedRoleIds,
                includeRoutedRecords: norm.includeRoutedRecords,
                lastAssignedIndex: norm.lastAssignedIndex,
                version: norm.version,
                versions: norm.versions,
                status: norm.status,
              },
            });
            migrated.push(normalizeQueueRecord(created, tenantId));
          } catch {
            // Skip duplicate slug collisions during one-time legacy import
          }
        }
        if (migrated.length > 0) return migrated;
      }
    }

    return rows.map((r) => normalizeQueueRecord(r, tenantId));
  } catch (err: any) {
    if (isMissingTableError(err)) {
      const legacy = await loadLegacyWorkspaceQueues(tenantId);
      return legacy.map((q) => normalizeQueueRecord(q, tenantId));
    }
    throw err;
  }
}

async function findTenantQueue(tenantId: string, idOrSlug: string): Promise<any | null> {
  try {
    const found = await globalPrisma.workQueue.findFirst({
      where: {
        tenantId,
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
    });
    if (found) return normalizeQueueRecord(found, tenantId);
    // Trigger one-time migration if empty
    const all = await listTenantQueues(tenantId);
    return all.find((q) => q.id === idOrSlug || q.slug === idOrSlug) || null;
  } catch (err: any) {
    if (isMissingTableError(err)) {
      const legacy = await loadLegacyWorkspaceQueues(tenantId);
      const found = legacy.find((q) => q.id === idOrSlug || q.slug === idOrSlug);
      return found ? normalizeQueueRecord(found, tenantId) : null;
    }
    throw err;
  }
}

async function upsertTenantQueue(tenantId: string, queueData: any): Promise<any> {
  const norm = normalizeQueueRecord(queueData, tenantId);
  try {
    // Ensure slug uniqueness per tenant
    const slugConflict = await globalPrisma.workQueue.findFirst({
      where: { tenantId, slug: norm.slug, NOT: { id: norm.id } },
      select: { id: true },
    });
    if (slugConflict) {
      norm.slug = `${norm.slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const saved = await globalPrisma.workQueue.upsert({
      where: { id: norm.id },
      update: {
        name: norm.name,
        slug: norm.slug,
        description: norm.description,
        iconName: norm.iconName,
        isGlobal: norm.isGlobal,
        isUnifiedQueue: norm.isUnifiedQueue,
        moduleId: norm.moduleId,
        moduleName: norm.moduleName,
        moduleIds: norm.moduleIds,
        queueConfig: norm.queueConfig,
        routingStrategy: norm.routingStrategy,
        assignedTeamIds: norm.assignedTeamIds,
        allowedRoleIds: norm.allowedRoleIds,
        includeRoutedRecords: norm.includeRoutedRecords,
        lastAssignedIndex: norm.lastAssignedIndex,
        version: norm.version,
        versions: norm.versions,
        status: norm.status,
      },
      create: {
        id: norm.id,
        tenantId,
        name: norm.name,
        slug: norm.slug,
        description: norm.description,
        iconName: norm.iconName,
        isGlobal: norm.isGlobal,
        isUnifiedQueue: norm.isUnifiedQueue,
        moduleId: norm.moduleId,
        moduleName: norm.moduleName,
        moduleIds: norm.moduleIds,
        queueConfig: norm.queueConfig,
        routingStrategy: norm.routingStrategy,
        assignedTeamIds: norm.assignedTeamIds,
        allowedRoleIds: norm.allowedRoleIds,
        includeRoutedRecords: norm.includeRoutedRecords,
        lastAssignedIndex: norm.lastAssignedIndex,
        version: norm.version,
        versions: norm.versions,
        status: norm.status,
      },
    });
    return normalizeQueueRecord(saved, tenantId);
  } catch (err: any) {
    if (isMissingTableError(err)) {
      const existing = await loadLegacyWorkspaceQueues(tenantId);
      const idx = existing.findIndex((q) => q.id === norm.id);
      if (idx >= 0) existing[idx] = norm;
      else existing.unshift(norm);
      await saveLegacyWorkspaceQueues(tenantId, existing);
      return norm;
    }
    throw err;
  }
}

async function deleteTenantQueue(tenantId: string, queueId: string): Promise<boolean> {
  try {
    const existing = await globalPrisma.workQueue.findFirst({ where: { id: queueId, tenantId } });
    if (!existing) return false;
    await globalPrisma.workQueue.delete({ where: { id: queueId } });
    return true;
  } catch (err: any) {
    if (isMissingTableError(err)) {
      const existing = await loadLegacyWorkspaceQueues(tenantId);
      const next = existing.filter((q) => q.id !== queueId);
      if (next.length === existing.length) return false;
      await saveLegacyWorkspaceQueues(tenantId, next);
      return true;
    }
    throw err;
  }
}

// ---------- RBAC & Queue Visibility Helpers ----------

function isUserAdminOrSuper(user: any): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || user.isApiKey) return true;
  const rawRole = String(user.role || user.roleId || '').toLowerCase();
  return rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin';
}

function getAllowedQueueIdsForUser(user: any): string[] | null {
  if (!user || isUserAdminOrSuper(user)) return null;
  const allowed = user.effectivePolicies?.workflowPolicies?.allowedQueueIds;
  if (Array.isArray(allowed) && allowed.length > 0) {
    return allowed;
  }
  return null;
}

function canUserAccessQueue(user: any, queue: any): boolean {
  if (!user || isUserAdminOrSuper(user)) return true;

  // 1. Check workflowPolicies.allowedQueueIds
  const allowedIds = getAllowedQueueIdsForUser(user);
  if (allowedIds && !allowedIds.includes(queue.id) && !(queue.slug && allowedIds.includes(queue.slug))) {
    return false;
  }

  // 2. Check queue.allowedRoleIds
  if (Array.isArray(queue.allowedRoleIds) && queue.allowedRoleIds.length > 0) {
    const userRoles = new Set<string>(
      [
        user.roleId,
        user.role,
        ...(Array.isArray(user.permissionGroupIds) ? user.permissionGroupIds : []),
      ]
        .filter(Boolean)
        .map((r) => String(r))
    );
    const hasMatchingRole = queue.allowedRoleIds.some((rid: string) => userRoles.has(String(rid)));
    if (!hasMatchingRole) return false;
  }

  return true;
}

// ---------- Condition & SLA Evaluation Engine ----------

function resolveRecordField(record: any, fieldId: string, user?: any): any {
  if (!fieldId) return undefined;
  if (fieldId === 'currentUser.memberId') return user?.memberId || user?.cuid || user?.uid || user?.id;
  if (fieldId === 'currentUser.id') return user?.uid || user?.id || user?.memberId;
  if (fieldId === 'id') return record.id;
  if (fieldId === 'moduleId') return record.moduleId;
  if (fieldId === 'status') return record.status ?? record.data?.status;
  if (fieldId === 'priority') return record.priority ?? record.data?.priority;
  if (fieldId === 'assigneeId') return record.assigneeId ?? record.data?.assigneeId;
  if (fieldId === 'title') return record.title ?? record.data?.title ?? record.data?.name;
  if (fieldId === 'createdAt') return record.createdAt;
  if (fieldId === 'updatedAt') return record.updatedAt;
  if (record[fieldId] !== undefined) return record[fieldId];
  if (record.data && record.data[fieldId] !== undefined) return record.data[fieldId];
  return undefined;
}

function evaluateConditionRule(rule: any, record: any, user?: any): boolean {
  if (!rule) return true;
  if (rule.type === 'group' && Array.isArray(rule.rules)) {
    if (rule.rules.length === 0) return true;
    const isOr = String(rule.logicalOperator || 'AND').toUpperCase() === 'OR';
    return isOr
      ? rule.rules.some((r: any) => evaluateConditionRule(r, record, user))
      : rule.rules.every((r: any) => evaluateConditionRule(r, record, user));
  }

  if (!rule.fieldId) return true;
  const actual = resolveRecordField(record, rule.fieldId, user);
  let expected = rule.value;
  if (typeof expected === 'string' && expected.startsWith('currentUser.')) {
    expected = resolveRecordField(record, expected, user);
  }

  const op = String(rule.operator || 'equals').toLowerCase();
  const actualStr = actual === null || actual === undefined ? '' : String(actual).trim().toLowerCase();
  const expectedStr = expected === null || expected === undefined ? '' : String(expected).trim().toLowerCase();

  switch (op) {
    case 'equals':
    case '=':
      return actualStr === expectedStr;
    case 'not_equals':
    case '!=':
      return actualStr !== expectedStr;
    case 'contains':
      return actualStr.includes(expectedStr);
    case 'not_contains':
      return !actualStr.includes(expectedStr);
    case 'in': {
      const list = Array.isArray(expected)
        ? expected.map((v) => String(v).trim().toLowerCase())
        : expectedStr.split(',').map((s) => s.trim()).filter(Boolean);
      return list.includes(actualStr);
    }
    case 'not_in': {
      const list = Array.isArray(expected)
        ? expected.map((v) => String(v).trim().toLowerCase())
        : expectedStr.split(',').map((s) => s.trim()).filter(Boolean);
      return !list.includes(actualStr);
    }
    case 'greater_than':
    case '>': {
      const aNum = Number(actual);
      const eNum = Number(expected);
      if (!Number.isNaN(aNum) && !Number.isNaN(eNum)) return aNum > eNum;
      return new Date(actual).getTime() > new Date(expected).getTime();
    }
    case 'less_than':
    case '<': {
      const aNum = Number(actual);
      const eNum = Number(expected);
      if (!Number.isNaN(aNum) && !Number.isNaN(eNum)) return aNum < eNum;
      return new Date(actual).getTime() < new Date(expected).getTime();
    }
    case 'is_empty':
      return actual === null || actual === undefined || actualStr === '';
    case 'not_empty':
    case 'is_not_empty':
      return actual !== null && actual !== undefined && actualStr !== '';
    default:
      return true;
  }
}

function computeSlaMetadata(record: any, slaMinutes?: number, slaWarningPercent = 75) {
  if (!slaMinutes || slaMinutes <= 0) {
    return { slaStatus: 'none' as const, slaElapsedMinutes: 0, slaRemainingMinutes: null as number | null };
  }
  const statusLower = String(record.status || record.data?.status || '').toLowerCase();
  const isTerminal = ['completed', 'closed', 'resolved', 'done', 'cancelled'].includes(statusLower);
  const startIso = record.data?.routedToQueueAt || record.createdAt;
  const startMs = startIso ? new Date(startIso).getTime() : Date.now();
  const elapsedMinutes = Math.max(0, Math.round((Date.now() - startMs) / 60000));
  const remainingMinutes = slaMinutes - elapsedMinutes;

  if (isTerminal) {
    return { slaStatus: 'completed' as const, slaElapsedMinutes: elapsedMinutes, slaRemainingMinutes: remainingMinutes };
  }
  if (remainingMinutes <= 0) {
    return { slaStatus: 'breached' as const, slaElapsedMinutes: elapsedMinutes, slaRemainingMinutes: remainingMinutes };
  }
  const warnAt = slaMinutes * (slaWarningPercent / 100);
  if (elapsedMinutes >= warnAt) {
    return { slaStatus: 'at_risk' as const, slaElapsedMinutes: elapsedMinutes, slaRemainingMinutes: remainingMinutes };
  }
  return { slaStatus: 'on_track' as const, slaElapsedMinutes: elapsedMinutes, slaRemainingMinutes: remainingMinutes };
}

function sortQueueRecords(records: any[], sortKey: string, sortDir: 'asc' | 'desc') {
  const mult = sortDir === 'asc' ? 1 : -1;
  return [...records].sort((a, b) => {
    const valA = resolveRecordField(a, sortKey);
    const valB = resolveRecordField(b, sortKey);

    if (sortKey === 'priority') {
      const wA = PRIORITY_WEIGHT[String(valA || '').toLowerCase()] || 0;
      const wB = PRIORITY_WEIGHT[String(valB || '').toLowerCase()] || 0;
      if (wA !== wB) return (wA - wB) * mult;
    }

    if (sortKey === 'createdAt' || sortKey === 'updatedAt' || sortKey === 'routedToQueueAt') {
      const tA = valA ? new Date(valA).getTime() : 0;
      const tB = valB ? new Date(valB).getTime() : 0;
      return (tA - tB) * mult;
    }

    const nA = Number(valA);
    const nB = Number(valB);
    if (valA !== '' && valB !== '' && !Number.isNaN(nA) && !Number.isNaN(nB)) {
      return (nA - nB) * mult;
    }

    return String(valA || '').localeCompare(String(valB || '')) * mult;
  });
}

async function evaluateQueueItems(tenantId: string, queue: any, user?: any, search?: string) {
  const targetModuleIds: string[] = queue.isUnifiedQueue
    ? (Array.isArray(queue.moduleIds) ? queue.moduleIds.filter(Boolean) : [])
    : (queue.moduleId ? [queue.moduleId] : (Array.isArray(queue.moduleIds) ? queue.moduleIds.filter(Boolean) : []));

  const whereClause: any = { tenantId };
  if (targetModuleIds.length > 0) {
    whereClause.moduleId = { in: targetModuleIds };
  }

  const rawRecords = await globalPrisma.record.findMany({
    where: whereClause,
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const cond = normalizeConditions(queue.queueConfig?.conditions);
  const hasRules = Array.isArray(cond.rules) && cond.rules.length > 0;
  const includeRouted = queue.includeRoutedRecords !== false;
  const slaMinutes = queue.queueConfig?.slaMinutes;
  const slaWarningPercent = queue.queueConfig?.slaWarningPercent ?? 75;
  const searchLower = (search || '').trim().toLowerCase();

  const matched: any[] = [];
  for (const r of rawRecords) {
    const rec: any = {
      ...r,
      data: (r.data && typeof r.data === 'object') ? r.data : {},
      title: (r.data as any)?.title || (r.data as any)?.name || r.id,
      priority: (r.data as any)?.priority || null,
    };

    const isExplicitlyRouted =
      includeRouted &&
      (rec.data?.queueId === queue.id || (queue.slug && rec.data?.queueId === queue.slug));

    const matchesCond = !hasRules || evaluateConditionRule(cond, rec, user);
    if (!matchesCond && !isExplicitlyRouted) continue;

    if (searchLower) {
      const hay = `${rec.id} ${rec.title} ${rec.status || ''} ${rec.priority || ''}`.toLowerCase();
      if (!hay.includes(searchLower)) continue;
    }

    const sla = computeSlaMetadata(rec, slaMinutes, slaWarningPercent);
    matched.push({ ...rec, _sla: sla });
  }

  const sortKey = queue.queueConfig?.defaultSort?.key || 'createdAt';
  const sortDir: 'asc' | 'desc' = queue.queueConfig?.defaultSort?.direction === 'asc' ? 'asc' : 'desc';
  return sortQueueRecords(matched, sortKey, sortDir);
}

// ---------- Dependency / Where-Used Discovery ----------

async function findQueueDependencies(tenantId: string, queue: any) {
  const deps: Array<{
    id: string;
    name: string;
    type: 'module' | 'workspace' | 'automation' | 'workflow' | 'role';
    url?: string;
    detail?: string;
  }> = [];

  try {
    // 1. Tenant Navigation Menu
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuConfig: true },
    });
    const walkMenu = (items: any[], prefix = '') => {
      for (const it of items || []) {
        const matches =
          it.id === queue.id ||
          it.queueId === queue.id ||
          (queue.slug && it.to === `/workspace/queues/${queue.slug}`) ||
          (queue.slug && it.to?.includes(`queueId=${queue.slug}`)) ||
          (queue.id && it.to?.includes(`queueId=${queue.id}`));
        if (matches && !deps.some((d) => d.id === `nav_${it.id}`)) {
          deps.push({
            id: `nav_${it.id}`,
            name: `${prefix ? `${prefix} > ` : ''}${it.label || queue.name}`,
            type: 'workspace',
            url: it.to || `/workspace/queues/${queue.slug}`,
            detail: 'Sidebar navigation link',
          });
        }
        if (Array.isArray(it.children)) walkMenu(it.children, it.label || prefix);
      }
    };
    const mc = (tenant?.menuConfig as any) || {};
    const sectionSets = [mc.sections, mc.default?.sections].filter(Array.isArray);
    for (const sections of sectionSets) {
      for (const sec of sections) walkMenu(sec.items || [], sec.title || 'Navigation');
    }

    // 2. Page Canvas widgets & target modules
    const modules = await globalPrisma.module.findMany({
      where: { tenantId },
      select: { id: true, name: true, type: true, config: true },
    });
    const targetIds = new Set(
      queue.isUnifiedQueue ? (queue.moduleIds || []) : (queue.moduleId ? [queue.moduleId] : [])
    );
    for (const m of modules) {
      if (targetIds.has(m.id)) {
        deps.push({
          id: `mod_${m.id}`,
          name: m.name,
          type: 'module',
          url: `/workspace/settings/platform-modules/${m.id}/edit`,
          detail: 'Source data module',
        });
      }
      const widgets = (m.config as any)?.widgets;
      if (m.type === 'PAGE' && Array.isArray(widgets)) {
        const used = widgets.some(
          (w: any) =>
            (w.type === 'work-queue' || w.type === 'queue') &&
            (w.properties?.queueId === queue.id || w.properties?.queueId === queue.slug)
        );
        if (used) {
          deps.push({
            id: `page_${m.id}`,
            name: m.name,
            type: 'workspace',
            url: `/workspace/pages/${slugifyQueue(m.name)}`,
            detail: 'Embedded queue widget',
          });
        }
      }
    }

    // 3. Automations referencing ROUTE_TO_QUEUE
    const automations = await globalPrisma.automation.findMany({
      where: { tenantId },
      select: { id: true, name: true, actions: true },
    });
    for (const auto of automations) {
      const actionsStr = JSON.stringify(auto.actions || []);
      if (actionsStr.includes(queue.id) || (queue.slug && actionsStr.includes(`"${queue.slug}"`))) {
        deps.push({
          id: `auto_${auto.id}`,
          name: auto.name,
          type: 'automation',
          url: '/workspace/settings/platform-modules/automation-management',
          detail: 'Routes records to this queue',
        });
      }
    }

    // 4. Workflows referencing ROUTE_TO_QUEUE
    const workflows = await globalPrisma.workflow.findMany({
      where: { tenantId },
      select: { id: true, name: true, nodes: true },
    });
    for (const wf of workflows) {
      const nodesStr = JSON.stringify(wf.nodes || []);
      if (nodesStr.includes(queue.id) || (queue.slug && nodesStr.includes(`"${queue.slug}"`))) {
        deps.push({
          id: `wf_${wf.id}`,
          name: wf.name,
          type: 'workflow',
          url: '/workspace/settings/platform-modules/workflow-management',
          detail: 'Workflow action routes to this queue',
        });
      }
    }
  } catch (err) {
    console.warn('[QueuesAPI] Dependency scan partial error:', err);
  }

  return deps;
}

// ---------- Push Routing Helper (ROUND_ROBIN / LEAST_LOADED) ----------

async function selectAssigneeForRouting(tenantId: string, queue: any): Promise<{ memberId: string | null; nextIndex: number }> {
  const strategy = queue.routingStrategy || 'MANUAL';
  if (strategy === 'MANUAL') {
    return { memberId: null, nextIndex: queue.lastAssignedIndex || 0 };
  }

  let eligibleMembers: Array<{ id: string }> = [];
  if (Array.isArray(queue.assignedTeamIds) && queue.assignedTeamIds.length > 0) {
    const teamMembers = await globalPrisma.teamMember.findMany({
      where: { teamId: { in: queue.assignedTeamIds } },
      select: { memberId: true },
    });
    const memberIds = Array.from(new Set(teamMembers.map((tm) => tm.memberId)));
    if (memberIds.length > 0) {
      eligibleMembers = await globalPrisma.tenantMember.findMany({
        where: { tenantId, id: { in: memberIds }, status: 'ACTIVE' },
        select: { id: true },
        orderBy: { id: 'asc' },
      });
    }
  }

  if (eligibleMembers.length === 0) {
    eligibleMembers = await globalPrisma.tenantMember.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 50,
    });
  }

  if (eligibleMembers.length === 0) {
    return { memberId: null, nextIndex: queue.lastAssignedIndex || 0 };
  }

  if (strategy === 'ROUND_ROBIN') {
    const idx = (Number(queue.lastAssignedIndex) || 0) % eligibleMembers.length;
    return {
      memberId: eligibleMembers[idx].id,
      nextIndex: (idx + 1) % eligibleMembers.length,
    };
  }

  // LEAST_LOADED
  const memberIds = eligibleMembers.map((m) => m.id);
  const openRecords = await globalPrisma.record.findMany({
    where: {
      tenantId,
      assigneeId: { in: memberIds },
      NOT: { status: { in: ['Completed', 'Closed', 'Resolved', 'Cancelled'] } },
    },
    select: { assigneeId: true },
  });
  const loadMap = new Map<string, number>();
  memberIds.forEach((id) => loadMap.set(id, 0));
  openRecords.forEach((r) => {
    if (r.assigneeId) loadMap.set(r.assigneeId, (loadMap.get(r.assigneeId) || 0) + 1);
  });

  let bestId = memberIds[0];
  let bestCount = loadMap.get(bestId) ?? 0;
  for (const id of memberIds) {
    const c = loadMap.get(id) ?? 0;
    if (c < bestCount) {
      bestCount = c;
      bestId = id;
    }
  }
  return { memberId: bestId, nextIndex: queue.lastAssignedIndex || 0 };
}

function buildVersionSnapshot(existing: any, user?: any) {
  const { versions: _v, ...rest } = existing;
  return {
    version: existing.version || 1,
    savedAt: existing.updatedAt || new Date().toISOString(),
    savedBy: user?.email || user?.name || user?.uid || 'system',
    snapshot: rest,
  };
}

// =========================================================================
// ROUTES
// =========================================================================

// GET /api/queues - List all queues for tenant (supports ?status=&moduleId=&search=)
router.get('/', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const queues = await listTenantQueues(tenantId);
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const moduleFilter = typeof req.query.moduleId === 'string' ? req.query.moduleId : '';
    const searchFilter = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const filtered = queues.filter((q) => {
      if (!canUserAccessQueue((req as any).user, q)) return false;
      if (statusFilter && statusFilter !== 'ALL' && q.status !== statusFilter) return false;
      if (moduleFilter) {
        const hasMod = q.moduleId === moduleFilter || (Array.isArray(q.moduleIds) && q.moduleIds.includes(moduleFilter));
        if (!hasMod) return false;
      }
      if (searchFilter) {
        const hay = `${q.name} ${q.description || ''} ${q.slug || ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    });

    res.json(filtered);
  } catch (err: any) {
    console.error('[QueuesAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch queues' });
  }
});

// GET /api/queues/:id - Get single queue
router.get('/:id', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });

    if (!canUserAccessQueue((req as any).user, found)) {
      return res.status(403).json({ error: 'Forbidden: Your role does not have access to this queue' });
    }

    res.json(found);
  } catch (err: any) {
    console.error('[QueuesAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

// GET /api/queues/:id/dependencies - Where-used lineage
router.get('/:id/dependencies', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });

    const dependencies = await findQueueDependencies(tenantId, found);
    res.json({ queueId: found.id, dependencies });
  } catch (err: any) {
    console.error('[QueuesAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: 'Failed to inspect queue dependencies' });
  }
});

// GET /api/queues/:id/items - Server-side evaluated queue items with SLA & pagination
router.get('/:id/items', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });
    if (!canUserAccessQueue((req as any).user, found)) {
      return res.status(403).json({ error: 'Forbidden: Your role does not have access to this queue' });
    }

    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    let items = await evaluateQueueItems(tenantId, found, (req as any).user, search);

    if (typeof req.query.sortBy === 'string' && req.query.sortBy.trim()) {
      const dir = req.query.sortDir === 'asc' ? 'asc' : 'desc';
      items = sortQueueRecords(items, req.query.sortBy.trim(), dir);
    }

    const total = items.length;
    const start = (page - 1) * limit;
    const paged = items.slice(start, start + limit);

    res.json({
      queueId: found.id,
      queueName: found.name,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      items: paged,
    });
  } catch (err: any) {
    console.error('[QueuesAPI] GET /:id/items Error:', err);
    res.status(500).json({ error: 'Failed to evaluate queue items' });
  }
});

// GET /api/queues/:id/metrics - Real-time queue telemetry
router.get('/:id/metrics', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });
    if (!canUserAccessQueue((req as any).user, found)) {
      return res.status(403).json({ error: 'Forbidden: Your role does not have access to this queue' });
    }

    const items = await evaluateQueueItems(tenantId, found, (req as any).user);
    const total = items.length;
    const assigned = items.filter((r) => Boolean(r.assigneeId || r.data?.assigneeId)).length;
    const unassigned = total - assigned;
    const highPriority = items.filter((r) => {
      const p = String(r.priority || r.data?.priority || '').toLowerCase();
      return p === 'high' || p === 'urgent' || p === 'critical';
    }).length;
    const slaBreached = items.filter((r) => r._sla?.slaStatus === 'breached').length;
    const slaAtRisk = items.filter((r) => r._sla?.slaStatus === 'at_risk').length;
    const avgWaitMinutes = total > 0
      ? Math.round(items.reduce((acc, r) => acc + (r._sla?.slaElapsedMinutes || 0), 0) / total)
      : 0;

    res.json({
      queueId: found.id,
      queueName: found.name,
      slaMinutes: found.queueConfig?.slaMinutes ?? null,
      routingStrategy: found.routingStrategy || 'MANUAL',
      total,
      assigned,
      unassigned,
      highPriority,
      slaBreached,
      slaAtRisk,
      avgWaitMinutes,
      computedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[QueuesAPI] GET /:id/metrics Error:', err);
    res.status(500).json({ error: 'Failed to compute queue metrics' });
  }
});

// POST /api/queues/:id/enqueue - Programmatically route a record into a queue
router.post('/:id/enqueue', requireApiScope('execute:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });
    if (!canUserAccessQueue((req as any).user, found)) {
      return res.status(403).json({ error: 'Forbidden: Your role does not have access to this queue' });
    }

    const { recordId, priority, assigneeId: explicitAssigneeId } = req.body || {};
    if (!recordId || typeof recordId !== 'string') {
      return res.status(400).json({ error: 'recordId is required' });
    }

    const existingRecord = await globalPrisma.record.findFirst({
      where: { id: recordId, tenantId },
    });
    if (!existingRecord) {
      return res.status(404).json({ error: 'Record not found in this workspace' });
    }

    let resolvedAssigneeId = explicitAssigneeId ?? existingRecord.assigneeId ?? null;
    if (!resolvedAssigneeId && found.routingStrategy && found.routingStrategy !== 'MANUAL') {
      const routingResult = await selectAssigneeForRouting(tenantId, found);
      resolvedAssigneeId = routingResult.memberId;
      if (routingResult.nextIndex !== found.lastAssignedIndex) {
        await upsertTenantQueue(tenantId, { ...found, lastAssignedIndex: routingResult.nextIndex });
      }
    }

    const mergedData = {
      ...((existingRecord.data as Record<string, any>) || {}),
      queueId: found.id,
      queueName: found.name,
      ...(priority ? { priority } : {}),
      routedToQueueAt: new Date().toISOString(),
    };

    const updatedRecord = await globalPrisma.record.update({
      where: { id: existingRecord.id },
      data: {
        data: mergedData,
        ...(resolvedAssigneeId ? { assigneeId: resolvedAssigneeId } : {}),
      },
    });

    res.json({
      success: true,
      queueId: found.id,
      recordId: updatedRecord.id,
      assigneeId: updatedRecord.assigneeId,
      routingStrategy: found.routingStrategy,
      routedToQueueAt: mergedData.routedToQueueAt,
    });
  } catch (err: any) {
    console.error('[QueuesAPI] POST /:id/enqueue Error:', err);
    res.status(500).json({ error: 'Failed to enqueue record' });
  }
});

// POST /api/queues/:id/claim-next - Atomically claim next highest-priority unassigned item
router.post('/:id/claim-next', requireApiScope('execute:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });
    if (!canUserAccessQueue((req as any).user, found)) {
      return res.status(403).json({ error: 'Forbidden: Your role does not have access to this queue' });
    }

    const user = (req as any).user;
    let targetMemberId: string | null = req.body?.memberId || user?.memberId || null;
    if (!targetMemberId && user?.uid) {
      const member = await globalPrisma.tenantMember.findFirst({
        where: { tenantId, userId: user.uid },
        select: { id: true },
      });
      targetMemberId = member?.id || null;
    }
    if (!targetMemberId) {
      return res.status(400).json({ error: 'Unable to determine assignee memberId' });
    }

    const items = await evaluateQueueItems(tenantId, found, user);
    const unassigned = items.filter((r) => {
      const statusLower = String(r.status || r.data?.status || '').toLowerCase();
      const isTerminal = ['completed', 'closed', 'resolved', 'done', 'cancelled'].includes(statusLower);
      return !isTerminal && !r.assigneeId && !r.data?.assigneeId;
    });

    if (unassigned.length === 0) {
      return res.status(200).json({ claimed: false, message: 'No unassigned items available in this queue' });
    }

    // Prioritize SLA breached first, then priority weight, then oldest
    unassigned.sort((a, b) => {
      const slaScore = (s?: string) => (s === 'breached' ? 3 : s === 'at_risk' ? 2 : 1);
      const sDiff = slaScore(b._sla?.slaStatus) - slaScore(a._sla?.slaStatus);
      if (sDiff !== 0) return sDiff;
      const pA = PRIORITY_WEIGHT[String(a.priority || a.data?.priority || '').toLowerCase()] || 0;
      const pB = PRIORITY_WEIGHT[String(b.priority || b.data?.priority || '').toLowerCase()] || 0;
      if (pA !== pB) return pB - pA;
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    const nextItem = unassigned[0];
    // Atomic optimistic check: only claim if still unassigned
    const claimResult = await globalPrisma.record.updateMany({
      where: { id: nextItem.id, tenantId, assigneeId: null },
      data: { assigneeId: targetMemberId },
    });

    if (claimResult.count === 0) {
      return res.status(409).json({ claimed: false, error: 'Item was just claimed by another teammate. Please retry.' });
    }

    const claimedRecord = await globalPrisma.record.findUnique({ where: { id: nextItem.id } });
    res.json({
      claimed: true,
      queueId: found.id,
      assigneeId: targetMemberId,
      record: claimedRecord,
    });
  } catch (err: any) {
    console.error('[QueuesAPI] POST /:id/claim-next Error:', err);
    res.status(500).json({ error: 'Failed to claim next queue item' });
  }
});

// GET /api/queues/:id/versions - List version history
router.get('/:id/versions', requireApiScope('read:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });

    res.json({
      queueId: found.id,
      currentVersion: found.version || 1,
      versions: Array.isArray(found.versions) ? found.versions : [],
    });
  } catch (err: any) {
    console.error('[QueuesAPI] GET /:id/versions Error:', err);
    res.status(500).json({ error: 'Failed to load queue versions' });
  }
});

// POST /api/queues/:id/rollback - Restore a previous version (Admin / Developer)
router.post('/:id/rollback', authorize('manage:settings'), requireApiScope('write:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const found = await findTenantQueue(tenantId, req.params.id);
    if (!found) return res.status(404).json({ error: 'Queue not found' });

    const targetVersion = Number(req.body?.version);
    const versions = Array.isArray(found.versions) ? found.versions : [];
    const match = versions.find((v: any) => Number(v.version) === targetVersion);
    if (!match || !match.snapshot) {
      return res.status(404).json({ error: `Version ${targetVersion} not found` });
    }

    const nextVersions = [buildVersionSnapshot(found, (req as any).user), ...versions].slice(0, MAX_VERSION_HISTORY);
    const restored = await upsertTenantQueue(tenantId, {
      ...match.snapshot,
      id: found.id,
      tenantId,
      version: (found.version || 1) + 1,
      versions: nextVersions,
    });

    res.json(restored);
  } catch (err: any) {
    console.error('[QueuesAPI] POST /:id/rollback Error:', err);
    res.status(500).json({ error: 'Failed to rollback queue version' });
  }
});

// POST /api/queues - Create or Upsert queue (Admin / Developer)
router.post('/', authorize('manage:settings'), requireApiScope('write:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const { id, name } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Queue name is required' });
    }

    const existing = id ? await findTenantQueue(tenantId, id) : null;
    const nextVersions = existing
      ? [buildVersionSnapshot(existing, (req as any).user), ...(existing.versions || [])].slice(0, MAX_VERSION_HISTORY)
      : [];

    const saved = await upsertTenantQueue(tenantId, {
      ...(existing || {}),
      ...req.body,
      id: existing?.id || id || `queue_${Date.now()}`,
      tenantId,
      name: name.trim(),
      slug: req.body.slug || slugifyQueue(name),
      version: existing ? (existing.version || 1) + 1 : 1,
      versions: nextVersions,
    });

    res.status(existing ? 200 : 201).json(saved);
  } catch (err: any) {
    console.error('[QueuesAPI] POST / Error:', err);
    res.status(500).json({ error: 'Failed to save queue' });
  }
});

// PUT /api/queues/:id - Update queue (Admin / Developer)
router.put('/:id', authorize('manage:settings'), requireApiScope('write:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const { id } = req.params;
    const existing = await findTenantQueue(tenantId, id);

    const nextVersions = existing
      ? [buildVersionSnapshot(existing, (req as any).user), ...(existing.versions || [])].slice(0, MAX_VERSION_HISTORY)
      : [];

    const saved = await upsertTenantQueue(tenantId, {
      ...(existing || {}),
      ...req.body,
      id: existing?.id || id,
      tenantId,
      version: existing ? (existing.version || 1) + 1 : 1,
      versions: nextVersions,
    });

    res.json(saved);
  } catch (err: any) {
    console.error('[QueuesAPI] PUT /:id Error:', err);
    res.status(500).json({ error: 'Failed to update queue' });
  }
});

// PATCH /api/queues/:id/status - Toggle DRAFT / PUBLISHED / ARCHIVED (Admin / Developer)
router.patch('/:id/status', authorize('manage:settings'), requireApiScope('write:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const nextStatus = String(req.body?.status || '').toUpperCase();
    if (!VALID_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status. Expected DRAFT, PUBLISHED, or ARCHIVED.' });
    }

    const existing = await findTenantQueue(tenantId, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Queue not found' });

    const saved = await upsertTenantQueue(tenantId, {
      ...existing,
      status: nextStatus,
    });

    res.json(saved);
  } catch (err: any) {
    console.error('[QueuesAPI] PATCH /:id/status Error:', err);
    res.status(500).json({ error: 'Failed to update queue status' });
  }
});

// DELETE /api/queues/:id - Delete queue with dependency guard (Admin / Developer)
router.delete('/:id', authorize('manage:settings'), requireApiScope('write:queues'), async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const existing = await findTenantQueue(tenantId, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Queue not found' });

    const force = req.query.force === 'true' || req.body?.force === true;
    const dependencies = await findQueueDependencies(tenantId, existing);
    const activeRefs = dependencies.filter((d) => d.type !== 'module');

    if (activeRefs.length > 0 && !force) {
      return res.status(409).json({
        error: `This queue is actively referenced by ${activeRefs.length} workspace asset(s). Pass ?force=true to delete anyway.`,
        requiresForce: true,
        dependencies: activeRefs,
      });
    }

    await deleteTenantQueue(tenantId, existing.id);
    res.json({ success: true, message: 'Queue deleted' });
  } catch (err: any) {
    console.error('[QueuesAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Failed to delete queue' });
  }
});

export default router;
