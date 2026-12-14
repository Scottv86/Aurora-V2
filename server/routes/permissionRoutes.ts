import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize } from '../middleware/authorize';
import { invalidateAuthCache } from '../middleware/authMiddleware';
import { recordAudit } from '../lib/audit';
import {
  hasCircularInheritance,
  simulateRoleAccess,
  simulateDraftRoleAccess,
  resolveEffectivePolicies,
  resolveCapabilities,
} from '../lib/permissions';
import { AI_FEATURE_CATALOG, ALL_AI_FEATURES } from '../lib/aiPermissions';

const router = express.Router();

const toSlug = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const isSuperAdminReq = (req: TenantRequest) => Boolean((req.user as any)?.isSuperAdmin);
const isTenantAdminReq = (req: TenantRequest) => {
  const u: any = req.user;
  if (!u) return false;
  if (u.isSuperAdmin || u.isTenantAdmin) return true;
  const r = String(u.roleId || u.role || '').toLowerCase();
  return r === 'admin' || r === 'owner' || r === 'tenant admin';
};

/**
 * Prevents privilege escalation: non-SuperAdmin/non-TenantAdmin users cannot grant
 * wildcard `*:*` or capabilities they do not hold themselves.
 */
const checkPrivilegeEscalation = async (
  req: TenantRequest,
  requestedCapabilities: unknown
): Promise<string | null> => {
  if (!Array.isArray(requestedCapabilities) || requestedCapabilities.length === 0) return null;
  if (isSuperAdminReq(req) || isTenantAdminReq(req)) return null;

  const userCaps = new Set<string>(
    await resolveCapabilities((req.user as any)?.permissionGroupIds || [], req.tenantId!)
  );
  if (userCaps.has('*:*')) return null;

  for (const cap of requestedCapabilities) {
    if (typeof cap !== 'string') continue;
    if (cap === '*:*') {
      return 'Forbidden: Only Workspace Admins can grant unrestricted (*:*) permissions.';
    }
    if (!userCaps.has(cap)) {
      return `Forbidden: You cannot grant capability "${cap}" because your own role does not hold it.`;
    }
  }
  return null;
};

const PLATFORM_CAPABILITIES_CATALOG = [
  { key: 'view:staff', label: 'View People & Staff Directory', category: 'People & Organisations' },
  { key: 'manage:staff', label: 'Manage People & Staff Profiles', category: 'People & Organisations' },
  { key: 'manage:contacts', label: 'Manage External Contacts & Organisations', category: 'People & Organisations' },
  { key: 'view:payroll', label: 'View Payroll & Compensation', category: 'People & Organisations' },
  { key: 'manage:payroll', label: 'Manage Payroll & Compensation', category: 'People & Organisations' },
  { key: 'view:teams', label: 'View Teams & Structure', category: 'Teams & Structure' },
  { key: 'manage:teams', label: 'Manage Teams & Reporting Lines', category: 'Teams & Structure' },
  { key: 'manage:positions', label: 'Manage Job Positions', category: 'Teams & Structure' },
  { key: 'manage:org', label: 'Manage Organisation Hierarchy', category: 'Teams & Structure' },
  { key: 'view:settings', label: 'View Workspace Settings', category: 'Platform & Governance' },
  { key: 'manage:settings', label: 'Manage Settings, Roles & Studios', category: 'Platform & Governance' },
  { key: 'manage:billing', label: 'Manage Billing & Subscriptions', category: 'Platform & Governance' },
  { key: 'view:audit_logs', label: 'View Security Audit Logs', category: 'Platform & Governance' },
  { key: 'manage:security', label: 'Manage SSO, API Keys & Security', category: 'Platform & Governance' },
  { key: 'manage:modules', label: 'Create & Edit Modules', category: 'Data & Modules' },
  { key: 'view:records', label: 'View Module Records', category: 'Data & Modules' },
  { key: 'create:records', label: 'Create Module Records', category: 'Data & Modules' },
  { key: 'edit:records', label: 'Edit Module Records', category: 'Data & Modules' },
  { key: 'delete:records', label: 'Delete Module Records', category: 'Data & Modules' },
  { key: 'export:records', label: 'Export Module Records', category: 'Data & Modules' },
];

const SOD_CONFLICT_RULES = [
  {
    id: 'sod-payroll-approve',
    severity: 'warning',
    title: 'Payroll & Approval Conflict',
    description: 'Combining payroll management with financial workflow approval authority may violate Separation of Duties (SoD).',
    capabilities: ['manage:payroll'],
    requiresApprovalAuthority: true,
  },
  {
    id: 'sod-billing-audit',
    severity: 'warning',
    title: 'Billing & Security Administration Conflict',
    description: 'Granting both billing management and security/settings administration concentrates high-risk privileges in one role.',
    capabilities: ['manage:billing', 'manage:security'],
  },
  {
    id: 'sod-delete-export',
    severity: 'info',
    title: 'Bulk Delete & Export Combination',
    description: 'This role can both permanently delete and export records. Consider restricting export or delete for non-admin roles.',
    capabilities: ['delete:records', 'export:records'],
  },
];

const formatRole = (g: any) => ({
  id: g.id,
  tenantId: g.tenantId,
  name: g.name,
  slug: g.slug || toSlug(g.name || 'role'),
  description: g.description || '',
  type: g.type || 'CUSTOM',
  status: g.status || 'ACTIVE',
  icon: g.icon || 'Shield',
  color: g.color || '#3b82f6',
  capabilities: Array.isArray(g.capabilities) ? g.capabilities : [],
  modulePolicies: g.modulePolicies && typeof g.modulePolicies === 'object' ? g.modulePolicies : {},
  workflowPolicies: g.workflowPolicies && typeof g.workflowPolicies === 'object' ? g.workflowPolicies : {},
  aiPolicies: g.aiPolicies && typeof g.aiPolicies === 'object' ? g.aiPolicies : {},
  parentGroupId: g.parentGroupId || null,
  parentGroup: g.parentGroup ? { id: g.parentGroup.id, name: g.parentGroup.name, color: g.parentGroup.color } : null,
  solutionId: g.solutionId || null,
  memberCount: g._count?.members ?? 0,
  createdAt: g.createdAt,
  updatedAt: g.updatedAt,
});

/**
 * GET /api/permissions/catalog
 * Returns the authoritative catalog of platform capabilities, all 27 AI governance features, and SoD rules.
 */
router.get('/catalog', authorize('view:settings'), async (_req: TenantRequest, res) => {
  res.json({
    capabilities: PLATFORM_CAPABILITIES_CATALOG,
    aiFeatures: AI_FEATURE_CATALOG,
    aiFeatureKeys: ALL_AI_FEATURES,
    sodRules: SOD_CONFLICT_RULES,
    roleTypes: ['CUSTOM', 'SOLUTION', 'PORTAL', 'SYSTEM'],
    roleStatuses: ['ACTIVE', 'DRAFT', 'ARCHIVED'],
  });
});

/**
 * GET /api/permissions/groups
 * Lists all roles / permission groups for the current tenant.
 */
router.get('/groups', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const groups = await db.permissionGroup.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json(groups.map(formatRole));
  } catch (err: any) {
    console.error('[Permissions GET /groups Error]:', err);
    res.status(500).json({ error: 'Failed to load roles.' });
  }
});

/**
 * GET /api/permissions/groups/:id
 * Fetches a single role with its full policy definition.
 */
router.get('/groups/:id', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const group = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
    });
    if (!group) return res.status(404).json({ error: 'Role not found' });
    res.json(formatRole(group));
  } catch (err: any) {
    console.error('[Permissions GET /groups/:id Error]:', err);
    res.status(500).json({ error: 'Failed to load role.' });
  }
});

/**
 * POST /api/permissions/groups
 * Creates a new role / permission group.
 */
router.post('/groups', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const {
      name,
      slug,
      description,
      type,
      status,
      icon,
      color,
      capabilities,
      modulePolicies,
      workflowPolicies,
      aiPolicies,
      parentGroupId,
      solutionId,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Role name is required' });
    }

    if (type === 'SYSTEM' && !isSuperAdminReq(req)) {
      return res.status(403).json({ error: 'Forbidden: Only Super Admins can create System roles.' });
    }

    const escalationError = await checkPrivilegeEscalation(req, capabilities);
    if (escalationError) return res.status(403).json({ error: escalationError });

    if (parentGroupId) {
      const parentExists = await db.permissionGroup.findFirst({
        where: { id: parentGroupId, tenantId: req.tenantId! },
        select: { id: true },
      });
      if (!parentExists) {
        return res.status(400).json({ error: 'Selected parent role does not exist in this workspace.' });
      }
    }

    const newGroup = await db.permissionGroup.create({
      data: {
        name: String(name).trim(),
        slug: slug || toSlug(String(name)),
        description: description ?? '',
        type: type || 'CUSTOM',
        status: status || 'ACTIVE',
        icon: icon || 'Shield',
        color: color || '#4f46e5',
        capabilities: Array.isArray(capabilities) ? capabilities : [],
        modulePolicies: modulePolicies && typeof modulePolicies === 'object' ? modulePolicies : {},
        workflowPolicies: workflowPolicies && typeof workflowPolicies === 'object' ? workflowPolicies : {},
        aiPolicies: aiPolicies && typeof aiPolicies === 'object' ? aiPolicies : {},
        parentGroupId: parentGroupId || null,
        solutionId: solutionId || null,
        tenantId: req.tenantId!,
      },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
    });

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_CREATE',
      resourceId: newGroup.id,
      newValue: newGroup,
    });

    res.json(formatRole(newGroup));
  } catch (err: any) {
    console.error('[Permissions POST /groups Error]:', err);
    res.status(500).json({ error: 'Failed to create role.' });
  }
});

/**
 * PATCH /api/permissions/groups/:id
 * Updates an existing role / permission group.
 */
router.patch('/groups/:id', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const {
      name,
      slug,
      description,
      type,
      status,
      icon,
      color,
      capabilities,
      modulePolicies,
      workflowPolicies,
      aiPolicies,
      parentGroupId,
      solutionId,
    } = req.body;

    const oldValue = await db.permissionGroup.findFirst({ where: { id, tenantId: req.tenantId! } });
    if (!oldValue) return res.status(404).json({ error: 'Role not found' });

    if ((oldValue.type === 'SYSTEM' || type === 'SYSTEM') && !isSuperAdminReq(req)) {
      return res.status(403).json({ error: 'Forbidden: System roles can only be modified by Super Admins.' });
    }

    const escalationError = await checkPrivilegeEscalation(req, capabilities);
    if (escalationError) return res.status(403).json({ error: escalationError });

    if (parentGroupId !== undefined && parentGroupId !== null && parentGroupId !== '') {
      const parentExists = await db.permissionGroup.findFirst({
        where: { id: parentGroupId, tenantId: req.tenantId! },
        select: { id: true },
      });
      if (!parentExists) {
        return res.status(400).json({ error: 'Selected parent role does not exist in this workspace.' });
      }
      const circular = await hasCircularInheritance(id, parentGroupId, req.tenantId!);
      if (circular) {
        return res.status(400).json({ error: 'Circular role inheritance detected. Choose a different parent role.' });
      }
    }

    const updated = await db.permissionGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(slug !== undefined ? { slug: slug || toSlug(name || oldValue.name) } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(icon !== undefined ? { icon } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(capabilities !== undefined ? { capabilities } : {}),
        ...(modulePolicies !== undefined ? { modulePolicies } : {}),
        ...(workflowPolicies !== undefined ? { workflowPolicies } : {}),
        ...(aiPolicies !== undefined ? { aiPolicies } : {}),
        ...(parentGroupId !== undefined ? { parentGroupId: parentGroupId || null } : {}),
        ...(solutionId !== undefined ? { solutionId: solutionId || null } : {}),
      },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
    });

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_UPDATE',
      resourceId: id,
      oldValue,
      newValue: updated,
    });

    res.json(formatRole(updated));
  } catch (err: any) {
    console.error('[Permissions PATCH /groups/:id Error]:', err);
    res.status(500).json({ error: 'Failed to update role.' });
  }
});

/**
 * POST /api/permissions/groups/:id/clone
 * Clones an existing role as a new DRAFT role.
 */
router.post('/groups/:id/clone', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const source = await db.permissionGroup.findFirst({ where: { id, tenantId: req.tenantId! } });
    if (!source) return res.status(404).json({ error: 'Source role not found' });

    const cloneName = `${source.name} (Copy)`;
    const cloned = await db.permissionGroup.create({
      data: {
        tenantId: req.tenantId!,
        name: cloneName,
        slug: toSlug(cloneName),
        description: source.description,
        type: source.type === 'SYSTEM' ? 'CUSTOM' : source.type,
        status: 'DRAFT',
        icon: source.icon,
        color: source.color,
        capabilities: (source.capabilities as any) ?? [],
        modulePolicies: (source.modulePolicies as any) ?? {},
        workflowPolicies: (source.workflowPolicies as any) ?? {},
        aiPolicies: (source.aiPolicies as any) ?? {},
        parentGroupId: source.parentGroupId,
        solutionId: source.solutionId,
      },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
    });

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_CLONE',
      resourceId: cloned.id,
      oldValue: { sourceRoleId: source.id, sourceRoleName: source.name },
      newValue: cloned,
    });

    res.json(formatRole(cloned));
  } catch (err: any) {
    console.error('[Permissions POST /groups/:id/clone Error]:', err);
    res.status(500).json({ error: 'Failed to clone role.' });
  }
});

/**
 * GET /api/permissions/groups/:id/export
 * Exports a portable JSON role policy bundle for CI/CD or Staging -> Production promotion.
 */
router.get('/groups/:id/export', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const role = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      include: { parentGroup: { select: { id: true, name: true, slug: true } } },
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    res.json({
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      role: {
        name: role.name,
        slug: role.slug || toSlug(role.name),
        description: role.description || '',
        type: role.type === 'SYSTEM' ? 'CUSTOM' : role.type,
        status: role.status || 'DRAFT',
        icon: role.icon || 'Shield',
        color: role.color || '#4f46e5',
        parentGroupSlug: role.parentGroup?.slug || null,
        capabilities: Array.isArray(role.capabilities) ? role.capabilities : [],
        modulePolicies: role.modulePolicies || {},
        workflowPolicies: role.workflowPolicies || {},
        aiPolicies: role.aiPolicies || {},
      },
    });
  } catch (err: any) {
    console.error('[Permissions GET /groups/:id/export Error]:', err);
    res.status(500).json({ error: 'Failed to export role bundle.' });
  }
});

/**
 * POST /api/permissions/groups/import
 * Imports a portable JSON role policy bundle as a DRAFT role.
 */
router.post('/groups/import', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const payload = req.body?.role || req.body;
    if (!payload?.name) {
      return res.status(400).json({ error: 'Invalid role bundle: role.name is required.' });
    }

    const escalationError = await checkPrivilegeEscalation(req, payload.capabilities);
    if (escalationError) return res.status(403).json({ error: escalationError });

    let resolvedParentId: string | null = null;
    if (payload.parentGroupSlug) {
      const parent = await db.permissionGroup.findFirst({
        where: { tenantId: req.tenantId!, slug: payload.parentGroupSlug },
        select: { id: true },
      });
      resolvedParentId = parent?.id || null;
    }

    const imported = await db.permissionGroup.create({
      data: {
        tenantId: req.tenantId!,
        name: String(payload.name).trim(),
        slug: payload.slug || toSlug(String(payload.name)),
        description: payload.description ?? '',
        type: payload.type === 'SYSTEM' ? 'CUSTOM' : payload.type || 'CUSTOM',
        status: payload.activate === true ? 'ACTIVE' : 'DRAFT',
        icon: payload.icon || 'Shield',
        color: payload.color || '#4f46e5',
        capabilities: Array.isArray(payload.capabilities) ? payload.capabilities : [],
        modulePolicies: payload.modulePolicies && typeof payload.modulePolicies === 'object' ? payload.modulePolicies : {},
        workflowPolicies: payload.workflowPolicies && typeof payload.workflowPolicies === 'object' ? payload.workflowPolicies : {},
        aiPolicies: payload.aiPolicies && typeof payload.aiPolicies === 'object' ? payload.aiPolicies : {},
        parentGroupId: resolvedParentId,
      },
      include: {
        parentGroup: { select: { id: true, name: true, color: true } },
        _count: { select: { members: true } },
      },
    });

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_IMPORT',
      resourceId: imported.id,
      newValue: imported,
    });

    res.status(201).json(formatRole(imported));
  } catch (err: any) {
    console.error('[Permissions POST /groups/import Error]:', err);
    res.status(500).json({ error: 'Failed to import role bundle.' });
  }
});

/**
 * POST /api/permissions/groups/:id/simulate
 * Simulates effective permissions including full inheritance trace.
 */
router.post('/groups/:id/simulate', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const { id } = req.params;
    const result = await simulateRoleAccess(id, req.tenantId!);
    if (!result) return res.status(404).json({ error: 'Role not found' });
    res.json(result);
  } catch (err: any) {
    console.error('[Permissions POST /groups/:id/simulate Error]:', err);
    res.status(500).json({ error: 'Failed to simulate role.' });
  }
});

/**
 * POST /api/permissions/simulate-draft
 * Simulates an unsaved or Solution Studio draft role against live inheritance chains.
 */
router.post('/simulate-draft', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const result = await simulateDraftRoleAccess(req.body || {}, req.tenantId!);
    res.json(result);
  } catch (err: any) {
    console.error('[Permissions POST /simulate-draft Error]:', err);
    res.status(500).json({ error: 'Failed to simulate draft role.' });
  }
});

/**
 * POST /api/permissions/check
 * Programmatic Policy Decision Point (PDP) for external apps, portals, and microservices.
 * Body: { memberId, capability?, moduleId?, action?, fieldId?, aiFeature? }
 */
router.post('/check', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { memberId, capability, moduleId, action = 'read', fieldId, aiFeature } = req.body || {};
    if (!memberId) return res.status(400).json({ error: 'memberId is required' });

    const member = await db.tenantMember.findFirst({
      where: { id: memberId, tenantId: req.tenantId! },
      include: {
        permissionGroups: {
          include: { permissionGroup: { select: { id: true, name: true, status: true } } },
        },
      },
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const isAdmin = String(member.roleId || '').toLowerCase() === 'admin';
    if (isAdmin) {
      return res.json({
        allowed: true,
        reason: 'Workspace Admin holds full access.',
        visibility: 'editable',
        rowScope: 'ALL',
        matchedRoleIds: ['admin'],
      });
    }

    const groupIds = member.permissionGroups.map((pg: any) => pg.permissionGroupId);
    const effective = await resolveEffectivePolicies(groupIds, req.tenantId!, { memberId: member.id });

    if (capability) {
      const capSet = new Set(effective.capabilities);
      const [verb, resource] = String(capability).split(':');
      const allowed = capSet.has('*:*') || capSet.has(capability) || capSet.has(`${verb}:*`) || (resource ? capSet.has(`${resource}:*`) : false);
      return res.json({
        allowed,
        reason: allowed ? `Granted by active role capabilities.` : `Missing capability "${capability}".`,
        matchedRoleIds: groupIds,
      });
    }

    if (aiFeature) {
      const decision = effective.aiPolicies[aiFeature] || 'INHERIT';
      const allowed = decision !== 'DENY';
      return res.json({
        allowed,
        decision,
        reason: decision === 'DENY' ? `Explicitly denied by role AI policy.` : `Allowed (${decision}).`,
        matchedRoleIds: groupIds,
      });
    }

    if (moduleId) {
      const modPolicy = effective.modulePolicies[moduleId];
      if (!modPolicy) {
        return res.json({
          allowed: true,
          visibility: 'editable',
          rowScope: 'ALL',
          reason: 'No explicit module restriction configured for assigned roles.',
          matchedRoleIds: groupIds,
        });
      }
      const actionAllowed = Boolean(modPolicy.access && (modPolicy as any)[action]);
      const visibility = fieldId ? modPolicy.fields?.[fieldId]?.visibility || 'editable' : 'editable';
      return res.json({
        allowed: actionAllowed && visibility !== 'hidden',
        visibility,
        rowScope: modPolicy.rowScope,
        reason: actionAllowed
          ? `Action "${action}" permitted (scope: ${modPolicy.rowScope}${fieldId ? `, field: ${visibility}` : ''}).`
          : `Action "${action}" denied by module policy.`,
        matchedRoleIds: groupIds,
      });
    }

    return res.json({
      allowed: true,
      effectivePolicies: effective,
      matchedRoleIds: groupIds,
    });
  } catch (err: any) {
    console.error('[Permissions POST /check Error]:', err);
    res.status(500).json({ error: 'Failed to evaluate permission check.' });
  }
});

/**
 * POST /api/permissions/who-can
 * Reverse "Who Can Do This?" lookup across all active roles and assigned members.
 * Body: { capability?, moduleId?, action?, aiFeature? }
 */
router.post('/who-can', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { capability, moduleId, action = 'read', aiFeature } = req.body || {};

    const roles = await db.permissionGroup.findMany({
      where: { tenantId: req.tenantId!, status: 'ACTIVE' },
      include: {
        members: {
          include: {
            member: { select: { id: true, firstName: true, familyName: true, personalEmail: true, user: { select: { email: true } } } },
          },
        },
      },
    });

    const matchingRoles: Array<{ id: string; name: string; color: string; memberCount: number; reason: string }> = [];
    const memberMap = new Map<string, { memberId: string; name: string; email: string; viaRoles: string[] }>();

    for (const r of roles) {
      const sim = await simulateRoleAccess(r.id, req.tenantId!);
      if (!sim) continue;

      let matches = false;
      let reason = '';

      if (capability) {
        const capKeys = new Set(sim.effectiveCapabilities.map((c) => c.key));
        const [verb, resource] = String(capability).split(':');
        if (capKeys.has('*:*') || capKeys.has(capability) || capKeys.has(`${verb}:*`) || (resource && capKeys.has(`${resource}:*`))) {
          matches = true;
          reason = capKeys.has(capability) ? `Direct/inherited capability "${capability}"` : 'Granted via wildcard capability';
        }
      } else if (aiFeature) {
        const aiEntry = sim.effectiveAIPolicies[aiFeature];
        if (aiEntry?.decision === 'ALLOW') {
          matches = true;
          reason = `Explicitly allowed (${aiEntry.inherited ? `inherited from ${aiEntry.sourceRoleName}` : 'direct'})`;
        }
      } else if (moduleId) {
        const modPol = sim.effectiveModulePolicies[moduleId];
        if (modPol && modPol.access && (modPol as any)[action]) {
          matches = true;
          reason = `${action.toUpperCase()} allowed (scope: ${modPol.rowScope})`;
        }
      }

      if (matches) {
        matchingRoles.push({
          id: r.id,
          name: r.name,
          color: r.color || '#4f46e5',
          memberCount: r.members.length,
          reason,
        });
        for (const m of r.members as any[]) {
          const resolvedEmail = m.member?.user?.email || m.member?.personalEmail || '';
          const fullName = `${m.member?.firstName || ''} ${m.member?.familyName || ''}`.trim() || resolvedEmail || m.memberId;
          const existing = memberMap.get(m.memberId);
          if (existing) {
            existing.viaRoles.push(r.name);
          } else {
            memberMap.set(m.memberId, {
              memberId: m.memberId,
              name: fullName,
              email: resolvedEmail,
              viaRoles: [r.name],
            });
          }
        }
      }
    }

    res.json({
      query: { capability, moduleId, action, aiFeature },
      matchingRoles,
      matchingMembers: Array.from(memberMap.values()),
    });
  } catch (err: any) {
    console.error('[Permissions POST /who-can Error]:', err);
    res.status(500).json({ error: 'Failed to run reverse access lookup.' });
  }
});

/**
 * GET /api/permissions/groups/:id/dependencies
 * Lists Workforce members, child roles, modules, KPIs, and sites/portals referencing this role.
 */
router.get('/groups/:id/dependencies', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const role = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      include: {
        members: {
          include: {
            member: { select: { id: true, firstName: true, familyName: true, personalEmail: true, user: { select: { email: true } } } },
          },
        },
        childGroups: { select: { id: true, name: true } },
      },
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    const [modules, kpis, sites] = await Promise.all([
      db.module.findMany({ where: { tenantId: req.tenantId! }, select: { id: true, name: true, config: true } }),
      (db as any).kPI?.findMany?.({ where: { tenantId: req.tenantId! }, select: { id: true, name: true, config: true } }).catch(() => []) ?? [],
      (db as any).site?.findMany?.({ where: { tenantId: req.tenantId! }, select: { id: true, name: true, config: true } }).catch(() => []) ?? [],
    ]);

    const dependencies: Array<{ id: string; name: string; type: string; path?: string }> = [];

    for (const m of role.members as any[]) {
      const fullName = `${m.member?.firstName || ''} ${m.member?.familyName || ''}`.trim() || m.member?.user?.email || m.member?.personalEmail || m.memberId;
      dependencies.push({
        id: m.memberId,
        name: fullName,
        type: 'Workforce Member',
        path: `/workspace/settings/platform-modules/workforce-management/member/${m.memberId}`,
      });
    }

    for (const child of role.childGroups) {
      dependencies.push({
        id: child.id,
        name: child.name,
        type: 'Inheriting Role',
        path: `/workspace/settings/builder/role/${child.id}`,
      });
    }

    const modPolicies = (role.modulePolicies && typeof role.modulePolicies === 'object' ? role.modulePolicies : {}) as Record<string, any>;
    for (const mod of modules) {
      const cfg = (mod.config as any) || {};
      const referencedInConfig =
        (Array.isArray(cfg.accessControl?.allowedGroupIds) && cfg.accessControl.allowedGroupIds.includes(id)) ||
        Boolean(cfg.fieldSecurity?.[id]);
      const referencedInPolicy = Boolean(modPolicies[mod.id]);
      if (referencedInConfig || referencedInPolicy) {
        dependencies.push({
          id: mod.id,
          name: mod.name,
          type: 'Module',
          path: `/workspace/settings/builder/${mod.id}`,
        });
      }
    }

    for (const kpi of Array.isArray(kpis) ? kpis : []) {
      const cfg = (kpi.config as any) || {};
      const allowed = cfg.allowedGroupIds || cfg.allowedRoleIds || [];
      if (Array.isArray(allowed) && (allowed.includes(id) || allowed.includes(role.name))) {
        dependencies.push({
          id: kpi.id,
          name: kpi.name,
          type: 'KPI & Metric',
        });
      }
    }

    for (const site of Array.isArray(sites) ? sites : []) {
      const cfg = (site.config as any) || {};
      const allowed = cfg.allowedRoleIds || cfg.portalRoleIds || [];
      if (cfg.portalRoleId === id || (Array.isArray(allowed) && allowed.includes(id))) {
        dependencies.push({
          id: site.id,
          name: site.name,
          type: 'External Portal',
        });
      }
    }

    res.json({ roleId: id, roleName: role.name, dependencies });
  } catch (err: any) {
    console.error('[Permissions GET /groups/:id/dependencies Error]:', err);
    res.status(500).json({ error: 'Failed to load role dependencies.' });
  }
});

/**
 * POST /api/permissions/simulate-member/:memberId
 * Simulates effective combined policies for a real Workforce member across all assigned roles.
 */
router.post('/simulate-member/:memberId', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { memberId } = req.params;
    const member = await db.tenantMember.findFirst({
      where: { id: memberId, tenantId: req.tenantId! },
      include: {
        team: { select: { id: true, name: true } },
        permissionGroups: {
          include: { permissionGroup: { select: { id: true, name: true, status: true } } },
        },
      },
    });
    if (!member) return res.status(404).json({ error: 'Workforce member not found' });

    const groupIds = member.permissionGroups.map((pg: any) => pg.permissionGroupId);
    const effective = await resolveEffectivePolicies(groupIds, req.tenantId!, { memberId: member.id });

    res.json({
      memberId: member.id,
      memberName: `${member.firstName || ''} ${member.familyName || ''}`.trim() || (member as any).user?.email || member.personalEmail || member.id,
      roleId: member.roleId,
      team: member.team,
      assignedRoles: member.permissionGroups.map((pg: any) => pg.permissionGroup),
      effectivePolicies: effective,
    });
  } catch (err: any) {
    console.error('[Permissions POST /simulate-member Error]:', err);
    res.status(500).json({ error: 'Failed to simulate member access.' });
  }
});

/**
 * GET /api/permissions/groups/:id/members
 * Lists members assigned to this role along with optional JIT expiration & scope metadata.
 */
router.get('/groups/:id/members', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const role = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      select: { id: true, workflowPolicies: true },
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    const assignmentMeta = ((role.workflowPolicies as any)?.assignmentPolicies || {}) as Record<string, any>;

    const rows = await db.memberPermissionGroup.findMany({
      where: { permissionGroupId: id, tenantId: req.tenantId! },
      include: {
        member: {
          select: {
            id: true,
            firstName: true,
            familyName: true,
            personalEmail: true,
            user: { select: { email: true } },
            roleId: true,
            avatarUrl: true,
            team: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });
    res.json(
      rows.map((r: any) => {
        const meta = assignmentMeta[r.memberId] || {};
        const resolvedEmail = r.member?.user?.email || r.member?.personalEmail || '';
        return {
          memberId: r.memberId,
          assignedAt: r.assignedAt,
          name: `${r.member?.firstName || ''} ${r.member?.familyName || ''}`.trim() || resolvedEmail || r.memberId,
          email: resolvedEmail,
          roleId: r.member?.roleId || '',
          teamName: r.member?.team?.name || null,
          avatarUrl: r.member?.avatarUrl || null,
          expiresAt: meta.expiresAt || null,
          scopeType: meta.scopeType || 'GLOBAL',
          scopeId: meta.scopeId || null,
          scopeLabel: meta.scopeLabel || null,
        };
      })
    );
  } catch (err: any) {
    console.error('[Permissions GET /groups/:id/members Error]:', err);
    res.status(500).json({ error: 'Failed to load assigned members.' });
  }
});

/**
 * POST /api/permissions/groups/:id/members
 * Assigns a Workforce member (or all members of a team/position) to this role with optional JIT expiration & scope.
 */
router.post('/groups/:id/members', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const { memberId, teamId, positionId, expiresAt, scopeType, scopeId, scopeLabel } = req.body;
    if (!memberId && !teamId && !positionId) {
      return res.status(400).json({ error: 'memberId, teamId, or positionId is required' });
    }

    // Verify role belongs to current tenant
    const role = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      select: { id: true, workflowPolicies: true },
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    let targetMemberIds: string[] = [];
    if (memberId) {
      const m = await db.tenantMember.findFirst({
        where: { id: memberId, tenantId: req.tenantId! },
        select: { id: true },
      });
      if (!m) return res.status(404).json({ error: 'Member not found in this workspace' });
      targetMemberIds = [m.id];
    } else if (teamId) {
      const teamMembers = await db.tenantMember.findMany({
        where: { teamId, tenantId: req.tenantId! },
        select: { id: true },
      });
      targetMemberIds = teamMembers.map((m: any) => m.id);
    } else if (positionId) {
      const posMembers = await db.tenantMember.findMany({
        where: { positionId, tenantId: req.tenantId! },
        select: { id: true },
      });
      targetMemberIds = posMembers.map((m: any) => m.id);
    }

    for (const mId of targetMemberIds) {
      await db.memberPermissionGroup.upsert({
        where: {
          memberId_permissionGroupId: {
            memberId: mId,
            permissionGroupId: id,
          },
        },
        create: {
          memberId: mId,
          permissionGroupId: id,
          tenantId: req.tenantId!,
        },
        update: {},
      });
    }

    // Persist optional JIT expiration / scope metadata
    if (expiresAt !== undefined || scopeType !== undefined) {
      const wfPol = { ...((role.workflowPolicies as any) || {}) };
      const assignmentPolicies = { ...(wfPol.assignmentPolicies || {}) };
      for (const mId of targetMemberIds) {
        assignmentPolicies[mId] = {
          expiresAt: expiresAt || null,
          scopeType: scopeType || 'GLOBAL',
          scopeId: scopeId || null,
          scopeLabel: scopeLabel || null,
        };
      }
      wfPol.assignmentPolicies = assignmentPolicies;
      await db.permissionGroup.update({
        where: { id },
        data: { workflowPolicies: wfPol },
      });
    }

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_MEMBER_ADD',
      resourceId: id,
      newValue: { memberIds: targetMemberIds, teamId, positionId, expiresAt, scopeType },
    });

    res.json({ success: true, assignedCount: targetMemberIds.length });
  } catch (err: any) {
    console.error('[Permissions POST /groups/:id/members Error]:', err);
    res.status(500).json({ error: 'Failed to assign member to role.' });
  }
});

/**
 * PUT /api/permissions/groups/:id/members
 * Idempotent bulk member sync for HRIS / IdP pipelines. Replaces the role's membership list.
 */
router.put('/groups/:id/members', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const { memberIds } = req.body;
    if (!Array.isArray(memberIds)) {
      return res.status(400).json({ error: 'memberIds array is required' });
    }

    const role = await db.permissionGroup.findFirst({ where: { id, tenantId: req.tenantId! }, select: { id: true } });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    // Validate all supplied memberIds belong to current tenant
    const validMembers = await db.tenantMember.findMany({
      where: { id: { in: memberIds }, tenantId: req.tenantId! },
      select: { id: true },
    });
    const validIds = validMembers.map((m: any) => m.id);

    await db.memberPermissionGroup.deleteMany({
      where: { permissionGroupId: id, tenantId: req.tenantId!, memberId: { notIn: validIds } },
    });

    for (const mId of validIds) {
      await db.memberPermissionGroup.upsert({
        where: { memberId_permissionGroupId: { memberId: mId, permissionGroupId: id } },
        create: { memberId: mId, permissionGroupId: id, tenantId: req.tenantId! },
        update: {},
      });
    }

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_MEMBERS_SYNC',
      resourceId: id,
      newValue: { memberCount: validIds.length },
    });

    res.json({ success: true, syncedCount: validIds.length });
  } catch (err: any) {
    console.error('[Permissions PUT /groups/:id/members Error]:', err);
    res.status(500).json({ error: 'Failed to sync role members.' });
  }
});

/**
 * DELETE /api/permissions/groups/:id/members/:memberId
 * Removes a Workforce member from this role.
 */
router.delete('/groups/:id/members/:memberId', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id, memberId } = req.params;

    const role = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      select: { id: true, workflowPolicies: true },
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    await db.memberPermissionGroup.deleteMany({
      where: { permissionGroupId: id, memberId, tenantId: req.tenantId! },
    });

    // Clean up any JIT/scope metadata for removed member
    const wfPol = (role.workflowPolicies as any) || {};
    if (wfPol.assignmentPolicies?.[memberId]) {
      const nextMeta = { ...wfPol.assignmentPolicies };
      delete nextMeta[memberId];
      await db.permissionGroup.update({
        where: { id },
        data: { workflowPolicies: { ...wfPol, assignmentPolicies: nextMeta } },
      });
    }

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_MEMBER_REMOVE',
      resourceId: id,
      oldValue: { memberId },
    });

    res.json({ success: true });
  } catch (err: any) {
    console.error('[Permissions DELETE /groups/:id/members/:memberId Error]:', err);
    res.status(500).json({ error: 'Failed to remove member from role.' });
  }
});

/**
 * GET /api/permissions/groups/:id/audit
 * Returns AuditLog history for this role with resolved actor names and emails.
 */
router.get('/groups/:id/audit', authorize('view:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const role = await db.permissionGroup.findFirst({ where: { id, tenantId: req.tenantId! }, select: { id: true } });
    if (!role) return res.status(404).json({ error: 'Role not found' });

    const logs = await db.auditLog.findMany({
      where: { resourceId: id, tenantId: req.tenantId! },
      orderBy: { timestamp: 'desc' },
      take: 50,
    });

    // Resolve actorId -> member name/email
    const actorIds = Array.from(new Set(logs.map((l: any) => l.actorId).filter(Boolean)));
    const actors = actorIds.length
      ? await db.tenantMember.findMany({
          where: { tenantId: req.tenantId!, userId: { in: actorIds } },
          select: { userId: true, firstName: true, familyName: true, personalEmail: true, user: { select: { email: true } } },
        })
      : [];
    const actorMap = new Map<string, { name: string; email: string }>();
    for (const a of actors as any[]) {
      const resolvedEmail = a.user?.email || a.personalEmail || '';
      const fullName = `${a.firstName || ''} ${a.familyName || ''}`.trim() || resolvedEmail || a.userId;
      if (a.userId) actorMap.set(a.userId, { name: fullName, email: resolvedEmail });
    }

    res.json(
      logs.map((l: any) => {
        const actor = actorMap.get(l.actorId);
        return {
          ...l,
          actorName: actor?.name || (l.actorId === 'SYSTEM' ? 'System' : l.actorId),
          actorEmail: actor?.email || null,
        };
      })
    );
  } catch (err: any) {
    console.error('[Permissions GET /groups/:id/audit Error]:', err);
    res.status(500).json({ error: 'Failed to load audit history.' });
  }
});

/**
 * DELETE /api/permissions/groups/:id
 * Deletes a role / permission group if no active members or child roles depend on it.
 */
router.delete('/groups/:id', authorize('manage:settings'), async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;

    const oldValue = await db.permissionGroup.findFirst({
      where: { id, tenantId: req.tenantId! },
      include: {
        _count: { select: { members: true, childGroups: true } },
      },
    });
    if (!oldValue) return res.status(404).json({ error: 'Role not found' });

    if (oldValue.type === 'SYSTEM' && !isSuperAdminReq(req)) {
      return res.status(403).json({ error: 'Forbidden: System roles cannot be deleted.' });
    }

    if ((oldValue._count?.members ?? 0) > 0) {
      return res.status(400).json({
        error: `Cannot delete "${oldValue.name}" while ${oldValue._count.members} member(s) are still assigned. Remove them first.`,
      });
    }

    if ((oldValue._count?.childGroups ?? 0) > 0) {
      if (req.query.reparent === 'true') {
        await db.permissionGroup.updateMany({
          where: { parentGroupId: id, tenantId: req.tenantId! },
          data: { parentGroupId: oldValue.parentGroupId || null },
        });
      } else {
        return res.status(400).json({
          error: `Cannot delete "${oldValue.name}" while ${oldValue._count.childGroups} child role(s) inherit from it. Reassign their parent role first.`,
        });
      }
    }

    await db.permissionGroup.delete({ where: { id } });

    invalidateAuthCache();

    await recordAudit({
      tenantId: req.tenantId!,
      actorId: req.user!.uid,
      action: 'GROUP_DELETE',
      resourceId: id,
      oldValue,
    });

    res.json({ success: true });
  } catch (err: any) {
    console.error('[Permissions DELETE /groups/:id Error]:', err);
    res.status(500).json({ error: 'Failed to delete role.' });
  }
});

export default router;
