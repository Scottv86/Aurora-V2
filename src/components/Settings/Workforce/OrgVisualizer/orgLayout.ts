import dagre from 'dagre';
import { Position as HandlePosition, type Edge, type Node } from '@xyflow/react';
import type { OrgGraphData, OrgPosition, OrgTeam } from '../../../../hooks/useOrgGraph';

export type OrgLens = 'reporting' | 'teams' | 'matrix';
export type OrgOrientation = 'TB' | 'LR';
export type EntityFilter = 'all' | 'people' | 'agents' | 'contractors';
export type SlotFilter = 'all' | 'filled' | 'vacant' | 'no-successor' | 'high-span';

export const NODE_DIMS = {
  orgRoot: { width: 296, height: 96 },
  sectionHeader: { width: 248, height: 54 },
  position: { width: 276, height: 148 },
  team: { width: 276, height: 128 },
  member: { width: 248, height: 92 },
} as const;

export const TEAM_ACCENTS = [
  {
    name: 'indigo',
    dot: 'bg-indigo-500',
    pill: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30',
    border: 'border-indigo-400 dark:border-indigo-500/60',
    ring: 'ring-indigo-500/20',
    hex: '#6366f1',
  },
  {
    name: 'emerald',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
    border: 'border-emerald-400 dark:border-emerald-500/60',
    ring: 'ring-emerald-500/20',
    hex: '#10b981',
  },
  {
    name: 'amber',
    dot: 'bg-amber-500',
    pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
    border: 'border-amber-400 dark:border-amber-500/60',
    ring: 'ring-amber-500/20',
    hex: '#f59e0b',
  },
  {
    name: 'sky',
    dot: 'bg-sky-500',
    pill: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
    border: 'border-sky-400 dark:border-sky-500/60',
    ring: 'ring-sky-500/20',
    hex: '#0ea5e9',
  },
  {
    name: 'violet',
    dot: 'bg-violet-500',
    pill: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30',
    border: 'border-violet-400 dark:border-violet-500/60',
    ring: 'ring-violet-500/20',
    hex: '#8b5cf6',
  },
  {
    name: 'rose',
    dot: 'bg-rose-500',
    pill: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
    border: 'border-rose-400 dark:border-rose-500/60',
    ring: 'ring-rose-500/20',
    hex: '#f43f5e',
  },
  {
    name: 'teal',
    dot: 'bg-teal-500',
    pill: 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-500/30',
    border: 'border-teal-400 dark:border-teal-500/60',
    ring: 'ring-teal-500/20',
    hex: '#14b8a6',
  },
];

export function getTeamAccent(teamId: string) {
  let hash = 0;
  for (let i = 0; i < teamId.length; i++) {
    hash = (hash * 31 + teamId.charCodeAt(i)) | 0;
  }
  return TEAM_ACCENTS[Math.abs(hash) % TEAM_ACCENTS.length];
}

export function wouldCreateCycle(
  draggedPosId: string,
  targetPosId: string,
  positions: OrgPosition[]
): boolean {
  if (draggedPosId === targetPosId) return true;
  const parentMap = new Map(positions.map((p) => [p.id, p.parentId]));
  let curr: string | null | undefined = targetPosId;
  const visited = new Set<string>();
  while (curr) {
    if (curr === draggedPosId) return true;
    if (visited.has(curr)) break;
    visited.add(curr);
    curr = parentMap.get(curr);
  }
  return false;
}

export interface BuildOrgLayoutOptions {
  graph: OrgGraphData;
  lens: OrgLens;
  orientation: OrgOrientation;
  showTeamNodes?: boolean;
  collapsedIds: Set<string>;
  focusedPositionId: string | null;
  activeTeamFilterId: string | null;
  entityFilter: EntityFilter;
  slotFilter: SlotFilter;
  selectedNodeId: string | null;
  dropTargetNodeId: string | null;
  editMode: boolean;
  onToggleCollapse: (nodeId: string) => void;
  onAddSubordinate: (positionId: string) => void;
  onSelectNode: (nodeId: string) => void;
}

function positionMatchesFilters(
  pos: OrgPosition,
  teamFilterId: string | null,
  entityFilter: EntityFilter,
  slotFilter: SlotFilter
): boolean {
  if (teamFilterId) {
    const inTeam = pos.teams.some((t) => t.id === teamFilterId);
    if (!inTeam) return false;
  }
  if (entityFilter === 'people' && pos.humanCount === 0) return false;
  if (entityFilter === 'agents' && pos.agentCount === 0) return false;
  if (entityFilter === 'contractors' && !pos.occupants.some((o) => o.isContractor)) return false;

  if (slotFilter === 'filled' && pos.occupantCount === 0) return false;
  if (slotFilter === 'vacant' && pos.occupantCount > 0) return false;
  if (slotFilter === 'no-successor' && pos.successors.length > 0) return false;
  if (slotFilter === 'high-span' && pos.directReportCount <= 6) return false;

  return true;
}

/**
 * Computes ancestor + descendant chain for crisp focus highlighting.
 */
function computeChainHighlight(
  selectedNodeId: string | null,
  edges: Edge[],
  teams: OrgTeam[],
  positions: OrgPosition[]
): { highlightedNodes: Set<string>; highlightedEdges: Set<string> } {
  const highlightedNodes = new Set<string>();
  const highlightedEdges = new Set<string>();
  if (!selectedNodeId) return { highlightedNodes, highlightedEdges };

  highlightedNodes.add(selectedNodeId);

  // Build adjacency maps from structural edges
  const parentsOf = new Map<string, Edge[]>();
  const childrenOf = new Map<string, Edge[]>();
  edges.forEach((e) => {
    if (!parentsOf.has(e.target)) parentsOf.set(e.target, []);
    parentsOf.get(e.target)!.push(e);
    if (!childrenOf.has(e.source)) childrenOf.set(e.source, []);
    childrenOf.get(e.source)!.push(e);
  });

  // Walk ancestors up
  const upQueue = [selectedNodeId];
  const visitedUp = new Set<string>([selectedNodeId]);
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    for (const edge of parentsOf.get(curr) || []) {
      if ((edge.data as any)?.isCrossLink) continue;
      highlightedEdges.add(edge.id);
      if (!visitedUp.has(edge.source)) {
        visitedUp.add(edge.source);
        highlightedNodes.add(edge.source);
        upQueue.push(edge.source);
      }
    }
  }

  // Walk descendants down
  const downQueue = [selectedNodeId];
  const visitedDown = new Set<string>([selectedNodeId]);
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    for (const edge of childrenOf.get(curr) || []) {
      highlightedEdges.add(edge.id);
      if (!visitedDown.has(edge.target)) {
        visitedDown.add(edge.target);
        highlightedNodes.add(edge.target);
        downQueue.push(edge.target);
      }
    }
  }

  // If a team is selected in Matrix view, also highlight its linked positions
  if (selectedNodeId.startsWith('team:')) {
    const teamId = selectedNodeId.slice(5);
    const team = teams.find((t) => t.id === teamId);
    team?.linkedPositionIds.forEach((pid) => {
      highlightedNodes.add(`pos:${pid}`);
    });
  }

  // If a position is selected in Matrix view, highlight its associated team(s)
  if (selectedNodeId.startsWith('pos:')) {
    const posId = selectedNodeId.slice(4);
    const pos = positions.find((p) => p.id === posId);
    pos?.teams.forEach((t) => {
      highlightedNodes.add(`team:${t.id}`);
    });
  }

  return { highlightedNodes, highlightedEdges };
}

export function buildOrgLayout(opts: BuildOrgLayoutOptions): {
  nodes: Node[];
  edges: Edge[];
} {
  const {
    graph,
    lens,
    orientation,
    showTeamNodes = true,
    collapsedIds,
    focusedPositionId,
    activeTeamFilterId,
    entityFilter,
    slotFilter,
    selectedNodeId,
    dropTargetNodeId,
    editMode,
    onToggleCollapse,
    onAddSubordinate,
    onSelectNode,
  } = opts;

  const isHorizontal = orientation === 'LR';
  const sourcePos = isHorizontal ? HandlePosition.Right : HandlePosition.Bottom;
  const targetPos = isHorizontal ? HandlePosition.Left : HandlePosition.Top;

  const rawNodes: Node[] = [];
  const rawEdges: Edge[] = [];
  const hasActiveFilter =
    Boolean(activeTeamFilterId) || entityFilter !== 'all' || slotFilter !== 'all';

  const rootNodeId = 'org:root';

  // Helper to append a Position tree under a parent canvas node ID
  const appendPositionSubtree = (parentCanvasId: string) => {
    const posById = new Map(graph.positions.map((p) => [p.id, p]));
    const childrenMap = new Map<string, OrgPosition[]>();
    graph.positions.forEach((p) => childrenMap.set(p.id, []));
    graph.positions.forEach((p) => {
      if (p.parentId && posById.has(p.parentId)) {
        childrenMap.get(p.parentId)!.push(p);
      }
    });

    const roots =
      focusedPositionId && posById.has(focusedPositionId)
        ? [posById.get(focusedPositionId)!]
        : graph.positions.filter((p) => !p.parentId || !posById.has(p.parentId));

    const visited = new Set<string>();

    const walk = (pos: OrgPosition, parentNodeId: string) => {
      if (visited.has(pos.id)) return;
      visited.add(pos.id);

      const nodeId = `pos:${pos.id}`;
      const children = childrenMap.get(pos.id) || [];
      const isCollapsed = collapsedIds.has(nodeId);
      const matchesFilter = positionMatchesFilters(
        pos,
        activeTeamFilterId,
        entityFilter,
        slotFilter
      );

      rawNodes.push({
        id: nodeId,
        type: 'positionNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: editMode,
        data: {
          position: pos,
          isCollapsed,
          hasChildren: children.length > 0,
          hiddenCount: pos.totalSubtreePositions,
          matchesFilter,
          hasActiveFilter,
          isDropTarget: dropTargetNodeId === nodeId,
          editMode,
          orientation,
          onToggleCollapse,
          onAddSubordinate,
          onSelectNode,
        },
      });

      rawEdges.push({
        id: `e:${parentNodeId}->${nodeId}`,
        source: parentNodeId,
        target: nodeId,
        type: 'orgEdge',
        data: { orientation },
      });

      if (!isCollapsed) {
        children.forEach((child) => walk(child, nodeId));
      }
    };

    roots.forEach((r) => walk(r, parentCanvasId));
  };

  /**
   * Team-aware Reporting Hierarchy:
   * Automatically anchors each Team as a collapsible structural node under its
   * highest-level sponsoring manager (or Organization Root if top-level / unpositioned),
   * grouping that team's positions AND unpositioned team members cleanly beneath it.
   */
  const appendTeamAwarePositionTree = (parentCanvasId: string) => {
    const posById = new Map(graph.positions.map((p) => [p.id, p]));
    const childrenMap = new Map<string, OrgPosition[]>();
    graph.positions.forEach((p) => childrenMap.set(p.id, []));
    graph.positions.forEach((p) => {
      if (p.parentId && posById.has(p.parentId)) {
        childrenMap.get(p.parentId)!.push(p);
      }
    });

    // Map each position to its primary team (first team of its occupants)
    const teamToPositions = new Map<string, OrgPosition[]>();
    graph.teams.forEach((t) => teamToPositions.set(t.id, []));
    graph.positions.forEach((p) => {
      const primaryTeamId = p.teams[0]?.id;
      if (primaryTeamId && teamToPositions.has(primaryTeamId)) {
        teamToPositions.get(primaryTeamId)!.push(p);
      }
    });

    // For each team, determine its anchor canvas node ID and its top-level entry positions
    // (positions in the team whose parent is NOT in the same team)
    const teamsAnchoredTo = new Map<string, OrgTeam[]>();
    const teamEntryPositions = new Map<string, OrgPosition[]>();
    const absorbedPositionIds = new Set<string>();

    const addAnchor = (anchorId: string, team: OrgTeam) => {
      if (!teamsAnchoredTo.has(anchorId)) teamsAnchoredTo.set(anchorId, []);
      teamsAnchoredTo.get(anchorId)!.push(team);
    };

    graph.teams.forEach((team) => {
      const tPositions = teamToPositions.get(team.id) || [];
      const tPosIds = new Set(tPositions.map((p) => p.id));

      if (tPositions.length === 0) {
        // Team has no positioned members yet — anchor directly under Org Root so it's always visible
        addAnchor(parentCanvasId, team);
        teamEntryPositions.set(team.id, []);
        return;
      }

      // Entry positions: positions in this team whose manager is outside this team (or null)
      const entries = tPositions.filter((p) => !p.parentId || !tPosIds.has(p.parentId));
      teamEntryPositions.set(team.id, entries);
      entries.forEach((e) => absorbedPositionIds.add(e.id));

      // Choose the best parent anchor among entries' external parents
      const parentFreq = new Map<string, number>();
      entries.forEach((e) => {
        if (e.parentId && posById.has(e.parentId)) {
          parentFreq.set(e.parentId, (parentFreq.get(e.parentId) || 0) + 1);
        }
      });

      if (parentFreq.size === 0) {
        addAnchor(parentCanvasId, team);
      } else {
        // Pick most frequent parent; break ties by shallowest depth
        let bestParentId: string | null = null;
        let bestCount = -1;
        let bestDepth = Infinity;
        parentFreq.forEach((count, pid) => {
          const depth = posById.get(pid)?.depth ?? Infinity;
          if (count > bestCount || (count === bestCount && depth < bestDepth)) {
            bestParentId = pid;
            bestCount = count;
            bestDepth = depth;
          }
        });
        addAnchor(bestParentId ? `pos:${bestParentId}` : parentCanvasId, team);
      }
    });

    const visitedPositions = new Set<string>();
    const visitedTeams = new Set<string>();

    const walkTeam = (team: OrgTeam, anchorCanvasId: string) => {
      if (visitedTeams.has(team.id)) return;
      visitedTeams.add(team.id);

      const teamNodeId = `team:${team.id}`;
      const accent = getTeamAccent(team.id);
      const isCollapsed = collapsedIds.has(teamNodeId);
      const entries = teamEntryPositions.get(team.id) || [];
      const unpositionedMembers = team.members.filter((m) => !m.positionId || !posById.has(m.positionId));
      const totalDirectChildren = entries.length + unpositionedMembers.length;

      const matchesTeamFilter = !activeTeamFilterId || activeTeamFilterId === team.id;

      rawNodes.push({
        id: teamNodeId,
        type: 'teamNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: false,
        data: {
          team,
          accent,
          isCollapsed,
          hasChildren: totalDirectChildren > 0,
          hiddenCount: totalDirectChildren,
          matchesFilter: matchesTeamFilter,
          hasActiveFilter,
          orientation,
          onToggleCollapse,
          onSelectNode,
        },
      });

      rawEdges.push({
        id: `e:${anchorCanvasId}->${teamNodeId}`,
        source: anchorCanvasId,
        target: teamNodeId,
        type: 'orgEdge',
        data: { orientation, accentHex: accent.hex },
      });

      if (!isCollapsed) {
        entries.forEach((entryPos) => walkPosition(entryPos, teamNodeId));

        // Also show unpositioned team members directly under their Team node so nobody is hidden
        unpositionedMembers
          .filter((m) => {
            if (entityFilter === 'people') return !m.isSynthetic;
            if (entityFilter === 'agents') return m.isSynthetic;
            if (entityFilter === 'contractors') return !m.isSynthetic && m.isContractor;
            return true;
          })
          .forEach((member) => {
            const memberNodeId = `member:${member.id}`;
            rawNodes.push({
              id: memberNodeId,
              type: 'memberNode',
              position: { x: 0, y: 0 },
              sourcePosition: sourcePos,
              targetPosition: targetPos,
              draggable: false,
              data: {
                member,
                teamName: team.name,
                accent,
                orientation,
                onSelectNode,
              },
            });
            rawEdges.push({
              id: `e:${teamNodeId}->${memberNodeId}`,
              source: teamNodeId,
              target: memberNodeId,
              type: 'orgEdge',
              data: { orientation, isDashed: true },
            });
          });
      }
    };

    const walkPosition = (pos: OrgPosition, parentNodeId: string) => {
      if (visitedPositions.has(pos.id)) return;
      visitedPositions.add(pos.id);

      const nodeId = `pos:${pos.id}`;
      const directChildPositions = (childrenMap.get(pos.id) || []).filter(
        (c) => !absorbedPositionIds.has(c.id)
      );
      const anchoredTeams = teamsAnchoredTo.get(nodeId) || [];
      const hasChildren = directChildPositions.length > 0 || anchoredTeams.length > 0;
      const isCollapsed = collapsedIds.has(nodeId);
      const matchesFilter = positionMatchesFilters(
        pos,
        activeTeamFilterId,
        entityFilter,
        slotFilter
      );

      rawNodes.push({
        id: nodeId,
        type: 'positionNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: editMode,
        data: {
          position: pos,
          isCollapsed,
          hasChildren,
          hiddenCount: Math.max(pos.totalSubtreePositions, anchoredTeams.length),
          matchesFilter,
          hasActiveFilter,
          isDropTarget: dropTargetNodeId === nodeId,
          editMode,
          orientation,
          onToggleCollapse,
          onAddSubordinate,
          onSelectNode,
        },
      });

      rawEdges.push({
        id: `e:${parentNodeId}->${nodeId}`,
        source: parentNodeId,
        target: nodeId,
        type: 'orgEdge',
        data: { orientation },
      });

      if (!isCollapsed) {
        directChildPositions.forEach((child) => walkPosition(child, nodeId));
        anchoredTeams.forEach((team) => walkTeam(team, nodeId));
      }
    };

    // Walk top-level unabsorbed positions under Org Root
    const topPositions = graph.positions.filter(
      (p) => (!p.parentId || !posById.has(p.parentId)) && !absorbedPositionIds.has(p.id)
    );
    topPositions.forEach((p) => walkPosition(p, parentCanvasId));

    // Walk teams anchored directly to Org Root
    (teamsAnchoredTo.get(parentCanvasId) || []).forEach((t) => walkTeam(t, parentCanvasId));

    // Safety pass: ensure any team whose anchor position was collapsed/unreachable doesn't get lost if unvisited
    graph.teams.forEach((t) => {
      if (!visitedTeams.has(t.id)) {
        // Only mount at root if its anchor wasn't collapsed
        const anchorEntry = Array.from(teamsAnchoredTo.entries()).find(([, list]) =>
          list.some((x) => x.id === t.id)
        );
        const anchorId = anchorEntry?.[0];
        if (!anchorId || (!collapsedIds.has(anchorId) && anchorId === parentCanvasId)) {
          walkTeam(t, parentCanvasId);
        }
      }
    });
  };

  // Helper to append Teams (and optionally their members) under a parent canvas node ID
  const appendTeamsBranch = (parentCanvasId: string, includeMembers: boolean) => {
    const visibleTeams = activeTeamFilterId
      ? graph.teams.filter((t) => t.id === activeTeamFilterId)
      : graph.teams;

    visibleTeams.forEach((team) => {
      const teamNodeId = `team:${team.id}`;
      const accent = getTeamAccent(team.id);
      const isCollapsed = collapsedIds.has(teamNodeId);

      // Filter members if entity filter is active
      const filteredMembers = team.members.filter((m) => {
        if (entityFilter === 'people') return !m.isSynthetic;
        if (entityFilter === 'agents') return m.isSynthetic;
        if (entityFilter === 'contractors') return !m.isSynthetic && m.isContractor;
        return true;
      });

      rawNodes.push({
        id: teamNodeId,
        type: 'teamNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: false,
        data: {
          team,
          accent,
          isCollapsed,
          hasChildren: includeMembers && filteredMembers.length > 0,
          hiddenCount: filteredMembers.length,
          orientation,
          onToggleCollapse,
          onSelectNode,
        },
      });

      rawEdges.push({
        id: `e:${parentCanvasId}->${teamNodeId}`,
        source: parentCanvasId,
        target: teamNodeId,
        type: 'orgEdge',
        data: { orientation, accentHex: accent.hex },
      });

      if (includeMembers && !isCollapsed) {
        filteredMembers.forEach((member) => {
          const memberNodeId = `member:${member.id}`;
          rawNodes.push({
            id: memberNodeId,
            type: 'memberNode',
            position: { x: 0, y: 0 },
            sourcePosition: sourcePos,
            targetPosition: targetPos,
            draggable: false,
            data: {
              member,
              teamName: team.name,
              accent,
              orientation,
              onSelectNode,
            },
          });

          rawEdges.push({
            id: `e:${teamNodeId}->${memberNodeId}`,
            source: teamNodeId,
            target: memberNodeId,
            type: 'orgEdge',
            data: { orientation },
          });
        });
      }
    });

    // In Teams view, also surface members not assigned to any team
    if (includeMembers && !activeTeamFilterId) {
      const allAssignedIds = new Set(graph.teams.flatMap((t) => t.members.map((m) => m.id)));
      // Gather all members from positions + unassigned who have no teamId
      const noTeamMap = new Map<string, any>();
      graph.positions.forEach((p) => {
        p.occupants.forEach((o) => {
          if (!o.teamId && !allAssignedIds.has(o.id)) {
            noTeamMap.set(o.id, {
              ...o,
              positionId: p.id,
              positionTitle: p.title,
              positionNumber: p.positionNumber,
              parentPositionId: p.parentId,
            });
          }
        });
      });
      graph.unassignedMembers.forEach((u) => {
        if (!u.teamId && !allAssignedIds.has(u.id)) {
          noTeamMap.set(u.id, {
            ...u,
            positionId: null,
            positionTitle: null,
            positionNumber: null,
            parentPositionId: null,
          });
        }
      });

      const noTeamMembers = Array.from(noTeamMap.values()).filter((m) => {
        if (entityFilter === 'people') return !m.isSynthetic;
        if (entityFilter === 'agents') return m.isSynthetic;
        if (entityFilter === 'contractors') return !m.isSynthetic && m.isContractor;
        return true;
      });

      if (noTeamMembers.length > 0) {
        const unassignedTeamId = 'team:unassigned';
        const isCollapsed = collapsedIds.has(unassignedTeamId);
        rawNodes.push({
          id: unassignedTeamId,
          type: 'teamNode',
          position: { x: 0, y: 0 },
          sourcePosition: sourcePos,
          targetPosition: targetPos,
          draggable: false,
          data: {
            team: {
              id: 'unassigned',
              name: 'Unassigned to Team',
              description: 'Members not yet grouped into a team or squad',
              avatarUrl: null,
              memberCount: noTeamMembers.filter((m) => !m.isSynthetic).length,
              agentCount: noTeamMembers.filter((m) => m.isSynthetic).length,
              totalCount: noTeamMembers.length,
              linkedPositionIds: [],
              hasAiOverrides: false,
              members: noTeamMembers,
            },
            accent: {
              name: 'zinc',
              dot: 'bg-zinc-400',
              pill: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
              border: 'border-zinc-300 dark:border-zinc-700',
              ring: 'ring-zinc-400/20',
              hex: '#71717a',
            },
            isUnassignedBucket: true,
            isCollapsed,
            hasChildren: true,
            hiddenCount: noTeamMembers.length,
            orientation,
            onToggleCollapse,
            onSelectNode,
          },
        });

        rawEdges.push({
          id: `e:${parentCanvasId}->${unassignedTeamId}`,
          source: parentCanvasId,
          target: unassignedTeamId,
          type: 'orgEdge',
          data: { orientation, isDashed: true },
        });

        if (!isCollapsed) {
          noTeamMembers.forEach((member) => {
            const memberNodeId = `member:${member.id}`;
            rawNodes.push({
              id: memberNodeId,
              type: 'memberNode',
              position: { x: 0, y: 0 },
              sourcePosition: sourcePos,
              targetPosition: targetPos,
              draggable: false,
              data: {
                member,
                teamName: 'Unassigned',
                orientation,
                onSelectNode,
              },
            });
            rawEdges.push({
              id: `e:${unassignedTeamId}->${memberNodeId}`,
              source: unassignedTeamId,
              target: memberNodeId,
              type: 'orgEdge',
              data: { orientation, isDashed: true },
            });
          });
        }
      }
    }
  };

  // Always start with the true Organization Root node (unless focused on a single position subtree)
  if (!focusedPositionId) {
    rawNodes.push({
      id: rootNodeId,
      type: 'orgRootNode',
      position: { x: 0, y: 0 },
      sourcePosition: sourcePos,
      targetPosition: targetPos,
      draggable: false,
      data: {
        organization: graph.organization,
        summary: graph.summary,
        orientation,
        onSelectNode,
      },
    });
  }

  if (lens === 'reporting') {
    if (focusedPositionId) {
      // Root directly at the focused position
      const posById = new Map(graph.positions.map((p) => [p.id, p]));
      const childrenMap = new Map<string, OrgPosition[]>();
      graph.positions.forEach((p) => childrenMap.set(p.id, []));
      graph.positions.forEach((p) => {
        if (p.parentId && posById.has(p.parentId)) {
          childrenMap.get(p.parentId)!.push(p);
        }
      });
      const focusPos = posById.get(focusedPositionId);
      if (focusPos) {
        const visited = new Set<string>();
        const walkFocused = (pos: OrgPosition, parentNodeId: string | null) => {
          if (visited.has(pos.id)) return;
          visited.add(pos.id);
          const nodeId = `pos:${pos.id}`;
          const children = childrenMap.get(pos.id) || [];
          const isCollapsed = collapsedIds.has(nodeId);
          const matchesFilter = positionMatchesFilters(
            pos,
            activeTeamFilterId,
            entityFilter,
            slotFilter
          );
          rawNodes.push({
            id: nodeId,
            type: 'positionNode',
            position: { x: 0, y: 0 },
            sourcePosition: sourcePos,
            targetPosition: targetPos,
            draggable: editMode,
            data: {
              position: pos,
              isCollapsed,
              hasChildren: children.length > 0,
              hiddenCount: pos.totalSubtreePositions,
              matchesFilter,
              hasActiveFilter,
              isDropTarget: dropTargetNodeId === nodeId,
              editMode,
              orientation,
              onToggleCollapse,
              onAddSubordinate,
              onSelectNode,
            },
          });
          if (parentNodeId) {
            rawEdges.push({
              id: `e:${parentNodeId}->${nodeId}`,
              source: parentNodeId,
              target: nodeId,
              type: 'orgEdge',
              data: { orientation },
            });
          }
          if (!isCollapsed) {
            children.forEach((c) => walkFocused(c, nodeId));
          }
        };
        walkFocused(focusPos, null);
      }
    } else if (showTeamNodes && graph.teams.length > 0) {
      appendTeamAwarePositionTree(rootNodeId);
    } else {
      appendPositionSubtree(rootNodeId);
    }
  } else if (lens === 'teams') {
    appendTeamsBranch(rootNodeId, true);
  } else {
    // Unified Matrix: Reporting Hierarchy + Teams & Squads side-by-side under Org Root
    const reportingSectionId = 'section:reporting';
    const teamsSectionId = 'section:teams';

    if (graph.positions.length > 0) {
      rawNodes.push({
        id: reportingSectionId,
        type: 'sectionHeaderNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: false,
        data: {
          title: 'Reporting Hierarchy',
          count: graph.positions.length,
          subtitle: `${graph.summary.filledPositions} filled · ${graph.summary.vacantPositions} vacant`,
          tone: 'indigo',
          orientation,
        },
      });
      rawEdges.push({
        id: `e:${rootNodeId}->${reportingSectionId}`,
        source: rootNodeId,
        target: reportingSectionId,
        type: 'orgEdge',
        data: { orientation },
      });
      appendPositionSubtree(reportingSectionId);
    }

    if (graph.teams.length > 0) {
      rawNodes.push({
        id: teamsSectionId,
        type: 'sectionHeaderNode',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        draggable: false,
        data: {
          title: 'Teams & Squads',
          count: graph.teams.length,
          subtitle: `${graph.summary.totalHeadcount} total workforce`,
          tone: 'emerald',
          orientation,
        },
      });
      rawEdges.push({
        id: `e:${rootNodeId}->${teamsSectionId}`,
        source: rootNodeId,
        target: teamsSectionId,
        type: 'orgEdge',
        data: { orientation },
      });
      appendTeamsBranch(teamsSectionId, false);
    }
  }

  // Run deterministic Dagre layout
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: orientation,
    ranker: 'network-simplex',
    nodesep: isHorizontal ? 32 : 40,
    ranksep: isHorizontal ? 92 : 76,
    marginx: 32,
    marginy: 32,
  });

  const getDims = (type?: string) => {
    switch (type) {
      case 'orgRootNode':
        return NODE_DIMS.orgRoot;
      case 'sectionHeaderNode':
        return NODE_DIMS.sectionHeader;
      case 'teamNode':
        return NODE_DIMS.team;
      case 'memberNode':
        return NODE_DIMS.member;
      default:
        return NODE_DIMS.position;
    }
  };

  rawNodes.forEach((n) => {
    const dims = getDims(n.type);
    g.setNode(n.id, { width: dims.width, height: dims.height });
  });

  rawEdges.forEach((e) => {
    if (g.hasNode(e.source) && g.hasNode(e.target)) {
      g.setEdge(e.source, e.target);
    }
  });

  dagre.layout(g);

  // Center graph horizontally around x = 0 (matching workflowLayout.ts)
  const rawPos = new Map<string, { x: number; y: number; width: number; height: number }>();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;

  rawNodes.forEach((n) => {
    const pos = g.node(n.id);
    const dims = getDims(n.type);
    const x = Math.round((pos?.x ?? 0) - dims.width / 2);
    const y = Math.round((pos?.y ?? 0) - dims.height / 2);
    rawPos.set(n.id, { x, y, width: dims.width, height: dims.height });
    if (x < minX) minX = x;
    if (x + dims.width > maxX) maxX = x + dims.width;
    if (y < minY) minY = y;
  });

  const rootPos = rawPos.get(rootNodeId);
  const anchorX = rootPos ? rootPos.x + rootPos.width / 2 : (minX + maxX) / 2;
  const offsetX = Math.round(-anchorX);
  const offsetY = Math.round(40 - (Number.isFinite(minY) ? minY : 0));

  // Optional cross-links in Matrix view when a Team or Position is selected
  if (lens === 'matrix' && selectedNodeId) {
    if (selectedNodeId.startsWith('team:')) {
      const teamId = selectedNodeId.slice(5);
      const team = graph.teams.find((t) => t.id === teamId);
      const accent = getTeamAccent(teamId);
      team?.linkedPositionIds.forEach((pid) => {
        const targetId = `pos:${pid}`;
        if (rawPos.has(targetId) && rawPos.has(selectedNodeId)) {
          rawEdges.push({
            id: `cross:${selectedNodeId}->${targetId}`,
            source: selectedNodeId,
            target: targetId,
            type: 'orgEdge',
            data: { orientation, isCrossLink: true, accentHex: accent.hex },
          });
        }
      });
    } else if (selectedNodeId.startsWith('pos:')) {
      const posId = selectedNodeId.slice(4);
      const pos = graph.positions.find((p) => p.id === posId);
      pos?.teams.forEach((t) => {
        const targetId = `team:${t.id}`;
        const accent = getTeamAccent(t.id);
        if (rawPos.has(targetId) && rawPos.has(selectedNodeId)) {
          rawEdges.push({
            id: `cross:${selectedNodeId}->${targetId}`,
            source: selectedNodeId,
            target: targetId,
            type: 'orgEdge',
            data: { orientation, isCrossLink: true, accentHex: accent.hex },
          });
        }
      });
    }
  }

  // Compute selection chain highlighting
  const { highlightedNodes, highlightedEdges } = computeChainHighlight(
    selectedNodeId,
    rawEdges,
    graph.teams,
    graph.positions
  );
  const hasSelection = Boolean(selectedNodeId && selectedNodeId !== rootNodeId);

  const layoutedNodes: Node[] = rawNodes.map((n) => {
    const p = rawPos.get(n.id) || { x: 0, y: 0, width: 276, height: 148 };
    const isHighlighted = highlightedNodes.has(n.id);
    const isDimmedBySelection = hasSelection && !isHighlighted;
    const isDimmedByFilter =
      hasActiveFilter && n.type === 'positionNode' && !(n.data as any)?.matchesFilter;

    return {
      ...n,
      position: { x: p.x + offsetX, y: p.y + offsetY },
      selected: n.id === selectedNodeId,
      data: {
        ...n.data,
        isHighlighted: hasSelection && isHighlighted,
        isDimmed: isDimmedBySelection || isDimmedByFilter,
      },
    };
  });

  const layoutedEdges: Edge[] = rawEdges.map((e) => {
    const isCrossLink = Boolean((e.data as any)?.isCrossLink);
    const isHighlighted = isCrossLink || (hasSelection && highlightedEdges.has(e.id));
    const isDimmed = hasSelection && !isHighlighted;
    return {
      ...e,
      data: {
        ...e.data,
        isHighlighted,
        isDimmed,
      },
    };
  });

  return { nodes: layoutedNodes, edges: layoutedEdges };
}
