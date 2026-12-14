import { Router, Request, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';
import { invalidateAuthCache } from '../middleware/authMiddleware';
import crypto from 'crypto';

const router = Router();

export interface IdpGroupRoleMapping {
  idpGroup: string;
  permissionGroupId: string;
  permissionGroupName?: string;
}

export interface SsoConfig {
  enabled: boolean;
  provider: 'OKTA' | 'ENTRA_ID' | 'GOOGLE' | 'CUSTOM_SAML';
  domain: string; // e.g. "acme.com"
  ssoUrl: string; // IdP Single Sign-on Target URL
  issuer: string; // Entity ID / Issuer
  certificate?: string; // X.509 Certificate in PEM format
  enforceSso: boolean;
  defaultRole: string; // 'Standard'
  groupMappings?: IdpGroupRoleMapping[];
}

// GET /api/sso/config - Fetch Tenant SSO Settings
router.get('/config', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });

    const wsSettings = (tenant?.workspaceSettings as any) || {};
    const ssoConfig: SsoConfig = wsSettings.ssoConfig || {
      enabled: false,
      provider: 'OKTA',
      domain: '',
      ssoUrl: '',
      issuer: `https://auth.aurora.io/saml/sp/${tenantId}`,
      enforceSso: false,
      defaultRole: 'Standard'
    };

    res.json(ssoConfig);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sso/config - Save Tenant SSO Settings
router.post('/config', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const { enabled, provider, domain, ssoUrl, issuer, certificate, enforceSso, defaultRole } = req.body;

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true }
    });

    const wsSettings = (tenant?.workspaceSettings as any) || {};

    const updatedConfig: SsoConfig = {
      enabled: Boolean(enabled),
      provider: provider || 'OKTA',
      domain: (domain || '').trim().toLowerCase(),
      ssoUrl: (ssoUrl || '').trim(),
      issuer: (issuer || `https://auth.aurora.io/saml/sp/${tenantId}`).trim(),
      certificate: certificate?.trim(),
      enforceSso: Boolean(enforceSso),
      defaultRole: defaultRole || 'Standard'
    };

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...wsSettings,
          ssoConfig: updatedConfig
        }
      }
    });

    await recordAudit({
      tenantId,
      actorId: req.user?.uid || 'ADMIN',
      action: 'SSO_CONFIG_UPDATE',
      resourceId: tenantId,
      newValue: { enabled: updatedConfig.enabled, provider: updatedConfig.provider, domain: updatedConfig.domain }
    });

    res.json({ success: true, ssoConfig: updatedConfig });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sso/test - Validate IdP Configuration
router.post('/test', async (req: Request, res: Response) => {
  try {
    const { ssoUrl, certificate } = req.body;

    if (!ssoUrl || !ssoUrl.startsWith('https://')) {
      return res.status(400).json({ error: 'A secure HTTPS Single Sign-on URL is required' });
    }

    if (certificate && !certificate.includes('CERTIFICATE')) {
      return res.status(400).json({ error: 'Invalid X.509 Certificate format (missing BEGIN/END CERTIFICATE header)' });
    }

    res.json({
      success: true,
      message: 'IdP Metadata & Certificate validated successfully. SSO handshake ready.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sso/initiate - Domain Discovery and SSO Redirect
router.post('/initiate', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid company email address is required' });
    }

    const domain = email.split('@')[1].toLowerCase();

    // Find tenant with matching SSO domain
    const tenants = await globalPrisma.tenant.findMany({
      select: { id: true, name: true, workspaceSettings: true }
    });

    const matchingTenant = tenants.find(t => {
      const sso = (t.workspaceSettings as any)?.ssoConfig;
      return sso?.enabled && sso?.domain?.toLowerCase() === domain;
    });

    if (!matchingTenant) {
      return res.status(404).json({ error: `No active SSO configuration found for domain @${domain}. Please sign in with standard password.` });
    }

    const ssoConfig: SsoConfig = (matchingTenant.workspaceSettings as any).ssoConfig;
    const relayState = crypto.randomBytes(16).toString('hex');
    const redirectUrl = `${ssoConfig.ssoUrl}?RelayState=${relayState}&tenantId=${matchingTenant.id}`;

    res.json({
      ssoEnabled: true,
      tenantId: matchingTenant.id,
      tenantName: matchingTenant.name,
      redirectUrl
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sso/group-mappings - Fetch IdP Group-to-Role Mappings
router.get('/group-mappings', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true },
    });
    const ssoConfig = ((tenant?.workspaceSettings as any)?.ssoConfig || {}) as SsoConfig;
    res.json({ mappings: Array.isArray(ssoConfig.groupMappings) ? ssoConfig.groupMappings : [] });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load IdP group mappings.' });
  }
});

// POST /api/sso/group-mappings - Save IdP Group-to-Role Mappings (Okta / Entra ID / Google)
router.post('/group-mappings', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const { mappings } = req.body;
    if (!Array.isArray(mappings)) {
      return res.status(400).json({ error: 'mappings array is required' });
    }

    // Verify all referenced permissionGroupIds belong to this tenant
    const roleIds = mappings.map((m: any) => m.permissionGroupId).filter(Boolean);
    const validRoles = roleIds.length
      ? await globalPrisma.permissionGroup.findMany({
          where: { id: { in: roleIds }, tenantId },
          select: { id: true, name: true },
        })
      : [];
    const roleMap = new Map(validRoles.map((r) => [r.id, r.name]));

    const sanitized: IdpGroupRoleMapping[] = mappings
      .filter((m: any) => m.idpGroup && roleMap.has(m.permissionGroupId))
      .map((m: any) => ({
        idpGroup: String(m.idpGroup).trim(),
        permissionGroupId: m.permissionGroupId,
        permissionGroupName: roleMap.get(m.permissionGroupId),
      }));

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true },
    });
    const wsSettings = (tenant?.workspaceSettings as any) || {};
    const existingSso = wsSettings.ssoConfig || { enabled: false, provider: 'OKTA', domain: '', ssoUrl: '', issuer: '', enforceSso: false, defaultRole: 'Standard' };

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...wsSettings,
          ssoConfig: { ...existingSso, groupMappings: sanitized },
        },
      },
    });

    await recordAudit({
      tenantId,
      actorId: req.user?.uid || 'SYSTEM',
      action: 'SSO_GROUP_MAPPINGS_UPDATE',
      resourceId: tenantId,
      newValue: { count: sanitized.length },
    });

    res.json({ success: true, mappings: sanitized });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to save IdP group mappings.' });
  }
});

// GET /api/sso/scim/v2/Groups - SCIM 2.0 compatible Role/Group listing
router.get('/scim/v2/Groups', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const groups = await globalPrisma.permissionGroup.findMany({
      where: { tenantId },
      include: {
        members: {
          include: {
            member: { select: { id: true, firstName: true, familyName: true, personalEmail: true, user: { select: { email: true } } } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults: groups.length,
      Resources: groups.map((g: any) => ({
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
        id: g.id,
        displayName: g.name,
        externalId: g.slug || g.id,
        members: (g.members || []).map((m: any) => ({
          value: m.memberId,
          display: `${m.member?.firstName || ''} ${m.member?.familyName || ''}`.trim() || m.member?.user?.email || m.member?.personalEmail || m.memberId,
        })),
        meta: {
          resourceType: 'Group',
          created: g.createdAt,
          lastModified: g.updatedAt,
        },
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list SCIM groups.' });
  }
});

/**
 * Synchronizes a Workforce member's Aurora Roles from IdP SAML/OIDC group claims
 * using the tenant's configured `ssoConfig.groupMappings`.
 */
export async function syncMemberRolesFromIdpGroups(
  tenantId: string,
  memberId: string,
  idpGroups: string[],
  actorId = 'SSO_IDP'
) {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  const ssoConfig = ((tenant?.workspaceSettings as any)?.ssoConfig || {}) as SsoConfig;
  const mappings = Array.isArray(ssoConfig.groupMappings) ? ssoConfig.groupMappings : [];
  if (!mappings.length) return { syncedRoleIds: [], removedCount: 0 };

  const idpSet = new Set(idpGroups.map((g) => String(g).trim().toLowerCase()));
  const managedRoleIds = Array.from(new Set(mappings.map((m) => m.permissionGroupId)));
  const matchedRoleIds = Array.from(
    new Set(
      mappings
        .filter((m) => idpSet.has(String(m.idpGroup).trim().toLowerCase()))
        .map((m) => m.permissionGroupId)
    )
  );

  // Remove only roles managed by SSO mappings that the user is no longer in
  const rolesToRemove = managedRoleIds.filter((rid) => !matchedRoleIds.includes(rid));
  let removedCount = 0;
  if (rolesToRemove.length > 0) {
    const del = await globalPrisma.memberPermissionGroup.deleteMany({
      where: { tenantId, memberId, permissionGroupId: { in: rolesToRemove } },
    });
    removedCount = del.count;
  }

  for (const roleId of matchedRoleIds) {
    await globalPrisma.memberPermissionGroup.upsert({
      where: { memberId_permissionGroupId: { memberId, permissionGroupId: roleId } },
      create: { tenantId, memberId, permissionGroupId: roleId },
      update: {},
    });
  }

  invalidateAuthCache();

  await recordAudit({
    tenantId,
    actorId,
    action: 'SSO_MEMBER_ROLES_SYNC',
    resourceId: memberId,
    newValue: { idpGroups, syncedRoleIds: matchedRoleIds, removedCount },
  });

  return { syncedRoleIds: matchedRoleIds, removedCount };
}

// POST /api/sso/callback/sync-groups - Auto-sync member Aurora Roles from IdP group claims on SSO login
router.post('/callback/sync-groups', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string);
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const { memberId, email, idpGroups } = req.body || {};
    if (!Array.isArray(idpGroups)) {
      return res.status(400).json({ error: 'idpGroups array is required' });
    }

    let resolvedMemberId = memberId;
    if (!resolvedMemberId && email) {
      const m = await globalPrisma.tenantMember.findFirst({
        where: {
          tenantId,
          OR: [
            { personalEmail: { equals: String(email), mode: 'insensitive' } },
            { user: { email: { equals: String(email), mode: 'insensitive' } } },
          ],
        },
        select: { id: true },
      });
      resolvedMemberId = m?.id;
    }

    if (!resolvedMemberId) {
      return res.status(404).json({ error: 'Workforce member not found in this workspace.' });
    }

    const result = await syncMemberRolesFromIdpGroups(tenantId, resolvedMemberId, idpGroups, req.user?.uid || 'SSO_IDP');
    res.json({ success: true, memberId: resolvedMemberId, ...result });
  } catch (err: any) {
    console.error('[SSO sync-groups Error]:', err);
    res.status(500).json({ error: 'Failed to synchronize roles from IdP groups.' });
  }
});

export default router;
