import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import * as Icons from 'lucide-react';
import {
  Trash2,
  Sparkles,
  Layout,
  Eye,
  GripVertical,
  Search,
  Undo2,
  Redo2,
  Copy,
  Monitor,
  Tablet,
  Smartphone,
  PanelLeftOpen,
  PanelLeftClose,
  PanelRightOpen,
  ExternalLink,
  ChevronDown,
  Pencil,
} from 'lucide-react';
import ReactGridLayout from 'react-grid-layout';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { fetchModule } from '../../services/dataService';
import { API_BASE_URL } from '../../config';
import { cn, slugify } from '../../lib/utils';
import { KpiBuilder } from '../../components/Builders/KpiBuilder/KpiBuilder';
import { GlobalMetricEmbedConfig, KpiDefinition } from '../../types/kpi';
import { BuilderTopBar } from '../../components/Builders/Common/BuilderTopBar';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../../components/Builders/Common/StudioArtifactDetailsModal';
import { BuilderLoader } from '../../components/Builders/Common/BuilderLoader';
import { BuilderOverlayShell, useBuilderExit } from '../../components/Builders/Common/BuilderOverlayShell';
import { StudioAICopilotDrawer } from '../../components/Builders/Common/StudioAICopilotDrawer';
import { StudioDeviceFrame, StudioViewportMode } from '../../components/Builders/Common/StudioDeviceFrame';
import { CanvasZoomControl } from '../../components/Builder/CanvasZoomControl';
import { fetchSavedSearches } from '../../services/searchService';
import { SavedSearchEntity } from '../../types/searchBuilder';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { WorkspaceWidgetRenderer } from '../../components/Pages/WorkspaceWidgetRenderer';
import { PagePropertiesInspector } from '../../components/Pages/PagePropertiesInspector';
import { PageGlobalFilterBar } from '../../components/Pages/PageGlobalFilterBar';
import { getSharedSocket } from '../../lib/socketClient';
import {
  WIDGET_CATALOG,
  WIDGET_CATEGORIES,
  getWidgetDefaultDimensions,
  getWidgetLabel,
  normalizeWidgetLayout,
  PageGlobalFilterState,
} from '../../components/Pages/widgetCatalog';

export { PageBuilderEngine } from '../../components/PageEngine';
export { getWidgetDefaultDimensions };

const PAGE_ICONS = [
  'Layout',
  'LayoutDashboard',
  'Layers',
  'ClipboardList',
  'BarChart3',
  'Boxes',
  'Users',
  'Globe',
  'Inbox',
  'ShieldCheck',
  'Zap',
  'BookOpen',
  'Workflow',
  'Target',
  'FileText',
  'Home',
];

const useContainerWidth = (loading: boolean, deps: any[] = []) => {
  const [width, setWidth] = useState(1100);
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (loading) return;
    const measure = () => {
      const node = containerRef.current;
      if (node && node.clientWidth > 0) {
        setWidth(node.clientWidth);
        setMounted(true);
      }
    };
    const timer = setTimeout(measure, 0);
    const node = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && node) {
      observer = new ResizeObserver(measure);
      observer.observe(node);
    }
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, [loading, ...deps]);

  return { width, containerRef, mounted };
};

export interface PageBuilderProps {
  draftMode?: boolean;
  initialDraftPage?: any;
  onSaveDraft?: (page: any) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export const PageBuilder: React.FC<PageBuilderProps> = ({
  draftMode = false,
  initialDraftPage,
  onSaveDraft,
  onDirtyChange,
} = {}) => {
  const { id: routeId } = useParams();
  const id = draftMode ? initialDraftPage?.id || 'draft_page' : routeId;
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const returnUrl = (location.state as any)?.returnUrl || searchParams.get('returnUrl');
  const {
    tenant,
    refreshModules,
    modules,
    menuConfig,
    teams,
    setIsBuilderFullscreen,
    setBreadcrumbOverride,
  } = usePlatform();
  const { session } = useAuth();

  useEffect(() => {
    if (draftMode) return;
    setIsBuilderFullscreen(true);
    return () => setIsBuilderFullscreen(false);
  }, [draftMode, setIsBuilderFullscreen]);

  // Core page state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconName, setIconName] = useState('Layers');
  const [widgets, setWidgets] = useState<any[]>([]);
  const [accessControl, setAccessControl] = useState<{
    mode: 'all' | 'restricted';
    allowedRoles: string[];
    allowedTeams: string[];
  }>({ mode: 'all', allowedRoles: [], allowedTeams: [] });
  const [globalFilters, setGlobalFilters] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  // Studio chrome state (Module Studio Exemplar)
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [toolboxSearch, setToolboxSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(272);
  const [rightWidth, setRightWidth] = useState(340);
  const [isAIOpen, setIsAIOpen] = useState(false);
  const [viewport, setViewport] = useState<StudioViewportMode>('desktop');
  const [zoom, setZoom] = useState(1);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const iconPickerRef = useRef<HTMLDivElement>(null);
  const [previewFilterState, setPreviewFilterState] = useState<PageGlobalFilterState>({
    search: '',
    dateRange: 'all',
    status: 'all',
  });

  // Close icon picker on outside click or Escape
  useEffect(() => {
    if (!showIconPicker) return;
    const onMouseDown = (e: MouseEvent) => {
      if (iconPickerRef.current && !iconPickerRef.current.contains(e.target as Node)) {
        setShowIconPicker(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIconPicker(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showIconPicker]);

  // Real-time AI / backend canvas sync via shared WebSocket
  useEffect(() => {
    if (draftMode || !tenant?.id || !id || id === 'new') return;
    const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
    const socket = getSharedSocket(token, tenant.id);
    const onPageUpdated = (payload: any) => {
      if (!payload) return;
      const matches =
        payload.id === id ||
        (name && slugify(payload.name || '') === slugify(name));
      if (!matches) return;
      const incoming = payload.widgets || payload.config?.widgets;
      if (Array.isArray(incoming)) {
        pendingBaselineSyncRef.current = true;
        setWidgets(incoming.map((w: any, idx: number) => normalizeWidgetLayout(w, idx)));
        toast.info('Canvas synced with AI update.');
      }
    };
    socket.on('page_updated', onPageUpdated);
    return () => {
      socket.off('page_updated', onPageUpdated);
    };
  }, [draftMode, tenant?.id, id, name, session?.access_token]);

  // Undo / Redo stacks
  const [past, setPast] = useState<any[][]>([]);
  const [future, setFuture] = useState<any[][]>([]);
  const isUndoRedoRef = useRef(false);

  const commitWidgets = useCallback((updater: any[] | ((prev: any[]) => any[])) => {
    setWidgets((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (!isUndoRedoRef.current && JSON.stringify(prev) !== JSON.stringify(next)) {
        setPast((p) => [...p.slice(-30), prev]);
        setFuture([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      isUndoRedoRef.current = true;
      setWidgets((current) => {
        setFuture((f) => [current, ...f.slice(0, 30)]);
        return previous;
      });
      setTimeout(() => {
        isUndoRedoRef.current = false;
      }, 0);
      return p.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      isUndoRedoRef.current = true;
      setWidgets((current) => {
        setPast((p) => [...p.slice(-30), current]);
        return next;
      });
      setTimeout(() => {
        isUndoRedoRef.current = false;
      }, 0);
      return f.slice(1);
    });
  }, []);

  // Mutual exclusion for < 1680px viewports (matching Module Studio)
  const toggleAI = useCallback(() => {
    setIsAIOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setRightOpen(false);
      }
      return next;
    });
  }, []);

  const openRightPanel = useCallback(() => {
    setRightOpen(true);
    if (typeof window !== 'undefined' && window.innerWidth < 1680) {
      setIsAIOpen(false);
    }
  }, []);

  // In-context Metric Studio modal
  const [metricStudioModal, setMetricStudioModal] = useState<{
    widgetId: string;
    stripIndex?: number;
    kpi: KpiDefinition | null;
  } | null>(null);

  // Roles & Searches
  const [availableSearches, setAvailableSearches] = useState<SavedSearchEntity[]>([]);
  const [roles, setRoles] = useState<any[]>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
    fetchSavedSearches(tenant.id, token)
      .then((d) => setAvailableSearches(d || []))
      .catch(() => {});
    fetch(`${API_BASE_URL}/api/permissions/groups`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-tenant-id': tenant.id,
      },
    })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => setRoles(Array.isArray(d) ? d : d?.groups || []))
      .catch(() => {});
  }, [tenant?.id, session?.access_token]);

  // Dirty-state baseline tracking (includes description, accessControl, globalFilters!)
  const serializedPageState = useMemo(
    () => JSON.stringify({ name, description, iconName, widgets, accessControl, globalFilters }),
    [name, description, iconName, widgets, accessControl, globalFilters]
  );
  const baselineSnapshotRef = useRef<string | null>(null);
  const pendingBaselineSyncRef = useRef<boolean>(true);
  const hasCompletedInitialLayoutRef = useRef<boolean>(false);

  useEffect(() => {
    if (loading) return;
    if (pendingBaselineSyncRef.current || baselineSnapshotRef.current === null) {
      baselineSnapshotRef.current = serializedPageState;
      pendingBaselineSyncRef.current = false;
      setIsDirty(false);
      return;
    }
    setIsDirty(serializedPageState !== baselineSnapshotRef.current);
  }, [serializedPageState, loading]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Load page data
  useEffect(() => {
    if (draftMode) {
      pendingBaselineSyncRef.current = true;
      hasCompletedInitialLayoutRef.current = false;
      setName(initialDraftPage?.name || initialDraftPage?.title || 'Workspace Page');
      setDescription(initialDraftPage?.description || initialDraftPage?.config?.description || '');
      setIconName(initialDraftPage?.iconName || initialDraftPage?.icon || 'Layout');
      const rawW = Array.isArray(initialDraftPage?.widgets)
        ? initialDraftPage.widgets
        : Array.isArray(initialDraftPage?.config?.widgets)
        ? initialDraftPage.config.widgets
        : [];
      setWidgets(rawW.map((w: any, idx: number) => normalizeWidgetLayout(w, idx)));
      setAccessControl(
        initialDraftPage?.accessControl ||
          initialDraftPage?.config?.accessControl || { mode: 'all', allowedRoles: [], allowedTeams: [] }
      );
      setGlobalFilters(
        Array.isArray(initialDraftPage?.globalFilters || initialDraftPage?.config?.globalFilters)
          ? initialDraftPage?.globalFilters || initialDraftPage?.config?.globalFilters
          : []
      );
      setLoading(false);
      return;
    }

    const loadPage = async () => {
      if (!tenant?.id || !id) return;
      pendingBaselineSyncRef.current = true;
      hasCompletedInitialLayoutRef.current = false;
      setLoading(true);
      try {
        let targetId = id;
        const matched = modules.find(
          (m: any) =>
            m.type === 'PAGE' &&
            (slugify(m.name) === id || m.name.toLowerCase() === id.toLowerCase())
        );
        if (matched) targetId = matched.id;

        const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
        const pageMod = await fetchModule(targetId, tenant.id, token, modules);
        pendingBaselineSyncRef.current = true;
        setName(pageMod.name || '');
        setDescription(pageMod.description || pageMod.config?.description || '');
        setIconName(pageMod.iconName || pageMod.icon || 'Layers');
        if (id && pageMod?.name) setBreadcrumbOverride(id, pageMod.name);

        const rawW =
          pageMod.config?.widgets || pageMod.config?.config?.widgets || pageMod.widgets || [];
        setWidgets(rawW.map((w: any, idx: number) => normalizeWidgetLayout(w, idx)));
        setAccessControl(
          pageMod.config?.accessControl || { mode: 'all', allowedRoles: [], allowedTeams: [] }
        );
        setGlobalFilters(Array.isArray(pageMod.config?.globalFilters) ? pageMod.config.globalFilters : []);
      } catch (err) {
        console.error('Failed to load page', err);
        toast.error('Could not load page configuration.');
      } finally {
        setLoading(false);
      }
    };
    loadPage();
  }, [id, tenant?.id, session?.access_token, draftMode]);

  const detailsGuard = useArtifactDetailsGuard('Page', name);

  const handleSave = useCallback(
    async (override?: StudioArtifactDetailsValues) => {
      if (!override) {
        const ok = detailsGuard.ensureNamed('saving', (vals) => {
          void handleSave(vals);
        });
        if (!ok) return;
      }
      const effectiveName = (override?.name ?? name).trim();
      const effectiveDescription = (override?.description ?? description).trim();
      if (!effectiveName) {
        toast.error('Please enter a page name.');
        return;
      }

      if (draftMode) {
        onSaveDraft?.({
          ...(initialDraftPage || {}),
          id: initialDraftPage?.id || id,
          name: effectiveName,
          title: effectiveName,
          description: effectiveDescription,
          iconName,
          widgets,
          accessControl,
          globalFilters,
          config: { widgets, description: effectiveDescription, accessControl, globalFilters },
        });
        baselineSnapshotRef.current = serializedPageState;
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success(`"${effectiveName}" updated in Solution draft.`);
        return;
      }

      if (!tenant?.id || !id) return;
      const newSlug = slugify(effectiveName);
      const activePage = modules.find(
        (m: any) =>
          m.type === 'PAGE' &&
          (m.id === id || slugify(m.name) === id || m.name.toLowerCase() === id.toLowerCase())
      );
      const actualId = activePage ? activePage.id : id;

      const isDuplicate = modules.some(
        (m: any) => m.type === 'PAGE' && m.id !== actualId && slugify(m.name) === newSlug
      );
      if (isDuplicate) {
        toast.error(`A page named "${effectiveName}" already exists. Choose a different name.`);
        return;
      }

      setSaving(true);
      try {
        const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
        const response = await fetch(`${API_BASE_URL}/api/pages/${actualId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'x-tenant-id': tenant.id,
          },
          body: JSON.stringify({
            name: effectiveName,
            description: effectiveDescription,
            iconName,
            enabled: true,
            widgets,
            accessControl,
            globalFilters,
          }),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          throw new Error(errJson.error || 'Failed to save page');
        }

        pendingBaselineSyncRef.current = true;
        baselineSnapshotRef.current = serializedPageState;
        await refreshModules();
        setIsDirty(false);
        toast.success('Page saved.');
      } catch (err: any) {
        toast.error(err.message || 'Failed to save page');
      } finally {
        setSaving(false);
      }
    },
    [
      detailsGuard,
      name,
      description,
      draftMode,
      onSaveDraft,
      initialDraftPage,
      id,
      iconName,
      widgets,
      accessControl,
      globalFilters,
      serializedPageState,
      onDirtyChange,
      tenant?.id,
      modules,
      session?.access_token,
      refreshModules,
    ]
  );

  // Keyboard shortcuts (Ctrl+S, Ctrl+Z, Ctrl+Y, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (isEditable) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedWidgetId) {
        e.preventDefault();
        commitWidgets((prev) => prev.filter((w) => w.id !== selectedWidgetId));
        setSelectedWidgetId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleUndo, handleRedo, selectedWidgetId, commitWidgets]);

  const handleAddWidget = (type: string) => {
    const item = WIDGET_CATALOG.find((c) => c.type === type);
    const dims = item?.defaultDims || getWidgetDefaultDimensions(type);
    const maxY = widgets.reduce((max, w) => Math.max(max, (w.y || 0) + (w.h || 5)), 0);
    const props = JSON.parse(JSON.stringify(item?.defaultProperties || {}));
    if (type === 'search-widget' && !props.searchId && availableSearches[0]?.id) {
      props.searchId = availableSearches[0].id;
    }

    const newWidget = {
      id: `${type}-${Date.now()}`,
      type,
      title: item?.defaultTitle || 'Widget',
      x: 0,
      y: maxY,
      w: dims.w,
      h: dims.h,
      properties: props,
    };
    commitWidgets((prev) => [...prev, newWidget]);
    setSelectedWidgetId(newWidget.id);
    openRightPanel();
    toast.success(`Added ${item?.label || type}`);
  };

  const handleDuplicateWidget = (widget: any) => {
    const maxY = widgets.reduce((max, w) => Math.max(max, (w.y || 0) + (w.h || 5)), 0);
    const cloned = {
      ...JSON.parse(JSON.stringify(widget)),
      id: `${widget.type}-${Date.now()}`,
      title: `${widget.title || 'Widget'} (Copy)`,
      x: 0,
      y: maxY,
    };
    commitWidgets((prev) => [...prev, cloned]);
    setSelectedWidgetId(cloned.id);
    toast.success('Widget duplicated');
  };

  const handleDeleteWidget = (widgetId: string) => {
    commitWidgets((prev) => prev.filter((w) => w.id !== widgetId));
    if (selectedWidgetId === widgetId) setSelectedWidgetId(null);
  };

  const handleUpdateWidgetTitle = (widgetId: string, title: string) => {
    setWidgets((prev) => prev.map((w) => (w.id === widgetId ? { ...w, title } : w)));
  };

  // Resizable panel drag helpers
  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (ev: MouseEvent) => setLeftWidth(Math.max(220, Math.min(380, startW + (ev.clientX - startX))));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (ev: MouseEvent) => setRightWidth(Math.max(280, Math.min(480, startW - (ev.clientX - startX))));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const { width, containerRef, mounted } = useContainerWidth(loading, [leftOpen, rightOpen, isAIOpen, viewport]);

  const layout = useMemo(
    () =>
      widgets.map((w, idx) => {
        const dims = getWidgetDefaultDimensions(w.type);
        return {
          i: w.id,
          x: w.x ?? (idx % 2 === 0 ? 0 : 6),
          y: w.y ?? Math.floor(idx / 2) * dims.h,
          w: w.w ?? dims.w,
          h: w.h ?? dims.h,
          minW: dims.minW,
          minH: dims.minH,
        };
      }),
    [widgets]
  );

  const handleLayoutChange = (newLayout: any[]) => {
    let changed = false;
    const updated = widgets.map((w) => {
      const m = newLayout.find((l) => l.i === w.id);
      if (m && (w.x !== m.x || w.y !== m.y || w.w !== m.w || w.h !== m.h)) {
        changed = true;
        return { ...w, x: m.x, y: m.y, w: m.w, h: m.h };
      }
      return w;
    });
    if (changed) {
      if (!hasCompletedInitialLayoutRef.current) {
        hasCompletedInitialLayoutRef.current = true;
        pendingBaselineSyncRef.current = true;
      }
      setWidgets(updated);
    } else if (!hasCompletedInitialLayoutRef.current) {
      hasCompletedInitialLayoutRef.current = true;
    }
  };

  const performExitPage = () => {
    setIsBuilderFullscreen(false);
    navigate(returnUrl || '/workspace/settings/pages');
  };

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(performExitPage);

  const requestExitPage = () => {
    if (isDirty) setShowUnsavedConfirm(true);
    else triggerExit(performExitPage);
  };

  const PageIcon = (Icons as any)[iconName] || Icons.Layout;
  const selectedWidget = widgets.find((w) => w.id === selectedWidgetId) || null;

  const lifecycle = useStudioLifecycle({
    studioType: 'page',
    artifactId: id && id !== 'new' ? id : null,
    artifactName: name || 'Untitled Page',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({ name, description, widgets, iconName, accessControl, globalFilters }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (Array.isArray(snap.widgets)) setWidgets(snap.widgets.map(normalizeWidgetLayout));
      if (snap.iconName) setIconName(snap.iconName);
      if (snap.accessControl) setAccessControl(snap.accessControl);
      if (Array.isArray(snap.globalFilters)) setGlobalFilters(snap.globalFilters);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
  });

  const filteredCatalog = useMemo(() => {
    const q = toolboxSearch.trim().toLowerCase();
    if (!q) return WIDGET_CATALOG;
    return WIDGET_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
    );
  }, [toolboxSearch]);

  const aiEntityContext = useMemo(
    () => ({
      domain: 'page',
      id: id || 'new',
      title: name || 'Untitled Page',
      activeTab: isPreviewMode ? 'preview' : 'canvas',
      keyAttributes: {
        widgetCount: widgets.length,
        widgetTypes: widgets.map((w) => w.type),
        selectedWidgetId,
        selectedWidgetType: selectedWidget?.type || null,
      },
    }),
    [id, name, isPreviewMode, widgets, selectedWidgetId, selectedWidget?.type]
  );

  const studioContent = loading ? (
    <BuilderLoader label="Loading Page Studio..." icon={Layout} />
  ) : (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      {/* Unified Google-Style Top Header */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Page Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIconNode={
          !draftMode ? (
            <div ref={iconPickerRef} className="relative">
              <button
                type="button"
                onClick={() => setShowIconPicker((v) => !v)}
                title="Change page icon"
                className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
              >
                <PageIcon size={15} />
              </button>
              {showIconPicker && (
                <div className="absolute left-0 top-9 z-50 w-56 p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg grid grid-cols-4 gap-1.5">
                  {PAGE_ICONS.map((ic) => {
                    const Comp = (Icons as any)[ic] || Layout;
                    return (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => {
                          setIconName(ic);
                          setShowIconPicker(false);
                        }}
                        className={cn(
                          'p-2 rounded-lg flex items-center justify-center transition-colors cursor-pointer',
                          iconName === ic
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        )}
                      >
                        <Comp size={15} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : undefined
        }
        onClose={draftMode ? undefined : requestExitPage}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Page',
          name,
          description,
          placeholder: 'Untitled Page',
          promptOnLaunch: !loading && !draftMode && (!id || id === 'new'),
          onCancelCreate: requestExitPage,
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        right={
          <>
            <button
              type="button"
              onClick={() => setIsPreviewMode((p) => !p)}
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isPreviewMode
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              {isPreviewMode ? <Pencil size={13} /> : <Eye size={14} />}
              <span>{isPreviewMode ? 'Back to Edit' : 'Preview'}</span>
            </button>

            <button
              type="button"
              onClick={toggleAI}
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isAIOpen
                  ? 'bg-indigo-600 text-white'
                  : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
              )}
            >
              <Sparkles size={13} />
              <span>AI</span>
            </button>

            {!draftMode && name && (
              <button
                type="button"
                onClick={() => navigate(`/workspace/pages/${slugify(name)}`)}
                title="Open Live Workspace Page"
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <ExternalLink size={14} />
              </button>
            )}
          </>
        }
        onSave={() => handleSave()}
        isSaving={saving}
      />

      {/* Main 3-Column + Docked AI Workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {/* Left Sidebar: Searchable, Categorized Widget Toolbox */}
        {!isPreviewMode && leftOpen && (
          <aside
            style={{ width: leftWidth }}
            className="relative border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0 z-20"
          >
            <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={toolboxSearch}
                  onChange={(e) => setToolboxSearch(e.target.value)}
                  placeholder="Search widgets..."
                  className="w-full h-7.5 pl-8 pr-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setLeftOpen(false)}
                title="Collapse toolbox"
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <PanelLeftClose size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
              {WIDGET_CATEGORIES.map((cat) => {
                const items = filteredCatalog.filter((i) => i.category === cat.id);
                if (items.length === 0) return null;
                const isCollapsed = collapsedCategories[cat.id];
                return (
                  <div key={cat.id} className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCategories((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                      }
                      className="w-full flex items-center justify-between px-1 py-0.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <span>{cat.label}</span>
                      <ChevronDown
                        size={13}
                        className={cn('transition-transform', isCollapsed && '-rotate-90')}
                      />
                    </button>
                    {!isCollapsed && (
                      <div className="space-y-1">
                        {items.map((item) => (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => handleAddWidget(item.type)}
                            className="w-full flex items-start gap-2.5 p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-all text-left group cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/15 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                              {React.createElement(item.icon, { size: 14 })}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug mt-0.5">
                                {item.description}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right-edge resize handle */}
            <div
              onMouseDown={startResizeLeft}
              className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 transition-colors"
            />
          </aside>
        )}

        {/* Center Main Column: h-11 Utility Bar + WYSIWYG Canvas */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* h-11 Canvas Utility Toolbar (matching Module Studio) */}
          <div className="h-11 px-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0 z-20">
            <div className="flex items-center gap-2">
              {!isPreviewMode && !leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  title="Show widget toolbox"
                  className="h-7.5 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PanelLeftOpen size={14} />
                  <span>Widgets</span>
                </button>
              )}

              <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={past.length === 0}
                  title="Undo (Ctrl+Z)"
                  className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 disabled:opacity-30 cursor-pointer"
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={future.length === 0}
                  title="Redo (Ctrl+Y)"
                  className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 disabled:opacity-30 cursor-pointer"
                >
                  <Redo2 size={14} />
                </button>
              </div>

              <span className="text-[11px] text-zinc-400 hidden sm:inline">
                {widgets.length} {widgets.length === 1 ? 'widget' : 'widgets'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <CanvasZoomControl zoom={zoom} onChange={setZoom} onFit={() => setZoom(1)} />

              <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'desktop' as const, icon: Monitor, title: 'Desktop' },
                  { id: 'tablet' as const, icon: Tablet, title: 'Tablet (768px)' },
                  { id: 'mobile' as const, icon: Smartphone, title: 'Mobile (390px)' },
                ].map((vp) => (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => setViewport(vp.id)}
                    title={vp.title}
                    className={cn(
                      'p-1.5 rounded-md transition-colors cursor-pointer',
                      viewport === vp.id
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    )}
                  >
                    <vp.icon size={14} />
                  </button>
                ))}
              </div>

              {!isPreviewMode && !rightOpen && (
                <button
                  type="button"
                  onClick={openRightPanel}
                  title="Show properties panel"
                  className="h-7.5 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PanelRightOpen size={14} />
                  <span>Properties</span>
                </button>
              )}
            </div>
          </div>

          {/* Dotted Canvas Area with StudioDeviceFrame & True WYSIWYG WorkspaceWidgetRenderer */}
          <div
            className="flex-1 p-6 overflow-y-auto bg-zinc-100/60 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px] custom-scrollbar select-none"
            onClick={() => setSelectedWidgetId(null)}
          >
            <StudioDeviceFrame
              viewport={viewport}
              mode={isPreviewMode ? 'preview' : 'canvas'}
              desktopClassName="max-w-[1440px] mx-auto w-full"
              style={{ zoom }}
            >
              {globalFilters.length > 0 && (
                <PageGlobalFilterBar
                  enabledFilters={globalFilters}
                  value={previewFilterState}
                  onChange={setPreviewFilterState}
                  className="mb-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800 px-4"
                />
              )}
              <div ref={containerRef} className="w-full min-h-[420px]">
                {widgets.length === 0 ? (
                  <div className="h-72 flex flex-col items-center justify-center border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl text-center space-y-3 p-6 bg-white/90 dark:bg-zinc-900/90 mt-6">
                    <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                      <Layout size={22} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                        Start building your page
                      </h4>
                      <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                        Choose widgets from the left panel or open the AI assistant to assemble a layout.
                      </p>
                    </div>
                  </div>
                ) : (
                  mounted && (
                    <ReactGridLayout
                      className="layout"
                      layout={layout}
                      width={width}
                      onLayoutChange={handleLayoutChange}
                      gridConfig={{
                        cols: 12,
                        rowHeight: 50,
                        margin: [20, 20],
                        containerPadding: [0, 0],
                      }}
                      dragConfig={{
                        enabled: !isPreviewMode,
                        handle: '.drag-handle',
                      }}
                      resizeConfig={{
                        enabled: !isPreviewMode,
                      }}
                    >
                      {widgets.map((widget) => {
                        const isSelected = !isPreviewMode && selectedWidgetId === widget.id;
                        return (
                          <div
                            key={widget.id}
                            onClick={(e) => {
                              if (isPreviewMode) return;
                              e.stopPropagation();
                              setSelectedWidgetId(widget.id);
                            }}
                            className={cn(
                              'relative group rounded-xl transition-all',
                              !isPreviewMode && 'cursor-pointer',
                              isSelected
                                ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-zinc-100 dark:ring-offset-zinc-950'
                                : !isPreviewMode
                                ? 'hover:ring-1 hover:ring-indigo-400/50'
                                : ''
                            )}
                          >
                            {/* Floating Canvas Edit Toolbar (only in Edit mode) */}
                            {!isPreviewMode && (
                              <div
                                className={cn(
                                  'absolute -top-3 left-2.5 right-2.5 z-30 flex items-center justify-between pointer-events-none transition-opacity',
                                  isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                )}
                              >
                                <div className="pointer-events-auto inline-flex items-center gap-1 bg-zinc-900 dark:bg-zinc-800 text-white px-2 py-0.5 rounded-md shadow-sm text-[11px] font-medium">
                                  <span className="drag-handle cursor-grab active:cursor-grabbing text-zinc-400 hover:text-white pr-0.5">
                                    <GripVertical size={12} />
                                  </span>
                                  <span>{getWidgetLabel(widget.type)}</span>
                                </div>
                                <div className="pointer-events-auto inline-flex items-center gap-0.5 bg-zinc-900 dark:bg-zinc-800 text-white p-0.5 rounded-md shadow-sm">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDuplicateWidget(widget);
                                    }}
                                    title="Duplicate widget"
                                    className="p-1 rounded hover:bg-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                                  >
                                    <Copy size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteWidget(widget.id);
                                    }}
                                    title="Remove widget"
                                    className="p-1 rounded hover:bg-rose-600 text-zinc-300 hover:text-white cursor-pointer"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Exact Same Shared WorkspaceWidgetRenderer Used in Live Workspace */}
                            <div
                              className={cn(
                                'w-full h-full [&>div]:h-full',
                                !isPreviewMode && 'pointer-events-none'
                              )}
                            >
                              <WorkspaceWidgetRenderer
                                widget={widget}
                                tenant={tenant}
                                session={session}
                                activePage={{ id, name }}
                                isBuilderCanvas={!isPreviewMode}
                                globalFilters={previewFilterState}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </ReactGridLayout>
                  )
                )}
              </div>
            </StudioDeviceFrame>
          </div>
        </main>

        {/* Right Properties Inspector */}
        {!isPreviewMode && rightOpen && (
          <aside
            style={{ width: rightWidth }}
            className="relative border-l border-zinc-200 dark:border-zinc-800 shrink-0 z-20"
          >
            <div
              onMouseDown={startResizeRight}
              className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 transition-colors z-30"
            />
            <PagePropertiesInspector
              selectedWidget={selectedWidget}
              setWidgets={commitWidgets}
              onUpdateWidgetTitle={handleUpdateWidgetTitle}
              onOpenMetricStudio={setMetricStudioModal}
              availableSearches={availableSearches}
              modules={modules}
              menuConfig={menuConfig}
              tenant={tenant}
              session={session}
              teams={teams || []}
              roles={roles}
              accessControl={accessControl}
              onChangeAccessControl={setAccessControl}
              globalFilters={globalFilters}
              onChangeGlobalFilters={setGlobalFilters}
              onCollapse={() => setRightOpen(false)}
            />
          </aside>
        )}

        {/* Unified AI Copilot Drawer (replaces siloed PageAIBuilderModal) */}
        <StudioAICopilotDrawer
          isOpen={isAIOpen}
          onClose={() => setIsAIOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* In-Context Metric Studio */}
      {metricStudioModal && (
        <KpiBuilder
          initialKpi={metricStudioModal.kpi}
          onClose={() => setMetricStudioModal(null)}
          onSaveSuccess={(saved) => {
            commitWidgets((prev) =>
              prev.map((w) => {
                if (w.id !== metricStudioModal.widgetId) return w;
                if (typeof metricStudioModal.stripIndex === 'number') {
                  const cur: GlobalMetricEmbedConfig[] = w.properties?.metrics || [];
                  const next = cur.map((m, i) =>
                    i === metricStudioModal.stripIndex ? { ...m, kpiId: saved.id } : m
                  );
                  return { ...w, properties: { ...(w.properties || {}), metrics: next } };
                }
                return {
                  ...w,
                  properties: {
                    ...(w.properties || {}),
                    metricConfig: {
                      ...(w.properties?.metricConfig || { variant: saved.defaultVariant || 'standard' }),
                      kpiId: saved.id,
                    },
                  },
                };
              })
            );
            setMetricStudioModal(null);
          }}
        />
      )}

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="page"
          isSaving={saving}
          onSaveAndExit={async () => {
            await handleSave();
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            triggerExit(performExitPage);
          }}
          onDiscardAndExit={() => {
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            triggerExit(performExitPage);
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestExitPage}
      onEscape={showUnsavedConfirm ? undefined : requestExitPage}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Page Studio..."
      loaderIcon={Layout}
      isLoading={loading}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
