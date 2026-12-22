import { Node, Edge, MarkerType } from '@xyflow/react';
import { SystemMapEntityNode, SystemMapEdgeData, SystemMapZone } from './types';

const CARD_W = 248;
const CARD_H = 92;
const GAP_X = 48;
const GAP_Y = 26;
const ZONE_PAD_X = 32;
const ZONE_PAD_TOP = 72;
const ZONE_PAD_BOTTOM = 32;
const ZONE_GAP_X = 76;

const EDGE_COLORS: Record<SystemMapEdgeData['kind'], string> = {
  data_link: '#6366f1',  // indigo
  intake: '#0ea5e9',     // sky
  trigger: '#f59e0b',    // amber
  sync: '#10b981',       // emerald
  outbound: '#ec4899',   // pink
  ai: '#8b5cf6',         // violet
  experience: '#64748b', // slate
  governance: '#f43f5e', // rose
};

export interface BuiltArchitectureGraph {
  nodes: Node[];
  edges: Edge[];
}

/**
 * Builds the 3-zone spatial architecture layout:
 *   [Outside Aurora: Inbound]  -->  [Inside Aurora (Data | Logic & AI | Experience)]  -->  [Outside Aurora: External Services]
 *
 * Uses clean column bands inside each zone so non-technical users can read the system left-to-right
 * without overlapping cards or chaotic hairball routing.
 */
export function buildArchitectureLayout(
  rawNodes: SystemMapEntityNode[],
  rawEdges: SystemMapEdgeData[],
  options: {
    selectedNodeId: string | null;
    connectedIds: Set<string>;
    connectionCounts: Map<string, number>;
  }
): BuiltArchitectureGraph {
  const { selectedNodeId, connectedIds, connectionCounts } = options;

  const byZone: Record<SystemMapZone, SystemMapEntityNode[]> = {
    external_in: [],
    internal: [],
    external_out: [],
  };

  for (const n of rawNodes) {
    byZone[n.zone].push(n);
  }

  const rfNodes: Node[] = [];
  let cursorX = 40;

  // Helper to lay out a single-column or multi-column zone
  const layoutColumnGroup = (
    zoneId: string,
    zoneTitle: string,
    zoneSubtitle: string,
    zoneVariant: 'external_in' | 'internal' | 'external_out',
    columns: Array<{ title: string; items: SystemMapEntityNode[] }>
  ) => {
    const nonEmptyCols = columns.filter((c) => c.items.length > 0);
    if (nonEmptyCols.length === 0) return;

    const maxRows = Math.max(...nonEmptyCols.map((c) => c.items.length), 1);
    const innerWidth = nonEmptyCols.length * CARD_W + (nonEmptyCols.length - 1) * GAP_X;
    const innerHeight = maxRows * CARD_H + (maxRows - 1) * GAP_Y;
    const zoneWidth = innerWidth + ZONE_PAD_X * 2;
    const zoneHeight = innerHeight + ZONE_PAD_TOP + ZONE_PAD_BOTTOM;

    // Parent Zone Group Node
    rfNodes.push({
      id: zoneId,
      type: 'zoneGroup',
      position: { x: cursorX, y: 40 },
      draggable: false,
      selectable: false,
      style: {
        width: zoneWidth,
        height: zoneHeight,
        zIndex: 0,
      },
      data: {
        title: zoneTitle,
        subtitle: zoneSubtitle,
        variant: zoneVariant,
        count: nonEmptyCols.reduce((acc, c) => acc + c.items.length, 0),
        columnHeaders: nonEmptyCols.length > 1 ? nonEmptyCols.map((c) => c.title) : undefined,
      },
    });

    nonEmptyCols.forEach((col, colIdx) => {
      const colX = ZONE_PAD_X + colIdx * (CARD_W + GAP_X);
      col.items.forEach((item, rowIdx) => {
        const y = ZONE_PAD_TOP + rowIdx * (CARD_H + GAP_Y);
        const isDimmed = Boolean(selectedNodeId && !connectedIds.has(item.id));
        const isSelected = selectedNodeId === item.id;

        rfNodes.push({
          id: item.id,
          type: 'systemEntity',
          parentId: zoneId,
          extent: 'parent',
          position: { x: colX, y },
          style: { width: CARD_W, zIndex: 10 },
          data: {
            entity: item,
            connectionCount: connectionCounts.get(item.id) || 0,
            isSelected,
            isDimmed,
          },
        });
      });
    });

    cursorX += zoneWidth + ZONE_GAP_X;
  };

  // Zone 1: Outside Aurora — Inbound & Public
  layoutColumnGroup(
    'zone:external_in',
    'Outside Aurora · Inputs & Channels',
    'Portals, forms, email, and external APIs feeding into Aurora',
    'external_in',
    [{ title: 'Inbound', items: byZone.external_in }]
  );

  // Zone 2: Inside Aurora (organized into 3 clear bands: Data | Logic & AI | Experience)
  const internalData = byZone.internal.filter((n) => n.band === 'data');
  const internalLogic = byZone.internal.filter((n) => n.band === 'logic');
  const internalExp = byZone.internal.filter((n) => n.band === 'experience');

  layoutColumnGroup(
    'zone:internal',
    'Inside Aurora Tenancy',
    'Your data modules, automations, workflows, AI agents, and staff workspaces',
    'internal',
    [
      { title: 'Core Data', items: internalData },
      { title: 'Logic, Processes & AI', items: internalLogic },
      { title: 'Staff Experience', items: internalExp },
    ]
  );

  // Zone 3: Outside Aurora — External Services & Outbound
  layoutColumnGroup(
    'zone:external_out',
    'Outside Aurora · External Services',
    'Third-party integrations, payment gateways, AI models, and webhooks',
    'external_out',
    [{ title: 'External Services', items: byZone.external_out }]
  );

  const visibleNodeIds = new Set(rawNodes.map((n) => n.id));
  const rfEdges: Edge[] = rawEdges
    .filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
    .map((e) => {
      const color = EDGE_COLORS[e.kind] || '#6366f1';
      const isHighlighted =
        !selectedNodeId || e.source === selectedNodeId || e.target === selectedNodeId;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        label: isHighlighted ? e.plainLabel : undefined,
        animated: Boolean(e.animated && isHighlighted),
        style: {
          stroke: color,
          strokeWidth: isHighlighted ? (selectedNodeId ? 2.5 : 1.75) : 1,
          opacity: isHighlighted ? 0.92 : 0.12,
        },
        labelStyle: {
          fontSize: 10,
          fontWeight: 600,
          fill: '#52525b',
        },
        labelBgStyle: {
          fill: '#ffffff',
          fillOpacity: 0.9,
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color,
          width: 16,
          height: 16,
        },
      };
    });

  return { nodes: rfNodes, edges: rfEdges };
}
