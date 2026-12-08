import { PLATFORM_MODULES } from '../../src/constants/platformModules';

const migratedTenants = new Set<string>();

export function resolveModuleName(moduleId: string | null | undefined, modulesMap: Map<string, string>): string | undefined {
  if (!moduleId) return undefined;
  if (modulesMap.has(moduleId)) return modulesMap.get(moduleId);
  const platMod = PLATFORM_MODULES.find((pm: any) => pm.id === moduleId);
  return platMod?.name;
}

export function formatFormRowForModule(row: any) {
  const schema = (row.schema && typeof row.schema === 'object') ? (row.schema as Record<string, any>) : {};
  let fields = Array.isArray(schema.fields) ? schema.fields : [];
  let customFields = Array.isArray(schema.customFields) ? schema.customFields : [];

  // Fallback for legacy forms that stored fields in schema.layout
  if (fields.length === 0 && Array.isArray(schema.layout) && schema.layout.length > 0) {
    fields = schema.layout.map((item: any) => ({
      id: item.id,
      type: item.type,
      labelOverride: item.labelOverride ?? item.label ?? item.name,
      placeholderOverride: item.placeholderOverride ?? item.placeholder,
      width: item.width || (item.colSpan === 6 ? 'half' : item.colSpan === 8 ? 'two-thirds' : item.colSpan === 4 ? 'one-third' : item.colSpan === 3 ? 'one-quarter' : 'full'),
      required: Boolean(item.required),
      readOnly: Boolean(item.readOnly),
      hidden: Boolean(item.hidden),
      visibilityRule: item.visibilityRule,
      calculationLogic: item.calculationLogic,
      calculationTriggers: item.calculationTriggers,
      validation: item.validation,
      validationRuleId: item.validationRuleId,
      pdfTemplateId: item.pdfTemplateId,
      prefill: item.prefill,
    }));
    if (customFields.length === 0) {
      customFields = schema.layout.filter((item: any) => item && item.id && item.type);
    }
  }

  const steps = Array.isArray(schema.steps) && schema.steps.length > 0
    ? schema.steps
    : [{ id: 'step-1', title: 'Step 1', fields }];

  const description = row.description ?? schema.description ?? schema.settings?.description ?? '';
  const usage = schema.usage || (row.isGlobal ? 'public_link' : 'workspace_create');

  return {
    ...schema,
    id: row.id,
    moduleId: row.moduleId,
    isGlobal: row.isGlobal,
    name: row.name || schema.name || schema.title || 'Untitled Form',
    title: row.name || schema.title || schema.name || 'Untitled Form',
    description,
    usage,
    isMultistep: Boolean(schema.isMultistep),
    fields,
    steps,
    customFields,
    settings: {
      ...(schema.settings || {}),
      description,
    },
    status: row.status || 'PUBLISHED',
    version: row.version || 1,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export async function ensureTenantBuilderEntitiesMigrated(db: any, tenantId: string, force = false): Promise<Map<string, string>> {
  const modules = await db.module.findMany({ where: { tenantId } });
  const modulesMap = new Map<string, string>();
  for (const m of modules) {
    modulesMap.set(m.id, m.name);
  }

  if (migratedTenants.has(tenantId) && !force) {
    return modulesMap;
  }

  try {
    const [existingForms, existingWorkflows, existingRulesets] = await Promise.all([
      db.form.findMany({ where: { tenantId } }),
      db.workflow.findMany({ where: { tenantId } }),
      db.validationRuleset.findMany({ where: { tenantId } }),
    ]);

    const formsByModule = new Set(existingForms.map((f: any) => f.moduleId).filter(Boolean));
    const workflowsByModule = new Set(existingWorkflows.map((w: any) => w.moduleId).filter(Boolean));
    const rulesetsByModule = new Set(existingRulesets.map((v: any) => v.moduleId).filter(Boolean));

    for (const mod of modules) {
      const cfg = (mod.config && typeof mod.config === 'object') ? (mod.config as any) : {};

      // 1. Migrate embedded forms if none exist in db.form for this module
      if (!formsByModule.has(mod.id) && Array.isArray(cfg.forms) && cfg.forms.length > 0) {
        for (const f of cfg.forms) {
          const formName = f.name || f.title || `${mod.name} Form`;
          const formDesc = f.description || f.settings?.description || '';
          await db.form.create({
            data: {
              tenantId,
              moduleId: mod.id,
              isGlobal: false,
              name: formName,
              description: formDesc,
              status: f.status || 'PUBLISHED',
              version: f.version || 1,
              schema: {
                ...f,
                name: formName,
                title: formName,
                description: formDesc,
              },
            },
          }).catch((e: any) => console.warn('[BuilderSync] Form migration notice:', e.message));
        }
        formsByModule.add(mod.id);
      }

      // 2. Migrate embedded workflows if none exist in db.workflow for this module
      const embeddedWfs = Array.isArray(cfg.workflows) && cfg.workflows.length > 0
        ? cfg.workflows
        : (cfg.workflow && Array.isArray(cfg.workflow.nodes) && cfg.workflow.nodes.length > 0 ? [cfg.workflow] : []);

      if (!workflowsByModule.has(mod.id) && embeddedWfs.length > 0) {
        for (const wf of embeddedWfs) {
          if (!wf || (!Array.isArray(wf.nodes) || wf.nodes.length === 0)) continue;
          await db.workflow.create({
            data: {
              tenantId,
              moduleId: mod.id,
              isGlobal: false,
              name: wf.name || `${mod.name} Lifecycle Workflow`,
              description: wf.description || `State machine and process workflow for ${mod.name}`,
              triggerType: wf.triggerType || 'RECORD_EVENT',
              nodes: wf.nodes || [],
              edges: wf.edges || [],
              status: wf.status || 'PUBLISHED',
              version: wf.version || 1,
            },
          }).catch((e: any) => console.warn('[BuilderSync] Workflow migration notice:', e.message));
        }
        workflowsByModule.add(mod.id);
      }

      // 3. Migrate embedded validationRules if none exist in db.validationRuleset for this module
      if (!rulesetsByModule.has(mod.id) && Array.isArray(cfg.validationRules) && cfg.validationRules.length > 0) {
        await db.validationRuleset.create({
          data: {
            tenantId,
            moduleId: mod.id,
            scope: 'MODULE',
            name: `${mod.name} Validation Rules`,
            description: `Field and record validation rules for ${mod.name}`,
            rules: cfg.validationRules,
          },
        }).catch((e: any) => console.warn('[BuilderSync] Validation migration notice:', e.message));
        rulesetsByModule.add(mod.id);
      }
    }

    migratedTenants.add(tenantId);
  } catch (err) {
    console.warn('[BuilderSync] Migration check warning:', err);
  }

  return modulesMap;
}

export async function syncModuleBuilderEntities(
  db: any,
  tenantId: string,
  moduleId: string,
  moduleName: string,
  configPayload: any
) {
  if (!configPayload || typeof configPayload !== 'object') return;

  // 1. Sync Forms
  if (Array.isArray(configPayload.forms)) {
    const existingForms = await db.form.findMany({ where: { tenantId, moduleId } });
    const incomingForms = configPayload.forms;
    const keptIds = new Set<string>();

    const syncedForms: any[] = [];
    for (const f of incomingForms) {
      const formName = f.name || f.title || `${moduleName} Form`;
      const formDesc = f.description || f.settings?.description || '';
      const match = existingForms.find((ef: any) => ef.id === f.id || (ef.schema as any)?.id === f.id);

      if (match) {
        keptIds.add(match.id);
        const updated = await db.form.update({
          where: { id: match.id },
          data: {
            name: formName,
            description: formDesc,
            isGlobal: false,
            moduleId,
            schema: {
              ...f,
              id: match.id,
              name: formName,
              title: formName,
              description: formDesc,
            },
          },
        });
        syncedForms.push(formatFormRowForModule(updated));
      } else {
        const created = await db.form.create({
          data: {
            tenantId,
            moduleId,
            isGlobal: false,
            name: formName,
            description: formDesc,
            status: f.status || 'PUBLISHED',
            version: 1,
            schema: {
              ...f,
              name: formName,
              title: formName,
              description: formDesc,
            },
          },
        });
        keptIds.add(created.id);
        syncedForms.push(formatFormRowForModule(created));
      }
    }

    // Delete module forms that were removed in ModuleEditor
    for (const ef of existingForms) {
      if (!keptIds.has(ef.id)) {
        await db.form.delete({ where: { id: ef.id } }).catch(() => {});
      }
    }

    configPayload.forms = syncedForms;
  }

  // 2. Sync Workflows
  const incomingWfs = Array.isArray(configPayload.workflows)
    ? configPayload.workflows
    : (configPayload.workflow ? [configPayload.workflow] : null);

  if (incomingWfs) {
    const existingWfs = await db.workflow.findMany({ where: { tenantId, moduleId }, orderBy: { updatedAt: 'desc' } });
    const syncedWfs: any[] = [];

    for (let i = 0; i < incomingWfs.length; i++) {
      const wf = incomingWfs[i];
      if (!wf) continue;
      const match = existingWfs.find((ew: any) => ew.id === wf.id) || (i === 0 ? existingWfs[0] : null);
      const wfName = wf.name || `${moduleName} Workflow`;

      if (match) {
        const updated = await db.workflow.update({
          where: { id: match.id },
          data: {
            name: wfName,
            description: wf.description !== undefined ? wf.description : match.description,
            triggerType: wf.triggerType || match.triggerType || 'RECORD_EVENT',
            nodes: wf.nodes || [],
            edges: wf.edges || [],
            isGlobal: false,
            moduleId,
          },
        });
        syncedWfs.push(updated);
      } else if (Array.isArray(wf.nodes) && wf.nodes.length > 0) {
        const created = await db.workflow.create({
          data: {
            tenantId,
            moduleId,
            isGlobal: false,
            name: wfName,
            description: wf.description || `Workflow for ${moduleName}`,
            triggerType: wf.triggerType || 'RECORD_EVENT',
            nodes: wf.nodes || [],
            edges: wf.edges || [],
            status: 'PUBLISHED',
            version: 1,
          },
        });
        syncedWfs.push(created);
      }
    }

    configPayload.workflows = syncedWfs;
    if (syncedWfs.length > 0) {
      configPayload.workflow = syncedWfs[0];
    }
  }

  // 3. Sync Validation Rules
  if (Array.isArray(configPayload.validationRules)) {
    const existingRulesets = await db.validationRuleset.findMany({
      where: { tenantId, moduleId },
      orderBy: { updatedAt: 'desc' },
    });

    if (existingRulesets.length > 0) {
      await db.validationRuleset.update({
        where: { id: existingRulesets[0].id },
        data: {
          rules: configPayload.validationRules,
          scope: 'MODULE',
          moduleId,
        },
      });
    } else if (configPayload.validationRules.length > 0) {
      await db.validationRuleset.create({
        data: {
          tenantId,
          moduleId,
          scope: 'MODULE',
          name: `${moduleName} Validation Rules`,
          description: `Validation rules for ${moduleName}`,
          rules: configPayload.validationRules,
        },
      });
    }
  }
}

export async function syncStandaloneToModuleConfig(db: any, tenantId: string, moduleId: string | null | undefined) {
  if (!moduleId) return;
  try {
    const mod = await db.module.findFirst({ where: { id: moduleId, tenantId } });
    if (!mod) return;

    const [forms, workflows, rulesets] = await Promise.all([
      db.form.findMany({ where: { tenantId, moduleId }, orderBy: { updatedAt: 'desc' } }),
      db.workflow.findMany({ where: { tenantId, moduleId }, orderBy: { updatedAt: 'desc' } }),
      db.validationRuleset.findMany({ where: { tenantId, moduleId }, orderBy: { updatedAt: 'desc' } }),
    ]);

    const currentConfig = (mod.config && typeof mod.config === 'object') ? (mod.config as any) : {};
    const formattedForms = forms.map(formatFormRowForModule);
    const mergedRules = rulesets.flatMap((r: any) => (Array.isArray(r.rules) ? r.rules : []));

    await db.module.update({
      where: { id: mod.id },
      data: {
        config: {
          ...currentConfig,
          forms: formattedForms,
          workflows,
          workflow: workflows[0] || currentConfig.workflow || undefined,
          validationRules: mergedRules,
        },
      },
    });
  } catch (err) {
    console.warn('[BuilderSync] syncStandaloneToModuleConfig warning:', err);
  }
}

export async function loadGlobalListsForValidation(db: any, tenantId: string): Promise<Record<string, any[]>> {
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

export async function loadCallableRulesRegistry(
  db: any,
  tenantId: string
): Promise<Record<string, { slug: string; name: string; rule: any }>> {
  const registry: Record<string, { slug: string; name: string; rule: any }> = {};
  try {
    const fnRulesets = await db.validationRuleset.findMany({
      where: {
        tenantId,
        status: { notIn: ['DRAFT', 'PAUSED', 'ARCHIVED'] },
        slug: { not: null },
      },
      select: { id: true, name: true, slug: true, ruleType: true, rules: true },
    });
    for (const rs of fnRulesets || []) {
      const slugKey = String(rs.slug || '').trim().toLowerCase();
      if (!slugKey) continue;
      const rsRules = Array.isArray(rs.rules) ? (rs.rules as any[]) : [];
      const primaryRule = rsRules[0];
      if (!primaryRule) continue;
      registry[slugKey] = {
        slug: slugKey,
        name: rs.name || primaryRule.name || slugKey,
        rule: {
          ...primaryRule,
          ruleType: primaryRule.ruleType || rs.ruleType || 'FUNCTION',
        },
      };
    }
  } catch (err) {
    console.warn('[BuilderSync] loadCallableRulesRegistry fallback:', err);
  }
  return registry;
}

export async function buildCrossRecordContextForRules(
  db: any,
  tenantId: string,
  moduleId: string | null | undefined,
  rules: any[],
  currentRecordId?: string,
  recordData?: Record<string, any>
): Promise<{
  existingRecords?: any[];
  currentRecordId?: string;
  relatedModuleRecords?: Record<string, any[]>;
  parentRecord?: Record<string, any> | null;
  callableRules?: Record<string, { slug: string; name: string; rule: any }>;
} | undefined> {
  if (!Array.isArray(rules) || rules.length === 0) return undefined;
  const serialized = JSON.stringify(rules);
  const needsUnique = serialized.includes('IS_UNIQUE') || serialized.includes('"is_unique"');
  const needsParent = serialized.includes('PARENT_FIELD');
  const needsUdf = serialized.includes('RULE(') || serialized.includes('RULE_OUTPUT(');
  const existsMatches = [...serialized.matchAll(/EXISTS_IN_MODULE\([^,]+,\s*['"]([^'"]+)['"]/g)];

  if (!needsUnique && !needsParent && !needsUdf && existsMatches.length === 0) {
    return undefined;
  }

  const ctx: {
    existingRecords?: any[];
    currentRecordId?: string;
    relatedModuleRecords?: Record<string, any[]>;
    parentRecord?: Record<string, any> | null;
    callableRules?: Record<string, { slug: string; name: string; rule: any }>;
  } = { currentRecordId };

  if (needsUdf) {
    ctx.callableRules = await loadCallableRulesRegistry(db, tenantId);
  }

  if (needsUnique && moduleId) {
    try {
      ctx.existingRecords = await db.record.findMany({
        where: { moduleId },
        select: { id: true, data: true },
        take: 1000,
      });
    } catch {
      ctx.existingRecords = [];
    }
  }

  if (needsParent && recordData) {
    const parentId = recordData.parentId || recordData.parentRecordId || recordData.parent_id;
    if (parentId) {
      try {
        const parent = await db.record.findFirst({ where: { id: String(parentId) } });
        ctx.parentRecord = parent ? { ...(parent.data as any), id: parent.id, status: parent.status } : null;
      } catch {
        ctx.parentRecord = null;
      }
    }
  }

  if (existsMatches.length > 0) {
    ctx.relatedModuleRecords = {};
    const targetKeys = [...new Set(existsMatches.map((m) => m[1]))];
    for (const key of targetKeys) {
      try {
        const targetMod = await db.module.findFirst({
          where: { OR: [{ id: key }, { slug: key }, { name: key }] },
        });
        if (targetMod) {
          const recs = await db.record.findMany({
            where: { moduleId: targetMod.id },
            select: { id: true, data: true },
            take: 1000,
          });
          ctx.relatedModuleRecords[key] = recs;
        }
      } catch {
        ctx.relatedModuleRecords[key] = [];
      }
    }
  }

  return ctx;
}

export function recordRuleExecutionTelemetry(
  db: any,
  tenantId: string,
  moduleId: string,
  validationErrors: Array<{ ruleId?: string; ruleName?: string; message: string; severity: string; enforcement: string; targetFieldIds?: string[] }>,
  recordLabel?: string
): void {
  // Fire-and-forget telemetry update so record saves stay fast
  (async () => {
    try {
      const rulesets = await db.validationRuleset.findMany({
        where: {
          tenantId,
          status: { notIn: ['DRAFT', 'PAUSED', 'ARCHIVED'] },
          OR: [{ moduleId }, { scope: 'GLOBAL' }],
        },
        select: { id: true, rules: true, executionStats: true },
      });

      const failedRuleIds = new Set(validationErrors.map((e) => e.ruleId).filter(Boolean));
      const nowIso = new Date().toISOString();

      for (const rs of rulesets || []) {
        const rsRules = Array.isArray(rs.rules) ? (rs.rules as any[]) : [];
        const rsRuleIds = new Set(rsRules.map((r) => r?.id).filter(Boolean));
        const matchingErrors = validationErrors.filter((e) => e.ruleId && rsRuleIds.has(e.ruleId));

        const prev = (rs.executionStats && typeof rs.executionStats === 'object' ? rs.executionStats : {}) as any;
        const fieldCounts: Record<string, number> = { ...(prev.fieldViolationCounts || {}) };
        for (const err of matchingErrors) {
          for (const fid of err.targetFieldIds || []) {
            fieldCounts[fid] = (fieldCounts[fid] || 0) + 1;
          }
        }

        const prevRecent = Array.isArray(prev.recentViolations) ? prev.recentViolations : [];
        const newEntries = matchingErrors.map((err) => ({
          at: nowIso,
          recordLabel: recordLabel || 'Record',
          ruleName: err.ruleName || 'Rule',
          message: err.message,
          severity: err.severity,
          enforcement: err.enforcement,
        }));

        const nextStats = {
          totalEvaluations: (prev.totalEvaluations || 0) + 1,
          totalViolations: (prev.totalViolations || 0) + (matchingErrors.length > 0 ? 1 : 0),
          totalBlocks: (prev.totalBlocks || 0) + (matchingErrors.some((e) => e.enforcement === 'block') ? 1 : 0),
          lastTriggeredAt: matchingErrors.length > 0 ? nowIso : prev.lastTriggeredAt || null,
          fieldViolationCounts: fieldCounts,
          recentViolations: [...newEntries, ...prevRecent].slice(0, 25),
        };

        if (failedRuleIds.size > 0 || (prev.totalEvaluations || 0) % 5 === 0) {
          await db.validationRuleset.update({
            where: { id: rs.id },
            data: { executionStats: nextStats },
          });
        }
      }
    } catch {
      // Never impact record mutations on telemetry errors
    }
  })();
}

export async function getActiveRulesForModule(db: any, tenantId: string, moduleId: string, fallbackRules: any[] = []): Promise<any[]> {
  try {
    await ensureTenantBuilderEntitiesMigrated(db, tenantId);
    const rulesets = await db.validationRuleset.findMany({
      where: {
        tenantId,
        status: { notIn: ['DRAFT', 'PAUSED', 'ARCHIVED'] },
        ruleType: { not: 'FUNCTION' },
        OR: [
          { moduleId },
          { scope: 'GLOBAL' },
        ],
      },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
    });
    if (rulesets.length > 0) {
      return rulesets.flatMap((rs: any) =>
        (Array.isArray(rs.rules) ? rs.rules : []).map((r: any) => ({
          ...r,
          status: r.status || rs.status || 'ACTIVE',
          priority: r.priority ?? rs.priority ?? 100,
          stopOnFirstError: r.stopOnFirstError ?? rs.stopOnFirstError ?? false,
          effectiveFrom: r.effectiveFrom ?? (rs.effectiveFrom ? new Date(rs.effectiveFrom).toISOString() : null),
          effectiveTo: r.effectiveTo ?? (rs.effectiveTo ? new Date(rs.effectiveTo).toISOString() : null),
        }))
      );
    }
  } catch (err) {
    console.warn('[BuilderSync] getActiveRulesForModule fallback:', err);
  }
  return Array.isArray(fallbackRules) ? fallbackRules : [];
}

export async function getActiveWorkflowForModule(db: any, tenantId: string, moduleId: string, fallbackWorkflow?: any): Promise<any> {
  try {
    await ensureTenantBuilderEntitiesMigrated(db, tenantId);
    const wf = await db.workflow.findFirst({
      where: { tenantId, moduleId },
      orderBy: { updatedAt: 'desc' },
    });
    if (wf && Array.isArray(wf.nodes) && wf.nodes.length > 0) {
      return wf;
    }
  } catch (err) {
    console.warn('[BuilderSync] getActiveWorkflowForModule fallback:', err);
  }
  return fallbackWorkflow;
}
