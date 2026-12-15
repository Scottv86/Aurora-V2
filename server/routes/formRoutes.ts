import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import {
  ensureTenantBuilderEntitiesMigrated,
  formatFormRowForModule,
  loadGlobalListsForValidation,
  resolveModuleName,
  syncStandaloneToModuleConfig,
} from '../services/builderSyncService';
import {
  escapeCsvFormulaCell,
  signPrefillToken,
  validateFormSubmissionPayload,
} from '../lib/formSecurity';
import { SecurityScreeningService } from '../services/securityScreening';
import { validateRecordRules } from '../../src/lib/validationEngine';

const router = Router();

const PLATFORM_MODULE_IDS = new Set([
  'people-organisations',
  'pricing-catalog',
  'inventory-manager',
  'transactions',
  'global-lists',
  'documents',
  'service-desk',
  'approvals',
  'queues',
]);

async function validateTenantModuleId(db: any, tenantId: string, moduleId: string | null): Promise<boolean> {
  if (!moduleId) return true;
  if (PLATFORM_MODULE_IDS.has(moduleId)) return true;
  const mod = await db.module.findFirst({ where: { id: moduleId, tenantId }, select: { id: true } });
  return Boolean(mod);
}

function enrichFormRow(f: any, modulesMap: Map<string, string>) {
  const formatted = formatFormRowForModule(f);
  const rawSchema = f.schema && typeof f.schema === 'object' ? { ...(f.schema as any) } : {};
  // Never expose legacy inline _drafts inside form definition payloads
  delete rawSchema._drafts;
  const { _drafts: _ignored, ...cleanFormatted } = formatted as any;
  return {
    ...cleanFormatted,
    ...f,
    usage: formatted.usage,
    isMultistep: formatted.isMultistep,
    fields: formatted.fields,
    steps: formatted.steps,
    customFields: formatted.customFields,
    settings: formatted.settings,
    schema: {
      ...rawSchema,
      usage: formatted.usage,
      isMultistep: formatted.isMultistep,
      fields: formatted.fields,
      steps: formatted.steps,
      customFields: formatted.customFields,
      settings: formatted.settings,
    },
    moduleName: resolveModuleName(f.moduleId, modulesMap),
  };
}

/**
 * Helper: Safely loads submissions from dedicated FormSubmission table, merging legacy Record rows if needed.
 */
async function loadSubmissionsForForm(
  db: any,
  tenantId: string,
  form: any,
  filters?: { status?: string; from?: string; to?: string; limit?: number }
) {
  const limit = Math.min(2000, Math.max(1, Number(filters?.limit) || 500));
  const resultsByRecordId = new Map<string, any>();
  const standaloneSubmissions: any[] = [];

  try {
    const whereSub: any = { tenantId, formId: form.id };
    if (filters?.status) whereSub.status = String(filters.status);
    if (filters?.from || filters?.to) {
      whereSub.createdAt = {};
      if (filters.from) whereSub.createdAt.gte = new Date(filters.from);
      if (filters.to) whereSub.createdAt.lte = new Date(filters.to);
    }

    const rows = await db.formSubmission.findMany({
      where: whereSub,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    for (const s of rows) {
      const normalized = {
        id: s.recordId || s.id,
        submissionId: s.id,
        recordId: s.recordId || null,
        moduleId: s.moduleId,
        status: s.status || 'Submitted',
        customerRef: s.customerRef || s.id.slice(0, 8).toUpperCase(),
        submittedBy: s.submittedByName || s.submittedByEmail || 'Guest User',
        email: s.submittedByEmail || '',
        source: s.source || 'Form Submission',
        paymentStatus: s.paymentStatus || null,
        paymentAmount: s.paymentAmount ?? null,
        invoiceNumber: s.invoiceNumber || null,
        durationSeconds: s.durationSeconds ?? null,
        completedSteps: s.completedSteps ?? null,
        createdAt: s.createdAt,
        data: (s.data && typeof s.data === 'object' ? s.data : {}) as Record<string, any>,
      };
      if (s.recordId) resultsByRecordId.set(s.recordId, normalized);
      else standaloneSubmissions.push(normalized);
    }
  } catch (err: any) {
    console.warn('[FormsAPI] FormSubmission table query fallback:', err?.message || err);
  }

  // Merge any legacy records created before FormSubmission table existed (scoped by moduleId when available)
  try {
    const recordWhere: any = { tenantId };
    if (form.moduleId) recordWhere.moduleId = form.moduleId;
    if (filters?.from || filters?.to) {
      recordWhere.createdAt = {};
      if (filters.from) recordWhere.createdAt.gte = new Date(filters.from);
      if (filters.to) recordWhere.createdAt.lte = new Date(filters.to);
    }

    const candidateRecords = await db.record.findMany({
      where: recordWhere,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    for (const r of candidateRecords) {
      if (resultsByRecordId.has(r.id)) continue;
      const d = r.data && typeof r.data === 'object' ? (r.data as any) : {};
      const matchesForm = d._formId === form.id || (form.moduleId && r.moduleId === form.moduleId && !d._formId);
      if (!matchesForm) continue;
      const recStatus = r.status || d.status || 'Submitted';
      if (filters?.status && String(recStatus) !== String(filters.status)) continue;

      resultsByRecordId.set(r.id, {
        id: r.id,
        submissionId: null,
        recordId: r.id,
        moduleId: r.moduleId,
        status: recStatus,
        customerRef: d._customerRef || d._record_key || r.id.slice(0, 8).toUpperCase(),
        submittedBy: d._submittedByName || d.fullName || d.name || d._submittedByEmail || d.email || 'Workspace / Guest User',
        email: d._submittedByEmail || d.email || '',
        source: d._submissionSource || 'Form Submission',
        paymentStatus: d._paymentStatus || null,
        paymentAmount: d._paymentAmount ?? null,
        invoiceNumber: d._invoiceNumber || null,
        durationSeconds: d._durationSeconds ?? null,
        completedSteps: d._completedSteps ?? null,
        createdAt: r.createdAt,
        data: d,
      });
    }
  } catch (err: any) {
    console.warn('[FormsAPI] Legacy Record submissions merge warning:', err?.message || err);
  }

  return [...standaloneSubmissions, ...Array.from(resultsByRecordId.values())].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * Helper: Safely loads active drafts from dedicated FormDraft table + any legacy inline _drafts.
 */
async function loadDraftsForForm(db: any, tenantId: string, form: any) {
  const byToken = new Map<string, any>();

  try {
    const dbDrafts = await db.formDraft.findMany({
      where: {
        tenantId,
        formId: form.id,
        expiresAt: { gt: new Date() },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    for (const d of dbDrafts) {
      byToken.set(d.token, {
        token: d.token,
        email: d.email || null,
        stepId: d.stepId || null,
        stepIndex: d.stepIndex ?? null,
        data: d.data || {},
        savedAt: d.updatedAt || d.createdAt,
        expiresAt: d.expiresAt,
      });
    }
  } catch {
    // Table may not exist yet prior to migration
  }

  const schemaObj = form?.schema && typeof form.schema === 'object' ? (form.schema as any) : {};
  const legacyMap = schemaObj._drafts && typeof schemaObj._drafts === 'object' ? schemaObj._drafts : {};
  for (const [tok, val] of Object.entries(legacyMap)) {
    if (!byToken.has(tok) && val && typeof val === 'object') {
      byToken.set(tok, val);
    }
  }

  return Array.from(byToken.values()).sort(
    (a: any, b: any) => new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime()
  );
}

// ============================================================================
// GET /api/forms - List all forms for tenant
// ============================================================================
router.get('/', requireApiScope('read:forms'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId } = req.query;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const where: any = { tenantId };
    if (moduleId) {
      where.moduleId = String(moduleId);
    }

    const forms = await db.form.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    res.json(forms.map((f: any) => enrichFormRow(f, modulesMap)));
  } catch (err: any) {
    console.error('[FormsAPI] GET / Error:', err);
    res.status(500).json({ error: 'Failed to fetch forms' });
  }
});

// ============================================================================
// GET /api/forms/:id - Get single form
// ============================================================================
router.get('/:id', requireApiScope('read:forms'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const modulesMap = await ensureTenantBuilderEntitiesMigrated(db, tenantId);

    const form = await db.form.findFirst({
      where: { id, tenantId },
    });

    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    res.json(enrichFormRow(form, modulesMap));
  } catch (err: any) {
    console.error('[FormsAPI] GET /:id Error:', err);
    res.status(500).json({ error: 'Failed to fetch form' });
  }
});

// ============================================================================
// GET /api/forms/:id/impact - Destructive action impact & dependency analysis
// ============================================================================
router.get('/:id/impact', requireApiScope('read:forms'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const form = await db.form.findFirst({ where: { id, tenantId } });
    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const [sites, automations, solutions, drafts] = await Promise.all([
      db.site.findMany({ where: { tenantId }, select: { id: true, name: true, status: true, pages: true } }).catch(() => []),
      db.automation.findMany({ where: { tenantId }, select: { id: true, name: true, status: true, trigger: true } }).catch(() => []),
      db.solutionBlueprint.findMany({ where: { tenantId }, select: { id: true, name: true, status: true, manifest: true } }).catch(() => []),
      loadDraftsForForm(db, tenantId, form),
    ]);

    const referencedSites = sites
      .filter((s: any) => JSON.stringify(s.pages || {}).includes(id))
      .map((s: any) => ({ id: s.id, name: s.name, status: s.status }));

    const referencedAutomations = automations
      .filter((a: any) => {
        const t = a.trigger as any;
        return t?.formId === id || JSON.stringify(t || {}).includes(id);
      })
      .map((a: any) => ({ id: a.id, name: a.name, status: a.status }));

    const referencedSolutions = solutions
      .filter((sol: any) => JSON.stringify(sol.manifest || {}).includes(id))
      .map((sol: any) => ({ id: sol.id, name: sol.name, status: sol.status }));

    let submissionCount = 0;
    try {
      submissionCount = await db.formSubmission.count({ where: { tenantId, formId: id } });
    } catch {
      submissionCount = 0;
    }

    const formatted = formatFormRowForModule(form);
    const isPublicLive =
      form.status === 'PUBLISHED' &&
      (formatted.usage === 'public_link' || formatted.usage === 'portal_site' || formatted.settings?.publicAccess?.enabled === true);

    const warnings: string[] = [];
    if (isPublicLive) warnings.push('This form is currently published for public or portal access.');
    if (referencedSites.length > 0) warnings.push(`Embedded in ${referencedSites.length} Site(s).`);
    if (referencedAutomations.length > 0) warnings.push(`Triggers ${referencedAutomations.length} Automation(s).`);
    if (drafts.length > 0) warnings.push(`${drafts.length} active applicant draft(s) will be lost.`);
    if (submissionCount > 0) warnings.push(`${submissionCount} recorded submission(s) are linked to this form.`);

    res.json({
      formId: form.id,
      formName: form.name,
      status: form.status,
      isPublicLive,
      counts: {
        sites: referencedSites.length,
        automations: referencedAutomations.length,
        solutions: referencedSolutions.length,
        activeDrafts: drafts.length,
        submissions: submissionCount,
      },
      dependencies: {
        sites: referencedSites,
        automations: referencedAutomations,
        solutions: referencedSolutions,
      },
      warnings,
      hasActiveImpact: warnings.length > 0,
    });
  } catch (err: any) {
    console.error('[FormsAPI] GET /:id/impact Error:', err);
    res.status(500).json({ error: 'Failed to analyze form impact' });
  }
});

// ============================================================================
// GET /api/forms/:id/analytics - Conversion funnel, trend & step drop-off
// ============================================================================
router.get('/:id/analytics', requireApiScope('read:form_submissions'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db! as any;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const form = await db.form.findFirst({ where: { id, tenantId } });
    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const [submissions, drafts] = await Promise.all([
      loadSubmissionsForForm(db, tenantId, form, { limit: 1000 }),
      loadDraftsForForm(db, tenantId, form),
    ]);

    const totalSubmissions = submissions.length;
    const activeDrafts = drafts.length;
    const totalStarts = totalSubmissions + activeDrafts;
    const completionRate = totalStarts > 0 ? Math.round((totalSubmissions / totalStarts) * 100) : 100;

    // 30-day daily trend
    const dailyMap = new Map<string, number>();
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      dailyMap.set(d.toISOString().slice(0, 10), 0);
    }
    let totalDuration = 0;
    let durationSamples = 0;
    let totalRevenue = 0;
    let paidCount = 0;

    for (const s of submissions) {
      const dayKey = new Date(s.createdAt).toISOString().slice(0, 10);
      if (dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + 1);
      }
      if (typeof s.durationSeconds === 'number' && s.durationSeconds > 0) {
        totalDuration += s.durationSeconds;
        durationSamples++;
      }
      if (s.paymentStatus === 'PAID' && typeof s.paymentAmount === 'number') {
        totalRevenue += s.paymentAmount;
        paidCount++;
      }
    }

    // Step drop-off breakdown for multistep forms
    const formatted = formatFormRowForModule(form);
    const steps = Array.isArray(formatted.steps) ? formatted.steps : [];
    const stepDropOff = steps.map((step: any, idx: number) => {
      const draftsAtStep = drafts.filter((d: any) => d.stepId === step.id || d.stepIndex === idx).length;
      return {
        stepId: step.id,
        title: step.title || `Step ${idx + 1}`,
        order: idx + 1,
        draftsStoppedHere: draftsAtStep,
      };
    });

    res.json({
      formId: form.id,
      totals: {
        submissions: totalSubmissions,
        activeDrafts,
        starts: totalStarts,
        completionRate,
        avgDurationSeconds: durationSamples > 0 ? Math.round(totalDuration / durationSamples) : null,
        paidSubmissions: paidCount,
        totalRevenue,
      },
      dailyTrend: Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count })),
      stepDropOff,
      lastSubmittedAt: submissions[0]?.createdAt || null,
    });
  } catch (err: any) {
    console.error('[FormsAPI] GET /:id/analytics Error:', err);
    res.status(500).json({ error: 'Failed to compute form analytics' });
  }
});

// ============================================================================
// POST /api/forms - Create form
// ============================================================================
router.post(
  '/',
  authorize('manage:settings'),
  requireApiScope('write:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { name, description, moduleId, schema, isGlobal, status } = req.body;

      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Form name is required' });
      }

      const resolvedModuleId = moduleId ? String(moduleId) : null;
      const validModule = await validateTenantModuleId(db, tenantId, resolvedModuleId);
      if (!validModule) {
        return res.status(400).json({ error: 'Invalid or unauthorized moduleId' });
      }

      const resolvedIsGlobal = isGlobal !== undefined ? Boolean(isGlobal) : !resolvedModuleId;
      const sanitizedSchema = schema && typeof schema === 'object' ? { ...schema } : {};
      delete sanitizedSchema._drafts;

      const form = await db.form.create({
        data: {
          tenantId,
          name: String(name).trim(),
          description: description || '',
          moduleId: resolvedModuleId,
          schema: sanitizedSchema,
          isGlobal: resolvedIsGlobal,
          status: status || 'PUBLISHED',
          version: 1,
        },
      });

      if (resolvedModuleId) {
        await syncStandaloneToModuleConfig(db, tenantId, resolvedModuleId);
      }

      res.status(201).json(form);
    } catch (err: any) {
      console.error('[FormsAPI] POST / Error:', err);
      res.status(500).json({ error: 'Failed to create form' });
    }
  }
);

// ============================================================================
// PUT /api/forms/:id - Update form
// ============================================================================
router.put(
  '/:id',
  authorize('manage:settings'),
  requireApiScope('write:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { name, description, moduleId, schema, isGlobal, status } = req.body;

      const existing = await db.form.findFirst({
        where: { id, tenantId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const nextModuleId = moduleId !== undefined ? (moduleId ? String(moduleId) : null) : existing.moduleId;
      if (nextModuleId !== existing.moduleId) {
        const validModule = await validateTenantModuleId(db, tenantId, nextModuleId);
        if (!validModule) {
          return res.status(400).json({ error: 'Invalid or unauthorized moduleId' });
        }
      }

      const nextIsGlobal = isGlobal !== undefined ? Boolean(isGlobal) : !nextModuleId;

      // Preserve any legacy inline _drafts if present so saving form edits never wipes applicant drafts
      let nextSchema: any = existing.schema;
      if (schema !== undefined) {
        const existingSchemaObj =
          existing.schema && typeof existing.schema === 'object' ? (existing.schema as any) : {};
        const incomingSchemaObj = schema && typeof schema === 'object' ? { ...schema } : {};
        if (existingSchemaObj._drafts && !incomingSchemaObj._drafts) {
          incomingSchemaObj._drafts = existingSchemaObj._drafts;
        }
        nextSchema = incomingSchemaObj;
      }

      const updated = await db.form.update({
        where: { id },
        data: {
          name: name ? String(name).trim() : existing.name,
          description: description !== undefined ? description : existing.description,
          moduleId: nextModuleId,
          schema: nextSchema,
          isGlobal: nextIsGlobal,
          status: status || existing.status,
          version: existing.version + 1,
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
      console.error('[FormsAPI] PUT /:id Error:', err);
      res.status(500).json({ error: 'Failed to update form' });
    }
  }
);

// ============================================================================
// DELETE /api/forms/:id - Delete form
// ============================================================================
router.delete(
  '/:id',
  authorize('manage:settings'),
  requireApiScope('write:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const existing = await db.form.findFirst({
        where: { id, tenantId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Form not found' });
      }

      await db.form.delete({
        where: { id },
      });

      if (existing.moduleId) {
        await syncStandaloneToModuleConfig(db, tenantId, existing.moduleId);
      }

      res.json({ success: true, message: 'Form deleted' });
    } catch (err: any) {
      console.error('[FormsAPI] DELETE /:id Error:', err);
      res.status(500).json({ error: 'Failed to delete form' });
    }
  }
);

// ============================================================================
// GET /api/forms/:id/submissions - List submissions, active drafts & stats
// ============================================================================
router.get(
  '/:id/submissions',
  requireApiScope('read:form_submissions'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { status, from, to, limit } = req.query;

      const form = await db.form.findFirst({
        where: { id, tenantId },
      });

      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const [submissions, drafts] = await Promise.all([
        loadSubmissionsForForm(db, tenantId, form, {
          status: status ? String(status) : undefined,
          from: from ? String(from) : undefined,
          to: to ? String(to) : undefined,
          limit: limit ? Number(limit) : undefined,
        }),
        loadDraftsForForm(db, tenantId, form),
      ]);

      const totalSubmissions = submissions.length;
      const activeDrafts = drafts.length;
      const totalStarts = totalSubmissions + activeDrafts;
      const completionRate = totalStarts > 0 ? Math.round((totalSubmissions / totalStarts) * 100) : 100;
      const lastSubmittedAt = submissions[0]?.createdAt || null;

      res.json({
        submissions,
        drafts,
        stats: {
          totalSubmissions,
          activeDrafts,
          completionRate,
          lastSubmittedAt,
        },
      });
    } catch (err: any) {
      console.error('[FormsAPI] GET /:id/submissions Error:', err);
      res.status(500).json({ error: 'Failed to fetch form submissions' });
    }
  }
);

// ============================================================================
// GET /api/forms/:id/submissions/export - Formula-safe CSV or JSON export
// ============================================================================
router.get(
  '/:id/submissions/export',
  requireApiScope('read:form_submissions'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { format = 'csv', status, from, to } = req.query;

      const form = await db.form.findFirst({ where: { id, tenantId } });
      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const submissions = await loadSubmissionsForForm(db, tenantId, form, {
        status: status ? String(status) : undefined,
        from: from ? String(from) : undefined,
        to: to ? String(to) : undefined,
        limit: 2000,
      });

      if (String(format).toLowerCase() === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="form-${form.id}-submissions.json"`);
        return res.json({ formId: form.id, formName: form.name, count: submissions.length, submissions });
      }

      // Build human-readable column headers from form schema
      const formatted = formatFormRowForModule(form);
      const fieldMeta = new Map<string, string>();
      const allPlacements = [
        ...(Array.isArray(formatted.fields) ? formatted.fields : []),
        ...((Array.isArray(formatted.steps) ? formatted.steps : []).flatMap((st: any) =>
          Array.isArray(st?.fields) ? st.fields : []
        )),
      ];
      for (const p of allPlacements) {
        if (p?.id) fieldMeta.set(p.id, p.labelOverride || p.label || p.id);
      }

      const dataKeys = new Set<string>();
      for (const s of submissions) {
        if (s.data && typeof s.data === 'object') {
          for (const k of Object.keys(s.data)) {
            if (!k.startsWith('_')) dataKeys.add(k);
          }
        }
      }
      const orderedKeys = Array.from(dataKeys);

      const headers = [
        'Reference',
        'Status',
        'Submitted By',
        'Email',
        'Source',
        'Payment Status',
        'Submitted At',
        ...orderedKeys.map((k) => fieldMeta.get(k) || k),
      ];

      const lines = [
        headers.map(escapeCsvFormulaCell).join(','),
        ...submissions.map((s) => {
          const row = [
            s.customerRef,
            s.status,
            s.submittedBy,
            s.email,
            s.source,
            s.paymentStatus || '',
            new Date(s.createdAt).toISOString(),
            ...orderedKeys.map((k) => s.data?.[k] ?? ''),
          ];
          return row.map(escapeCsvFormulaCell).join(',');
        }),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="form-${form.id}-submissions.csv"`);
      res.send(lines.join('\r\n'));
    } catch (err: any) {
      console.error('[FormsAPI] GET /:id/submissions/export Error:', err);
      res.status(500).json({ error: 'Failed to export form submissions' });
    }
  }
);

// ============================================================================
// POST /api/forms/:id/validate - Dry-run payload validation
// ============================================================================
router.post(
  '/:id/validate',
  requireApiScope('execute:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db! as any;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const data = req.body?.data ?? req.body ?? {};

      const form = await db.form.findFirst({ where: { id, tenantId } });
      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const formatted = formatFormRowForModule(form);
      const fieldErrors = validateFormSubmissionPayload(formatted, data);
      const ruleErrors: any[] = [];

      const rulesetId = formatted.settings?.postSubmit?.validationRulesetId;
      if (rulesetId) {
        try {
          const ruleset = await db.validationRuleset.findFirst({
            where: { id: String(rulesetId), tenantId },
          });
          if (ruleset && ruleset.status !== 'DRAFT' && ruleset.status !== 'ARCHIVED' && Array.isArray(ruleset.rules)) {
            const globalListData = await loadGlobalListsForValidation(db, tenantId);
            const errs = validateRecordRules(data, ruleset.rules as any[], formatted.fields || [], globalListData, undefined, {
              isNewRecord: true,
            });
            ruleErrors.push(...errs);
          }
        } catch (valErr: any) {
          console.warn('[FormsAPI] Dry-run ruleset validation warning:', valErr?.message || valErr);
        }
      }

      const blockingRuleErrors = ruleErrors.filter((e) => e.enforcement === 'block');
      res.json({
        valid: fieldErrors.length === 0 && blockingRuleErrors.length === 0,
        fieldErrors,
        ruleErrors,
      });
    } catch (err: any) {
      console.error('[FormsAPI] POST /:id/validate Error:', err);
      res.status(500).json({ error: 'Failed to validate form payload' });
    }
  }
);

// ============================================================================
// POST /api/forms/:id/submissions - Authenticated programmatic submission
// ============================================================================
router.post(
  '/:id/submissions',
  requireApiScope('execute:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db! as any;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { data = {}, source = 'Developer API' } = req.body || {};

      const form = await db.form.findFirst({ where: { id, tenantId } });
      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const formatted = formatFormRowForModule(form);
      const screening = SecurityScreeningService.screenPayload(data || {});
      if (!screening.isClean) {
        return res.status(400).json({ error: 'Submission payload failed security screening', reasons: screening.reasons });
      }

      const cleanData = screening.sanitizedData || {};
      const fieldErrors = validateFormSubmissionPayload(formatted, cleanData);
      if (fieldErrors.length > 0) {
        return res.status(400).json({ error: fieldErrors[0].message, fieldErrors });
      }

      // Atomic customer reference number increment
      let seqNum = Math.floor(10000 + Math.random() * 90000);
      try {
        const bumped = await db.form.update({
          where: { id: form.id },
          data: { customerRefSeq: { increment: 1 } },
          select: { customerRefSeq: true },
        });
        seqNum = bumped.customerRefSeq;
      } catch {
        // Fallback if customer_ref_seq column not migrated yet
      }

      const prefix = formatted.settings?.customerRefPrefix || 'SUB';
      const suffix = formatted.settings?.customerRefSuffix || '';
      const customerRef = `${prefix}-${seqNum}${suffix}`;

      const actor: any = (req as any).user || {};
      const initialStatus = formatted.settings?.autoTransitionStatus || 'New';

      const submissionData: Record<string, any> = {
        ...cleanData,
        _formId: form.id,
        _formName: form.name,
        _formUsage: formatted.usage,
        _submissionSource: String(source),
        _customerRef: customerRef,
        ...(actor.id ? { _submittedByUserId: actor.id } : {}),
        ...(actor.email ? { _submittedByEmail: actor.email } : {}),
        ...(actor.name || actor.fullName ? { _submittedByName: actor.name || actor.fullName } : {}),
      };

      let recordId: string | null = null;
      if (form.moduleId) {
        const record = await db.record.create({
          data: {
            tenantId,
            moduleId: form.moduleId,
            status: String(initialStatus),
            data: submissionData,
          },
        });
        recordId = record.id;
      }

      let submissionId: string | null = null;
      try {
        const createdSub = await db.formSubmission.create({
          data: {
            tenantId,
            formId: form.id,
            recordId,
            moduleId: form.moduleId || null,
            customerRef,
            status: String(initialStatus),
            source: String(source),
            submittedByUserId: actor.id || null,
            submittedByEmail: actor.email || cleanData.email || null,
            submittedByName: actor.name || actor.fullName || cleanData.fullName || cleanData.name || null,
            data: submissionData,
          },
        });
        submissionId = createdSub.id;
      } catch (subErr: any) {
        console.warn('[FormsAPI] FormSubmission write fallback:', subErr?.message || subErr);
      }

      const { AutomationEngine } = await import('../services/automationEngine');
      AutomationEngine.handleEvent(
        {
          type: 'FORM_SUBMITTED',
          tenantId,
          moduleId: form.moduleId || undefined,
          record: { id: recordId || submissionId || customerRef, ...submissionData },
          metadata: {
            formId: form.id,
            formName: form.name,
            targetModuleId: form.moduleId || undefined,
            customerRef,
          },
        },
        db
      ).catch((err) => console.error('[FormsAPI] Automation trigger error:', err));

      res.status(201).json({
        success: true,
        id: recordId || submissionId,
        submissionId,
        recordId,
        customerRef,
        status: initialStatus,
      });
    } catch (err: any) {
      console.error('[FormsAPI] POST /:id/submissions Error:', err);
      res.status(500).json({ error: 'Failed to submit form' });
    }
  }
);

// ============================================================================
// POST /api/forms/:id/prefill-token - Mint signed, expiring prefill URL/token
// ============================================================================
router.post(
  '/:id/prefill-token',
  requireApiScope('execute:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db! as any;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { recordId, partyId, prefillData = {}, allowRecordUpdate = false, ttlSeconds = 604800 } = req.body || {};

      const form = await db.form.findFirst({ where: { id, tenantId } });
      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      const mergedPrefill: Record<string, any> =
        prefillData && typeof prefillData === 'object' ? { ...prefillData } : {};

      if (recordId) {
        const rec = await db.record.findFirst({ where: { id: String(recordId), tenantId } });
        if (!rec) {
          return res.status(404).json({ error: 'Target record not found for prefill' });
        }
        const recData = rec.data && typeof rec.data === 'object' ? (rec.data as Record<string, any>) : {};
        for (const [k, v] of Object.entries(recData)) {
          if (!k.startsWith('_') && mergedPrefill[k] === undefined) {
            mergedPrefill[k] = v;
          }
        }
      }

      if (partyId) {
        const party = await db.party.findFirst({ where: { id: String(partyId), tenantId } });
        if (party) {
          if (!mergedPrefill.email && party.email) mergedPrefill.email = party.email;
          if (!mergedPrefill.fullName && party.displayName) mergedPrefill.fullName = party.displayName;
          if (!mergedPrefill.phone && party.phone) mergedPrefill.phone = party.phone;
        }
      }

      const token = signPrefillToken(
        {
          tenantId,
          formId: form.id,
          recordId: recordId ? String(recordId) : undefined,
          partyId: partyId ? String(partyId) : undefined,
          prefillData: mergedPrefill,
          allowRecordUpdate: Boolean(allowRecordUpdate && recordId),
        },
        Number(ttlSeconds)
      );

      const expiresAt = new Date(Date.now() + Math.max(60, Math.min(30 * 86400, Number(ttlSeconds) || 604800)) * 1000).toISOString();

      res.status(201).json({
        token,
        expiresAt,
        publicPath: `/public/forms/${form.id}?prefillToken=${encodeURIComponent(token)}`,
      });
    } catch (err: any) {
      console.error('[FormsAPI] POST /:id/prefill-token Error:', err);
      res.status(500).json({ error: 'Failed to generate prefill token' });
    }
  }
);

// ============================================================================
// DELETE /api/forms/:id/drafts/:token - Delete a saved draft
// ============================================================================
router.delete(
  '/:id/drafts/:token',
  authorize('manage:settings'),
  requireApiScope('write:forms'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db! as any;
      const tenantId = req.tenantId!;
      const { id, token } = req.params;

      const form = await db.form.findFirst({
        where: { id, tenantId },
      });
      if (!form) {
        return res.status(404).json({ error: 'Form not found' });
      }

      // Delete from dedicated FormDraft table
      try {
        await db.formDraft.deleteMany({
          where: { tenantId, formId: form.id, token },
        });
      } catch {
        // Ignore if table not migrated yet
      }

      // Also clean up any legacy inline _drafts entry
      const schemaObj = form.schema && typeof form.schema === 'object' ? (form.schema as any) : {};
      if (schemaObj._drafts && schemaObj._drafts[token]) {
        const draftsMap = { ...schemaObj._drafts };
        delete draftsMap[token];
        await db.form.update({
          where: { id: form.id },
          data: {
            schema: {
              ...schemaObj,
              _drafts: draftsMap,
            },
          },
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      console.error('[FormsAPI] DELETE /:id/drafts/:token Error:', err);
      res.status(500).json({ error: 'Failed to delete draft' });
    }
  }
);

export default router;
