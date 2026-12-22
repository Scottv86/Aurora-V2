import express from 'express';
import { Prisma } from '@prisma/client';
import { emitTenantUpdate } from '../socket';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { globalPrisma } from '../lib/prisma';
import { validateRecordRules } from '../../src/lib/validationEngine';
import { executeRuleOutcomeActions } from '../services/ruleOutcomeExecutor';
import { WorkflowEngine } from '../services/workflowEngine';
import { AutomationEngine } from '../services/automationEngine';
import { triggerWebhooks } from '../services/webhookService';
import { logRecordActivity, computeFieldDiff } from '../lib/audit';
import { resolveTenantAIClient, executeAICompletion } from '../services/aiProviderService';
import {
  ensureTenantBuilderEntitiesMigrated,
  formatFormRowForModule,
  syncModuleBuilderEntities,
  getActiveRulesForModule,
  loadGlobalListsForValidation,
  buildCrossRecordContextForRules,
  recordRuleExecutionTelemetry,
  getActiveWorkflowForModule,
} from '../services/builderSyncService';

const router = express.Router();

function resolveSecurityRoleKey(userOrReq: any, fieldSecurity: Record<string, any>): string | null {
  if (!fieldSecurity || typeof fieldSecurity !== 'object') return null;
  const user = userOrReq?.user ? userOrReq.user : userOrReq;
  const rawRole = String(user?.role || user?.roleId || '').toLowerCase();

  // 1. SuperAdmin / Tenant Admin check
  if (user?.isSuperAdmin || rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin') {
    return fieldSecurity.admin ? 'admin' : (fieldSecurity[rawRole] ? rawRole : null);
  }

  // 2. Dynamic permission group matching (check user's permissionGroupIds against fieldSecurity keys)
  const groupIds: string[] = Array.isArray(user?.permissionGroupIds)
    ? user.permissionGroupIds
    : (Array.isArray(user?.permissionGroups)
        ? user.permissionGroups.map((g: any) => typeof g === 'string' ? g : g.id || g.permissionGroupId)
        : []);

  for (const gid of groupIds) {
    if (gid && fieldSecurity[gid]) return gid;
  }

  // 3. Direct role string match
  const directRole = user?.role || user?.roleId;
  if (directRole && fieldSecurity[directRole]) return directRole;

  // 4. Archetype fallbacks
  if (rawRole.includes('manager') || rawRole.includes('lead')) {
    return fieldSecurity.manager ? 'manager' : null;
  }
  if (rawRole.includes('guest') || rawRole.includes('external')) {
    return fieldSecurity.guest ? 'guest' : null;
  }
  return fieldSecurity.staff ? 'staff' : null;
}

export function isUserAuthorizedForModuleAction(
  userOrReq: any,
  moduleConfigOrModule: any,
  action: 'access' | 'read' | 'create' | 'update' | 'delete' | 'export' = 'read'
): boolean {
  const user = userOrReq?.user ? userOrReq.user : userOrReq;
  if (!user || user.isSuperAdmin) return true;
  const rawRole = String(user?.role || user?.roleId || '').toLowerCase();
  if (rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin') {
    return true;
  }

  const moduleId = moduleConfigOrModule?.id;
  const centralizedPolicy = moduleId ? user?.effectivePolicies?.modulePolicies?.[moduleId] : undefined;
  if (centralizedPolicy) {
    if (centralizedPolicy.access === false) return false;
    return Boolean(centralizedPolicy[action]);
  }

  // Fallback to legacy module.config.accessControl
  return isUserAuthorizedForModule(user, moduleConfigOrModule);
}

export function buildRowScopeWhere(userOrReq: any, moduleId?: string): Record<string, any> {
  const user = userOrReq?.user ? userOrReq.user : userOrReq;
  if (!user || user.isSuperAdmin || !moduleId) return {};
  const rawRole = String(user?.role || user?.roleId || '').toLowerCase();
  if (rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin') {
    return {};
  }

  const modPolicy = user?.effectivePolicies?.modulePolicies?.[moduleId];
  if (!modPolicy || !modPolicy.rowScope || modPolicy.rowScope === 'ALL') return {};

  if (modPolicy.rowScope === 'OWNED') {
    return { createdByMemberId: user.memberId || '__none__' };
  }
  if (modPolicy.rowScope === 'TEAM') {
    if (user.teamId) {
      return { createdByMember: { teamId: user.teamId } };
    }
    return { createdByMemberId: user.memberId || '__none__' };
  }
  return {};
}

export function isRecordWithinRowScope(userOrReq: any, record: any, moduleId?: string): boolean {
  const user = userOrReq?.user ? userOrReq.user : userOrReq;
  if (!user || user.isSuperAdmin || !record) return true;
  const rawRole = String(user?.role || user?.roleId || '').toLowerCase();
  if (rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin') {
    return true;
  }

  const targetModId = moduleId || record.moduleId;
  const modPolicy = targetModId ? user?.effectivePolicies?.modulePolicies?.[targetModId] : undefined;
  if (!modPolicy || !modPolicy.rowScope || modPolicy.rowScope === 'ALL') return true;

  if (modPolicy.rowScope === 'OWNED') {
    return Boolean(user.memberId && record.createdByMemberId === user.memberId);
  }
  if (modPolicy.rowScope === 'TEAM') {
    if (user.memberId && record.createdByMemberId === user.memberId) return true;
    const recordTeamId = record.createdByMember?.teamId;
    return Boolean(user.teamId && recordTeamId && recordTeamId === user.teamId);
  }
  return true;
}

export function isUserAuthorizedForModule(userOrReq: any, moduleConfigOrModule: any): boolean {
  const user = userOrReq?.user ? userOrReq.user : userOrReq;
  if (!user || user.isSuperAdmin) return true;
  const rawRole = String(user?.role || user?.roleId || '').toLowerCase();
  if (rawRole.includes('admin') || rawRole.includes('owner') || rawRole === 'tenant_admin') {
    return true;
  }

  // 1. Check centralized Role Builder modulePolicies first (if configured for this module)
  const moduleId = moduleConfigOrModule?.id;
  const centralizedPolicy = moduleId ? user?.effectivePolicies?.modulePolicies?.[moduleId] : undefined;
  if (centralizedPolicy) {
    if (centralizedPolicy.access === false || centralizedPolicy.read === false) {
      return false;
    }
    return true;
  }

  // 2. Fallback to legacy module.config.accessControl
  const config = moduleConfigOrModule?.config && typeof moduleConfigOrModule.config === 'object' 
    ? moduleConfigOrModule.config 
    : (moduleConfigOrModule || {});

  const accessControl = config.accessControl;
  if (!accessControl || accessControl.mode !== 'restricted') {
    // If not restricted, check legacy requiredCapability if present
    if (config.requiredCapability) {
      const userCaps: string[] = Array.isArray(user.capabilities) ? user.capabilities : [];
      if (!userCaps.includes(config.requiredCapability) && !userCaps.includes('*:*')) {
        return false;
      }
    }
    return true;
  }

  // Restricted mode
  const allowedGroups: string[] = Array.isArray(accessControl.allowedGroupIds) ? accessControl.allowedGroupIds : [];
  const allowedRoles: string[] = Array.isArray(accessControl.allowedRoles) ? accessControl.allowedRoles : [];

  if (allowedGroups.length === 0 && allowedRoles.length === 0) {
    return true;
  }

  const userGroupIds: string[] = Array.isArray(user.permissionGroupIds)
    ? user.permissionGroupIds
    : (Array.isArray(user.permissionGroups)
        ? user.permissionGroups.map((g: any) => typeof g === 'string' ? g : g.id || g.permissionGroupId)
        : []);

  const hasGroup = allowedGroups.some((gId: string) => userGroupIds.includes(gId));
  const hasRole = allowedRoles.some((r: string) => r.toLowerCase() === rawRole);

  return hasGroup || hasRole;
}

function getCentralizedFieldPolicies(user: any, moduleConfig: any, moduleId?: string): Record<string, any> | null {
  const effectiveModPolicies = user?.effectivePolicies?.modulePolicies;
  if (!effectiveModPolicies || typeof effectiveModPolicies !== 'object') return null;
  const targetModId = moduleId || moduleConfig?.moduleId || moduleConfig?.id;
  if (!targetModId || !effectiveModPolicies[targetModId]?.fields) return null;
  return effectiveModPolicies[targetModId].fields;
}

function getRestrictedSearchFieldIds(moduleConfig: any, user: any, moduleId?: string): string[] {
  const restricted = new Set<string>();
  const centralFields = getCentralizedFieldPolicies(user, moduleConfig, moduleId);
  if (centralFields) {
    for (const [fieldId, cfg] of Object.entries<any>(centralFields)) {
      if (cfg && (cfg.visibility === 'hidden' || cfg.visibility === 'masked')) {
        restricted.add(fieldId);
      }
    }
  }
  const fieldSecurity = moduleConfig?.fieldSecurity;
  const roleKey = resolveSecurityRoleKey(user, fieldSecurity);
  if (roleKey && fieldSecurity?.[roleKey]) {
    for (const [fieldId, perm] of Object.entries<any>(fieldSecurity[roleKey])) {
      if (perm && (perm.hidden === true || perm.read === false || perm.masked === true)) {
        restricted.add(fieldId);
      }
    }
  }
  return Array.from(restricted);
}

function applyFieldSecurityRead(data: Record<string, any>, moduleConfig: any, user: any, moduleId?: string): Record<string, any> {
  if (!data || typeof data !== 'object') return data;
  const result = { ...data };

  // 1. Apply centralized Role Builder field policies first
  const centralFields = getCentralizedFieldPolicies(user, moduleConfig, moduleId);
  if (centralFields) {
    for (const [fieldId, cfg] of Object.entries<any>(centralFields)) {
      if (!cfg || result[fieldId] === undefined) continue;
      if (cfg.visibility === 'hidden') {
        delete result[fieldId];
      } else if (cfg.visibility === 'masked' && result[fieldId] !== null && result[fieldId] !== '') {
        const strVal = String(result[fieldId]);
        result[fieldId] = strVal.length > 4 ? `${'â€¢'.repeat(Math.min(8, strVal.length - 4))}${strVal.slice(-4)}` : 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢';
      }
    }
  }

  // 2. Fallback / merge with legacy module.config.fieldSecurity
  const fieldSecurity = moduleConfig?.fieldSecurity;
  const roleKey = resolveSecurityRoleKey(user, fieldSecurity);
  if (!roleKey || !fieldSecurity?.[roleKey]) return result;

  const rolePerms = fieldSecurity[roleKey];
  for (const [fieldId, perm] of Object.entries<any>(rolePerms)) {
    if (!perm || result[fieldId] === undefined) continue;
    if (perm.hidden === true || perm.read === false) {
      delete result[fieldId];
    } else if (perm.masked === true && result[fieldId] !== null && result[fieldId] !== '') {
      const strVal = String(result[fieldId]);
      result[fieldId] = strVal.length > 4 ? `${'â€¢'.repeat(Math.min(8, strVal.length - 4))}${strVal.slice(-4)}` : 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢';
    }
  }
  return result;
}

function checkFieldSecurityWrite(
  incomingData: Record<string, any>,
  existingData: Record<string, any> | null,
  moduleConfig: any,
  user: any,
  moduleId?: string
): string[] {
  const blockedFields = new Set<string>();

  // 1. Check centralized Role Builder field policies first
  const centralFields = getCentralizedFieldPolicies(user, moduleConfig, moduleId);
  if (centralFields) {
    for (const [fieldId, cfg] of Object.entries<any>(centralFields)) {
      if (!cfg) continue;
      if (cfg.visibility === 'masked' && existingData && existingData[fieldId] !== undefined && incomingData[fieldId] !== undefined) {
        const strVal = String(existingData[fieldId]);
        const maskedVal = strVal.length > 4 ? `${'â€¢'.repeat(Math.min(8, strVal.length - 4))}${strVal.slice(-4)}` : 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢';
        if (incomingData[fieldId] === maskedVal) {
          incomingData[fieldId] = existingData[fieldId];
        }
      }
      if (cfg.visibility === 'readonly' || cfg.visibility === 'hidden' || cfg.visibility === 'masked') {
        if (incomingData[fieldId] !== undefined) {
          const prevVal = existingData ? existingData[fieldId] : undefined;
          const isBothEmpty = (incomingData[fieldId] === '' || incomingData[fieldId] === null) &&
                              (prevVal === undefined || prevVal === null || prevVal === '');
          if (!isBothEmpty && JSON.stringify(incomingData[fieldId]) !== JSON.stringify(prevVal)) {
            blockedFields.add(fieldId);
          }
        }
      }
    }
  }

  // 2. Fallback to legacy module.config.fieldSecurity
  const fieldSecurity = moduleConfig?.fieldSecurity;
  const roleKey = resolveSecurityRoleKey(user, fieldSecurity);
  if (!roleKey || !fieldSecurity?.[roleKey]) return Array.from(blockedFields);

  const rolePerms = fieldSecurity[roleKey];
  for (const [fieldId, perm] of Object.entries<any>(rolePerms)) {
    if (!perm) continue;

    // If a masked field's masked display string is echoed back in a full PUT payload, restore the original DB value
    if (perm.masked === true && existingData && existingData[fieldId] !== undefined && incomingData[fieldId] !== undefined) {
      const strVal = String(existingData[fieldId]);
      const maskedVal = strVal.length > 4 ? `${'â€¢'.repeat(Math.min(8, strVal.length - 4))}${strVal.slice(-4)}` : 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢';
      if (incomingData[fieldId] === maskedVal) {
        incomingData[fieldId] = existingData[fieldId];
      }
    }

    if (perm.write !== false) continue;
    if (incomingData[fieldId] !== undefined) {
      const prevVal = existingData ? existingData[fieldId] : undefined;
      const isBothEmpty = (incomingData[fieldId] === '' || incomingData[fieldId] === null) &&
                          (prevVal === undefined || prevVal === null || prevVal === '');
      if (!isBothEmpty && JSON.stringify(incomingData[fieldId]) !== JSON.stringify(prevVal)) {
        blockedFields.add(fieldId);
      }
    }
  }
  return Array.from(blockedFields);
}

function getStatusFromState(evaluatedState: any, workflow: any, fallback: string): string {
  if (!evaluatedState || !workflow) return fallback;
  const activeNodeIds = evaluatedState.activeNodeIds || (evaluatedState.currentNodeId ? [evaluatedState.currentNodeId] : []);
  if (activeNodeIds.length === 0) return fallback;

  const statusNames: string[] = [];
  for (const nodeId of activeNodeIds) {
    let targetNode = workflow.nodes.find((n: any) => n.id === nodeId);
    if (targetNode && (targetNode.type === 'ACTION' || targetNode.type === 'DECISION')) {
      const history = evaluatedState.history || [];
      for (let i = history.length - 1; i >= 0; i--) {
        const histNode = workflow.nodes.find((n: any) => n.id === history[i].nodeId);
        if (histNode && (histNode.type === 'STATUS' || histNode.type === 'START' || histNode.type === 'END')) {
          targetNode = histNode;
          break;
        }
      }
    }
    if (targetNode && targetNode.name && !statusNames.includes(targetNode.name)) {
      statusNames.push(targetNode.name);
    }
  }
  return statusNames.length > 0 ? statusNames.join(' / ') : fallback;
}

function processAutonumbers(dataObject: any, fields: any[], updatedConfig: any): boolean {
  if (!dataObject || typeof dataObject !== 'object' || !fields || !Array.isArray(fields)) return false;
  let changed = false;

  const getNextAutonumber = (field: any) => {
    const fieldKey = `_autonumber_${field.id}`;
    const currentNum = updatedConfig[fieldKey] !== undefined ? updatedConfig[fieldKey] : (field.autonumberStart || 1);
    const prefix = field.autonumberPrefix || '';
    const suffix = field.autonumberSuffix || '';
    const digits = field.autonumberDigits || 0;
    const formattedNum = currentNum.toString().padStart(digits, '0');
    
    updatedConfig[fieldKey] = currentNum + 1;
    return `${prefix}${formattedNum}${suffix}`;
  };

  fields.forEach((field: any) => {
    if (field.type === 'autonumber') {
      if (!dataObject[field.id]) {
        dataObject[field.id] = getNextAutonumber(field);
        changed = true;
      }
    } else if (field.type === 'repeatableGroup') {
      const arrayVal = dataObject[field.id];
      if (Array.isArray(arrayVal)) {
        arrayVal.forEach((item: any) => {
          if (item && typeof item === 'object') {
            const itemChanged = processAutonumbers(item, field.fields || [], updatedConfig);
            if (itemChanged) {
              changed = true;
            }
          }
        });
      }
    } else if (field.fields && Array.isArray(field.fields)) {
      const nestedObj = dataObject[field.id];
      if (nestedObj && typeof nestedObj === 'object' && !Array.isArray(nestedObj)) {
        const nestedChanged = processAutonumbers(nestedObj, field.fields, updatedConfig);
        if (nestedChanged) {
          changed = true;
        }
      } else {
        const flatChanged = processAutonumbers(dataObject, field.fields, updatedConfig);
        if (flatChanged) {
          changed = true;
        }
      }
    }
  });

  return changed;
}

async function ensureWorkDistributionModule(db: any, tenantId: string) {
  const triageModule = await db.module.findFirst({
    where: {
      tenantId,
      config: { path: ['isIntakeTriage'], equals: true }
    }
  });

  if (!triageModule) {
    console.log(`[DataAPI] Auto-provisioning Work Distribution module for tenant: ${tenantId}`);
    let workspace = await db.workspace.findFirst({
      where: { tenantId }
    });
    if (!workspace) {
      workspace = await db.workspace.create({
        data: {
          name: 'Main Workspace',
          tenantId
        }
      });
    }

    await db.module.create({
      data: {
        tenantId,
        workspaceId: workspace.id,
        name: 'Work Distribution',
        category: 'Intake & Requests',
        icon: 'Inbox',
        type: 'WORK_ITEM',
        enabled: true,
        config: {
          isIntakeTriage: true,
          layout: [
            { id: 'f1', name: 'submitted_by', label: 'Submitted By', type: 'text', colSpan: 6, rowIndex: 0 },
            { id: 'f2', name: 'email', label: 'Email', type: 'text', colSpan: 6, rowIndex: 0 },
            { id: 'f3', name: 'description', label: 'Description', type: 'longText', colSpan: 12, rowIndex: 1 }
          ]
        }
      }
    });
  }
}


// GET all modules for this tenant
router.get('/modules', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    try {
      await ensureWorkDistributionModule(db, tenantId);
      await ensureTenantBuilderEntitiesMigrated(db, tenantId);
    } catch (provisionErr) {
      console.warn('[DataAPI] ensureWorkDistributionModule warning:', provisionErr);
    }

    const [modules, allForms, allWorkflows, allRulesets] = await Promise.all([
      db.module.findMany(),
      db.form.findMany({ where: { tenantId }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
      db.workflow.findMany({ where: { tenantId }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
      db.validationRuleset.findMany({ where: { tenantId }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
    ]);

    // Flatten config for frontend
    const formatted = modules.map(m => {
      const config = (m.config as any) || {};
      const safeConfig = typeof config === 'object' ? config : {};
      const modForms = allForms.filter((f: any) => f.moduleId === m.id).map(formatFormRowForModule);
      const modWfs = allWorkflows.filter((w: any) => w.moduleId === m.id);
      const modRules = allRulesets
        .filter((r: any) => r.moduleId === m.id)
        .flatMap((r: any) => (Array.isArray(r.rules) ? r.rules : []));

      return {
        ...safeConfig,
        forms: modForms.length > 0 ? modForms : (safeConfig.forms || []),
        workflows: modWfs.length > 0 ? modWfs : (safeConfig.workflows || []),
        workflow: modWfs[0] || safeConfig.workflow || (safeConfig.workflows && safeConfig.workflows[0]),
        validationRules: modRules.length > 0 ? modRules : (safeConfig.validationRules || []),
        id: m.id,
        name: m.name,
        category: m.category,
        iconName: m.icon,
        type: m.type,
        enabled: m.enabled,
        isGlobal: m.isGlobal,
        templateId: m.templateId || safeConfig.id || null,
        status: m.enabled ? 'ACTIVE' : 'INACTIVE',
        createdAt: m.createdAt,
      };
    });
    const authorizedModules = formatted.filter(m => isUserAuthorizedForModule((req as any).user, m));
    res.json(authorizedModules);
  } catch (err: any) {
    console.error('[DataAPI] GET /modules error:', err);
    res.status(500).json({ error: 'Failed to load modules' });
  }
});

async function findModuleByIdOrSlug(db: any, tenantId: string, idOrSlug: string) {
  let module = await db.module.findUnique({ where: { id: idOrSlug } });
  if (!module) {
    const allModules = await db.module.findMany({ where: { tenantId } });
    const slugify = (text: string) => {
      if (!text) return '';
      return text.toString().toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-');
    };
    module = allModules.find((m: any) => slugify(m.name) === idOrSlug || m.name.toLowerCase() === idOrSlug.toLowerCase()) || null;
  }
  return module;
}

// GET single module by ID
router.get('/modules/:id', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const module = await findModuleByIdOrSlug(db, tenantId, id);
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }
    if (!isUserAuthorizedForModule((req as any).user, module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to access this module' });
    }
    await ensureTenantBuilderEntitiesMigrated(db, tenantId);
    const [modFormsRows, modWfs, modRulesets] = await Promise.all([
      db.form.findMany({ where: { tenantId, moduleId: module.id }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
      db.workflow.findMany({ where: { tenantId, moduleId: module.id }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
      db.validationRuleset.findMany({ where: { tenantId, moduleId: module.id }, orderBy: { updatedAt: 'desc' } }).catch(() => []),
    ]);

    const config = (module.config as any) || {};
    const modForms = modFormsRows.map(formatFormRowForModule);
    const modRules = modRulesets.flatMap((r: any) => (Array.isArray(r.rules) ? r.rules : []));

    const formatted = {
      ...config,
      forms: modForms.length > 0 ? modForms : (config.forms || []),
      workflows: modWfs.length > 0 ? modWfs : (config.workflows || []),
      workflow: modWfs[0] || config.workflow || (config.workflows && config.workflows[0]),
      validationRules: modRules.length > 0 ? modRules : (config.validationRules || []),
      id: module.id,
      name: module.name,
      category: module.category,
      iconName: module.icon,
      type: module.type,
      enabled: module.enabled,
      isGlobal: module.isGlobal,
      templateId: module.templateId || config.id,
      status: module.enabled ? 'ACTIVE' : 'INACTIVE',
      createdAt: module.createdAt,
    };
    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] GET /modules/:id error:', err);
    res.status(500).json({ error: 'Failed to load module' });
  }
});

// GET module dependencies & impact analysis (API.1)
router.get('/modules/:id/dependencies', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const module = await findModuleByIdOrSlug(db, tenantId, id);
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }
    if (!isUserAuthorizedForModule((req as any).user, module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to inspect this module' });
    }

    const resolvedId = module.id;
    const slugify = (text: string) =>
      String(text || '').toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-');
    const modSlug = slugify(module.name);
    const matchesTarget = (val: any): boolean => {
      if (!val) return false;
      const s = String(val);
      return s === resolvedId || (modSlug !== '' && s === modSlug);
    };
    const jsonContainsTarget = (obj: any): boolean => {
      if (!obj) return false;
      try {
        const serialized = JSON.stringify(obj);
        return serialized.includes(`"${resolvedId}"`) || (modSlug !== '' && serialized.includes(`"${modSlug}"`));
      } catch {
        return false;
      }
    };

    const [
      recordCount,
      forms,
      workflows,
      validationRulesets,
      automations,
      allModules,
      allPages,
      allSites,
      allReports,
      allKpis,
      allSearches,
      allQueues,
      allAgents,
    ] = await Promise.all([
      db.record.count({ where: { tenantId, moduleId: resolvedId } }).catch(() => 0),
      db.form.findMany({ where: { tenantId, moduleId: resolvedId }, select: { id: true, name: true, updatedAt: true } }).catch(() => []),
      db.workflow.findMany({ where: { tenantId, moduleId: resolvedId }, select: { id: true, name: true, updatedAt: true } }).catch(() => []),
      db.validationRuleset.findMany({ where: { tenantId, moduleId: resolvedId }, select: { id: true, name: true, updatedAt: true } }).catch(() => []),
      db.automation.findMany({ where: { tenantId, moduleId: resolvedId }, select: { id: true, name: true, updatedAt: true } }).catch(() => []),
      db.module.findMany({ where: { tenantId }, select: { id: true, name: true, config: true } }).catch(() => []),
      (db as any).page ? (db as any).page.findMany({ where: { tenantId }, select: { id: true, name: true, title: true, layout: true, config: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
      db.site.findMany({ where: { tenantId }, select: { id: true, name: true, pagesConfig: true, navConfig: true, updatedAt: true } }).catch(() => []),
      (db as any).report ? (db as any).report.findMany({ where: { tenantId }, select: { id: true, name: true, moduleId: true, config: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
      (db as any).kpiDefinition ? (db as any).kpiDefinition.findMany({ where: { tenantId }, select: { id: true, name: true, moduleId: true, config: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
      (db as any).savedSearch ? (db as any).savedSearch.findMany({ where: { tenantId }, select: { id: true, name: true, moduleId: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
      (db as any).queue ? (db as any).queue.findMany({ where: { tenantId }, select: { id: true, name: true, moduleId: true, config: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
      (db as any).agent ? (db as any).agent.findMany({ where: { tenantId }, select: { id: true, name: true, config: true, updatedAt: true } }).catch(() => []) : Promise.resolve([]),
    ]);

    const dependencies: Array<{ id: string; name: string; type: string; category: string; url?: string; lastUpdated?: string }> = [];

    for (const f of forms) {
      dependencies.push({ id: f.id, name: f.name || 'Untitled Form', type: 'module', category: 'Form', url: `/workspace/settings/form-builder/${f.id}`, lastUpdated: f.updatedAt?.toISOString?.() });
    }
    for (const w of workflows) {
      dependencies.push({ id: w.id, name: w.name || 'Untitled Workflow', type: 'module', category: 'Workflow', url: `/workspace/settings/workflow-builder/${w.id}`, lastUpdated: w.updatedAt?.toISOString?.() });
    }
    for (const v of validationRulesets) {
      dependencies.push({ id: v.id, name: v.name || 'Untitled Ruleset', type: 'module', category: 'Validation Ruleset', url: `/workspace/settings/validation-builder/${v.id}`, lastUpdated: v.updatedAt?.toISOString?.() });
    }
    for (const a of automations) {
      dependencies.push({ id: a.id, name: a.name || 'Untitled Automation', type: 'automation', category: 'Automation', url: `/workspace/settings/automations`, lastUpdated: a.updatedAt?.toISOString?.() });
    }
    for (const p of allPages) {
      if (jsonContainsTarget(p.layout) || jsonContainsTarget(p.config)) {
        dependencies.push({ id: p.id, name: p.name || p.title || 'Workspace Page', type: 'workspace', category: 'Workspace Page', url: `/workspace/settings/page-builder/${p.id}`, lastUpdated: p.updatedAt?.toISOString?.() });
      }
    }
    for (const s of allSites) {
      if (jsonContainsTarget(s.pagesConfig) || jsonContainsTarget(s.navConfig)) {
        dependencies.push({ id: s.id, name: s.name || 'Portal Site', type: 'site', category: 'Site', url: `/workspace/settings/site-builder/${s.id}`, lastUpdated: s.updatedAt?.toISOString?.() });
      }
    }
    for (const r of allReports) {
      if (matchesTarget(r.moduleId) || jsonContainsTarget(r.config)) {
        dependencies.push({ id: r.id, name: r.name || 'Report', type: 'report', category: 'Report', url: `/workspace/settings/report-builder/${r.id}`, lastUpdated: r.updatedAt?.toISOString?.() });
      }
    }
    for (const k of allKpis) {
      if (matchesTarget(k.moduleId) || jsonContainsTarget(k.config)) {
        dependencies.push({ id: k.id, name: k.name || 'KPI Metric', type: 'kpi', category: 'KPI / Metric', url: `/workspace/settings/kpi-builder/${k.id}`, lastUpdated: k.updatedAt?.toISOString?.() });
      }
    }
    for (const sr of allSearches) {
      if (matchesTarget(sr.moduleId)) {
        dependencies.push({ id: sr.id, name: sr.name || 'Saved Search', type: 'search', category: 'Search', url: `/workspace/settings/search-builder`, lastUpdated: sr.updatedAt?.toISOString?.() });
      }
    }
    for (const q of allQueues) {
      if (matchesTarget(q.moduleId) || jsonContainsTarget(q.config)) {
        dependencies.push({ id: q.id, name: q.name || 'Queue', type: 'module', category: 'Queue', url: `/workspace/settings/queue-builder/${q.id}`, lastUpdated: q.updatedAt?.toISOString?.() });
      }
    }
    for (const ag of allAgents) {
      if (jsonContainsTarget(ag.config)) {
        dependencies.push({ id: ag.id, name: ag.name || 'AI Agent', type: 'agent', category: 'AI Agent', url: `/workspace/settings/agent-builder/${ag.id}`, lastUpdated: ag.updatedAt?.toISOString?.() });
      }
    }

    const referencingModules: Array<{ moduleId: string; moduleName: string; fieldLabel: string; fieldId: string }> = [];
    const scanFieldsForRef = (fields: any[], mod: any) => {
      if (!Array.isArray(fields)) return;
      for (const f of fields) {
        if (!f || typeof f !== 'object') continue;
        const target = f.targetModuleId || f.lookupConfig?.targetModuleId || f.rollupConfig?.targetModuleId || f.relationshipConfig?.targetModuleId;
        if (matchesTarget(target)) {
          referencingModules.push({
            moduleId: mod.id,
            moduleName: mod.name,
            fieldLabel: f.label || f.id,
            fieldId: f.id,
          });
        }
        if (Array.isArray(f.fields)) {
          scanFieldsForRef(f.fields, mod);
        }
      }
    };
    for (const other of allModules) {
      if (other.id === resolvedId) continue;
      const cfg = (other.config as any) || {};
      scanFieldsForRef(cfg.layout || [], other);
    }
    for (const ref of referencingModules) {
      dependencies.push({
        id: `${ref.moduleId}:${ref.fieldId}`,
        name: `${ref.moduleName} (${ref.fieldLabel})`,
        type: 'module',
        category: 'Referencing Module',
        url: `/workspace/settings/builder/${ref.moduleId}`,
      });
    }

    res.json({
      moduleId: resolvedId,
      moduleName: module.name,
      recordCount,
      totalDependencies: dependencies.length,
      canSafeDelete: recordCount === 0 && dependencies.length === 0,
      dependencies,
      referencingModules,
    });
  } catch (err: any) {
    console.error('[DataAPI] GET /modules/:id/dependencies error:', err);
    res.status(500).json({ error: 'Failed to analyze module dependencies' });
  }
});
// Spec-compliant REST Record Alias (API.3): /api/data/modules/:id/records[/:recordId]
router.use('/modules/:id/records', async (req: TenantRequest, res, next) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const targetModule = await findModuleByIdOrSlug(db, tenantId, req.params.id);
    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const resolvedId = targetModule.id;
    req.query.moduleId = resolvedId;
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      req.body.moduleId = resolvedId;
    }
    const suffix = req.url === '/' ? '' : req.url;
    req.url = `/records${suffix}`;
    next();
  } catch (err: any) {
    console.error('[DataAPI] /modules/:id/records alias error:', err);
    res.status(500).json({ error: 'Failed to resolve module records route' });
  }
});

// GET clean JSON Schema (Draft 2020-12) for a module (API.2)
router.get('/modules/:id/schema', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const module = await findModuleByIdOrSlug(db, tenantId, req.params.id);
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }
    if (!isUserAuthorizedForModule((req as any).user, module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to inspect this module schema' });
    }
    const config = (module.config as any) || {};
    const layout = Array.isArray(config.layout) ? config.layout : [];
    const properties: Record<string, any> = {};
    const required: string[] = [];
    const fields: Array<Record<string, any>> = [];

    const mapFieldToJsonSchema = (f: any): Record<string, any> => {
      const base: Record<string, any> = { title: f.label || f.id };
      if (f.description || f.helpText) base.description = f.description || f.helpText;
      switch (f.type) {
        case 'number':
        case 'currency':
        case 'percentage':
        case 'rating':
        case 'slider':
        case 'formula':
        case 'rollup':
          return { ...base, type: 'number' };
        case 'checkbox':
        case 'toggle':
        case 'boolean':
          return { ...base, type: 'boolean' };
        case 'date':
          return { ...base, type: 'string', format: 'date' };
        case 'datetime':
          return { ...base, type: 'string', format: 'date-time' };
        case 'email':
          return { ...base, type: 'string', format: 'email' };
        case 'url':
          return { ...base, type: 'string', format: 'uri' };
        case 'multi_select':
        case 'tags':
        case 'multi_user':
        case 'relationship_m2m':
          return { ...base, type: 'array', items: { type: 'string' } };
        case 'select':
        case 'radio':
          return {
            ...base,
            type: 'string',
            ...(Array.isArray(f.options) && f.options.length > 0
              ? { enum: f.options.map((o: any) => (typeof o === 'string' ? o : o.value || o.label)).filter(Boolean) }
              : {}),
          };
        default:
          return { ...base, type: 'string' };
      }
    };

    const CONTAINER_TYPES = new Set(['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline', 'section', 'divider', 'heading', 'spacer']);
    const walk = (list: any[]) => {
      for (const f of list) {
        if (!f || typeof f !== 'object') continue;
        if (Array.isArray(f.fields) && f.type !== 'repeatableGroup' && f.type !== 'sub_module') {
          walk(f.fields);
          continue;
        }
        if (CONTAINER_TYPES.has(f.type)) continue;
        const key = f.id || f.name;
        if (!key) continue;
        properties[key] = mapFieldToJsonSchema(f);
        if (f.required) required.push(key);
        fields.push({
          id: key,
          label: f.label || key,
          type: f.type,
          required: Boolean(f.required),
          unique: Boolean(f.unique),
          ...(f.description || f.helpText ? { description: f.description || f.helpText } : {}),
          ...(f.targetModuleId ? { targetModuleId: f.targetModuleId } : {}),
          ...(Array.isArray(f.options) ? { options: f.options } : {}),
        });
      }
    };
    walk(layout);

    res.json({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $id: `aurora://modules/${module.id}/schema`,
      title: module.name,
      moduleId: module.id,
      type: 'object',
      properties,
      required,
      fields,
    });
  } catch (err: any) {
    console.error('[DataAPI] GET /modules/:id/schema error:', err);
    res.status(500).json({ error: 'Failed to generate module schema' });
  }
});

// EXPORT portable module schema bundle (API.5)
router.get('/modules/:id/export', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const module = await findModuleByIdOrSlug(db, tenantId, req.params.id);
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }
    if (!isUserAuthorizedForModule((req as any).user, module)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const rawConfig = (module.config && typeof module.config === 'object') ? { ...(module.config as Record<string, any>) } : {};
    delete rawConfig.__draftConfig;
    delete rawConfig.__draftUpdatedAt;
    delete rawConfig.__draftVersionId;
    delete rawConfig.__draftVersionTag;

    res.json({
      bundleVersion: '1.0',
      exportedAt: new Date().toISOString(),
      module: {
        name: module.name,
        category: module.category,
        iconName: module.icon,
        type: module.type,
        enabled: module.enabled,
        config: rawConfig,
      },
    });
  } catch (err: any) {
    console.error('[DataAPI] GET /modules/:id/export error:', err);
    res.status(500).json({ error: 'Failed to export module' });
  }
});

// DUPLICATE module into a new draft module (API.5)
router.post('/modules/:id/duplicate', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const source = await findModuleByIdOrSlug(db, tenantId, req.params.id);
    if (!source) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const requestedName = typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim()
      : `${source.name} (Copy)`;
    const srcConfig = (source.config && typeof source.config === 'object') ? JSON.parse(JSON.stringify(source.config)) : {};
    delete srcConfig.__draftConfig;
    delete srcConfig.__liveVersionId;
    delete srcConfig.__liveVersionTag;
    delete srcConfig.__lastPromotedAt;

    const created = await db.module.create({
      data: {
        tenantId,
        workspaceId: source.workspaceId,
        name: requestedName,
        category: source.category || 'Custom',
        icon: source.icon || 'Box',
        type: source.type || 'RECORD',
        isGlobal: false,
        templateId: source.id,
        enabled: true,
        config: { ...srcConfig, name: requestedName } as any,
      },
    });
    await syncModuleBuilderEntities(db, tenantId, created.id, created.name, created.config as any);

    const formatted = {
      ...(created.config as any),
      id: created.id,
      name: created.name,
      category: created.category,
      iconName: created.icon,
      type: created.type,
      enabled: created.enabled,
      status: created.enabled ? 'ACTIVE' : 'INACTIVE',
      createdAt: created.createdAt,
    };
    emitTenantUpdate(tenantId, 'module_added', formatted);
    res.status(201).json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] POST /modules/:id/duplicate error:', err);
    res.status(500).json({ error: 'Failed to duplicate module' });
  }
});

// IMPORT portable module schema bundle (API.5)
router.post('/modules/import', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const payload = req.body?.module || req.body;
    const name = typeof payload?.name === 'string' ? payload.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'Module name is required in import bundle' });
    }
    let workspace = await db.workspace.findFirst();
    if (!workspace) {
      workspace = await db.workspace.create({ data: { name: 'Main Workspace', tenantId } });
    }
    const importedConfig = (payload.config && typeof payload.config === 'object')
      ? payload.config
      : { layout: Array.isArray(payload.layout) ? payload.layout : [], tabs: Array.isArray(payload.tabs) ? payload.tabs : [] };

    const created = await db.module.create({
      data: {
        tenantId,
        workspaceId: workspace.id,
        name,
        category: payload.category || 'Custom',
        icon: payload.iconName || payload.icon || 'Box',
        type: payload.type || 'RECORD',
        isGlobal: false,
        enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : true,
        config: { ...importedConfig, name } as any,
      },
    });
    await syncModuleBuilderEntities(db, tenantId, created.id, created.name, created.config as any);

    const formatted = {
      ...(created.config as any),
      id: created.id,
      name: created.name,
      category: created.category,
      iconName: created.icon,
      type: created.type,
      enabled: created.enabled,
      status: created.enabled ? 'ACTIVE' : 'INACTIVE',
      createdAt: created.createdAt,
    };
    emitTenantUpdate(tenantId, 'module_added', formatted);
    res.status(201).json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] POST /modules/import error:', err);
    res.status(500).json({ error: 'Failed to import module' });
  }
});

// GET stats for dashboard
router.get('/stats', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const totalRecords = await db.record.count();
    const activeRecords = await db.record.count({
      where: {
        NOT: {
          status: { in: ['Completed', 'Archived'] }
        }
      }
    });

    res.json({
      totalRecords,
      activeRecords,
      health: '99.9%',
      aiAutomations: Math.floor(totalRecords * 0.8)
    });
  } catch (err: any) {
    console.error(`[DataAPI] Dashboard stats error: ${err.message}`, { tenantId: req.tenantId });
    res.status(500).json({ error: err.message });
  }
});



// GET /records/suggest-associations - Find matching entities across workforce & platform taxonomy
router.get('/records/suggest-associations', requireApiScope('read:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { email, name, phone } = req.query;

    const matches: any[] = [];

    if (!email && !name && !phone) {
      return res.json([]);
    }

    // 1. Search in TenantMember (Workforce)
    const members = await db.tenantMember.findMany({
      where: {
        tenantId,
        OR: [
          email ? { workEmail: { contains: email as string, mode: 'insensitive' } } : undefined,
          email ? { personalEmail: { contains: email as string, mode: 'insensitive' } } : undefined,
          name ? { firstName: { contains: name as string, mode: 'insensitive' } } : undefined,
          name ? { familyName: { contains: name as string, mode: 'insensitive' } } : undefined
        ].filter(Boolean) as any[]
      },
      take: 5
    });

    for (const m of members) {
      const matchName = `${m.firstName || ''} ${m.familyName || ''}`.trim() || m.personalEmail || m.workEmail;
      matches.push({
        id: m.id,
        type: 'workforce',
        name: matchName,
        email: m.workEmail || m.personalEmail,
        details: `Workforce Member - Role: ${m.roleId}`
      });
    }

    // 2. Search in Parties (Persons & Organizations in People & Orgs Platform Module)
    const organizations = await db.organization.findMany({
      where: {
        party: { tenantId },
        legalName: name ? { contains: name as string, mode: 'insensitive' } : undefined
      },
      include: { party: true },
      take: 5
    });

    for (const org of organizations) {
      matches.push({
        id: org.partyId,
        type: 'party:organization',
        name: org.legalName,
        email: null,
        details: `Organization - Type: ${org.orgStructureType || 'Standard'}`
      });
    }

    const persons = await db.person.findMany({
      where: {
        party: { tenantId },
        OR: [
          name ? { firstName: { contains: name as string, mode: 'insensitive' } } : undefined,
          name ? { lastName: { contains: name as string, mode: 'insensitive' } } : undefined
        ].filter(Boolean) as any[]
      },
      include: { party: true },
      take: 5
    });

    for (const p of persons) {
      matches.push({
        id: p.partyId,
        type: 'party:person',
        name: `${p.firstName} ${p.lastName}`,
        email: null,
        details: 'Person Contact'
      });
    }

    res.json(matches);
  } catch (err: any) {
    console.error('[DataAPI] GET /records/suggest-associations Error:', err);
    res.status(500).json({ error: err.message || 'Failed to search associations' });
  }
});

// GET all cases/records
router.get('/records', requireApiScope('read:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { moduleId, platformModuleId, associationId, page = '1', limit = '100', search } = req.query;
    const p = Math.max(1, parseInt(page as string) || 1);
    const l = Math.max(1, parseInt(limit as string) || 100);
    const skip = (p - 1) * l;
    const searchTerm = typeof search === 'string' ? search.trim() : '';

    const whereClause: any = {};
    let resolvedModId: string | null = null;
    let targetModuleForSearch: any = null;
    if (moduleId) {
      const targetModule = await findModuleByIdOrSlug(db, req.tenantId!, moduleId as string);
      targetModuleForSearch = targetModule;
      if (targetModule && !isUserAuthorizedForModuleAction((req as any).user, targetModule, 'read')) {
        return res.status(403).json({ error: 'Access denied: You do not have permission to view records in this module' });
      }
      const isExportReq = req.query.export === 'true' || req.query.format === 'csv' || req.query.format === 'xlsx';
      if (isExportReq && targetModule && !isUserAuthorizedForModuleAction((req as any).user, targetModule, 'export')) {
        return res.status(403).json({ error: 'Access denied: Your role does not have permission to export records from this module' });
      }
      resolvedModId = targetModule ? targetModule.id : (moduleId as string);
      whereClause.moduleId = resolvedModId;
      Object.assign(whereClause, buildRowScopeWhere((req as any).user, resolvedModId));
    }

    // Server-side full-text search across all paginated records in the module
    let matchedSearchIds: string[] | null = null;
    if (searchTerm && platformModuleId !== 'people-organisations') {
      const likePattern = `%${searchTerm}%`;
      const restrictedFieldIds = targetModuleForSearch
        ? getRestrictedSearchFieldIds(targetModuleForSearch.config, (req as any).user, targetModuleForSearch.id)
        : [];
      const excludeRestrictedSql = restrictedFieldIds.length > 0
        ? Prisma.sql`AND NOT (kv.key = ANY(${restrictedFieldIds}::text[]))`
        : Prisma.empty;

      // Also resolve tenant members matching the search term so assignee/member ID fields match by name/email
      const matchedMembers = await db.tenantMember.findMany({
        where: {
          OR: [
            { firstName: { contains: searchTerm, mode: 'insensitive' } },
            { familyName: { contains: searchTerm, mode: 'insensitive' } },
            { workEmail: { contains: searchTerm, mode: 'insensitive' } },
            { personalEmail: { contains: searchTerm, mode: 'insensitive' } },
          ]
        },
        select: { id: true },
        take: 50
      });
      const memberIdPatterns = matchedMembers.map((m: any) => `%${m.id}%`);

      const moduleFilterSql = resolvedModId
        ? Prisma.sql`AND r.module_id = ${resolvedModId}`
        : Prisma.empty;

      const memberMatchSql = memberIdPatterns.length > 0
        ? Prisma.sql`OR (jsonb_typeof(r.data) = 'object' AND EXISTS (SELECT 1 FROM jsonb_each_text(r.data) kv WHERE kv.value LIKE ANY(${memberIdPatterns}::text[]) ${excludeRestrictedSql}))`
        : Prisma.empty;

      const rows = await globalPrisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT r.id
        FROM records r
        LEFT JOIN tenant_members m
          ON m.id = r.created_by_member_id AND m.tenant_id = r.tenant_id
        WHERE r.tenant_id = ${req.tenantId!}
          ${moduleFilterSql}
          AND (
            r.id ILIKE ${likePattern}
            OR r.status ILIKE ${likePattern}
            OR COALESCE(r.workflow_state::text, '') ILIKE ${likePattern}
            OR (jsonb_typeof(r.data) = 'object' AND EXISTS (SELECT 1 FROM jsonb_each_text(r.data) kv WHERE kv.value ILIKE ${likePattern} ${excludeRestrictedSql}))
            OR m.first_name ILIKE ${likePattern}
            OR m.family_name ILIKE ${likePattern}
            OR CONCAT_WS(' ', m.first_name, m.family_name) ILIKE ${likePattern}
            OR m.work_email ILIKE ${likePattern}
            ${memberMatchSql}
          )
      `);

      matchedSearchIds = rows.map(r => r.id);
      if (matchedSearchIds.length === 0) {
        return res.json({
          records: [],
          total: 0,
          page: p,
          limit: l,
          totalPages: 0
        });
      }
      whereClause.id = { in: matchedSearchIds };
    }
    
    // Total count for pagination
    let total;
    let records;

    if (associationId) {
      const assocWhere: any = {
        associations: {
          array_contains: [{ record_id: associationId as string }]
        },
        ...(matchedSearchIds ? { id: { in: matchedSearchIds } } : {})
      };
      total = await db.record.count({ where: assocWhere });

      records = await db.record.findMany({
        where: assocWhere,
        include: { createdByMember: true, module: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: l
      });
    } else if (platformModuleId === 'people-organisations') {
      const partyWhere: any = searchTerm
        ? {
            OR: [
              { person: { firstName: { contains: searchTerm, mode: 'insensitive' } } },
              { person: { lastName: { contains: searchTerm, mode: 'insensitive' } } },
              { organization: { legalName: { contains: searchTerm, mode: 'insensitive' } } },
              { organization: { taxIdentifier: { contains: searchTerm, mode: 'insensitive' } } },
            ]
          }
        : {};
      total = await db.party.count({ where: partyWhere });
      records = await db.party.findMany({
        where: partyWhere,
        include: { person: true, organization: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: l
      });
      
      const formatted = (records as any[]).map((p: any) => ({
        id: p.id,
        name: p.partyType === 'PERSON' 
          ? `${p.person?.firstName || ''} ${p.person?.lastName || ''}`.trim()
          : p.organization?.legalName || 'Unknown Org',
        partyType: p.partyType,
        firstName: p.person?.firstName,
        lastName: p.person?.lastName,
        legalName: p.organization?.legalName,
        taxIdentifier: p.organization?.taxIdentifier,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      }));

      return res.json({
        records: formatted,
        total,
        page: p,
        limit: l
      });
    } else {
      total = await db.record.count({ where: whereClause });
      records = await db.record.findMany({
        where: whereClause,
        include: { createdByMember: true, module: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: l
      });
    }
    
    // Format records for frontend consumption
    const formatted = (records as any[]).map((r: any) => {
      const safeData = applyFieldSecurityRead((r.data as any) || {}, r.module?.config, (req as any).user, r.moduleId);
      return {
        id: r.id,
        moduleId: r.moduleId,
        moduleName: r.module?.name,
        moduleIcon: r.module?.icon,
        associations: r.associations,
        path: r.path,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        createdBy: r.createdByMember ? `${r.createdByMember.firstName || ''} ${r.createdByMember.familyName || ''}`.trim() : 'System',
        ...safeData,
        status: r.status,
        workflowState: r.workflowState
      };
    });
    
    res.json({
      records: formatted,
      total,
      page: p,
      limit: l,
      totalPages: Math.ceil(total / l)
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET single record by ID
router.get('/records/:id', requireApiScope('read:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const record = await db.record.findUnique({ 
      where: { id },
      include: { createdByMember: true, module: true }
    });
    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    if ((record as any).module && !isUserAuthorizedForModuleAction((req as any).user, (record as any).module, 'read')) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to view this record' });
    }
    if (!isRecordWithinRowScope((req as any).user, record, record.moduleId)) {
      return res.status(403).json({ error: 'Access denied: Record is outside your role row-level scope' });
    }
    const safeData = applyFieldSecurityRead((record.data as any) || {}, (record as any).module?.config, (req as any).user, record.moduleId);
    res.json({
      id: record.id,
      moduleId: record.moduleId,
      moduleName: (record as any).module?.name,
      moduleIcon: (record as any).module?.icon,
      associations: record.associations,
      path: record.path,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      createdBy: (record as any).createdByMember ? `${(record as any).createdByMember.firstName || ''} ${(record as any).createdByMember.familyName || ''}`.trim() : 'System',
      ...safeData,
      status: record.status,
      workflowState: record.workflowState
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE record
router.post('/records', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId, associations, path, ...data } = req.body;
    
    const module = await db.module.findUnique({ where: { id: moduleId } });
    if (!module) return res.status(404).json({ error: 'Module not found' });

    if (!isUserAuthorizedForModuleAction((req as any).user, module, 'create')) {
      return res.status(403).json({ error: 'Access denied: Your role does not permit creating records in this module' });
    }

    // Validation for required fields
    const config = module.config as any;

    // Enforce Field-Level Security write permissions
    const blockedWriteFields = checkFieldSecurityWrite(data, null, config, (req as any).user, module.id);
    if (blockedWriteFields.length > 0) {
      return res.status(403).json({
        error: `Field-level security restriction: Your role does not have write permission for field(s): ${blockedWriteFields.join(', ')}`
      });
    }

    const flattenFields = (fields: any[]): any[] => {
      const result: any[] = [];
      fields.forEach(f => {
        result.push(f);
        // Do not flatten sub-fields of repeatableGroup or sub_module for top-level validation
        if (f.fields && f.type !== 'repeatableGroup' && f.type !== 'sub_module') {
          result.push(...flattenFields(f.fields));
        }
      });
      return result;
    };
    const allFields = flattenFields(config.layout || []);
    const requiredFields = allFields.filter((f: any) => f.required);

    const missingFields = requiredFields.filter((f: any) => {
      const val = data[f.id];
      let actualVal = val;
      if (actualVal === undefined || actualVal === null) {
        const containerTypes = ['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline'];
        const group = (config.layout || []).find((l: any) => containerTypes.includes(l.type) && l.fields?.some((nf: any) => nf.id === f.id));
        if (group) {
          actualVal = data[group.id]?.[f.id];
        }
      }
      
      return actualVal === null || actualVal === undefined || (typeof actualVal === 'string' && actualVal.trim() === '');
    });

    if (missingFields.length > 0) {
      return res.status(400).json({ 
        error: `Validation failed: Required fields missing: ${missingFields.map(f => f.label || f.id).join(', ')}` 
      });
    }

    // Custom Validation Rules check (from canonical ValidationRuleset table + Global rulesets)
    const activeRules = await getActiveRulesForModule(db, tenantId, module.id, config.validationRules || []);
    if (activeRules.length > 0) {
      const [globalListData, crossRecordContext] = await Promise.all([
        loadGlobalListsForValidation(db, tenantId),
        buildCrossRecordContextForRules(db, tenantId, module.id, activeRules, undefined, data),
      ]);
      const validationErrors = validateRecordRules(data, activeRules, allFields, globalListData, undefined, {
        isNewRecord: true,
        userRole: (req as any).user?.role,
        crossRecordContext,
      });
      recordRuleExecutionTelemetry(db, tenantId, module.id, validationErrors, data?.name || data?.title || 'New Record');
      const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
      if (hardErrors.length > 0) {
        return res.status(400).json({ 
          error: `Validation failed: ${hardErrors.map(e => e.message).join(' | ')}` 
        });
      }
      const outcomeRes = await executeRuleOutcomeActions({
        db,
        tenantId,
        moduleId: module.id,
        data,
        rules: activeRules,
        fields: allFields,
        globalListData,
        crossRecordContext,
        actorId: (req as any).user?.id,
      });
      Object.assign(data, outcomeRes.mutatedData);
    }
    let finalData = { ...data };
    
    if (module) {
      if (!isUserAuthorizedForModule((req as any).user, module)) {
        return res.status(403).json({ error: 'Access denied: You do not have permission to modify records in this module' });
      }
      const config = module.config as any;
      let configChanged = false;
      let updatedConfig = { ...config };

      // 1. Handle legacy _record_key generation
      if (config.recordKeyPrefix) {
        const nextNum = config.nextKeyNumber || 1;
        const prefix = config.recordKeyPrefix || '';
        const suffix = config.recordKeySuffix || '';
        const recordKey = `${prefix}-${nextNum}${suffix}`;
        
        finalData._record_key = recordKey;
        updatedConfig.nextKeyNumber = nextNum + 1;
        configChanged = true;
      }

      // 2. Handle specific 'autonumber' fields in layout (including repeatable groups)
      const autonumbersChanged = processAutonumbers(finalData, config.layout || [], updatedConfig);
      if (autonumbersChanged) {
        configChanged = true;
      }

      if (configChanged) {
        await db.module.update({
          where: { id: moduleId },
          data: { config: updatedConfig }
        });
      }
    }

    // Initialize workflow state if module has one (from canonical Workflow table)
    let workflowState = null;
    const fallbackWorkflow = config?.workflow || (config?.workflows && config.workflows[0]);
    const workflow = await getActiveWorkflowForModule(db, tenantId, module.id, fallbackWorkflow);
    
    if (workflow && workflow.nodes && workflow.nodes.length > 0) {
      const startNode = workflow.nodes.find((n: any) => n.type === 'START') || workflow.nodes[0];
      workflowState = {
        currentNodeId: startNode.id,
        activeNodeIds: [startNode.id],
        history: [{
          nodeId: startNode.id,
          timestamp: new Date().toISOString(),
          action: 'Initialized',
          triggeredBy: (req as any).user?.name || (req as any).user?.email || 'System'
        }]
      };
    }

    // Calculate SLA if configured in module settings
    let slaDeadline = undefined;
    if (config?.slaConfig && config.slaConfig.breachHours) {
      slaDeadline = new Date(Date.now() + parseFloat(config.slaConfig.breachHours) * 60 * 60 * 1000);
    }

    if (!finalData.participantIds && (req as any).user?.memberId) {
      finalData.participantIds = [(req as any).user.memberId];
    }

    let record = await db.record.create({
      data: {
        tenantId, // still required by schema, but RLS will verify it matches app.current_tenant_id
        moduleId,
        data: finalData as any,
        associations: associations || [],
        path: path || null,
        status: (data as any).status || (workflowState ? getStatusFromState(workflowState, workflow, 'New') : 'New'),
        createdByMemberId: (req as any).user?.memberId,
        workflowState: workflowState as any,
        slaDeadline
      }
    });

    // Evaluate workflow engine if a workflow exists
    if (workflow && workflowState) {
      try {
        const evaluatedState = await WorkflowEngine.evaluate(
          { id: record.id, ...finalData },
          workflow,
          workflowState,
          config?.layout
        );

        if (
          evaluatedState.currentNodeId !== workflowState.currentNodeId ||
          JSON.stringify(evaluatedState.activeNodeIds) !== JSON.stringify(workflowState.activeNodeIds)
        ) {
          const finalStatus = getStatusFromState(evaluatedState, workflow, record.status);

          // Update record with the new state and status
          record = await db.record.update({
            where: { id: record.id },
            data: {
              status: finalStatus,
              workflowState: evaluatedState as any
            }
          });
        }
      } catch (err) {
        console.error('[Workflow Error on Creation]:', err);
      }
    }

    // Trigger automations asynchronously
    AutomationEngine.handleEvent({
      type: 'RECORD_CREATED',
      tenantId,
      moduleId,
      record: { id: record.id, ...finalData }
    }, db).catch(err => console.error('[Automation Error on Creation]:', err));

    const recordWithMember = await db.record.findUnique({
      where: { id: record.id },
      include: { createdByMember: true }
    });

    const formatted = {
      id: record.id,
      moduleId: record.moduleId,
      associations: record.associations,
      path: record.path,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      createdBy: recordWithMember?.createdByMember ? `${recordWithMember.createdByMember.firstName || ''} ${recordWithMember.createdByMember.familyName || ''}`.trim() : 'System',
      ...(record.data as any),
      status: record.status,
      workflowState: record.workflowState
    };
    emitTenantUpdate(tenantId, 'record_added', formatted);

    // Trigger Webhooks
    triggerWebhooks(tenantId, 'record.created', formatted);

    // Enterprise Audit Activity Logging
    const recordTitle = finalData.premises_name || finalData.name || finalData.title || finalData._record_key || record.id;
    const submissionSource = finalData._submissionSource || (finalData._formId ? 'FORM' : 'DIRECT_UI');
    const formTitle = finalData._formName || ((module.config as any)?.forms || []).find((f: any) => f.id === finalData._formId)?.title;

    logRecordActivity({
      tenantId,
      actorId: (req as any).user?.memberId || (req as any).user?.id || (req as any).user?.uid || 'system',
      action: 'RECORD_CREATED',
      category: 'CREATION',
      resourceId: record.id,
      moduleId,
      moduleName: module.name,
      resourceKey: finalData._record_key,
      resourceTitle: String(recordTitle),
      newValue: {
        status: record.status,
        snapshot: finalData
      },
      metadata: {
        source: submissionSource,
        formId: finalData._formId,
        formTitle: formTitle || finalData._formId,
        ip: req.ip || (req.headers['x-forwarded-for'] as string),
        userAgent: req.headers['user-agent']
      }
    }).catch(e => console.error('[Audit Log Record Created Error]:', e));

    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] POST /records error:', err);
    res.status(500).json({ error: 'Failed to create record' });
  }
});


// CREATE BATCH RECORDS (ALL OR NOTHING ATOMIC TRANSACTION)
router.post('/records/bulk', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId, records, associations, path } = req.body;

    if (!moduleId) {
      return res.status(400).json({ error: 'moduleId is required' });
    }
    if (!records || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'records must be a non-empty array' });
    }
    if (records.length > 10000) {
      return res.status(400).json({ error: 'Batch size exceeds maximum limit of 10,000 records' });
    }

    const module = await db.module.findUnique({ where: { id: moduleId } });
    if (!module) return res.status(404).json({ error: 'Module not found' });

    if (!isUserAuthorizedForModuleAction((req as any).user, module, 'create')) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to create records in this module' });
    }

    const config = (module.config as any) || {};
    const flattenFields = (fields: any[]): any[] => {
      const result: any[] = [];
      fields.forEach(f => {
        result.push(f);
        if (f.fields && f.type !== 'repeatableGroup' && f.type !== 'sub_module') {
          result.push(...flattenFields(f.fields));
        }
      });
      return result;
    };
    const allFields = flattenFields(config.layout || []);
    const requiredFields = allFields.filter((f: any) => f.required);
    const containerTypes = ['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline'];

    const bulkActiveRules = await getActiveRulesForModule(db, tenantId, module.id, config.validationRules || []);
    const bulkGlobalListData = bulkActiveRules.length > 0 ? await loadGlobalListsForValidation(db, tenantId) : {};

    // Pre-validate all records before starting the transaction
    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const blockedFields = checkFieldSecurityWrite(row, null, config, (req as any).user, module.id);
      if (blockedFields.length > 0) {
        return res.status(403).json({
          error: `Row ${i + 1}: You do not have permission to set restricted fields: ${blockedFields.join(', ')}`,
          rowIndex: i,
          blockedFields,
        });
      }
      const missingFields = requiredFields.filter((f: any) => {
        let actualVal = row[f.id];
        if (actualVal === undefined || actualVal === null) {
          const group = (config.layout || []).find((l: any) => containerTypes.includes(l.type) && l.fields?.some((nf: any) => nf.id === f.id));
          if (group) {
            actualVal = row[group.id]?.[f.id];
          }
        }
        return actualVal === null || actualVal === undefined || (typeof actualVal === 'string' && actualVal.trim() === '');
      });

      if (missingFields.length > 0) {
        return res.status(400).json({
          error: `Validation failed at row ${i + 1}: Required fields missing: ${missingFields.map((f: any) => f.label || f.id).join(', ')}`,
          rowIndex: i,
          missingFields: missingFields.map((f: any) => f.id)
        });
      }

      if (bulkActiveRules.length > 0) {
        const validationErrors = validateRecordRules(row, bulkActiveRules, allFields, bulkGlobalListData, undefined, {
          isNewRecord: true,
          userRole: (req as any).user?.role,
        });
        const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
        if (hardErrors.length > 0) {
          return res.status(400).json({
            error: `Validation failed at row ${i + 1}: ${hardErrors.map(e => e.message).join(' | ')}`,
            rowIndex: i,
            validationErrors: hardErrors
          });
        }
      }
    }

    // Workflow and SLA preparation
    let workflowState: any = null;
    const workflow = config?.workflow || (config?.workflows && config.workflows[0]);
    if (workflow && workflow.nodes && workflow.nodes.length > 0) {
      const startNode = workflow.nodes.find((n: any) => n.type === 'START') || workflow.nodes[0];
      workflowState = {
        currentNodeId: startNode.id,
        activeNodeIds: [startNode.id],
        history: [{
          nodeId: startNode.id,
          timestamp: new Date().toISOString(),
          action: 'Initialized',
          triggeredBy: (req as any).user?.name || (req as any).user?.email || 'Bulk Import'
        }]
      };
    }

    let slaDeadline: Date | undefined = undefined;
    if (config?.slaConfig && config.slaConfig.breachHours) {
      slaDeadline = new Date(Date.now() + parseFloat(config.slaConfig.breachHours) * 60 * 60 * 1000);
    }

    const createdByMemberId = (req as any).user?.memberId || null;

    // Atomic execution inside database transaction
    const createdRecords = await db.$transaction(async (tx: any) => {
      let updatedConfig = { ...config };
      let configChanged = false;
      let currentKeyNumber = config.nextKeyNumber || 1;

      const preparedRows = records.map((recordData: any) => {
        let rowData = { ...recordData };

        // 1. Handle legacy _record_key generation
        if (config.recordKeyPrefix) {
          const prefix = config.recordKeyPrefix || '';
          const suffix = config.recordKeySuffix || '';
          rowData._record_key = `${prefix}-${currentKeyNumber}${suffix}`;
          currentKeyNumber++;
          configChanged = true;
        }

        // 2. Handle autonumber fields
        const autonumbersChanged = processAutonumbers(rowData, config.layout || [], updatedConfig);
        if (autonumbersChanged) {
          configChanged = true;
        }

        if (!rowData.participantIds && createdByMemberId) {
          rowData.participantIds = [createdByMemberId];
        }

        return {
          tenantId,
          moduleId,
          data: rowData,
          associations: associations || [],
          path: path || null,
          status: rowData.status || (workflowState ? getStatusFromState(workflowState, workflow, 'New') : 'New'),
          createdByMemberId,
          workflowState: workflowState ? { ...workflowState } : null,
          slaDeadline
        };
      });

      if (configChanged) {
        updatedConfig.nextKeyNumber = currentKeyNumber;
        await tx.module.update({
          where: { id: moduleId },
          data: { config: updatedConfig }
        });
      }

      await tx.record.createMany({
        data: preparedRows
      });

      return { count: preparedRows.length };
    });

    emitTenantUpdate(tenantId, 'records_bulk_added', {
      moduleId,
      count: createdRecords.count
    });

    triggerWebhooks(tenantId, 'records.bulk_created', {
      moduleId,
      count: createdRecords.count
    });

    res.json({
      success: true,
      count: createdRecords.count,
      message: `Successfully created ${createdRecords.count} records.`
    });
  } catch (err: any) {
    console.error('[Bulk Record Creation Error]:', err);
    res.status(500).json({ error: err.message || 'Failed to bulk create records. Transaction rolled back.' });
  }
});

// MOVE / ROUTE BATCH RECORDS ACROSS MODULES
router.post('/records/move-batch', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { 
      sourceRecordIds, 
      sourceModuleId, 
      targetModuleId, 
      fieldMapping = {}, 
      archiveSource = true,
      preserveAssignee: _preserveAssignee = true,
      preserveStatus = true
    } = req.body;

    if (!Array.isArray(sourceRecordIds) || sourceRecordIds.length === 0) {
      return res.status(400).json({ error: 'sourceRecordIds array is required' });
    }
    if (!targetModuleId) {
      return res.status(400).json({ error: 'targetModuleId is required' });
    }

    const targetModule = await db.module.findUnique({ where: { id: targetModuleId } });
    if (!targetModule) return res.status(404).json({ error: 'Target module not found' });

    // Fetch all source records
    const sourceRecords = await db.record.findMany({
      where: {
        id: { in: sourceRecordIds }
      }
    });

    if (sourceRecords.length === 0) {
      return res.status(404).json({ error: 'No matching source records found' });
    }

    const targetConfig = (targetModule.config || {}) as any;
    let configChanged = false;
    let updatedConfig = { ...targetConfig };

    const workflow = targetConfig.workflow || (targetConfig.workflows && targetConfig.workflows[0]);
    let defaultWorkflowState: any = null;
    if (workflow && workflow.nodes && workflow.nodes.length > 0) {
      const startNode = workflow.nodes.find((n: any) => n.type === 'START') || workflow.nodes[0];
      defaultWorkflowState = {
        currentNodeId: startNode.id,
        activeNodeIds: [startNode.id],
        history: [{
          nodeId: startNode.id,
          timestamp: new Date().toISOString(),
          action: 'Moved from Module',
          triggeredBy: (req as any).user?.name || (req as any).user?.email || 'System'
        }]
      };
    }

    let slaDeadline = undefined;
    if (targetConfig.slaConfig?.breachHours) {
      slaDeadline = new Date(Date.now() + parseFloat(targetConfig.slaConfig.breachHours) * 60 * 60 * 1000);
    }

    const createdRecords: any[] = [];

    for (const srcRec of sourceRecords) {
      const srcData = (srcRec.data && typeof srcRec.data === 'object') ? (srcRec.data as Record<string, any>) : {};
      const combinedSrc: Record<string, any> = { 
        ...srcData, 
        id: srcRec.id, 
        status: srcRec.status, 
        assigneeId: (srcRec as any).assigneeId || srcData.assigneeId 
      };

      const targetData: Record<string, any> = {};

      // Apply field mappings (targetFieldId -> sourceFieldId or static value)
      for (const [targetFieldId, sourceRef] of Object.entries(fieldMapping)) {
        if (!sourceRef) continue;
        if (typeof sourceRef === 'string' && sourceRef.startsWith('static:')) {
          targetData[targetFieldId] = sourceRef.replace('static:', '');
        } else if (typeof sourceRef === 'string') {
          targetData[targetFieldId] = combinedSrc[sourceRef] !== undefined ? combinedSrc[sourceRef] : '';
        }
      }

      // Handle Key generation
      if (updatedConfig.recordKeyPrefix) {
        const nextNum = updatedConfig.nextKeyNumber !== undefined ? Number(updatedConfig.nextKeyNumber) : 1;
        const prefix = updatedConfig.recordKeyPrefix || '';
        const suffix = updatedConfig.recordKeySuffix || '';
        targetData._record_key = `${prefix}-${nextNum}${suffix}`;
        updatedConfig.nextKeyNumber = nextNum + 1;
        configChanged = true;
      }

      // Process autonumbers
      const autonumbersChanged = processAutonumbers(targetData, updatedConfig.layout || [], updatedConfig);
      if (autonumbersChanged) configChanged = true;

      // Associations
      const associations = Array.isArray(srcRec.associations) ? [...(srcRec.associations as any[])] : [];
      if (sourceModuleId && srcRec.id) {
        associations.push({
          module_id: sourceModuleId,
          record_id: srcRec.id,
          relationship_type: 'moved_from'
        });
      }

      const newRec = await db.record.create({
        data: {
          tenantId,
          moduleId: targetModuleId,
          data: targetData as any,
          associations,
          path: srcRec.path || null,
          status: preserveStatus && srcRec.status ? srcRec.status : (defaultWorkflowState ? getStatusFromState(defaultWorkflowState, workflow, 'New') : 'New'),
          createdByMemberId: (req as any).user?.memberId,
          workflowState: defaultWorkflowState as any,
          slaDeadline
        }
      });

      createdRecords.push(newRec);

      // Trigger RECORD_CREATED event
      AutomationEngine.handleEvent({
        type: 'RECORD_CREATED',
        tenantId,
        moduleId: targetModuleId,
        record: { id: newRec.id, ...targetData }
      }, db).catch(err => console.error('[Automation Error on Move Record]:', err));
    }

    if (configChanged) {
      await db.module.update({
        where: { id: targetModuleId },
        data: { config: updatedConfig }
      });
    }

    // If archiveSource is true, back up to recycling bin and delete source records
    if (archiveSource) {
      const trashModel = (db as any).recyclingBinItem || (globalPrisma as any).recyclingBinItem;
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      for (const srcRec of sourceRecords) {
        try {
          const srcData = (srcRec.data as any) || {};
          const recordKey = srcData._record_key || srcRec.id;
          const title = srcData.name || srcData.title || recordKey;

          if (trashModel) {
            await trashModel.create({
              data: {
                tenantId,
                itemType: 'RECORD',
                itemId: srcRec.id,
                title: String(title),
                subtitle: `Moved to ${targetModule.name}`,
                payload: { ...srcRec, _record_key: recordKey, movedToModuleId: targetModuleId },
                deletedBy: (req as any).user?.email || 'User',
                deletedAt: new Date(),
                expiresAt
              }
            }).catch((err: any) => console.warn('[Move Records] Trash backup warning:', err.message));
          }

          await db.record.delete({ where: { id: srcRec.id } });
          emitTenantUpdate(tenantId, 'record_deleted', { id: srcRec.id, moduleId: sourceModuleId || srcRec.moduleId });
        } catch (delErr) {
          console.error(`[Move Records] Error deleting source record ${srcRec.id}:`, delErr);
        }
      }
    }

    emitTenantUpdate(tenantId, 'records_batch_moved', {
      sourceModuleId,
      targetModuleId,
      movedCount: createdRecords.length
    });

    res.json({
      success: true,
      movedCount: createdRecords.length,
      targetModuleId,
      targetModuleName: targetModule.name,
      records: createdRecords
    });
  } catch (err: any) {
    console.error('[Move Batch Records Error]:', err);
    res.status(500).json({ error: err.message || 'Failed to move records' });
  }
});

// TOGGLE / UPDATE STAR FOR RECORD
router.post('/records/:id/star', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const userId = (req as any).user?.memberId || (req as any).user?.id || 'anonymous';
    const { starred } = req.body;

    const existing = await db.record.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Record not found' });

    const currentData = (existing.data as any) || {};
    const starredUserIds: string[] = Array.isArray(currentData._starredUserIds) ? [...currentData._starredUserIds] : [];
    
    const isCurrentlyStarred = starredUserIds.includes(userId);
    const shouldBeStarred = typeof starred === 'boolean' ? starred : !isCurrentlyStarred;

    let updatedStarredUserIds: string[];
    if (shouldBeStarred && !isCurrentlyStarred) {
      updatedStarredUserIds = [...starredUserIds, userId];
    } else if (!shouldBeStarred && isCurrentlyStarred) {
      updatedStarredUserIds = starredUserIds.filter(uid => uid !== userId);
    } else {
      updatedStarredUserIds = starredUserIds;
    }

    await db.record.update({
      where: { id },
      data: {
        data: {
          ...currentData,
          _starredUserIds: updatedStarredUserIds
        }
      }
    });

    emitTenantUpdate(tenantId, 'record_updated', {
      id,
      moduleId: existing.moduleId,
      _starredUserIds: updatedStarredUserIds
    });

    res.json({
      success: true,
      id,
      isStarred: shouldBeStarred,
      _starredUserIds: updatedStarredUserIds
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// BATCH STAR / UNSTAR RECORDS
router.post('/records/star-batch', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { recordIds, star = true } = req.body;
    const userId = (req as any).user?.memberId || (req as any).user?.id || 'anonymous';

    if (!Array.isArray(recordIds) || recordIds.length === 0) {
      return res.status(400).json({ error: 'recordIds array is required' });
    }

    const records = await db.record.findMany({
      where: { id: { in: recordIds } }
    });

    for (const rec of records) {
      const currentData = (rec.data as any) || {};
      const starredUserIds: string[] = Array.isArray(currentData._starredUserIds) ? [...currentData._starredUserIds] : [];
      let updatedStarredUserIds: string[];
      if (star) {
        updatedStarredUserIds = Array.from(new Set([...starredUserIds, userId]));
      } else {
        updatedStarredUserIds = starredUserIds.filter(uid => uid !== userId);
      }
      await db.record.update({
        where: { id: rec.id },
        data: {
          data: {
            ...currentData,
            _starredUserIds: updatedStarredUserIds
          }
        }
      });
    }

    emitTenantUpdate(tenantId, 'records_batch_updated', {
      recordIds,
      star
    });

    res.json({ success: true, count: records.length, star });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function resolveWorkflowSubstepInfo(workflow: any, substepId: string, fallbackStatus?: string): { label: string; stageName: string } {
  if (workflow?.nodes && Array.isArray(workflow.nodes)) {
    for (const n of workflow.nodes) {
      if (Array.isArray(n.substeps)) {
        const match = n.substeps.find((s: any) => s.id === substepId);
        if (match) {
          return { label: match.label || substepId, stageName: n.name || 'Current Stage' };
        }
      }
    }
  }
  return { label: substepId, stageName: fallbackStatus || 'Stage' };
}

// UPDATE record
router.put('/records/:id', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { 
      moduleId, 
      status, 
      associations, 
      path, 
      transitionTo, 
      workflowState, 
      overrideReason: rawOverrideReason,
      _overrideReason,
      bypassedSubstepIds: rawBypassedSubstepIds,
      _bypassedSubstepIds,
      bypassedSubstepLabels: rawBypassedSubstepLabels,
      _bypassedSubstepLabels,
      completedSubstepIds: rawCompletedSubstepIds,
      _completedSubstepIds,
      ...data 
    } = req.body;

    const overrideReason = rawOverrideReason || _overrideReason;
    const bypassedSubstepIds = rawBypassedSubstepIds || _bypassedSubstepIds;
    const bypassedSubstepLabels = rawBypassedSubstepLabels || _bypassedSubstepLabels;
    const completedSubstepIds = rawCompletedSubstepIds || _completedSubstepIds;

    // Filter out internal metadata from data so it never creates raw field diffs
    const internalKeysToStrip = [
      'completedSubstepIds',
      '_completedSubstepIds',
      'bypassedSubstepIds',
      '_bypassedSubstepIds',
      'bypassedSubstepLabels',
      '_bypassedSubstepLabels',
      'overrideReason',
      '_overrideReason',
      'substeps',
      '_substeps'
    ];
    for (const k of internalKeysToStrip) {
      delete (data as any)[k];
    }
    for (const k of Object.keys(data)) {
      if (k.startsWith('_') && k !== '_comments' && k !== '_activities' && k !== '_record_key') {
        delete (data as any)[k];
      }
    }

    // 1. Fetch existing (using scoped client, extension handles RLS)
    const existing = await db.record.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Record not found' });

    const updatedData = {
      ...(existing.data as any),
      ...data
    };

    for (const k of internalKeysToStrip) {
      delete (updatedData as any)[k];
    }
    for (const k of Object.keys(updatedData)) {
      if (
        (k.startsWith('_') && k !== '_comments' && k !== '_activities' && k !== '_record_key') ||
        k.toLowerCase().includes('completedsubstep') ||
        k.toLowerCase().includes('bypassedsubstep')
      ) {
        delete (updatedData as any)[k];
      }
    }

    // 2. Validation for required fields
    const module = await db.module.findUnique({ 
      where: { id: moduleId || existing.moduleId }
    });
    
    if (module) {
      if (!isUserAuthorizedForModuleAction((req as any).user, module, 'update')) {
        return res.status(403).json({ error: 'Access denied: Your role does not permit modifying records in this module' });
      }
      if (!isRecordWithinRowScope((req as any).user, existing, module.id)) {
        return res.status(403).json({ error: 'Access denied: Record is outside your role row-level scope' });
      }
      const config = module.config as any;

      // Enforce Field-Level Security for write
      const blockedWriteFields = checkFieldSecurityWrite(data, (existing.data as any) || null, config, (req as any).user, module.id);
      if (blockedWriteFields.length > 0) {
        return res.status(403).json({
          error: `Field-level security restriction: Your role does not have write permission for field(s): ${blockedWriteFields.join(', ')}`
        });
      }
      Object.assign(updatedData, data);

      let configChanged = false;
      const updatedConfig = { ...config };

      // Process autonumbers recursively (including repeatable groups)
      configChanged = processAutonumbers(updatedData, config.layout || [], updatedConfig);

      if (configChanged) {
        await db.module.update({
          where: { id: module.id },
          data: { config: updatedConfig }
        });
      }

      const layout = config.layout || [];
      const flattenFields = (fields: any[]): any[] => {
        const result: any[] = [];
        fields.forEach(f => {
          result.push(f);
          if (f.fields && f.type !== 'repeatableGroup' && f.type !== 'sub_module') {
            result.push(...flattenFields(f.fields));
          }
        });
        return result;
      };
      const allFields = flattenFields(layout);
      const requiredFields = allFields.filter((f: any) => f.required);

      const missingFields = requiredFields.filter((f: any) => {
        let actualVal = updatedData[f.id];
        if (actualVal === undefined || actualVal === null) {
          const containerTypes = ['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline'];
          const group = layout.find((l: any) => containerTypes.includes(l.type) && l.fields?.some((nf: any) => nf.id === f.id));
          if (group) {
            actualVal = updatedData[group.id]?.[f.id];
          }
        }
        return actualVal === null || actualVal === undefined || (typeof actualVal === 'string' && actualVal.trim() === '');
      });

      if (missingFields.length > 0) {
        return res.status(400).json({ error: `Validation failed: Required fields missing: ${missingFields.map(f => f.label || f.id).join(', ')}` });
      }

      // Custom Validation Rules check (canonical ValidationRuleset table + module config)
      const activeRules = await getActiveRulesForModule(db, tenantId, module.id, config.validationRules || []);
      if (activeRules.length > 0) {
        const [globalListData, crossRecordContext] = await Promise.all([
          loadGlobalListsForValidation(db, tenantId),
          buildCrossRecordContextForRules(db, tenantId, module.id, activeRules, existing.id, updatedData),
        ]);
        const validationErrors = validateRecordRules(updatedData, activeRules, allFields, globalListData, undefined, {
          isNewRecord: false,
          previousStatus: existing.status,
          userRole: (req as any).user?.role,
          crossRecordContext,
        });
        recordRuleExecutionTelemetry(db, tenantId, module.id, validationErrors, updatedData?.name || updatedData?.title || existing.id);
        const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
        if (hardErrors.length > 0) {
          return res.status(400).json({ 
            error: `Validation failed: ${hardErrors.map(e => e.message).join(' | ')}` 
          });
        }
        const outcomeRes = await executeRuleOutcomeActions({
          db,
          tenantId,
          moduleId: module.id,
          recordId: existing.id,
          data: updatedData,
          rules: activeRules,
          fields: allFields,
          globalListData,
          crossRecordContext,
          actorId: (req as any).user?.id,
        });
        Object.assign(updatedData, outcomeRes.mutatedData);
      }
    }

    const updatePayload: any = {
      data: updatedData,
      status: status || existing.status,
      associations: associations !== undefined ? associations : existing.associations,
      path: path !== undefined ? path : existing.path,
      ...(workflowState !== undefined ? { workflowState } : {})
    };

    let workflow: any = null;
    if (module) {
      if (!isUserAuthorizedForModule((req as any).user, module)) {
        return res.status(403).json({ error: 'Access denied: You do not have permission to modify records in this module' });
      }
      const config = module.config as any;
      workflow = await getActiveWorkflowForModule(db, tenantId, module.id, config);
      
      if (workflow) {
        try {
          let effectiveTransitionTo = transitionTo;
          if (!effectiveTransitionTo && status && status !== existing.status) {
            const matchingNode = workflow.nodes.find((n: any) => 
              (n.type === 'STATUS' || n.type === 'START' || n.type === 'END' || n.isStage) && (n.name?.toLowerCase() === status.toLowerCase() || n.id === status)
            );
            if (matchingNode) {
              effectiveTransitionTo = matchingNode.id;
            }
          }

          if (effectiveTransitionTo) {
            // Enforce Role Studio workflow & transition policies for non-admins
            const wfPolicy = (req as any).user?.effectivePolicies?.workflowPolicies;
            const rawRole = String((req as any).user?.role || (req as any).user?.roleId || '').toLowerCase();
            const isAdminWf = Boolean((req as any).user?.isSuperAdmin || rawRole.includes('admin') || rawRole.includes('owner'));
            if (!isAdminWf && wfPolicy) {
              if (Array.isArray(wfPolicy.allowedWorkflowIds) && wfPolicy.allowedWorkflowIds.length > 0 && workflow?.id) {
                if (!wfPolicy.allowedWorkflowIds.includes(workflow.id)) {
                  return res.status(403).json({ error: 'Forbidden: Your role is not authorized to transition records in this workflow.' });
                }
              }
              const allowedForWf = workflow?.id ? wfPolicy.allowedTransitions?.[workflow.id] : undefined;
              if (Array.isArray(allowedForWf) && allowedForWf.length > 0) {
                const targetNodeCheck = workflow.nodes.find((n: any) => n.id === effectiveTransitionTo || n.name?.toLowerCase() === effectiveTransitionTo.toLowerCase());
                const matchesAllowed = allowedForWf.some((t: string) => t === effectiveTransitionTo || t === targetNodeCheck?.id || t.toLowerCase() === (targetNodeCheck?.name || '').toLowerCase());
                if (!matchesAllowed) {
                  return res.status(403).json({ error: 'Forbidden: Your role is not authorized to perform this workflow stage transition.' });
                }
              }
            }

            const targetNode = workflow.nodes.find((n: any) => n.id === effectiveTransitionTo || n.name?.toLowerCase() === effectiveTransitionTo.toLowerCase());
            if (targetNode) {
              const currentWorkflowState = (existing.workflowState as any) || { history: [] };
              const overrideReason = req.body.overrideReason || req.body._overrideReason;
              const bypassedSubsteps = req.body.bypassedSubstepIds || req.body._bypassedSubstepIds;

              // Enforce edge Rules Studio guard & requiredFieldIds on manual transitions
              const currentStageId = currentWorkflowState.currentNodeId;
              const matchingEdge = (workflow.edges || []).find(
                (e: any) => e.source === currentStageId && e.target === targetNode.id
              );
              const candidateRecordData = {
                ...((existing.data as Record<string, any>) || {}),
                ...(data || {}),
                status: targetNode.name || status || existing.status
              };

              if (matchingEdge?.requiredFieldIds && Array.isArray(matchingEdge.requiredFieldIds) && matchingEdge.requiredFieldIds.length > 0) {
                const missingFields = matchingEdge.requiredFieldIds.filter((fid: string) => {
                  const v = candidateRecordData[fid];
                  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
                });
                if (missingFields.length > 0) {
                  return res.status(400).json({
                    error: `Required fields must be completed before moving to "${targetNode.name}": ${missingFields.join(', ')}`,
                    missingFields
                  });
                }
              }

              if (matchingEdge?.validationRulesetId) {
                const guardResult = await WorkflowEngine.evaluateRuleGuard(
                  db,
                  tenantId,
                  matchingEdge.validationRulesetId,
                  { ...existing, data: candidateRecordData },
                  (existing.module?.layout as any[]) || []
                );
                if (!guardResult.passed) {
                  return res.status(400).json({
                    error: guardResult.errorMessage || `Transition to "${targetNode.name}" was blocked by a workflow rule guard.`
                  });
                }
              }

              // Gate substep overrides: non-admins may only bypass substeps with allowOverride === true
              if (Array.isArray(bypassedSubsteps) && bypassedSubsteps.length > 0 && !isAdminWf) {
                const currentStageNode = workflow.nodes.find((n: any) => n.id === currentStageId);
                const substepsList = Array.isArray(currentStageNode?.substeps) ? currentStageNode.substeps : [];
                const disallowed = bypassedSubsteps.filter((sid: string) => {
                  const sub = substepsList.find((s: any) => s.id === sid);
                  return sub && sub.required && !sub.allowOverride;
                });
                if (disallowed.length > 0) {
                  return res.status(403).json({
                    error: 'Forbidden: One or more required checklist items cannot be overridden by your role.'
                  });
                }
              }

              const transitionHistoryItem: any = {
                nodeId: targetNode.id,
                timestamp: new Date().toISOString(),
                action: 'Transitioned',
                triggeredBy: (req as any).user?.name || (req as any).user?.email || 'System'
              };
              if (overrideReason) {
                transitionHistoryItem.overrideReason = overrideReason;
              }
              if (bypassedSubsteps && Array.isArray(bypassedSubsteps) && bypassedSubsteps.length > 0) {
                transitionHistoryItem.bypassedSubsteps = bypassedSubsteps;
              }

              const completedSubsteps = req.body.completedSubstepIds || req.body._completedSubstepIds;
              const mergedSubsteps = {
                ...((currentWorkflowState as any).substeps || {}),
                ...((workflowState as any)?.substeps || {})
              };

              if (completedSubsteps && Array.isArray(completedSubsteps) && completedSubsteps.length > 0) {
                const userLabel = (req as any).user?.name || (req as any).user?.email || 'User';
                const now = new Date().toISOString();
                for (const sid of completedSubsteps) {
                  // Accurately locate which node actually owns this substep
                  const ownerNode = workflow.nodes.find((n: any) => 
                    Array.isArray(n.substeps) && n.substeps.some((s: any) => s.id === sid)
                  );
                  const ownerNodeId = ownerNode?.id || currentWorkflowState.currentNodeId || existing.status;
                  // Substeps can only belong to their owner node, and NEVER to the targetNode being entered
                  if (ownerNodeId && ownerNodeId !== targetNode.id) {
                    if (!mergedSubsteps[ownerNodeId]) {
                      mergedSubsteps[ownerNodeId] = {};
                    }
                    mergedSubsteps[ownerNodeId][sid] = {
                      status: 'completed',
                      updatedBy: userLabel,
                      updatedAt: now
                    };
                  }
                }
              }

              const intermediateState = {
                ...currentWorkflowState,
                ...(workflowState || {}),
                currentNodeId: targetNode.id,
                activeNodeIds: [targetNode.id],
                substeps: mergedSubsteps,
                history: [
                  ...(currentWorkflowState.history || []),
                  transitionHistoryItem
                ]
              };
              
              // Evaluate further conditional paths/actions from the manually transitioned node
              const evaluatedState = await WorkflowEngine.evaluate(
                { id, ...updatedData },
                workflow,
                intermediateState,
                config?.layout
              );
              
              updatePayload.workflowState = evaluatedState;
              updatePayload.status = getStatusFromState(evaluatedState, workflow, targetNode.name);
            }
          } else {
            // Auto-transition based on data changes from current node
            const matchingStatusNode = existing.status 
              ? workflow.nodes.find((n: any) => n.type === 'STATUS' && (n.name?.toLowerCase() === existing.status.toLowerCase() || n.id === existing.status))
              : null;
            const fallbackStartId = matchingStatusNode?.id || workflow.nodes.find((n: any) => n.type === 'START')?.id || workflow.nodes[0]?.id;

            const currentWorkflowState = {
              ...((existing.workflowState as any) || {}),
              ...(workflowState || {}),
              currentNodeId: (existing.workflowState as any)?.currentNodeId || fallbackStartId,
              activeNodeIds: (existing.workflowState as any)?.activeNodeIds || [fallbackStartId],
              substeps: {
                ...((existing.workflowState as any)?.substeps || {}),
                ...((workflowState as any)?.substeps || {})
              },
              history: (existing.workflowState as any)?.history || []
            };
            const evaluatedState = await WorkflowEngine.evaluate(
              { id, ...updatedData },
              workflow,
              currentWorkflowState,
              config?.layout
            );
            
            if (
              evaluatedState.currentNodeId !== currentWorkflowState.currentNodeId ||
              JSON.stringify(evaluatedState.activeNodeIds) !== JSON.stringify(currentWorkflowState.activeNodeIds)
            ) {
              updatePayload.workflowState = evaluatedState;
              updatePayload.status = getStatusFromState(evaluatedState, workflow, existing.status || 'New');
            } else {
              // Preserve merged workflowState (including any substep changes)
              updatePayload.workflowState = {
                ...evaluatedState,
                substeps: currentWorkflowState.substeps
              };
            }
          }
        } catch (err) {
          console.error('[Workflow Error on PUT Update]:', err);
        }
      }
    }

    const finalStatus = updatePayload.status || existing.status;
    if (finalStatus) {
      updatedData.status = finalStatus;
      updatePayload.status = finalStatus;
      updatePayload.data = updatedData;
    }
    if (finalStatus && finalStatus !== existing.status) {
      const userLabel = (req as any).user?.name || (req as any).user?.email || 'System';
      const comments = [...(updatedData._comments || [])];
      comments.push({
        id: `comm_${Math.random().toString(36).substr(2, 9)}`,
        body: `Status changed from "${existing.status || 'New'}" to "${finalStatus}"`,
        author: userLabel === 'System' ? 'System Workflow' : userLabel,
        timestamp: new Date().toISOString()
      });

      const overrideReason = req.body.overrideReason || req.body._overrideReason;
      const bypassedLabels = req.body.bypassedSubstepLabels || req.body._bypassedSubstepLabels || [];
      if (overrideReason) {
        comments.push({
          id: `comm_${Math.random().toString(36).substr(2, 9)}`,
          body: `Stage transition override reason: "${overrideReason}"${bypassedLabels.length > 0 ? ` (Bypassed required subtasks: ${bypassedLabels.join(', ')})` : ''}`,
          author: userLabel === 'System' ? 'System Workflow' : userLabel,
          timestamp: new Date().toISOString()
        });
      }

      updatedData._comments = comments;
      updatePayload.data = updatedData;
    }

    // 3. Perform update (using scoped client, handles RLS and returns included data in one transaction)
    const recordWithMember = await db.record.update({
      where: { id },
      data: updatePayload,
      include: { createdByMember: true }
    });

    const record = recordWithMember; // For compatibility with rest of handler

    // Trigger automations asynchronously
    AutomationEngine.handleEvent({
      type: 'RECORD_UPDATED',
      tenantId,
      moduleId: record.moduleId,
      record: { id: record.id, ...updatedData }
    }, db).catch(err => console.error('[Automation Error on PUT Update]:', err));

    // Handle transition-specific triggers
    const oldData = (existing.data as Record<string, any>) || {};
    const newData = (record.data as Record<string, any>) || {};

    if (existing.status !== record.status) {
      AutomationEngine.handleEvent({
        type: 'STATUS_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromStatus: existing.status, toStatus: record.status }
      }, db).catch(err => console.error('[Automation: STATUS_CHANGED error]:', err));
    }

    if (oldData.assigneeId !== newData.assigneeId) {
      AutomationEngine.handleEvent({
        type: 'ASSIGNEE_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromAssigneeId: oldData.assigneeId, toAssigneeId: newData.assigneeId }
      }, db).catch(err => console.error('[Automation: ASSIGNEE_CHANGED error]:', err));
    }

    if (JSON.stringify(oldData.participantIds || []) !== JSON.stringify(newData.participantIds || [])) {
      AutomationEngine.handleEvent({
        type: 'PARTICIPANTS_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromParticipants: oldData.participantIds, toParticipants: newData.participantIds }
      }, db).catch(err => console.error('[Automation: PARTICIPANTS_CHANGED error]:', err));
    }

    if (JSON.stringify(existing.associations) !== JSON.stringify(record.associations)) {
      AutomationEngine.handleEvent({
        type: 'RELATION_LINKED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { associations: record.associations }
      }, db).catch(err => console.error('[Automation: RELATION_LINKED error]:', err));
    }

    const updaterUser = (req as any).user;
    const updaterName = updaterUser ? (`${updaterUser.firstName || ''} ${updaterUser.lastName || ''}`.trim() || updaterUser.name || updaterUser.email?.split('@')[0]) : 'Collaborator';

    const formatted = {
      id: record.id,
      recordId: record.id,
      _record_key: (record.data as any)?._record_key,
      moduleId: record.moduleId,
      associations: record.associations,
      path: record.path,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      createdBy: recordWithMember?.createdByMember ? `${recordWithMember.createdByMember.firstName || ''} ${recordWithMember.createdByMember.familyName || ''}`.trim() : 'System',
      updatedBy: updaterName,
      updatedByUser: {
        id: updaterUser?.id || updaterUser?.uid || updaterUser?.memberId,
        uid: updaterUser?.uid || updaterUser?.id,
        email: updaterUser?.email,
        name: updaterName,
        avatarUrl: updaterUser?.avatarUrl
      },
      ...applyFieldSecurityRead((record.data as any) || {}, module?.config, (req as any).user, module?.id),
      data: applyFieldSecurityRead((record.data as any) || {}, module?.config, (req as any).user, module?.id),
      status: record.status,
      workflowState: record.workflowState,
      updatedFields: Object.keys(data || {}),
      source: 'collaborator'
    };
    emitTenantUpdate(tenantId, 'record_updated', formatted);

    // Trigger Webhooks
    triggerWebhooks(tenantId, 'record.updated', formatted);

    // Enterprise Audit Activity Logging (PUT)
    const recKey = (record.data as any)?._record_key || (formatted as any).premises_name || (formatted as any).name || record.id;
    const recTitle = (record.data as any)?.premises_name || (record.data as any)?.name || (record.data as any)?.title || recKey;
    const user = (req as any).user;
    const actorId = user?.memberId || user?.id || user?.uid || 'system';
    const actor = user ? {
      id: actorId,
      name: user.name || user.email?.split('@')[0] || 'User',
      email: user.email || '',
      avatarUrl: user.avatarUrl,
      role: user.roleId,
      type: (user.isSynthetic ? 'AI_AGENT' : (actorId === 'system' ? 'SYSTEM' : 'USER')) as any
    } : undefined;

    if (existing.status !== record.status) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'STATUS_CHANGED',
        category: 'STATUS',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        oldValue: { status: existing.status },
        newValue: { status: record.status },
        description: `Status changed from "${existing.status}" to "${record.status}"`,
        metadata: {
          fromStatus: existing.status,
          toStatus: record.status,
          transitionReason: transitionTo ? `Transitioned to node ${transitionTo}` : 'Workflow update'
        }
      }).catch(e => console.error(e));
    }

    if (oldData.assigneeId !== newData.assigneeId) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'ASSIGNMENT_CHANGED',
        category: 'ASSIGNMENT',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        oldValue: { assigneeId: oldData.assigneeId },
        newValue: { assigneeId: newData.assigneeId },
        description: newData.assigneeId ? `Assigned to team member` : `Unassigned`,
        metadata: {
          fromAssigneeId: oldData.assigneeId,
          toAssigneeId: newData.assigneeId
        }
      }).catch(e => console.error(e));
    }

    const layout = (module?.config as any)?.layout || (module as any)?.layout || [];
    const diffs = computeFieldDiff(oldData, newData, layout);
    if (diffs.length > 0) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'FIELD_UPDATED',
        category: 'FIELD',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        changes: diffs,
        oldValue: oldData,
        newValue: newData,
        metadata: {
          fieldsChanged: diffs.map(f => f.fieldId),
          ip: req.ip || (req.headers['x-forwarded-for'] as string),
          userAgent: req.headers['user-agent']
        }
      }).catch(e => console.error(e));
    }

    // Human-readable Substep Activity Logging
    if (workflow) {
      if (completedSubstepIds && Array.isArray(completedSubstepIds) && completedSubstepIds.length > 0) {
        const completedInfoList = completedSubstepIds.map((sid: string) => resolveWorkflowSubstepInfo(workflow, sid, existing.status));
        const stageName = completedInfoList[0]?.stageName || existing.status || 'Workflow';
        const labelListStr = completedInfoList.map((i: any) => `"${i.label}"`).join(', ');

        logRecordActivity({
          tenantId,
          actorId,
          actor,
          action: 'SUBSTEP_COMPLETED',
          category: 'WORKFLOW',
          resourceId: record.id,
          moduleId: record.moduleId,
          moduleName: module?.name,
          resourceKey: (record.data as any)?._record_key,
          resourceTitle: String(recTitle),
          description: `Completed checklist ${completedInfoList.length > 1 ? 'items' : 'item'} in "${stageName}": ${labelListStr}`,
          metadata: {
            substepLabels: completedInfoList.map((i: any) => i.label),
            stageName
          }
        }).catch(e => console.error(e));
      }

      if (overrideReason && bypassedSubstepIds && Array.isArray(bypassedSubstepIds) && bypassedSubstepIds.length > 0) {
        const bypassedInfoList = bypassedSubstepIds.map((sid: string) => resolveWorkflowSubstepInfo(workflow, sid, existing.status));
        const stageName = bypassedInfoList[0]?.stageName || existing.status || 'Workflow';
        const bypassedLabelListStr = bypassedInfoList.map((i: any) => `"${i.label}"`).join(', ');

        logRecordActivity({
          tenantId,
          actorId,
          actor,
          action: 'SUBSTEP_BYPASSED',
          category: 'WORKFLOW',
          resourceId: record.id,
          moduleId: record.moduleId,
          moduleName: module?.name,
          resourceKey: (record.data as any)?._record_key,
          resourceTitle: String(recTitle),
          description: `Bypassed checklist items in "${stageName}": ${bypassedLabelListStr} (Reason: "${overrideReason}")`,
          metadata: {
            bypassedSubstepLabels: bypassedInfoList.map((i: any) => i.label),
            overrideReason,
            stageName
          }
        }).catch(e => console.error(e));
      }

      // If substep toggles came through workflowState.substeps without transitionTo:
      if (!transitionTo && workflowState?.substeps) {
        const oldSubsteps = (existing.workflowState as any)?.substeps || {};
        const newSubsteps = workflowState?.substeps || {};
        for (const [nodeId, steps] of Object.entries(newSubsteps as Record<string, Record<string, any>>)) {
          for (const [subId, progress] of Object.entries(steps || {})) {
            const oldProg = oldSubsteps[nodeId]?.[subId];
            if (progress.status !== oldProg?.status) {
              const { label, stageName } = resolveWorkflowSubstepInfo(workflow, subId, existing.status);
              let desc = '';
              if (progress.status === 'completed') {
                desc = `Completed checklist item "${label}" in "${stageName}"`;
              } else if (progress.status === 'waived') {
                desc = `Waived checklist item "${label}" in "${stageName}"${progress.note ? ` (Reason: "${progress.note}")` : ''}`;
              } else {
                desc = `Reset checklist item "${label}" in "${stageName}" to pending`;
              }

              logRecordActivity({
                tenantId,
                actorId,
                actor,
                action: progress.status === 'waived' ? 'SUBSTEP_WAIVED' : 'SUBSTEP_UPDATED',
                category: 'WORKFLOW',
                resourceId: record.id,
                moduleId: record.moduleId,
                moduleName: module?.name,
                resourceKey: (record.data as any)?._record_key,
                resourceTitle: String(recTitle),
                description: desc,
                metadata: {
                  substepId: subId,
                  substepLabel: label,
                  stageName,
                  status: progress.status,
                  note: progress.note
                }
              }).catch(e => console.error(e));
            }
          }
        }
      }
    }

    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] PUT /records/:id error:', err);
    res.status(500).json({ error: 'Failed to update record' });
  }
});


// PARTIAL UPDATE record
router.patch('/records/:id', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { 
      moduleId, 
      status, 
      associations, 
      path, 
      transitionTo, 
      workflowState, 
      overrideReason: rawOverrideReason,
      _overrideReason,
      bypassedSubstepIds: rawBypassedSubstepIds,
      _bypassedSubstepIds,
      bypassedSubstepLabels: rawBypassedSubstepLabels,
      _bypassedSubstepLabels,
      completedSubstepIds: rawCompletedSubstepIds,
      _completedSubstepIds,
      ...data 
    } = req.body;

    const overrideReason = rawOverrideReason || _overrideReason;
    const bypassedSubstepIds = rawBypassedSubstepIds || _bypassedSubstepIds;
    const bypassedSubstepLabels = rawBypassedSubstepLabels || _bypassedSubstepLabels;
    const completedSubstepIds = rawCompletedSubstepIds || _completedSubstepIds;

    // Filter out internal metadata from data so it never creates raw field diffs
    const internalPatchKeysToStrip = [
      'completedSubstepIds',
      '_completedSubstepIds',
      'bypassedSubstepIds',
      '_bypassedSubstepIds',
      'bypassedSubstepLabels',
      '_bypassedSubstepLabels',
      'overrideReason',
      '_overrideReason',
      'substeps',
      '_substeps'
    ];
    for (const k of internalPatchKeysToStrip) {
      delete (data as any)[k];
    }
    for (const k of Object.keys(data)) {
      if (k.startsWith('_') && k !== '_comments' && k !== '_activities' && k !== '_record_key') {
        delete (data as any)[k];
      }
    }

    // 1. Fetch existing (using scoped client, handles RLS)
    const existing = await db.record.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Record not found' });

    const updatedData = {
      ...(existing.data as any),
      ...data
    };

    for (const k of internalPatchKeysToStrip) {
      delete (updatedData as any)[k];
    }
    for (const k of Object.keys(updatedData)) {
      if (
        (k.startsWith('_') && k !== '_comments' && k !== '_activities' && k !== '_record_key') ||
        k.toLowerCase().includes('completedsubstep') ||
        k.toLowerCase().includes('bypassedsubstep')
      ) {
        delete (updatedData as any)[k];
      }
    }

    // 2. Validation (Minimal check for fields provided in PATCH)
    const module = await db.module.findUnique({ 
      where: { id: moduleId || existing.moduleId }
    });

    if (module) {
      if (!isUserAuthorizedForModuleAction((req as any).user, module, 'update')) {
        return res.status(403).json({ error: 'Access denied: Your role does not permit modifying records in this module' });
      }
      if (!isRecordWithinRowScope((req as any).user, existing, module.id)) {
        return res.status(403).json({ error: 'Access denied: Record is outside your role row-level scope' });
      }
      const config = module.config as any;

      // Enforce Field-Level Security for write
      const blockedWriteFields = checkFieldSecurityWrite(data, (existing.data as any) || null, config, (req as any).user, module.id);
      if (blockedWriteFields.length > 0) {
        return res.status(403).json({
          error: `Field-level security restriction: Your role does not have write permission for field(s): ${blockedWriteFields.join(', ')}`
        });
      }
      Object.assign(updatedData, data);

      let configChanged = false;
      const updatedConfig = { ...config };

      // Process autonumbers recursively (including repeatable groups)
      configChanged = processAutonumbers(updatedData, config.layout || [], updatedConfig);

      if (configChanged) {
        await db.module.update({
          where: { id: module.id },
          data: { config: updatedConfig }
        });
      }

      const layout = config.layout || [];
      const flattenFields = (fields: any[]): any[] => {
        const result: any[] = [];
        fields.forEach(f => {
          result.push(f);
          if (f.fields && f.type !== 'repeatableGroup' && f.type !== 'sub_module') {
            result.push(...flattenFields(f.fields));
          }
        });
        return result;
      };
      const allFields = flattenFields(layout);
      const fieldsToValidate = allFields.filter(f => data[f.id] !== undefined && f.required);
      
      const missing = fieldsToValidate.filter(f => {
        const val = data[f.id];
        return val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
      });

      if (missing.length > 0) {
        return res.status(400).json({ error: `Validation failed: ${missing.map(f => f.label || f.id).join(', ')} is required` });
      }

      // Custom Validation Rules check (canonical ValidationRuleset table + module config)
      const activeRules = await getActiveRulesForModule(db, tenantId, module.id, config.validationRules || []);
      if (activeRules.length > 0) {
        const [globalListData, crossRecordContext] = await Promise.all([
          loadGlobalListsForValidation(db, tenantId),
          buildCrossRecordContextForRules(db, tenantId, module.id, activeRules, existing.id, updatedData),
        ]);
        const validationErrors = validateRecordRules(updatedData, activeRules, allFields, globalListData, undefined, {
          isNewRecord: false,
          previousStatus: existing.status,
          userRole: (req as any).user?.role,
          crossRecordContext,
        });
        recordRuleExecutionTelemetry(db, tenantId, module.id, validationErrors, updatedData?.name || updatedData?.title || existing.id);
        const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
        if (hardErrors.length > 0) {
          return res.status(400).json({ 
            error: `Validation failed: ${hardErrors.map(e => e.message).join(' | ')}` 
          });
        }
        const outcomeRes = await executeRuleOutcomeActions({
          db,
          tenantId,
          moduleId: module.id,
          recordId: existing.id,
          data: updatedData,
          rules: activeRules,
          fields: allFields,
          globalListData,
          crossRecordContext,
          actorId: (req as any).user?.id,
        });
        Object.assign(updatedData, outcomeRes.mutatedData);
      }
    }

    const updatePayload: any = {
      data: updatedData,
      status: status || existing.status,
      associations: associations !== undefined ? associations : existing.associations,
      path: path !== undefined ? path : existing.path,
      ...(workflowState !== undefined ? { workflowState } : {})
    };

    let workflow: any = null;
    if (module) {
      if (!isUserAuthorizedForModule((req as any).user, module)) {
        return res.status(403).json({ error: 'Access denied: You do not have permission to modify records in this module' });
      }
      const config = module.config as any;
      workflow = await getActiveWorkflowForModule(db, tenantId, module.id, config);
      
      if (workflow) {
        try {
          let effectiveTransitionTo = transitionTo;
          if (!effectiveTransitionTo && status && status !== existing.status) {
            const matchingNode = workflow.nodes.find((n: any) => 
              (n.type === 'STATUS' || n.type === 'START' || n.type === 'END' || n.isStage) && (n.name?.toLowerCase() === status.toLowerCase() || n.id === status)
            );
            if (matchingNode) {
              effectiveTransitionTo = matchingNode.id;
            }
          }

          if (effectiveTransitionTo) {
            // Enforce Role Studio workflow & transition policies for non-admins
            const wfPolicy = (req as any).user?.effectivePolicies?.workflowPolicies;
            const rawRole = String((req as any).user?.role || (req as any).user?.roleId || '').toLowerCase();
            const isAdminWf = Boolean((req as any).user?.isSuperAdmin || rawRole.includes('admin') || rawRole.includes('owner'));
            if (!isAdminWf && wfPolicy) {
              if (Array.isArray(wfPolicy.allowedWorkflowIds) && wfPolicy.allowedWorkflowIds.length > 0 && workflow?.id) {
                if (!wfPolicy.allowedWorkflowIds.includes(workflow.id)) {
                  return res.status(403).json({ error: 'Forbidden: Your role is not authorized to transition records in this workflow.' });
                }
              }
              const allowedForWf = workflow?.id ? wfPolicy.allowedTransitions?.[workflow.id] : undefined;
              if (Array.isArray(allowedForWf) && allowedForWf.length > 0) {
                const targetNodeCheck = workflow.nodes.find((n: any) => n.id === effectiveTransitionTo || n.name?.toLowerCase() === effectiveTransitionTo.toLowerCase());
                const matchesAllowed = allowedForWf.some((t: string) => t === effectiveTransitionTo || t === targetNodeCheck?.id || t.toLowerCase() === (targetNodeCheck?.name || '').toLowerCase());
                if (!matchesAllowed) {
                  return res.status(403).json({ error: 'Forbidden: Your role is not authorized to perform this workflow stage transition.' });
                }
              }
            }

            const targetNode = workflow.nodes.find((n: any) => n.id === effectiveTransitionTo || n.name?.toLowerCase() === effectiveTransitionTo.toLowerCase());
            if (targetNode) {
              const currentWorkflowState = (existing.workflowState as any) || { history: [] };
              const overrideReason = req.body.overrideReason || req.body._overrideReason;
              const bypassedSubsteps = req.body.bypassedSubstepIds || req.body._bypassedSubstepIds;

              // Enforce edge Rules Studio guard & requiredFieldIds on manual transitions
              const currentStageId = currentWorkflowState.currentNodeId;
              const matchingEdge = (workflow.edges || []).find(
                (e: any) => e.source === currentStageId && e.target === targetNode.id
              );
              const candidateRecordData = {
                ...((existing.data as Record<string, any>) || {}),
                ...(data || {}),
                status: targetNode.name || status || existing.status
              };

              if (matchingEdge?.requiredFieldIds && Array.isArray(matchingEdge.requiredFieldIds) && matchingEdge.requiredFieldIds.length > 0) {
                const missingFields = matchingEdge.requiredFieldIds.filter((fid: string) => {
                  const v = candidateRecordData[fid];
                  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
                });
                if (missingFields.length > 0) {
                  return res.status(400).json({
                    error: `Required fields must be completed before moving to "${targetNode.name}": ${missingFields.join(', ')}`,
                    missingFields
                  });
                }
              }

              if (matchingEdge?.validationRulesetId) {
                const guardResult = await WorkflowEngine.evaluateRuleGuard(
                  db,
                  tenantId,
                  matchingEdge.validationRulesetId,
                  { ...existing, data: candidateRecordData },
                  (existing.module?.layout as any[]) || []
                );
                if (!guardResult.passed) {
                  return res.status(400).json({
                    error: guardResult.errorMessage || `Transition to "${targetNode.name}" was blocked by a workflow rule guard.`
                  });
                }
              }

              // Gate substep overrides: non-admins may only bypass substeps with allowOverride === true
              if (Array.isArray(bypassedSubsteps) && bypassedSubsteps.length > 0 && !isAdminWf) {
                const currentStageNode = workflow.nodes.find((n: any) => n.id === currentStageId);
                const substepsList = Array.isArray(currentStageNode?.substeps) ? currentStageNode.substeps : [];
                const disallowed = bypassedSubsteps.filter((sid: string) => {
                  const sub = substepsList.find((s: any) => s.id === sid);
                  return sub && sub.required && !sub.allowOverride;
                });
                if (disallowed.length > 0) {
                  return res.status(403).json({
                    error: 'Forbidden: One or more required checklist items cannot be overridden by your role.'
                  });
                }
              }

              const transitionHistoryItem: any = {
                nodeId: targetNode.id,
                timestamp: new Date().toISOString(),
                action: 'Transitioned',
                triggeredBy: (req as any).user?.name || (req as any).user?.email || 'System'
              };
              if (overrideReason) {
                transitionHistoryItem.overrideReason = overrideReason;
              }
              if (bypassedSubsteps && Array.isArray(bypassedSubsteps) && bypassedSubsteps.length > 0) {
                transitionHistoryItem.bypassedSubsteps = bypassedSubsteps;
              }

              const completedSubsteps = req.body.completedSubstepIds || req.body._completedSubstepIds;
              const mergedSubsteps = {
                ...((currentWorkflowState as any).substeps || {}),
                ...((workflowState as any)?.substeps || {})
              };

              if (completedSubsteps && Array.isArray(completedSubsteps) && completedSubsteps.length > 0) {
                const userLabel = (req as any).user?.name || (req as any).user?.email || 'User';
                const now = new Date().toISOString();
                for (const sid of completedSubsteps) {
                  // Accurately locate which node actually owns this substep
                  const ownerNode = workflow.nodes.find((n: any) => 
                    Array.isArray(n.substeps) && n.substeps.some((s: any) => s.id === sid)
                  );
                  const ownerNodeId = ownerNode?.id || currentWorkflowState.currentNodeId || existing.status;
                  // Substeps can only belong to their owner node, and NEVER to the targetNode being entered
                  if (ownerNodeId && ownerNodeId !== targetNode.id) {
                    if (!mergedSubsteps[ownerNodeId]) {
                      mergedSubsteps[ownerNodeId] = {};
                    }
                    mergedSubsteps[ownerNodeId][sid] = {
                      status: 'completed',
                      updatedBy: userLabel,
                      updatedAt: now
                    };
                  }
                }
              }

              const intermediateState = {
                ...currentWorkflowState,
                ...(workflowState || {}),
                currentNodeId: targetNode.id,
                activeNodeIds: [targetNode.id],
                substeps: mergedSubsteps,
                history: [
                  ...(currentWorkflowState.history || []),
                  transitionHistoryItem
                ]
              };
              
              // Evaluate further conditional paths/actions from the manually transitioned node
              const evaluatedState = await WorkflowEngine.evaluate(
                { id, ...updatedData },
                workflow,
                intermediateState,
                config?.layout
              );
              
              updatePayload.workflowState = evaluatedState;
              updatePayload.status = getStatusFromState(evaluatedState, workflow, targetNode.name);
            }
          } else {
            // Auto-transition based on data changes from current node
            const matchingStatusNode = existing.status 
              ? workflow.nodes.find((n: any) => n.type === 'STATUS' && (n.name?.toLowerCase() === existing.status.toLowerCase() || n.id === existing.status))
              : null;
            const fallbackStartId = matchingStatusNode?.id || workflow.nodes.find((n: any) => n.type === 'START')?.id || workflow.nodes[0]?.id;

            const currentWorkflowState = {
              ...((existing.workflowState as any) || {}),
              ...(workflowState || {}),
              currentNodeId: (existing.workflowState as any)?.currentNodeId || fallbackStartId,
              activeNodeIds: (existing.workflowState as any)?.activeNodeIds || [fallbackStartId],
              substeps: {
                ...((existing.workflowState as any)?.substeps || {}),
                ...((workflowState as any)?.substeps || {})
              },
              history: (existing.workflowState as any)?.history || []
            };
            const evaluatedState = await WorkflowEngine.evaluate(
              { id, ...updatedData },
              workflow,
              currentWorkflowState,
              config?.layout
            );
            
            if (
              evaluatedState.currentNodeId !== currentWorkflowState.currentNodeId ||
              JSON.stringify(evaluatedState.activeNodeIds) !== JSON.stringify(currentWorkflowState.activeNodeIds)
            ) {
              updatePayload.workflowState = evaluatedState;
              updatePayload.status = getStatusFromState(evaluatedState, workflow, existing.status || 'New');
            } else {
              // Preserve merged workflowState (including any substep changes)
              updatePayload.workflowState = {
                ...evaluatedState,
                substeps: currentWorkflowState.substeps
              };
            }
          }
        } catch (err) {
          console.error('[Workflow Error on PATCH Update]:', err);
        }
      }
    }

    const finalStatus = updatePayload.status || existing.status;
    if (finalStatus) {
      updatedData.status = finalStatus;
      updatePayload.status = finalStatus;
      updatePayload.data = updatedData;
    }
    if (finalStatus && finalStatus !== existing.status) {
      const userLabel = (req as any).user?.name || (req as any).user?.email || 'System';
      const comments = [...(updatedData._comments || [])];
      comments.push({
        id: `comm_${Math.random().toString(36).substr(2, 9)}`,
        body: `Status changed from "${existing.status || 'New'}" to "${finalStatus}"`,
        author: userLabel === 'System' ? 'System Workflow' : userLabel,
        timestamp: new Date().toISOString()
      });

      const overrideReason = req.body.overrideReason || req.body._overrideReason;
      const bypassedLabels = req.body.bypassedSubstepLabels || req.body._bypassedSubstepLabels || [];
      if (overrideReason) {
        comments.push({
          id: `comm_${Math.random().toString(36).substr(2, 9)}`,
          body: `Stage transition override reason: "${overrideReason}"${bypassedLabels.length > 0 ? ` (Bypassed required subtasks: ${bypassedLabels.join(', ')})` : ''}`,
          author: userLabel === 'System' ? 'System Workflow' : userLabel,
          timestamp: new Date().toISOString()
        });
      }

      updatedData._comments = comments;
      updatePayload.data = updatedData;
    }

    // 3. Perform update (using scoped client, handles RLS and returns included data)
    const recordWithMember = await db.record.update({
      where: { id },
      data: updatePayload,
      include: { createdByMember: true }
    });

    const record = recordWithMember; // For compatibility

    // Trigger automations asynchronously
    AutomationEngine.handleEvent({
      type: 'RECORD_UPDATED',
      tenantId,
      moduleId: record.moduleId,
      record: { id: record.id, ...updatedData }
    }, db).catch(err => console.error('[Automation Error on PATCH Update]:', err));

    // Handle transition-specific triggers
    const oldData = (existing.data as Record<string, any>) || {};
    const newData = (record.data as Record<string, any>) || {};

    if (existing.status !== record.status) {
      AutomationEngine.handleEvent({
        type: 'STATUS_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromStatus: existing.status, toStatus: record.status }
      }, db).catch(err => console.error('[Automation: STATUS_CHANGED error]:', err));
    }

    if (oldData.assigneeId !== newData.assigneeId) {
      AutomationEngine.handleEvent({
        type: 'ASSIGNEE_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromAssigneeId: oldData.assigneeId, toAssigneeId: newData.assigneeId }
      }, db).catch(err => console.error('[Automation: ASSIGNEE_CHANGED error]:', err));
    }

    if (JSON.stringify(oldData.participantIds || []) !== JSON.stringify(newData.participantIds || [])) {
      AutomationEngine.handleEvent({
        type: 'PARTICIPANTS_CHANGED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { fromParticipants: oldData.participantIds, toParticipants: newData.participantIds }
      }, db).catch(err => console.error('[Automation: PARTICIPANTS_CHANGED error]:', err));
    }

    if (JSON.stringify(existing.associations) !== JSON.stringify(record.associations)) {
      AutomationEngine.handleEvent({
        type: 'RELATION_LINKED',
        tenantId,
        moduleId: record.moduleId,
        record: { id: record.id, ...newData },
        metadata: { associations: record.associations }
      }, db).catch(err => console.error('[Automation: RELATION_LINKED error]:', err));
    }

    const updaterUser = (req as any).user;
    const updaterName = updaterUser ? (`${updaterUser.firstName || ''} ${updaterUser.lastName || ''}`.trim() || updaterUser.name || updaterUser.email?.split('@')[0]) : 'Collaborator';

    const formatted = {
      id: record.id,
      recordId: record.id,
      _record_key: (record.data as any)?._record_key,
      moduleId: record.moduleId,
      associations: record.associations,
      path: record.path,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      createdBy: recordWithMember?.createdByMember ? `${recordWithMember.createdByMember.firstName || ''} ${recordWithMember.createdByMember.familyName || ''}`.trim() : 'System',
      updatedBy: updaterName,
      updatedByUser: {
        id: updaterUser?.id || updaterUser?.uid || updaterUser?.memberId,
        uid: updaterUser?.uid || updaterUser?.id,
        email: updaterUser?.email,
        name: updaterName,
        avatarUrl: updaterUser?.avatarUrl
      },
      ...applyFieldSecurityRead((record.data as any) || {}, module?.config, (req as any).user, module?.id),
      data: applyFieldSecurityRead((record.data as any) || {}, module?.config, (req as any).user, module?.id),
      status: record.status,
      workflowState: record.workflowState,
      updatedFields: Object.keys(data || {}),
      source: 'collaborator'
    };
    emitTenantUpdate(tenantId, 'record_updated', formatted);

    // Trigger Webhooks
    triggerWebhooks(tenantId, 'record.updated', formatted);

    // Enterprise Audit Activity Logging (PATCH)
    const recKey = (record.data as any)?._record_key || (formatted as any).premises_name || (formatted as any).name || record.id;
    const recTitle = (record.data as any)?.premises_name || (record.data as any)?.name || (record.data as any)?.title || recKey;
    const user = (req as any).user;
    const actorId = user?.memberId || user?.id || user?.uid || 'system';
    const actor = user ? {
      id: actorId,
      name: user.name || user.email?.split('@')[0] || 'User',
      email: user.email || '',
      avatarUrl: user.avatarUrl,
      role: user.roleId,
      type: (user.isSynthetic ? 'AI_AGENT' : (actorId === 'system' ? 'SYSTEM' : 'USER')) as any
    } : undefined;

    if (existing.status !== record.status) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'STATUS_CHANGED',
        category: 'STATUS',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        oldValue: { status: existing.status },
        newValue: { status: record.status },
        description: `Status changed from "${existing.status}" to "${record.status}"`,
        metadata: {
          fromStatus: existing.status,
          toStatus: record.status,
          transitionReason: transitionTo ? `Transitioned to node ${transitionTo}` : 'Inline update'
        }
      }).catch(e => console.error(e));
    }

    if (oldData.assigneeId !== newData.assigneeId) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'ASSIGNMENT_CHANGED',
        category: 'ASSIGNMENT',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        oldValue: { assigneeId: oldData.assigneeId },
        newValue: { assigneeId: newData.assigneeId },
        description: newData.assigneeId ? `Assigned to team member` : `Unassigned`,
        metadata: {
          fromAssigneeId: oldData.assigneeId,
          toAssigneeId: newData.assigneeId
        }
      }).catch(e => console.error(e));
    }

    const layout = (module?.config as any)?.layout || (module as any)?.layout || [];
    const diffs = computeFieldDiff(oldData, newData, layout);
    if (diffs.length > 0) {
      logRecordActivity({
        tenantId,
        actorId,
        actor,
        action: 'FIELD_UPDATED',
        category: 'FIELD',
        resourceId: record.id,
        moduleId: record.moduleId,
        moduleName: module?.name,
        resourceKey: (record.data as any)?._record_key,
        resourceTitle: String(recTitle),
        changes: diffs,
        oldValue: oldData,
        newValue: newData,
        metadata: {
          fieldsChanged: diffs.map(f => f.fieldId),
          ip: req.ip || (req.headers['x-forwarded-for'] as string),
          userAgent: req.headers['user-agent']
        }
      }).catch(e => console.error(e));
    }

    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] PATCH /records/:id error:', err);
    res.status(500).json({ error: 'Failed to update record' });
  }
});



// DELETE
router.delete('/records/:id', requireApiScope('write:records'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    // Fetch record first to back up into Recycling Bin before deletion
    const existing = await db.record.findFirst({
      where: { id },
      include: { module: true, createdByMember: true }
    });
    if (existing && existing.module && !isUserAuthorizedForModuleAction((req as any).user, existing.module, 'delete')) {
      return res.status(403).json({ error: 'Access denied: Your role does not permit deleting records in this module' });
    }
    if (existing && !isRecordWithinRowScope((req as any).user, existing, existing.moduleId)) {
      return res.status(403).json({ error: 'Access denied: Record is outside your role row-level scope' });
    }
    if (existing && existing.moduleId) {
      const modCfg = ((existing as any).module?.config || {}) as any;
      const activeRules = await getActiveRulesForModule(db, tenantId, existing.moduleId, modCfg.validationRules || []);
      const deleteRules = activeRules.filter(
        (r: any) =>
          (Array.isArray(r?.triggers) && r.triggers.includes('delete')) ||
          (!Array.isArray(r?.triggers) && r?.triggerOn === 'delete')
      );
      if (deleteRules.length > 0) {
        const recPayload = {
          ...((existing.data && typeof existing.data === 'object' ? existing.data : {}) as Record<string, any>),
          id: existing.id,
          status: existing.status,
        };
        const [globalListData, crossRecordContext] = await Promise.all([
          loadGlobalListsForValidation(db, tenantId),
          buildCrossRecordContextForRules(db, tenantId, existing.moduleId, deleteRules, existing.id, recPayload),
        ]);
        const deleteErrors = validateRecordRules(recPayload, deleteRules, [], globalListData, undefined, {
          isNewRecord: false,
          isDelete: true,
          userRole: (req as any).user?.role,
          crossRecordContext,
        });
        const hardDeleteErrors = deleteErrors.filter((e) => e.enforcement === 'block');
        if (hardDeleteErrors.length > 0) {
          return res.status(400).json({
            error: `Cannot delete record: ${hardDeleteErrors.map((e) => e.message).join(' | ')}`,
          });
        }
      }
    }
    if (existing) {
      const recData = (existing.data || {}) as any;
      const recordKey = recData._record_key || recData.recordKey || recData.key || recData.record_key || recData.code || `#${String(id).slice(-6)}`;
      let title = recData.name || recData.title || recData.subject || recData.ticketNumber ||
                  recData.applicationName || recData.application_name || recData.applicantName ||
                  recData.companyName || recData.customerName || recData.summary;

      if (!title) {
        const stringVals = Object.values(recData).filter((v: any) => typeof v === 'string' && v.trim().length > 0 && !v.startsWith('http') && !v.startsWith('cmr') && v !== recordKey);
        if (stringVals.length > 0) {
          title = stringVals[0];
        }
      }

      if (!title || title === id) {
        title = recordKey;
      }

      const moduleName = (existing as any).module?.name || existing.moduleId;
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const trashModel = (db as any).recyclingBinItem || (globalPrisma as any).recyclingBinItem;
      if (trashModel) {
        await trashModel.create({
          data: {
            tenantId,
            itemType: 'RECORD',
            itemId: id,
            title: String(title),
            subtitle: `Module: ${moduleName}`,
            payload: { ...existing, _record_key: recordKey },
            deletedBy: (req as any).user?.email || 'User',
            deletedAt: new Date(),
            expiresAt
          }
        }).catch((err: any) => console.warn('[DataRoutes] Recycling bin backup notice:', err.message));
      }
    }

    // RLS will ensure we can only delete if it belongs to current tenant
    const result = await db.record.deleteMany({ where: { id } });

    // Websocket emit
    emitTenantUpdate(tenantId, 'record_deleted', id);
    emitTenantUpdate(tenantId, 'recycling_bin_updated', { action: 'add' });

    // Trigger Webhooks
    triggerWebhooks(tenantId, 'record.deleted', { id });

    // Enterprise Audit Activity Logging (DELETE)
    if (existing) {
      logRecordActivity({
        tenantId,
        actorId: (req as any).user?.memberId || (req as any).user?.id || (req as any).user?.uid || 'system',
        action: 'RECORD_DELETED',
        category: 'SECURITY',
        resourceId: id,
        moduleId: existing.moduleId,
        moduleName: (existing as any).module?.name || existing.moduleId,
        resourceKey: (existing.data as any)?._record_key,
        resourceTitle: (existing.data as any)?.name || (existing.data as any)?.premises_name || (existing.data as any)?._record_key || id,
        oldValue: existing.data,
        description: `Record deleted (moved to Recycling Bin)`,
        metadata: {
          ip: req.ip || (req.headers['x-forwarded-for'] as string),
          userAgent: req.headers['user-agent']
        }
      }).catch(e => console.error(e));
    }

    res.json({ success: true, count: result.count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- MODULE MANAGEMENT ---

// CREATE module
router.post('/modules', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { name, category, iconName, type, isGlobal, templateId, enabled: enabledBody, status, ...config } = req.body;
    const enabled = enabledBody !== undefined ? enabledBody : (status === 'ACTIVE');
    console.log(`[DataAPI] Creating module: "${name}" for tenant: ${tenantId}`);

    // Find first workspace for this tenant (Prisma client is already scoped to tenant via RLS)
    let workspace = await db.workspace.findFirst();
    
    // Auto-onboarding: Create a workspace if one doesn't exist yet
    if (!workspace) {
      workspace = await db.workspace.create({
        data: {
          name: 'Main Workspace',
          tenantId
        }
      });
    }

    const module = await db.module.create({
      data: {
        tenantId,
        workspaceId: workspace.id,
        name,
        category: category || 'Custom',
        icon: iconName || 'Box',
        type: type || 'RECORD',
        isGlobal: isGlobal || false,
        templateId: templateId || null,
        enabled: enabled !== undefined ? enabled : true,
        config: config as any
      }
    });

    const configData = module.config as any;
    await syncModuleBuilderEntities(db, tenantId, module.id, module.name, configData);

    const formatted = {
      ...configData,
      id: module.id,
      templateId: configData.id,
      name: module.name,
      createdAt: module.createdAt,
    };
    
    emitTenantUpdate(tenantId, 'module_added', formatted);

    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] Module create error:', err);
    res.status(500).json({ error: 'Failed to create module' });
  }
});

// UPDATE module
router.put('/modules/:id', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const targetModule = await findModuleByIdOrSlug(db, tenantId, id);
    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const resolvedId = targetModule.id;
    const { name, category, iconName, type, isGlobal, templateId, enabled: enabledBody, status, ...config } = req.body;
    const enabled = enabledBody !== undefined ? enabledBody : (status !== undefined ? status === 'ACTIVE' : undefined);

    const module = await db.module.update({
      where: { id: resolvedId },
      data: {
        name,
        category,
        icon: iconName,
        type,
        isGlobal,
        templateId,
        enabled,
        config: config as any
      }
    });

    const configData = module.config as any;
    await syncModuleBuilderEntities(db, tenantId, module.id, module.name, configData);

    const formatted = {
      ...configData,
      id: module.id,
      templateId: configData.id,
      name: module.name,
      createdAt: module.createdAt,
    };
    
    emitTenantUpdate(tenantId, 'module_updated', formatted);

    res.json(formatted);
  } catch (err: any) {
    console.error('[DataAPI] Module update error:', err);
    res.status(500).json({ error: 'Failed to update module' });
  }
});

// DELETE module
router.delete('/modules/:id', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const targetModule = await findModuleByIdOrSlug(db, tenantId, id);
    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const resolvedId = targetModule.id;

    await db.module.delete({ where: { id: resolvedId } });

    // Check if this module was the home page, and if so clear it in tenant workspaceSettings
    const tenant = await globalPrisma.tenant.findUnique({ where: { id: tenantId } });
    if (tenant) {
      const workspaceSettings = (tenant.workspaceSettings as any) || {};
      if (workspaceSettings.homePageId === resolvedId) {
        const updatedSettings = { ...workspaceSettings };
        delete updatedSettings.homePageId;
        await globalPrisma.tenant.update({
          where: { id: tenantId },
          data: { workspaceSettings: updatedSettings }
        });
      }
    }
    
    emitTenantUpdate(tenantId, 'module_deleted', resolvedId);

    res.json({ success: true });
  } catch (err: any) {
    console.error('[DataAPI] Module delete error:', err);
    res.status(500).json({ error: 'Failed to delete module' });
  }
});

// ADD FIELD to module (POST /modules/:id/fields — API.4)
router.post('/modules/:id/fields', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const field = req.body?.field || req.body;
    if (!field || typeof field !== 'object' || (!field.label && !field.id)) {
      return res.status(400).json({ error: 'A valid field object with label or id is required' });
    }
    const module = await findModuleByIdOrSlug(db, tenantId, req.params.id);
    if (!module) return res.status(404).json({ error: 'Module not found' });

    const config = (module.config as any) || {};
    const layout = Array.isArray(config.layout) ? config.layout : [];
    const fieldId = field.id || `field_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (layout.some((f: any) => f.id === fieldId)) {
      return res.status(409).json({ error: `Field with id "${fieldId}" already exists` });
    }
    const newField = {
      type: 'text',
      ...field,
      id: fieldId,
      colSpan: field.colSpan || 6,
      startCol: field.startCol || 1,
      rowIndex: field.rowIndex ?? (layout.length > 0 ? Math.max(...layout.map((f: any) => f.rowIndex || 0)) + 1 : 0),
    };
    const updatedConfig = { ...config, layout: [...layout, newField] };
    await db.module.update({ where: { id: module.id }, data: { config: updatedConfig } });
    await syncModuleBuilderEntities(db, tenantId, module.id, module.name, updatedConfig);
    emitTenantUpdate(tenantId, 'module_updated', { ...updatedConfig, id: module.id });
    res.status(201).json({ success: true, field: newField });
  } catch (err: any) {
    console.error('[DataAPI] POST /modules/:id/fields error:', err);
    res.status(500).json({ error: 'Failed to add field to module' });
  }
});

// UPDATE FIELD in module (PATCH /modules/:id/fields/:fieldId — API.4)
router.patch('/modules/:id/fields/:fieldId', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id, fieldId } = req.params;
    const patch = req.body?.field || req.body;
    if (!patch || typeof patch !== 'object') {
      return res.status(400).json({ error: 'Field update payload is required' });
    }
    const module = await findModuleByIdOrSlug(db, tenantId, id);
    if (!module) return res.status(404).json({ error: 'Module not found' });

    const config = (module.config as any) || {};
    const layout = Array.isArray(config.layout) ? config.layout : [];
    let updatedField: any = null;
    const patchRecursive = (list: any[]): any[] =>
      list.map((f: any) => {
        if (f.id === fieldId) {
          updatedField = { ...f, ...patch, id: fieldId };
          return updatedField;
        }
        if (Array.isArray(f.fields)) {
          return { ...f, fields: patchRecursive(f.fields) };
        }
        return f;
      });
    const nextLayout = patchRecursive(layout);
    if (!updatedField) {
      return res.status(404).json({ error: `Field "${fieldId}" not found in module` });
    }
    const updatedConfig = { ...config, layout: nextLayout };
    await db.module.update({ where: { id: module.id }, data: { config: updatedConfig } });
    await syncModuleBuilderEntities(db, tenantId, module.id, module.name, updatedConfig);
    emitTenantUpdate(tenantId, 'module_updated', { ...updatedConfig, id: module.id });
    res.json({ success: true, field: updatedField });
  } catch (err: any) {
    console.error('[DataAPI] PATCH /modules/:id/fields/:fieldId error:', err);
    res.status(500).json({ error: 'Failed to update module field' });
  }
});

// DELETE FIELD from module with live-data guard (DELETE /modules/:id/fields/:fieldId — API.4)
router.delete('/modules/:id/fields/:fieldId', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id, fieldId } = req.params;
    const force = req.query.force === 'true';
    const module = await findModuleByIdOrSlug(db, tenantId, id);
    if (!module) return res.status(404).json({ error: 'Module not found' });

    const config = (module.config as any) || {};
    const layout = Array.isArray(config.layout) ? config.layout : [];
    let found = false;
    const removeRecursive = (list: any[]): any[] =>
      list
        .filter((f: any) => {
          if (f.id === fieldId) {
            found = true;
            return false;
          }
          return true;
        })
        .map((f: any) => (Array.isArray(f.fields) ? { ...f, fields: removeRecursive(f.fields) } : f));
    const nextLayout = removeRecursive(layout);
    if (!found) {
      return res.status(404).json({ error: `Field "${fieldId}" not found in module` });
    }

    if (!force) {
      const populatedCountRows = await globalPrisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
        FROM records
        WHERE tenant_id = ${tenantId}
          AND module_id = ${module.id}
          AND jsonb_typeof(data) = 'object'
          AND data ? ${fieldId}
          AND data->>${fieldId} IS NOT NULL
          AND data->>${fieldId} <> ''
      `).catch(() => [{ count: BigInt(0) }]);
      const populatedRecords = Number(populatedCountRows?.[0]?.count || 0);
      if (populatedRecords > 0) {
        return res.status(409).json({
          error: `Field "${fieldId}" contains values in ${populatedRecords} record(s). Pass ?force=true to confirm removal.`,
          populatedRecords,
          requiresForce: true,
        });
      }
    }

    const updatedConfig = { ...config, layout: nextLayout };
    await db.module.update({ where: { id: module.id }, data: { config: updatedConfig } });
    await syncModuleBuilderEntities(db, tenantId, module.id, module.name, updatedConfig);
    emitTenantUpdate(tenantId, 'module_updated', { ...updatedConfig, id: module.id });
    res.json({ success: true, deletedFieldId: fieldId });
  } catch (err: any) {
    console.error('[DataAPI] DELETE /modules/:id/fields/:fieldId error:', err);
    res.status(500).json({ error: 'Failed to delete module field' });
  }
});

// ADD FIELD to module (Legacy alias)
router.put('/modules/:id/fields', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { field } = req.body;

    const module = await findModuleByIdOrSlug(db, tenantId, id);
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const resolvedId = module.id;

    const config = module.config as any;
    const layout = config.layout || [];
    
    // Simple push to layout for now
    // In a real grid system, we would find the next available row/col
    const newField = {
      ...field,
      colSpan: field.colSpan || 6,
      startCol: field.startCol || 1,
      rowIndex: field.rowIndex || (layout.length > 0 ? Math.max(...layout.map((f: any) => f.rowIndex || 0)) + 1 : 0)
    };

    const updatedConfig = {
      ...config,
      layout: [...layout, newField]
    };

    await db.module.update({
      where: { id: resolvedId },
      data: { config: updatedConfig }
    });

    // Simulate underlying DB column addition (e.g., if using direct SQL tables)
    // await db.$executeRawUnsafe(`ALTER TABLE "tenant_data_${tenantId}_${resolvedId}" ADD COLUMN IF NOT EXISTS "${field.id}" TEXT;`);

    emitTenantUpdate(tenantId, 'module_updated', { ...updatedConfig, id: resolvedId });

    res.json({ success: true, field: newField });
  } catch (err: any) {
    console.error('[DataAPI] Add field error:', err);
    res.status(500).json({ error: 'Failed to add field to module' });
  }
});

async function createConnectorLog(
  db: any,
  tenantId: string,
  connectorId: string,
  connectorName: string,
  moduleId: string | undefined,
  payload: any,
  response: any,
  status: 'SUCCESS' | 'ERROR',
  errorMessage?: string,
  metadata?: any
) {
  try {
    let moduleName: string | null = null;
    if (moduleId) {
      const moduleRecord = await db.module.findUnique({
        where: { id: moduleId },
        select: { name: true }
      });
      if (moduleRecord) {
        moduleName = moduleRecord.name;
      }
    }

    const savedPayload = {
      params: payload || {},
      metadata: metadata || {}
    };

    await db.connectorLog.create({
      data: {
        tenantId,
        connectorId,
        connectorName,
        moduleId: moduleId || null,
        moduleName,
        payload: savedPayload,
        response: response ? JSON.parse(JSON.stringify(response)) : null,
        status,
        errorMessage: errorMessage || null
      }
    });
  } catch (logErr) {
    console.error('[ConnectorLog] Failed to create log entry:', logErr);
  }
}

// SYNC connector data for a record
router.post('/nexus/execute', async (req: TenantRequest, res) => {
  let connector: any = null;
  let executionPath: 'vm' | 'http' | 'external' | 'simulation' = 'simulation';
  let targetUrl: string | string[] | null = null;
  let targetMethod: string | null = null;
  let targetHeaders: any = null;
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { connectorId, moduleId, recordId } = req.body;

    console.log(`[DataAPI] Executing connector sync: connectorId=${connectorId}, moduleId=${moduleId}, recordId=${recordId}`);

    if (!connectorId || !moduleId || !recordId) {
      return res.status(400).json({ error: 'Missing required parameters: connectorId, moduleId, and recordId are required.' });
    }

    // 1. Fetch record
    const record = await db.record.findUnique({ where: { id: recordId } });
    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    if ((record as any).module && !isUserAuthorizedForModule((req as any).user, (record as any).module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to view this record' });
    }

    // 2. Fetch module
    const module = await db.module.findUnique({ where: { id: moduleId } });
    if (!module) {
      return res.status(404).json({ error: 'Module not found' });
    }

    // 3. Fetch connector
    connector = await globalPrisma.nexusConnector.findUnique({
      where: { id: connectorId }
    });
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    // 4. Fetch tenant connector config/secrets (optional for public ones)
    const tenantConnector = await db.tenantConnector.findUnique({
      where: { tenantId_connectorId: { tenantId, connectorId } },
      include: { secrets: true }
    });

    const secrets: Record<string, string> = {};
    tenantConnector?.secrets.forEach((s: any) => {
      secrets[s.secretKey] = s.secretValue;
    });

    // 5. Extract input values from record.data based on connectorTriggerField
    const config = module.config as any;
    const layout = config.layout || [];
    const connectorField = layout.find((f: any) => f.type === 'connector' && f.connectorId === connectorId);
    
    if (!connectorField) {
      return res.status(400).json({ error: `No connector field found in module layout matching connectorId: ${connectorId}` });
    }

    const primaryValue = (record.data as any)?.[connectorField.id] || '';

    // Map inputs based on connector ioSchema
    const params: Record<string, any> = {};
    const ioSchema = (connector.ioSchema as any) || { inputs: [], outputs: [] };
    if (ioSchema.inputs && ioSchema.inputs.length > 0) {
      const firstInput = ioSchema.inputs[0];
      params[firstInput.name] = primaryValue;

      ioSchema.inputs.slice(1).forEach((input: any) => {
        const matchingField = layout.find((f: any) => f.name === input.name || f.id === input.name || f.label === input.label);
        if (matchingField) {
          params[input.name] = (record.data as any)?.[matchingField.id];
        }
      });
    }

    // 6. Execute the connector
    let rawResultData: any = {};
    const connectorConfig = (connector.config as any) || {};
    const edgeFunctionLogic = connectorConfig.edgeFunctionLogic;

    if (edgeFunctionLogic && typeof edgeFunctionLogic === 'string' && !connectorConfig.url) {
      // Arbitrary JS execution via Node vm.Script is disabled for security; fall back to safe simulation or HTTP configuration
      executionPath = 'simulation';
      if (connector.ioSchema) {
        ioSchema.outputs?.forEach((o: any) => {
          rawResultData[o.name] = params[Object.keys(params)[0]] ? `${params[Object.keys(params)[0]]} (${o.label})` : `Sample ${o.label} Data`;
        });
      }
    } else if (connector.edgeFunctionUrl && connector.edgeFunctionUrl.startsWith('http') && !connector.edgeFunctionUrl.includes('/api/nexus-proxy/execute')) {
        executionPath = 'external';
        targetUrl = connector.edgeFunctionUrl;
        targetMethod = 'POST';

        // Call external edge function URL
        const fetchRes = await fetch(connector.edgeFunctionUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ connectorId, payload: params, secrets })
        });
        if (!fetchRes.ok) {
          const errText = await fetchRes.text();
          throw new Error(`External API execution failed: ${errText}`);
        }
        const proxyResult = await fetchRes.json();
        rawResultData = proxyResult.data || proxyResult;
      } else if (connectorConfig.url) {
        executionPath = 'http';
        // Pure REST URL request configuration
        let targetUrlStr = connectorConfig.url;
        const replacePlaceholders = (str: string) => {
          if (!str || typeof str !== 'string') return str;
          let temp = str;
          Object.entries(params).forEach(([k, v]) => {
            temp = temp.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), String(v));
          });
          Object.entries(secrets).forEach(([k, v]) => {
            temp = temp.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), String(v));
          });
          return temp;
        };
        targetUrlStr = replacePlaceholders(targetUrlStr);
        targetUrl = targetUrlStr;
        const method = connectorConfig.method || 'GET';
        targetMethod = method;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (connectorConfig.headers && typeof connectorConfig.headers === 'object') {
          Object.entries(connectorConfig.headers).forEach(([k, v]) => {
            headers[k] = replacePlaceholders(v as string);
          });
        }
        targetHeaders = headers;

        let body: any = undefined;
        if (method !== 'GET' && method !== 'HEAD' && connectorConfig.body) {
          if (typeof connectorConfig.body === 'string') {
            body = replacePlaceholders(connectorConfig.body);
          } else if (typeof connectorConfig.body === 'object') {
            body = replacePlaceholders(JSON.stringify(connectorConfig.body));
          }
        }
        const fetchRes = await fetch(targetUrlStr, { method, headers, body });
        if (!fetchRes.ok) {
          const errText = await fetchRes.text();
          throw new Error(`REST API execution failed: ${errText}`);
        }
        rawResultData = await fetchRes.json();
      } else {
        // Fallback mockup
        if (connector.ioSchema) {
          ioSchema.outputs?.forEach((o: any) => {
            rawResultData[o.name] = `Sample ${o.label} Data`;
          });
        }
      }

      // 7. Apply Mappings
      const mappings = config.connectorMappings?.[connectorId];
      const reshapedData: Record<string, any> = {};
      if (mappings) {
        Object.entries(mappings).forEach(([sourceKey, targetFieldId]) => {
          if (targetFieldId && rawResultData[sourceKey] !== undefined) {
            reshapedData[targetFieldId as string] = rawResultData[sourceKey];
          }
        });
      }

      // 8. Update Record in Database
      const updatedData = {
        ...(record.data as any),
        ...reshapedData
      };

      const updatedRecord = await db.record.update({
        where: { id: recordId },
        data: { data: updatedData },
        include: { createdByMember: true }
      });

      // 9. Emit real-time Socket update
      emitTenantUpdate(tenantId, 'record:update', {
        id: recordId,
        moduleId,
        record: updatedRecord
      });

      const finalResponse = {
        id: updatedRecord.id,
        moduleId: updatedRecord.moduleId,
        status: updatedRecord.status,
        associations: updatedRecord.associations,
        path: updatedRecord.path,
        createdAt: updatedRecord.createdAt,
        updatedAt: updatedRecord.updatedAt,
        createdBy: (updatedRecord as any).createdByMember ? `${(updatedRecord as any).createdByMember.firstName || ''} ${(updatedRecord as any).createdByMember.familyName || ''}`.trim() : 'System',
        ...(updatedRecord.data as any),
        workflowState: updatedRecord.workflowState
      };

      await createConnectorLog(db, tenantId, connectorId, connector.name, moduleId, params, finalResponse, 'SUCCESS', undefined, {
        isTest: false,
        executionPath,
        requestUrl: targetUrl,
        requestMethod: targetMethod,
        requestHeaders: targetHeaders
      });

      // 10. Format and Return updated record
      res.json(finalResponse);

    } catch (err: any) {
      console.error('[DataAPI] Connector sync execution error:', err);
      if (req.db && req.tenantId && req.body?.connectorId) {
        let connName = 'Unknown Connector';
        try {
          const conn = await globalPrisma.nexusConnector.findUnique({ where: { id: req.body.connectorId } });
          if (conn) connName = conn.name;
        } catch {}
        await createConnectorLog(
          req.db,
          req.tenantId,
          req.body.connectorId,
          connector?.name || connName,
          req.body.moduleId,
          req.body.payload || req.body,
          null,
          'ERROR',
          err.message || String(err),
          {
            isTest: false,
            executionPath,
            requestUrl: targetUrl,
            requestMethod: targetMethod,
            requestHeaders: targetHeaders
          }
        );
      }
      res.status(500).json({ error: err.message || 'Failed to sync connector data' });
    }
});

// GET comments for a record
router.get('/:recordId/comments', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { recordId } = req.params;

    const record = await db.record.findUnique({
      where: { id: recordId }
    });

    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    if ((record as any).module && !isUserAuthorizedForModule((req as any).user, (record as any).module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to view this record' });
    }

    const dataObj = (record.data as Record<string, any>) || {};
    const comments = dataObj._comments || [];

    res.json(comments);
  } catch (err: any) {
    console.error('[DataAPI] GET comments error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST a new comment to a record
router.post('/:recordId/comments', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { recordId } = req.params;
    const { body, author } = req.body;

    if (!body) {
      return res.status(400).json({ error: 'Comment body is required' });
    }

    const record = await db.record.findUnique({
      where: { id: recordId }
    });

    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    if ((record as any).module && !isUserAuthorizedForModule((req as any).user, (record as any).module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to view this record' });
    }

    const dataObj = { ...(record.data as Record<string, any> || {}) };
    const comments = [...(dataObj._comments || [])];

    const newComment = {
      id: `comm_${Math.random().toString(36).substr(2, 9)}`,
      body,
      author: author || 'System User',
      timestamp: new Date().toISOString()
    };

    comments.push(newComment);
    dataObj._comments = comments;

    await db.record.update({
      where: { id: recordId },
      data: { data: dataObj }
    });

    if (body.includes('@')) {
      console.log(`[CommentsAPI] Mentions detected in comment: "${body}". Triggering USER_MENTIONED...`);
      AutomationEngine.handleEvent({
        type: 'USER_MENTIONED' as any,
        tenantId,
        moduleId: record.moduleId,
        record: {
          id: record.id,
          ...dataObj,
          latestComment: body
        }
      }, db).catch(err => {
        console.error('[CommentsAPI] Error triggering USER_MENTIONED event:', err);
      });
    }

    res.json(newComment);
  } catch (err: any) {
    console.error('[DataAPI] POST comment error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /records/:recordId/share - Share record with team members and emit notifications
router.post('/records/:recordId/share', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { recordId } = req.params;
    const { recipientMemberIds, recipientUserIds, recipientEmails, message, sharedBy, recordTitle, moduleId } = req.body;

    const record = await db.record.findUnique({
      where: { id: recordId },
      include: { module: true }
    });

    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }
    if ((record as any).module && !isUserAuthorizedForModule((req as any).user, (record as any).module)) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to view this record' });
    }

    const dataObj = { ...(record.data as Record<string, any> || {}) };
    const currentShared = Array.isArray(dataObj._sharedWith) ? dataObj._sharedWith : [];
    const newShares = (recipientMemberIds || []).map((mId: string) => ({
      memberId: mId,
      sharedAt: new Date().toISOString(),
      sharedBy: sharedBy?.name || 'User',
      message: message || ''
    }));
    dataObj._sharedWith = [...currentShared, ...newShares];

    await db.record.update({
      where: { id: recordId },
      data: { data: dataObj }
    });

    const payload = {
      recordId,
      moduleId: moduleId || record.moduleId,
      moduleName: record.module?.name || 'Workspace Module',
      recordTitle: recordTitle || (record.data as any)?.name || (record.data as any)?.title || `#${recordId.slice(-6)}`,
      sharedBy: sharedBy || { name: 'A team member' },
      recipientMemberIds: recipientMemberIds || [],
      recipientUserIds: recipientUserIds || [],
      recipientEmails: recipientEmails || [],
      message: message || '',
      timestamp: new Date().toISOString()
    };

    console.log(`[DataAPI] Emitting record_shared for record ${recordId} in tenant ${tenantId}`);
    emitTenantUpdate(tenantId, 'record_shared', payload);

    res.json({ success: true, payload });
  } catch (err: any) {
    console.error('[DataAPI] POST /records/:recordId/share error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DATABASE-BACKED MODULE VERSION SNAPSHOTS & SCHEDULED DEPLOYMENTS
// ============================================================================

router.get('/module-versions', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { moduleId } = req.query;
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    let versions: any[] = Array.isArray(ws.moduleVersionSnapshots) ? ws.moduleVersionSnapshots : [];
    if (moduleId) {
      versions = versions.filter(v => v.moduleId === String(moduleId));
    }
    res.json(versions);
  } catch (err: any) {
    console.error('[DataAPI] GET /module-versions error:', err);
    res.status(500).json({ error: 'Failed to load module versions' });
  }
});

router.put('/module-versions', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { versions } = req.body;
    if (!Array.isArray(versions)) {
      return res.status(400).json({ error: 'versions array is required' });
    }
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          moduleVersionSnapshots: versions
        } as any
      }
    });
    emitTenantUpdate(tenantId, 'module_versions_updated', { count: versions.length });
    res.json({ success: true, count: versions.length });
  } catch (err: any) {
    console.error('[DataAPI] PUT /module-versions error:', err);
    res.status(500).json({ error: 'Failed to save module versions' });
  }
});

// SAVE MODULE WORKING DRAFT (Does NOT overwrite live workspace config or emit module_updated)
router.post('/modules/:id/draft', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const targetModule = await findModuleByIdOrSlug(db, tenantId, id);
    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const { draftConfig, versionId, versionTag } = req.body || {};
    if (!draftConfig || typeof draftConfig !== 'object') {
      return res.status(400).json({ error: 'draftConfig object is required' });
    }

    const existingConfig = (targetModule.config && typeof targetModule.config === 'object')
      ? (targetModule.config as Record<string, any>)
      : {};

    const updatedConfig = {
      ...existingConfig,
      __draftConfig: draftConfig,
      __draftUpdatedAt: new Date().toISOString(),
      ...(versionId ? { __draftVersionId: versionId } : {}),
      ...(versionTag ? { __draftVersionTag: versionTag } : {}),
    };

    await db.module.update({
      where: { id: targetModule.id },
      data: {
        config: updatedConfig as any
      }
    });

    res.json({
      success: true,
      moduleId: targetModule.id,
      draftUpdatedAt: updatedConfig.__draftUpdatedAt,
      draftVersionId: updatedConfig.__draftVersionId,
      draftVersionTag: updatedConfig.__draftVersionTag,
    });
  } catch (err: any) {
    console.error('[DataAPI] POST /modules/:id/draft error:', err);
    res.status(500).json({ error: 'Failed to save module draft' });
  }
});

// PROMOTE A SAVED VERSION TO LIVE PRODUCTION (Updates live workspace & broadcasts module_updated)
router.post('/modules/:id/promote', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const targetModule = await findModuleByIdOrSlug(db, tenantId, id);
    if (!targetModule) {
      return res.status(404).json({ error: 'Module not found' });
    }
    const { snapshot, versionId, versionTag, syncDraft = true } = req.body || {};
    if (!snapshot || typeof snapshot !== 'object') {
      return res.status(400).json({ error: 'snapshot object is required' });
    }

    const existingConfig = (targetModule.config && typeof targetModule.config === 'object')
      ? (targetModule.config as Record<string, any>)
      : {};

    const ms = snapshot.moduleSettings || {};
    const nextName = ms.name || targetModule.name;
    const nextCategory = ms.category || targetModule.category;
    const nextIcon = ms.iconName || targetModule.icon;
    const nextType = ms.type || targetModule.type;
    const nextEnabled = ms.status !== undefined ? ms.status === 'ACTIVE' : targetModule.enabled;

    const promotedConfig: Record<string, any> = {
      ...existingConfig,
      ...ms,
      config: {
        titleFieldId: ms.titleFieldId ?? existingConfig?.config?.titleFieldId,
        subtitleFieldIds: ms.subtitleFieldIds ?? existingConfig?.config?.subtitleFieldIds,
      },
      layout: snapshot.layout ?? existingConfig.layout ?? [],
      tabs: snapshot.tabs ?? existingConfig.tabs ?? [],
      forms: snapshot.forms ?? existingConfig.forms ?? [],
      validationRules: snapshot.validationRules ?? existingConfig.validationRules ?? [],
      fieldSecurity: snapshot.fieldSecurity ?? existingConfig.fieldSecurity ?? {},
      connectorMappings: snapshot.connectorMappings ?? existingConfig.connectorMappings ?? {},
      interfaceSettings: snapshot.interfaceSettings ?? existingConfig.interfaceSettings ?? {},
      ...(snapshot.dataPopulationRules !== undefined ? { dataPopulationRules: snapshot.dataPopulationRules } : {}),
      ...(snapshot.workflows !== undefined ? { workflows: snapshot.workflows } : {}),
      ...(snapshot.accessControl !== undefined ? { accessControl: snapshot.accessControl } : {}),
      __liveVersionId: versionId || existingConfig.__liveVersionId,
      __liveVersionTag: versionTag || existingConfig.__liveVersionTag,
      __lastPromotedAt: new Date().toISOString(),
    };

    if (syncDraft) {
      promotedConfig.__draftConfig = {
        ...snapshot,
      };
      promotedConfig.__draftVersionId = versionId || existingConfig.__draftVersionId;
      promotedConfig.__draftVersionTag = versionTag || existingConfig.__draftVersionTag;
      promotedConfig.__draftUpdatedAt = new Date().toISOString();
    }

    const updatedModule = await db.module.update({
      where: { id: targetModule.id },
      data: {
        name: nextName,
        category: nextCategory,
        icon: nextIcon,
        type: nextType,
        enabled: nextEnabled,
        config: promotedConfig as any
      }
    });

    const configData = updatedModule.config as any;
    await syncModuleBuilderEntities(db, tenantId, updatedModule.id, updatedModule.name, configData);

    const formatted = {
      ...configData,
      id: updatedModule.id,
      templateId: configData.id,
      name: updatedModule.name,
      createdAt: updatedModule.createdAt,
    };

    emitTenantUpdate(tenantId, 'module_updated', formatted);

    res.json({
      success: true,
      module: formatted,
      liveVersionId: promotedConfig.__liveVersionId,
      liveVersionTag: promotedConfig.__liveVersionTag,
    });
  } catch (err: any) {
    console.error('[DataAPI] POST /modules/:id/promote error:', err);
    res.status(500).json({ error: 'Failed to publish module version' });
  }
});

// AI-GENERATED VERSION COMMIT & RELEASE NOTES
router.post('/modules/:id/generate-commit', authorize('manage:modules'), async (req: TenantRequest, res) => {
  const {
    moduleName = 'Module',
    fromVersion = 'v1.0',
    toVersion = 'v1.1',
    mode = 'commit',
    diffs = [],
    sectionChanges = [],
    isRollback = false,
    rollbackTargetVersion = ''
  } = req.body || {};

  const buildDeterministicFallback = () => {
    if (isRollback && rollbackTargetVersion) {
      return {
        title: `Rollback ${moduleName} to ${rollbackTargetVersion}`,
        summary: [
          `Restored module schema and configuration to ${rollbackTargetVersion}.`,
          diffs.length > 0 ? `Reverted ${diffs.length} field change${diffs.length === 1 ? '' : 's'} cleanly.` : 'Configuration aligned with target snapshot.'
        ],
        releaseNotes: `Rolled back ${moduleName} from ${fromVersion} to ${rollbackTargetVersion}.`,
        aiGenerated: false
      };
    }

    const added = diffs.filter((d: any) => d.type === 'added');
    const modified = diffs.filter((d: any) => d.type === 'modified' || d.type === 'renamed');
    const removed = diffs.filter((d: any) => d.type === 'removed');

    const titleParts: string[] = [];
    if (added.length === 1) titleParts.push(`Add ${added[0].fieldLabel || added[0].fieldName}`);
    else if (added.length > 1) titleParts.push(`Add ${added.length} fields`);
    if (modified.length === 1) titleParts.push(`update ${modified[0].fieldLabel || modified[0].fieldName}`);
    else if (modified.length > 1) titleParts.push(`update ${modified.length} fields`);
    if (removed.length === 1) titleParts.push(`remove ${removed[0].fieldLabel || removed[0].fieldName}`);
    else if (removed.length > 1) titleParts.push(`remove ${removed.length} fields`);
    if (titleParts.length === 0 && sectionChanges.length > 0) {
      titleParts.push(`Update ${sectionChanges.slice(0, 2).join(' & ')}`);
    }

    const rawTitle = titleParts.length > 0 ? titleParts.join(', ') : `Save ${moduleName} configuration`;
    const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);

    const summary: string[] = [];
    if (added.length > 0) {
      summary.push(`Added ${added.map((d: any) => d.fieldLabel || d.fieldName).slice(0, 4).join(', ')}${added.length > 4 ? ` and ${added.length - 4} more` : ''}.`);
    }
    if (modified.length > 0) {
      summary.push(`Updated ${modified.map((d: any) => `${d.fieldLabel || d.fieldName}${d.details ? ` (${d.details})` : ''}`).slice(0, 3).join('; ')}.`);
    }
    if (removed.length > 0) {
      summary.push(`Removed ${removed.map((d: any) => d.fieldLabel || d.fieldName).slice(0, 4).join(', ')}.`);
    }
    if (sectionChanges.length > 0) {
      summary.push(`Updated module configuration: ${sectionChanges.join(', ')}.`);
    }
    if (summary.length === 0) {
      summary.push(`Saved layout and configuration snapshot for ${moduleName}.`);
    }

    return {
      title: title.slice(0, 72),
      summary,
      releaseNotes: summary.join('\n'),
      aiGenerated: false
    };
  };

  try {
    const tenantId = req.tenantId!;
    const client = await resolveTenantAIClient(tenantId, 'fast');
    if (!client || !client.apiKey) {
      return res.json(buildDeterministicFallback());
    }

    const diffLines = [
      ...diffs.slice(0, 50).map((d: any) => `- [${String(d.type || 'changed').toUpperCase()}] ${d.fieldLabel || d.fieldName} (${d.fieldName || ''}): ${d.details || ''}`),
      ...sectionChanges.slice(0, 30).map((s: string) => `- [CONFIG] ${s}`)
    ].join('\n') || '- Minor layout or metadata update';

    const systemInstruction = `You are an enterprise release engineer writing accurate, detailed, specific release notes for a low-code Module Builder.
Rules:
- Account for EVERY concrete change in the "Detected changes" list â€” name the exact fields, groups, accordions, tabs, forms (and their changed fields), validation rules, workflow stages/transitions, and settings that were added, modified, renamed, or removed, along with WHAT changed (e.g. made required, renamed label, updated options, moved tab, updated formula).
- NEVER write vague filler like "Update internal module identity settings", "Modified configuration", or "Refine layout" when specific details are provided in the diff.
- Only describe changes that actually appear in the "Detected changes" list. Do not invent or embellish changes.
- Be clear, direct, and human-readable for business admins (no SQL jargon, no AST jargon, no emojis).
- Return ONLY valid JSON with keys: "title" (string, max 68 chars, specific imperative tense naming the main change(s)), "summary" (array of 1 to 8 concise plain-English bullet strings covering all concrete changes from the diff, without leading dashes), and "releaseNotes" (a concise plain-English summary covering the full change set).`;

    const prompt = `Module: ${moduleName}
Mode: ${mode === 'release' ? 'Production Release Notes' : 'Version Save Commit'}
Transition: ${fromVersion} -> ${toVersion}
${isRollback ? `This is a ROLLBACK to ${rollbackTargetVersion}.` : ''}
Detected changes:
${diffLines}

Respond with JSON only.`;

    const aiResponse = await executeAICompletion(client, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction,
      config: { temperature: 0.2, maxOutputTokens: 650 }
    });

    const rawText = aiResponse?.text
      || aiResponse?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('')
      || '';

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.json(buildDeterministicFallback());
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const fallback = buildDeterministicFallback();
    const title = typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim().slice(0, 72)
      : fallback.title;
    const summary = Array.isArray(parsed.summary) && parsed.summary.length > 0
      ? parsed.summary.filter((s: any) => typeof s === 'string' && s.trim()).slice(0, 8)
      : fallback.summary;
    const releaseNotes = typeof parsed.releaseNotes === 'string' && parsed.releaseNotes.trim()
      ? parsed.releaseNotes.trim()
      : summary.join(' ');

    return res.json({
      title,
      summary,
      releaseNotes,
      aiGenerated: true
    });
  } catch (err: any) {
    console.warn('[DataAPI] AI commit generation fallback:', err?.message || err);
    return res.json(buildDeterministicFallback());
  }
});

router.get('/scheduled-deployments', requireApiScope('read:modules'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { moduleId } = req.query;
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    let deployments: any[] = Array.isArray(ws.scheduledDeployments) ? ws.scheduledDeployments : [];

    // Automatically execute any due SCHEDULED deployments on the server (promoting real snapshot)
    const now = Date.now();
    let changed = false;
    const allSnapshots: any[] = Array.isArray(ws.moduleVersionSnapshots) ? ws.moduleVersionSnapshots : [];
    const updatedDeployments: any[] = [];
    for (const d of deployments) {
      if (d.status === 'SCHEDULED' && d.scheduledAt && new Date(d.scheduledAt).getTime() <= now) {
        changed = true;
        const startMs = Date.now();
        try {
          const snapshot = d.snapshot || allSnapshots.find((s: any) => s.id === d.versionId && s.moduleId === d.moduleId)?.state;
          const targetModule = d.moduleId ? await findModuleByIdOrSlug(req.db!, tenantId, d.moduleId) : null;
          if (!targetModule || !snapshot) {
            updatedDeployments.push({
              ...d,
              status: 'FAILED',
              executedAt: new Date().toISOString(),
              logs: [
                ...(Array.isArray(d.logs) ? d.logs : []),
                `[${new Date().toISOString()}] Scheduled deployment failed: target module or version snapshot not found.`,
              ],
            });
            continue;
          }
          const existingConfig = (targetModule.config && typeof targetModule.config === 'object')
            ? (targetModule.config as Record<string, any>)
            : {};
          const ms = snapshot.moduleSettings || {};
          const promotedConfig: Record<string, any> = {
            ...existingConfig,
            ...ms,
            layout: snapshot.layout ?? existingConfig.layout ?? [],
            tabs: snapshot.tabs ?? existingConfig.tabs ?? [],
            forms: snapshot.forms ?? existingConfig.forms ?? [],
            validationRules: snapshot.validationRules ?? existingConfig.validationRules ?? [],
            fieldSecurity: snapshot.fieldSecurity ?? existingConfig.fieldSecurity ?? {},
            connectorMappings: snapshot.connectorMappings ?? existingConfig.connectorMappings ?? {},
            interfaceSettings: snapshot.interfaceSettings ?? existingConfig.interfaceSettings ?? {},
            __liveVersionId: d.versionId || existingConfig.__liveVersionId,
            __liveVersionTag: d.versionTag || existingConfig.__liveVersionTag,
            __lastPromotedAt: new Date().toISOString(),
          };
          const updatedMod = await req.db!.module.update({
            where: { id: targetModule.id },
            data: {
              name: ms.name || targetModule.name,
              category: ms.category || targetModule.category,
              icon: ms.iconName || targetModule.icon,
              type: ms.type || targetModule.type,
              enabled: ms.status !== undefined ? ms.status === 'ACTIVE' : targetModule.enabled,
              config: promotedConfig as any,
            },
          });
          await syncModuleBuilderEntities(req.db!, tenantId, updatedMod.id, updatedMod.name, promotedConfig);
          emitTenantUpdate(tenantId, 'module_updated', { ...promotedConfig, id: updatedMod.id, name: updatedMod.name });
          updatedDeployments.push({
            ...d,
            status: 'COMPLETED',
            executedAt: new Date().toISOString(),
            durationMs: Math.max(1, Date.now() - startMs),
            logs: [
              ...(Array.isArray(d.logs) ? d.logs : []),
              `[${new Date().toISOString()}] Server scheduler promoted ${d.versionTag || 'snapshot'} to live production.`,
            ],
          });
        } catch (promoErr: any) {
          console.error('[DataAPI] Scheduled module promotion failed:', promoErr);
          updatedDeployments.push({
            ...d,
            status: 'FAILED',
            executedAt: new Date().toISOString(),
            logs: [
              ...(Array.isArray(d.logs) ? d.logs : []),
              `[${new Date().toISOString()}] Scheduled deployment failed during promotion.`,
            ],
          });
        }
      } else {
        updatedDeployments.push(d);
      }
    }
    deployments = updatedDeployments;

    if (changed) {
      await globalPrisma.tenant.update({
        where: { id: tenantId },
        data: {
          workspaceSettings: {
            ...ws,
            scheduledDeployments: deployments
          } as any
        }
      }).catch(() => {});
    }

    if (moduleId) {
      deployments = deployments.filter(d => d.moduleId === String(moduleId));
    }
    res.json(deployments);
  } catch (err: any) {
    console.error('[DataAPI] GET /scheduled-deployments error:', err);
    res.status(500).json({ error: 'Failed to load scheduled deployments' });
  }
});

router.put('/scheduled-deployments', authorize('manage:modules'), async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { deployments } = req.body;
    if (!Array.isArray(deployments)) {
      return res.status(400).json({ error: 'deployments array is required' });
    }
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          scheduledDeployments: deployments
        } as any
      }
    });
    emitTenantUpdate(tenantId, 'scheduled_deployments_updated', { count: deployments.length });
    res.json({ success: true, count: deployments.length });
  } catch (err: any) {
    console.error('[DataAPI] PUT /scheduled-deployments error:', err);
    res.status(500).json({ error: 'Failed to save scheduled deployments' });
  }
});

// ============================================================================
// DATABASE-BACKED DOCUMENT TEMPLATES & GENERATED DOCUMENTS
// ============================================================================

router.get('/document-templates', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { moduleId } = req.query;
    const where: any = { tenantId };
    if (moduleId) where.moduleId = String(moduleId);
    const templates = await db.documentTemplate.findMany({
      where,
      orderBy: { updatedAt: 'desc' }
    });
    res.json(templates);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/document-templates', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const {
      id,
      name,
      description,
      moduleId,
      brandKitId,
      slug,
      folder,
      tags,
      fontFamily,
      blocks,
      content,
      status,
      version,
      createdBy,
      type,
      metadata
    } = req.body || {};

    const safeType = ['email', 'letter', 'page', 'message'].includes(String(type || 'letter'))
      ? String(type || 'letter')
      : 'letter';
    const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};
    const safeBlocks = Array.isArray(blocks) ? blocks : undefined;
    const safeTags = Array.isArray(tags) ? tags : undefined;

    let saved;
    if (id) {
      const existing = await db.documentTemplate.findFirst({
        where: { id: String(id), tenantId }
      }).catch(() => null);
      if (existing) {
        saved = await db.documentTemplate.update({
          where: { id: existing.id },
          data: {
            name: name ?? existing.name,
            description: description !== undefined ? String(description || '') : existing.description,
            type: safeType,
            moduleId: moduleId !== undefined ? (moduleId || null) : existing.moduleId,
            brandKitId: brandKitId !== undefined ? (brandKitId || null) : existing.brandKitId,
            slug: slug !== undefined ? (slug || null) : (safeMetadata.slug || existing.slug),
            folder: folder !== undefined ? (folder || null) : existing.folder,
            tags: safeTags !== undefined ? safeTags : existing.tags ?? undefined,
            fontFamily: fontFamily !== undefined ? (fontFamily || 'Inter') : existing.fontFamily,
            blocks: safeBlocks !== undefined ? safeBlocks : existing.blocks ?? undefined,
            metadata: safeMetadata,
            content: content ?? existing.content,
            status: status ?? existing.status,
            version: (existing.version || 1) + 1
          }
        });
      }
    }

    if (!saved) {
      saved = await db.documentTemplate.create({
        data: {
          ...(id ? { id: String(id) } : {}),
          tenantId,
          name: name || 'Untitled Template',
          description: description ? String(description) : '',
          type: safeType,
          moduleId: moduleId || null,
          brandKitId: brandKitId || null,
          slug: slug || safeMetadata.slug || null,
          folder: folder || null,
          tags: safeTags ?? [],
          fontFamily: fontFamily || 'Inter',
          blocks: safeBlocks ?? [],
          metadata: safeMetadata,
          content: content || '',
          status: status || 'Draft',
          version: version || 1,
          createdBy: createdBy || (req as any).user?.email || 'user'
        }
      });
    }

    res.json(saved);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/document-templates/:id', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const deleted = await db.documentTemplate.deleteMany({
      where: { id: req.params.id, tenantId }
    });
    if (deleted.count === 0) {
      return res.status(404).json({ error: 'Content template not found' });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/generated-documents', requireApiScope('read:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { recordId } = req.query;
    const where: any = { tenantId };
    if (recordId) where.recordId = String(recordId);
    const docs = await db.generatedDocument.findMany({
      where,
      orderBy: { generatedAt: 'desc' }
    });
    res.json(docs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/generated-documents', requireApiScope('execute:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id, templateId, templateVersion, recordId, moduleId, name, url, status, generatedBy, dataSnapshot, content } = req.body;
    const doc = await db.generatedDocument.create({
      data: {
        ...(id ? { id } : {}),
        tenantId,
        templateId: templateId || 'custom',
        templateVersion: Number(templateVersion) || 1,
        recordId: recordId || null,
        moduleId: moduleId || null,
        name: name || `Document_${Date.now()}`,
        url: url || null,
        status: status || 'Draft',
        generatedBy: generatedBy || (req as any).user?.email || 'user',
        dataSnapshot: dataSnapshot || {},
        content: content || ''
      }
    });
    res.json(doc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/generated-documents/:id', authorize('manage:content'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const deleted = await db.generatedDocument.deleteMany({
      where: { id: req.params.id, tenantId }
    });
    if (deleted.count === 0) {
      return res.status(404).json({ error: 'Generated document not found' });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// DATABASE-BACKED MIGRATION HISTORY
// ============================================================================

router.get('/migration-history', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    res.json(Array.isArray(ws.migrationHistory) ? ws.migrationHistory : []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/migration-history', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { history } = req.body;
    if (!Array.isArray(history)) {
      return res.status(400).json({ error: 'history array is required' });
    }
    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};
    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          migrationHistory: history
        } as any
      }
    });
    res.json({ success: true, count: history.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const DEFAULT_KB_ARTICLES = [
  {
    id: 'kb-1',
    title: 'HR Operations & Employee Handbook',
    category: 'Operations',
    content: `Aurora Operations & Employee Policy Guidelines:\n1. Working Hours: Core operational hours are 9:00 AM to 5:00 PM local time.\n2. Benefits & Paid Time Off: Standard employees receive 20 days of annual leave and 10 days of sick leave.\n3. Payroll: Processed monthly on the 25th.\n4. Business Expense Reimbursement: All business-related expenses must be submitted via the Finance module.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-2',
    title: 'Aurora Platform API & Schema Specifications',
    category: 'Engineering',
    content: `Technical documentation for the Aurora Operating Platform:\n1. REST API Base URL: http://localhost:3001/api\n2. Authentication: Calls must contain the "Authorization: Bearer <token>" header.\n3. Tenant Context: All tenant-specific data operations require the "x-tenant-id" header.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-3',
    title: 'Customer Support Escalation SOP',
    category: 'Customer Success',
    content: `Standard Operating Procedures (SOP) for Customer Care:\n1. SLA Tiers: Response times are graded by priority.\n2. Escalation Matrix: If a ticket is unresolved within 50% of its SLA timeframe, automatically escalate to the Team Lead.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-4',
    title: 'Business Development & Pricing Playbook',
    category: 'Sales',
    content: `Aurora Product Offering & Licensing structures:\n1. Subscription Tiers: Standard, Developer, AI Agent.`,
    lastUpdated: new Date().toLocaleDateString()
  }
];

// GET /api/data/knowledge - Get knowledge base articles (supports ?query= and ?category=)
router.get('/knowledge', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { query, category } = req.query as { query?: string; category?: string };

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });

    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};

    let articles: any[] = Array.isArray(ws.knowledgeBaseArticles) && ws.knowledgeBaseArticles.length > 0
      ? ws.knowledgeBaseArticles
      : DEFAULT_KB_ARTICLES;

    if (category && category !== 'All') {
      articles = articles.filter((a: any) => a.category?.toLowerCase() === category.toLowerCase());
    }

    if (query && query.trim()) {
      const q = query.toLowerCase();
      articles = articles.filter((a: any) =>
        a.title?.toLowerCase().includes(q) || a.content?.toLowerCase().includes(q)
      );
    }

    res.json(articles);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch knowledge base articles' });
  }
});

// POST /api/data/knowledge - Upsert article or sync all articles
router.post('/knowledge', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { article, articles } = req.body;

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });

    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};

    let currentArticles: any[] = Array.isArray(ws.knowledgeBaseArticles)
      ? [...ws.knowledgeBaseArticles]
      : [...DEFAULT_KB_ARTICLES];

    if (Array.isArray(articles)) {
      currentArticles = articles;
    } else if (article && article.id) {
      const idx = currentArticles.findIndex((a: any) => a.id === article.id);
      if (idx >= 0) {
        currentArticles[idx] = { ...currentArticles[idx], ...article, lastUpdated: new Date().toLocaleDateString() };
      } else {
        currentArticles.unshift({ ...article, lastUpdated: new Date().toLocaleDateString() });
      }
    }

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          knowledgeBaseArticles: currentArticles
        } as any
      }
    });

    res.json({ success: true, articles: currentArticles });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to save knowledge base articles' });
  }
});

// DELETE /api/data/knowledge/:id - Delete knowledge base article
router.delete('/knowledge/:id', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });

    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};

    let currentArticles: any[] = Array.isArray(ws.knowledgeBaseArticles)
      ? [...ws.knowledgeBaseArticles]
      : [...DEFAULT_KB_ARTICLES];

    currentArticles = currentArticles.filter((a: any) => a.id !== id);

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          knowledgeBaseArticles: currentArticles
        } as any
      }
    });

    res.json({ success: true, articles: currentArticles });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete knowledge base article' });
  }
});

export default router;

