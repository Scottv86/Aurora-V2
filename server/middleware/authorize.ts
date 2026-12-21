import { Response, NextFunction } from 'express';
import { TenantRequest } from './tenantMiddleware';
import { resolveCapabilities } from '../lib/permissions';

/**
 * Authorization Middleware Factory
 * Checks if the current TenantMember has the required capability.
 * SuperAdmins bypass all checks.
 * 
 * @param capability The string identifying the required permission (e.g., 'manage:staff')
 */
export const authorize = (capability: string) => {
  return async (req: TenantRequest, res: Response, next: NextFunction) => {
    try {
      const { user, db, tenantId } = req;

      if (!user) {
        return res.status(401).json({ error: 'Unauthenticated' });
      }

      // 1. SuperAdmin Bypass
      if (user.isSuperAdmin) {
        return next();
      }

      // 1.5 Scoped Developer API Key Authorization
      if (user.isApiKey) {
        const scopes = new Set(user.apiKeyScopes || []);
        const [category] = capability.split(':');
        const allowed =
          scopes.has('*') ||
          scopes.has('*:*') ||
          scopes.has(capability) ||
          scopes.has(`${category}:*`) ||
          (capability === 'manage:settings' &&
            (scopes.has('write:workflows') ||
              scopes.has('execute:workflows') ||
              scopes.has('write:automations') ||
              scopes.has('execute:automations') ||
              scopes.has('write:queues') ||
              scopes.has('execute:queues') ||
              scopes.has('write:menus') ||
              scopes.has('write:reports') ||
              scopes.has('execute:reports'))) ||
          (capability === 'view:settings' && (scopes.has('read:reports') || scopes.has('write:reports') || scopes.has('execute:reports') || scopes.has('read:menus') || scopes.has('write:menus'))) ||
          (capability === 'manage:reports' && (scopes.has('write:reports') || scopes.has('manage:settings'))) ||
          (capability === 'manage:pages' && (scopes.has('write:pages') || scopes.has('write:modules') || scopes.has('manage:settings'))) ||
          (capability === 'manage:modules' && (scopes.has('write:modules') || scopes.has('write:pages') || scopes.has('manage:settings'))) ||
          (capability === 'manage:sites' && (scopes.has('write:sites') || scopes.has('publish:sites') || scopes.has('manage:settings'))) ||
          (capability === 'manage:content' && (scopes.has('write:content') || scopes.has('manage:settings'))) ||
          (capability === 'view:content' && (scopes.has('read:content') || scopes.has('write:content') || scopes.has('execute:content') || scopes.has('manage:settings')));
        if (!allowed) {
          return res.status(403).json({
            error: `Forbidden: API key missing required scope [${capability}]`,
            required: capability
          });
        }
        return next();
      }

      if (!db || !tenantId) {
        return res.status(500).json({ error: 'Tenant context missing for authorization' });
      }

      // 2. Fetch the current member's capabilities
      // We look up the TenantMember for this user within this tenant
      const member = await db.tenantMember.findFirst({
        where: { 
          userId: user.uid,
          tenantId: tenantId
        },
        include: {
          permissionGroups: true
        }
      });

      if (!member) {
        return res.status(403).json({ error: 'Forbidden: No member record found for this workspace' });
      }

      // 2.5 License Type Check for Settings Side (Prioritized over role bypass)
      const isSettingsCapability = capability.startsWith('manage:') || 
                                   capability.startsWith('view:settings') || 
                                   capability.startsWith('view:audit_logs');
      
      if (isSettingsCapability && member.licenceType !== 'Developer') {
        return res.status(403).json({ 
          error: 'Forbidden: This action requires a Developer license seat.',
          requiredLicense: 'Developer',
          currentLicense: member.licenceType
        });
      }

      // 2.6 Tenant Admin Bypass (Now only applies if license check passed or is irrelevant)
      if (member.roleId === 'admin') {
        return next();
      }

      // 3. Flatten capabilities (enforcing ACTIVE roles and JIT expiration)
      const groupIds = member.permissionGroups.map(pg => pg.permissionGroupId);
      const capabilities = await resolveCapabilities(groupIds, tenantId, { memberId: member.id });
      const allCapabilities = new Set(capabilities);

      // 4. Check for presence of required capability
      // Support both verb wildcards ('manage:*') and resource/category wildcards ('staff:*', 'platform:*', 'teams:*', 'data:*')
      const [verb, resource] = capability.split(':');
      const RESOURCE_TO_CATEGORY: Record<string, string> = {
        staff: 'staff',
        contacts: 'staff',
        payroll: 'staff',
        teams: 'teams',
        positions: 'teams',
        org: 'teams',
        settings: 'platform',
        billing: 'platform',
        audit_logs: 'platform',
        security: 'platform',
        pages: 'platform',
        reports: 'platform',
        sites: 'platform',
        content: 'platform',
        modules: 'data',
        records: 'data',
        workflows: 'data',
      };
      const resourceCategory = resource ? RESOURCE_TO_CATEGORY[resource] : undefined;
      const hasDirectCap = allCapabilities.has(capability);
      const hasWildcardCap =
        allCapabilities.has('*:*') ||
        (verb ? allCapabilities.has(`${verb}:*`) : false) ||
        (resource ? allCapabilities.has(`${resource}:*`) : false) ||
        (resourceCategory ? allCapabilities.has(`${resourceCategory}:*`) : false);

      if (!hasDirectCap && !hasWildcardCap) {
        return res.status(403).json({ 
          error: `Forbidden: Missing required capability [${capability}]`,
          required: capability,
          userGroupCount: member.permissionGroups.length
        });
      }

      // 5. Success
      next();
    } catch (err: any) {
      console.error('[Authorize Middleware Error]:', err);
      res.status(500).json({ error: 'Internal authorization error' });
    }
  };
};

/**
 * Enforces an explicit scope for Developer API Key requests while allowing
 * authenticated interactive user sessions to pass through (governed by RBAC).
 */
export const requireApiScope = (scope: string) => {
  return (req: TenantRequest, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthenticated' });
    if (!user.isApiKey) return next();

    const scopes = new Set(user.apiKeyScopes || []);
    const [action] = scope.split(':');
    if (scopes.has('*') || scopes.has('*:*') || scopes.has(scope) || scopes.has(`${action}:*`)) {
      return next();
    }
    return res.status(403).json({
      error: `Forbidden: API key missing required scope [${scope}]`,
      requiredScope: scope
    });
  };
};
