import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize } from '../middleware/authorize';
import {
  ensureTenantBuilderEntitiesMigrated,
  getActiveRulesForModule,
  buildCrossRecordContextForRules,
  loadCallableRulesRegistry,
  resolveModuleName,
  syncStandaloneToModuleConfig,
} from '../services/builderSyncService';
import {
  validateRecordRules,
  validateExpressionSyntax,
  evaluateRuleWithTrace,
  evaluateCallableRule,
  ValidationRule,
} from '../../src/lib/validationEngine';

const router = Router();

const VALID_STATUSES = new Set(['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED']);
const VALID_RULE_TYPES = new Set(['VALIDATION', 'FUNCTION', 'SCORING']);
const VALID_SWEEP_SCHEDULES = new Set(['off', 'daily', 'weekly', 'monthly']);
const MAX_VERSION_HISTORY = 30;

function normalizeSlug(raw: any): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || null;
}

function flattenModuleFields(layout: any): any[] {
  if (!Array.isArray(layout)) return [];
  const flat: any[] = [];
  const walk = (items: any[]) => {
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (Array.isArray(item.children)) walk(item.children);
      if (Array.isArray(item.fields) && item.type !== 'repeatableGroup' && item.type !== 'sub_module') {
        walk(item.fields);
      }
      if (Array.isArray(item.tabs)) {
        for (const t of item.tabs) {
          if (Array.isArray(t?.children)) walk(t.children);
          if (Array.isArray(t?.fields)) walk(t.fields);
        }
      }
      if (item.id && !['container', 'section', 'group', 'field_group', 'card', 'panel', 'tabs', 'columns', 'grid', 'heading', 'divider', 'spacer', 'callout', 'banner', 'button', 'html'].includes(String(item.type || '').toLowerCase())) {
        flat.push(item);
      }
    }
  };
  walk(layout);
  return flat;
}

async function loadTenantGlobalListsMap(db: any, tenantId: string): Promise<Record<string, any[]>> {
  const map: Record<string, any[]> = {};
  try {
    const lists = await db.globalList.findMany({
      where: { tenantId },
      include: { items: { where: { isActive: true } } },
    });
    for (const l of lists || []) {
      const items = Array.isArray(l.items) ? l.items : [];
      if (l.name) map[l.name] = items;
      if (l.slug) map[l.slug] = items;
      if (l.id) map[l.id] = items;
    }
  } catch {
    // Graceful fallback if tenant has no global lists
  }
  return map;
}

async function findRulesetDependencies(db: any, tenantId: string, ruleset: any) {
  const deps: Array<{
    id: string;
    name: string;
    type: 'module' | 'site' | 'workspace' | 'automation' | 'kpi' | 'report' | 'search' | 'agent';
    url?: string;
    detail?: string;
  }> = [];

  const rulesetId = ruleset.id;

  // 1. Bound Module
  if (ruleset.moduleId) {
    try {
      const mod = await db.module.findFirst({ where: { id: ruleset.moduleId } });
      if (mod) {
        deps.push({
          id: `mod_${mod.id}`,
          name: mod.name,
          type: 'module',
          url: `/workspace/settings/platform-modules/${mod.id}/edit`,
          detail: 'Bound module',
        });
      }
    } catch {
      // ignore
    }
  }

  // 2. Forms referencing this ruleset in schema.settings.postSubmit.validationRulesetId
  try {
    const forms = await db.form.findMany({ where: { tenantId } });
    for (const form of forms || []) {
      const schemaObj = (form.schema && typeof form.schema === 'object' ? form.schema : {}) as any;
      const settings = schemaObj.settings || (form.settings as any) || {};
      const config = (form.config as any) || {};
      const postSubmitId = settings?.postSubmit?.validationRulesetId || config?.postSubmit?.validationRulesetId;
      if (postSubmitId === rulesetId) {
        deps.push({
          id: `form_${form.id}`,
          name: `${form.name} (Form)`,
          type: 'workspace',
          url: '/workspace/settings/platform-modules/forms-library',
          detail: 'Post-submit validation',
        });
      }
    }
  } catch {
    // ignore
  }

  // 3. Workflows referencing this ruleset in nodes or edges
  try {
    const workflows = await db.workflow.findMany({ where: { tenantId } });
    for (const wf of workflows || []) {
      const serialized = JSON.stringify({ nodes: wf.nodes, edges: wf.edges, config: wf.config });
      if (serialized.includes(rulesetId)) {
        deps.push({
          id: `wf_${wf.id}`,
          name: `${wf.name} (Workflow)`,
          type: 'automation',
          url: '/workspace/settings/platform-modules/workflows-library',
          detail: 'Workflow stage guard',
        });
      }
    }
  } catch {
    // ignore
  }

  // 4. Automations referencing this ruleset
  try {
    const automations = await db.automation.findMany({ where: { tenantId } });
    for (const auto of automations || []) {
      const serialized = JSON.stringify({ trigger: auto.trigger, actions: auto.actions, conditions: auto.conditions });
      if (serialized.includes(rulesetId)) {
        deps.push({
          id: `auto_${auto.id}`,
          name: auto.name,
          type: 'automation',
          url: '/workspace/settings/platform-modules/automation-management',
          detail: 'Automation condition guard',
        });
      }
    }
  } catch {
    // ignore
  }

  return deps;
}

function validateRulesPayload(rules: any[]): string | null {
  if (!Array.isArray(rules)) return 'Rules must be an array.';
  for (const r of rules) {
    if (!r || typeof r !== 'object') return 'Each rule must be a valid object.';
    if (r.mode !== 'decision_table' && r.expression && typeof r.expression === 'string') {
      const diag = validateExpressionSyntax(r.expression, []);
      if (!diag.valid) {
        return `Invalid formula in rule "${r.name || 'Untitled'}": ${diag.errors[0]}`;
      }
    }
  }
  return null;
}

// GET /api/validations - List all rules / rulesets
router.get('/', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId, status, scope, ruleType } = req.query;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const where: any = { tenantId };
    if (moduleId) where.moduleId = String(moduleId);
    if (status && VALID_STATUSES.has(String(status).toUpperCase())) {
      where.status = String(status).toUpperCase();
    }
    if (scope && ['GLOBAL', 'MODULE', 'FORM'].includes(String(scope).toUpperCase())) {
      where.scope = String(scope).toUpperCase();
    }
    if (ruleType && VALID_RULE_TYPES.has(String(ruleType).toUpperCase())) {
      where.ruleType = String(ruleType).toUpperCase();
    }

    const rulesets = await db.validationRuleset.findMany({
      where,
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
    });

    const enriched = rulesets.map((r: any) => ({
      ...r,
      moduleName: resolveModuleName(r.moduleId, modulesMap),
    }));

    res.json(enriched);
  } catch (err: any) {
    console.error('[ValidationsAPI] GET / Error:', err);
    res.status(500).json({ error: 'Unable to load rules right now. Please try again.' });
  }
});

// POST /api/validations/reorder - Update execution priority order (Admin only)
router.post('/reorder', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { items } = req.body;

    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'Provide an array of { id, priority } items.' });
    }

    for (const item of items) {
      if (!item?.id || typeof item.priority !== 'number') continue;
      await db.validationRuleset.updateMany({
        where: { id: String(item.id), tenantId },
        data: { priority: Math.max(1, Math.min(9999, Math.round(item.priority))) },
      });
    }

    res.json({ success: true });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /reorder Error:', err);
    res.status(500).json({ error: 'Unable to update rule order.' });
  }
});

// POST /api/validations/evaluate-module/:moduleId - Dry-run validate a payload against all active rules for a module
router.post('/evaluate-module/:moduleId', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId } = req.params;
    const { data = {}, isNewRecord = true, userRole, includeTrace = true } = req.body || {};

    const mod = await db.module.findFirst({ where: { id: moduleId } });
    const config = (mod?.config as any) || {};
    const fields = flattenModuleFields(config.layout || []);
    const activeRules = await getActiveRulesForModule(db, tenantId, moduleId, config.validationRules || []);
    const globalListData = await loadTenantGlobalListsMap(db, tenantId);
    const crossRecordContext = await buildCrossRecordContextForRules(db, tenantId, moduleId, activeRules, undefined, data);

    const results = validateRecordRules(data, activeRules, fields, globalListData, undefined, {
      isNewRecord: Boolean(isNewRecord),
      userRole: userRole || (req.user as any)?.role,
      includeTrace: Boolean(includeTrace),
      crossRecordContext,
    });

    const errors = results.filter((r) => r.enforcement === 'block' || r.severity === 'error');
    const warnings = results.filter((r) => r.severity === 'warning' && r.enforcement !== 'block');
    const info = results.filter((r) => r.severity === 'info');

    res.json({
      valid: errors.length === 0,
      blocked: results.some((r) => r.enforcement === 'block'),
      evaluatedCount: activeRules.length,
      errors,
      warnings,
      info,
      results,
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /evaluate-module/:moduleId Error:', err);
    res.status(500).json({ error: 'Unable to evaluate rules for this module.' });
  }
});

// POST /api/validations/call/:slug - Invoke a Callable Rule (UDF) by slug
router.post('/call/:slug', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const slug = normalizeSlug(req.params.slug);

    if (!slug) {
      return res.status(400).json({ error: 'Invalid function slug.' });
    }

    const ruleset = await db.validationRuleset.findFirst({
      where: {
        tenantId,
        slug,
        status: { notIn: ['PAUSED', 'ARCHIVED'] },
      },
    });

    if (!ruleset) {
      return res.status(404).json({ error: `Callable rule "${slug}" not found.` });
    }

    const rulesArray = Array.isArray(ruleset.rules) ? (ruleset.rules as any[]) : [];
    const primaryRule: ValidationRule | undefined = rulesArray[0];
    if (!primaryRule) {
      return res.status(422).json({ error: `Callable rule "${slug}" has no logic defined.` });
    }

    const inputs = req.body?.inputs ?? req.body?.args ?? req.body ?? {};
    const [globalListData, callableRules] = await Promise.all([
      loadTenantGlobalListsMap(db, tenantId),
      loadCallableRulesRegistry(db, tenantId),
    ]);

    const result = evaluateCallableRule(
      { ...primaryRule, ruleType: primaryRule.ruleType || (ruleset.ruleType as any) || 'FUNCTION' },
      inputs,
      globalListData,
      { callableRules }
    );

    res.json({
      id: ruleset.id,
      slug: ruleset.slug,
      name: ruleset.name,
      ruleType: ruleset.ruleType || 'FUNCTION',
      ...result,
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /call/:slug Error:', err);
    res.status(500).json({ error: 'Unable to execute callable rule.' });
  }
});

// GET /api/validations/:id - Get single rule/ruleset
router.get('/:id', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const ruleset = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    res.json({
      ...ruleset,
      moduleName: resolveModuleName(ruleset.moduleId, modulesMap),
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Unable to load this rule.' });
  }
});

// GET /api/validations/:id/dependencies - Where Used dependency check
router.get('/:id/dependencies', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const ruleset = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    const dependencies = await findRulesetDependencies(db, tenantId, ruleset);
    res.json({ id: ruleset.id, name: ruleset.name, dependencies });
  } catch (err: any) {
    console.error('[ValidationsAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: 'Unable to inspect rule dependencies.' });
  }
});

// GET /api/validations/:id/versions - List version snapshots
router.get('/:id/versions', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const ruleset = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    res.json({
      id: ruleset.id,
      currentVersion: ruleset.version || 1,
      versions: Array.isArray(ruleset.versions) ? ruleset.versions : [],
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] GET /:id/versions Error:', err);
    res.status(500).json({ error: 'Unable to load version history.' });
  }
});

// POST /api/validations/:id/rollback - Restore a prior version snapshot (Admin only)
router.post('/:id/rollback', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { version } = req.body || {};

    const existing = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    const history = Array.isArray(existing.versions) ? (existing.versions as any[]) : [];
    const target = history.find((v) => v.version === Number(version));
    if (!target || !target.snapshot) {
      return res.status(404).json({ error: `Version ${version} not found.` });
    }

    const currentSnapshot = {
      version: existing.version || 1,
      savedAt: new Date().toISOString(),
      savedBy: (req.user as any)?.email || (req.user as any)?.id || 'Admin',
      summary: `Auto-saved before rollback to v${version}`,
      snapshot: {
        name: existing.name,
        description: existing.description,
        scope: existing.scope,
        moduleId: existing.moduleId,
        status: existing.status,
        priority: existing.priority,
        stopOnFirstError: existing.stopOnFirstError,
        effectiveFrom: existing.effectiveFrom,
        effectiveTo: existing.effectiveTo,
        rules: existing.rules,
      },
    };

    const nextHistory = [currentSnapshot, ...history].slice(0, MAX_VERSION_HISTORY);
    const snap = target.snapshot;

    const updated = await db.validationRuleset.update({
      where: { id },
      data: {
        name: snap.name || existing.name,
        description: snap.description ?? existing.description,
        scope: snap.scope || existing.scope,
        moduleId: snap.moduleId ?? null,
        status: snap.status || 'ACTIVE',
        priority: typeof snap.priority === 'number' ? snap.priority : 100,
        stopOnFirstError: Boolean(snap.stopOnFirstError),
        effectiveFrom: snap.effectiveFrom ? new Date(snap.effectiveFrom) : null,
        effectiveTo: snap.effectiveTo ? new Date(snap.effectiveTo) : null,
        rules: Array.isArray(snap.rules) ? snap.rules : [],
        version: (existing.version || 1) + 1,
        versions: nextHistory,
      },
    });

    if (updated.moduleId) {
      await syncStandaloneToModuleConfig(db, tenantId, updated.moduleId);
    }

    res.json(updated);
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /:id/rollback Error:', err);
    res.status(500).json({ error: 'Unable to restore this version.' });
  }
});

// GET /api/validations/:id/analytics - Rule violation analytics & recent activity feed
router.get('/:id/analytics', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const ruleset = await db.validationRuleset.findFirst({ where: { id, tenantId } });
    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    const stats = (ruleset.executionStats && typeof ruleset.executionStats === 'object' ? ruleset.executionStats : {}) as any;
    const totalEvaluations = Number(stats.totalEvaluations || 0);
    const totalViolations = Number(stats.totalViolations || 0);
    const totalBlocks = Number(stats.totalBlocks || 0);
    const passRate = totalEvaluations > 0 ? Math.round(((totalEvaluations - totalViolations) / totalEvaluations) * 100) : 100;
    const fieldCounts = (stats.fieldViolationCounts && typeof stats.fieldViolationCounts === 'object' ? stats.fieldViolationCounts : {}) as Record<string, number>;
    const topFailingFields = Object.entries(fieldCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([fieldId, count]) => ({ fieldId, count }));

    res.json({
      id: ruleset.id,
      totalEvaluations,
      totalViolations,
      totalBlocks,
      passRate,
      lastTriggeredAt: stats.lastTriggeredAt || null,
      topFailingFields,
      recentViolations: Array.isArray(stats.recentViolations) ? stats.recentViolations : [],
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] GET /:id/analytics Error:', err);
    res.status(500).json({ error: 'Unable to load rule analytics.' });
  }
});

// POST /api/validations/:id/scan-records - Bulk dry-run scan existing module records before activating a rule
router.post('/:id/scan-records', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { moduleId: overrideModuleId, rules: overrideRules, limit = 500 } = req.body || {};

    let targetModuleId = overrideModuleId || null;
    let rulesToScan: ValidationRule[] = Array.isArray(overrideRules) ? overrideRules : [];

    if (id !== 'draft') {
      const ruleset = await db.validationRuleset.findFirst({ where: { id, tenantId } });
      if (!ruleset && rulesToScan.length === 0) {
        return res.status(404).json({ error: 'Rule not found.' });
      }
      if (ruleset) {
        if (!targetModuleId) targetModuleId = ruleset.moduleId;
        if (rulesToScan.length === 0 && Array.isArray(ruleset.rules)) {
          rulesToScan = ruleset.rules as any[];
        }
      }
    }

    if (!targetModuleId) {
      return res.status(400).json({ error: 'Select a target module to scan existing records.' });
    }

    const mod = await db.module.findFirst({ where: { id: targetModuleId } });
    if (!mod) {
      return res.status(404).json({ error: 'Target module not found.' });
    }

    const fields = flattenModuleFields(((mod.config as any) || {}).layout || []);
    const globalListData = await loadTenantGlobalListsMap(db, tenantId);
    const maxRows = Math.min(500, Math.max(1, Number(limit) || 500));
    const records = await db.record.findMany({
      where: { moduleId: targetModuleId },
      orderBy: { updatedAt: 'desc' },
      take: maxRows,
    });

    const normalizedRules = rulesToScan.map((r) => ({ ...r, isActive: true, status: 'ACTIVE' as const }));
    const failingRecords: Array<{
      id: string;
      label: string;
      message: string;
      severity: string;
      enforcement: string;
      targetFieldIds?: string[];
    }> = [];

    for (const rec of records) {
      const raw = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, any>;
      const recData = {
        ...raw,
        id: rec.id,
        status: rec.status ?? raw.status,
        assigneeId: raw.assigneeId ?? raw.assignee ?? '',
        priority: raw.priority ?? '',
        dueDate: raw.dueDate ?? '',
        slaDeadline: rec.slaDeadline ? new Date(rec.slaDeadline).toISOString().slice(0, 10) : raw.slaDeadline ?? '',
        slaStatus: rec.slaStatus ?? raw.slaStatus ?? 'MET',
        _record_key: raw._record_key ?? rec.id,
        createdAt: rec.createdAt ? new Date(rec.createdAt).toISOString().slice(0, 10) : '',
        updatedAt: rec.updatedAt ? new Date(rec.updatedAt).toISOString().slice(0, 10) : '',
        createdBy: rec.createdByMemberId ?? raw.createdBy ?? '',
      };
      const errors = validateRecordRules(recData, normalizedRules, fields, globalListData, undefined, {
        isNewRecord: false,
        crossRecordContext: { existingRecords: records, currentRecordId: rec.id },
      });
      if (errors.length > 0) {
        const label =
          recData.name || recData.title || recData.subject || recData._record_key || rec.id.slice(0, 8);
        failingRecords.push({
          id: rec.id,
          label: String(label),
          message: errors[0].message,
          severity: errors[0].severity,
          enforcement: errors[0].enforcement,
          targetFieldIds: errors[0].targetFieldIds,
        });
      }
    }

    res.json({
      moduleId: targetModuleId,
      moduleName: mod.name,
      totalScanned: records.length,
      passedCount: records.length - failingRecords.length,
      failedCount: failingRecords.length,
      failingRecords: failingRecords.slice(0, 50),
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /:id/scan-records Error:', err);
    res.status(500).json({ error: 'Unable to scan existing records.' });
  }
});

// POST /api/validations/:id/sweep - Run a Scheduled Compliance Sweep and record findings (Admin only)
router.post('/:id/sweep', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { limit = 500 } = req.body || {};

    const ruleset = await db.validationRuleset.findFirst({ where: { id, tenantId } });
    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }
    if (!ruleset.moduleId) {
      return res.status(400).json({ error: 'Attach this rule to a module before running a compliance sweep.' });
    }

    const mod = await db.module.findFirst({ where: { id: ruleset.moduleId } });
    if (!mod) {
      return res.status(404).json({ error: 'Target module not found.' });
    }

    const fields = flattenModuleFields(((mod.config as any) || {}).layout || []);
    const [globalListData, callableRules] = await Promise.all([
      loadTenantGlobalListsMap(db, tenantId),
      loadCallableRulesRegistry(db, tenantId),
    ]);
    const maxRows = Math.min(500, Math.max(1, Number(limit) || 500));
    const records = await db.record.findMany({
      where: { moduleId: ruleset.moduleId },
      orderBy: { updatedAt: 'desc' },
      take: maxRows,
    });

    const rawRules: ValidationRule[] = Array.isArray(ruleset.rules) ? (ruleset.rules as any[]) : [];
    const normalizedRules = rawRules.map((r) => ({ ...r, isActive: true, status: 'ACTIVE' as const }));
    const failingRecords: Array<{
      id: string;
      label: string;
      message: string;
      severity: string;
      enforcement: string;
    }> = [];

    for (const rec of records) {
      const raw = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, any>;
      const recData = {
        ...raw,
        id: rec.id,
        status: rec.status ?? raw.status,
        assigneeId: raw.assigneeId ?? raw.assignee ?? '',
        priority: raw.priority ?? '',
        dueDate: raw.dueDate ?? '',
        slaDeadline: rec.slaDeadline ? new Date(rec.slaDeadline).toISOString().slice(0, 10) : raw.slaDeadline ?? '',
        slaStatus: rec.slaStatus ?? raw.slaStatus ?? 'MET',
        _record_key: raw._record_key ?? rec.id,
        createdAt: rec.createdAt ? new Date(rec.createdAt).toISOString().slice(0, 10) : '',
        updatedAt: rec.updatedAt ? new Date(rec.updatedAt).toISOString().slice(0, 10) : '',
        createdBy: rec.createdByMemberId ?? raw.createdBy ?? '',
      };
      const errors = validateRecordRules(recData, normalizedRules, fields, globalListData, undefined, {
        isNewRecord: false,
        crossRecordContext: { existingRecords: records, currentRecordId: rec.id, callableRules },
      });
      if (errors.length > 0) {
        const label = recData.name || recData.title || recData.subject || recData._record_key || rec.id.slice(0, 8);
        failingRecords.push({
          id: rec.id,
          label: String(label),
          message: errors[0].message,
          severity: errors[0].severity,
          enforcement: errors[0].enforcement,
        });
      }
    }

    const nowIso = new Date().toISOString();
    const prevStats = (ruleset.executionStats && typeof ruleset.executionStats === 'object' ? ruleset.executionStats : {}) as any;
    const sweepSummary = {
      ranAt: nowIso,
      ranBy: (req.user as any)?.email || (req.user as any)?.id || 'Admin',
      totalScanned: records.length,
      passedCount: records.length - failingRecords.length,
      failedCount: failingRecords.length,
    };

    await db.validationRuleset.update({
      where: { id: ruleset.id },
      data: {
        executionStats: {
          ...prevStats,
          lastSweep: sweepSummary,
          totalEvaluations: (prevStats.totalEvaluations || 0) + records.length,
          totalViolations: (prevStats.totalViolations || 0) + failingRecords.length,
          lastTriggeredAt: failingRecords.length > 0 ? nowIso : prevStats.lastTriggeredAt || null,
        },
      },
    });

    res.json({
      id: ruleset.id,
      moduleId: ruleset.moduleId,
      moduleName: mod.name,
      ...sweepSummary,
      failingRecords: failingRecords.slice(0, 50),
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /:id/sweep Error:', err);
    res.status(500).json({ error: 'Unable to run compliance sweep.' });
  }
});

// POST /api/validations/:id/evaluate - Headless Rules Evaluation API
router.post('/:id/evaluate', async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { data = {}, isNewRecord = true, userRole, includeTrace = true, ignoreStatus = false } = req.body || {};

    const ruleset = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!ruleset) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    let fields: any[] = [];
    if (ruleset.moduleId) {
      const mod = await db.module.findFirst({ where: { id: ruleset.moduleId } });
      if (mod?.config) {
        fields = flattenModuleFields((mod.config as any).layout || []);
      }
    }

    const globalListData = await loadTenantGlobalListsMap(db, tenantId);
    const rawRules: ValidationRule[] = Array.isArray(ruleset.rules) ? (ruleset.rules as any[]) : [];
    const crossRecordContext = await buildCrossRecordContextForRules(db, tenantId, ruleset.moduleId, rawRules, undefined, data);
    const rulesToRun = ignoreStatus
      ? rawRules.map((r) => ({ ...r, isActive: true, status: 'ACTIVE' as const }))
      : rawRules.map((r) => ({
          ...r,
          status: r.status || (ruleset.status as any) || 'ACTIVE',
          priority: r.priority ?? ruleset.priority ?? 100,
          stopOnFirstError: r.stopOnFirstError ?? ruleset.stopOnFirstError ?? false,
          effectiveFrom: r.effectiveFrom ?? ruleset.effectiveFrom?.toISOString() ?? null,
          effectiveTo: r.effectiveTo ?? ruleset.effectiveTo?.toISOString() ?? null,
        }));

    const results = validateRecordRules(data, rulesToRun, fields, globalListData, undefined, {
      isNewRecord: Boolean(isNewRecord),
      userRole: userRole || (req.user as any)?.role,
      includeTrace: Boolean(includeTrace),
      stopOnFirstError: Boolean(ruleset.stopOnFirstError),
      crossRecordContext,
    });

    const errors = results.filter((r) => r.enforcement === 'block' || r.severity === 'error');
    const warnings = results.filter((r) => r.severity === 'warning' && r.enforcement !== 'block');
    const info = results.filter((r) => r.severity === 'info');

    // Collect merged decision outputs & triggered actions across all evaluated rules
    const outputs: Record<string, any> = {};
    const triggeredActions: any[] = [];
    for (const r of rulesToRun) {
      const tr = evaluateRuleWithTrace(r, data, fields, globalListData, crossRecordContext);
      if (tr.outputs) Object.assign(outputs, tr.outputs);
      if (tr.triggeredActions) {
        triggeredActions.push(
          ...tr.triggeredActions.map((a) => ({
            ruleId: r.id,
            ruleName: r.name,
            branch: tr.valid ? 'pass' : 'fail',
            ...a,
          }))
        );
      }
    }

    res.json({
      id: ruleset.id,
      name: ruleset.name,
      valid: errors.length === 0,
      blocked: results.some((r) => r.enforcement === 'block'),
      evaluatedCount: rulesToRun.length,
      outputs,
      triggeredActions,
      errors,
      warnings,
      info,
      results,
    });
  } catch (err: any) {
    console.error('[ValidationsAPI] POST /:id/evaluate Error:', err);
    res.status(500).json({ error: 'Unable to evaluate rule against the provided payload.' });
  }
});

// POST /api/validations - Create rule/ruleset (Admin only)
router.post('/', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const {
      name,
      slug,
      description,
      moduleId,
      ruleType,
      scope,
      status,
      sweepSchedule,
      priority,
      stopOnFirstError,
      effectiveFrom,
      effectiveTo,
      rules,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Rule name is required.' });
    }

    const rulesArray = Array.isArray(rules) ? rules : [];
    const validationErr = validateRulesPayload(rulesArray);
    if (validationErr) {
      return res.status(400).json({ error: validationErr });
    }

    const resolvedRuleType = VALID_RULE_TYPES.has(String(ruleType || 'VALIDATION').toUpperCase())
      ? String(ruleType || 'VALIDATION').toUpperCase()
      : 'VALIDATION';
    const resolvedSlug =
      normalizeSlug(slug) ||
      (resolvedRuleType === 'FUNCTION' ? normalizeSlug(String(name)) : null);
    const resolvedModuleId = resolvedRuleType === 'FUNCTION' ? null : (moduleId || null);
    const resolvedScope = resolvedRuleType === 'FUNCTION' ? 'GLOBAL' : (scope || (resolvedModuleId ? 'MODULE' : 'GLOBAL'));
    const resolvedStatus = VALID_STATUSES.has(String(status || 'ACTIVE').toUpperCase())
      ? String(status || 'ACTIVE').toUpperCase()
      : 'ACTIVE';
    const resolvedSweepSchedule = VALID_SWEEP_SCHEDULES.has(String(sweepSchedule || 'off').toLowerCase())
      ? String(sweepSchedule || 'off').toLowerCase()
      : 'off';

    if (resolvedSlug) {
      const conflict = await db.validationRuleset.findFirst({
        where: { tenantId, slug: resolvedSlug },
        select: { id: true, name: true },
      });
      if (conflict) {
        return res.status(409).json({ error: `A callable rule with slug "${resolvedSlug}" already exists ("${conflict.name}").` });
      }
    }

    const ruleset = await db.validationRuleset.create({
      data: {
        tenantId,
        name: String(name).trim(),
        slug: resolvedSlug,
        description: description || '',
        moduleId: resolvedModuleId,
        ruleType: resolvedRuleType,
        scope: resolvedScope,
        status: resolvedStatus,
        sweepSchedule: resolvedSweepSchedule,
        priority: typeof priority === 'number' ? Math.max(1, Math.min(9999, Math.round(priority))) : 100,
        stopOnFirstError: Boolean(stopOnFirstError),
        effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : null,
        effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
        version: 1,
        versions: [],
        executionStats: {},
        rules: rulesArray,
      },
    });

    if (resolvedModuleId) {
      await syncStandaloneToModuleConfig(db, tenantId, resolvedModuleId);
    }

    res.status(201).json(ruleset);
  } catch (err: any) {
    console.error('[ValidationsAPI] POST / Error:', err);
    res.status(500).json({ error: 'Unable to create rule. Please check your inputs and try again.' });
  }
});

// PUT /api/validations/:id - Update rule/ruleset (Admin only + automatic version snapshot)
router.put('/:id', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const {
      name,
      slug,
      description,
      moduleId,
      ruleType,
      scope,
      status,
      sweepSchedule,
      priority,
      stopOnFirstError,
      effectiveFrom,
      effectiveTo,
      rules,
      changeSummary,
    } = req.body;

    const existing = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    if (rules !== undefined) {
      const validationErr = validateRulesPayload(rules);
      if (validationErr) {
        return res.status(400).json({ error: validationErr });
      }
    }

    const nextRuleType =
      ruleType && VALID_RULE_TYPES.has(String(ruleType).toUpperCase())
        ? String(ruleType).toUpperCase()
        : existing.ruleType || 'VALIDATION';
    const nextSlug =
      slug !== undefined
        ? normalizeSlug(slug)
        : existing.slug || (nextRuleType === 'FUNCTION' ? normalizeSlug(name || existing.name) : null);
    const nextModuleId =
      nextRuleType === 'FUNCTION'
        ? null
        : (moduleId !== undefined ? moduleId || null : existing.moduleId);
    const nextScope = nextRuleType === 'FUNCTION' ? 'GLOBAL' : (scope || (nextModuleId ? 'MODULE' : 'GLOBAL'));
    const nextStatus =
      status && VALID_STATUSES.has(String(status).toUpperCase())
        ? String(status).toUpperCase()
        : existing.status || 'ACTIVE';
    const nextSweepSchedule =
      sweepSchedule !== undefined && VALID_SWEEP_SCHEDULES.has(String(sweepSchedule).toLowerCase())
        ? String(sweepSchedule).toLowerCase()
        : existing.sweepSchedule || 'off';

    if (nextSlug && nextSlug !== existing.slug) {
      const conflict = await db.validationRuleset.findFirst({
        where: { tenantId, slug: nextSlug, id: { not: id } },
        select: { id: true, name: true },
      });
      if (conflict) {
        return res.status(409).json({ error: `A callable rule with slug "${nextSlug}" already exists ("${conflict.name}").` });
      }
    }

    // Snapshot previous state into version history
    const prevVersions = Array.isArray(existing.versions) ? (existing.versions as any[]) : [];
    const snapshotEntry = {
      version: existing.version || 1,
      savedAt: new Date().toISOString(),
      savedBy: (req.user as any)?.email || (req.user as any)?.id || 'Admin',
      summary: changeSummary || `Saved version ${existing.version || 1}`,
      snapshot: {
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        ruleType: existing.ruleType,
        scope: existing.scope,
        moduleId: existing.moduleId,
        status: existing.status,
        sweepSchedule: existing.sweepSchedule,
        priority: existing.priority,
        stopOnFirstError: existing.stopOnFirstError,
        effectiveFrom: existing.effectiveFrom,
        effectiveTo: existing.effectiveTo,
        rules: existing.rules,
      },
    };
    const nextVersions = [snapshotEntry, ...prevVersions].slice(0, MAX_VERSION_HISTORY);

    const updated = await db.validationRuleset.update({
      where: { id },
      data: {
        name: name ? String(name).trim() : existing.name,
        slug: nextSlug,
        description: description !== undefined ? description : existing.description,
        moduleId: nextModuleId,
        ruleType: nextRuleType,
        scope: nextScope,
        status: nextStatus,
        sweepSchedule: nextSweepSchedule,
        priority:
          typeof priority === 'number'
            ? Math.max(1, Math.min(9999, Math.round(priority)))
            : existing.priority ?? 100,
        stopOnFirstError:
          stopOnFirstError !== undefined ? Boolean(stopOnFirstError) : existing.stopOnFirstError ?? false,
        effectiveFrom:
          effectiveFrom !== undefined ? (effectiveFrom ? new Date(effectiveFrom) : null) : existing.effectiveFrom,
        effectiveTo:
          effectiveTo !== undefined ? (effectiveTo ? new Date(effectiveTo) : null) : existing.effectiveTo,
        rules: rules !== undefined ? rules : existing.rules,
        version: (existing.version || 1) + 1,
        versions: nextVersions,
      },
    });

    if (existing.moduleId && existing.moduleId !== nextModuleId) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }
    if (nextModuleId) {
      await syncStandaloneToModuleConfig(db, tenantId, nextModuleId);
    }

    res.json(updated);
  } catch (err: any) {
    console.error('[ValidationsAPI] PUT /:id Error:', err);
    res.status(500).json({ error: 'Unable to save rule changes.' });
  }
});

// PATCH /api/validations/:id/status - Quick pause / resume / status change (Admin only)
router.patch('/:id/status', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const rawStatus = String(req.body?.status || '').toUpperCase();

    if (!VALID_STATUSES.has(rawStatus)) {
      return res.status(400).json({ error: 'Invalid status. Use ACTIVE, PAUSED, DRAFT, or ARCHIVED.' });
    }

    const existing = await db.validationRuleset.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    const prevVersions = Array.isArray(existing.versions) ? (existing.versions as any[]) : [];
    const actionLabel =
      rawStatus === 'PAUSED'
        ? 'Temporarily paused rule'
        : rawStatus === 'ACTIVE'
          ? 'Resumed / activated rule'
          : `Changed status to ${rawStatus}`;

    const snapshotEntry = {
      version: existing.version || 1,
      savedAt: new Date().toISOString(),
      savedBy: (req.user as any)?.email || (req.user as any)?.id || 'Admin',
      summary: actionLabel,
      snapshot: {
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        ruleType: existing.ruleType,
        scope: existing.scope,
        moduleId: existing.moduleId,
        status: existing.status,
        sweepSchedule: existing.sweepSchedule,
        priority: existing.priority,
        stopOnFirstError: existing.stopOnFirstError,
        effectiveFrom: existing.effectiveFrom,
        effectiveTo: existing.effectiveTo,
        rules: existing.rules,
      },
    };

    const updated = await db.validationRuleset.update({
      where: { id },
      data: {
        status: rawStatus,
        version: (existing.version || 1) + 1,
        versions: [snapshotEntry, ...prevVersions].slice(0, MAX_VERSION_HISTORY),
      },
    });

    if (updated.moduleId) {
      await syncStandaloneToModuleConfig(db, tenantId, updated.moduleId);
    }

    res.json(updated);
  } catch (err: any) {
    console.error('[ValidationsAPI] PATCH /:id/status Error:', err);
    res.status(500).json({ error: 'Unable to update rule status.' });
  }
});

// DELETE /api/validations/:id - Delete rule/ruleset (Admin only + dependency guard)
router.delete('/:id', authorize('manage:settings'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const force = req.query.force === 'true';

    const existing = await db.validationRuleset.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    if (!force) {
      const deps = await findRulesetDependencies(db, tenantId, existing);
      // Only block on non-module external references (Forms, Workflows, Automations) unless force=true
      const activeConsumers = deps.filter((d) => d.type !== 'module');
      if (activeConsumers.length > 0) {
        return res.status(409).json({
          error: `This rule is actively used by ${activeConsumers.length} ${activeConsumers.length === 1 ? 'item' : 'items'}. Confirm deletion to proceed.`,
          dependencies: deps,
        });
      }
    }

    await db.validationRuleset.delete({
      where: { id },
    });

    if (existing.moduleId) {
      await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
    }

    res.json({ success: true, message: 'Rule deleted.' });
  } catch (err: any) {
    console.error('[ValidationsAPI] DELETE /:id Error:', err);
    res.status(500).json({ error: 'Unable to delete this rule.' });
  }
});

export default router;
