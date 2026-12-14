import { globalPrisma } from './prisma';

export type RowScope = 'ALL' | 'TEAM' | 'OWNED';
export type FieldVisibility = 'editable' | 'readonly' | 'masked' | 'hidden';
export type AIPolicyDecision = 'ALLOW' | 'DENY' | 'INHERIT';

export interface ResolvedModulePolicy {
  access: boolean;
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
  export: boolean;
  rowScope: RowScope;
  fields: Record<string, { visibility: FieldVisibility }>;
}

export interface ResolvedWorkflowPolicy {
  allowedQueueIds: string[];
  allowedWorkflowIds: string[];
  allowedTransitions: Record<string, string[]>;
  allowedConnectorIds?: string[];
  canApprove: boolean;
  maxApprovalAmount: number | null;
}

export interface AssignmentScopeMeta {
  expiresAt?: string | null;
  scopeType?: 'GLOBAL' | 'TEAM' | 'DEPARTMENT' | 'REGION';
  scopeId?: string | null;
  scopeLabel?: string | null;
}

/**
 * Checks whether a member's JIT assignment on a role is currently active (not expired).
 */
export const isRoleAssignmentActiveForMember = (workflowPolicies: any, memberId?: string): boolean => {
  if (!memberId || !workflowPolicies || typeof workflowPolicies !== 'object') return true;
  const meta = workflowPolicies.assignmentPolicies?.[memberId] as AssignmentScopeMeta | undefined;
  if (!meta?.expiresAt) return true;
  const exp = Date.parse(meta.expiresAt);
  if (Number.isNaN(exp)) return true;
  return exp > Date.now();
};

export interface EffectivePolicies {
  capabilities: string[];
  modulePolicies: Record<string, ResolvedModulePolicy>;
  workflowPolicies: ResolvedWorkflowPolicy;
  aiPolicies: Record<string, AIPolicyDecision>;
  hasExplicitModulePolicies: boolean;
}

const ROW_SCOPE_RANK: Record<RowScope, number> = {
  OWNED: 1,
  TEAM: 2,
  ALL: 3,
};

const FIELD_VISIBILITY_RANK: Record<FieldVisibility, number> = {
  hidden: 1,
  masked: 2,
  readonly: 3,
  editable: 4,
};

/**
 * Checks whether setting `candidateParentId` as the parent of `groupId` would form a cycle.
 */
export const hasCircularInheritance = async (
  groupId: string,
  candidateParentId: string | null | undefined,
  tenantId: string
): Promise<boolean> => {
  if (!candidateParentId) return false;
  if (candidateParentId === groupId) return true;

  const visited = new Set<string>([groupId]);
  let currentId: string | null | undefined = candidateParentId;

  while (currentId) {
    if (visited.has(currentId)) return true;
    visited.add(currentId);
    const parent = await globalPrisma.permissionGroup.findFirst({
      where: { id: currentId, tenantId },
      select: { parentGroupId: true },
    });
    currentId = parent?.parentGroupId;
  }

  return false;
};

/**
 * Fetches a single role's full inheritance chain ordered from root ancestor -> target role.
 */
export const fetchInheritanceChain = async (
  roleId: string,
  tenantId: string,
  options?: { includeInactive?: boolean; memberId?: string }
) => {
  const chain: any[] = [];
  const visited = new Set<string>();
  let currentId: string | null | undefined = roleId;
  const includeInactive = Boolean(options?.includeInactive);

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const group = await globalPrisma.permissionGroup.findFirst({
      where: { id: currentId, tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        capabilities: true,
        modulePolicies: true,
        workflowPolicies: true,
        aiPolicies: true,
        parentGroupId: true,
      },
    });
    if (!group) break;
    // If the target (root-most requested) role is DRAFT or ARCHIVED and we're enforcing runtime access, skip the entire chain
    if (!includeInactive && currentId === roleId && group.status && group.status !== 'ACTIVE') {
      return [];
    }
    // Check JIT expiration for the directly assigned role
    if (!includeInactive && currentId === roleId && options?.memberId) {
      if (!isRoleAssignmentActiveForMember(group.workflowPolicies, options.memberId)) {
        return [];
      }
    }
    // Skip inactive parent roles during runtime enforcement
    if (includeInactive || !group.status || group.status === 'ACTIVE') {
      chain.unshift(group); // root ancestor first, child last
    }
    currentId = group.parentGroupId;
  }

  return chain;
};

/**
 * Recursively resolves all capabilities for a set of group IDs,
 * including those inherited from parent groups.
 * Only enforces ACTIVE roles at runtime.
 */
export const resolveCapabilities = async (
  groupIds: string[],
  tenantId: string,
  options?: { includeInactive?: boolean; memberId?: string }
): Promise<string[]> => {
  if (!groupIds.length) return [];

  const includeInactive = Boolean(options?.includeInactive);
  const capabilities = new Set<string>();
  const processedGroups = new Set<string>();
  let groupsToProcess = [...groupIds];
  const directSet = new Set(groupIds);

  while (groupsToProcess.length > 0) {
    const currentBatch = groupsToProcess.filter((id) => !processedGroups.has(id));
    if (currentBatch.length === 0) break;

    const groups = await globalPrisma.permissionGroup.findMany({
      where: {
        id: { in: currentBatch },
        tenantId,
        ...(!includeInactive ? { status: 'ACTIVE' } : {}),
      },
      select: {
        id: true,
        status: true,
        capabilities: true,
        workflowPolicies: true,
        parentGroupId: true,
      },
    });

    groups.forEach((g) => {
      processedGroups.add(g.id);
      if (!includeInactive && directSet.has(g.id) && options?.memberId) {
        if (!isRoleAssignmentActiveForMember(g.workflowPolicies, options.memberId)) {
          return;
        }
      }
      const caps = (g.capabilities as string[]) || [];
      caps.forEach((c) => capabilities.add(c));
      if (g.parentGroupId && !processedGroups.has(g.parentGroupId)) {
        groupsToProcess.push(g.parentGroupId);
      }
    });

    groupsToProcess = groupsToProcess.filter((id) => !processedGroups.has(id));
  }

  return Array.from(capabilities);
};

/**
 * Merges effective capabilities, modulePolicies, workflowPolicies, and aiPolicies
 * across all assigned groups and their parent inheritance chains.
 * Within an inheritance chain: child overrides parent.
 * Across multiple sibling roles assigned to a member: union of grants (most permissive),
 * except explicit AI DENY takes precedence for safety.
 */
export const resolveEffectivePolicies = async (
  groupIds: string[],
  tenantId: string,
  options?: { includeInactive?: boolean; memberId?: string }
): Promise<EffectivePolicies> => {
  const empty: EffectivePolicies = {
    capabilities: [],
    modulePolicies: {},
    workflowPolicies: {
      allowedQueueIds: [],
      allowedWorkflowIds: [],
      allowedTransitions: {},
      allowedConnectorIds: [],
      canApprove: false,
      maxApprovalAmount: null,
    },
    aiPolicies: {},
    hasExplicitModulePolicies: false,
  };

  if (!groupIds.length) return empty;

  const capSet = new Set<string>();
  const mergedModules: Record<string, ResolvedModulePolicy> = {};
  const queueIds = new Set<string>();
  const workflowIds = new Set<string>();
  const connectorIds = new Set<string>();
  const transitionsMap: Record<string, Set<string>> = {};
  let canApprove = false;
  let maxApprovalAmount: number | null = null;
  const mergedAI: Record<string, AIPolicyDecision> = {};
  let hasExplicitModulePolicies = false;

  for (const gid of groupIds) {
    const chain = await fetchInheritanceChain(gid, tenantId, options);
    if (!chain.length) continue;

    // 1. Resolve chain-level overrides (root -> child)
    const chainModules: Record<string, ResolvedModulePolicy> = {};
    const chainAI: Record<string, AIPolicyDecision> = {};

    for (const node of chain) {
      const caps = Array.isArray(node.capabilities) ? (node.capabilities as string[]) : [];
      caps.forEach((c) => capSet.add(c));

      const modPols = (node.modulePolicies && typeof node.modulePolicies === 'object'
        ? node.modulePolicies
        : {}) as Record<string, any>;

      for (const [modId, raw] of Object.entries(modPols)) {
        if (!raw || typeof raw !== 'object') continue;
        hasExplicitModulePolicies = true;
        const prev = chainModules[modId];
        chainModules[modId] = {
          access: raw.access !== undefined ? Boolean(raw.access) : prev?.access ?? true,
          create: raw.create !== undefined ? Boolean(raw.create) : prev?.create ?? false,
          read: raw.read !== undefined ? Boolean(raw.read) : prev?.read ?? true,
          update: raw.update !== undefined ? Boolean(raw.update) : prev?.update ?? false,
          delete: raw.delete !== undefined ? Boolean(raw.delete) : prev?.delete ?? false,
          export: raw.export !== undefined ? Boolean(raw.export) : prev?.export ?? false,
          rowScope: (raw.rowScope as RowScope) || prev?.rowScope || 'ALL',
          fields: {
            ...(prev?.fields || {}),
            ...(raw.fields && typeof raw.fields === 'object' ? raw.fields : {}),
          },
        };
      }

      const wfPol = (node.workflowPolicies && typeof node.workflowPolicies === 'object'
        ? node.workflowPolicies
        : {}) as any;
      if (Array.isArray(wfPol.allowedQueueIds)) {
        wfPol.allowedQueueIds.forEach((q: string) => queueIds.add(q));
      }
      if (Array.isArray(wfPol.allowedWorkflowIds)) {
        wfPol.allowedWorkflowIds.forEach((w: string) => workflowIds.add(w));
      }
      if (Array.isArray(wfPol.allowedConnectorIds)) {
        wfPol.allowedConnectorIds.forEach((c: string) => connectorIds.add(c));
      }
      if (wfPol.allowedTransitions && typeof wfPol.allowedTransitions === 'object') {
        for (const [wfId, tList] of Object.entries<any>(wfPol.allowedTransitions)) {
          if (!Array.isArray(tList)) continue;
          if (!transitionsMap[wfId]) transitionsMap[wfId] = new Set();
          tList.forEach((t) => transitionsMap[wfId].add(t));
        }
      }
      if (wfPol.canApprove) canApprove = true;
      if (typeof wfPol.maxApprovalAmount === 'number') {
        maxApprovalAmount =
          maxApprovalAmount === null
            ? wfPol.maxApprovalAmount
            : Math.max(maxApprovalAmount, wfPol.maxApprovalAmount);
      }

      const aiPol = (node.aiPolicies && typeof node.aiPolicies === 'object'
        ? node.aiPolicies
        : {}) as Record<string, AIPolicyDecision>;
      for (const [featKey, decision] of Object.entries(aiPol)) {
        if (decision && decision !== 'INHERIT') {
          chainAI[featKey] = decision;
        }
      }
    }

    // 2. Union resolved chain policies into member's combined policies
    for (const [modId, pol] of Object.entries(chainModules)) {
      const existing = mergedModules[modId];
      if (!existing) {
        mergedModules[modId] = { ...pol, fields: { ...pol.fields } };
      } else {
        const mergedFields: Record<string, { visibility: FieldVisibility }> = { ...existing.fields };
        for (const [fId, fCfg] of Object.entries(pol.fields || {})) {
          const prevF = mergedFields[fId];
          if (!prevF) {
            mergedFields[fId] = fCfg;
          } else {
            const best =
              (FIELD_VISIBILITY_RANK[fCfg.visibility] || 0) >=
              (FIELD_VISIBILITY_RANK[prevF.visibility] || 0)
                ? fCfg
                : prevF;
            mergedFields[fId] = best;
          }
        }

        mergedModules[modId] = {
          access: existing.access || pol.access,
          create: existing.create || pol.create,
          read: existing.read || pol.read,
          update: existing.update || pol.update,
          delete: existing.delete || pol.delete,
          export: existing.export || pol.export,
          rowScope:
            (ROW_SCOPE_RANK[pol.rowScope] || 0) >= (ROW_SCOPE_RANK[existing.rowScope] || 0)
              ? pol.rowScope
              : existing.rowScope,
          fields: mergedFields,
        };
      }
    }

    for (const [featKey, decision] of Object.entries(chainAI)) {
      // Explicit DENY wins across sibling roles for AI guardrails
      if (mergedAI[featKey] === 'DENY') continue;
      mergedAI[featKey] = decision;
    }
  }

  const allowedTransitions: Record<string, string[]> = {};
  for (const [wfId, set] of Object.entries(transitionsMap)) {
    allowedTransitions[wfId] = Array.from(set);
  }

  return {
    capabilities: Array.from(capSet),
    modulePolicies: mergedModules,
    workflowPolicies: {
      allowedQueueIds: Array.from(queueIds),
      allowedWorkflowIds: Array.from(workflowIds),
      allowedTransitions,
      allowedConnectorIds: Array.from(connectorIds),
      canApprove,
      maxApprovalAmount,
    },
    aiPolicies: mergedAI,
    hasExplicitModulePolicies,
  };
};

const computeSimulationFromChain = (chain: any[]) => {
  const target = chain[chain.length - 1];
  const capMap = new Map<string, { key: string; sourceRoleId: string; sourceRoleName: string; inherited: boolean }>();
  const modMap: Record<string, ResolvedModulePolicy & { sourceRoleName: string; inherited: boolean }> = {};
  const aiMap: Record<string, { decision: AIPolicyDecision; sourceRoleName: string; inherited: boolean }> = {};
  const queueIds = new Set<string>();
  const workflowIds = new Set<string>();
  const connectorIds = new Set<string>();
  const transitions: Record<string, string[]> = {};
  let canApprove = false;
  let maxApprovalAmount: number | null = null;

  for (const node of chain) {
    const isInherited = node.id !== target.id;
    const caps = Array.isArray(node.capabilities) ? (node.capabilities as string[]) : [];
    for (const c of caps) {
      capMap.set(c, {
        key: c,
        sourceRoleId: node.id,
        sourceRoleName: node.name,
        inherited: isInherited,
      });
    }

    const modPols = (node.modulePolicies && typeof node.modulePolicies === 'object'
      ? node.modulePolicies
      : {}) as Record<string, any>;
    for (const [modId, raw] of Object.entries(modPols)) {
      if (!raw || typeof raw !== 'object') continue;
      const prev = modMap[modId];
      modMap[modId] = {
        access: raw.access !== undefined ? Boolean(raw.access) : prev?.access ?? true,
        create: raw.create !== undefined ? Boolean(raw.create) : prev?.create ?? false,
        read: raw.read !== undefined ? Boolean(raw.read) : prev?.read ?? true,
        update: raw.update !== undefined ? Boolean(raw.update) : prev?.update ?? false,
        delete: raw.delete !== undefined ? Boolean(raw.delete) : prev?.delete ?? false,
        export: raw.export !== undefined ? Boolean(raw.export) : prev?.export ?? false,
        rowScope: (raw.rowScope as RowScope) || prev?.rowScope || 'ALL',
        fields: {
          ...(prev?.fields || {}),
          ...(raw.fields && typeof raw.fields === 'object' ? raw.fields : {}),
        },
        sourceRoleName: node.name,
        inherited: isInherited,
      };
    }

    const wfPol = (node.workflowPolicies && typeof node.workflowPolicies === 'object'
      ? node.workflowPolicies
      : {}) as any;
    if (Array.isArray(wfPol.allowedQueueIds)) wfPol.allowedQueueIds.forEach((q: string) => queueIds.add(q));
    if (Array.isArray(wfPol.allowedWorkflowIds)) wfPol.allowedWorkflowIds.forEach((w: string) => workflowIds.add(w));
    if (Array.isArray(wfPol.allowedConnectorIds)) wfPol.allowedConnectorIds.forEach((c: string) => connectorIds.add(c));
    if (wfPol.allowedTransitions && typeof wfPol.allowedTransitions === 'object') {
      Object.assign(transitions, wfPol.allowedTransitions);
    }
    if (wfPol.canApprove !== undefined) canApprove = Boolean(wfPol.canApprove);
    if (wfPol.maxApprovalAmount !== undefined) maxApprovalAmount = wfPol.maxApprovalAmount;

    const aiPol = (node.aiPolicies && typeof node.aiPolicies === 'object'
      ? node.aiPolicies
      : {}) as Record<string, AIPolicyDecision>;
    for (const [featKey, decision] of Object.entries(aiPol)) {
      if (decision && decision !== 'INHERIT') {
        aiMap[featKey] = {
          decision,
          sourceRoleName: node.name,
          inherited: isInherited,
        };
      }
    }
  }

  return {
    roleId: target.id,
    roleName: target.name,
    roleStatus: target.status || 'ACTIVE',
    inheritanceChain: chain.map((n) => ({ id: n.id, name: n.name })),
    effectiveCapabilities: Array.from(capMap.values()),
    effectiveModulePolicies: modMap,
    effectiveWorkflowPolicies: {
      allowedQueueIds: Array.from(queueIds),
      allowedWorkflowIds: Array.from(workflowIds),
      allowedTransitions: transitions,
      allowedConnectorIds: Array.from(connectorIds),
      canApprove,
      maxApprovalAmount,
    },
    effectiveAIPolicies: aiMap,
  };
};

/**
 * Produces a detailed inheritance trace for the Role Studio Access Simulator.
 * Includes inactive/draft roles so admins can preview before activating.
 */
export const simulateRoleAccess = async (roleId: string, tenantId: string) => {
  const chain = await fetchInheritanceChain(roleId, tenantId, { includeInactive: true });
  if (!chain.length) return null;
  return computeSimulationFromChain(chain);
};

/**
 * Simulates an unsaved or Solution Studio draft role, merging any live parent inheritance chain.
 */
export const simulateDraftRoleAccess = async (
  draft: {
    id?: string;
    name?: string;
    status?: string;
    parentGroupId?: string | null;
    capabilities?: string[];
    modulePolicies?: Record<string, any>;
    workflowPolicies?: Record<string, any>;
    aiPolicies?: Record<string, AIPolicyDecision>;
  },
  tenantId: string
) => {
  const parentChain = draft.parentGroupId
    ? await fetchInheritanceChain(draft.parentGroupId, tenantId, { includeInactive: true })
    : [];
  const draftNode = {
    id: draft.id || 'draft_preview',
    name: draft.name || 'Untitled Draft Role',
    status: draft.status || 'DRAFT',
    capabilities: Array.isArray(draft.capabilities) ? draft.capabilities : [],
    modulePolicies: draft.modulePolicies || {},
    workflowPolicies: draft.workflowPolicies || {},
    aiPolicies: draft.aiPolicies || {},
    parentGroupId: draft.parentGroupId || null,
  };
  return computeSimulationFromChain([...parentChain, draftNode]);
};
