import { globalPrisma } from '../lib/prisma';

const DANGEROUS_PROTOCOL_RE = /^\s*(javascript|data|vbscript)\s*:/i;

const slugify = (val: string) =>
  String(val || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function sanitizeMenuUrl(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (DANGEROUS_PROTOCOL_RE.test(trimmed)) {
    throw new Error(`Unsafe URL protocol rejected in menu item: "${trimmed.slice(0, 40)}"`);
  }
  return trimmed;
}

export function validateAndNormalizeMenuItem(raw: any, depth = 0): any {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Menu item must be an object');
  }
  if (depth > 4) {
    throw new Error('Menu nesting exceeds maximum supported depth (4 levels)');
  }

  const id = String(raw.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`).trim();
  const label = String(raw.label ?? '').trim() || 'Untitled Item';
  const iconName = String(raw.iconName || 'Circle').trim();
  const to = sanitizeMenuUrl(raw.to);

  const normalized: Record<string, any> = {
    ...raw,
    id,
    label,
    iconName,
    isVisible: raw.isVisible !== false,
  };

  if (to !== undefined) {
    normalized.to = to;
  }

  if (raw.openInNewTab !== undefined) {
    normalized.openInNewTab = Boolean(raw.openInNewTab);
  }

  if (raw.badge !== undefined) {
    const b = String(raw.badge).trim();
    normalized.badge = b ? b.slice(0, 24) : undefined;
  }

  if (Array.isArray(raw.visibleToRoles)) {
    normalized.visibleToRoles = raw.visibleToRoles
      .map((r: any) => String(r || '').trim())
      .filter(Boolean);
  }

  if (Array.isArray(raw.children)) {
    normalized.children = raw.children.map((child: any) =>
      validateAndNormalizeMenuItem(child, depth + 1)
    );
  }

  return normalized;
}

export function validateAndNormalizeMenuSections(rawSections: any): any[] {
  if (!Array.isArray(rawSections)) {
    throw new Error('Menu sections must be an array');
  }
  if (rawSections.length > 50) {
    throw new Error('Menu cannot contain more than 50 sections');
  }

  return rawSections.map((sec, idx) => {
    if (!sec || typeof sec !== 'object') {
      throw new Error(`Menu section at index ${idx} must be an object`);
    }
    const items = Array.isArray(sec.items) ? sec.items : [];
    if (items.length > 100) {
      throw new Error(`Menu section "${sec.title || idx}" exceeds maximum of 100 items`);
    }
    const normalizedSection: Record<string, any> = {
      ...sec,
      id: String(sec.id || `section-${Date.now()}-${idx}`).trim(),
      title: String(sec.title ?? 'Navigation').trim() || 'Navigation',
      items: items.map((it: any) => validateAndNormalizeMenuItem(it, 0)),
    };
    if (Array.isArray(sec.visibleToRoles)) {
      normalizedSection.visibleToRoles = sec.visibleToRoles
        .map((r: any) => String(r || '').trim())
        .filter(Boolean);
    }
    return normalizedSection;
  });
}

export function validateScopeMenuPayload(raw: any): {
  title?: string;
  name?: string;
  description?: string;
  iconName?: string;
  color?: string;
  visibleToRoles?: string[];
  layoutStyle?: 'sidebar' | 'slim' | 'top';
  sections: any[];
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Menu scope payload must be an object');
  }
  const sections = validateAndNormalizeMenuSections(raw.sections ?? []);
  const result: any = { sections };
  if (raw.title !== undefined && raw.title !== null) {
    result.title = String(raw.title).trim().slice(0, 120);
  }
  if (raw.name !== undefined && raw.name !== null) {
    result.name = String(raw.name).trim().slice(0, 120);
  }
  if (raw.description !== undefined && raw.description !== null) {
    result.description = String(raw.description).trim().slice(0, 300);
  }
  if (raw.iconName !== undefined && raw.iconName !== null) {
    result.iconName = String(raw.iconName).trim().slice(0, 60);
  }
  if (raw.color !== undefined && raw.color !== null) {
    result.color = String(raw.color).trim().slice(0, 40);
  }
  if (Array.isArray(raw.visibleToRoles)) {
    result.visibleToRoles = raw.visibleToRoles.map((r: any) => String(r || '').trim()).filter(Boolean);
  }
  if (['sidebar', 'slim', 'top'].includes(raw.layoutStyle)) {
    result.layoutStyle = raw.layoutStyle;
  }
  return result;
}

/**
 * Validates a full tenant menuConfig payload while preserving existing top-level keys
 * such as `solutionMenus` that may not be present in older client payloads.
 */
export function validateAndMergeTenantMenuConfig(
  incoming: any,
  existingTenantMenuConfig: any
): Record<string, any> {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    throw new Error('Menu configuration must be a JSON object');
  }

  const existingObj =
    existingTenantMenuConfig &&
    typeof existingTenantMenuConfig === 'object' &&
    !Array.isArray(existingTenantMenuConfig)
      ? (existingTenantMenuConfig as Record<string, any>)
      : {};

  // Legacy flat format `{ sections: [...] }`
  if (
    Array.isArray(incoming.sections) &&
    !incoming.default &&
    !incoming.roles &&
    !incoming.teams &&
    !incoming.positions &&
    !incoming.users
  ) {
    return {
      ...existingObj,
      default: {
        ...(existingObj.default || {}),
        title: incoming.title || existingObj.default?.title || 'Workspace Navigation',
        sections: validateAndNormalizeMenuSections(incoming.sections),
      },
      roles: existingObj.roles || {},
      teams: existingObj.teams || {},
      positions: existingObj.positions || {},
      users: existingObj.users || {},
      ...(existingObj.solutionMenus ? { solutionMenus: existingObj.solutionMenus } : {}),
    };
  }

  const normalizeScopeMap = (map: any): Record<string, any> => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
    const out: Record<string, any> = {};
    for (const [key, value] of Object.entries(map)) {
      if (!key || !value || typeof value !== 'object') continue;
      out[key] = validateScopeMenuPayload(value);
    }
    return out;
  };

  const merged: Record<string, any> = {
    ...existingObj,
    default: incoming.default
      ? validateScopeMenuPayload(incoming.default)
      : existingObj.default || { sections: [] },
    roles: incoming.roles !== undefined ? normalizeScopeMap(incoming.roles) : existingObj.roles || {},
    teams: incoming.teams !== undefined ? normalizeScopeMap(incoming.teams) : existingObj.teams || {},
    positions:
      incoming.positions !== undefined
        ? normalizeScopeMap(incoming.positions)
        : existingObj.positions || {},
    users: incoming.users !== undefined ? normalizeScopeMap(incoming.users) : existingObj.users || {},
    apps: incoming.apps !== undefined ? normalizeScopeMap(incoming.apps) : existingObj.apps || {},
  };

  // Preserve solutionMenus unless explicitly replaced with an array
  if (Array.isArray(incoming.solutionMenus)) {
    merged.solutionMenus = incoming.solutionMenus;
  } else if (Array.isArray(existingObj.solutionMenus)) {
    merged.solutionMenus = existingObj.solutionMenus;
  }

  return merged;
}

export function isValidMenuStructure(cfg: any): boolean {
  return Boolean(cfg && typeof cfg === 'object' && Array.isArray(cfg.sections));
}

function matchesAnyRole(
  visibleToRoles: string[] | undefined,
  userRoleTokens: Set<string>,
  isAdmin: boolean
): boolean {
  if (!Array.isArray(visibleToRoles) || visibleToRoles.length === 0) return true;
  if (isAdmin) return true;
  return visibleToRoles.some((r) => userRoleTokens.has(String(r).toLowerCase()));
}

function filterItemsByRole(
  items: any[],
  userRoleTokens: Set<string>,
  isAdmin: boolean
): any[] {
  const out: any[] = [];
  for (const item of items) {
    if (!matchesAnyRole(item?.visibleToRoles, userRoleTokens, isAdmin)) continue;
    if (Array.isArray(item.children) && item.children.length > 0) {
      out.push({
        ...item,
        children: filterItemsByRole(item.children, userRoleTokens, isAdmin),
      });
    } else {
      out.push(item);
    }
  }
  return out;
}

/**
 * Resolves the effective menu for a user with full precedence:
 * 1. User personal customization (TenantMember.menuConfig)
 * 2. Specific User override (tenant.menuConfig.users[memberId])
 * 3. Team override (tenant.menuConfig.teams[teamId])
 * 4. Position override (tenant.menuConfig.positions[positionId])
 * 5. Permission Group override (tenant.menuConfig.roles[groupId] or roles[groupName])
 * 6. System Role / Licence override (tenant.menuConfig.roles[roleId] / roles[licenceType], case-insensitive)
 * 7. Tenant Default (tenant.menuConfig.default)
 *
 * Also applies per-section and per-item `visibleToRoles` filtering.
 */
export function resolveEffectiveMenuForUser(params: {
  tenantMenuConfig: any;
  memberMenuConfig?: any;
  memberId?: string | null;
  teamId?: string | null;
  positionId?: string | null;
  roleId?: string | null;
  licenceType?: string | null;
  permissionGroupIds?: string[];
  permissionGroupNames?: string[];
  isAdmin?: boolean;
  appId?: string | null;
}): {
  menuConfig: any;
  matchedScope: { type: string; id: string };
} {
  const {
    tenantMenuConfig,
    memberMenuConfig,
    memberId,
    teamId,
    positionId,
    roleId,
    licenceType,
    permissionGroupIds = [],
    permissionGroupNames = [],
    isAdmin = false,
    appId = null,
  } = params;

  const userRoleTokens = new Set<string>(
    [
      roleId,
      licenceType,
      ...permissionGroupIds,
      ...permissionGroupNames,
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase())
  );

  let resolved: any = null;
  let matchedScope = { type: 'default', id: '' };

  // App Profile switcher takes priority when explicitly selected and permitted
  if (
    appId &&
    tenantMenuConfig &&
    typeof tenantMenuConfig === 'object' &&
    isValidMenuStructure((tenantMenuConfig as any).apps?.[appId])
  ) {
    const appProfile = (tenantMenuConfig as any).apps[appId];
    if (matchesAnyRole(appProfile.visibleToRoles, userRoleTokens, isAdmin)) {
      resolved = appProfile;
      matchedScope = { type: 'app', id: appId };
    }
  }

  if (!resolved && isValidMenuStructure(memberMenuConfig)) {
    resolved = memberMenuConfig;
    matchedScope = { type: 'personal', id: memberId || '' };
  } else if (!resolved && tenantMenuConfig && typeof tenantMenuConfig === 'object' && !Array.isArray(tenantMenuConfig)) {
    const tConfig = tenantMenuConfig as any;
    const hasScopes =
      tConfig.default || tConfig.roles || tConfig.teams || tConfig.positions || tConfig.users;

    if (hasScopes) {
      const rolesMap: Record<string, any> = tConfig.roles || {};
      const findRoleKey = (candidates: Array<string | null | undefined>): string | null => {
        const lowerEntries = Object.keys(rolesMap).map((k) => ({ raw: k, lower: k.toLowerCase() }));
        for (const cand of candidates) {
          if (!cand) continue;
          const exact = rolesMap[cand];
          if (isValidMenuStructure(exact)) return cand;
          const ci = lowerEntries.find((e) => e.lower === String(cand).toLowerCase());
          if (ci && isValidMenuStructure(rolesMap[ci.raw])) return ci.raw;
        }
        return null;
      };

      if (memberId && isValidMenuStructure(tConfig.users?.[memberId])) {
        resolved = tConfig.users[memberId];
        matchedScope = { type: 'user', id: memberId };
      } else if (teamId && isValidMenuStructure(tConfig.teams?.[teamId])) {
        resolved = tConfig.teams[teamId];
        matchedScope = { type: 'team', id: teamId };
      } else if (positionId && isValidMenuStructure(tConfig.positions?.[positionId])) {
        resolved = tConfig.positions[positionId];
        matchedScope = { type: 'position', id: positionId };
      } else {
        const matchedRoleKey = findRoleKey([
          ...permissionGroupIds,
          ...permissionGroupNames,
          roleId,
          licenceType,
        ]);
        if (matchedRoleKey) {
          resolved = rolesMap[matchedRoleKey];
          matchedScope = { type: 'role', id: matchedRoleKey };
        } else if (isValidMenuStructure(tConfig.default)) {
          resolved = tConfig.default;
          matchedScope = { type: 'default', id: '' };
        }
      }
    } else if (isValidMenuStructure(tConfig)) {
      resolved = tConfig;
      matchedScope = { type: 'default', id: '' };
    }
  }

  if (!resolved || !Array.isArray(resolved.sections)) {
    return { menuConfig: resolved, matchedScope };
  }

  const filteredSections = resolved.sections
    .filter((sec: any) => matchesAnyRole(sec?.visibleToRoles, userRoleTokens, isAdmin))
    .map((sec: any) => ({
      ...sec,
      items: filterItemsByRole(Array.isArray(sec.items) ? sec.items : [], userRoleTokens, isAdmin),
    }));

  return {
    menuConfig: { ...resolved, sections: filteredSections },
    matchedScope,
  };
}

export interface MenuHealthIssue {
  scopeType: string;
  scopeId: string;
  sectionId: string;
  sectionTitle: string;
  itemId: string;
  label: string;
  to: string;
  assetType: 'module' | 'page' | 'queue' | 'report' | 'site' | 'search' | 'url';
  reason: string;
}

export async function auditMenuHealth(tenantId: string, tenantMenuConfig: any) {
  const [modules, queues, reports, sites, searches] = await Promise.all([
    globalPrisma.module.findMany({
      where: { tenantId },
      select: { id: true, name: true, type: true, enabled: true },
    }).catch(() => []),
    globalPrisma.workQueue.findMany({
      where: { tenantId },
      select: { id: true, name: true, slug: true },
    }).catch(() => []),
    globalPrisma.report.findMany({
      where: { tenantId },
      select: { id: true, name: true },
    }).catch(() => []),
    globalPrisma.site.findMany({
      where: { tenantId },
      select: { id: true, name: true, domain: true, status: true },
    }).catch(() => []),
    globalPrisma.savedQuery.findMany({
      where: { tenantId },
      select: { id: true, name: true },
    }).catch(() => []),
  ]);

  const moduleIds = new Set<string>();
  const moduleSlugs = new Set<string>();
  const pageIds = new Set<string>();
  const pageSlugs = new Set<string>();
  for (const m of modules as any[]) {
    if (m.type === 'PAGE') {
      pageIds.add(m.id);
      pageSlugs.add(slugify(m.name));
    } else {
      moduleIds.add(m.id);
      moduleSlugs.add(slugify(m.name));
    }
  }
  const queueKeys = new Set<string>();
  for (const q of queues as any[]) {
    queueKeys.add(q.id);
    if (q.slug) queueKeys.add(q.slug);
    queueKeys.add(slugify(q.name));
  }
  const reportIds = new Set<string>((reports as any[]).map((r) => r.id));
  const siteKeys = new Set<string>();
  for (const s of sites as any[]) {
    siteKeys.add(s.id);
    if (s.domain) siteKeys.add(s.domain);
  }
  const searchIds = new Set<string>((searches as any[]).map((s) => s.id));

  const issues: MenuHealthIssue[] = [];
  let totalItems = 0;

  const inspectItem = (scopeType: string, scopeId: string, sec: any, item: any) => {
    if (!item || item.isSubtitle) return;
    totalItems++;
    const to = String(item.to || '').trim();

    if (to) {
      if (DANGEROUS_PROTOCOL_RE.test(to)) {
        issues.push({
          scopeType,
          scopeId,
          sectionId: sec.id,
          sectionTitle: sec.title,
          itemId: item.id,
          label: item.label,
          to,
          assetType: 'url',
          reason: 'Unsafe URL protocol detected',
        });
      } else if (to.startsWith('/workspace/pages/')) {
        const seg = to.replace('/workspace/pages/', '').split('?')[0];
        if (seg && !pageIds.has(seg) && !pageSlugs.has(seg)) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'page',
            reason: `Linked Workspace Page "${seg}" no longer exists`,
          });
        }
      } else if (to.startsWith('/workspace/modules/')) {
        const [pathPart, queryPart] = to.split('?');
        const seg = pathPart.replace('/workspace/modules/', '').split('/')[0];
        if (seg && !moduleIds.has(seg) && !moduleSlugs.has(seg)) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'module',
            reason: `Linked Module "${seg}" no longer exists`,
          });
        }
        if (queryPart && queryPart.includes('queueId=')) {
          const qParam = new URLSearchParams(queryPart).get('queueId');
          if (qParam && !queueKeys.has(qParam) && !item.queueConfig) {
            issues.push({
              scopeType,
              scopeId,
              sectionId: sec.id,
              sectionTitle: sec.title,
              itemId: item.id,
              label: item.label,
              to,
              assetType: 'queue',
              reason: `Linked Queue "${qParam}" was not found in Queue library`,
            });
          }
        }
      } else if (to.startsWith('/workspace/queues/')) {
        const seg = to.replace('/workspace/queues/', '').split('?')[0];
        if (seg && !queueKeys.has(seg) && !item.queueConfig) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'queue',
            reason: `Linked Queue "${seg}" no longer exists`,
          });
        }
      } else if (to.startsWith('/workspace/searches/')) {
        const seg = to.replace('/workspace/searches/', '').split('?')[0];
        if (seg && !searchIds.has(seg)) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'search',
            reason: `Linked Saved Search "${seg}" no longer exists`,
          });
        }
      } else if (to.startsWith('/public/portal/')) {
        const seg = to.replace('/public/portal/', '').split('?')[0];
        if (seg && !siteKeys.has(seg)) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'site',
            reason: `Linked Site / Portal "${seg}" no longer exists`,
          });
        }
      } else if (to.includes('reportId=')) {
        const rId = new URLSearchParams(to.split('?')[1] || '').get('reportId');
        if (rId && !reportIds.has(rId)) {
          issues.push({
            scopeType,
            scopeId,
            sectionId: sec.id,
            sectionTitle: sec.title,
            itemId: item.id,
            label: item.label,
            to,
            assetType: 'report',
            reason: `Linked Report "${rId}" no longer exists`,
          });
        }
      }
    }

    if (Array.isArray(item.children)) {
      for (const child of item.children) {
        inspectItem(scopeType, scopeId, sec, child);
      }
    }
  };

  const inspectSections = (scopeType: string, scopeId: string, sections: any[]) => {
    if (!Array.isArray(sections)) return;
    for (const sec of sections) {
      for (const item of sec.items || []) {
        inspectItem(scopeType, scopeId, sec, item);
      }
    }
  };

  const cfg = (tenantMenuConfig && typeof tenantMenuConfig === 'object' ? tenantMenuConfig : {}) as any;
  if (cfg.default?.sections) {
    inspectSections('default', '', cfg.default.sections);
  } else if (Array.isArray(cfg.sections)) {
    inspectSections('default', '', cfg.sections);
  }
  for (const [roleId, sc] of Object.entries(cfg.roles || {})) {
    inspectSections('role', roleId, (sc as any)?.sections || []);
  }
  for (const [teamId, sc] of Object.entries(cfg.teams || {})) {
    inspectSections('team', teamId, (sc as any)?.sections || []);
  }
  for (const [posId, sc] of Object.entries(cfg.positions || {})) {
    inspectSections('position', posId, (sc as any)?.sections || []);
  }
  for (const [userId, sc] of Object.entries(cfg.users || {})) {
    inspectSections('user', userId, (sc as any)?.sections || []);
  }
  for (const [appKey, sc] of Object.entries(cfg.apps || {})) {
    inspectSections('app', appKey, (sc as any)?.sections || []);
  }

  return {
    totalItems,
    brokenCount: issues.length,
    healthyCount: Math.max(0, totalItems - issues.length),
    issues,
  };
}
