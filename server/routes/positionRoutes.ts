import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { emitTenantUpdate } from '../socket';

const router = express.Router();

export interface PositionNumberingConfig {
  prefix: string;
  padding: number;
  startNumber: number;
}

const DEFAULT_POSITION_NUMBERING: PositionNumberingConfig = {
  prefix: 'POS-',
  padding: 4,
  startNumber: 1,
};

const normalizeNumberingConfig = (raw: any): PositionNumberingConfig => {
  const prefix = typeof raw?.prefix === 'string'
    ? raw.prefix.replace(/[\r\n]/g, '').slice(0, 20)
    : DEFAULT_POSITION_NUMBERING.prefix;
  const parsedPadding = Number(raw?.padding);
  const padding = Number.isFinite(parsedPadding)
    ? Math.max(0, Math.min(10, Math.floor(parsedPadding)))
    : DEFAULT_POSITION_NUMBERING.padding;
  const parsedStart = Number(raw?.startNumber);
  const startNumber = Number.isFinite(parsedStart)
    ? Math.max(1, Math.min(9999999, Math.floor(parsedStart)))
    : DEFAULT_POSITION_NUMBERING.startNumber;

  return { prefix, padding, startNumber };
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatSequenceNumber = (num: number, config: PositionNumberingConfig): string => {
  const digits = config.padding > 0 ? String(num).padStart(config.padding, '0') : String(num);
  return `${config.prefix}${digits}`;
};

const computeNextPositionNumber = (
  existingNumbers: string[],
  config: PositionNumberingConfig
): string => {
  const existingLower = new Set(existingNumbers.map(n => n.trim().toLowerCase()));
  const pattern = new RegExp(`^${escapeRegExp(config.prefix)}(\\d+)$`, 'i');

  let maxNum = config.startNumber - 1;
  for (const rawNum of existingNumbers) {
    const match = rawNum.trim().match(pattern);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  let candidateNum = maxNum + 1;
  let candidate = formatSequenceNumber(candidateNum, config);
  while (existingLower.has(candidate.toLowerCase())) {
    candidateNum += 1;
    candidate = formatSequenceNumber(candidateNum, config);
  }
  return candidate;
};

const getTenantNumberingConfig = async (tenantId: string): Promise<PositionNumberingConfig> => {
  const tenant = await globalPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { workspaceSettings: true },
  });
  const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
    ? (tenant.workspaceSettings as Record<string, any>)
    : {};
  return normalizeNumberingConfig(ws.positionNumbering);
};

// GET all positions (Job Titles/Slots)
router.get('/', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const positions = await db.position.findMany({
      include: {
        members: {
          include: {
            user: true,
            agent: true
          }
        },
        parent: {
          select: { id: true, title: true, positionNumber: true }
        }
      },
      orderBy: { positionNumber: 'asc' }
    });

    const formatted = positions.map(p => ({
      id: p.id,
      positionNumber: p.positionNumber,
      title: p.title,
      description: p.description,
      parentId: p.parentId,
      parentTitle: p.parent?.title,
      occupants: p.members.map(m => ({
        id: m.id,
        name: m.isSynthetic ? m.agent?.name : (m.user?.email.split('@')[0] || 'Unknown'),
        isSynthetic: m.isSynthetic
      })),
      occupantCount: p.members.length,
      createdAt: p.createdAt
    }));

    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Helper to resolve display name for a TenantMember
const resolveMemberDisplayName = (m: any): string => {
  if (m.isSynthetic) return m.agent?.name || 'AI Agent';
  const fullName = [m.firstName, m.familyName].filter(Boolean).join(' ').trim();
  if (fullName) return fullName;
  if (m.user?.email) return m.user.email.split('@')[0];
  if (m.workEmail) return m.workEmail.split('@')[0];
  return 'Unnamed Member';
};

// GET unified enterprise org graph (organization, positions with rollups, teams, unassigned members, executive summary)
router.get('/org-graph', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const now = new Date();

    const [tenant, positions, teams, allMembers] = await Promise.all([
      db.tenant.findFirst({
        where: { id: tenantId },
        select: { id: true, name: true, branding: true }
      }),
      db.position.findMany({
        include: {
          parent: { select: { id: true, title: true, positionNumber: true } },
          members: {
            include: {
              user: { select: { id: true, email: true } },
              agent: { select: { id: true, name: true, modelType: true } },
              team: { select: { id: true, name: true } },
              leaveRequests: {
                where: {
                  status: 'Approved',
                  startDate: { lte: now },
                  endDate: { gte: now }
                },
                select: { id: true, type: true, startDate: true, endDate: true }
              }
            }
          },
          successors: {
            include: {
              member: {
                include: {
                  user: { select: { id: true, email: true } },
                  agent: { select: { id: true, name: true } }
                }
              }
            },
            orderBy: { ranking: 'asc' }
          }
        },
        orderBy: { positionNumber: 'asc' }
      }),
      db.team.findMany({
        include: {
          members: {
            include: {
              user: { select: { id: true, email: true } },
              agent: { select: { id: true, name: true, modelType: true } },
              position: { select: { id: true, title: true, positionNumber: true, parentId: true } },
              leaveRequests: {
                where: {
                  status: 'Approved',
                  startDate: { lte: now },
                  endDate: { gte: now }
                },
                select: { id: true, type: true }
              }
            }
          }
        },
        orderBy: { name: 'asc' }
      }),
      db.tenantMember.findMany({
        include: {
          user: { select: { id: true, email: true } },
          agent: { select: { id: true, name: true, modelType: true } },
          team: { select: { id: true, name: true } },
          position: { select: { id: true, title: true, positionNumber: true } },
          leaveRequests: {
            where: {
              status: 'Approved',
              startDate: { lte: now },
              endDate: { gte: now }
            },
            select: { id: true, type: true }
          }
        }
      })
    ]);

    // Build parent -> children map for subtree rollup calculations
    const validPositionIds = new Set(positions.map(p => p.id));
    const childrenMap = new Map<string, string[]>();
    const posById = new Map<string, typeof positions[number]>();

    positions.forEach(p => {
      posById.set(p.id, p);
      childrenMap.set(p.id, []);
    });

    positions.forEach(p => {
      if (p.parentId && validPositionIds.has(p.parentId) && p.parentId !== p.id) {
        childrenMap.get(p.parentId)!.push(p.id);
      }
    });

    // Compute depth and subtree rollups safely (cycle-guarded)
    const rollupCache = new Map<string, {
      directReportCount: number;
      totalSubtreePositions: number;
      totalSubtreeHeadcount: number;
      totalSubtreeVacancies: number;
      subtreeHumanCount: number;
      subtreeAgentCount: number;
    }>();

    const computeRollup = (posId: string, visited = new Set<string>()) => {
      if (rollupCache.has(posId)) return rollupCache.get(posId)!;
      if (visited.has(posId)) {
        return {
          directReportCount: 0,
          totalSubtreePositions: 0,
          totalSubtreeHeadcount: 0,
          totalSubtreeVacancies: 0,
          subtreeHumanCount: 0,
          subtreeAgentCount: 0,
        };
      }
      visited.add(posId);

      const childIds = childrenMap.get(posId) || [];
      let totalSubtreePositions = 0;
      let totalSubtreeHeadcount = 0;
      let totalSubtreeVacancies = 0;
      let subtreeHumanCount = 0;
      let subtreeAgentCount = 0;

      for (const cid of childIds) {
        const childPos = posById.get(cid);
        if (!childPos) continue;
        const cHumans = childPos.members.filter(m => !m.isSynthetic).length;
        const cAgents = childPos.members.filter(m => m.isSynthetic).length;
        const cRollup = computeRollup(cid, new Set(visited));

        totalSubtreePositions += 1 + cRollup.totalSubtreePositions;
        totalSubtreeHeadcount += childPos.members.length + cRollup.totalSubtreeHeadcount;
        totalSubtreeVacancies += (childPos.members.length === 0 ? 1 : 0) + cRollup.totalSubtreeVacancies;
        subtreeHumanCount += cHumans + cRollup.subtreeHumanCount;
        subtreeAgentCount += cAgents + cRollup.subtreeAgentCount;
      }

      const result = {
        directReportCount: childIds.length,
        totalSubtreePositions,
        totalSubtreeHeadcount,
        totalSubtreeVacancies,
        subtreeHumanCount,
        subtreeAgentCount,
      };
      rollupCache.set(posId, result);
      return result;
    };

    const computeDepth = (posId: string): number => {
      let depth = 0;
      let curr = posById.get(posId);
      const seen = new Set<string>([posId]);
      while (curr?.parentId && validPositionIds.has(curr.parentId) && !seen.has(curr.parentId)) {
        seen.add(curr.parentId);
        depth += 1;
        curr = posById.get(curr.parentId);
      }
      return depth;
    };

    const formattedPositions = positions.map(p => {
      const rollup = computeRollup(p.id);
      const depth = computeDepth(p.id);
      const occupants = p.members.map(m => ({
        id: m.id,
        name: resolveMemberDisplayName(m),
        email: m.isSynthetic ? 'AI Agent' : (m.workEmail || m.user?.email || m.personalEmail || ''),
        avatarUrl: m.avatarUrl || null,
        isSynthetic: m.isSynthetic,
        isContractor: m.isContractor,
        status: m.status,
        roleId: m.roleId,
        licenceType: m.licenceType,
        teamId: m.teamId,
        teamName: m.team?.name || null,
        modelType: m.agent?.modelType || null,
        isOnLeave: m.leaveRequests.length > 0,
        leaveType: m.leaveRequests[0]?.type || null,
      }));

      // Collect unique team IDs/names represented in this position
      const teamMap = new Map<string, string>();
      occupants.forEach(o => {
        if (o.teamId && o.teamName) teamMap.set(o.teamId, o.teamName);
      });

      return {
        id: p.id,
        positionNumber: p.positionNumber,
        title: p.title,
        description: p.description,
        parentId: p.parentId && validPositionIds.has(p.parentId) ? p.parentId : null,
        parentTitle: p.parent?.title || null,
        occupants,
        occupantCount: occupants.length,
        humanCount: occupants.filter(o => !o.isSynthetic).length,
        agentCount: occupants.filter(o => o.isSynthetic).length,
        teams: Array.from(teamMap.entries()).map(([id, name]) => ({ id, name })),
        successors: p.successors.map(s => ({
          id: s.id,
          memberId: s.memberId,
          ranking: s.ranking,
          name: resolveMemberDisplayName(s.member),
          isSynthetic: s.member.isSynthetic,
        })),
        depth,
        ...rollup,
        createdAt: p.createdAt,
      };
    });

    const formattedTeams = teams.map(t => {
      const members = t.members.map(m => ({
        id: m.id,
        name: resolveMemberDisplayName(m),
        email: m.isSynthetic ? 'AI Agent' : (m.workEmail || m.user?.email || m.personalEmail || ''),
        avatarUrl: m.avatarUrl || null,
        isSynthetic: m.isSynthetic,
        isContractor: m.isContractor,
        status: m.status,
        roleId: m.roleId,
        positionId: m.positionId,
        positionTitle: m.position?.title || null,
        positionNumber: m.position?.positionNumber || null,
        parentPositionId: m.position?.parentId || null,
        isOnLeave: m.leaveRequests.length > 0,
      }));
      const linkedPositionIds = Array.from(
        new Set(members.map(m => m.positionId).filter(Boolean) as string[])
      );

      return {
        id: t.id,
        name: t.name,
        description: t.description,
        avatarUrl: t.avatarUrl,
        memberCount: members.filter(m => !m.isSynthetic).length,
        agentCount: members.filter(m => m.isSynthetic).length,
        totalCount: members.length,
        linkedPositionIds,
        hasAiOverrides: Boolean(t.aiOverrides && Object.keys(t.aiOverrides as any).length > 0),
        members,
      };
    });

    const unassignedMembers = allMembers
      .filter(m => !m.positionId || !validPositionIds.has(m.positionId))
      .map(m => ({
        id: m.id,
        name: resolveMemberDisplayName(m),
        email: m.isSynthetic ? 'AI Agent' : (m.workEmail || m.user?.email || m.personalEmail || ''),
        avatarUrl: m.avatarUrl || null,
        isSynthetic: m.isSynthetic,
        isContractor: m.isContractor,
        status: m.status,
        roleId: m.roleId,
        teamId: m.teamId,
        teamName: m.team?.name || null,
        isOnLeave: m.leaveRequests.length > 0,
      }));

    // Executive summary KPIs
    const managers = formattedPositions.filter(p => p.directReportCount > 0);
    const avgSpanOfControl =
      managers.length > 0
        ? Number((managers.reduce((acc, p) => acc + p.directReportCount, 0) / managers.length).toFixed(1))
        : 0;
    const maxSpanOfControl =
      managers.length > 0 ? Math.max(...managers.map(p => p.directReportCount)) : 0;
    const maxDepth =
      formattedPositions.length > 0 ? Math.max(...formattedPositions.map(p => p.depth)) + 1 : 0;
    const filledPositions = formattedPositions.filter(p => p.occupantCount > 0).length;
    const vacantPositions = formattedPositions.length - filledPositions;
    const positionsWithSuccessors = formattedPositions.filter(p => p.successors.length > 0).length;

    const summary = {
      totalHeadcount: allMembers.length,
      humans: allMembers.filter(m => !m.isSynthetic).length,
      aiAgents: allMembers.filter(m => m.isSynthetic).length,
      contractors: allMembers.filter(m => !m.isSynthetic && m.isContractor).length,
      totalPositions: formattedPositions.length,
      filledPositions,
      vacantPositions,
      fillRate:
        formattedPositions.length > 0
          ? Math.round((filledPositions / formattedPositions.length) * 100)
          : 0,
      totalTeams: formattedTeams.length,
      unassignedToPositionCount: unassignedMembers.length,
      unassignedToTeamCount: allMembers.filter(m => !m.teamId).length,
      avgSpanOfControl,
      maxSpanOfControl,
      maxDepth,
      onLeaveToday: allMembers.filter(m => m.leaveRequests.length > 0).length,
      successionCoveragePct:
        formattedPositions.length > 0
          ? Math.round((positionsWithSuccessors / formattedPositions.length) * 100)
          : 0,
    };

    const branding = (tenant?.branding as any) || {};
    res.json({
      organization: {
        id: tenant?.id || tenantId,
        name: tenant?.name || 'Organization',
        logoUrl: branding.logoUrl || branding.logo || null,
      },
      positions: formattedPositions,
      teams: formattedTeams,
      unassignedMembers,
      summary,
    });
  } catch (err: any) {
    console.error('[PositionRoutes] GET /org-graph error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET tenant position numbering config + preview of next generated number
router.get('/numbering-config', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const [config, existing] = await Promise.all([
      getTenantNumberingConfig(tenantId),
      db.position.findMany({ select: { positionNumber: true } }),
    ]);
    const nextNumber = computeNextPositionNumber(
      existing.map(p => p.positionNumber),
      config
    );
    res.json({ config, nextNumber });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update tenant position numbering config
router.put('/numbering-config', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const config = normalizeNumberingConfig(req.body);

    const tenant = await globalPrisma.tenant.findUnique({
      where: { id: tenantId },
      select: { workspaceSettings: true },
    });
    const ws = (tenant?.workspaceSettings && typeof tenant.workspaceSettings === 'object')
      ? (tenant.workspaceSettings as Record<string, any>)
      : {};

    await globalPrisma.tenant.update({
      where: { id: tenantId },
      data: {
        workspaceSettings: {
          ...ws,
          positionNumbering: config,
        } as any,
      },
    });

    const existing = await db.position.findMany({ select: { positionNumber: true } });
    const nextNumber = computeNextPositionNumber(
      existing.map(p => p.positionNumber),
      config
    );

    res.json({ config, nextNumber });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET next generated position number
router.get('/next-number', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const [config, existing] = await Promise.all([
      getTenantNumberingConfig(tenantId),
      db.position.findMany({ select: { positionNumber: true } }),
    ]);
    const nextNumber = computeNextPositionNumber(
      existing.map(p => p.positionNumber),
      config
    );
    res.json({ nextNumber, config });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET single position
router.get('/:id', async (req: TenantRequest, res) => {
  const { id } = req.params;
  const tenantId = req.tenantId;
  console.log(`[PositionRoutes] GET /:id | ID: ${id} | Tenant: ${tenantId}`);
  
  try {
    const db = req.db!;
    const position = await db.position.findFirst({
      where: { id },
      include: {
        members: {
          include: {
            user: true,
            agent: true
          }
        },
        parent: {
          select: { id: true, title: true, positionNumber: true }
        },
        successors: {
          include: {
            member: {
              include: {
                user: true,
                agent: true
              }
            }
          },
          orderBy: { ranking: 'asc' }
        }
      }
    });

    if (!position) {
      console.warn(`[PositionRoutes] 404 - Position ${id} not found in Tenant ${tenantId}`);
      return res.status(404).json({ 
        error: 'Position not found',
        details: `ID ${id} does not exist in tenant ${tenantId}`
      });
    }

    const formatted = {
      id: position.id,
      positionNumber: position.positionNumber,
      title: position.title,
      description: position.description,
      parentId: position.parentId,
      parentTitle: position.parent?.title,
      occupants: position.members.map(m => ({
        id: m.id,
        name: m.isSynthetic ? m.agent?.name : (m.user?.email.split('@')[0] || 'Unknown'),
        isSynthetic: m.isSynthetic
      })),
      occupantCount: position.members.length,
      createdAt: position.createdAt,
      successors: position.successors.map(s => ({
        id: s.id,
        memberId: s.memberId,
        ranking: s.ranking,
        name: s.member.isSynthetic ? s.member.agent?.name : (s.member.firstName && s.member.familyName ? `${s.member.firstName} ${s.member.familyName}` : (s.member.user?.email.split('@')[0] || 'Unknown')),
        isSynthetic: s.member.isSynthetic
      }))
    };

    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST create position
router.post('/', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { positionNumber, title, description, parentId } = req.body;

    const trimmedTitle = typeof title === 'string' ? title.trim() : '';
    if (!trimmedTitle) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const rawPosNumber = typeof positionNumber === 'string' ? positionNumber.trim() : '';
    const autoGenerate = !rawPosNumber;

    // If manually entered, check case-insensitive uniqueness upfront
    if (!autoGenerate) {
      const duplicate = await db.position.findFirst({
        where: {
          positionNumber: { equals: rawPosNumber, mode: 'insensitive' },
        },
        select: { id: true, positionNumber: true },
      });
      if (duplicate) {
        return res.status(409).json({
          error: `Position number "${rawPosNumber}" already exists`,
        });
      }
    }

    let position: any = null;
    const maxAttempts = autoGenerate ? 4 : 1;
    let config: PositionNumberingConfig | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let resolvedNumber = rawPosNumber;
      if (autoGenerate) {
        if (!config) {
          config = await getTenantNumberingConfig(tenantId);
        }
        const existing = await db.position.findMany({ select: { positionNumber: true } });
        resolvedNumber = computeNextPositionNumber(
          existing.map(p => p.positionNumber),
          config
        );
      }

      try {
        position = await db.position.create({
          data: {
            tenantId,
            positionNumber: resolvedNumber,
            title: trimmedTitle,
            description: typeof description === 'string' ? (description.trim() || null) : null,
            parentId: parentId || null
          },
          include: {
            parent: {
              select: { id: true, title: true }
            }
          }
        });
        break;
      } catch (createErr: any) {
        if (createErr.code === 'P2002' && autoGenerate && attempt < maxAttempts - 1) {
          continue;
        }
        throw createErr;
      }
    }

    const formatted = {
      id: position.id,
      positionNumber: position.positionNumber,
      title: position.title,
      description: position.description,
      parentId: position.parentId,
      parentTitle: position.parent?.title,
      occupantCount: 0,
      createdAt: position.createdAt
    };

    emitTenantUpdate(tenantId, 'position_added', formatted);
    res.json(formatted);
  } catch (err: any) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Position number already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PATCH update position (cycle-safe partial updates)
router.patch('/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { positionNumber, title, description, parentId } = req.body;

    // Cycle detection when parentId is being updated
    if (parentId !== undefined && parentId !== null && parentId !== '') {
      if (parentId === id) {
        return res.status(400).json({ error: 'A position cannot report to itself' });
      }
      // Walk up ancestors of target parentId to guarantee no circular reporting line
      const allPositions = await db.position.findMany({
        select: { id: true, parentId: true }
      });
      const parentLookup = new Map(allPositions.map(p => [p.id, p.parentId]));
      let curr: string | null | undefined = parentId;
      const visited = new Set<string>();
      while (curr) {
        if (curr === id) {
          return res.status(400).json({
            error: 'Invalid reporting line: this move would create a circular hierarchy'
          });
        }
        if (visited.has(curr)) break;
        visited.add(curr);
        curr = parentLookup.get(curr);
      }
    }

    const updateData: Record<string, any> = {};
    if (positionNumber !== undefined) {
      const trimmedPosNumber = typeof positionNumber === 'string' ? positionNumber.trim() : '';
      if (!trimmedPosNumber) {
        return res.status(400).json({ error: 'Position number cannot be empty' });
      }
      const duplicate = await db.position.findFirst({
        where: {
          id: { not: id },
          positionNumber: { equals: trimmedPosNumber, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        return res.status(409).json({
          error: `Position number "${trimmedPosNumber}" already exists`,
        });
      }
      updateData.positionNumber = trimmedPosNumber;
    }
    if (title !== undefined) updateData.title = typeof title === 'string' ? title.trim() : title;
    if (description !== undefined) updateData.description = description;
    if (parentId !== undefined) updateData.parentId = parentId || null;

    const updated = await db.position.update({
      where: { id },
      data: updateData,
      include: {
        parent: {
          select: { id: true, title: true }
        }
      }
    });

    const formatted = {
      id: updated.id,
      positionNumber: updated.positionNumber,
      title: updated.title,
      description: updated.description,
      parentId: updated.parentId,
      parentTitle: updated.parent?.title
    };

    emitTenantUpdate(tenantId, 'position_updated', formatted);
    res.json(formatted);
  } catch (err: any) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Position number already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE position
router.delete('/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    await db.position.delete({
      where: { id }
    });

    emitTenantUpdate(tenantId, 'position_deleted', { id });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST update successors
router.post('/:id/successors', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const { id } = req.params;
    const { successors } = req.body; // Array of { memberId, ranking }

    if (!Array.isArray(successors)) {
      return res.status(400).json({ error: 'Successors must be an array' });
    }

    // Atomic update of successors
    await db.$transaction([
      db.memberSuccession.deleteMany({ where: { positionId: id } }),
      db.memberSuccession.createMany({
        data: successors.map((s: any) => ({
          positionId: id,
          memberId: s.memberId,
          ranking: s.ranking || 0
        }))
      })
    ]);

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
