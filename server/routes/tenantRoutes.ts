import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/authMiddleware';
import { globalPrisma } from '../lib/prisma';
import { validateAndMergeTenantMenuConfig } from '../services/menuValidationService';

const router = Router();

/**
 * PATCH /api/tenants/:id/config
 * Saves the navigation_manifest for a specific tenant.
 */
router.patch('/:id/config', authenticate, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { navigation_manifest } = req.body;
  const { uid, isSuperAdmin, tenantIds } = req.user!;

  // Security: Ensure user has access to this tenant or is superadmin
  if (!isSuperAdmin && !tenantIds.includes(id)) {
    return res.status(403).json({ error: 'Access denied to this tenant configuration' });
  }

  // RBAC: Non-superadmins must have Admin role or Developer license
  if (!isSuperAdmin) {
    const membership = await globalPrisma.tenantMember.findUnique({
      where: { userId_tenantId: { userId: uid, tenantId: id } }
    });
    const roleLower = String(membership?.roleId || '').toLowerCase();
    const canUpdate =
      membership?.licenceType === 'Developer' ||
      ['admin', 'tenant_admin', 'owner', 'superadmin'].includes(roleLower);
    if (!canUpdate) {
      return res.status(403).json({ error: 'An Admin role or Developer license seat is required to update tenant configuration.' });
    }
  }

  try {
    const existingTenant = await globalPrisma.tenant.findUnique({
      where: { id },
      select: { menuConfig: true }
    });
    let mergedMenu: Record<string, any>;
    try {
      mergedMenu = validateAndMergeTenantMenuConfig(navigation_manifest, existingTenant?.menuConfig);
    } catch (validationErr: any) {
      return res.status(400).json({ error: validationErr.message || 'Invalid navigation manifest' });
    }

    await globalPrisma.tenant.update({
      where: { id },
      data: { menuConfig: mergedMenu }
    });

    await globalPrisma.auditLog.create({
      data: {
        tenantId: id,
        actorId: uid,
        action: 'MENU_CONFIG_UPDATED',
        resourceId: `menu:${id}`,
        newValue: { source: 'PATCH /api/tenants/:id/config' },
      },
    }).catch(() => {});

    res.json({ success: true, message: 'Navigation manifest updated' });
  } catch (error) {
    console.error('[TenantAPI] Config update error:', error);
    res.status(500).json({ error: 'Failed to update tenant configuration' });
  }
});

export default router;
