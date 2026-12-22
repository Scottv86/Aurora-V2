import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  MarkerType,
  BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Database,
  Network,
  RefreshCw,
  XCircle,
  Link2,
  Eye,
  EyeOff,
  Loader2,
  AlertTriangle,
  Globe,
  Layers,
  Share2,
  Search,
  SlidersHorizontal,
  X,
  Minimize2,
  Maximize2,
  Check,
  Pin,
  Download,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL, DATA_API_URL } from '../../config';
import { toast } from 'sonner';
import {
  SystemMapCategory,
  SystemMapPayload,
  SystemMapPresetId,
  SystemMapViewMode,
} from './types';
import {
  SYSTEM_MAP_PRESETS,
  CATEGORY_LABELS,
  applyCategoryStacking,
} from './presets';
import { buildArchitectureLayout } from './systemMapLayout';
import { ZoneGroupNode } from './nodes/ZoneGroupNode';
import { SystemEntityNode } from './nodes/SystemEntityNode';
import { ErdTableNode } from './nodes/ErdTableNode';
import { SystemMapInspector } from './SystemMapInspector';
import { AddExternalNodeModal } from './AddExternalNodeModal';
import { downloadSystemMapPng, downloadSystemMapSvg } from './exportSystemMap';

const nodeTypes = {
  zoneGroup: ZoneGroupNode,
  systemEntity: SystemEntityNode,
  erdTable: ErdTableNode,
};

export interface SystemMapCanvasProps {
  initialMode?: SystemMapViewMode;
  onClose?: () => void;
  isOverlay?: boolean;
}

const SystemMapCanvasInner: React.FC<SystemMapCanvasProps> = ({
  initialMode = 'architecture',
  onClose,
  isOverlay = false,
}) => {
  const navigate = useNavigate();
  const reactFlow = useReactFlow();
  const { modules, refreshModules, tenant } = usePlatform();
  const { session } = useAuth();

  const [viewMode, setViewMode] = useState<SystemMapViewMode>(initialMode);
  const [payload, setPayload] = useState<SystemMapPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, Presets, Search & Smart Stacking
  const [activePreset, setActivePreset] = useState<SystemMapPresetId>('full');
  const [hiddenCategories, setHiddenCategories] = useState<Set<SystemMapCategory>>(new Set());
  const [isLayersOpen, setIsLayersOpen] = useState<boolean>(false);
  const [hideInactive, setHideInactive] = useState<boolean>(false);
  const [issuesOnly, setIssuesOnly] = useState<boolean>(false);
  const [stackingEnabled, setStackingEnabled] = useState<boolean>(true);
  const [expandedStacks, setExpandedStacks] = useState<Set<SystemMapCategory>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isAddExternalOpen, setIsAddExternalOpen] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const layersPopoverRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const exportPopoverRef = useRef<HTMLDivElement>(null);

  // Interactive ERD drag-to-connect state
  const [isRelationshipModalOpen, setIsRelationshipModalOpen] = useState(false);
  const [pendingConnection, setPendingConnection] = useState<Connection | null>(null);
  const [relationshipType, setRelationshipType] = useState<'LOOKUP' | 'MASTER_DETAIL'>('LOOKUP');
  const [relationFieldName, setRelationFieldName] = useState('');

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (layersPopoverRef.current && !layersPopoverRef.current.contains(e.target as HTMLElement)) {
        setIsLayersOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as HTMLElement)) {
        setIsSearchOpen(false);
      }
      if (exportPopoverRef.current && !exportPopoverRef.current.contains(e.target as HTMLElement)) {
        setIsExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchSystemMap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/platform/system-map`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-tenant-id': tenant?.id || '',
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load System Map (${res.status})`);
      }
      const data: SystemMapPayload = await res.json();
      setPayload(data);
    } catch (e: any) {
      setError(e?.message || 'Unable to load System Map');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, tenant?.id]);

  useEffect(() => {
    fetchSystemMap();
  }, [fetchSystemMap]);

  // Live category counts across the whole tenancy (for Layer Toggles popover)
  const categoryCounts = useMemo(() => {
    const map = new Map<SystemMapCategory, number>();
    if (!payload) return map;
    for (const n of payload.nodes) {
      map.set(n.category, (map.get(n.category) || 0) + 1);
    }
    return map;
  }, [payload]);

  const presentCategories = useMemo(() => {
    return Array.from(categoryCounts.keys());
  }, [categoryCounts]);

  // Apply Preset -> Layer Toggles -> Inactive Filter -> Smart Stacking
  const { visibleEntities, visibleEdges } = useMemo(() => {
    if (!payload) return { visibleEntities: [], visibleEdges: [] };

    const preset = SYSTEM_MAP_PRESETS.find((p) => p.id === activePreset) || SYSTEM_MAP_PRESETS[0];
    const presetSet = preset.categories === 'ALL' ? null : new Set(preset.categories);

    const filtered = payload.nodes.filter((n) => {
      if (issuesOnly && n.status !== 'error' && n.status !== 'warning') return false;
      if (hideInactive && n.status === 'inactive') return false;
      if (presetSet && !presetSet.has(n.category)) return false;
      if (hiddenCategories.has(n.category)) return false;
      return true;
    });

    const filteredIds = new Set(filtered.map((n) => n.id));
    const filteredEdges = payload.edges.filter(
      (e) => filteredIds.has(e.source) && filteredIds.has(e.target)
    );

    const stacked = applyCategoryStacking(
      filtered,
      filteredEdges,
      stackingEnabled && !issuesOnly,
      expandedStacks
    );

    return { visibleEntities: stacked.nodes, visibleEdges: stacked.edges };
  }, [payload, activePreset, hiddenCategories, hideInactive, issuesOnly, stackingEnabled, expandedStacks]);

  const connectionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of visibleEdges) {
      counts.set(e.source, (counts.get(e.source) || 0) + 1);
      counts.set(e.target, (counts.get(e.target) || 0) + 1);
    }
    return counts;
  }, [visibleEdges]);

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId) return set;
    set.add(selectedNodeId);
    for (const e of visibleEdges) {
      if (e.source === selectedNodeId) set.add(e.target);
      if (e.target === selectedNodeId) set.add(e.source);
    }
    return set;
  }, [selectedNodeId, visibleEdges]);

  // Search results (searches unstacked nodes too; if a match is inside a stack, auto-expands it)
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !payload) return [];
    return payload.nodes
      .filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.subtitle.toLowerCase().includes(q) ||
          (n.badge || '').toLowerCase().includes(q) ||
          CATEGORY_LABELS[n.category]?.label.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [searchQuery, payload]);

  const focusNodeById = useCallback(
    (nodeId: string, category?: SystemMapCategory) => {
      // Ensure category is visible & unstacked if user picked it from search
      if (category) {
        setExpandedStacks((prev) => {
          const next = new Set(prev);
          next.add(category);
          return next;
        });
        setHiddenCategories((prev) => {
          if (!prev.has(category)) return prev;
          const next = new Set(prev);
          next.delete(category);
          return next;
        });
      }
      setSelectedNodeId(nodeId);
      setIsSearchOpen(false);
      // Wait a tick for React Flow to render expanded nodes if needed
      setTimeout(() => {
        try {
          reactFlow.fitView({
            nodes: [{ id: nodeId }],
            duration: 420,
            padding: 0.6,
            maxZoom: 1.15,
          });
        } catch {
          // Ignore if node isn't mounted yet
        }
      }, 60);
    },
    [reactFlow]
  );

  // Build ERD Mode graph directly from live PlatformContext modules
  const erdGraph = useMemo(() => {
    const dataModules = (modules || []).filter((m: any) => m.type !== 'PAGE' && m.type !== 'SITE');
    const cols = 3;
    const spacingX = 340;
    const spacingY = 280;

    const erdNodes: Node[] = dataModules.map((m: any, index: number) => ({
      id: m.id,
      type: 'erdTable',
      position: { x: 50 + (index % cols) * spacingX, y: 50 + Math.floor(index / cols) * spacingY },
      data: { module: m },
    }));

    const erdEdges: Edge[] = [];
    dataModules.forEach((m: any) => {
      const fields =
        Array.isArray(m.layout) && m.layout.length > 0 ? m.layout : m.schema?.fields || [];
      fields.forEach((f: any) => {
        const target =
          f.targetModuleId || f.lookupConfig?.targetModuleId || f.relationshipConfig?.targetModuleId;
        if (
          (f.type === 'lookup' ||
            f.type === 'relationship' ||
            f.type === 'sub_module' ||
            f.type === 'relationship_m2m') &&
          target
        ) {
          erdEdges.push({
            id: `edge_${m.id}_${target}_${f.id || f.name}`,
            source: m.id,
            target,
            label: f.label || f.name || 'links to',
            animated: true,
            style: { stroke: '#6366f1', strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
          });
        }
      });
    });

    return { nodes: erdNodes, edges: erdEdges };
  }, [modules]);

  // Build Architecture Mode graph
  const architectureGraph = useMemo(() => {
    return buildArchitectureLayout(visibleEntities, visibleEdges, {
      selectedNodeId,
      connectedIds,
      connectionCounts,
    });
  }, [visibleEntities, visibleEdges, selectedNodeId, connectedIds, connectionCounts]);

  const activeGraph = viewMode === 'architecture' ? architectureGraph : erdGraph;

  const [nodes, setNodes, onNodesChange] = useNodesState(activeGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(activeGraph.edges);

  useEffect(() => {
    setNodes(activeGraph.nodes);
    setEdges(activeGraph.edges);
  }, [activeGraph, setNodes, setEdges]);

  const onConnect = useCallback(
    (params: Connection) => {
      if (viewMode !== 'erd') return;
      if (params.source === params.target) return;
      setPendingConnection(params);
      const targetMod = modules.find((m: any) => m.id === params.target);
      const targetName = targetMod?.name ? `${targetMod.name.toLowerCase()}Id` : 'relatedRecordId';
      setRelationFieldName(targetName);
      setIsRelationshipModalOpen(true);
    },
    [modules, viewMode]
  );

  const handleCreateRelationship = async () => {
    if (!pendingConnection || !pendingConnection.source || !pendingConnection.target) return;

    try {
      const sourceMod = modules.find((m: any) => m.id === pendingConnection.source);
      const targetMod = modules.find((m: any) => m.id === pendingConnection.target);
      if (!sourceMod || !targetMod) return;

      const fieldSlug =
        relationFieldName || `${targetMod.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_id`;
      const newField = {
        id: fieldSlug,
        name: fieldSlug,
        label: targetMod.name,
        type: 'lookup',
        targetModuleId: targetMod.id,
        relationshipType,
        isCascadeDelete: relationshipType === 'MASTER_DETAIL',
      };

      const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/modules/${encodeURIComponent(sourceMod.id)}/fields`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-tenant-id': tenant?.id || '',
        },
        body: JSON.stringify({ field: newField }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not save relationship');
      }
      await refreshModules();
      fetchSystemMap();

      setEdges((eds) =>
        addEdge(
          {
            ...pendingConnection,
            label: newField.label,
            animated: true,
            style: { stroke: '#6366f1', strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
          },
          eds
        )
      );

      toast.success(`Connected ${sourceMod.name} → ${targetMod.name}`);
      setIsRelationshipModalOpen(false);
      setPendingConnection(null);
    } catch (e: any) {
      toast.error(e?.message || 'Could not create module relationship');
    }
  };

  const selectedEntity = useMemo(() => {
    if (!selectedNodeId) return null;
    return visibleEntities.find((n) => n.id === selectedNodeId) || null;
  }, [selectedNodeId, visibleEntities]);

  const handleSaveManualNode = async (input: {
    label: string;
    subtitle: string;
    description: string;
    zone: 'external_in' | 'external_out';
    linkedNodeIds: string[];
    linkLabel: string;
  }) => {
    const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
    const res = await fetch(`${API_BASE_URL}/api/platform/system-map/manual-nodes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-tenant-id': tenant?.id || '',
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || 'Failed to pin external system');
      return;
    }
    toast.success(`Pinned "${input.label}" to System Map`);
    await fetchSystemMap();
  };

  const handleDeleteManualNode = async (manualId: string) => {
    const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
    const res = await fetch(
      `${API_BASE_URL}/api/platform/system-map/manual-nodes/${encodeURIComponent(manualId)}`,
      {
        method: 'DELETE',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-tenant-id': tenant?.id || '',
        },
      }
    );
    if (!res.ok) {
      toast.error('Failed to remove pinned system');
      return;
    }
    setSelectedNodeId(null);
    toast.success('Removed pinned external system');
    await fetchSystemMap();
  };

  const toggleCategory = (cat: SystemMapCategory) => {
    setHiddenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const containerClass = isOverlay
    ? 'fixed inset-0 z-50 flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white animate-in fade-in duration-200'
    : 'flex flex-col w-full h-[calc(100vh-3.5rem)] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white';

  return (
    <div className={containerClass}>
      {/* Top Controls Bar */}
      <div className="min-h-14 px-5 py-2 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25 shrink-0">
            {viewMode === 'architecture' ? <Network size={18} /> : <Database size={18} />}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
              <span>{viewMode === 'architecture' ? 'System Map' : 'Module Relationship Map'}</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                {viewMode === 'architecture' ? 'Tenancy Overview' : 'Interactive ERD'}
              </span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {viewMode === 'architecture'
                ? 'Live architecture view of what runs inside Aurora, what connects externally, and how it links together'
                : 'Drag between module cards to connect records with lookup or parent-child relationships'}
            </p>
          </div>
        </div>

        {/* Center Mode Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60">
          <button
            type="button"
            onClick={() => {
              setViewMode('architecture');
              setSelectedNodeId(null);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'architecture'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Network size={13} />
            <span>System Map</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('erd');
              setSelectedNodeId(null);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'erd'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Database size={13} />
            <span>Data Schema (ERD)</span>
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {viewMode === 'architecture' && (
            <>
              {/* Search-to-Focus */}
              <div ref={searchContainerRef} className="relative">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  placeholder="Find node..."
                  className="w-40 sm:w-48 h-8 pl-8 pr-7 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setIsSearchOpen(false);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}

                {isSearchOpen && searchQuery.trim().length > 0 && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-40 overflow-hidden">
                    {searchMatches.length === 0 ? (
                      <div className="p-3 text-xs text-zinc-400 text-center">No matching items</div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                        {searchMatches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setActivePreset('full');
                              focusNodeById(m.id, m.category);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {m.label}
                              </span>
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 shrink-0">
                                {m.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 truncate mt-0.5">{m.subtitle}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Layers Filter Popover */}
              <div ref={layersPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsLayersOpen((v) => !v)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                    hiddenCategories.size > 0
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <SlidersHorizontal size={13} />
                  <span>Layers</span>
                  {hiddenCategories.size > 0 && (
                    <span className="px-1.5 rounded-full bg-indigo-600 text-white text-[10px]">
                      -{hiddenCategories.size}
                    </span>
                  )}
                </button>

                {isLayersOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl z-40 p-3 space-y-2">
                    <div className="flex items-center justify-between pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Visible Layers
                      </span>
                      {hiddenCategories.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setHiddenCategories(new Set())}
                          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1">
                      {presentCategories.map((cat) => {
                        const isVisible = !hiddenCategories.has(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleCategory(cat)}
                            className="w-full px-2 py-1.5 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/70 flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-200">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border ${
                                  isVisible
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                              >
                                {isVisible && <Check size={11} />}
                              </span>
                              {CATEGORY_LABELS[cat]?.plural || cat}
                            </span>
                            <span className="text-[10px] font-semibold text-zinc-400">
                              {categoryCounts.get(cat) || 0}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact / Stack toggle */}
              <button
                type="button"
                onClick={() => {
                  setStackingEnabled((v) => !v);
                  setExpandedStacks(new Set());
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                  stackingEnabled
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
                title="Automatically stack large secondary groups (e.g. >5 reports or lists)"
              >
                {stackingEnabled ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                <span className="hidden xl:inline">{stackingEnabled ? 'Smart Stack' : 'Unstacked'}</span>
              </button>

              {/* Pin External System */}
              <button
                type="button"
                onClick={() => setIsAddExternalOpen(true)}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
                title="Pin a manual or non-API external system to the Outside Aurora zone"
              >
                <Pin size={13} />
                <span className="hidden xl:inline">Pin External</span>
              </button>

              {/* Export PNG / SVG */}
              <div ref={exportPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsExportOpen((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Export System Map diagram"
                >
                  <Download size={13} />
                  <span className="hidden xl:inline">Export</span>
                </button>
                {isExportOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-40 p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsExportOpen(false);
                        try {
                          await downloadSystemMapPng(nodes, edges, tenant?.name || 'Aurora');
                          toast.success('Downloaded PNG diagram');
                        } catch {
                          toast.error('Could not export PNG');
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Download PNG (Slides)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsExportOpen(false);
                        downloadSystemMapSvg(nodes, edges, tenant?.name || 'Aurora');
                        toast.success('Downloaded SVG diagram');
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Download SVG (Vector)
                    </button>
                  </div>
                )}
              </div>

              {/* Active Only toggle */}
              <button
                type="button"
                onClick={() => setHideInactive((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                  hideInactive
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
                title="Toggle paused or draft items"
              >
                {hideInactive ? <EyeOff size={13} /> : <Eye size={13} />}
                <span className="hidden lg:inline">{hideInactive ? 'Active Only' : 'All Statuses'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedNodeId(null);
              if (viewMode === 'architecture') {
                fetchSystemMap();
                setTimeout(() => reactFlow.fitView({ padding: 0.14, duration: 350 }), 120);
                toast.info('Refreshing System Map...');
              } else {
                setNodes(erdGraph.nodes);
                setTimeout(() => reactFlow.fitView({ padding: 0.14, duration: 350 }), 60);
                toast.info('Auto-aligning ERD schema nodes...');
              }
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Reset</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 transition-all cursor-pointer"
              aria-label="Close System Map"
            >
              <XCircle size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Audience Presets & Live Summary Strip (Architecture Mode) */}
      {viewMode === 'architecture' && payload && !loading && !error && (
        <div className="px-5 py-2 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200/80 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          {/* Audience Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SYSTEM_MAP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => {
                  setActivePreset(preset.id);
                  setHiddenCategories(new Set());
                  setSelectedNodeId(null);
                  setTimeout(() => reactFlow.fitView({ padding: 0.14, duration: 350 }), 60);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  activePreset === preset.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-300 dark:hover:border-indigo-500/40'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Live Counts */}
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <Globe size={13} className="text-sky-500" />
              <strong className="text-zinc-900 dark:text-zinc-100">{payload.summary.externalInCount}</strong> Inbound
            </span>
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <Layers size={13} className="text-indigo-500" />
              <strong className="text-zinc-900 dark:text-zinc-100">{payload.summary.internalCount}</strong> Inside Aurora
            </span>
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <Share2 size={13} className="text-emerald-500" />
              <strong className="text-zinc-900 dark:text-zinc-100">{payload.summary.externalOutCount}</strong> External
            </span>
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <Link2 size={13} className="text-zinc-400" />
              <strong className="text-zinc-900 dark:text-zinc-100">{visibleEdges.length}</strong> Links
            </span>
            {payload.summary.attentionCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIssuesOnly((v) => !v);
                  setSelectedNodeId(null);
                  setTimeout(() => reactFlow.fitView({ padding: 0.2, duration: 350 }), 60);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                  issuesOnly
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40 hover:bg-rose-100 dark:hover:bg-rose-950/60'
                }`}
                title="Filter map to show only components with recent errors or warnings"
              >
                <AlertTriangle size={12} />
                <span>
                  {payload.summary.attentionCount} Need Attention{issuesOnly ? ' (Filtered)' : ''}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Viewport + Inspector */}
      <div className="flex-1 flex min-h-0 relative">
        <div className="flex-1 h-full relative">
          {viewMode === 'architecture' && loading && !payload ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 size={24} className="animate-spin text-indigo-500" />
              <p className="text-xs font-medium">Mapping your Aurora tenancy...</p>
            </div>
          ) : viewMode === 'architecture' && error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <AlertTriangle size={22} />
              </div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">{error}</p>
              <button
                type="button"
                onClick={fetchSystemMap}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_evt, node) => {
                if (viewMode === 'architecture' && node.type === 'systemEntity') {
                  const ent = (node.data as any)?.entity;
                  if (ent?.isStack && ent?.stackedCategory) {
                    setExpandedStacks((prev) => {
                      const next = new Set(prev);
                      next.add(ent.stackedCategory);
                      return next;
                    });
                    setSelectedNodeId(null);
                    toast.info(`Expanded ${CATEGORY_LABELS[ent.stackedCategory as SystemMapCategory]?.plural || 'group'}`);
                    return;
                  }
                  setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                }
              }}
              onPaneClick={() => setSelectedNodeId(null)}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.14 }}
              minZoom={0.18}
              maxZoom={1.6}
              className="bg-zinc-50 dark:bg-zinc-950"
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#a1a1aa" />
              <Controls className="!bg-white dark:!bg-zinc-900 !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-lg" />
              <MiniMap
                nodeColor={(n) => {
                  if (n.type === 'zoneGroup') return 'transparent';
                  const zone = (n.data as any)?.entity?.zone;
                  if (zone === 'external_in') return '#0ea5e9';
                  if (zone === 'external_out') return '#10b981';
                  return '#6366f1';
                }}
                className="!bg-white dark:!bg-zinc-900 !border-zinc-200 dark:!border-zinc-800 !rounded-2xl !shadow-lg"
                maskColor="rgba(0, 0, 0, 0.12)"
              />
            </ReactFlow>
          )}
        </div>

        {/* Slide-over Inspector Drawer */}
        {viewMode === 'architecture' && selectedEntity && (
          <SystemMapInspector
            node={selectedEntity}
            allNodes={visibleEntities}
            edges={visibleEdges}
            onClose={() => setSelectedNodeId(null)}
            onSelectNode={(id) => focusNodeById(id)}
            onOpenEditor={(route) => {
              if (onClose) onClose();
              navigate(route);
            }}
            onDeleteManualNode={handleDeleteManualNode}
          />
        )}
      </div>

      {/* Pin External System Modal */}
      <AddExternalNodeModal
        isOpen={isAddExternalOpen}
        onClose={() => setIsAddExternalOpen(false)}
        internalNodes={(payload?.nodes || []).filter((n) => n.zone === 'internal')}
        onSave={handleSaveManualNode}
      />

      {/* Relationship Configuration Modal (ERD Mode) */}
      {isRelationshipModalOpen && pendingConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                  <Link2 size={18} />
                </div>
                <h3 className="text-sm font-black text-zinc-900 dark:text-white">
                  Create Relational Link
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRelationshipModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <XCircle size={16} />
              </button>
            </div>

            <p className="text-xs text-zinc-500">
              Link records between{' '}
              <strong className="text-zinc-900 dark:text-white">
                {modules.find((m: any) => m.id === pendingConnection.source)?.name}
              </strong>{' '}
              and{' '}
              <strong className="text-zinc-900 dark:text-white">
                {modules.find((m: any) => m.id === pendingConnection.target)?.name}
              </strong>
              .
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Foreign Key Field Identifier
                </label>
                <input
                  type="text"
                  value={relationFieldName}
                  onChange={(e) => setRelationFieldName(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Relationship Cardinality &amp; Integrity
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRelationshipType('LOOKUP')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      relationshipType === 'LOOKUP'
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500 ring-1 ring-indigo-500 text-indigo-600 dark:text-indigo-400'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <p className="text-xs font-black">1:N Lookup</p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      Loose association. Deleting parent leaves child intact.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRelationshipType('MASTER_DETAIL')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      relationshipType === 'MASTER_DETAIL'
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500 ring-1 ring-indigo-500 text-indigo-600 dark:text-indigo-400'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <p className="text-xs font-black">Master-Detail</p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      Cascade delete and rollup calculations supported.
                    </p>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setIsRelationshipModalOpen(false)}
                className="px-3.5 py-2 text-xs font-bold rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateRelationship}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Create Relationship
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const SystemMapCanvas: React.FC<SystemMapCanvasProps> = (props) => (
  <ReactFlowProvider>
    <SystemMapCanvasInner {...props} />
  </ReactFlowProvider>
);

export default SystemMapCanvas;
