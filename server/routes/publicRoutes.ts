import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { globalPrisma } from '../lib/prisma';
import { SecurityScreeningService } from '../services/securityScreening';
import { logRecordActivity } from '../lib/audit';
import { validateRecordRules } from '../../src/lib/validationEngine';
import { loadGlobalListsForValidation } from '../services/builderSyncService';
import { handleGetOrInitPublicSiteChatSession, handlePublicSiteChatMessage, handleServiceDeskCardAction } from './serviceDeskRoutes';
import { assertSafeOutboundUrl, redactSensitivePayload } from '../lib/workflowSecurity';
import {
  checkPerFormRateLimit,
  generateDraftToken,
  isFormPubliclyAccessible,
  sanitizePublicFormResponse,
  validateFormSubmissionPayload,
  verifyPrefillToken,
  verifyTurnstileIfRequired,
} from '../lib/formSecurity';
import {
  executeFormPostSubmitIntegrations,
  runFormRulesets,
  upsertDirectoryPartyFromForm,
} from '../services/formPostSubmitService';

const router = Router();

/**
 * Helper: Build a strict, sanitized public DTO for a Site (never exposes tenantId, auth secrets, or internal RBAC maps)
 */
function toPublicSiteDto(site: any, chatAllowed: boolean) {
  const brandingObj = (site.branding && typeof site.branding === 'object') ? (site.branding as any) : {};
  const pages = Array.isArray(site.pagesConfig) ? site.pagesConfig : [];
  const publicPages = pages.filter((p: any) => !p?.visibility || p.visibility === 'public');

  const safeChatConfig = brandingObj.chatConfig
    ? {
        enabled: Boolean(brandingObj.chatConfig.enabled) && chatAllowed,
        widgetTitle: brandingObj.chatConfig.widgetTitle,
        welcomeMessage: brandingObj.chatConfig.welcomeMessage,
        position: brandingObj.chatConfig.position,
        requirePreChatForm: Boolean(brandingObj.chatConfig.requirePreChatForm),
        preChatFields: brandingObj.chatConfig.preChatFields,
        offlineMessage: brandingObj.chatConfig.offlineMessage,
      }
    : undefined;

  const safeBranding = {
    accentColor: brandingObj.accentColor,
    logoUrl: brandingObj.logoUrl,
    headerTitle: brandingObj.headerTitle,
    footerText: brandingObj.footerText,
    headerLayout: brandingObj.headerLayout,
    navLinkStyle: brandingObj.navLinkStyle,
    themeConfig: brandingObj.themeConfig,
  };

  const safeBrand = site.brand
    ? {
        id: site.brand.id,
        name: site.brand.name,
        logoUrl: site.brand.logoUrl,
        primaryColor: site.brand.primaryColor,
        secondaryColor: site.brand.secondaryColor,
        accentColor: site.brand.accentColor,
        fontFamily: site.brand.fontFamily,
        borderRadius: site.brand.borderRadius,
      }
    : undefined;

  return {
    id: site.id,
    name: site.name,
    description: site.description,
    category: site.category,
    type: site.type,
    domain: site.domain,
    status: site.status,
    access: site.access,
    brandId: site.brandId || undefined,
    brand: safeBrand,
    branding: safeBranding,
    navConfig: Array.isArray(site.navConfig) ? site.navConfig : [],
    pagesConfig: publicPages,
    chatConfig: safeChatConfig,
    seoConfig: brandingObj.seoConfig
      ? {
          metaTitle: brandingObj.seoConfig.metaTitle,
          metaDescription: brandingObj.seoConfig.metaDescription,
          ogImageUrl: brandingObj.seoConfig.ogImageUrl,
          faviconUrl: brandingObj.seoConfig.faviconUrl,
          noIndex: Boolean(brandingObj.seoConfig.noIndex),
        }
      : undefined,
    typographyConfig: brandingObj.typographyConfig || undefined,
    localizationConfig: brandingObj.localizationConfig
      ? {
          defaultLanguage: brandingObj.localizationConfig.defaultLanguage || 'en',
          supportedLanguages: brandingObj.localizationConfig.supportedLanguages || ['en'],
        }
      : undefined,
    portalCapabilities: {
      chatAllowed,
    },
    updatedAt: site.updatedAt,
  };
}

function getBoundModuleIdsForSite(site: any): Set<string> {
  const ids = new Set<string>();
  const pages = Array.isArray(site.pagesConfig) ? site.pagesConfig : [];
  for (const page of pages) {
    const widgets = Array.isArray(page?.widgets) ? page.widgets : [];
    for (const w of widgets) {
      if (w?.enabled === false) continue;
      if (w?.targetModuleId) ids.add(String(w.targetModuleId));
      if (w?.moduleId) ids.add(String(w.moduleId));
    }
  }
  return ids;
}

const SENSITIVE_FIELD_RE = /(password|secret|token|apiKey|api_key|ssn|taxId|tax_id|creditCard|cardNumber|cvv|bankAccount|privateKey)/i;

function stripSensitiveRecordFields(data: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (SENSITIVE_FIELD_RE.test(k) || k.startsWith('_internal')) continue;
    clean[k] = v;
  }
  return clean;
}

/**
 * GET /api/public/sites/:id
 * Public endpoint to fetch sanitized site configuration for portal view
 */
router.get('/sites/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const site = await globalPrisma.site.findFirst({
      where: {
        OR: [
          { id },
          { domain: id }
        ]
      },
      include: {
        brand: true
      }
    });

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    if (site.status === 'offline') {
      return res.status(503).json({ error: 'This site is currently offline for maintenance.' });
    }

    if (site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }

    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }

    const brandingObj = (site.branding && typeof site.branding === 'object') ? (site.branding as any) : {};

    let chatAllowed = true;
    try {
      const configuredRoleId = brandingObj.authConfig?.portalRoleId || (site as any).config?.portalRoleId;
      const portalRole = configuredRoleId
        ? await globalPrisma.permissionGroup.findFirst({
            where: { id: configuredRoleId, tenantId: site.tenantId, status: 'ACTIVE' },
            select: { aiPolicies: true },
          })
        : await globalPrisma.permissionGroup.findFirst({
            where: { tenantId: site.tenantId, type: 'PORTAL', status: 'ACTIVE' },
            select: { aiPolicies: true },
            orderBy: { updatedAt: 'desc' },
          });
      if (portalRole) {
        const aiPols = (portalRole.aiPolicies && typeof portalRole.aiPolicies === 'object' ? portalRole.aiPolicies : {}) as Record<string, string>;
        chatAllowed = aiPols['ai:public_portal_chat'] !== 'DENY';
      }
    } catch {
      // Non-fatal fallback
    }

    res.json(toPublicSiteDto(site, chatAllowed));
  } catch (err: any) {
    console.error('[PublicAPI] GET /sites/:id Error:', err);
    res.status(500).json({ error: 'Failed to load site' });
  }
});

/**
 * GET /api/public/sites/:id/pages/*
 * Headless CMS read endpoint for a single published page
 */
router.get('/sites/:id/pages/*', async (req, res) => {
  try {
    const { id } = req.params;
    const rawSlug = '/' + String((req.params as any)[0] || '').replace(/^\/+/, '');
    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });
    if (!site || site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }
    const pages = Array.isArray(site.pagesConfig) ? (site.pagesConfig as any[]) : [];
    const page = pages.find(
      (p) => (p.slug === rawSlug || (rawSlug === '/' && p.isHome)) && (!p.visibility || p.visibility === 'public')
    );
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({
      siteId: site.id,
      siteName: site.name,
      page,
    });
  } catch (err: any) {
    console.error('[PublicAPI] GET /sites/:id/pages Error:', err);
    res.status(500).json({ error: 'Failed to fetch page' });
  }
});

/**
 * GET /api/public/sites/:id/sitemap.xml
 * Auto-generated XML sitemap for public active sites
 */
router.get('/sites/:id/sitemap.xml', async (req, res) => {
  try {
    const { id } = req.params;
    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });
    if (!site || site.status !== 'active' || site.category === 'internal' || site.access !== 'Public') {
      return res.status(404).type('text/plain').send('Not Found');
    }
    const brandingObj = (site.branding && typeof site.branding === 'object') ? (site.branding as any) : {};
    if (brandingObj.seoConfig?.noIndex) {
      return res.status(200).type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
    }
    const baseUrl = site.domain?.startsWith('http') ? site.domain.replace(/\/+$/, '') : `https://${site.domain || 'portal.aurora.app'}`;
    const pages = Array.isArray(site.pagesConfig) ? (site.pagesConfig as any[]) : [];
    const lastmod = new Date(site.updatedAt || Date.now()).toISOString().split('T')[0];
    const urls = pages
      .filter((p) => !p.visibility || p.visibility === 'public')
      .map((p) => {
        const slug = p.slug === '/' ? '' : (p.slug || '').startsWith('/') ? p.slug : `/${p.slug}`;
        const loc = `${baseUrl}${slug}`.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
      })
      .join('\n');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  } catch (err: any) {
    console.error('[PublicAPI] GET /sites/:id/sitemap.xml Error:', err);
    res.status(500).type('text/plain').send('Failed to generate sitemap');
  }
});

/**
 * GET /api/public/sites/:id/kb
 * Real published Knowledge Base articles for public site KB Search widgets
 */
router.get('/sites/:id/kb', async (req, res) => {
  try {
    const { id } = req.params;
    const q = String(req.query.q || '').trim().toLowerCase();
    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });
    if (!site || site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }
    const articles = await (globalPrisma as any).knowledgeBaseArticle?.findMany({
      where: {
        tenantId: site.tenantId,
        status: { in: ['PUBLISHED', 'published', 'active'] },
        visibility: { in: ['PUBLIC', 'public', 'EXTERNAL', 'external'] },
      },
      take: 50,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, summary: true, content: true, category: true, updatedAt: true }
    }).catch(() => []) || [];

    const filtered = q
      ? articles.filter((a: any) =>
          (a.title || '').toLowerCase().includes(q) ||
          (a.summary || '').toLowerCase().includes(q) ||
          (a.category || '').toLowerCase().includes(q)
        )
      : articles;

    res.json(filtered);
  } catch (err: any) {
    console.error('[PublicAPI] GET /sites/:id/kb Error:', err);
    res.status(500).json({ error: 'Failed to fetch knowledge base articles' });
  }
});


async function ensureTriageModule(tenantId: string) {
  // Returns triage module if exists, but does not auto-provision it.
  return await globalPrisma.module.findFirst({
    where: {
      tenantId,
      config: { path: ['isIntakeTriage'], equals: true }
    }
  });
}

/**
 * POST /api/public/submissions
 * Public endpoint for external form submissions (e.g. from Landing Pages or Portals).
 * This endpoint does not require authentication but might eventually need rate-limiting.
 */
router.post('/submissions', async (req, res) => {
  const { tenantSlug } = req.body;

  if (!tenantSlug) {
    return res.status(400).json({ error: 'Missing required tenantSlug' });
  }

  try {
    // 1. Resolve tenant by slug
    const tenant = await globalPrisma.tenant.findUnique({
      where: { subdomain: tenantSlug } // Using subdomain as slug
    });

    if (!tenant) {
      return res.status(404).json({ error: 'Target tenant not found' });
    }

    // Run security screening
    const screeningResult = SecurityScreeningService.screenPayload(req.body);

    if (!screeningResult.isClean) {
      // Quarantine it!
      await globalPrisma.quarantineRecord.create({
        data: {
          tenantId: tenant.id,
          sourceChannel: 'Public Form',
          sourceName: 'External Portal',
          payload: req.body || {},
          reasons: screeningResult.reasons,
          status: 'QUARANTINED'
        }
      });

      return res.status(201).json({ 
        success: true, 
        id: 'quarantined-' + Math.random().toString(36).substr(2, 9),
        customerRef: 'Q-' + Math.random().toString(36).substr(2, 9),
        message: 'Submission received successfully'
      });
    }

    const { type, fullName, email, description, ...otherData } = screeningResult.sanitizedData;

    if (!email) {
      return res.status(400).json({ error: 'Missing required email field' });
    }

    // 2. Ensure the Intake Triage module exists and use it
    let targetModule = await ensureTriageModule(tenant.id);
    if (!targetModule) {
      return res.status(500).json({ error: 'Intake Triage module could not be provisioned' });
    }
    let isRoutedToTriage = true;

    // 3. Create the Record
    let customerRef = undefined;
    const targetConfig = (targetModule.config || {}) as any;
    if (targetConfig.customerRefPrefix) {
      const prefix = targetConfig.customerRefPrefix;
      const suffix = targetConfig.customerRefSuffix || '';
      const nextNum = targetConfig.customerRefNextNumber !== undefined ? Number(targetConfig.customerRefNextNumber) : 23734592;

      customerRef = `${prefix}-${nextNum}${suffix}`;

      await globalPrisma.module.update({
        where: { id: targetModule.id },
        data: {
          config: {
            ...targetConfig,
            customerRefNextNumber: nextNum + 1
          }
        }
      });
    }

    const recordData: Record<string, any> = {
      submitted_by: fullName,
      email: email,
      description: description,
      form_type: type,
      source: 'External Portal',
      ...(customerRef ? { _customerRef: customerRef } : {}),
      ...(screeningResult.reasons.length > 0 ? { _sanitizationFlags: screeningResult.reasons } : {}),
      ...otherData
    };

    // Enforce active PORTAL role policy on target module (CRUD create + hidden/readonly field stripping)
    try {
      const portalRole = await globalPrisma.permissionGroup.findFirst({
        where: { tenantId: tenant.id, type: 'PORTAL', status: 'ACTIVE' },
        select: { modulePolicies: true },
        orderBy: { updatedAt: 'desc' },
      });
      const modPolicy = (portalRole?.modulePolicies as any)?.[targetModule.id];
      if (modPolicy) {
        if (modPolicy.access === false || modPolicy.create === false) {
          return res.status(403).json({ error: 'Submissions to this module are currently disabled by Portal role policy.' });
        }
        if (modPolicy.fields && typeof modPolicy.fields === 'object') {
          for (const [fId, fCfg] of Object.entries<any>(modPolicy.fields)) {
            if (fCfg?.visibility === 'hidden' || fCfg?.visibility === 'readonly') {
              delete recordData[fId];
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }

    // Calculate SLA if configured in module settings
    let slaDeadline = undefined;
    if (targetConfig.slaConfig && targetConfig.slaConfig.breachHours) {
      slaDeadline = new Date(Date.now() + parseFloat(targetConfig.slaConfig.breachHours) * 60 * 60 * 1000);
    }

    const record = await globalPrisma.record.create({
      data: {
        tenantId: tenant.id,
        moduleId: targetModule.id,
        status: 'New',
        data: recordData,
        slaDeadline
      }
    });

    // Initialize & evaluate module workflow for public portal submissions
    (async () => {
      try {
        const { WorkflowEngine } = await import('../services/workflowEngine');
        const standaloneWf = await globalPrisma.workflow.findFirst({
          where: { tenantId: tenant.id, moduleId: targetModule.id, status: 'PUBLISHED' },
          orderBy: { updatedAt: 'desc' }
        });
        const wfDef = standaloneWf
          ? { id: standaloneWf.id, name: standaloneWf.name, nodes: (standaloneWf.nodes as any[]) || [], edges: (standaloneWf.edges as any[]) || [] }
          : (targetConfig.workflow || (Array.isArray(targetConfig.workflows) ? targetConfig.workflows[0] : null));
        if (wfDef && Array.isArray(wfDef.nodes) && wfDef.nodes.length > 0) {
          const evaluated = await WorkflowEngine.evaluate(
            { id: record.id, tenantId: tenant.id, moduleId: targetModule.id, status: record.status, ...recordData },
            wfDef,
            undefined,
            (targetModule.layout as any[]) || []
          );
          const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
          await globalPrisma.record.update({
            where: { id: record.id },
            data: { workflowState: evaluated as any, ...(finalNode?.name ? { status: finalNode.name } : {}) }
          });
        }
      } catch (wfErr) {
        console.error('[PublicAPI] Workflow evaluation error on portal submit:', wfErr);
      }
    })();

    const { AutomationEngine } = await import('../services/automationEngine');
    AutomationEngine.handleEvent({
      type: 'FORM_SUBMITTED',
      tenantId: tenant.id,
      moduleId: targetModule.id,
      record: { id: record.id, ...recordData },
      metadata: { formId: 'general_portal', isTriage: isRoutedToTriage }
    }, globalPrisma).catch(err => {
      console.error('[PublicAPI] Error triggering FORM_SUBMITTED event:', err);
    });

    res.status(201).json({ 
      success: true, 
      id: record.id,
      customerRef: customerRef || record.id,
      message: 'Submission received successfully'
    });
  } catch (error: any) {
    console.error('[PublicAPI] Submission error:', error);
    res.status(500).json({ error: 'Internal system failure during submission' });
  }
});

router.get('/modules/:moduleId', async (req, res) => {
  try {
    const { moduleId } = req.params;
    const moduleData = await globalPrisma.module.findUnique({
      where: { id: moduleId }
    });
    if (!moduleData) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const config = (moduleData.config || {}) as any;
    const forms = Array.isArray(config.forms) ? config.forms : [];
    const publicForms = forms.filter((f: any) => f.usage === 'public_link' || f.usage === 'portal_site' || f.isPublic);
    const isPublicAllowed = Boolean(
      config.isPublicIntake ||
      config.isPublicPortal ||
      config.isPublicViewable ||
      publicForms.length > 0
    );

    if (!isPublicAllowed) {
      return res.status(403).json({ error: 'Access denied: Module is not configured for public access' });
    }

    res.json({
      id: moduleData.id,
      name: moduleData.name,
      description: config.description || '',
      layout: config.layout || [],
      workflow: config.workflow || (Array.isArray(config.workflows) ? config.workflows[0] : undefined),
      tabs: config.tabs || [],
      forms: publicForms
    });
  } catch (error) {
    console.error('[PublicAPI] Get module error:', error);
    res.status(500).json({ error: 'Failed to fetch public module configuration' });
  }
});

router.post('/modules/:moduleId/submissions', async (req, res) => {
  const { moduleId } = req.params;
  const { data } = req.body;
  try {
    const moduleData = await globalPrisma.module.findUnique({
      where: { id: moduleId }
    });
    if (!moduleData) {
      return res.status(404).json({ error: 'Module not found' });
    }

    const config = (moduleData.config || {}) as any;
    const forms = Array.isArray(config.forms) ? config.forms : [];
    const publicForms = forms.filter((f: any) => f.usage === 'public_link' || f.usage === 'portal_site' || f.isPublic);
    const isPublicAllowed = Boolean(
      config.isPublicIntake ||
      config.isPublicPortal ||
      config.isPublicViewable ||
      publicForms.length > 0
    );

    if (!isPublicAllowed) {
      return res.status(403).json({ error: 'Access denied: Module is not configured for public submissions' });
    }

    // Run security screening
    const screeningResult = SecurityScreeningService.screenPayload(data || {});

    if (!screeningResult.isClean) {
      // Quarantine it!
      await globalPrisma.quarantineRecord.create({
        data: {
          tenantId: moduleData.tenantId,
          sourceChannel: 'Public Form',
          sourceName: moduleData.name,
          payload: data || {},
          reasons: screeningResult.reasons,
          status: 'QUARANTINED'
        }
      });

      return res.status(201).json({ 
        success: true, 
        id: 'quarantined-' + Math.random().toString(36).substr(2, 9),
        customerRef: 'Q-' + Math.random().toString(36).substr(2, 9),
        message: 'Submission received successfully'
      });
    }

    const cleanData = screeningResult.sanitizedData;

    // Ensure the Intake Triage module exists and use it unless form is set to route directly to module
    const origConfig = (moduleData.config || {}) as any;
    const origForms = origConfig.forms || [];
    const submittedFormId = data?._formId || moduleData.id;
    const matchedForm = origForms.find((f: any) => f.id === submittedFormId);
    const routeDirect = matchedForm?.settings?.routingTarget === 'direct_module';
    const triageModule = routeDirect ? null : await ensureTriageModule(moduleData.tenantId);

    let targetModuleId = moduleData.id;
    let originalTargetModuleId = moduleData.id;
    let customerRef = undefined;

    if (triageModule || matchedForm) {
      if (triageModule && !routeDirect) {
        targetModuleId = triageModule.id;
      }
      const forms = origForms;
      const form = matchedForm;

      let prefix = undefined;
      let suffix = '';
      let nextNum = 10001;
      let isFormSpecific = false;

      if (form && form.settings && form.settings.customerRefPrefix) {
        prefix = form.settings.customerRefPrefix;
        suffix = form.settings.customerRefSuffix || '';
        nextNum = form.settings.customerRefNextNumber !== undefined ? Number(form.settings.customerRefNextNumber) : 10001;
        isFormSpecific = true;
      } else if (origConfig.customerRefPrefix) {
        prefix = origConfig.customerRefPrefix;
        suffix = origConfig.customerRefSuffix || '';
        nextNum = origConfig.customerRefNextNumber !== undefined ? Number(origConfig.customerRefNextNumber) : 10001;
      }

      if (prefix) {
        customerRef = `${prefix}-${nextNum}${suffix}`;

        if (isFormSpecific) {
          const updatedForms = forms.map((f: any) => {
            if (f.id === submittedFormId) {
              return {
                ...f,
                settings: {
                  ...(f.settings || {}),
                  customerRefNextNumber: nextNum + 1
                }
              };
            }
            return f;
          });

          await globalPrisma.module.update({
            where: { id: moduleData.id },
            data: {
              config: {
                ...origConfig,
                forms: updatedForms
              }
            }
          });
        } else {
          await globalPrisma.module.update({
            where: { id: moduleData.id },
            data: {
              config: {
                ...origConfig,
                customerRefNextNumber: nextNum + 1
              }
            }
          });
        }
      }
    }

    const submissionData = {
      ...(cleanData || {}),
      _originalModuleId: originalTargetModuleId,
      _submissionSource: 'Public Form',
      ...(customerRef ? { _customerRef: customerRef } : {}),
      ...(screeningResult.reasons.length > 0 ? { _sanitizationFlags: screeningResult.reasons } : {})
    };

    // Calculate SLA if configured in module settings
    let slaDeadline = undefined;
    const moduleConfig = (moduleData.config || {}) as any;
    if (moduleConfig.slaConfig && moduleConfig.slaConfig.breachHours) {
      slaDeadline = new Date(Date.now() + parseFloat(moduleConfig.slaConfig.breachHours) * 60 * 60 * 1000);
    }

    const record = await globalPrisma.record.create({
      data: {
        tenantId: moduleData.tenantId,
        moduleId: targetModuleId,
        status: 'New',
        data: submissionData,
        slaDeadline
      }
    });

    const { AutomationEngine } = await import('../services/automationEngine');
    AutomationEngine.handleEvent({
      type: 'FORM_SUBMITTED',
      tenantId: moduleData.tenantId,
      moduleId: targetModuleId,
      record: { id: record.id, ...submissionData },
      metadata: { formId: submittedFormId, targetModuleId: originalTargetModuleId }
    }, globalPrisma).catch(err => {
      console.error('[PublicAPI] Error triggering FORM_SUBMITTED event:', err);
    });

    // Enterprise Audit Activity Logging (Public Form Submission)
    const recTitle = submissionData.name || submissionData.premises_name || submissionData.title || customerRef || record.id;
    const submitterName = submissionData.fullName || submissionData.applicantName || submissionData.contactName || submissionData.name || 'External Applicant';
    const submitterEmail = submissionData.email || submissionData.workEmail || '';

    logRecordActivity({
      tenantId: moduleData.tenantId,
      actorId: 'public_guest',
      actor: {
        id: 'public_guest',
        name: submitterName,
        email: submitterEmail,
        type: 'PUBLIC_FORM'
      },
      action: 'RECORD_CREATED',
      category: 'CREATION',
      resourceId: record.id,
      moduleId: targetModuleId,
      moduleName: moduleData.name,
      resourceKey: customerRef,
      resourceTitle: String(recTitle),
      newValue: {
        status: 'New',
        snapshot: submissionData
      },
      description: `Submitted via Public Form "${moduleData.name}"`,
      metadata: {
        source: 'FORM',
        formId: submittedFormId,
        formTitle: moduleData.name,
        customerRef,
        ip: req.ip || (req.headers['x-forwarded-for'] as string),
        userAgent: req.headers['user-agent']
      }
    }).catch(e => console.error('[Public Submission Audit Error]:', e));

    res.status(201).json({ 
      success: true, 
      id: record.id,
      customerRef: customerRef || record.id,
      redirectUrl: matchedForm?.settings?.redirectUrl || undefined,
      message: matchedForm?.settings?.successMessage || 'Submission received successfully'
    });

  } catch (error) {
    console.error('[PublicAPI] Public submission error:', error);
    res.status(500).json({ error: 'Failed to submit form' });
  }
});

/**
 * Helper to resolve a form by ID from either db.form or embedded module config.forms
 */
async function resolvePublicFormById(formId: string) {
  const { formatFormRowForModule } = await import('../services/builderSyncService');

  const formRow = await globalPrisma.form.findUnique({
    where: { id: formId }
  });

  if (formRow) {
    const formatted = formatFormRowForModule(formRow);
    let moduleData: any = null;
    if (formRow.moduleId) {
      moduleData = await globalPrisma.module.findFirst({
        where: { id: formRow.moduleId, tenantId: formRow.tenantId }
      });
    }
    return { formRow, formatted, moduleData, tenantId: formRow.tenantId };
  }

  return null;
}

/**
 * GET /api/public/forms/:formId
 * Loads a published public/portal form with sanitized config, optional Brand Kit, Global List options, and signed prefill.
 */
router.get('/forms/:formId', async (req, res) => {
  try {
    const { formId } = req.params;
    const prefillToken = req.query.prefillToken ? String(req.query.prefillToken) : undefined;
    const resolved = await resolvePublicFormById(formId);
    if (!resolved) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const { formRow, formatted, moduleData, tenantId } = resolved;
    if (!isFormPubliclyAccessible(formRow, formatted)) {
      return res.status(403).json({ error: 'This form is not currently available for public access.' });
    }

    const payload = sanitizePublicFormResponse(formatted, moduleData);

    // Optional Brand Kit hydration (safe public visual tokens only)
    let brand: any = null;
    const brandId = formatted.settings?.brandId;
    if (brandId) {
      try {
        const bk = await (globalPrisma as any).brandKit?.findFirst({
          where: { id: String(brandId), tenantId },
          select: { id: true, name: true, primaryColor: true, secondaryColor: true, logoUrl: true, fontFamily: true, tokens: true },
        });
        if (bk) brand = bk;
      } catch {
        // Non-blocking
      }
    }

    // Hydrate referenced Global Lists for public dropdown fields
    const globalLists: Record<string, Array<{ id: string; label: string; value: string }>> = {};
    try {
      const allFields = [
        ...(Array.isArray(formatted.fields) ? formatted.fields : []),
        ...(Array.isArray(formatted.customFields) ? formatted.customFields : []),
        ...((Array.isArray(formatted.steps) ? formatted.steps : []).flatMap((s: any) => (Array.isArray(s?.fields) ? s.fields : []))),
        ...(Array.isArray((moduleData?.config as any)?.layout) ? (moduleData.config as any).layout : []),
      ];
      const listIds = Array.from(
        new Set(
          allFields
            .map((f: any) => f?.globalListId || f?.listId)
            .filter((v: any) => typeof v === 'string' && v.length > 0)
        )
      );
      if (listIds.length > 0) {
        const lists = await globalPrisma.globalList.findMany({
          where: { tenantId, id: { in: listIds } },
          include: { items: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
        });
        for (const list of lists) {
          globalLists[list.id] = (list.items || []).map((it: any) => ({
            id: it.id,
            label: it.label || it.value,
            value: it.value || it.label,
          }));
        }
      }
    } catch {
      // Non-blocking
    }

    // Optional signed prefill token verification
    let prefill: { data: Record<string, any>; allowRecordUpdate: boolean; recordId?: string } | null = null;
    if (prefillToken) {
      const verified = verifyPrefillToken(prefillToken, formId);
      if (verified && verified.tenantId === tenantId) {
        prefill = {
          data: verified.prefillData || {},
          allowRecordUpdate: Boolean(verified.allowRecordUpdate),
          recordId: verified.recordId,
        };
      }
    }

    res.json({
      ...payload,
      brand,
      globalLists,
      prefill,
    });
  } catch (err: any) {
    console.error('[PublicAPI] GET /forms/:formId error:', err);
    res.status(500).json({ error: 'Failed to load form' });
  }
});

/**
 * GET /api/public/forms/:formId/track/:customerRef
 * Real, tenant-scoped submission status lookup (only when enabled on form settings).
 */
router.get('/forms/:formId/track/:customerRef', async (req, res) => {
  try {
    const { formId, customerRef } = req.params;
    const resolved = await resolvePublicFormById(formId);
    if (!resolved || !isFormPubliclyAccessible(resolved.formRow, resolved.formatted)) {
      return res.status(404).json({ error: 'Form not found' });
    }
    const { tenantId, formatted } = resolved;
    const sub = await (globalPrisma as any).formSubmission
      ?.findFirst({
        where: { tenantId, formId: formatted.id, customerRef: String(customerRef).trim() },
        select: { customerRef: true, status: true, createdAt: true, paymentStatus: true },
      })
      .catch(() => null);

    if (!sub) {
      return res.status(404).json({ error: 'Submission reference not found' });
    }

    res.json({
      customerRef: sub.customerRef,
      status: sub.status,
      paymentStatus: sub.paymentStatus || null,
      submittedAt: sub.createdAt,
      formName: formatted.name,
    });
  } catch (err: any) {
    console.error('[PublicAPI] GET /forms/:formId/track error:', err);
    res.status(500).json({ error: 'Failed to look up submission status' });
  }
});

/**
 * POST /api/public/forms/:formId/upload
 * Scoped, virus-screened public file upload for form file fields (max 5MB).
 */
router.post('/forms/:formId/upload', async (req, res) => {
  try {
    const { formId } = req.params;
    const { fileName, mimeType, contentBase64 } = req.body || {};
    const resolved = await resolvePublicFormById(formId);
    if (!resolved || !isFormPubliclyAccessible(resolved.formRow, resolved.formatted)) {
      return res.status(403).json({ error: 'Form is not available for public uploads' });
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rl = checkPerFormRateLimit(`upload:${formId}`, clientIp, 30);
    if (!rl.allowed) {
      return res.status(429).json({ error: 'Too many file uploads. Please try again later.' });
    }

    if (!fileName || !contentBase64 || typeof contentBase64 !== 'string') {
      return res.status(400).json({ error: 'fileName and contentBase64 are required' });
    }

    const allowedMimes = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'text/plain',
      'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]);
    if (mimeType && !allowedMimes.has(String(mimeType).toLowerCase())) {
      return res.status(400).json({ error: 'Unsupported file type' });
    }

    const stripped = contentBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(stripped, 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File must be between 1 byte and 5 MB' });
    }

    const safeFileName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_');
    const scan = await SecurityScreeningService.screenFile(buffer, safeFileName);
    if (!scan.isClean) {
      return res.status(400).json({ error: 'File failed security screening' });
    }

    const uploadDir = path.join(process.cwd(), 'uploads', 'forms', resolved.tenantId, resolved.formatted.id);
    fs.mkdirSync(uploadDir, { recursive: true });
    const fileId = crypto.randomBytes(12).toString('hex');
    const storedName = `${fileId}-${safeFileName}`;
    fs.writeFileSync(path.join(uploadDir, storedName), buffer);

    res.status(201).json({
      fileId,
      fileName: safeFileName,
      mimeType: mimeType || 'application/octet-stream',
      size: buffer.length,
      storedKey: `forms/${resolved.tenantId}/${resolved.formatted.id}/${storedName}`,
    });
  } catch (err: any) {
    console.error('[PublicAPI] POST /forms/:formId/upload error:', err);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

/**
 * POST /api/public/forms/:formId/submit
 * Submits a standalone or module-bound form with optional user & parent object context.
 */
router.post('/forms/:formId/submit', async (req, res) => {
  try {
    const { formId } = req.params;
    const { data = {}, context = {}, captchaToken, prefillToken, durationSeconds, completedSteps } = req.body || {};

    const resolved = await resolvePublicFormById(formId);
    if (!resolved) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const { formRow, formatted, moduleData, tenantId } = resolved;
    if (!isFormPubliclyAccessible(formRow, formatted)) {
      return res.status(403).json({ error: 'This form is not currently accepting public submissions.' });
    }

    // 0. Honeypot spam check (silent success to avoid tipping off bots)
    const hpVal = data?._hp_field || data?._website_hp || req.body?._hp_field;
    if (hpVal && String(hpVal).trim().length > 0) {
      return res.status(201).json({
        success: true,
        id: 'ok-' + crypto.randomBytes(4).toString('hex'),
        customerRef: 'SUB-' + Math.floor(10000 + Math.random() * 90000),
        message: formatted.settings?.successMessage || 'Submission received successfully!',
      });
    }

    // 0b. Per-form IP rate limiting
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const maxPerHour = Number(formatted.settings?.publicAccess?.rateLimitPerHour) || 60;
    const rate = checkPerFormRateLimit(formatted.id, clientIp, maxPerHour);
    if (!rate.allowed) {
      return res.status(429).json({
        error: 'Too many submissions from your network. Please try again later.',
      });
    }

    // 0c. Optional Cloudflare Turnstile verification
    const turnstile = await verifyTurnstileIfRequired(formatted, captchaToken, clientIp);
    if (!turnstile.valid) {
      return res.status(400).json({ error: turnstile.error || 'Human verification failed' });
    }

    // 0d. Enforce PORTAL Role policy on target module if configured
    if (moduleData) {
      try {
        const portalRole = await globalPrisma.permissionGroup.findFirst({
          where: { tenantId, type: 'PORTAL', status: 'ACTIVE' },
          select: { modulePolicies: true },
          orderBy: { updatedAt: 'desc' },
        });
        const modPol = (portalRole?.modulePolicies as any)?.[moduleData.id];
        if (modPol && modPol.create === false) {
          return res.status(403).json({ error: 'Portal submissions are currently restricted for this module.' });
        }
      } catch {
        // Non-blocking
      }
    }

    // Verify optional signed prefill token (only trusted source for recordId update / partyId)
    const verifiedPrefill = prefillToken ? verifyPrefillToken(String(prefillToken), formId) : null;
    const trustedPrefill = verifiedPrefill && verifiedPrefill.tenantId === tenantId ? verifiedPrefill : null;

    // 1. Form Availability & Governance Checks (openAt, closeAt, maxSubmissions, oneSubmissionPerUser)
    const gov = formatted.settings?.governance;
    if (gov) {
      const now = Date.now();
      if (gov.openAt) {
        const openTs = new Date(gov.openAt).getTime();
        if (!isNaN(openTs) && now < openTs) {
          return res.status(403).json({
            error: gov.closedMessage || `This form is not yet open for submissions (opens ${new Date(gov.openAt).toLocaleString()}).`,
          });
        }
      }
      if (gov.closeAt) {
        const closeTs = new Date(gov.closeAt).getTime();
        if (!isNaN(closeTs) && now > closeTs) {
          return res.status(403).json({
            error: gov.closedMessage || `Submissions for this form closed on ${new Date(gov.closeAt).toLocaleString()}.`,
          });
        }
      }
      if ((gov.maxSubmissions && gov.maxSubmissions > 0) || gov.oneSubmissionPerUser) {
        try {
          if (gov.maxSubmissions && gov.maxSubmissions > 0) {
            let currentCount = 0;
            try {
              currentCount = await (globalPrisma as any).formSubmission.count({
                where: { tenantId, formId: formatted.id },
              });
            } catch {
              const fallbackRecs = await globalPrisma.record.findMany({
                where: { tenantId, ...(moduleData ? { moduleId: moduleData.id } : {}) },
                select: { data: true },
                take: 1000,
              });
              currentCount = fallbackRecs.filter((r: any) => (r.data as any)?._formId === formatted.id).length;
            }
            if (currentCount >= gov.maxSubmissions) {
              return res.status(403).json({
                error: gov.closedMessage || `This form has reached its maximum submission quota (${gov.maxSubmissions}).`,
              });
            }
          }
          if (gov.oneSubmissionPerUser) {
            const subEmail = String(data?.email || data?.workEmail || '').trim().toLowerCase();
            if (subEmail) {
              let duplicate = false;
              try {
                const existingSub = await (globalPrisma as any).formSubmission.findFirst({
                  where: {
                    tenantId,
                    formId: formatted.id,
                    submittedByEmail: { equals: subEmail, mode: 'insensitive' },
                  },
                  select: { id: true },
                });
                duplicate = Boolean(existingSub);
              } catch {
                duplicate = false;
              }
              if (duplicate) {
                return res.status(409).json({
                  error: 'A submission has already been recorded for this email address.',
                });
              }
            }
          }
        } catch (govErr) {
          console.warn('[PublicAPI] Governance quota check warning:', govErr);
        }
      }
    }

    // Strip internal/honeypot keys before screening
    const rawUserData: Record<string, any> = { ...(data || {}) };
    delete rawUserData._hp_field;
    delete rawUserData._website_hp;
    delete rawUserData.status;
    delete rawUserData._paymentStatus;
    delete rawUserData._paymentAmount;
    delete rawUserData._invoiceNumber;
    delete rawUserData._submittedByUserId;
    delete rawUserData._submittedByPartyId;

    const screeningResult = SecurityScreeningService.screenPayload(rawUserData);
    if (!screeningResult.isClean) {
      await globalPrisma.quarantineRecord.create({
        data: {
          tenantId,
          sourceChannel: 'Public Form',
          sourceName: formatted.name,
          payload: redactSensitivePayload(rawUserData),
          reasons: screeningResult.reasons,
          status: 'QUARANTINED'
        }
      });

      return res.status(201).json({
        success: true,
        id: 'quarantined-' + crypto.randomBytes(4).toString('hex'),
        customerRef: 'Q-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
        message: formatted.settings?.successMessage || 'Submission received successfully'
      });
    }

    const cleanData = screeningResult.sanitizedData || {};

    // Authoritative server-side field validation (required, email, url, min/max, minLength/maxLength, pattern)
    const fieldErrors = validateFormSubmissionPayload(formatted, cleanData);
    if (fieldErrors.length > 0) {
      return res.status(400).json({
        error: fieldErrors[0].message,
        fieldErrors,
      });
    }

    // Server-side Validation Ruleset Enforcement (explicit form ruleset + active module & global rulesets)
    const { blockingErrors: hardRuleErrors } = await runFormRulesets(
      globalPrisma,
      tenantId,
      formatted,
      moduleData?.id || null,
      cleanData
    );
    if (hardRuleErrors.length > 0) {
      return res.status(400).json({
        error: hardRuleErrors.map((e) => e.message).join(' | '),
        validationErrors: hardRuleErrors,
      });
    }

    const routeDirect = formatted.settings?.routingTarget === 'direct_module' && Boolean(moduleData);
    const triageModule = routeDirect ? null : await ensureTriageModule(tenantId);

    const targetModuleId = routeDirect && moduleData
      ? moduleData.id
      : (triageModule?.id || moduleData?.id);

    if (!targetModuleId) {
      return res.status(400).json({ error: 'No target module available to store submission' });
    }

    // Generate Customer Reference Number atomically using Form.customerRefSeq
    const prefix = formatted.settings?.customerRefPrefix || 'SUB';
    const suffix = formatted.settings?.customerRefSuffix || '';
    let nextNum = Math.floor(10000 + Math.random() * 90000);
    if (formRow) {
      try {
        const bumped = await globalPrisma.form.update({
          where: { id: formRow.id },
          data: { customerRefSeq: { increment: 1 } },
          select: { customerRefSeq: true },
        });
        nextNum = bumped.customerRefSeq;
      } catch {
        // Fallback if customer_ref_seq column not migrated yet
        nextNum = formatted.settings?.customerRefNextNumber !== undefined
          ? Number(formatted.settings.customerRefNextNumber)
          : nextNum;
      }
    }
    const customerRef = `${prefix}-${nextNum}${suffix}`;

    // Never trust client-supplied status on unauthenticated public submissions
    const initialStatus = formatted.settings?.autoTransitionStatus || 'New';

    // 2. Configurable People & Organisations Directory Upsert (PERSON & ORGANISATION, email-verified match)
    const { partyId: resolvedPartyId, partyName: resolvedPartyName } = await upsertDirectoryPartyFromForm(
      globalPrisma,
      tenantId,
      formatted,
      cleanData,
      customerRef,
      trustedPrefill?.partyId
    );

    // 3. Payment tracking: compute amount strictly server-side; create real Stripe Checkout Session if gateway active
    let invoiceNumber: string | undefined = undefined;
    let serverPaymentAmount: number | null = null;
    let serverPaymentStatus: string | null = null;
    let checkoutUrl: string | undefined = undefined;
    if (formatted.settings?.payment?.enabled) {
      const payCfg = formatted.settings.payment;
      const computedAmt =
        payCfg.amountMode === 'field' && payCfg.amountFieldId
          ? Number(cleanData[payCfg.amountFieldId] || 0)
          : Number(payCfg.fixedAmount || 0);
      if (computedAmt > 0) {
        serverPaymentAmount = computedAmt;
        serverPaymentStatus = 'PENDING';
        invoiceNumber = `INV-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

        if (req.body?.data?._paymentMethod === 'CARD') {
          try {
            const stripeConn = await (globalPrisma as any).paymentGatewayConnection?.findFirst({
              where: { tenantId, provider: 'STRIPE', isActive: true },
            });
            if (stripeConn?.credentials) {
              const { PaymentGatewayService } = await import('../services/paymentGatewayService');
              const creds = PaymentGatewayService.decryptCredentials('STRIPE', stripeConn.credentials as any);
              if (creds?.secretKey) {
                const origin = req.headers.origin || process.env.APP_URL || 'http://localhost:3000';
                const params = new URLSearchParams();
                params.set('mode', 'payment');
                params.set('success_url', `${origin}/public/forms/${encodeURIComponent(formatted.id)}?paid=true&ref=${encodeURIComponent(customerRef)}`);
                params.set('cancel_url', `${origin}/public/forms/${encodeURIComponent(formatted.id)}?cancelled=true`);
                params.set('line_items[0][quantity]', '1');
                params.set('line_items[0][price_data][currency]', String(payCfg.currency || 'aud').toLowerCase());
                params.set('line_items[0][price_data][unit_amount]', String(Math.round(computedAmt * 100)));
                params.set('line_items[0][price_data][product_data][name]', String(payCfg.itemTitle || formatted.name));
                params.set('metadata[customerRef]', customerRef);
                params.set('metadata[formId]', formatted.id);
                const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${creds.secretKey}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                  },
                  body: params.toString(),
                });
                if (stripeRes.ok) {
                  const stripeJson = (await stripeRes.json()) as any;
                  if (stripeJson?.url) checkoutUrl = stripeJson.url;
                }
              }
            }
          } catch (payErr: any) {
            console.warn('[PublicAPI] Stripe checkout session fallback to PENDING invoice:', payErr?.message || payErr);
          }
        }
      }
    }

    const submittedEmail = String(cleanData.email || cleanData.workEmail || '').trim() || null;
    const submittedName =
      String(cleanData.fullName || cleanData.applicantName || cleanData.name || '').trim() ||
      submittedEmail ||
      'Guest User';

    const submissionData: Record<string, any> = {
      ...cleanData,
      _formId: formatted.id,
      _formName: formatted.name,
      _formUsage: formatted.usage,
      _originalModuleId: moduleData?.id || undefined,
      _submissionSource: formatted.usage === 'portal_site' ? 'Portal Site Form' : 'Public Form',
      _customerRef: customerRef,
      ...(invoiceNumber ? { _invoiceNumber: invoiceNumber } : {}),
      ...(serverPaymentStatus ? { _paymentStatus: serverPaymentStatus, _paymentAmount: serverPaymentAmount } : {}),
      ...(resolvedPartyId ? { _submittedByPartyId: resolvedPartyId, _submittedByPartyName: resolvedPartyName } : {}),
      ...(submittedEmail ? { _submittedByEmail: submittedEmail } : {}),
      ...(submittedName ? { _submittedByName: submittedName } : {}),
      ...(context?.siteId && typeof context.siteId === 'string' ? { _siteId: context.siteId } : {}),
    };

    // Either update an authorized record (via signed prefillToken) or create a new Record
    let record: any;
    if (trustedPrefill?.allowRecordUpdate && trustedPrefill.recordId) {
      const existingRec = await globalPrisma.record.findFirst({
        where: { id: trustedPrefill.recordId, tenantId },
      });
      if (existingRec) {
        const mergedData = {
          ...((existingRec.data && typeof existingRec.data === 'object' ? existingRec.data : {}) as Record<string, any>),
          ...submissionData,
        };
        record = await globalPrisma.record.update({
          where: { id: existingRec.id },
          data: { data: mergedData },
        });
      }
    }
    if (!record) {
      record = await globalPrisma.record.create({
        data: {
          tenantId,
          moduleId: targetModuleId,
          status: String(initialStatus),
          data: submissionData,
        },
      });
    }

    // Persist dedicated FormSubmission row (indexed, scalable analytics & governance)
    if (formRow) {
      await (globalPrisma as any).formSubmission
        ?.create({
          data: {
            tenantId,
            formId: formRow.id,
            recordId: record.id,
            moduleId: targetModuleId,
            customerRef,
            status: String(initialStatus),
            source: submissionData._submissionSource,
            submittedByEmail: submittedEmail,
            submittedByName: submittedName,
            submittedByPartyId: resolvedPartyId || null,
            paymentStatus: serverPaymentStatus,
            paymentAmount: serverPaymentAmount,
            invoiceNumber: invoiceNumber || null,
            durationSeconds: typeof durationSeconds === 'number' && durationSeconds > 0 ? Math.round(durationSeconds) : null,
            completedSteps: typeof completedSteps === 'number' && completedSteps > 0 ? Math.round(completedSteps) : null,
            data: submissionData,
          },
        })
        .catch((subErr: any) => {
          console.warn('[PublicAPI] FormSubmission create fallback:', subErr?.message || subErr);
        });
    }

    // Execute Cross-Aurora post-submit integrations (Workflows + WorkflowRun, Email, PDF Document, Connector Action)
    executeFormPostSubmitIntegrations({
      db: globalPrisma,
      tenantId,
      formatted,
      moduleData,
      targetModuleId,
      record,
      submissionData,
      customerRef,
      submittedEmail,
    });

    const { AutomationEngine } = await import('../services/automationEngine');
    AutomationEngine.handleEvent({
      type: 'FORM_SUBMITTED',
      tenantId,
      moduleId: targetModuleId,
      record: { id: record.id, ...submissionData },
      metadata: {
        formId: formatted.id,
        formName: formatted.name,
        targetModuleId: moduleData?.id || targetModuleId,
        customerRef,
        pdfTemplateId: formatted.settings?.postSubmit?.pdfTemplateId,
        notifyEmails: formatted.settings?.postSubmit?.notifyEmails
      }
    }, globalPrisma).catch(err => {
      console.error('[PublicAPI] Error triggering FORM_SUBMITTED event:', err);
    });

    // Outbound Post-Submit Webhook Dispatch with SSRF protection
    const webhookUrl = formatted.settings?.postSubmit?.webhookUrl;
    if (webhookUrl && typeof webhookUrl === 'string' && webhookUrl.startsWith('http')) {
      try {
        const safeUrl = assertSafeOutboundUrl(webhookUrl);
        fetch(safeUrl.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Aurora-Event': 'FORM_SUBMITTED',
            'X-Aurora-Form-Id': String(formatted.id),
          },
          body: JSON.stringify({
            event: 'FORM_SUBMITTED',
            formId: formatted.id,
            formName: formatted.name,
            customerRef,
            recordId: record.id,
            moduleId: targetModuleId,
            submittedAt: new Date().toISOString(),
            data: submissionData,
          }),
        }).catch((whErr) => {
          console.warn('[PublicAPI] Outbound form webhook warning:', whErr.message);
        });
      } catch (ssrfErr: any) {
        console.warn('[PublicAPI] Blocked unsafe form webhook URL:', ssrfErr?.message || ssrfErr);
      }
    }

    res.status(201).json({
      success: true,
      id: record.id,
      customerRef,
      invoiceNumber,
      paymentStatus: serverPaymentStatus || undefined,
      paymentAmount: serverPaymentAmount || undefined,
      checkoutUrl,
      partyId: resolvedPartyId,
      pdfTemplateId: formatted.settings?.postSubmit?.pdfTemplateId || undefined,
      redirectUrl: formatted.settings?.redirectUrl || undefined,
      message: formatted.settings?.successMessage || 'Submission received successfully!'
    });
  } catch (err: any) {
    console.error('[PublicAPI] POST /forms/:formId/submit error:', err);
    res.status(500).json({ error: 'Failed to submit form' });
  }
});

/**
 * POST /api/public/forms/:formId/drafts
 * Saves an in-progress form draft ("Save & Resume Later") in FormDraft with CSPRNG token & 30-day TTL.
 */
router.post('/forms/:formId/drafts', async (req, res) => {
  try {
    const { formId } = req.params;
    const { data = {}, stepId = null, stepIndex = null, token: existingToken, email } = req.body || {};

    const resolved = await resolvePublicFormById(formId);
    if (!resolved || !resolved.formRow) {
      return res.status(404).json({ error: 'Form not found' });
    }
    if (!isFormPubliclyAccessible(resolved.formRow, resolved.formatted)) {
      return res.status(403).json({ error: 'This form is not currently available.' });
    }
    if (resolved.formatted.settings?.allowSaveDraft === false) {
      return res.status(403).json({ error: 'Saving drafts is disabled for this form.' });
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rl = checkPerFormRateLimit(`draft:${resolved.formRow.id}`, clientIp, 60);
    if (!rl.allowed) {
      return res.status(429).json({ error: 'Too many draft saves. Please try again later.' });
    }

    const screening = SecurityScreeningService.screenPayload(data || {});
    if (!screening.isClean) {
      return res.status(400).json({ error: 'Draft content failed security screening.' });
    }
    const cleanDraftData = screening.sanitizedData || {};
    const savedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    let token = generateDraftToken();
    try {
      // Only reuse an existing token if it already exists for this exact form & tenant
      if (existingToken && typeof existingToken === 'string') {
        const existingDraft = await (globalPrisma as any).formDraft.findFirst({
          where: { token: existingToken, formId: resolved.formRow.id, tenantId: resolved.tenantId },
        });
        if (existingDraft) {
          token = existingDraft.token;
          await (globalPrisma as any).formDraft.update({
            where: { id: existingDraft.id },
            data: {
              data: cleanDraftData,
              stepId: stepId ? String(stepId) : null,
              stepIndex: typeof stepIndex === 'number' ? stepIndex : null,
              email: email ? String(email).trim() : existingDraft.email,
              expiresAt,
            },
          });
          return res.status(200).json({ success: true, token, savedAt, expiresAt: expiresAt.toISOString(), message: 'Draft updated successfully' });
        }
      }

      await (globalPrisma as any).formDraft.create({
        data: {
          tenantId: resolved.tenantId,
          formId: resolved.formRow.id,
          token,
          email: email ? String(email).trim() : null,
          stepId: stepId ? String(stepId) : null,
          stepIndex: typeof stepIndex === 'number' ? stepIndex : null,
          data: cleanDraftData,
          expiresAt,
        },
      });
    } catch (draftErr: any) {
      console.warn('[PublicAPI] FormDraft table write error:', draftErr?.message || draftErr);
      return res.status(503).json({ error: 'Draft storage is temporarily unavailable.' });
    }

    res.status(201).json({
      success: true,
      token,
      savedAt,
      expiresAt: expiresAt.toISOString(),
      message: 'Draft saved successfully'
    });
  } catch (err: any) {
    console.error('[PublicAPI] POST /forms/:formId/drafts error:', err);
    res.status(500).json({ error: 'Failed to save draft' });
  }
});

/**
 * GET /api/public/forms/:formId/drafts/:token
 * Retrieves a non-expired saved form draft by token.
 */
router.get('/forms/:formId/drafts/:token', async (req, res) => {
  try {
    const { formId, token } = req.params;
    const resolved = await resolvePublicFormById(formId);
    if (!resolved || !resolved.formRow || !isFormPubliclyAccessible(resolved.formRow, resolved.formatted)) {
      return res.status(404).json({ error: 'Draft not found' });
    }

    try {
      const draft = await (globalPrisma as any).formDraft.findFirst({
        where: {
          token,
          formId: resolved.formRow.id,
          tenantId: resolved.tenantId,
          expiresAt: { gt: new Date() },
        },
      });
      if (draft) {
        return res.json({
          token: draft.token,
          data: draft.data || {},
          stepId: draft.stepId || null,
          stepIndex: draft.stepIndex ?? null,
          email: draft.email || null,
          savedAt: draft.updatedAt || draft.createdAt,
          expiresAt: draft.expiresAt,
        });
      }
    } catch {
      // Fallback check for legacy drafts prior to migration
    }

    const currentSchema = (resolved.formRow.schema && typeof resolved.formRow.schema === 'object')
      ? (resolved.formRow.schema as any)
      : {};
    const legacyDraft = currentSchema._drafts?.[token];
    if (!legacyDraft) {
      return res.status(404).json({ error: 'Draft token not found or expired' });
    }

    res.json(legacyDraft);
  } catch (err: any) {
    console.error('[PublicAPI] GET /forms/:formId/drafts/:token error:', err);
    res.status(500).json({ error: 'Failed to load draft' });
  }
});


router.post('/webhooks/workflows/:workflowId', async (req, res) => {
  const { workflowId } = req.params;
  const payload = req.body || {};

  try {
    const wf = await (globalPrisma.workflow as any).findUnique({
      where: { id: workflowId }
    });
    if (!wf || wf.status !== 'PUBLISHED') {
      return res.status(404).json({ error: 'Published workflow not found' });
    }

    if (wf.webhookSecret) {
      const incomingSig = (req.headers['x-aurora-signature'] || req.headers['x-webhook-secret'] || '') as string;
      const rawPayload = JSON.stringify(payload);
      const expectedHmac = crypto.createHmac('sha256', wf.webhookSecret).update(rawPayload).digest('hex');
      const cleanedSig = incomingSig.replace(/^sha256=/i, '').trim();
      const valid = Boolean(cleanedSig) && (cleanedSig === wf.webhookSecret || cleanedSig === expectedHmac);
      if (!valid) {
        return res.status(401).json({ error: 'Unauthorized: Invalid or missing webhook signature' });
      }
    }

    const { WorkflowEngine } = await import('../services/workflowEngine');
    const wfDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
    const evaluated = await WorkflowEngine.evaluate({ ...payload, tenantId: wf.tenantId, moduleId: wf.moduleId || undefined }, wfDef);
    const finalNode = wfDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
    const runStatus = evaluated.status || (finalNode?.type === 'END' ? 'COMPLETED' : 'RUNNING');

    const run = await (globalPrisma as any).workflowRun.create({
      data: {
        workflowId: wf.id,
        tenantId: wf.tenantId,
        workflowVersion: wf.version || 1,
        moduleId: wf.moduleId || null,
        status: runStatus,
        triggerSource: 'WEBHOOK',
        currentNodeId: evaluated.currentNodeId,
        activeNodeIds: (evaluated.activeNodeIds || [evaluated.currentNodeId]) as any,
        inputData: payload as any,
        stepLogs: evaluated.history as any,
        stepOutputs: (evaluated.stepOutputs || {}) as any,
        completedAt: runStatus === 'COMPLETED' ? new Date() : null
      }
    }).catch(() => null);

    res.status(202).json({
      success: true,
      workflowId: wf.id,
      runId: run?.id || null,
      status: runStatus,
      currentNodeId: evaluated.currentNodeId
    });
  } catch (err: any) {
    console.error('[PublicRoutes] Workflow webhook trigger error:', err);
    res.status(500).json({ error: 'Failed to trigger workflow via webhook' });
  }
});

router.post('/webhooks/:automationId', async (req, res) => {
  const { automationId } = req.params;
  const payload = req.body || {};

  try {
    const automation = await globalPrisma.automation.findUnique({
      where: { id: automationId, isActive: true }
    });

    if (!automation) {
      return res.status(404).json({ error: 'Active automation not found' });
    }

    const triggersConfig = Array.isArray(automation.triggers) ? automation.triggers : [];
    const webhookTrigger = triggersConfig.find((t: any) => t.type === 'INBOUND_WEBHOOK');

    if (!webhookTrigger) {
      return res.status(400).json({ error: 'Automation is not configured for webhook triggers' });
    }

    // Verify secret / HMAC signature using timing-safe comparison (headers only, no query params)
    const expectedSecret = (webhookTrigger as any).secret || (webhookTrigger as any).config?.secret;
    if (expectedSecret) {
      const incomingSecret = (req.headers['x-aurora-signature'] || req.headers['x-webhook-secret'] || '') as string;
      if (!incomingSecret) {
        return res.status(401).json({ error: 'Unauthorized: Missing webhook signature header' });
      }

      const rawPayload = JSON.stringify(payload);
      const { verifyWebhookSignature } = await import('../lib/workflowSecurity');
      const providedBuf = Buffer.from(incomingSecret.trim());
      const expectedBuf = Buffer.from(String(expectedSecret));
      const directMatch = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
      const hmacMatch = verifyWebhookSignature(rawPayload, String(expectedSecret), incomingSecret);

      if (!directMatch && !hmacMatch) {
        return res.status(403).json({ error: 'Forbidden: Invalid webhook secret or signature' });
      }
    }

    // Run security screening
    const screeningResult = SecurityScreeningService.screenPayload(payload);

    if (!screeningResult.isClean) {
      const { redactSensitivePayload } = await import('../lib/workflowSecurity');
      await (globalPrisma.quarantineRecord as any).create({
        data: {
          tenantId: automation.tenantId,
          automationId: automation.id,
          sourceChannel: 'Webhook',
          sourceName: automation.name,
          payload: redactSensitivePayload(payload || {}),
          reasons: screeningResult.reasons,
          status: 'QUARANTINED'
        }
      });

      return res.status(202).json({
        success: true,
        message: 'Webhook trigger accepted'
      });
    }

    const cleanPayload = screeningResult.sanitizedData || {};
    if (screeningResult.reasons.length > 0) {
      cleanPayload._sanitizationFlags = screeningResult.reasons;
    }

    const { AutomationEngine } = await import('../services/automationEngine');
    const { getScopedPrisma } = await import('../lib/prisma');
    const scopedDb = getScopedPrisma(automation.tenantId, 'system', true);
    AutomationEngine.runPipeline(automation, null, cleanPayload, 'INBOUND_WEBHOOK', scopedDb).catch(err => {
      console.error('[WebhookAPI] Pipeline failed:', err);
    });

    res.status(202).json({
      success: true,
      message: 'Webhook trigger accepted'
    });
  } catch (error: any) {
    console.error('[WebhookAPI] Error:', error);
    res.status(500).json({ error: 'Internal server error processing webhook' });
  }
});

/**
 * GET /api/public/sites/:id/records
 * Query records for Aurora data-bound site widgets (e.g. Record Grid / Record Detail)
 */
router.get('/sites/:id/records', async (req, res) => {
  try {
    const { id } = req.params;
    const { moduleId, search } = req.query;

    if (!moduleId || String(moduleId) === 'undefined') {
      return res.status(400).json({ error: 'Missing required moduleId parameter' });
    }

    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });

    if (!site || site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }

    // Verify module exists, belongs to this tenant, and is explicitly allowed for public access
    const targetModule = await globalPrisma.module.findFirst({
      where: {
        id: String(moduleId),
        tenantId: site.tenantId
      }
    });

    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found for this site' });
    }

    const boundModuleIds = getBoundModuleIdsForSite(site);
    const moduleConfig = (targetModule.config as any) || {};
    const isPublicAllowed = Boolean(
      moduleConfig.isPublicViewable ??
      moduleConfig.isPublicPortal ??
      moduleConfig.isPublicIntake
    );

    if (!isPublicAllowed || (boundModuleIds.size > 0 && !boundModuleIds.has(targetModule.id))) {
      return res.status(403).json({ error: 'Access denied: Module is not configured for public viewing on this site' });
    }

    const whereClause: any = {
      tenantId: site.tenantId,
      moduleId: targetModule.id,
      status: { in: ['active', 'Active', 'Published', 'Lodged', 'Open', 'New'] }
    };

    const records = await globalPrisma.record.findMany({
      where: whereClause,
      take: 50,
      orderBy: { createdAt: 'desc' }
    });

    let formattedRecords = records.map(r => {
      const d = stripSensitiveRecordFields((r.data || {}) as Record<string, any>);
      return {
        id: r.id,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        ...d
      };
    });

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      formattedRecords = formattedRecords.filter(item => 
        JSON.stringify(item).toLowerCase().includes(q)
      );
    }

    res.json(formattedRecords);
  } catch (err: any) {
    console.error('[PublicAPI] GET /sites/:id/records error:', err);
    res.status(500).json({ error: 'Failed to fetch site records' });
  }
});

/**
 * POST /api/public/sites/:id/track
 * Self-service tracking for applications, bonds, and claims
 */
router.post('/sites/:id/track', async (req, res) => {
  try {
    const { id } = req.params;
    const { trackingCode } = req.body;

    if (!trackingCode) {
      return res.status(400).json({ error: 'Tracking code is required' });
    }

    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });

    if (!site || site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }

    const cleanCode = String(trackingCode).trim();
    if (cleanCode.length < 3 || cleanCode.length > 80) {
      return res.status(400).json({ error: 'Invalid reference code format' });
    }

    const tenantModules = await globalPrisma.module.findMany({
      where: { tenantId: site.tenantId },
      select: { id: true, config: true }
    });
    const publicModuleIds = tenantModules
      .filter((m) => {
        const cfg = (m.config as any) || {};
        return Boolean(cfg.isPublicViewable || cfg.isPublicPortal || cfg.isPublicIntake);
      })
      .map((m) => m.id);

    if (publicModuleIds.length === 0) {
      return res.status(404).json({ error: `No record found matching code "${cleanCode}". Please verify your reference number.` });
    }

    const allRecords = await globalPrisma.record.findMany({
      where: { tenantId: site.tenantId, moduleId: { in: publicModuleIds } },
      take: 200,
      orderBy: { createdAt: 'desc' }
    });

    const match = allRecords.find(r => {
      const data = (r.data || {}) as Record<string, any>;
      return (
        r.id === cleanCode ||
        data._customerRef === cleanCode ||
        data.trackingCode === cleanCode ||
        data.referenceNumber === cleanCode
      );
    });

    if (!match) {
      return res.status(404).json({ error: `No record found matching code "${cleanCode}". Please verify your reference number.` });
    }

    const data = (match.data || {}) as Record<string, any>;
    const status = match.status || data.status || 'Received';
    const createdDate = new Date(match.createdAt).toISOString().split('T')[0];

    res.json({
      found: true,
      trackingCode: cleanCode,
      status,
      stepIndex: status.toLowerCase().includes('approved') || status.toLowerCase().includes('completed') ? 3 : status.toLowerCase().includes('review') ? 2 : 1,
      steps: [
        { label: 'Submitted', date: createdDate, completed: true },
        { label: 'Verification', date: createdDate, completed: true },
        { label: status, date: 'Current Stage', completed: false, current: true },
        { label: 'Completed', date: 'Pending', completed: false }
      ],
      details: {
        reference: cleanCode,
        status,
        submittedDate: createdDate
      }
    });

  } catch (err: any) {
    console.error('[PublicAPI] POST /sites/:id/track error:', err);
    res.status(500).json({ error: 'Failed to perform tracking lookup' });
  }
});

/**
 * GET /api/public/sites/:id/chat/session
 * Initializes or retrieves the visitor's active Service Desk Site Chat session
 */
router.get('/sites/:id/chat/session', handleGetOrInitPublicSiteChatSession);

/**
 * POST /api/public/sites/:id/chat
 * Live Online Chat support message submission (Connected to Service Desk Engine)
 */
router.post('/sites/:id/chat', handlePublicSiteChatMessage);

/**
 * POST /api/public/sites/:id/chat/card-action
 * Interactive card actions (inline forms, booking confirmation, invoice payment) in Site Chat
 */
router.post('/sites/:id/chat/card-action', handleServiceDeskCardAction);

/**
 * POST /api/public/sites/:id/bonds
 * Turnkey Property Bond Lodgement & Management API
 */
router.post('/sites/:id/bonds', async (req, res) => {
  try {
    const { id } = req.params;
    const bondData = req.body || {};

    const site = await globalPrisma.site.findFirst({
      where: { OR: [{ id }, { domain: id }] }
    });

    if (!site || site.status !== 'active') {
      return res.status(404).json({ error: 'Site not found' });
    }
    if (site.category === 'internal' || site.access !== 'Public') {
      return res.status(403).json({ error: 'Authentication is required to access this site.' });
    }

    const bondsModule = await globalPrisma.module.findFirst({
      where: { id: 'mod-bonds-hub', tenantId: site.tenantId }
    });
    if (!bondsModule) {
      return res.status(400).json({ error: 'Lodgement module is not configured for this workspace.' });
    }

    const screeningResult = SecurityScreeningService.screenPayload(bondData);
    if (!screeningResult.isClean) {
      return res.status(400).json({ error: 'Submission rejected by security screening.' });
    }

    const bondRef = 'BND-' + Math.floor(100000 + Math.random() * 900000);

    // Save as record in tenant
    const record = await globalPrisma.record.create({
      data: {
        tenantId: site.tenantId,
        moduleId: 'mod-bonds-hub',
        status: 'Lodged',
        data: {
          bondNumber: bondRef,
          _customerRef: bondRef,
          propertyAddress: bondData.propertyAddress || '123 Aurora Street',
          bondAmount: bondData.bondAmount || '2000',
          tenantName: bondData.tenantName || bondData.applicantName || 'Portal Resident',
          tenantEmail: bondData.tenantEmail || 'resident@example.com',
          landlordName: bondData.landlordName || 'Aurora Property Management',
          bondStatus: 'Active / Lodged',
          lodgedDate: new Date().toISOString(),
          ...bondData
        }
      }
    });

    res.status(201).json({
      success: true,
      bondNumber: bondRef,
      recordId: record.id,
      message: `Property Bond ${bondRef} successfully lodged with tenancy register!`
    });

  } catch (err: any) {
    console.error('[PublicAPI] POST /sites/:id/bonds error:', err);
    res.status(500).json({ error: 'Failed to lodge property bond' });
  }
});

/**
 * POST /api/public/checkout
 * Omni-channel portal checkout for online orders and payable public forms
 */
router.post('/checkout', async (req, res) => {
  try {
    const { 
      tenantSlug, 
      siteId, 
      moduleId,
      formData = {}, 
      items = [], 
      paymentMethod = 'CARD',
      voucherCode,
      customerDetails = {} 
    } = req.body;

    let tenant = null;
    if (tenantSlug) {
      tenant = await globalPrisma.tenant.findUnique({ where: { subdomain: tenantSlug } });
    } else if (siteId) {
      const site = await globalPrisma.site.findUnique({ where: { id: siteId } });
      if (site) {
        tenant = await globalPrisma.tenant.findUnique({ where: { id: site.tenantId } });
      }
    }

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant or Site not found' });
    }

    const { AccountingService } = await import('../services/accountingService');
    const { InventoryService } = await import('../services/inventoryService');
    const { VoucherService } = await import('../services/voucherService');
    await AccountingService.ensureStandardChartOfAccounts(tenant.id, globalPrisma);

    let subtotal = 0;
    let taxTotal = 0;
    const formattedItems = [];

    for (const item of items) {
      const qty = Number(item.quantity || 1);
      if (qty <= 0 || isNaN(qty)) {
        return res.status(400).json({ error: 'Invalid item quantity' });
      }

      let price = Number(item.unitPrice || item.basePrice || 0);
      const catalogItemId = item.catalogItemId || item.id || null;

      // Anti-tampering: verify against database price if catalog item exists
      if (catalogItemId) {
        const dbCatalogItem = await globalPrisma.catalogItem.findUnique({
          where: { id: catalogItemId }
        });
        if (dbCatalogItem) {
          if (dbCatalogItem.tenantId !== tenant.id) {
            return res.status(400).json({ error: 'Catalog item does not belong to this site or organization' });
          }
          price = Number(dbCatalogItem.basePrice);
        }
      }

      if (price < 0 || isNaN(price)) {
        return res.status(400).json({ error: 'Invalid item price' });
      }

      const taxRate = Number(item.taxRate !== undefined ? item.taxRate : 0.10);
      const lineSubtotal = qty * price;
      const lineTax = Math.round((lineSubtotal * taxRate) * 100) / 100;

      subtotal += lineSubtotal;
      taxTotal += lineTax;

      formattedItems.push({
        catalogItemId: item.catalogItemId || item.id || null,
        title: item.title || item.name || 'Portal Item',
        quantity: qty,
        unitPrice: price,
        taxRate,
        lineTotal: lineSubtotal + lineTax
      });
    }

    let discountTotal = 0;
    if (voucherCode) {
      try {
        const vResult = await VoucherService.redeemVoucher(
          tenant.id,
          voucherCode,
          subtotal + taxTotal,
          'SITE_ORDER',
          'PORTAL-CHECKOUT',
          globalPrisma
        );
        discountTotal = vResult.amountRedeemed;
      } catch (err: any) {
        return res.status(400).json({ error: `Voucher error: ${err.message}` });
      }
    }

    const totalDue = Math.max(0, Math.round((subtotal + taxTotal - discountTotal) * 100) / 100);
    const receiptRef = 'RCP-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substr(2, 4).toUpperCase();

    // 1. Decrement inventory for physical catalog items
    for (const item of formattedItems) {
      if (item.catalogItemId) {
        try {
          await InventoryService.recordMovement(tenant.id, {
            catalogItemId: item.catalogItemId,
            quantityDelta: -item.quantity,
            movementType: 'ONLINE_ORDER',
            notes: `Portal Checkout: ${receiptRef}`
          }, undefined, globalPrisma);
        } catch (err) {
          console.warn('[PublicCheckout] Stock relief skipped/failed:', err);
        }
      }
    }

    // 2. Post to General Ledger:
    // Debit: 1055 Online Gateway Clearing ($totalDue)
    // Debit: 2200 Voucher Liability ($discountTotal)
    // Credit: 4200 Lodgment / Portal Revenue ($subtotal)
    // Credit: 2100 GST/Tax Payable ($taxTotal)
    const gatewayClearing = await globalPrisma.chartOfAccount.findFirst({
      where: { tenantId: tenant.id, systemAccount: 'GATEWAY_CLEARING' }
    });
    const feeRevenue = await globalPrisma.chartOfAccount.findFirst({
      where: { tenantId: tenant.id, accountCode: '4200' }
    });
    const taxPayable = await globalPrisma.chartOfAccount.findFirst({
      where: { tenantId: tenant.id, systemAccount: 'GST_PAYABLE' }
    });
    const voucherLiability = await globalPrisma.chartOfAccount.findFirst({
      where: { tenantId: tenant.id, systemAccount: 'VOUCHER_LIABILITY' }
    });

    const journalLines: any[] = [];
    if (gatewayClearing && totalDue > 0) {
      journalLines.push({
        accountId: gatewayClearing.id,
        debit: totalDue,
        credit: 0,
        description: `Stripe online portal payment for ${receiptRef}`
      });
    }

    if (voucherLiability && discountTotal > 0) {
      journalLines.push({
        accountId: voucherLiability.id,
        debit: discountTotal,
        credit: 0,
        description: `Voucher redeemed on portal order ${receiptRef}`
      });
    }

    if (feeRevenue && subtotal > 0) {
      journalLines.push({
        accountId: feeRevenue.id,
        debit: 0,
        credit: Math.round(subtotal * 100) / 100,
        description: `Portal revenue: ${receiptRef}`
      });
    }

    if (taxPayable && taxTotal > 0) {
      journalLines.push({
        accountId: taxPayable.id,
        debit: 0,
        credit: Math.round(taxTotal * 100) / 100,
        description: `GST collected on ${receiptRef}`
      });
    }

    let journalId = null;
    if (journalLines.length >= 2) {
      try {
        const journal = await AccountingService.postJournalEntry(tenant.id, {
          date: new Date(),
          sourceModule: 'PORTAL_PAYMENT',
          sourceReferenceId: receiptRef,
          narration: `Portal Order / Payable Form: ${receiptRef}`,
          lines: journalLines
        }, globalPrisma);
        journalId = journal.id;
      } catch (err) {
        console.error('[PublicCheckout] GL journal error:', err);
      }
    }

    // 3. Create Record in Target Module or Intake Triage
    let targetModule = null;
    if (moduleId) {
      targetModule = await globalPrisma.module.findUnique({ where: { id: moduleId } });
    }
    if (!targetModule) {
      targetModule = await globalPrisma.module.findFirst({
        where: { tenantId: tenant.id, config: { path: ['isIntakeTriage'], equals: true } }
      });
    }

    let recordId = null;
    if (targetModule) {
      const record = await globalPrisma.record.create({
        data: {
          tenantId: tenant.id,
          moduleId: targetModule.id,
          status: 'Paid / Lodged',
          data: {
            ...formData,
            _customerRef: receiptRef,
            _paymentStatus: 'PAID',
            _paymentMethod: paymentMethod,
            _receiptNumber: receiptRef,
            _amountPaid: totalDue,
            _voucherDiscount: discountTotal,
            _journalId: journalId,
            _paidAt: new Date().toISOString(),
            submittedBy: customerDetails.name || formData.fullName || 'Portal User',
            email: customerDetails.email || formData.email || ''
          }
        }
      });
      recordId = record.id;
    }

    res.status(201).json({
      success: true,
      receiptNumber: receiptRef,
      recordId,
      subtotal: Math.round(subtotal * 100) / 100,
      discountTotal: Math.round(discountTotal * 100) / 100,
      taxTotal: Math.round(taxTotal * 100) / 100,
      totalPaid: totalDue,
      paymentStatus: 'CLEARED',
      message: 'Payment and order successfully completed.'
    });

  } catch (err: any) {
    console.error('[PublicCheckout] Checkout error:', err);
    res.status(500).json({ error: err.message || 'Failed to complete portal checkout' });
  }
});

/**
 * GET /api/public/invoices/:identifier
 * Public portal invoice lookup by ID or Invoice Number
 */
router.get('/invoices/:identifier', async (req, res) => {
  try {
    const { identifier } = req.params;
    const providedToken = (req.query.token || req.headers['x-invoice-token']) as string;

    const invoice = await globalPrisma.invoice.findFirst({
      where: {
        OR: [
          { id: identifier },
          { invoiceNumber: { equals: identifier, mode: 'insensitive' } }
        ]
      },
      include: {
        lines: true,
        customer: true,
        payments: true,
      }
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found. Please verify the invoice number.' });
    }

    // Require signed HMAC token unconditionally for all public invoice views to prevent IDOR / enumeration
    const invoiceSecret = process.env.ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'aurora-invoice-salt';
    const expectedToken = crypto.createHmac('sha256', invoiceSecret).update(`${invoice.id}:${invoice.tenantId}`).digest('hex').substring(0, 24);

    if (!providedToken || providedToken !== expectedToken) {
      return res.status(403).json({ error: 'Secure access token required to view this invoice.' });
    }

    res.json({
      ...invoice,
      publicAccessToken: expectedToken
    });
  } catch (err: any) {
    console.error('[PublicInvoiceLookup] Error:', err);
    res.status(500).json({ error: err.message || 'Failed to lookup invoice' });
  }
});

/**
 * POST /api/public/invoices/:id/pay
 * Public portal invoice payment endpoint (requires cryptographic invoice access token)
 */
router.post('/invoices/:id/pay', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, paymentMethod = 'CARD_ONLINE', reference, token } = req.body;
    const providedToken = token || req.query.token || req.headers['x-invoice-token'];

    const invoice = await globalPrisma.invoice.findUnique({ where: { id } });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const invoiceSecret = process.env.ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'aurora-invoice-salt';
    const expectedToken = crypto.createHmac('sha256', invoiceSecret).update(`${invoice.id}:${invoice.tenantId}`).digest('hex').substring(0, 24);

    if (providedToken !== expectedToken) {
      return res.status(403).json({ error: 'Forbidden: Invalid or missing invoice payment authorization token.' });
    }

    const { InvoiceService } = await import('../services/invoiceService');
    const result = await InvoiceService.recordInvoicePayment(
      invoice.tenantId,
      invoice.id,
      Number(amount || invoice.total),
      paymentMethod,
      undefined,
      reference || `Online Portal Payment`,
      undefined,
      globalPrisma
    );

    res.json({
      success: true,
      message: `Invoice ${invoice.invoiceNumber} paid successfully`,
      ...result
    });
  } catch (err: any) {
    console.error('[PublicInvoicePay] Error:', err);
    res.status(500).json({ error: err.message || 'Failed to pay invoice' });
  }
});

/**
 * POST /api/public/agents/:id/chat
 * Public Portal / Site Chat Widget endpoint for Agents with Portal Widget channel enabled
 */
router.post('/agents/:id/chat', async (req, res) => {
  try {
    const { id } = req.params;
    const { prompt, history } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Message prompt is required' });
    }

    const agent = await globalPrisma.agent.findUnique({ where: { id } });
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    const cfg = (agent.config && typeof agent.config === 'object' ? agent.config : {}) as any;
    const portalWidget = cfg.channels?.portalWidget;
    if (cfg.status !== 'ACTIVE' || !portalWidget?.enabled) {
      return res.status(403).json({ error: 'Public chat widget is not enabled for this agent' });
    }

    // Enforce allowedOrigins if configured
    if (Array.isArray(portalWidget.allowedOrigins) && portalWidget.allowedOrigins.length > 0) {
      const origin = String(req.headers.origin || '').toLowerCase();
      const allowed = portalWidget.allowedOrigins.some(
        (o: string) => origin === String(o).trim().toLowerCase()
      );
      if (origin && !allowed) {
        return res.status(403).json({ error: 'Origin not permitted for this agent widget' });
      }
    }

    const { runAgentExecution } = await import('../services/agentRunnerService');
    const result = await runAgentExecution({
      db: globalPrisma,
      tenantId: agent.tenantId,
      agentId: agent.id,
      prompt: prompt.trim().slice(0, 2000),
      history: Array.isArray(history) ? history.slice(-6) : [],
      trigger: 'API',
    });

    res.json({
      id: result.id,
      content: result.content,
      timestamp: result.timestamp,
      matchedTopicName: result.matchedTopicName,
      requiresApproval: result.requiresApproval,
    });
  } catch (err: any) {
    console.error('[PublicAgentChat] Error:', err);
    res.status(500).json({ error: 'Failed to process agent message' });
  }
});

export default router;

