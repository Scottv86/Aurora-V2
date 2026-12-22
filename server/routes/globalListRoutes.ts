import { Router, Response } from 'express';
import crypto from 'crypto';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { AutomationEngine } from '../services/automationEngine';

const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Reference system lists where seeded rows can be safely hidden (Tier 2) vs code-critical Tier 1 lists
const TIER2_HIDEABLE_SYSTEM_LISTS = new Set([
  'Directory Industries',
  'Directory Legal Structures',
  'Directory Relationship Types',
]);

let schemaEnsured = false;
async function ensurePhase2ColumnsOnce() {
  if (schemaEnsured) return;
  schemaEnsured = true;
  try {
    await globalPrisma.$executeRawUnsafe(`
      ALTER TABLE public.global_lists
        ADD COLUMN IF NOT EXISTS config JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE public.global_list_items
        ADD COLUMN IF NOT EXISTS lineage_id UUID,
        ADD COLUMN IF NOT EXISTS is_system_row BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS changed_by TEXT,
        ADD COLUMN IF NOT EXISTS change_note TEXT;
      UPDATE public.global_list_items SET lineage_id = id WHERE lineage_id IS NULL;
      UPDATE public.global_list_items gli
        SET is_system_row = true
        FROM public.global_lists gl
        WHERE gli.list_id = gl.id AND gl.is_system = true AND gli.is_system_row = false;
    `);
  } catch (err: any) {
    console.warn('[GlobalListRoutes] Phase 2 column ensure notice:', err?.message || err);
  }
}

function isValidUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val);
}

function stableJsonStringify(obj: any): string {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(stableJsonStringify).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableJsonStringify(obj[k])).join(',') + '}';
}

function computeLifecycleStatus(item: { isActive?: boolean; is_active?: boolean; validFrom?: any; valid_from?: any; validTo?: any; valid_to?: any }, refTime: Date = new Date()): 'active' | 'scheduled' | 'retired' {
  const isAct = item.isActive ?? item.is_active ?? true;
  if (!isAct) return 'retired';
  const vf = item.validFrom ?? item.valid_from;
  const vt = item.validTo ?? item.valid_to;
  const vfMs = vf ? new Date(vf).getTime() : 0;
  const vtMs = vt ? new Date(vt).getTime() : null;
  const nowMs = refTime.getTime();
  if (vtMs !== null && !isNaN(vtMs) && vtMs <= nowMs) return 'retired';
  if (!isNaN(vfMs) && vfMs > nowMs) return 'scheduled';
  return 'active';
}

function normalizeConfig(rawConfig: any, list: any) {
  const cfg = rawConfig && typeof rawConfig === 'object' ? { ...rawConfig } : {};
  const isSystem = Boolean(list.isSystem ?? list.is_system);
  if (!cfg.governanceMode) {
    cfg.governanceMode = isSystem ? 'append_only' : 'standard';
  }
  if (cfg.allowRetireSystemRows === undefined && isSystem) {
    cfg.allowRetireSystemRows = TIER2_HIDEABLE_SYSTEM_LISTS.has(list.name);
  }
  return cfg;
}

function normalizeListResponse(list: any, activeCount?: number) {
  return {
    id: list.id,
    tenant_id: list.tenantId ?? list.tenant_id,
    name: list.name,
    description: list.description ?? null,
    columns: Array.isArray(list.columns) ? list.columns : [],
    config: normalizeConfig(list.config, list),
    is_system: Boolean(list.isSystem ?? list.is_system),
    created_at: list.createdAt instanceof Date ? list.createdAt.toISOString() : list.createdAt ?? list.created_at,
    item_count: activeCount ?? list._count?.items ?? list.item_count ?? 0,
  };
}

function normalizeItemResponse(item: any, refTime: Date = new Date()) {
  const validFrom = item.validFrom instanceof Date ? item.validFrom.toISOString() : item.validFrom ?? item.valid_from;
  const validTo = item.validTo instanceof Date ? item.validTo.toISOString() : item.validTo ?? item.valid_to ?? null;
  const isActive = item.isActive ?? item.is_active ?? true;
  return {
    id: item.id,
    list_id: item.listId ?? item.list_id,
    tenant_id: item.tenantId ?? item.tenant_id,
    lineage_id: item.lineageId ?? item.lineage_id ?? item.id,
    data: item.data && typeof item.data === 'object' ? item.data : {},
    sort_order: typeof item.sortOrder === 'number' ? item.sortOrder : (item.sort_order ?? 0),
    is_active: isActive,
    is_system_row: Boolean(item.isSystemRow ?? item.is_system_row),
    valid_from: validFrom,
    valid_to: validTo,
    changed_by: item.changedBy ?? item.changed_by ?? null,
    change_note: item.changeNote ?? item.change_note ?? null,
    lifecycle_status: computeLifecycleStatus({ isActive, validFrom, validTo }, refTime),
  };
}

// GET /api/global-lists — Strictly tenant-scoped list directory with currently active item counts
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const now = new Date();
    const lists = await globalPrisma.globalList.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            items: {
              where: {
                isActive: true,
                validFrom: { lte: now },
                OR: [{ validTo: null }, { validTo: { gt: now } }],
              },
            },
          },
        },
      },
    });

    res.json(lists.map((l) => normalizeListResponse(l, l._count?.items ?? 0)));
  } catch (err: any) {
    console.error('[GlobalListRoutes] GET / error:', err);
    res.status(500).json({ error: 'Failed to load lists' });
  }
});

// GET /api/global-lists/lookup?name=... — Tenant-scoped lookup by list name for VLOOKUP/formulas
router.get('/lookup', async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!rawName) return res.status(400).json({ error: 'name query parameter is required' });

    const list = await globalPrisma.globalList.findFirst({
      where: {
        tenantId,
        name: { equals: rawName, mode: 'insensitive' },
      },
    });
    if (!list) return res.status(404).json({ error: 'List not found', rows: [] });

    const now = new Date();
    const items = await globalPrisma.globalListItem.findMany({
      where: {
        listId: list.id,
        tenantId,
        isActive: true,
        validFrom: { lte: now },
        OR: [{ validTo: null }, { validTo: { gt: now } }],
      },
      orderBy: [{ sortOrder: 'asc' }, { validFrom: 'asc' }],
    });

    const columns = Array.isArray(list.columns) ? (list.columns as any[]) : [];
    const idToName: Record<string, string> = {};
    columns.forEach((c: any) => {
      if (c?.id && c?.name) idToName[c.id] = c.name;
    });

    const normalizedItems = items.map((i) => normalizeItemResponse(i, now));
    const rows = normalizedItems.map((item) => {
      const row: Record<string, any> = {};
      const itemData = item.data || {};
      Object.entries(itemData).forEach(([id, val]) => {
        row[id] = val;
        const colName = idToName[id];
        if (colName) {
          row[colName] = val;
        }
      });
      return row;
    });

    res.json({
      list: normalizeListResponse(list, normalizedItems.length),
      items: normalizedItems,
      rows,
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] GET /lookup error:', err);
    res.status(500).json({ error: 'Failed to lookup global list' });
  }
});

// GET /api/global-lists/:id — Fetch list details + items (live, scheduled, historical, or point-in-time)
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const list = await globalPrisma.globalList.findFirst({
      where: { id, tenantId },
    });
    if (!list) return res.status(404).json({ error: 'List not found' });

    const showAllHistory = req.query.showAllHistory === 'true';
    const includeScheduled = req.query.includeScheduled === 'true';
    const referenceDateRaw = typeof req.query.referenceDate === 'string' ? req.query.referenceDate : undefined;
    const includeItemId = typeof req.query.includeItemId === 'string' ? req.query.includeItemId : undefined;
    const refDate = referenceDateRaw && !isNaN(new Date(referenceDateRaw).getTime())
      ? new Date(referenceDateRaw)
      : new Date();

    const where: any = { listId: id, tenantId };
    if (showAllHistory) {
      // Return Active + Scheduled + Retired versions
    } else if (referenceDateRaw && !isNaN(refDate.getTime())) {
      // Point-in-time query (as of refDate)
      where.validFrom = { lte: refDate };
      where.OR = [{ validTo: null }, { validTo: { gt: refDate } }];
    } else if (includeScheduled) {
      // Studio live editing mode: Active + Scheduled rows (validTo is null or in the future)
      where.isActive = true;
      where.OR = [{ validTo: null }, { validTo: { gt: refDate } }];
    } else {
      // Default runtime dropdown lookup: strictly currently active rows
      where.isActive = true;
      where.validFrom = { lte: refDate };
      where.OR = [{ validTo: null }, { validTo: { gt: refDate } }];
    }

    let items = await globalPrisma.globalListItem.findMany({
      where,
      orderBy: showAllHistory
        ? [{ isActive: 'desc' }, { validFrom: 'desc' }, { sortOrder: 'asc' }]
        : [{ sortOrder: 'asc' }, { validFrom: 'asc' }],
    });

    if (includeItemId && isValidUuid(includeItemId) && !items.some((i) => i.id === includeItemId)) {
      const missing = await globalPrisma.globalListItem.findFirst({
        where: { id: includeItemId, listId: id, tenantId },
      });
      if (missing) items = [...items, missing];
    }

    const normalizedItems = items.map((i) => normalizeItemResponse(i, refDate));
    const activeCount = normalizedItems.filter((i) => i.lifecycle_status === 'active').length;

    res.json({
      list: normalizeListResponse(list, activeCount),
      items: normalizedItems,
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] GET /:id error:', err);
    res.status(500).json({ error: 'Failed to load list details' });
  }
});

// GET /api/global-lists/:id/items/:lineageId/timeline — Per-row version history timeline
router.get('/:id/items/:lineageId/timeline', async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id, lineageId } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id) || !isValidUuid(lineageId)) return res.status(400).json({ error: 'Invalid ID' });

    const versions = await globalPrisma.globalListItem.findMany({
      where: {
        listId: id,
        tenantId,
        OR: [{ lineageId }, { id: lineageId }],
      },
      orderBy: { validFrom: 'desc' },
    });

    const now = new Date();
    res.json({
      lineageId,
      versions: versions.map((v) => normalizeItemResponse(v, now)),
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] GET timeline error:', err);
    res.status(500).json({ error: 'Failed to load row timeline' });
  }
});

// GET /api/global-lists/:id/dependencies — Where Used lineage across Modules, Forms, and Platform Registries
router.get('/:id/dependencies', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const list = await globalPrisma.globalList.findFirst({ where: { id, tenantId } });
    if (!list) return res.status(404).json({ error: 'List not found' });

    const dependencies: { id: string; name: string; type: 'module' | 'site' | 'workspace'; url?: string }[] = [];

    const modules = await globalPrisma.module.findMany({
      where: { tenantId },
      select: { id: true, name: true, config: true },
    });

    const scanLayoutForList = (nodes: any[]): string[] => {
      const matchedFields: string[] = [];
      if (!Array.isArray(nodes)) return matchedFields;
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        if (node.globalListId === id) {
          matchedFields.push(node.label || node.name || 'Field');
        }
        if (typeof node.calculationLogic === 'string' && node.calculationLogic.toLowerCase().includes(list.name.toLowerCase())) {
          matchedFields.push(`${node.label || node.name || 'Formula'} (formula)`);
        }
        if (Array.isArray(node.children)) matchedFields.push(...scanLayoutForList(node.children));
        if (Array.isArray(node.fields)) matchedFields.push(...scanLayoutForList(node.fields));
      }
      return matchedFields;
    };

    for (const mod of modules) {
      const cfg: any = mod.config || {};
      const fields = scanLayoutForList(cfg.layout || cfg.fields || []);
      if (fields.length > 0) {
        dependencies.push({
          id: `mod_${mod.id}`,
          name: `${mod.name} (${fields.slice(0, 2).join(', ')}${fields.length > 2 ? ` +${fields.length - 2}` : ''})`,
          type: 'module',
          url: `/workspace/modules/${mod.id}/edit`,
        });
      }
    }

    if ((globalPrisma as any).form) {
      const forms = await (globalPrisma as any).form.findMany({
        where: { tenantId },
        select: { id: true, name: true, schema: true },
      }).catch(() => []);
      for (const form of forms) {
        if (JSON.stringify(form.schema || {}).includes(id)) {
          dependencies.push({
            id: `form_${form.id}`,
            name: `Form: ${form.name}`,
            type: 'workspace',
            url: `/workspace/settings/forms`,
          });
        }
      }
    }

    const peopleOrgSystemNames = [
      'Directory Classifications',
      'Directory Industries',
      'Directory Legal Structures',
      'Directory Relationship Types',
      'Directory Statuses',
    ];
    if (peopleOrgSystemNames.includes(list.name)) {
      dependencies.push({
        id: `sys_people_org_${list.id}`,
        name: 'People & Organisations Directory',
        type: 'workspace',
        url: '/workspace/settings/platform-modules/people-organisations',
      });
    }

    const serviceDeskSystemNames = ['Service Desk Wrap-Up Outcomes', 'Service Desk Interaction Topics'];
    if (serviceDeskSystemNames.includes(list.name)) {
      dependencies.push({
        id: `sys_service_desk_${list.id}`,
        name: 'Service Desk Wrap-Up & Topics',
        type: 'workspace',
        url: '/workspace/settings/platform-modules/service-desk',
      });
    }

    res.json({
      listId: id,
      listName: list.name,
      isSystem: Boolean(list.isSystem),
      dependencies,
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] GET /:id/dependencies error:', err);
    res.status(500).json({ error: 'Failed to inspect list usage' });
  }
});

// POST /api/global-lists — Create a new list + optional initial items transactionally (Admin only)
router.post('/', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });

    const { name, description, columns, config, items, changeNote } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) return res.status(400).json({ error: 'List name is required' });

    const finalColumns = Array.isArray(columns) && columns.length > 0
      ? columns
      : [{ id: `col_${crypto.randomBytes(4).toString('hex')}`, name: 'Title', type: 'text', required: true }];

    const itemsArr = Array.isArray(items) ? items : [];
    const actor = (req as any).user?.email || 'Admin';

    const created = await globalPrisma.$transaction(async (tx) => {
      const list = await tx.globalList.create({
        data: {
          tenantId,
          name: cleanName,
          description: typeof description === 'string' && description.trim() ? description.trim() : null,
          columns: finalColumns,
          config: config && typeof config === 'object' ? config : { governanceMode: 'standard' },
          isSystem: false,
        },
      });

      if (itemsArr.length > 0) {
        const now = new Date();
        await tx.globalListItem.createMany({
          data: itemsArr.map((row: any, index: number) => {
            const newId = crypto.randomUUID();
            const vf = row?.valid_from || row?.validFrom ? new Date(row.valid_from || row.validFrom) : now;
            const vt = row?.valid_to || row?.validTo ? new Date(row.valid_to || row.validTo) : null;
            return {
              id: newId,
              lineageId: newId,
              listId: list.id,
              tenantId,
              data: row && typeof row === 'object' && row.data !== undefined ? row.data : (row || {}),
              sortOrder: index,
              isActive: true,
              isSystemRow: false,
              validFrom: isNaN(vf.getTime()) ? now : vf,
              validTo: vt && !isNaN(vt.getTime()) ? vt : null,
              changedBy: actor,
              changeNote: typeof changeNote === 'string' && changeNote.trim() ? changeNote.trim() : 'Initial creation',
            };
          }),
        });
      }

      return list;
    });

    res.status(201).json(normalizeListResponse(created, itemsArr.length));
  } catch (err: any) {
    console.error('[GlobalListRoutes] POST / error:', err);
    res.status(500).json({ error: err.message || 'Failed to create list' });
  }
});

// PUT /api/global-lists/:id/save — Atomic, SCD Type 2 + Effective Dating + 2-Tier Governance Save (Admin only)
router.put('/:id/save', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const { name, description, columns, config, items, changeNote } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) return res.status(400).json({ error: 'List name is required' });
    if (!Array.isArray(columns) || columns.length === 0) {
      return res.status(400).json({ error: 'At least one column is required' });
    }

    const existingList = await globalPrisma.globalList.findFirst({
      where: { id, tenantId },
    });
    if (!existingList) return res.status(404).json({ error: 'List not found' });

    const existingConfig = normalizeConfig(existingList.config, existingList);
    const nextConfig = config && typeof config === 'object'
      ? { ...existingConfig, ...config }
      : existingConfig;

    // 1. Enforce Locked List Governance
    if (existingConfig.governanceMode === 'locked' && nextConfig.governanceMode === 'locked') {
      return res.status(403).json({
        error: 'This list is locked as read-only reference data. Change its governance mode before editing.',
      });
    }

    // 2. Enforce Column Locks (system list core columns + explicitly is_locked columns)
    const existingCols: any[] = Array.isArray(existingList.columns) ? (existingList.columns as any[]) : [];
    const nextColMap = new Map(columns.map((c: any) => [c.id, c]));
    const lockedColumnIds = new Set<string>();

    for (const oldCol of existingCols) {
      const isCoreSystemCol = Boolean(existingList.isSystem && !oldCol.is_custom && !String(oldCol.id || '').startsWith('col_'));
      const mustLock = Boolean(oldCol.is_locked || isCoreSystemCol);
      if (mustLock) {
        lockedColumnIds.add(oldCol.id);
        const nextCol = nextColMap.get(oldCol.id);
        if (!nextCol) {
          return res.status(400).json({
            error: `Column "${oldCol.name}" is locked and cannot be deleted because downstream features depend on it.`,
          });
        }
        if (nextCol.type !== oldCol.type) {
          return res.status(400).json({
            error: `Column "${oldCol.name}" is locked and its data type cannot be changed.`,
          });
        }
      }
    }

    const actor = (req as any).user?.email || 'Admin';
    const note = typeof changeNote === 'string' && changeNote.trim() ? changeNote.trim() : null;
    const now = new Date();
    const allowRetireSystemRows = Boolean(nextConfig.allowRetireSystemRows);

    const incomingItems: any[] = Array.isArray(items)
      ? items.filter((it) => it && it.is_active !== false && it.isActive !== false)
      : [];

    const result = await globalPrisma.$transaction(async (tx) => {
      const updatedList = await tx.globalList.update({
        where: { id_tenantId: { id, tenantId } },
        data: {
          name: cleanName,
          description: typeof description === 'string' && description.trim() ? description.trim() : null,
          columns,
          config: nextConfig,
        },
      });

      const currentLive = await tx.globalListItem.findMany({
        where: {
          listId: id,
          tenantId,
          isActive: true,
          OR: [{ validTo: null }, { validTo: { gt: now } }],
        },
      });
      const currentMap = new Map(currentLive.map((row) => [row.id, row]));
      const keptExistingIds = new Set<string>();

      for (let idx = 0; idx < incomingItems.length; idx++) {
        const inc = incomingItems[idx];
        const incData = inc.data && typeof inc.data === 'object' ? inc.data : {};
        const incValidFrom = inc.valid_from || inc.validFrom ? new Date(inc.valid_from || inc.validFrom) : now;
        const incValidTo = inc.valid_to || inc.validTo ? new Date(inc.valid_to || inc.validTo) : null;
        const safeValidFrom = isNaN(incValidFrom.getTime()) ? now : incValidFrom;
        const safeValidTo = incValidTo && !isNaN(incValidTo.getTime()) ? incValidTo : null;

        const existing = isValidUuid(inc.id) ? currentMap.get(inc.id) : undefined;

        if (!existing) {
          const newId = crypto.randomUUID();
          await tx.globalListItem.create({
            data: {
              id: newId,
              lineageId: isValidUuid(inc.lineage_id) ? inc.lineage_id : newId,
              listId: id,
              tenantId,
              data: incData,
              sortOrder: idx,
              isActive: true,
              isSystemRow: Boolean(inc.is_system_row && !existingList.isSystem),
              validFrom: safeValidFrom,
              validTo: safeValidTo,
              changedBy: actor,
              changeNote: note,
            },
          });
        } else {
          keptExistingIds.add(existing.id);

          // Enforce Tier-1 / System Row key protection: cannot change `code` or locked key columns on system rows
          if (existing.isSystemRow) {
            const oldData: any = existing.data || {};
            if (oldData.code !== undefined && incData.code !== oldData.code) {
              throw Object.assign(
                new Error(`Cannot change the system code "${oldData.code}" on a protected system row.`),
                { statusCode: 400 }
              );
            }
          }

          const dataChanged = stableJsonStringify(existing.data) !== stableJsonStringify(incData);
          const orderChanged = existing.sortOrder !== idx;
          const validFromChanged = Math.abs(existing.validFrom.getTime() - safeValidFrom.getTime()) > 1000;
          const validToChanged = (existing.validTo?.getTime() ?? null) !== (safeValidTo?.getTime() ?? null);
          const systemFlagChanged = !existingList.isSystem && inc.is_system_row !== undefined && Boolean(inc.is_system_row) !== existing.isSystemRow;

          if (dataChanged) {
            // SCD Type 2: retire old version & create new version sharing the same lineageId
            const lineage = existing.lineageId || existing.id;
            await tx.globalListItem.update({
              where: { id: existing.id },
              data: { isActive: false, validTo: now, changedBy: actor },
            });
            await tx.globalListItem.create({
              data: {
                listId: id,
                tenantId,
                lineageId: lineage,
                data: incData,
                sortOrder: idx,
                isActive: true,
                isSystemRow: existing.isSystemRow,
                validFrom: safeValidFrom > now ? safeValidFrom : now,
                validTo: safeValidTo,
                changedBy: actor,
                changeNote: note,
              },
            });
          } else if (orderChanged || validFromChanged || validToChanged || systemFlagChanged) {
            // Non-destructive metadata/schedule/order update: preserve UUID and history
            await tx.globalListItem.update({
              where: { id: existing.id },
              data: {
                sortOrder: idx,
                validFrom: safeValidFrom,
                validTo: safeValidTo,
                ...(systemFlagChanged ? { isSystemRow: Boolean(inc.is_system_row) } : {}),
                changedBy: actor,
                ...(note ? { changeNote: note } : {}),
              },
            });
          }
        }
      }

      // Check removed rows against 2-Tier System Row Governance
      const removedRows = currentLive.filter((row) => !keptExistingIds.has(row.id));
      for (const rem of removedRows) {
        if (rem.isSystemRow && !allowRetireSystemRows) {
          const label = (rem.data as any)?.label || (rem.data as any)?.code || rem.id;
          throw Object.assign(
            new Error(`"${label}" is a protected core system row and cannot be removed or archived.`),
            { statusCode: 400 }
          );
        }
      }

      if (removedRows.length > 0) {
        await tx.globalListItem.updateMany({
          where: { id: { in: removedRows.map((r) => r.id) }, listId: id, tenantId, isActive: true },
          data: { isActive: false, validTo: now, changedBy: actor, ...(note ? { changeNote: note } : {}) },
        });
      }

      const freshLive = await tx.globalListItem.findMany({
        where: {
          listId: id,
          tenantId,
          isActive: true,
          OR: [{ validTo: null }, { validTo: { gt: now } }],
        },
        orderBy: [{ sortOrder: 'asc' }, { validFrom: 'asc' }],
      });

      return { updatedList, freshLive, removedRows };
    });

    const normalizedLive = result.freshLive.map((i) => normalizeItemResponse(i, now));

    // Fire list-level automation triggers asynchronously (non-blocking)
    const dbForAuto = req.db || globalPrisma;
    if (result.removedRows.length > 0) {
      Promise.allSettled(
        result.removedRows.map((rem) =>
          AutomationEngine.handleListEvent(
            { type: 'LIST_ROW_RETIRED', tenantId, listId: id, listName: result.updatedList.name, row: rem },
            dbForAuto
          )
        )
      ).catch(() => {});
    }
    const newlyAddedCount = incomingItems.filter((it) => !isValidUuid(it.id)).length;
    if (newlyAddedCount > 0 && normalizedLive.length > 0) {
      AutomationEngine.handleListEvent(
        {
          type: 'LIST_ROW_CREATED',
          tenantId,
          listId: id,
          listName: result.updatedList.name,
          row: normalizedLive[normalizedLive.length - 1],
          metadata: { addedCount: newlyAddedCount },
        },
        dbForAuto
      ).catch(() => {});
    } else if (incomingItems.length > 0) {
      AutomationEngine.handleListEvent(
        {
          type: 'LIST_ROW_UPDATED',
          tenantId,
          listId: id,
          listName: result.updatedList.name,
          row: normalizedLive[0],
        },
        dbForAuto
      ).catch(() => {});
    }

    res.json({
      list: normalizeListResponse(result.updatedList, normalizedLive.filter((i) => i.lifecycle_status === 'active').length),
      items: normalizedLive,
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] PUT /:id/save error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to save list' });
  }
});

// POST /api/global-lists/:id/items/:itemId/schedule-replacement — Atomic cutover replacement (Admin only)
router.post('/:id/items/:itemId/schedule-replacement', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id, itemId } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id) || !isValidUuid(itemId)) return res.status(400).json({ error: 'Invalid ID' });

    const { effectiveDate, data, changeNote } = req.body || {};
    const cutover = effectiveDate ? new Date(effectiveDate) : null;
    if (!cutover || isNaN(cutover.getTime())) {
      return res.status(400).json({ error: 'A valid effective date is required.' });
    }
    if (!data || typeof data !== 'object') {
      return res.status(400).json({ error: 'Replacement row data is required.' });
    }

    const current = await globalPrisma.globalListItem.findFirst({
      where: { id: itemId, listId: id, tenantId },
    });
    if (!current) return res.status(404).json({ error: 'Row not found' });

    if (current.isSystemRow) {
      const oldCode = (current.data as any)?.code;
      if (oldCode !== undefined && data.code !== oldCode) {
        return res.status(400).json({ error: `Cannot change system code "${oldCode}" during scheduled replacement.` });
      }
    }

    const actor = (req as any).user?.email || 'Admin';
    const note = typeof changeNote === 'string' && changeNote.trim()
      ? changeNote.trim()
      : `Scheduled cutover for ${cutover.toLocaleDateString()}`;
    const lineage = current.lineageId || current.id;

    const result = await globalPrisma.$transaction(async (tx) => {
      const updatedOld = await tx.globalListItem.update({
        where: { id: current.id },
        data: {
          validTo: cutover,
          changedBy: actor,
        },
      });

      const createdNew = await tx.globalListItem.create({
        data: {
          listId: id,
          tenantId,
          lineageId: lineage,
          data,
          sortOrder: current.sortOrder,
          isActive: true,
          isSystemRow: current.isSystemRow,
          validFrom: cutover,
          validTo: null,
          changedBy: actor,
          changeNote: note,
        },
      });

      return { updatedOld, createdNew };
    });

    // Fire LIST_REPLACEMENT_SCHEDULED automation trigger
    const parentList = await globalPrisma.globalList.findFirst({ where: { id, tenantId }, select: { name: true } });
    AutomationEngine.handleListEvent(
      {
        type: 'LIST_REPLACEMENT_SCHEDULED',
        tenantId,
        listId: id,
        listName: parentList?.name || 'List',
        row: result.createdNew,
        metadata: { effectiveDate: cutover.toISOString(), previousItemId: current.id, changeNote: note },
      },
      req.db || globalPrisma
    ).catch(() => {});

    res.status(201).json({
      previous: normalizeItemResponse(result.updatedOld),
      scheduled: normalizeItemResponse(result.createdNew),
    });
  } catch (err: any) {
    console.error('[GlobalListRoutes] schedule-replacement error:', err);
    res.status(500).json({ error: err.message || 'Failed to schedule replacement' });
  }
});

// POST /api/global-lists/:id/duplicate — Duplicate a list and its active rows (Admin only)
router.post('/:id/duplicate', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const now = new Date();
    const source = await globalPrisma.globalList.findFirst({
      where: { id, tenantId },
      include: {
        items: {
          where: { isActive: true, validFrom: { lte: now }, OR: [{ validTo: null }, { validTo: { gt: now } }] },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!source) return res.status(404).json({ error: 'List not found' });

    const newName = typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim()
      : `${source.name} (Copy)`;
    const actor = (req as any).user?.email || 'Admin';

    const created = await globalPrisma.$transaction(async (tx) => {
      const copy = await tx.globalList.create({
        data: {
          tenantId,
          name: newName,
          description: source.description,
          columns: Array.isArray(source.columns)
            ? (source.columns as any[]).map((c) => ({ ...c, is_locked: false }))
            : [],
          config: { ...(source.config as any || {}), governanceMode: 'standard' },
          isSystem: false,
        },
      });

      if (source.items.length > 0) {
        await tx.globalListItem.createMany({
          data: source.items.map((item, idx) => {
            const newId = crypto.randomUUID();
            return {
              id: newId,
              lineageId: newId,
              listId: copy.id,
              tenantId,
              data: (item.data as any) || {},
              sortOrder: idx,
              isActive: true,
              isSystemRow: false,
              validFrom: now,
              changedBy: actor,
              changeNote: `Duplicated from "${source.name}"`,
            };
          }),
        });
      }

      return copy;
    });

    res.status(201).json(normalizeListResponse(created, source.items.length));
  } catch (err: any) {
    console.error('[GlobalListRoutes] POST /:id/duplicate error:', err);
    res.status(500).json({ error: 'Failed to duplicate list' });
  }
});

// POST /api/global-lists/:id/items/:itemId/restore — Restore a retired historical version (Admin only)
router.post('/:id/items/:itemId/restore', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    await ensurePhase2ColumnsOnce();
    const tenantId = req.tenantId;
    const { id, itemId } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id) || !isValidUuid(itemId)) return res.status(400).json({ error: 'Invalid ID' });

    const historical = await globalPrisma.globalListItem.findFirst({
      where: { id: itemId, listId: id, tenantId },
    });
    if (!historical) return res.status(404).json({ error: 'Historical record not found' });

    const maxSort = await globalPrisma.globalListItem.aggregate({
      where: { listId: id, tenantId, isActive: true },
      _max: { sortOrder: true },
    });

    const actor = (req as any).user?.email || 'Admin';
    const restored = await globalPrisma.globalListItem.create({
      data: {
        listId: id,
        tenantId,
        lineageId: historical.lineageId || historical.id,
        data: (historical.data as any) || {},
        sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
        isActive: true,
        isSystemRow: historical.isSystemRow,
        validFrom: new Date(),
        changedBy: actor,
        changeNote: 'Restored from version history',
      },
    });

    res.status(201).json(normalizeItemResponse(restored));
  } catch (err: any) {
    console.error('[GlobalListRoutes] POST /:id/items/:itemId/restore error:', err);
    res.status(500).json({ error: 'Failed to restore historical version' });
  }
});

export async function executeGlobalListConnectorSync(params: {
  listId: string;
  tenantId: string;
  overrideConfig?: Record<string, any>;
  rows?: Record<string, any>[];
  db?: any;
}) {
  await ensurePhase2ColumnsOnce();
  const { listId: id, tenantId, overrideConfig = {}, rows: directRows, db = globalPrisma } = params;

  const list = await globalPrisma.globalList.findFirst({ where: { id, tenantId } });
  if (!list) {
    const err: any = new Error('List not found');
    err.statusCode = 404;
    throw err;
  }

  const existingConfig = normalizeConfig(list.config, list);
  const syncCfg = {
    ...(existingConfig.connectorSync || {}),
    ...overrideConfig,
  };

  if (!syncCfg.tenantConnectorId && !syncCfg.endpointUrl && !Array.isArray(directRows)) {
    const err: any = new Error('Please select a Connector or provide a source endpoint URL first.');
    err.statusCode = 400;
    throw err;
  }

  let connectorName = syncCfg.connectorName || 'External Connector';
  let targetUrl = typeof syncCfg.endpointUrl === 'string' ? syncCfg.endpointUrl.trim() : '';

  if (syncCfg.tenantConnectorId) {
    const tc = await globalPrisma.tenantConnector.findFirst({
      where: { id: syncCfg.tenantConnectorId, tenantId },
      include: { connector: true },
    });
    if (!tc) {
      const err: any = new Error('Selected tenant connector not found');
      err.statusCode = 404;
      throw err;
    }
    connectorName = tc.displayName || tc.connector?.name || connectorName;
    if (!targetUrl && tc.connector?.edgeFunctionUrl) {
      targetUrl = tc.connector.edgeFunctionUrl;
    }
  }

  let sourceRows: Record<string, any>[] = [];
  try {
    if (Array.isArray(directRows)) {
      sourceRows = directRows.filter((r: any) => r && typeof r === 'object');
    } else if (targetUrl) {
      // SSRF guard: only allow public https:// (or http://) URLs, block loopback/private hosts
      let parsed: URL;
      try {
        parsed = new URL(targetUrl);
      } catch {
        const err: any = new Error('Invalid source endpoint URL.');
        err.statusCode = 400;
        throw err;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        const err: any = new Error('Only https:// or http:// source URLs are allowed.');
        err.statusCode = 400;
        throw err;
      }
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        const err: any = new Error('Private or localhost URLs are blocked for security.');
        err.statusCode = 400;
        throw err;
      }

      const fetchRes = await fetch(parsed.toString(), {
        headers: { Accept: 'application/json, text/csv, text/plain' },
        signal: AbortSignal.timeout(15000),
      });
      if (!fetchRes.ok) {
        throw new Error(`Source returned HTTP ${fetchRes.status}`);
      }
      const contentType = (fetchRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const json: any = await fetchRes.json();
        const arr = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.items)
              ? json.items
              : Array.isArray(json?.records)
                ? json.records
                : Array.isArray(json?.results)
                  ? json.results
                  : [];
        sourceRows = arr.filter((r: any) => r && typeof r === 'object');
      } else {
        const text = await fetchRes.text();
        const lines = text.trim().split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
        if (lines.length >= 2) {
          const delim = lines[0].includes('\t') ? '\t' : ',';
          const headers = lines[0].split(delim).map((h) => h.replace(/^["']|["']$/g, '').trim());
          for (let i = 1; i < lines.length; i++) {
            const vals = lines[i].split(delim).map((v) => v.replace(/^["']|["']$/g, '').trim());
            const obj: Record<string, any> = {};
            headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
            sourceRows.push(obj);
          }
        }
      }
    } else {
      const err: any = new Error('Provide a source JSON/CSV endpoint URL on this connector sync configuration.');
      err.statusCode = 400;
      throw err;
    }

    if (sourceRows.length === 0) {
      const err: any = new Error('No rows were returned by the source endpoint.');
      err.statusCode = 400;
      throw err;
    }
  } catch (fetchErr: any) {
    // Persist error status on the list's connectorSync metadata so admins see it in Lists Studio
    const errConfig = {
      ...existingConfig,
      connectorSync: {
        ...syncCfg,
        connectorName,
        endpointUrl: targetUrl || syncCfg.endpointUrl,
        lastSyncedAt: new Date().toISOString(),
        lastSyncStatus: 'error',
        lastSyncMessage: fetchErr?.message || 'Connector sync failed',
      },
    };
    await globalPrisma.globalList.update({
      where: { id_tenantId: { id, tenantId } },
      data: { config: errConfig },
    }).catch(() => {});
    throw fetchErr;
  }

  // Build / merge synced columns (locked) while preserving all existing local custom columns
  const existingCols: any[] = Array.isArray(list.columns) ? (list.columns as any[]) : [];
  const customCols = existingCols.filter((c) => !c.is_synced && (c.is_custom || String(c.id || '').startsWith('col_')));
  const sampleKeys = Object.keys(sourceRows[0]).slice(0, 20);
  const keyField = syncCfg.externalIdField && sampleKeys.includes(syncCfg.externalIdField)
    ? syncCfg.externalIdField
    : sampleKeys[0];

  const syncedCols = sampleKeys.map((k) => {
    const existingMatch = existingCols.find((c) => c.id === k || c.name.toLowerCase() === k.toLowerCase());
    return {
      id: existingMatch?.id || k,
      name: existingMatch?.name || k.replace(/[_-]+/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      type: existingMatch?.type || (typeof sourceRows[0][k] === 'number' ? 'number' : typeof sourceRows[0][k] === 'boolean' ? 'boolean' : 'text'),
      required: k === keyField,
      unique: k === keyField,
      is_locked: true,
      is_synced: true,
    };
  });
  const mergedCols = [...syncedCols, ...customCols.filter((cc) => !syncedCols.some((sc) => sc.id === cc.id))];
  const now = new Date();
  const actor = `Connector: ${connectorName}`;

  const stats = await globalPrisma.$transaction(async (tx) => {
    const currentLive = await tx.globalListItem.findMany({
      where: { listId: id, tenantId, isActive: true, OR: [{ validTo: null }, { validTo: { gt: now } }] },
    });
    const existingByKey = new Map<string, any>();
    for (const row of currentLive) {
      const kVal = (row.data as any)?.[keyField];
      if (kVal !== undefined && kVal !== null && String(kVal).trim() !== '') {
        existingByKey.set(String(kVal).trim(), row);
      }
    }

    const seenIds = new Set<string>();
    let created = 0;
    let updated = 0;

    for (let idx = 0; idx < sourceRows.length; idx++) {
      const src = sourceRows[idx];
      const kVal = String(src[keyField] ?? '').trim();
      const existing = kVal ? existingByKey.get(kVal) : undefined;

      // Map synced keys cleanly while preserving existing custom column values!
      const nextData: Record<string, any> = existing?.data ? { ...(existing.data as any) } : {};
      syncedCols.forEach((sc, sIdx) => {
        nextData[sc.id] = src[sampleKeys[sIdx]];
      });

      if (!existing) {
        const newId = crypto.randomUUID();
        await tx.globalListItem.create({
          data: {
            id: newId,
            lineageId: newId,
            listId: id,
            tenantId,
            data: nextData,
            sortOrder: idx,
            isActive: true,
            isSystemRow: false,
            validFrom: now,
            changedBy: actor,
            changeNote: `Synced from ${connectorName}`,
          },
        });
        created++;
      } else {
        seenIds.add(existing.id);
        if (stableJsonStringify(existing.data) !== stableJsonStringify(nextData)) {
          await tx.globalListItem.update({
            where: { id: existing.id },
            data: { isActive: false, validTo: now, changedBy: actor },
          });
          await tx.globalListItem.create({
            data: {
              listId: id,
              tenantId,
              lineageId: existing.lineageId || existing.id,
              data: nextData,
              sortOrder: idx,
              isActive: true,
              isSystemRow: existing.isSystemRow,
              validFrom: now,
              changedBy: actor,
              changeNote: `Updated by ${connectorName} sync`,
            },
          });
          updated++;
        }
      }
    }

    const staleIds = currentLive.filter((r) => !seenIds.has(r.id) && !r.isSystemRow).map((r) => r.id);
    if (staleIds.length > 0) {
      await tx.globalListItem.updateMany({
        where: { id: { in: staleIds }, listId: id, tenantId, isActive: true },
        data: { isActive: false, validTo: now, changedBy: actor, changeNote: `Removed in ${connectorName} sync` },
      });
    }

    const nextConfig = {
      ...existingConfig,
      connectorSync: {
        ...syncCfg,
        enabled: true,
        connectorName,
        endpointUrl: targetUrl || syncCfg.endpointUrl,
        externalIdField: keyField,
        lastSyncedAt: now.toISOString(),
        lastSyncStatus: 'success',
        lastSyncMessage: `Synced ${sourceRows.length} rows (${created} added, ${updated} updated, ${staleIds.length} retired)`,
        syncedColumnIds: syncedCols.map((c) => c.id),
      },
    };

    await tx.globalList.update({
      where: { id_tenantId: { id, tenantId } },
      data: { columns: mergedCols, config: nextConfig },
    });

    return { total: sourceRows.length, created, updated, retired: staleIds.length, nextConfig };
  });

  // Fire LIST_CONNECTOR_SYNCED automation trigger
  AutomationEngine.handleListEvent(
    {
      type: 'LIST_CONNECTOR_SYNCED',
      tenantId,
      listId: id,
      listName: list.name,
      metadata: { connectorName, ...stats },
    },
    db
  ).catch(() => {});

  return {
    success: true,
    message: stats.nextConfig.connectorSync.lastSyncMessage,
    ...stats,
  };
}

// POST /api/global-lists/:id/sync-connector — Sync external connector rows into a List while locking synced columns & preserving local custom columns
router.post('/:id/sync-connector', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const result = await executeGlobalListConnectorSync({
      listId: id,
      tenantId,
      overrideConfig: req.body || {},
      rows: Array.isArray(req.body?.rows) ? req.body.rows : undefined,
      db: req.db || globalPrisma,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[GlobalListRoutes] sync-connector error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Connector sync failed' });
  }
});

// DELETE /api/global-lists/:id — Protect system lists, archive full snapshot to Recycling Bin, and delete (Admin only)
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context is required' });
    if (!isValidUuid(id)) return res.status(400).json({ error: 'Invalid list ID' });

    const existing = await globalPrisma.globalList.findFirst({
      where: { id, tenantId },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!existing) return res.status(404).json({ error: 'List not found' });
    if (existing.isSystem) {
      return res.status(403).json({ error: 'System lists are required by core Aurora features and cannot be deleted.' });
    }

    const trashModel = (globalPrisma as any).recyclingBinItem;
    if (trashModel) {
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await trashModel.create({
        data: {
          tenantId,
          itemType: 'GLOBAL_LIST',
          itemId: existing.id,
          title: existing.name,
          subtitle: existing.description || `${existing.items.filter((i) => i.isActive).length} rows`,
          payload: {
            id: existing.id,
            name: existing.name,
            description: existing.description,
            columns: existing.columns,
            config: existing.config,
            isSystem: existing.isSystem,
            items: existing.items.map((i) => normalizeItemResponse(i)),
          },
          deletedBy: (req as any).user?.email || 'Admin',
          deletedAt: new Date(),
          expiresAt,
        },
      }).catch((err: any) => console.warn('[GlobalListRoutes] Recycling bin archival warning:', err));
    }

    await globalPrisma.globalList.delete({
      where: { id_tenantId: { id, tenantId } },
    });

    res.json({ success: true, movedToTrash: true });
  } catch (err: any) {
    console.error('[GlobalListRoutes] DELETE /:id error:', err);
    res.status(500).json({ error: 'Failed to delete list' });
  }
});

export default router;
