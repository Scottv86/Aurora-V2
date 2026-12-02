import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Node,
  Edge,
  NodeProps,
  } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import {
  Plus,
  Eye,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Wrench,
  X,
  Lock,
  Boxes,
  FolderTree,
  LayoutGrid,
} from 'lucide-react';
import {
  SolutionArtifact,
  SolutionArtifactOrigin,
  SolutionComponentColumn,
  PinnedChatContext,
} from '../../../types/solutions';
import {
  getComponentMeta,
  getOriginBadgeMeta,
  normalizeArtifactType,
} from './solutionComponentCatalog';
import { SolutionAuditFindingUI, SolutionAuditReportUI } from './SolutionComponentsGrid';
import { isArtifactPreviewable } from './SolutionExplorerTree';
import { cn } from '../../../lib/utils';
import { AuroraSpinner } from '../../UI/Primitives';

const NODE_WIDTH = 228;
const NODE_HEIGHT = 86;

const COLUMN_BADGE_STYLES: Record<SolutionComponentColumn, string> = {
  INTERFACES_OUTPUTS:
    'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-500/30',
  DATA_LOGIC:
    'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-500/30',
  PROCESS_AI:
    'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-200/70 dark:border-violet-500/30',
};

const ORIGIN_FILTERS: Array<{ id: 'ALL' | SolutionArtifactOrigin; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'CORE', label: 'Core' },
  { id: 'TEMPLATE', label: 'Blueprint' },
  { id: 'AI_GEN', label: 'AI Gen' },
  { id: 'CUSTOM', label: 'Custom' },
];

interface SolutionNodeData extends Record<string, unknown> {
  artifact: SolutionArtifact;
  auditSeverity?: 'CRITICAL' | 'WARNING' | 'SUGGESTION';
  isDimmed?: boolean;
}

type SolutionFlowNode = Node<SolutionNodeData, 'solutionNode'>;

function getArtifactQuickStat(art: SolutionArtifact): string {
  const c = art.content || {};
  const type = normalizeArtifactType(art.type);
  if (type === 'MODULE' && Array.isArray(c.fields)) {
    return `${c.fields.length} ${c.fields.length === 1 ? 'field' : 'fields'}`;
  }
  if (type === 'FORM' && Array.isArray(c.fields)) {
    return `${c.fields.length} ${c.fields.length === 1 ? 'input' : 'inputs'}`;
  }
  if (type === 'WORKFLOW' && Array.isArray(c.nodes || c.stages)) {
    const n = (c.nodes || c.stages).length;
    return `${n} ${n === 1 ? 'step' : 'steps'}`;
  }
  if (type === 'NAVIGATION' && Array.isArray(c.items)) {
    return `${c.items.length} links`;
  }
  return art.description || getComponentMeta(art.type).description;
}

const SolutionComponentNode: React.FC<NodeProps<SolutionFlowNode>> = ({ data, selected }) => {
  const { artifact, auditSeverity, isDimmed } = data;
  const meta = getComponentMeta(artifact.type);
  const originMeta = getOriginBadgeMeta(artifact.origin);
  const Icon = meta.icon;
  const statLine = getArtifactQuickStat(artifact);

  return (
    <div
      className={cn(
        'relative w-[228px] rounded-xl bg-white dark:bg-zinc-900 border px-3 py-2.5 transition-all cursor-pointer select-none',
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-md'
          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-xs hover:shadow-sm',
        isDimmed && !selected && 'opacity-40'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />

      {/* Audit severity dot */}
      {auditSeverity && auditSeverity !== 'SUGGESTION' && (
        <span
          className={cn(
            'absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-zinc-900',
            auditSeverity === 'CRITICAL' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white'
          )}
          title={auditSeverity === 'CRITICAL' ? 'Critical audit issue' : 'Audit warning'}
        >
          {auditSeverity === 'CRITICAL' ? <AlertCircle size={10} /> : <AlertTriangle size={10} />}
        </span>
      )}

      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5',
            COLUMN_BADGE_STYLES[meta.column]
          )}
        >
          <Icon size={15} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {meta.singularLabel}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-medium border shrink-0',
                originMeta.className
              )}
            >
              {artifact.isSharedCore && <Lock size={8} />}
              {originMeta.label}
            </span>
          </div>

          <p
            className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate mt-0.5"
            title={artifact.name}
          >
            {artifact.name}
          </p>

          <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
            {statLine}
          </p>
        </div>
      </div>
    </div>
  );
};

const nodeTypes = {
  solutionNode: SolutionComponentNode,
};

/**
 * Infers directional relationships between Solution artifacts from explicit
 * dependencies, linkedModuleId, and content references.
 */
function inferSolutionEdges(artifacts: SolutionArtifact[]): Array<{ source: string; target: string; label?: string }> {
  const byId = new Map<string, SolutionArtifact>();
  const bySlug = new Map<string, SolutionArtifact>();
  const byName = new Map<string, SolutionArtifact>();

  for (const a of artifacts) {
    byId.set(a.id, a);
    if (a.slug) bySlug.set(a.slug.toLowerCase(), a);
    byName.set(a.name.toLowerCase(), a);
  }

  const resolveRef = (ref?: string | null): SolutionArtifact | undefined => {
    if (!ref || typeof ref !== 'string') return undefined;
    return byId.get(ref) || bySlug.get(ref.toLowerCase()) || byName.get(ref.toLowerCase());
  };

  const edgeMap = new Map<string, { source: string; target: string; label?: string }>();
  const addEdge = (sourceId: string, targetId: string, label?: string) => {
    if (sourceId === targetId) return;
    const key = `${sourceId}->${targetId}`;
    const reverseKey = `${targetId}->${sourceId}`;
    if (!edgeMap.has(key) && !edgeMap.has(reverseKey)) {
      edgeMap.set(key, { source: sourceId, target: targetId, label });
    }
  };

  for (const art of artifacts) {
    const col = getComponentMeta(art.type).column;
    const content = art.content || {};

    // 1. Explicit dependencies
    if (Array.isArray(art.dependencies)) {
      for (const depRef of art.dependencies) {
        const target = resolveRef(depRef);
        if (target) {
          addEdge(art.id, target.id);
        }
      }
    }

    // 2. linkedModuleId (Interfaces -> Module, Module -> Process/AI)
    const linkedMod =
      resolveRef(art.linkedModuleId) ||
      resolveRef(content.moduleId) ||
      resolveRef(content.targetModuleId) ||
      resolveRef(content.sourceModuleId);

    if (linkedMod) {
      if (col === 'PROCESS_AI') {
        addEdge(linkedMod.id, art.id);
      } else {
        addEdge(art.id, linkedMod.id);
      }
    }

    // 3. Direct form / workflow / queue links in content
    for (const refKey of ['formId', 'workflowId', 'queueId', 'reportId', 'pageId']) {
      const target = resolveRef(content[refKey]);
      if (target) {
        addEdge(art.id, target.id);
      }
    }

    // 4. Navigation items
    if (normalizeArtifactType(art.type) === 'NAVIGATION' && Array.isArray(content.items)) {
      for (const item of content.items) {
        const target = resolveRef(item?.targetId || item?.id);
        if (target) {
          addEdge(art.id, target.id);
        }
      }
    }

    // 5. Role / Permission policies referencing modules
    if (normalizeArtifactType(art.type) === 'PERMISSION') {
      const modPerms = content.modulePermissions || content.policies;
      if (modPerms && typeof modPerms === 'object') {
        for (const key of Object.keys(modPerms)) {
          const target = resolveRef(key);
          if (target) addEdge(art.id, target.id);
        }
      }
    }
  }

  return Array.from(edgeMap.values());
}

/**
 * Computes clean positions: uses dagre LR for connected components and
 * neatly arranges nodes into architectural tier columns when unlinked.
 */
function computeGraphLayout(
  artifacts: SolutionArtifact[],
  rawEdges: Array<{ source: string; target: string; label?: string }>
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (artifacts.length === 0) return positions;

  const connectedIds = new Set<string>();
  for (const e of rawEdges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }

  let maxConnectedY = 0;

  if (connectedIds.size > 0) {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', nodesep: 32, ranksep: 92, marginx: 40, marginy: 40 });

    for (const art of artifacts) {
      if (connectedIds.has(art.id)) {
        g.setNode(art.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
      }
    }
    for (const e of rawEdges) {
      g.setEdge(e.source, e.target);
    }

    dagre.layout(g);

    for (const id of connectedIds) {
      const pos = g.node(id);
      if (pos) {
        const x = pos.x - NODE_WIDTH / 2;
        const y = pos.y - NODE_HEIGHT / 2;
        positions.set(id, { x, y });
        if (y + NODE_HEIGHT > maxConnectedY) {
          maxConnectedY = y + NODE_HEIGHT;
        }
      }
    }
  }

  // Arrange any unlinked artifacts cleanly into architectural tier columns
  const unlinked = artifacts.filter((a) => !connectedIds.has(a.id));
  if (unlinked.length > 0) {
    const colOrder: SolutionComponentColumn[] = [
      'INTERFACES_OUTPUTS',
      'DATA_LOGIC',
      'PROCESS_AI',
    ];
    const startY = connectedIds.size > 0 ? maxConnectedY + 64 : 48;
    const colWidth = NODE_WIDTH + 72;
    const rowHeight = NODE_HEIGHT + 24;

    colOrder.forEach((colId, colIdx) => {
      const colItems = unlinked.filter((a) => getComponentMeta(a.type).column === colId);
      colItems.forEach((art, rowIdx) => {
        positions.set(art.id, {
          x: 48 + colIdx * colWidth,
          y: startY + rowIdx * rowHeight,
        });
      });
    });
  }

  return positions;
}

export interface SolutionArchitectureMapProps {
  artifacts: SolutionArtifact[];
  selectedArtifactId: string | null;
  onSelectArtifactId: (id: string | null) => void;
  onPreviewArtifact: (artifact: SolutionArtifact) => void;
  onEditInBuilder: (artifact: SolutionArtifact) => void;
  onAskAI: (ctx: PinnedChatContext) => void;
  onRemoveArtifact: (id: string) => void;
  onOpenAddModal: () => void;
  isTreeOpen: boolean;
  onToggleTree: () => void;
  onRunAudit?: () => Promise<SolutionAuditReportUI | null>;
  onApplyAutoFix?: (repaired: SolutionArtifact[]) => void;
  onAskAIToFixFindings?: (findings: SolutionAuditFindingUI[]) => void;
  auditReport: SolutionAuditReportUI | null;
  onSetAuditReport: (report: SolutionAuditReportUI | null) => void;
}

const SolutionArchitectureMapInner: React.FC<SolutionArchitectureMapProps> = ({
  artifacts,
  selectedArtifactId,
  onSelectArtifactId,
  onPreviewArtifact,
  onEditInBuilder,
  onAskAI,
  onRemoveArtifact,
  onOpenAddModal,
  isTreeOpen,
  onToggleTree,
  onRunAudit,
  onApplyAutoFix,
  onAskAIToFixFindings,
  auditReport,
  onSetAuditReport,
}) => {
  const { fitView, setCenter, getNode } = useReactFlow();
  const [originFilter, setOriginFilter] = useState<'ALL' | SolutionArtifactOrigin>('ALL');
  const [auditing, setAuditing] = useState(false);

  const visibleArtifacts = useMemo(() => {
    return artifacts.filter((art) => {
      if (art.id.startsWith('art_spec_') || art.name.toLowerCase() === 'solution design') {
        return false;
      }
      if (originFilter === 'ALL') return true;
      return (art.origin || 'AI_GEN') === originFilter;
    });
  }, [artifacts, originFilter]);

  const findingsByArtifactId = useMemo(() => {
    const map = new Map<string, 'CRITICAL' | 'WARNING' | 'SUGGESTION'>();
    if (!auditReport) return map;
    for (const f of auditReport.findings) {
      if (!f.artifactId) continue;
      const prev = map.get(f.artifactId);
      if (
        !prev ||
        f.severity === 'CRITICAL' ||
        (f.severity === 'WARNING' && prev === 'SUGGESTION')
      ) {
        map.set(f.artifactId, f.severity);
      }
    }
    return map;
  }, [auditReport]);

  const rawEdges = useMemo(() => inferSolutionEdges(visibleArtifacts), [visibleArtifacts]);

  const connectedToSelected = useMemo(() => {
    if (!selectedArtifactId) return null;
    const set = new Set<string>([selectedArtifactId]);
    for (const e of rawEdges) {
      if (e.source === selectedArtifactId) set.add(e.target);
      if (e.target === selectedArtifactId) set.add(e.source);
    }
    return set;
  }, [selectedArtifactId, rawEdges]);

  const buildNodesAndEdges = useCallback(() => {
    const positions = computeGraphLayout(visibleArtifacts, rawEdges);

    const nextNodes: SolutionFlowNode[] = visibleArtifacts.map((art) => {
      const pos = positions.get(art.id) || { x: 48, y: 48 };
      return {
        id: art.id,
        type: 'solutionNode',
        position: pos,
        selected: art.id === selectedArtifactId,
        data: {
          artifact: art,
          auditSeverity: findingsByArtifactId.get(art.id),
          isDimmed: connectedToSelected ? !connectedToSelected.has(art.id) : false,
        },
      };
    });

    const nextEdges: Edge[] = rawEdges.map((e) => {
      const isHighlighted =
        selectedArtifactId &&
        (e.source === selectedArtifactId || e.target === selectedArtifactId);
      return {
        id: `edge_${e.source}_${e.target}`,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: Boolean(isHighlighted),
        style: {
          stroke: isHighlighted ? '#6366f1' : '#a1a1aa',
          strokeWidth: isHighlighted ? 2 : 1.25,
          opacity: selectedArtifactId ? (isHighlighted ? 1 : 0.25) : 0.65,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: isHighlighted ? '#6366f1' : '#a1a1aa',
        },
      };
    });

    return { nextNodes, nextEdges };
  }, [visibleArtifacts, rawEdges, selectedArtifactId, findingsByArtifactId, connectedToSelected]);

  const [nodes, setNodes, onNodesChange] = useNodesState<SolutionFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  // Rebuild layout when artifacts or originFilter changes
  const layoutSignature = useMemo(
    () => `${originFilter}:${visibleArtifacts.map((a) => `${a.id}:${a.name}:${a.type}`).join('|')}`,
    [originFilter, visibleArtifacts]
  );

  useEffect(() => {
    const { nextNodes, nextEdges } = buildNodesAndEdges();
    setNodes(nextNodes);
    setEdges(nextEdges);
    const t = window.setTimeout(() => {
      fitView({ padding: 0.22, duration: 240, maxZoom: 1.1 });
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutSignature]);

  // Update selection/audit/edge highlight states without resetting dragged positions
  useEffect(() => {
    setNodes((curr) =>
      curr.map((n) => ({
        ...n,
        selected: n.id === selectedArtifactId,
        data: {
          ...n.data,
          auditSeverity: findingsByArtifactId.get(n.id),
          isDimmed: connectedToSelected ? !connectedToSelected.has(n.id) : false,
        },
      }))
    );

    setEdges(
      rawEdges.map((e) => {
        const isHighlighted =
          selectedArtifactId &&
          (e.source === selectedArtifactId || e.target === selectedArtifactId);
        return {
          id: `edge_${e.source}_${e.target}`,
          source: e.source,
          target: e.target,
          type: 'smoothstep',
          animated: Boolean(isHighlighted),
          style: {
            stroke: isHighlighted ? '#6366f1' : '#a1a1aa',
            strokeWidth: isHighlighted ? 2 : 1.25,
            opacity: selectedArtifactId ? (isHighlighted ? 1 : 0.25) : 0.65,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: isHighlighted ? '#6366f1' : '#a1a1aa',
          },
        };
      })
    );
  }, [selectedArtifactId, findingsByArtifactId, connectedToSelected, rawEdges, setNodes, setEdges]);

  // Pan smoothly to node when selected externally (e.g. from Explorer Tree)
  useEffect(() => {
    if (!selectedArtifactId) return;
    const node = getNode(selectedArtifactId);
    if (node) {
      setCenter(
        node.position.x + NODE_WIDTH / 2,
        node.position.y + NODE_HEIGHT / 2,
        { zoom: 1, duration: 300 }
      );
    }
  }, [selectedArtifactId, getNode, setCenter]);

  const handleAutoLayout = () => {
    const { nextNodes, nextEdges } = buildNodesAndEdges();
    setNodes(nextNodes);
    setEdges(nextEdges);
    window.setTimeout(() => fitView({ padding: 0.22, duration: 260, maxZoom: 1.1 }), 20);
  };

  const handleAuditClick = async () => {
    if (!onRunAudit || auditing) return;
    setAuditing(true);
    try {
      const report = await onRunAudit();
      if (report) onSetAuditReport(report);
    } finally {
      setAuditing(false);
    }
  };

  const selectedArtifact = useMemo(
    () => visibleArtifacts.find((a) => a.id === selectedArtifactId) || null,
    [visibleArtifacts, selectedArtifactId]
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
      {/* Aligned 48px Map Sub-Toolbar */}
      <div className="h-12 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Tree Toggle + Origin Filter Pills */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleTree}
            className={cn(
              'h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0',
              isTreeOpen
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            )}
            title={isTreeOpen ? 'Hide Solution Tree' : 'Show Solution Tree'}
          >
            <FolderTree size={13} />
            <span className="hidden xl:inline">Tree</span>
          </button>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg overflow-x-auto">
            {ORIGIN_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOriginFilter(f.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer shrink-0',
                  originFilter === f.id
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Auto-Layout · Audit · Add Component */}
        <div className="flex items-center gap-2 shrink-0">
          {visibleArtifacts.length > 0 && (
            <button
              type="button"
              onClick={handleAutoLayout}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Reset layout & fit to view"
            >
              <LayoutGrid size={13} />
              <span className="hidden xl:inline">Auto-layout</span>
            </button>
          )}

          {onRunAudit && artifacts.length > 0 && (
            <button
              type="button"
              onClick={handleAuditClick}
              disabled={auditing}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Check for unlinked forms, missing PII role masks, and workflow drift"
            >
              {auditing ? (
                <AuroraSpinner size={13} className="text-indigo-500" />
              ) : (
                <ShieldCheck size={13} className="text-indigo-500" />
              )}
              <span>{auditing ? 'Auditing...' : 'Audit'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddModal}
            className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={13} />
            <span>Add Component</span>
          </button>
        </div>
      </div>

      {/* Collapsible Audit Results Banner */}
      {auditReport && (
        <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/90 shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              {auditReport.findings.length === 0 ? (
                <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle size={14} className="text-amber-500 shrink-0" />
              )}
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                Solution Integrity Score: {auditReport.score}/100
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {auditReport.findings.length === 0
                  ? 'All forms, roles, workflows, and modules are cleanly wired.'
                  : `${auditReport.findings.length} finding(s) detected`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {auditReport.autoFixCount > 0 && onApplyAutoFix && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyAutoFix(auditReport.repairedArtifacts);
                    onSetAuditReport(null);
                  }}
                  className="h-7 px-2.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Wrench size={11} />
                  Auto-Fix {auditReport.autoFixCount}
                </button>
              )}
              {auditReport.findings.length > 0 && onAskAIToFixFindings && (
                <button
                  type="button"
                  onClick={() => {
                    onAskAIToFixFindings(auditReport.findings);
                    onSetAuditReport(null);
                  }}
                  className="h-7 px-2.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-indigo-600 dark:text-indigo-400 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles size={11} />
                  Ask AI to Fix
                </button>
              )}
              <button
                type="button"
                onClick={() => onSetAuditReport(null)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                title="Dismiss audit"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {auditReport.findings.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {auditReport.findings.map((f, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => f.artifactId && onSelectArtifactId(f.artifactId)}
                  className={cn(
                    'text-left text-[11px] px-2 py-1 rounded-md border flex items-center gap-1.5 transition-colors',
                    f.artifactId && 'cursor-pointer hover:border-indigo-400',
                    f.severity === 'CRITICAL'
                      ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300'
                  )}
                >
                  <span className="font-semibold">{f.artifactName || f.code}:</span>
                  <span className="truncate max-w-[320px]">{f.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Visual Graph Canvas */}
      <div className="flex-1 relative min-h-0">
        {visibleArtifacts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 shadow-xs">
              <Boxes size={22} />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              {artifacts.length === 0
                ? 'Your solution map is empty'
                : 'No components match this filter'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mt-1.5 leading-relaxed">
              {artifacts.length === 0
                ? 'Describe your system in Solution Chat on the left, or add modules, forms, workflows, and pages to see them connected here.'
                : 'Try switching back to "All" to view every component in your solution.'}
            </p>
            {artifacts.length === 0 && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="mt-4 h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Component</span>
              </button>
            )}
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, node) => onSelectArtifactId(node.id)}
            onNodeDoubleClick={(_, node) => {
              const art = node.data.artifact;
              if (isArtifactPreviewable(art)) {
                onPreviewArtifact(art);
              } else {
                onEditInBuilder(art);
              }
            }}
            onPaneClick={() => onSelectArtifactId(null)}
            fitView
            fitViewOptions={{ padding: 0.22, maxZoom: 1.1 }}
            minZoom={0.25}
            maxZoom={1.75}
            proOptions={{ hideAttribution: true }}
            className="bg-zinc-100/70 dark:bg-zinc-950"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.2}
              className="!opacity-70"
              color="#a1a1aa"
            />
            <Controls
              showInteractive={false}
              className="!bg-white dark:!bg-zinc-900 !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-sm overflow-hidden [&>button]:!bg-white dark:[&>button]:!bg-zinc-900 [&>button]:!border-zinc-200 dark:[&>button]:!border-zinc-800 [&>button]:!text-zinc-600 dark:[&>button]:!text-zinc-300 hover:[&>button]:!bg-zinc-50 dark:hover:[&>button]:!bg-zinc-800"
            />
            <MiniMap
              pannable
              zoomable
              className="!bg-white/90 dark:!bg-zinc-900/90 !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-sm"
              nodeColor={(n) => {
                const art = (n.data as SolutionNodeData)?.artifact;
                if (!art) return '#6366f1';
                const col = getComponentMeta(art.type).column;
                if (col === 'INTERFACES_OUTPUTS') return '#0ea5e9';
                if (col === 'PROCESS_AI') return '#8b5cf6';
                return '#6366f1';
              }}
              maskColor="rgba(24, 24, 27, 0.08)"
            />

            {/* Subtle Legend / Hint Pill */}
            <Panel position="top-left" className="!m-3">
              <div className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-zinc-900/90 backdrop-blur border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-3 shadow-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  Interfaces
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  Data &amp; Logic
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-500" />
                  Process &amp; AI
                </span>
                <span className="hidden md:inline text-zinc-400 dark:text-zinc-500 border-l border-zinc-200 dark:border-zinc-700 pl-3">
                  Double-click a node to open
                </span>
              </div>
            </Panel>

            {/* Floating Action Bar for Selected Node */}
            {selectedArtifact && (
              <Panel position="bottom-center" className="!mb-4">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg">
                  {(() => {
                    const meta = getComponentMeta(selectedArtifact.type);
                    const Icon = meta.icon;
                    const previewable = isArtifactPreviewable(selectedArtifact);
                    return (
                      <>
                        <div className="flex items-center gap-2 pr-2 border-r border-zinc-200 dark:border-zinc-800 max-w-[200px]">
                          <Icon size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                              {selectedArtifact.name}
                            </p>
                            <p className="text-[10px] text-zinc-400 truncate">
                              {meta.singularLabel}
                            </p>
                          </div>
                        </div>

                        {previewable && (
                          <button
                            type="button"
                            onClick={() => onPreviewArtifact(selectedArtifact)}
                            className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Eye size={12} />
                            <span>Preview</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditInBuilder(selectedArtifact)}
                          className={cn(
                            'h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                            previewable
                              ? 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          )}
                        >
                          <SlidersHorizontal size={12} />
                          <span>Edit in Studio</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onAskAI({
                              artifactId: selectedArtifact.id,
                              artifactType: selectedArtifact.type,
                              label: selectedArtifact.name,
                            })
                          }
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles size={12} />
                          <span>Ask AI</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onRemoveArtifact(selectedArtifact.id);
                            onSelectArtifactId(null);
                          }}
                          className="h-7 w-7 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer"
                          title="Remove from Solution"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    );
                  })()}
                </div>
              </Panel>
            )}
          </ReactFlow>
        )}
      </div>
    </div>
  );
};

export const SolutionArchitectureMap: React.FC<SolutionArchitectureMapProps> = (props) => (
  <ReactFlowProvider>
    <SolutionArchitectureMapInner {...props} />
  </ReactFlowProvider>
);
