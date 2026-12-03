import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  useReactFlow,
  useViewport,
  PanOnScrollMode,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Search,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Map as MapIcon,
  Crosshair,
  ChevronRight,
  ChevronLeft,
  Download,
  GitFork,
  Network,
  LayoutGrid,
  ArrowDownUp,
  ArrowLeftRight,
  Lock,
  Unlock,
  ChevronsDownUp,
  ChevronsUpDown,
  Briefcase,
  Users,
  Cpu,
  FileSpreadsheet,
  FileImage,
  FileCode2,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { PageLoader } from '../../UI/PageLoader';
import { useOrgGraph } from '../../../hooks/useOrgGraph';
import {
  buildOrgLayout,
  NODE_DIMS,
  wouldCreateCycle,
  type EntityFilter,
  type OrgLens,
  type OrgOrientation,
  type SlotFilter,
} from './OrgVisualizer/orgLayout';
import {
  MemberNode,
  OrgRootNode,
  PositionNode,
  SectionHeaderNode,
  TeamNode,
} from './OrgVisualizer/OrgNodes';
import { OrgEdge } from './OrgVisualizer/OrgEdge';
import { OrgLeftPanel } from './OrgVisualizer/OrgLeftPanel';
import { OrgInspectorPanel } from './OrgVisualizer/OrgInspectorPanel';
import { exportOrgCsv, exportOrgPng, exportOrgSvg } from './OrgVisualizer/orgExport';

const nodeTypes = {
  orgRootNode: OrgRootNode,
  sectionHeaderNode: SectionHeaderNode,
  positionNode: PositionNode,
  teamNode: TeamNode,
  memberNode: MemberNode,
};

const edgeTypes = {
  orgEdge: OrgEdge,
};

const OrgVisualizerInner: React.FC = () => {
  const {
    graph,
    loading,
    refetch,
    reparentPosition,
    createSubordinatePosition,
    assignMember,
  } = useOrgGraph();

  const reactFlow = useReactFlow();
  const { zoom } = useViewport();

  // Studio state
  const [lens, setLens] = useState<OrgLens>('reporting');
  const [orientation, setOrientation] = useState<OrgOrientation>('TB');
  const [showTeamNodes, setShowTeamNodes] = useState(true);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [focusedPositionId, setFocusedPositionId] = useState<string | null>(null);
  const [activeTeamFilterId, setActiveTeamFilterId] = useState<string | null>(null);
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all');
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [editMode, setEditMode] = useState(false);

  // Panels & UI overlays
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  // Drag-to-reparent state
  const [dropTargetNodeId, setDropTargetNodeId] = useState<string | null>(null);
  const hasCenteredOnceRef = useRef(false);

  const handleToggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setRightOpen(true);
  }, []);

  const handleAddSubordinate = useCallback((positionId: string) => {
    setSelectedNodeId(`pos:${positionId}`);
    setRightOpen(true);
  }, []);

  // Build deterministic Dagre layout
  const { nodes, edges } = useMemo(() => {
    if (!graph) return { nodes: [], edges: [] };
    return buildOrgLayout({
      graph,
      lens,
      orientation,
      showTeamNodes,
      collapsedIds,
      focusedPositionId,
      activeTeamFilterId,
      entityFilter,
      slotFilter,
      selectedNodeId,
      dropTargetNodeId,
      editMode,
      onToggleCollapse: handleToggleCollapse,
      onAddSubordinate: handleAddSubordinate,
      onSelectNode: handleSelectNode,
    });
  }, [
    graph,
    lens,
    orientation,
    showTeamNodes,
    collapsedIds,
    focusedPositionId,
    activeTeamFilterId,
    entityFilter,
    slotFilter,
    selectedNodeId,
    dropTargetNodeId,
    editMode,
    handleToggleCollapse,
    handleAddSubordinate,
    handleSelectNode,
  ]);

  const fitCanvas = useCallback(
    (duration = 280) => {
      requestAnimationFrame(() => {
        reactFlow.fitView({ padding: 0.16, maxZoom: 1, minZoom: 0.25, duration });
      });
    },
    [reactFlow]
  );

  // Fit on first load and whenever lens / orientation / focus changes
  useEffect(() => {
    if (!graph || nodes.length === 0) return;
    if (!hasCenteredOnceRef.current) {
      hasCenteredOnceRef.current = true;
      fitCanvas(0);
    }
  }, [graph, nodes.length, fitCanvas]);

  useEffect(() => {
    if (hasCenteredOnceRef.current && nodes.length > 0) {
      fitCanvas(240);
    }
  }, [lens, orientation, showTeamNodes, focusedPositionId, fitCanvas]);

  // Escape exits fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  // Jump-to-node helper
  const jumpToNode = useCallback(
    (nodeId: string, switchLens?: OrgLens) => {
      if (switchLens && switchLens !== lens) {
        setLens(switchLens);
      }
      setSelectedNodeId(nodeId);
      setRightOpen(true);
      setSearchOpen(false);

      setTimeout(() => {
        const target = reactFlow.getNode(nodeId);
        if (target) {
          const w =
            target.type === 'teamNode'
              ? NODE_DIMS.team.width
              : target.type === 'memberNode'
                ? NODE_DIMS.member.width
                : NODE_DIMS.position.width;
          const h =
            target.type === 'teamNode'
              ? NODE_DIMS.team.height
              : target.type === 'memberNode'
                ? NODE_DIMS.member.height
                : NODE_DIMS.position.height;
          reactFlow.setCenter(target.position.x + w / 2, target.position.y + h / 2, {
            zoom: 0.95,
            duration: 320,
          });
        }
      }, switchLens && switchLens !== lens ? 120 : 20);
    },
    [lens, reactFlow]
  );

  // Search results across positions, occupants, and teams
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !graph) return [];

    const results: {
      id: string;
      label: string;
      sublabel: string;
      kind: 'position' | 'team' | 'member';
      targetLens: OrgLens;
    }[] = [];

    graph.positions.forEach((p) => {
      const occMatch = p.occupants.find((o) => o.name.toLowerCase().includes(q));
      if (
        p.title.toLowerCase().includes(q) ||
        p.positionNumber.toLowerCase().includes(q) ||
        occMatch
      ) {
        results.push({
          id: `pos:${p.id}`,
          label: p.title,
          sublabel: occMatch ? `${p.positionNumber} · ${occMatch.name}` : p.positionNumber,
          kind: 'position',
          targetLens: lens === 'teams' ? 'reporting' : lens,
        });
      }
    });

    graph.teams.forEach((t) => {
      if (t.name.toLowerCase().includes(q)) {
        results.push({
          id: `team:${t.id}`,
          label: t.name,
          sublabel: `Team · ${t.totalCount} members`,
          kind: 'team',
          targetLens: lens === 'reporting' && !showTeamNodes ? 'teams' : lens,
        });
      }
    });

    return results.slice(0, 10);
  }, [searchQuery, graph, lens, showTeamNodes]);

  // Drag-to-reparent handlers (Edit Mode only)
  const findOverlappingPositionTarget = useCallback(
    (draggedNode: Node): string | null => {
      if (!graph || !draggedNode.id.startsWith('pos:')) return null;
      const draggedPosId = draggedNode.id.slice(4);
      const dragCenterX = draggedNode.position.x + NODE_DIMS.position.width / 2;
      const dragCenterY = draggedNode.position.y + NODE_DIMS.position.height / 2;

      let best: { id: string; dist: number } | null = null;
      for (const n of nodes) {
        if (n.type !== 'positionNode' || n.id === draggedNode.id) continue;
        const targetPosId = n.id.slice(4);
        if (wouldCreateCycle(draggedPosId, targetPosId, graph.positions)) continue;

        const cx = n.position.x + NODE_DIMS.position.width / 2;
        const cy = n.position.y + NODE_DIMS.position.height / 2;
        const dx = Math.abs(dragCenterX - cx);
        const dy = Math.abs(dragCenterY - cy);
        if (dx < NODE_DIMS.position.width * 0.65 && dy < NODE_DIMS.position.height * 0.75) {
          const dist = Math.hypot(dx, dy);
          if (!best || dist < best.dist) best = { id: n.id, dist };
        }
      }
      return best?.id ?? null;
    },
    [graph, nodes]
  );

  const onNodeDrag = useCallback(
    (_event: any, node: Node) => {
      if (!editMode || node.type !== 'positionNode') return;
      setDropTargetNodeId(findOverlappingPositionTarget(node));
    },
    [editMode, findOverlappingPositionTarget]
  );

  const onNodeDragStop = useCallback(
    async (_event: any, node: Node) => {
      if (!editMode || node.type !== 'positionNode') return;
      const targetId = findOverlappingPositionTarget(node);
      setDropTargetNodeId(null);
      if (targetId && targetId.startsWith('pos:')) {
        const draggedPosId = node.id.slice(4);
        const newParentId = targetId.slice(4);
        const currentPos = graph?.positions.find((p) => p.id === draggedPosId);
        if (currentPos && currentPos.parentId !== newParentId) {
          await reparentPosition(draggedPosId, newParentId);
        }
      }
    },
    [editMode, findOverlappingPositionTarget, graph, reparentPosition]
  );

  // Depth expand / collapse controls
  const collapseToLevel2 = useCallback(() => {
    if (!graph) return;
    if (lens === 'teams') {
      setCollapsedIds(new Set(graph.teams.map((t) => `team:${t.id}`)));
      return;
    }
    const toCollapse = new Set<string>();
    graph.positions.forEach((p) => {
      if (p.depth >= 1 && p.directReportCount > 0) {
        toCollapse.add(`pos:${p.id}`);
      }
    });
    setCollapsedIds(toCollapse);
  }, [graph, lens]);

  const expandAll = useCallback(() => {
    setCollapsedIds(new Set());
  }, []);

  if (loading && !graph) {
    return (
      <PageLoader
        variant="panel"
        label="Loading organization structure..."
        className="h-full w-full"
      />
    );
  }

  if (!graph) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-zinc-50/70 dark:bg-zinc-950 px-6 text-center space-y-3">
        <div className="h-12 w-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 flex items-center justify-center text-zinc-500">
          <Briefcase size={22} />
        </div>
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Unable to load organization graph
        </h3>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-500 cursor-pointer"
        >
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex w-full h-full flex-1 overflow-hidden bg-zinc-50 dark:bg-zinc-950',
        isFullscreen && 'fixed inset-0 z-50'
      )}
    >
      {/* Left Directory & Filter Panel */}
      {leftOpen && (
        <OrgLeftPanel
          graph={graph}
          activeTeamFilterId={activeTeamFilterId}
          onSelectTeamFilter={setActiveTeamFilterId}
          entityFilter={entityFilter}
          onEntityFilterChange={setEntityFilter}
          slotFilter={slotFilter}
          onSlotFilterChange={setSlotFilter}
          onFocusTeamNode={(teamId) => {
            if (lens !== 'reporting' || showTeamNodes) {
              jumpToNode(`team:${teamId}`);
            }
          }}
          onAssignMember={assignMember}
          onCollapse={() => setLeftOpen(false)}
        />
      )}

      {/* Center Studio Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Studio Toolbar (aligned h-11 with Workflow Studio) */}
        <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-2 shrink-0">
          {/* Left group: Expand left panel + View Lens Switcher */}
          <div className="flex items-center gap-2 min-w-0">
            {!leftOpen && (
              <button
                type="button"
                onClick={() => setLeftOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors shrink-0 cursor-pointer"
                title="Show org directory"
              >
                <ChevronRight size={13} />
                <span className="hidden xl:inline">Directory</span>
              </button>
            )}

            {/* Rigid 3-Lens Segmented Control */}
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg shrink-0">
              {(
                [
                  { id: 'reporting' as OrgLens, label: 'Reporting', icon: GitFork },
                  { id: 'teams' as OrgLens, label: 'Teams', icon: Network },
                  { id: 'matrix' as OrgLens, label: 'Matrix', icon: LayoutGrid },
                ] as const
              ).map((tab) => {
                const active = lens === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLens(tab.id);
                      setFocusedPositionId(null);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    )}
                  >
                    <tab.icon size={12} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Focused Subtree Pill */}
            {focusedPositionId && (
              <button
                type="button"
                onClick={() => setFocusedPositionId(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 cursor-pointer shrink-0"
              >
                <span>Subtree Focus</span>
                <X size={11} />
              </button>
            )}
          </div>

          {/* Center Search with Jump-to-Node */}
          <div className="relative w-44 sm:w-56 lg:w-64 shrink-0">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
            <input
              type="text"
              placeholder="Jump to position, staff, team..."
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              className="w-full h-7 bg-zinc-100/80 dark:bg-zinc-800/80 border border-transparent focus:border-indigo-500 focus:bg-white dark:focus:bg-zinc-900 rounded-lg pl-8 pr-7 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={12} />
              </button>
            )}

            {searchOpen && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-9 z-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg p-1.5 max-h-64 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-zinc-400 text-center">No matches found</div>
                ) : (
                  searchResults.map((r) => (
                    <button
                      key={`${r.kind}-${r.id}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        jumpToNode(r.id, r.targetLens);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {r.label}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">{r.sublabel}</div>
                      </div>
                      <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 shrink-0">
                        {r.kind}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Action Group */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Inline Team Nodes Toggle (Reporting Lens) */}
            {lens === 'reporting' && (
              <button
                type="button"
                onClick={() => setShowTeamNodes((v) => !v)}
                title={
                  showTeamNodes
                    ? 'Hide inline Team nodes (pure reporting lines)'
                    : 'Show Teams as inline structural nodes'
                }
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                  showTeamNodes
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                )}
              >
                <Network size={12} />
                <span className="hidden xl:inline">Team Nodes</span>
              </button>
            )}

            {/* Orientation Toggle */}
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'TB' ? 'LR' : 'TB'))}
              title={
                orientation === 'TB'
                  ? 'Switch to Left-to-Right layout'
                  : 'Switch to Top-Down layout'
              }
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {orientation === 'TB' ? <ArrowDownUp size={13} /> : <ArrowLeftRight size={13} />}
            </button>

            {/* Expand / Collapse Depth */}
            <button
              type="button"
              onClick={collapsedIds.size > 0 ? expandAll : collapseToLevel2}
              title={collapsedIds.size > 0 ? 'Expand all branches' : 'Collapse to Level 2'}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {collapsedIds.size > 0 ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
            </button>

            {/* Edit Mode Toggle (Drag-to-Reparent guard) */}
            <button
              type="button"
              onClick={() => {
                const next = !editMode;
                setEditMode(next);
                if (next) {
                  toast.info('Edit Mode enabled: drag a position onto another to reparent it');
                }
              }}
              title={
                editMode
                  ? 'Lock canvas (disable drag-to-reparent)'
                  : 'Unlock Edit Mode to drag-to-reparent positions'
              }
              className={cn(
                'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                editMode
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
            >
              {editMode ? <Unlock size={12} /> : <Lock size={12} />}
              <span className="hidden xl:inline">{editMode ? 'Editing' : 'Edit'}</span>
            </button>

            {/* Export Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu((v) => !v)}
                title="Export org chart"
                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Download size={13} />
              </button>
              {showExportMenu && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowExportMenu(false)}
                  />
                  <div className="absolute right-0 top-9 z-40 w-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        setShowExportMenu(false);
                        await exportOrgPng(nodes, edges, graph.organization.name);
                        toast.success('Exported PNG org chart');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <FileImage size={13} className="text-indigo-500" /> Export PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        exportOrgSvg(nodes, edges, graph.organization.name);
                        toast.success('Exported SVG org chart');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <FileCode2 size={13} className="text-violet-500" /> Export SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        exportOrgCsv(graph);
                        toast.success('Exported CSV org roster');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <FileSpreadsheet size={13} className="text-emerald-500" /> Export CSV Roster
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Re-center */}
            <button
              type="button"
              onClick={() => fitCanvas(260)}
              title="Fit org chart to view"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Crosshair size={13} className="text-indigo-500" />
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Exit fullscreen' : 'Expand fullscreen'}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>

            {/* Expand Right Inspector */}
            {!rightOpen && (
              <button
                type="button"
                onClick={() => setRightOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors shrink-0 cursor-pointer"
                title="Show inspector"
              >
                <ChevronLeft size={13} />
                <span className="hidden xl:inline">Inspector</span>
              </button>
            )}
          </div>
        </div>

        {/* Rigid Dot-Grid ReactFlow Canvas */}
        <div className="flex-1 relative min-h-0 bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px] aurora-org-flow">
          <style>{`
            .aurora-org-flow {
              --org-edge-stroke: #cbd5e1;
            }
            .dark .aurora-org-flow {
              --org-edge-stroke: #3f3f46;
            }
            .aurora-org-flow .react-flow__node:not(.dragging) {
              transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
            }
          `}</style>

          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onPaneClick={() => setSelectedNodeId(null)}
            nodesDraggable={editMode}
            nodesConnectable={false}
            elementsSelectable={true}
            panOnScroll={true}
            panOnScrollMode={PanOnScrollMode.Free}
            minZoom={0.15}
            maxZoom={1.75}
            proOptions={{ hideAttribution: true }}
          >
            {showMiniMap && (
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                className="!bg-white/95 dark:!bg-zinc-900/95 !border !border-zinc-200/90 dark:!border-zinc-800 !rounded-xl !shadow-sm !m-4"
                maskColor="rgba(99, 102, 241, 0.08)"
                nodeColor={(n) => {
                  if (n.type === 'orgRootNode') return '#4f46e5';
                  if (n.type === 'teamNode') return '#10b981';
                  if (n.type === 'memberNode') return '#0ea5e9';
                  if ((n.data as any)?.position?.occupantCount === 0) return '#f59e0b';
                  return '#6366f1';
                }}
              />
            )}
          </ReactFlow>

          {/* Bottom-Left Floating Zoom & Summary Dock (Workflow Studio parity) */}
          <div className="absolute bottom-4 left-4 z-10 flex items-center gap-2">
            <div className="flex items-center gap-0.5 p-1 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 shadow-xs backdrop-blur-sm">
              <button
                type="button"
                onClick={() => reactFlow.zoomOut({ duration: 180 })}
                title="Zoom out"
                className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ZoomOut size={14} />
              </button>
              <span className="px-2 font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 tabular-nums min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => reactFlow.zoomIn({ duration: 180 })}
                title="Zoom in"
                className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ZoomIn size={14} />
              </button>
              <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
              <button
                type="button"
                onClick={() => setShowMiniMap((v) => !v)}
                title={showMiniMap ? 'Hide MiniMap' : 'Show MiniMap'}
                className={cn(
                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                  showMiniMap
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                )}
              >
                <MapIcon size={14} />
              </button>
            </div>

            {/* Compact Live KPI Legend Pill */}
            <div className="hidden md:flex items-center gap-3 px-3.5 py-2 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 shadow-xs backdrop-blur-sm text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Users size={12} className="text-indigo-500" />
                <strong className="text-zinc-900 dark:text-zinc-100">{graph.summary.humans}</strong> People
              </span>
              <span className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
              <span className="inline-flex items-center gap-1.5">
                <Cpu size={12} className="text-violet-500" />
                <strong className="text-zinc-900 dark:text-zinc-100">{graph.summary.aiAgents}</strong> Agents
              </span>
              <span className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
              <span className="inline-flex items-center gap-1.5">
                <Network size={12} className="text-emerald-500" />
                <strong className="text-zinc-900 dark:text-zinc-100">{graph.summary.totalTeams}</strong> Teams
              </span>
              {graph.summary.vacantPositions > 0 && (
                <>
                  <span className="h-3 w-px bg-zinc-200 dark:bg-zinc-800" />
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    {graph.summary.vacantPositions} Vacant
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Contextual Inspector / Executive Summary Panel */}
      {rightOpen && (
        <OrgInspectorPanel
          graph={graph}
          selectedNodeId={selectedNodeId}
          focusedPositionId={focusedPositionId}
          onClearSelection={() => setSelectedNodeId(null)}
          onFocusSubtree={(posId) => setFocusedPositionId(posId)}
          onSelectNode={(nodeId) => jumpToNode(nodeId)}
          onReparentPosition={reparentPosition}
          onCreateSubordinate={createSubordinatePosition}
          onAssignMember={assignMember}
          onCollapse={() => setRightOpen(false)}
        />
      )}
    </div>
  );
};

export const OrgVisualizer: React.FC = () => (
  <ReactFlowProvider>
    <OrgVisualizerInner />
  </ReactFlowProvider>
);
