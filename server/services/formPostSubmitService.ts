import { loadGlobalListsForValidation } from './builderSyncService';
import { validateRecordRules } from '../../src/lib/validationEngine';
import { executeConnectorRequest } from './connectorExecutionService';
import { renderTemplateServer } from './contentRenderService';
import { SmtpClient, autoDetectEmailSettings } from './emailEngine';

function escapeHtmlBasic(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 1. Runs explicit form postSubmit.validationRulesetId + all active module-level & GLOBAL ValidationRulesets.
 */
export async function runFormRulesets(
  db: any,
  tenantId: string,
  formatted: any,
  targetModuleId: string | null,
  cleanData: Record<string, any>
): Promise<{ blockingErrors: any[]; allErrors: any[] }> {
  const allErrors: any[] = [];
  const rulesetIdsSeen = new Set<string>();
  const rulesetsToRun: any[] = [];

  try {
    const explicitId = formatted.settings?.postSubmit?.validationRulesetId;
    if (explicitId) {
      const rs = await db.validationRuleset.findFirst({
        where: { id: String(explicitId), tenantId },
      });
      if (rs && rs.status !== 'DRAFT' && rs.status !== 'ARCHIVED' && Array.isArray(rs.rules)) {
        rulesetIdsSeen.add(rs.id);
        rulesetsToRun.push(rs);
      }
    }

    // Also evaluate active module-scoped and global rulesets for the target module
    const scopeFilters: any[] = [{ isGlobal: true }];
    if (targetModuleId) scopeFilters.push({ moduleId: targetModuleId });
    const activeRulesets = await db.validationRuleset
      .findMany({
        where: {
          tenantId,
          status: { in: ['ACTIVE', 'PUBLISHED'] },
          OR: scopeFilters,
        },
        orderBy: { priority: 'asc' },
      })
      .catch(() => []);

    for (const rs of activeRulesets) {
      if (!rulesetIdsSeen.has(rs.id) && Array.isArray(rs.rules) && rs.rules.length > 0) {
        rulesetIdsSeen.add(rs.id);
        rulesetsToRun.push(rs);
      }
    }

    if (rulesetsToRun.length === 0) {
      return { blockingErrors: [], allErrors: [] };
    }

    const formFields = Array.isArray(formatted.fields)
      ? formatted.fields
      : Array.isArray(formatted.schema?.layout)
        ? formatted.schema.layout
        : [];
    const globalListData = await loadGlobalListsForValidation(db, tenantId);

    for (const ruleset of rulesetsToRun) {
      const rulesToRun = (ruleset.rules as any[]).map((r: any) => ({
        ...r,
        status: r.status || ruleset.status || 'ACTIVE',
        priority: r.priority ?? ruleset.priority ?? 100,
        stopOnFirstError: r.stopOnFirstError ?? ruleset.stopOnFirstError ?? false,
        effectiveFrom: r.effectiveFrom ?? (ruleset.effectiveFrom ? new Date(ruleset.effectiveFrom).toISOString() : null),
        effectiveTo: r.effectiveTo ?? (ruleset.effectiveTo ? new Date(ruleset.effectiveTo).toISOString() : null),
      }));
      const errs = validateRecordRules(cleanData, rulesToRun, formFields, globalListData, undefined, {
        isNewRecord: true,
      });
      allErrors.push(...errs);
    }
  } catch (err: any) {
    console.warn('[FormPostSubmit] Ruleset execution warning:', err?.message || err);
  }

  return {
    blockingErrors: allErrors.filter((e) => e.enforcement === 'block'),
    allErrors,
  };
}

/**
 * 2. Configurable People & Organisations Directory Upsert (supports PERSON and ORGANISATION).
 * Never matches by name alone on unauthenticated submissions (requires email for safe matching).
 */
export async function upsertDirectoryPartyFromForm(
  db: any,
  tenantId: string,
  formatted: any,
  cleanData: Record<string, any>,
  customerRef: string,
  trustedPartyId?: string
): Promise<{ partyId?: string; partyName?: string }> {
  if (trustedPartyId) {
    return { partyId: trustedPartyId };
  }
  if (!formatted.settings?.upsertDirectoryParty) {
    return {};
  }

  try {
    const mapping = formatted.settings?.directoryMapping || {};
    const partyType: 'PERSON' | 'ORGANISATION' =
      mapping.partyType === 'ORGANISATION' ? 'ORGANISATION' : 'PERSON';

    const candEmail = String(
      (mapping.emailFieldId ? cleanData[mapping.emailFieldId] : undefined) ||
        cleanData.email ||
        cleanData.workEmail ||
        cleanData.contactEmail ||
        ''
    ).trim();

    const candName = String(
      (mapping.nameFieldId ? cleanData[mapping.nameFieldId] : undefined) ||
        (partyType === 'ORGANISATION'
          ? cleanData.organisationName || cleanData.companyName || cleanData.company || cleanData.businessName
          : undefined) ||
        cleanData.fullName ||
        cleanData.applicantName ||
        cleanData.contactName ||
        cleanData.name ||
        (cleanData.first_name || cleanData.firstName
          ? `${cleanData.first_name || cleanData.firstName} ${cleanData.family_name || cleanData.last_name || cleanData.lastName || ''}`.trim()
          : '') ||
        candEmail ||
        ''
    ).trim();

    const candPhone = String(
      (mapping.phoneFieldId ? cleanData[mapping.phoneFieldId] : undefined) ||
        cleanData.phone ||
        cleanData.mobile ||
        cleanData.contactPhone ||
        ''
    ).trim();

    if (!candEmail) {
      return {};
    }

    const existingParty = await db.party.findFirst({
      where: { tenantId, email: { equals: candEmail, mode: 'insensitive' } },
    });

    if (existingParty) {
      return {
        partyId: existingParty.id,
        partyName: existingParty.displayName || candName,
      };
    }

    const classifications = Array.isArray(mapping.classifications) && mapping.classifications.length > 0
      ? mapping.classifications
      : partyType === 'ORGANISATION'
        ? ['Organisation', 'Form Submitter']
        : ['Applicant', 'Form Submitter'];

    const createdParty = await db.party.create({
      data: {
        tenantId,
        partyType,
        displayName: candName || candEmail,
        email: candEmail,
        phone: candPhone || null,
        classifications,
        tags: [formatted.name],
        creationContextLog: `Auto-created via Form Submission (${formatted.name} - ${customerRef})`,
      },
    });

    return {
      partyId: createdParty.id,
      partyName: createdParty.displayName || candName,
    };
  } catch (err: any) {
    console.warn('[FormPostSubmit] Directory Party upsert warning:', err?.message || err);
    return {};
  }
}

/**
 * 3. Post-Submit Async Orchestrator:
 *    - Bound Workflow (or Module Workflow) with real WorkflowRun logging
 *    - Email Notifications (notifyEmails + optional respondent confirmation)
 *    - PDF/Document Receipt Generation (pdfTemplateId -> GeneratedDocument attached to Record)
 *    - Connector Action Execution (postSubmit.connectorId + connectorActionId)
 */
export async function executeFormPostSubmitIntegrations(params: {
  db: any;
  tenantId: string;
  formatted: any;
  moduleData: any;
  targetModuleId: string;
  record: any;
  submissionData: Record<string, any>;
  customerRef: string;
  submittedEmail?: string | null;
}) {
  const { db, tenantId, formatted, moduleData, targetModuleId, record, submissionData, customerRef, submittedEmail } =
    params;
  const postSubmit = formatted.settings?.postSubmit || {};

  // A. Workflow execution + WorkflowRun audit record
  (async () => {
    try {
      const { WorkflowEngine } = await import('./workflowEngine');
      const boundWorkflowId = postSubmit.workflowId;
      const standaloneWf = boundWorkflowId
        ? await db.workflow.findFirst({
            where: { id: String(boundWorkflowId), tenantId, status: 'PUBLISHED' },
          })
        : await db.workflow.findFirst({
            where: { tenantId, moduleId: targetModuleId, status: 'PUBLISHED' },
            orderBy: { updatedAt: 'desc' },
          });

      const modCfg = (moduleData?.config as any) || {};
      const wfDef = standaloneWf
        ? {
            id: standaloneWf.id,
            name: standaloneWf.name,
            nodes: (standaloneWf.nodes as any[]) || [],
            edges: (standaloneWf.edges as any[]) || [],
          }
        : modCfg.workflow || (Array.isArray(modCfg.workflows) ? modCfg.workflows[0] : null);

      if (wfDef && Array.isArray(wfDef.nodes) && wfDef.nodes.length > 0) {
        const startedAt = new Date();
        const evaluated = await WorkflowEngine.evaluate(
          { id: record.id, tenantId, moduleId: targetModuleId, status: record.status, ...submissionData },
          wfDef,
          undefined,
          (moduleData?.layout as any[]) || []
        );
        const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
        await db.record.update({
          where: { id: record.id },
          data: {
            workflowState: evaluated as any,
            ...(finalNode?.name ? { status: finalNode.name } : {}),
          },
        });

        if (standaloneWf?.id && db.workflowRun) {
          await db.workflowRun
            .create({
              data: {
                tenantId,
                workflowId: standaloneWf.id,
                recordId: record.id,
                triggerType: 'FORM_SUBMITTED',
                status: 'COMPLETED',
                currentNodeId: evaluated.currentNodeId || null,
                trace: (evaluated as any).trace || [],
                startedAt,
                completedAt: new Date(),
              },
            })
            .catch(() => {});
        }
      }
    } catch (wfErr: any) {
      console.error('[FormPostSubmit] Workflow execution error:', wfErr?.message || wfErr);
    }
  })();

  // B. Email notifications (notifyEmails + optional respondent confirmation)
  (async () => {
    try {
      const notifyList: string[] = Array.isArray(postSubmit.notifyEmails)
        ? postSubmit.notifyEmails.filter((e: any) => typeof e === 'string' && e.includes('@'))
        : typeof postSubmit.notifyEmails === 'string'
          ? postSubmit.notifyEmails
              .split(',')
              .map((s: string) => s.trim())
              .filter((s: string) => s.includes('@'))
          : [];

      const sendRespondentConfirm = Boolean(postSubmit.sendConfirmationEmail && submittedEmail && submittedEmail.includes('@'));
      if (notifyList.length === 0 && !sendRespondentConfirm) return;

      // Resolve tenant SMTP mailbox if configured
      const mailbox = await db.emailAccount
        ?.findFirst({ where: { tenantId }, orderBy: { createdAt: 'asc' } })
        .catch(() => null);
      if (!mailbox?.email || !mailbox?.password) return;

      const detected = autoDetectEmailSettings(mailbox.email);
      const smtp = new SmtpClient({
        email: mailbox.email,
        name: mailbox.name || formatted.name,
        password: mailbox.password,
        smtpHost: mailbox.smtpHost || detected.smtpHost,
        smtpPort: mailbox.smtpPort || detected.smtpPort || 465,
        smtpSecure: mailbox.smtpSecure ?? detected.smtpSecure ?? true,
      });

      const summaryRows = Object.entries(submissionData)
        .filter(([k]) => !k.startsWith('_'))
        .slice(0, 25)
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 10px;border-bottom:1px solid #e4e4e7;font-weight:600;color:#3f3f46;">${escapeHtmlBasic(k)}</td><td style="padding:6px 10px;border-bottom:1px solid #e4e4e7;color:#18181b;">${escapeHtmlBasic(typeof v === 'object' ? JSON.stringify(v) : v)}</td></tr>`
        )
        .join('');

      if (notifyList.length > 0) {
        await smtp.sendEmail({
          from: mailbox.email,
          fromName: mailbox.name || 'Aurora Forms',
          to: notifyList,
          subject: `New Submission: ${formatted.name} (${customerRef})`,
          bodyHtml: `<div style="font-family:sans-serif;max-width:600px;"><h2 style="color:#18181b;">New Form Submission</h2><p><strong>Form:</strong> ${escapeHtmlBasic(formatted.name)}<br/><strong>Reference:</strong> ${escapeHtmlBasic(customerRef)}</p><table style="width:100%;border-collapse:collapse;font-size:13px;">${summaryRows}</table></div>`,
          bodyText: `New submission for ${formatted.name} (Reference: ${customerRef}).`,
        });
      }

      if (sendRespondentConfirm && submittedEmail) {
        await smtp.sendEmail({
          from: mailbox.email,
          fromName: mailbox.name || formatted.name,
          to: [submittedEmail],
          subject: postSubmit.confirmationSubject || `We received your submission — ${formatted.name} (${customerRef})`,
          bodyHtml: `<div style="font-family:sans-serif;max-width:600px;"><h2 style="color:#18181b;">Submission Received</h2><p>${escapeHtmlBasic(formatted.settings?.successMessage || 'Thank you for your submission.')}</p><p><strong>Reference Number:</strong> ${escapeHtmlBasic(customerRef)}</p></div>`,
          bodyText: `Thank you for submitting ${formatted.name}. Your reference number is ${customerRef}.`,
        });
      }
    } catch (mailErr: any) {
      console.warn('[FormPostSubmit] Email notification warning:', mailErr?.message || mailErr);
    }
  })();

  // C. PDF / Document Receipt Generation (pdfTemplateId -> GeneratedDocument attached to Record)
  if (postSubmit.pdfTemplateId) {
    (async () => {
      try {
        const template = await db.documentTemplate
          ?.findFirst({ where: { id: String(postSubmit.pdfTemplateId), tenantId } })
          .catch(() => null);
        if (!template || !db.generatedDocument) return;

        const tokens: Record<string, any> = {
          customerRef,
          formName: formatted.name || '',
          submittedAt: new Date().toLocaleString(),
          record_id: record.id,
          'record.id': record.id,
          ...Object.fromEntries(
            Object.entries(submissionData).filter(([k]) => !k.startsWith('_'))
          ),
        };

        let brandKit: any = null;
        if ((template as any).brandKitId && (db as any).brandKit) {
          brandKit = await (db as any).brandKit
            .findFirst({ where: { id: String((template as any).brandKitId), tenantId } })
            .catch(() => null);
        }

        const rendered = renderTemplateServer(template as any, {
          data: tokens,
          evaluateConditions: true,
          brandKit,
          globalFont: (template as any).fontFamily || undefined,
        });

        await db.generatedDocument.create({
          data: {
            tenantId,
            templateId: template.id,
            templateVersion: template.version || 1,
            recordId: record.id,
            moduleId: targetModuleId,
            name: `${formatted.name} — ${customerRef}`,
            content: rendered.html,
            status: 'Generated',
            generatedBy: 'Form Submission',
            dataSnapshot: {
              source: 'FORM_SUBMISSION',
              formId: formatted.id,
              customerRef,
              ...tokens,
            } as any,
          },
        });
      } catch (docErr: any) {
        console.warn('[FormPostSubmit] PDF/Document generation warning:', docErr?.message || docErr);
      }
    })();
  }

  // D. Connector Action Execution (postSubmit.connectorId)
  if (postSubmit.connectorId) {
    (async () => {
      try {
        await executeConnectorRequest({
          db,
          tenantId,
          connectorId: String(postSubmit.connectorId),
          actionId: postSubmit.connectorActionId ? String(postSubmit.connectorActionId) : undefined,
          moduleId: targetModuleId,
          source: 'automation',
          payload: {
            event: 'FORM_SUBMITTED',
            formId: formatted.id,
            formName: formatted.name,
            customerRef,
            recordId: record.id,
            data: submissionData,
          },
        });
      } catch (connErr: any) {
        console.warn('[FormPostSubmit] Connector action warning:', connErr?.message || connErr);
      }
    })();
  }
}
