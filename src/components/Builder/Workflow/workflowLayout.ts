import dagre from 'dagre';
import type { Edge, Node } from '@xyflow/react';
import { WorkflowNodeType } from '../../../types/platform';
import { ACTION_LIBRARY, DEFAULT_NODE_LABELS } from './workflowConstants';

export const NODE_WIDTH = 280;
export const NODE_HEIGHT = 82;
export const RANK_SEP = 84;
export const NODE_SEP = 64;

export interface DropTarget {
  type: 'edge' | 'node';
  id: string;
}

/**
 * Detect back-edges (cycles such as Rejected -> Draft) via DFS from entry/root nodes
 * so dagre keeps a clean top-to-bottom spine and back-edges can be styled distinctly.
 */
export function computeBackEdgeIds(nodes: Node[], edges: Edge[]): Set<string> {
  const backEdges = new Set<string>();
  const flowNodes = nodes.filter((n) => n.type !== 'workflowZone');
  const nodeIds = new Set(flowNodes.map((n) => n.id));

  const outMap = new Map<string, Edge[]>();
  const inDegree = new Map<string, number>();
  flowNodes.forEach((n) => {
    outMap.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  edges.forEach((e) => {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) return;
    outMap.get(e.source)!.push(e);
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
  });

  // Start DFS from START nodes first, then zero-in-degree nodes, then any remaining
  const roots: string[] = [];
  flowNodes.forEach((n) => {
    if ((n.data as any)?.type === 'START') roots.push(n.id);
  });
  flowNodes.forEach((n) => {
    if ((inDegree.get(n.id) || 0) === 0 && !roots.includes(n.id)) roots.push(n.id);
  });
  flowNodes.forEach((n) => {
    if (!roots.includes(n.id)) roots.push(n.id);
  });

  const visited = new Set<string>();
  const inStack = new Set<string>();

  const dfs = (u: string) => {
    visited.add(u);
    inStack.add(u);
    for (const edge of outMap.get(u) || []) {
      const v = edge.target;
      if (inStack.has(v)) {
        backEdges.add(edge.id);
      } else if (!visited.has(v)) {
        dfs(v);
      }
    }
    inStack.delete(u);
  };

  for (const r of roots) {
    if (!visited.has(r)) dfs(r);
  }

  return backEdges;
}

/**
 * Deterministic top-to-bottom auto-layout using Dagre.
 * Centers the START node (or graph horizontal midpoint) around x = 0 so viewport
 * positioning at 100% scale is always predictable and crisp.
 */
export function layoutWorkflowGraph<N extends Node = Node, E extends Edge = Edge>(
  nodes: N[],
  edges: E[]
): { nodes: N[]; edges: E[] } {
  const flowNodes = nodes.filter((n) => n.type !== 'workflowZone');
  const zoneNodes = nodes.filter((n) => n.type === 'workflowZone');

  if (flowNodes.length === 0) {
    return { nodes, edges };
  }

  const backEdgeIds = computeBackEdgeIds(flowNodes, edges);
  const flowNodeIds = new Set(flowNodes.map((n) => n.id));

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'TB',
    ranker: 'network-simplex',
    nodesep: NODE_SEP,
    ranksep: RANK_SEP,
    marginx: 24,
    marginy: 24,
  });

  flowNodes.forEach((node) => {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  edges.forEach((edge) => {
    if (!flowNodeIds.has(edge.source) || !flowNodeIds.has(edge.target)) return;
    if (backEdgeIds.has(edge.id)) return;
    g.setEdge(edge.source, edge.target);
  });

  dagre.layout(g);

  // Compute raw positions and center horizontally on START node (or graph midpoint)
  const rawPos = new Map<string, { x: number; y: number }>();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;

  flowNodes.forEach((node) => {
    const pos = g.node(node.id);
    const x = Math.round((pos?.x ?? 0) - NODE_WIDTH / 2);
    const y = Math.round((pos?.y ?? 0) - NODE_HEIGHT / 2);
    rawPos.set(node.id, { x, y });
    if (x < minX) minX = x;
    if (x + NODE_WIDTH > maxX) maxX = x + NODE_WIDTH;
    if (y < minY) minY = y;
  });

  const startNode = flowNodes.find((n) => (n.data as any)?.type === 'START');
  const anchorCenterX = startNode
    ? (rawPos.get(startNode.id)!.x + NODE_WIDTH / 2)
    : (minX + maxX) / 2;
  const offsetX = Math.round(-anchorCenterX);
  const offsetY = Math.round(40 - (Number.isFinite(minY) ? minY : 0));

  // Count forward outgoing edges for node affordances (+ Add Step / + Add Branch)
  const forwardOutgoingCount = new Map<string, number>();
  flowNodes.forEach((n) => forwardOutgoingCount.set(n.id, 0));
  edges.forEach((e) => {
    if (!backEdgeIds.has(e.id) && forwardOutgoingCount.has(e.source)) {
      forwardOutgoingCount.set(e.source, (forwardOutgoingCount.get(e.source) || 0) + 1);
    }
  });

  const layoutedFlowNodes: N[] = flowNodes.map((node): N => {
    const base = rawPos.get(node.id) || { x: 0, y: 0 };
    const outCount = forwardOutgoingCount.get(node.id) || 0;
    const nodeType = (node.data as any)?.type as WorkflowNodeType | undefined;
    return {
      ...node,
      parentId: undefined,
      extent: undefined,
      position: {
        x: base.x + offsetX,
        y: base.y + offsetY,
      },
      data: {
        ...node.data,
        outgoingCount: outCount,
        isLeaf: outCount === 0 && nodeType !== 'END',
      },
    } as N;
  });

  const layoutedEdges: E[] = edges.map((edge): E => ({
    ...edge,
    type: 'workflowEdge',
    sourceHandle: null,
    targetHandle: null,
    data: {
      ...((edge.data as Record<string, any>) || {}),
      isBackEdge: backEdgeIds.has(edge.id),
    },
  } as E));

  return {
    nodes: [...zoneNodes, ...layoutedFlowNodes] as N[],
    edges: layoutedEdges as E[],
  };
}

export function createWorkflowNode(
  type: WorkflowNodeType,
  options?: {
    actionType?: string;
    label?: string;
    config?: Record<string, any>;
    onDelete?: (id: string) => void;
  }
): Node {
  const id = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const actionMeta = options?.actionType
    ? ACTION_LIBRARY.find((a) => a.id === options.actionType)
    : undefined;
  const label = options?.label || actionMeta?.label || DEFAULT_NODE_LABELS[type] || `New ${type}`;

  return {
    id,
    type: type === 'ZONE' ? 'workflowZone' : 'workflowNode',
    position: { x: 0, y: 0 },
    data: {
      label,
      type,
      actionType: options?.actionType,
      color: undefined,
      config: options?.config || {},
      isStage: type === 'STATUS' || type === 'START' ? true : undefined,
      substeps: [],
      onDelete: options?.onDelete,
    },
  };
}

/**
 * Splits an existing edge A -> B into A -> newNode -> B, preserving edge metadata on A -> newNode.
 */
export function insertNodeOnEdge(
  nodes: Node[],
  edges: Edge[],
  edgeId: string,
  newNode: Node
): { nodes: Node[]; edges: Edge[] } {
  const originalEdge = edges.find((e) => e.id === edgeId);
  if (!originalEdge) {
    return layoutWorkflowGraph([...nodes, newNode], edges);
  }

  const nextEdges: Edge[] = [
    ...edges.filter((e) => e.id !== edgeId),
    {
      ...originalEdge,
      id: `e-${originalEdge.source}-${newNode.id}-${Date.now()}`,
      source: originalEdge.source,
      target: newNode.id,
      type: 'workflowEdge',
      animated: true,
    },
    {
      id: `e-${newNode.id}-${originalEdge.target}-${Date.now() + 1}`,
      source: newNode.id,
      target: originalEdge.target,
      type: 'workflowEdge',
      animated: true,
      className: 'stroke-zinc-400 dark:stroke-zinc-600',
      data: {},
    },
  ];

  return layoutWorkflowGraph([...nodes, newNode], nextEdges);
}

/**
 * Appends newNode after sourceNodeId.
 * - If asBranch is false and sourceNodeId has a single outgoing edge to an END node,
 *   inserts newNode between sourceNodeId and END so END stays at the bottom.
 * - Otherwise adds a direct edge sourceNodeId -> newNode.
 */
export function appendNodeAfter(
  nodes: Node[],
  edges: Edge[],
  sourceNodeId: string,
  newNode: Node,
  options?: { asBranch?: boolean; label?: string }
): { nodes: Node[]; edges: Edge[] } {
  const outgoing = edges.filter((e) => e.source === sourceNodeId && !(e.data as any)?.isBackEdge);

  if (!options?.asBranch && outgoing.length === 1) {
    const targetNode = nodes.find((n) => n.id === outgoing[0].target);
    if ((targetNode?.data as any)?.type === 'END' && (newNode.data as any)?.type !== 'END') {
      return insertNodeOnEdge(nodes, edges, outgoing[0].id, newNode);
    }
  }

  // Generate friendly default branch label when branching from a DECISION node
  let branchLabel = options?.label;
  if (options?.asBranch && !branchLabel) {
    const sourceNode = nodes.find((n) => n.id === sourceNodeId);
    if ((sourceNode?.data as any)?.type === 'DECISION') {
      branchLabel = outgoing.length === 0 ? 'Yes' : outgoing.length === 1 ? 'No' : `Branch ${outgoing.length + 1}`;
    } else if (outgoing.length >= 1) {
      branchLabel = `Path ${outgoing.length + 1}`;
    }
  }

  const newEdge: Edge = {
    id: `e-${sourceNodeId}-${newNode.id}-${Date.now()}`,
    source: sourceNodeId,
    target: newNode.id,
    label: branchLabel,
    type: 'workflowEdge',
    animated: true,
    className: 'stroke-zinc-400 dark:stroke-zinc-600',
    data: branchLabel ? { actionButtonLabel: branchLabel } : {},
  };

  return layoutWorkflowGraph([...nodes, newNode], [...edges, newEdge]);
}

/**
 * Smart delete: removes nodeId and automatically reconnects parent -> child
 * when the deleted node sits cleanly in a 1-in, 1-out chain.
 */
export function deleteNodeAndHeal(
  nodes: Node[],
  edges: Edge[],
  nodeId: string
): { nodes: Node[]; edges: Edge[] } {
  const inEdges = edges.filter((e) => e.target === nodeId && !(e.data as any)?.isBackEdge);
  const outEdges = edges.filter((e) => e.source === nodeId && !(e.data as any)?.isBackEdge);

  const remainingNodes = nodes.filter((n) => n.id !== nodeId);
  let remainingEdges = edges.filter((e) => e.source !== nodeId && e.target !== nodeId);

  if (inEdges.length === 1 && outEdges.length === 1) {
    const parentId = inEdges[0].source;
    const childId = outEdges[0].target;
    const alreadyConnected = remainingEdges.some((e) => e.source === parentId && e.target === childId);
    if (parentId !== childId && !alreadyConnected) {
      remainingEdges = [
        ...remainingEdges,
        {
          ...inEdges[0],
          id: `e-${parentId}-${childId}-${Date.now()}`,
          source: parentId,
          target: childId,
          type: 'workflowEdge',
          animated: true,
        },
      ];
    }
  }

  return layoutWorkflowGraph(remainingNodes, remainingEdges);
}

/**
 * Detaches a node from its current slot (healing its old gap if 1-in, 1-out)
 * and snaps it into targetEdgeId.
 */
export function moveNodeToEdge(
  nodes: Node[],
  edges: Edge[],
  draggedNodeId: string,
  targetEdgeId: string
): { nodes: Node[]; edges: Edge[] } {
  const draggedNode = nodes.find((n) => n.id === draggedNodeId);
  const targetEdge = edges.find((e) => e.id === targetEdgeId);
  if (!draggedNode || !targetEdge) return layoutWorkflowGraph(nodes, edges);
  if ((draggedNode.data as any)?.type === 'START') return layoutWorkflowGraph(nodes, edges);
  if (targetEdge.source === draggedNodeId || targetEdge.target === draggedNodeId) {
    return layoutWorkflowGraph(nodes, edges);
  }

  // Step 1: Detach & heal old position
  const inEdges = edges.filter((e) => e.target === draggedNodeId && !(e.data as any)?.isBackEdge);
  const outEdges = edges.filter((e) => e.source === draggedNodeId && !(e.data as any)?.isBackEdge);
  let nextEdges = edges.filter((e) => e.source !== draggedNodeId && e.target !== draggedNodeId);

  if (inEdges.length === 1 && outEdges.length === 1) {
    const parentId = inEdges[0].source;
    const childId = outEdges[0].target;
    const alreadyConnected = nextEdges.some((e) => e.source === parentId && e.target === childId);
    if (parentId !== childId && !alreadyConnected) {
      nextEdges = [
        ...nextEdges,
        {
          ...inEdges[0],
          id: `e-${parentId}-${childId}-${Date.now()}`,
          source: parentId,
          target: childId,
          type: 'workflowEdge',
          animated: true,
        },
      ];
    }
  }

  // Step 2: Splice draggedNode into targetEdge
  const liveTargetEdge = nextEdges.find((e) => e.id === targetEdgeId);
  if (!liveTargetEdge) return layoutWorkflowGraph(nodes, nextEdges);

  nextEdges = [
    ...nextEdges.filter((e) => e.id !== targetEdgeId),
    {
      ...liveTargetEdge,
      id: `e-${liveTargetEdge.source}-${draggedNodeId}-${Date.now() + 1}`,
      source: liveTargetEdge.source,
      target: draggedNodeId,
      type: 'workflowEdge',
      animated: true,
    },
    {
      id: `e-${draggedNodeId}-${liveTargetEdge.target}-${Date.now() + 2}`,
      source: draggedNodeId,
      target: liveTargetEdge.target,
      type: 'workflowEdge',
      animated: true,
      className: 'stroke-zinc-400 dark:stroke-zinc-600',
      data: {},
    },
  ];

  return layoutWorkflowGraph(nodes, nextEdges);
}

/**
 * Detaches a node from its current slot (healing its old gap) and appends it after targetNodeId.
 */
export function moveNodeAfter(
  nodes: Node[],
  edges: Edge[],
  draggedNodeId: string,
  targetNodeId: string
): { nodes: Node[]; edges: Edge[] } {
  if (draggedNodeId === targetNodeId) return layoutWorkflowGraph(nodes, edges);
  const draggedNode = nodes.find((n) => n.id === draggedNodeId);
  if (!draggedNode || (draggedNode.data as any)?.type === 'START') {
    return layoutWorkflowGraph(nodes, edges);
  }

  const inEdges = edges.filter((e) => e.target === draggedNodeId && !(e.data as any)?.isBackEdge);
  const outEdges = edges.filter((e) => e.source === draggedNodeId && !(e.data as any)?.isBackEdge);
  let nextEdges = edges.filter((e) => e.source !== draggedNodeId && e.target !== draggedNodeId);

  if (inEdges.length === 1 && outEdges.length === 1) {
    const parentId = inEdges[0].source;
    const childId = outEdges[0].target;
    const alreadyConnected = nextEdges.some((e) => e.source === parentId && e.target === childId);
    if (parentId !== childId && !alreadyConnected) {
      nextEdges = [
        ...nextEdges,
        {
          ...inEdges[0],
          id: `e-${parentId}-${childId}-${Date.now()}`,
          source: parentId,
          target: childId,
          type: 'workflowEdge',
          animated: true,
        },
      ];
    }
  }

  nextEdges = [
    ...nextEdges,
    {
      id: `e-${targetNodeId}-${draggedNodeId}-${Date.now() + 1}`,
      source: targetNodeId,
      target: draggedNodeId,
      type: 'workflowEdge',
      animated: true,
      className: 'stroke-zinc-400 dark:stroke-zinc-600',
      data: {},
    },
  ];

  return layoutWorkflowGraph(nodes, nextEdges);
}

/**
 * Finds the nearest snap drop slot (edge midpoint or leaf node tail) to a flow-space point.
 */
export function findNearestDropTarget(
  point: { x: number; y: number },
  nodes: Node[],
  edges: Edge[],
  draggedNodeId?: string,
  maxDistance = 96
): DropTarget | null {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let best: { target: DropTarget; dist: number } | null = null;

  // Check edge midpoints
  for (const edge of edges) {
    if ((edge.data as any)?.isBackEdge) continue;
    if (draggedNodeId && (edge.source === draggedNodeId || edge.target === draggedNodeId)) {
      continue;
    }
    const src = nodeMap.get(edge.source);
    const tgt = nodeMap.get(edge.target);
    if (!src || !tgt) continue;

    const sx = src.position.x + NODE_WIDTH / 2;
    const sy = src.position.y + NODE_HEIGHT;
    const tx = tgt.position.x + NODE_WIDTH / 2;
    const ty = tgt.position.y;
    const mx = (sx + tx) / 2;
    const my = (sy + ty) / 2;

    const dist = Math.hypot(point.x - mx, point.y - my);
    if (dist <= maxDistance && (!best || dist < best.dist)) {
      best = { target: { type: 'edge', id: edge.id }, dist };
    }
  }

  // Check leaf nodes (non-END nodes with no forward outgoing edge)
  for (const node of nodes) {
    if (node.type === 'workflowZone') continue;
    if (draggedNodeId && node.id === draggedNodeId) continue;
    const data = node.data as any;
    if (!data?.isLeaf) continue;

    const tailX = node.position.x + NODE_WIDTH / 2;
    const tailY = node.position.y + NODE_HEIGHT + 36;
    const dist = Math.hypot(point.x - tailX, point.y - tailY);
    if (dist <= maxDistance && (!best || dist < best.dist)) {
      best = { target: { type: 'node', id: node.id }, dist };
    }
  }

  return best?.target ?? null;
}
