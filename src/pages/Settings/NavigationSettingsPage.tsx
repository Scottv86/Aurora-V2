import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  useNavigate,
  useSearchParams,
  useLocation,
} from 'react-router-dom';
import { BuilderSaveButton } from '../../components/Builders/Common/BuilderSaveButton';
import {
  StudioLifecycleToolbar,
  StudioVersionBadge,
} from '../../components/Builders/Common/StudioLifecycleControls';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import { StudioAICopilotDrawer } from '../../components/Builders/Common/StudioAICopilotDrawer';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import {
  Plus,
  ListPlus,
  Layout,
  Layers,
  Cpu,
  Trash2,
  Compass,
  Sliders,
  Shield,
  Settings,
  Eye,
  EyeOff,
  LayoutGrid,
  Search,
  Globe,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  BarChart3,
  X,
  Undo2,
  Redo2,
  Sparkles,
  PanelRight,
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  Copy,
  Download,
  Upload,
  RotateCcw,
  FileText,
  ListChecks,
  Pencil,
  Play,
  ZoomIn,
  ZoomOut,
  Lock,
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/UI/Primitives';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { NavigationArchitect } from '../../components/Settings/NavigationArchitect';
import {
  MenuIconPicker,
  MenuHealthModal,
  MenuHealthIssueItem,
  MenuPreviewAsModal,
  MenuAnalyticsModal,
  MenuAnalyticsData,
} from '../../components/Settings/MenuStudioModals';
import { systemDefaultMenuConfig } from '../../config/menuDefaults';
import { cn, slugify } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { BuilderLoader } from '../../components/Builders/Common/BuilderLoader';
import { BuilderOverlayShell, useBuilderExit } from '../../components/Builders/Common/BuilderOverlayShell';
import { QueueBuilder } from '../../components/Builders/QueueBuilder/QueueBuilder';
import { QueueEntity } from '../../types/platform';
import { AdvancedMenuConfig, MenuItem, MenuSection } from '../../types/menu';
import { SiteService, Site } from '../../services/siteService';
import { fetchSavedSearches } from '../../services/searchService';
import { SavedSearchEntity } from '../../types/searchBuilder';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { AURORA_APPS, AppItem as CatalogAppItem } from '../../config/appsCatalog';
import { PageLoader } from '../../components/UI/PageLoader';

type LayoutStyle = 'sidebar' | 'slim' | 'top';

interface PermissionGroupOption {
  id: string;
  name: string;
}

export const NavigationSettingsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const returnUrl = (location.state as any)?.returnUrl || searchParams.get('returnUrl');
  const { tenant, refetchContext, modules, members, teams, setIsBuilderFullscreen } = usePlatform();
  const { session } = useAuth();

  useEffect(() => {
    setIsBuilderFullscreen(true);
    return () => setIsBuilderFullscreen(false);
  }, [setIsBuilderFullscreen]);

  const authHeaders = useMemo(() => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tenant?.id ? { 'x-tenant-id': tenant.id } : {}),
    };
  }, [session?.access_token, tenant?.id]);

  // Core Studio State
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('sidebar');
  const [showBreadcrumbs, setShowBreadcrumbs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [positions, setPositions] = useState<any[]>([]);
  const [permissionGroups, setPermissionGroups] = useState<PermissionGroupOption[]>([]);
  const [impactCounts, setImpactCounts] = useState<Record<string, number>>({});
  const [navigationName, setNavigationName] = useState('');

  // Module Studio Exemplar Chrome State
  const [canvasMode, setCanvasMode] = useState<'edit' | 'preview'>('edit');
  const [canvasSearch, setCanvasSearch] = useState('');
  const [toolboxSearch, setToolboxSearch] = useState('');
  const [zoom, setZoom] = useState<75 | 100 | 125>(100);
  const [showPropertiesPanel, setShowPropertiesPanel] = useState(true);
  const [isAIOpen, setIsAIOpen] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<MenuAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);
  const [reverting, setReverting] = useState(false);
  const fileImportRef = useRef<HTMLInputElement | null>(null);

  // Health Audit State
  const [healthIssues, setHealthIssues] = useState<MenuHealthIssueItem[]>([]);
  const [healthTotalItems, setHealthTotalItems] = useState(0);
  const [loadingHealth, setLoadingHealth] = useState(false);

  // Selection state
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');

  // Target scope
  const initialScopeType = (searchParams.get('scopeType') as any) || 'default';
  const initialScopeId = searchParams.get('scopeId') || '';
  const [activeScope, setActiveScope] = useState<{
    type: 'default' | 'app' | 'role' | 'team' | 'position' | 'user';
    id: string;
  }>({ type: initialScopeType, id: initialScopeId });

  // Menu Config State + Undo/Redo History
  const [menuConfigState, setMenuConfigState] = useState<AdvancedMenuConfig>({
    default: { sections: [] },
    roles: {},
    teams: {},
    positions: {},
    users: {},
    apps: {},
  });
  const [undoStack, setUndoStack] = useState<AdvancedMenuConfig[]>([]);
  const [redoStack, setRedoStack] = useState<AdvancedMenuConfig[]>([]);

  const [isDirty, setIsDirty] = useState(false);
  const [isTitleEdited, setIsTitleEdited] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  // Mutual exclusion for Properties vs AI Copilot on < 1680px viewports (Module Studio pattern)
  const toggleAIPanel = () => {
    setIsAIOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setShowPropertiesPanel(false);
      }
      return next;
    });
  };
  const togglePropertiesPanel = () => {
    setShowPropertiesPanel((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setIsAIOpen(false);
      }
      return next;
    });
  };

  // Dirty tracking via baseline snapshot
  const serializedNavState = useMemo(
    () => JSON.stringify({ menuConfigState, layoutStyle, showBreadcrumbs }),
    [menuConfigState, layoutStyle, showBreadcrumbs]
  );
  const baselineNavSnapshotRef = useRef<string | null>(null);
  const pendingNavBaselineRef = useRef<boolean>(true);

  useEffect(() => {
    if (loading) return;
    if (pendingNavBaselineRef.current || baselineNavSnapshotRef.current === null) {
      baselineNavSnapshotRef.current = serializedNavState;
      pendingNavBaselineRef.current = false;
      setIsDirty(isTitleEdited);
      return;
    }
    setIsDirty(isTitleEdited || serializedNavState !== baselineNavSnapshotRef.current);
  }, [serializedNavState, isTitleEdited, loading]);

  const resolveScopeDisplayName = useCallback(
    (type: string, id: string) => {
      if (type === 'default') return 'Default Workspace';
      if (type === 'role') {
        const pg = permissionGroups.find((g) => g.id === id || g.name.toLowerCase() === id.toLowerCase());
        return pg ? pg.name : id;
      }
      if (type === 'team') return teams.find((t) => t.id === id)?.name || id;
      if (type === 'position') return positions.find((p) => p.id === id)?.title || id;
      if (type === 'user') return members.find((m) => m.id === id)?.name || id;
      if (type === 'app') return menuConfigState.apps?.[id]?.name || id;
      return id;
    },
    [permissionGroups, teams, positions, members, menuConfigState.apps]
  );

  // Sync navigation name when scope changes
  useEffect(() => {
    const { type, id } = activeScope;
    const label = resolveScopeDisplayName(type, id);
    if (type === 'default') {
      setNavigationName(menuConfigState.default?.title || 'Default Workspace Menu');
    } else if (type === 'app') {
      setNavigationName(menuConfigState.apps?.[id]?.name || (menuConfigState.apps?.[id] as any)?.title || label);
    } else if (type === 'role') {
      setNavigationName(menuConfigState.roles?.[id]?.title || `${label} Menu`);
    } else if (type === 'team') {
      setNavigationName(menuConfigState.teams?.[id]?.title || `${label} Menu`);
    } else if (type === 'position') {
      setNavigationName(menuConfigState.positions?.[id]?.title || `${label} Menu`);
    } else if (type === 'user') {
      setNavigationName(menuConfigState.users?.[id]?.title || `${label} Menu`);
    }
  }, [activeScope, menuConfigState, resolveScopeDisplayName]);

  // Add-tool modals & supporting asset libraries
  const [activeAddTool, setActiveAddTool] = useState<
    'link' | 'subtitle' | 'queue' | 'page' | 'system' | 'custom' | 'app' | 'site' | 'search' | 'report' | 'form' | 'list' | null
  >(null);
  const [appSearchQuery, setAppSearchQuery] = useState('');
  const [appCategoryFilter, setAppCategoryFilter] = useState<string>('All');
  const [siteSearchQuery, setSiteSearchQuery] = useState('');
  const [searchFilterQuery, setSearchFilterQuery] = useState('');
  const [reportFilterQuery, setReportFilterQuery] = useState('');
  const [formFilterQuery, setFormFilterQuery] = useState('');
  const [listFilterQuery, setListFilterQuery] = useState('');

  const [reportsList, setReportsList] = useState<any[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [formsList, setFormsList] = useState<any[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [globalLists, setGlobalLists] = useState<any[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [savedSearches, setSavedSearches] = useState<SavedSearchEntity[]>([]);
  const [loadingSearches, setLoadingSearches] = useState(false);
  const [sites, setSites] = useState<Site[]>([]);
  const [loadingSites, setLoadingSites] = useState(false);
  const [libraryQueues, setLibraryQueues] = useState<QueueEntity[]>([]);

  // Custom link form state
  const [customLabel, setCustomLabel] = useState('');
  const [customPath, setCustomPath] = useState('');
  const [customIcon, setCustomIcon] = useState('Link2');
  const [customOpenInNewTab, setCustomOpenInNewTab] = useState(false);

  // Queue Studio modal state
  const [selectedLibraryQueueId, setSelectedLibraryQueueId] = useState<string>('');
  const [isQueueStudioOpen, setIsQueueStudioOpen] = useState(false);
  const [editingQueueForStudio, setEditingQueueForStudio] = useState<QueueEntity | null>(null);

  const fetchAnalytics = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingAnalytics(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/menus/analytics`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingAnalytics(false);
    }
  }, [tenant?.id, authHeaders]);

  const fetchHealth = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingHealth(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/menus/health`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setHealthIssues(Array.isArray(data.issues) ? data.issues : []);
        setHealthTotalItems(data.totalItems || 0);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingHealth(false);
    }
  }, [tenant?.id, authHeaders]);

  const fetchReports = async () => {
    if (!tenant?.id) return;
    setLoadingReports(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setReportsList(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoadingReports(false);
    }
  };

  const fetchForms = async () => {
    if (!tenant?.id) return;
    setLoadingForms(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/forms`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setFormsList(Array.isArray(data) ? data : Array.isArray(data?.forms) ? data.forms : []);
      }
    } finally {
      setLoadingForms(false);
    }
  };

  const fetchGlobalLists = async () => {
    if (!tenant?.id) return;
    setLoadingLists(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setGlobalLists(Array.isArray(data) ? data : Array.isArray(data?.lists) ? data.lists : []);
      }
    } finally {
      setLoadingLists(false);
    }
  };

  const fetchSearches = async () => {
    if (!tenant?.id) return;
    setLoadingSearches(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const data = await fetchSavedSearches(tenant.id, token);
      setSavedSearches(data || []);
    } finally {
      setLoadingSearches(false);
    }
  };

  const fetchLibraryQueues = async () => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/queues`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setLibraryQueues(Array.isArray(data) ? data : []);
      }
    } catch {
      // non-fatal
    }
  };

  // Initial hydration from authoritative /api/menus, /api/positions, /api/permissions/groups
  useEffect(() => {
    if (!tenant?.id) return;
    let cancelled = false;
    const hydrate = async () => {
      pendingNavBaselineRef.current = true;
      try {
        const [menusRes, posRes, permRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/menus`, { headers: authHeaders }).catch((): Response | null => null),
          fetch(`${API_BASE_URL}/api/positions`, { headers: authHeaders }).catch((): Response | null => null),
          fetch(`${API_BASE_URL}/api/permissions/groups`, { headers: authHeaders }).catch((): Response | null => null),
        ]);

        if (cancelled) return;

        if (menusRes?.ok) {
          const data = await menusRes.json();
          const advanced: AdvancedMenuConfig = {
            default: data.default?.sections?.length ? data.default : JSON.parse(JSON.stringify(systemDefaultMenuConfig)),
            roles: data.roles || {},
            teams: data.teams || {},
            positions: data.positions || {},
            users: data.users || {},
            apps: data.apps || {},
            solutionMenus: data.solutionMenus || [],
          };
          setMenuConfigState(advanced);
          if (data.layoutStyle) setLayoutStyle(data.layoutStyle as LayoutStyle);
          setShowBreadcrumbs(data.showBreadcrumbs !== false);
          if (data.impactCounts) setImpactCounts(data.impactCounts);
        } else {
          const tConfig = (tenant.menuConfig as any) || {};
          const advanced: AdvancedMenuConfig = {
            default: tConfig?.default?.sections?.length
              ? tConfig.default
              : tConfig?.sections?.length
                ? { sections: tConfig.sections }
                : JSON.parse(JSON.stringify(systemDefaultMenuConfig)),
            roles: tConfig?.roles || {},
            teams: tConfig?.teams || {},
            positions: tConfig?.positions || {},
            users: tConfig?.users || {},
            apps: tConfig?.apps || {},
            solutionMenus: tConfig?.solutionMenus || [],
          };
          setMenuConfigState(advanced);
          if (tenant?.branding?.layout_style) setLayoutStyle(tenant.branding.layout_style as LayoutStyle);
          setShowBreadcrumbs(tenant?.branding?.show_breadcrumbs !== false);
        }

        if (posRes?.ok) {
          const p = await posRes.json();
          setPositions(Array.isArray(p) ? p : []);
        }
        if (permRes?.ok) {
          const g = await permRes.json();
          const list = Array.isArray(g) ? g : Array.isArray(g?.groups) ? g.groups : [];
          setPermissionGroups(list.map((it: any) => ({ id: it.id, name: it.name })));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    hydrate();
    fetchLibraryQueues();
    fetchHealth();
    SiteService.getSites()
      .then((d) => setSites(d || []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tenant?.id, session?.access_token]);

  useEffect(() => {
    if (activeAddTool === 'search' && savedSearches.length === 0) fetchSearches();
    if (activeAddTool === 'report' && reportsList.length === 0) fetchReports();
    if (activeAddTool === 'form' && formsList.length === 0) fetchForms();
    if (activeAddTool === 'list' && globalLists.length === 0) fetchGlobalLists();
    if (activeAddTool === 'site' && sites.length === 0) {
      setLoadingSites(true);
      SiteService.getSites()
        .then((d) => setSites(d || []))
        .finally(() => setLoadingSites(false));
    }
  }, [activeAddTool]);

  const activeSections = useMemo(() => {
    const { type, id } = activeScope;
    if (type === 'default') return menuConfigState.default?.sections || [];
    if (type === 'app') return menuConfigState.apps?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'role') return menuConfigState.roles?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'team') return menuConfigState.teams?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'position') return menuConfigState.positions?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'user') return menuConfigState.users?.[id]?.sections || menuConfigState.default?.sections || [];
    return [];
  }, [menuConfigState, activeScope]);

  useEffect(() => {
    if (activeSections.length > 0 && (!selectedSectionId || !activeSections.some((s) => s.id === selectedSectionId))) {
      setSelectedSectionId(activeSections[0].id);
    }
  }, [activeSections, selectedSectionId]);

  const handleSectionsChange = useCallback(
    (newSections: MenuSection[]) => {
      setMenuConfigState((prev) => {
        setUndoStack((u) => [...u.slice(-24), JSON.parse(JSON.stringify(prev))]);
        setRedoStack([]);
        const { type, id } = activeScope;
        const updated = { ...prev };
        if (type === 'default') {
          updated.default = { ...updated.default, sections: newSections };
        } else if (type === 'app') {
          updated.apps = {
            ...(updated.apps || {}),
            [id]: { ...(updated.apps?.[id] || { id, name: navigationName || id }), sections: newSections },
          };
        } else if (type === 'role') {
          updated.roles = { ...updated.roles, [id]: { ...(updated.roles[id] || {}), sections: newSections } };
        } else if (type === 'team') {
          updated.teams = { ...updated.teams, [id]: { ...(updated.teams[id] || {}), sections: newSections } };
        } else if (type === 'position') {
          updated.positions = { ...updated.positions, [id]: { ...(updated.positions[id] || {}), sections: newSections } };
        } else if (type === 'user') {
          updated.users = { ...updated.users, [id]: { ...(updated.users[id] || {}), sections: newSections } };
        }
        return updated;
      });
    },
    [activeScope]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(menuConfigState))]);
    setUndoStack((u) => u.slice(0, -1));
    setMenuConfigState(prev);
  }, [undoStack, menuConfigState]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, JSON.parse(JSON.stringify(menuConfigState))]);
    setRedoStack((r) => r.slice(0, -1));
    setMenuConfigState(next);
  }, [redoStack, menuConfigState]);

  const isOverrideActive = activeScope.type !== 'default';

  const handleSave = useCallback(async () => {
    if (!tenant?.id) {
      toast.error('No active workspace found.');
      return;
    }
    setSaving(true);
    try {
      const { type, id } = activeScope;
      const endpoint =
        type === 'default'
          ? `${API_BASE_URL}/api/menus/default`
          : `${API_BASE_URL}/api/menus/${type}/${encodeURIComponent(id)}`;

      const bodyPayload: Record<string, any> = {
        title: navigationName || resolveScopeDisplayName(type, id),
        ...(type === 'app' ? { name: navigationName || resolveScopeDisplayName(type, id) } : {}),
        sections: activeSections,
      };
      if (type === 'default') {
        bodyPayload.layoutStyle = layoutStyle;
        bodyPayload.showBreadcrumbs = showBreadcrumbs;
      }

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to save menu (${res.status})`);
      }

      pendingNavBaselineRef.current = true;
      baselineNavSnapshotRef.current = serializedNavState;
      setIsTitleEdited(false);
      setIsDirty(false);
      await Promise.all([refetchContext(), fetchHealth()]);
      toast.success('Menu saved and published.');
    } catch (error: any) {
      toast.error(error.message || 'Failed to save menu');
    } finally {
      setSaving(false);
    }
  }, [
    tenant?.id,
    activeScope,
    navigationName,
    activeSections,
    layoutStyle,
    showBreadcrumbs,
    authHeaders,
    serializedNavState,
    refetchContext,
    fetchHealth,
    resolveScopeDisplayName,
  ]);

  // Global keyboard shortcuts (Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if ((e.target as HTMLElement)?.tagName !== 'INPUT' && (e.target as HTMLElement)?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        if ((e.target as HTMLElement)?.tagName !== 'INPUT' && (e.target as HTMLElement)?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleUndo, handleRedo]);

  // Listen for one-click "Apply to Menu Studio" proposals from the unified AI Copilot drawer
  useEffect(() => {
    const onApplyMenuProposal = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail || !Array.isArray(detail.sections)) return;
      handleSectionsChange(detail.sections);
      if (detail.title) {
        setNavigationName(detail.title);
        setIsTitleEdited(true);
      }
      if (detail.layoutStyle && ['sidebar', 'slim', 'top'].includes(detail.layoutStyle)) {
        setLayoutStyle(detail.layoutStyle);
      }
      if (typeof detail.showBreadcrumbs === 'boolean') {
        setShowBreadcrumbs(detail.showBreadcrumbs);
      }
      toast.success(`Applied AI proposal: ${detail.summary || 'Menu updated'}. Click Save to publish.`);
    };
    window.addEventListener('aurora:apply_menu_changes', onApplyMenuProposal);
    return () => window.removeEventListener('aurora:apply_menu_changes', onApplyMenuProposal);
  }, [handleSectionsChange]);

  const handleConfirmRevertOverride = async () => {
    if (!isOverrideActive || !tenant?.id) return;
    setReverting(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/menus/${activeScope.type}/${encodeURIComponent(activeScope.id)}`,
        { method: 'DELETE', headers: authHeaders }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to revert custom menu');
      }
      setMenuConfigState((prev) => {
        const updated = { ...prev };
        if (activeScope.type === 'role') {
          const { [activeScope.id]: _, ...rest } = updated.roles;
          updated.roles = rest;
        } else if (activeScope.type === 'team') {
          const { [activeScope.id]: _, ...rest } = updated.teams;
          updated.teams = rest;
        } else if (activeScope.type === 'position') {
          const { [activeScope.id]: _, ...rest } = updated.positions;
          updated.positions = rest;
        } else if (activeScope.type === 'user') {
          const { [activeScope.id]: _, ...rest } = updated.users;
          updated.users = rest;
        } else if (activeScope.type === 'app') {
          const { [activeScope.id]: _, ...rest } = updated.apps || {};
          updated.apps = rest;
        }
        return updated;
      });
      setShowRevertConfirm(false);
      setActiveScope({ type: 'default', id: '' });
      setSearchParams({ scopeType: 'default' });
      await refetchContext();
      toast.success('Reverted to Default Workspace Menu.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to revert custom menu');
    } finally {
      setReverting(false);
    }
  };

  // Export & Import JSON
  const handleExportJson = () => {
    const payload = {
      title: navigationName,
      scope: activeScope,
      layoutStyle,
      showBreadcrumbs,
      sections: activeSections,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(navigationName || 'workspace-menu')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported menu JSON.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const importedSections = Array.isArray(parsed.sections)
          ? parsed.sections
          : Array.isArray(parsed.default?.sections)
            ? parsed.default.sections
            : null;
        if (!importedSections) {
          toast.error('Invalid menu JSON: expected a "sections" array.');
          return;
        }
        handleSectionsChange(importedSections);
        if (parsed.title) {
          setNavigationName(parsed.title);
          setIsTitleEdited(true);
        }
        toast.success(`Imported ${importedSections.length} sections. Click Save to publish.`);
      } catch {
        toast.error('Could not parse JSON file.');
      } finally {
        if (fileImportRef.current) fileImportRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const addItemToActiveSection = (item: MenuItem) => {
    if (activeSections.length === 0) {
      const newSec: MenuSection = { id: `section-${Date.now()}`, title: 'Main', items: [item] };
      handleSectionsChange([newSec]);
      setSelectedSectionId(newSec.id);
      setSelectedItemId(item.id);
      toast.success(`Added "${item.label}"`);
      return;
    }

    const targetIndex =
      activeSections.findIndex((s) => s.id === selectedSectionId) !== -1
        ? activeSections.findIndex((s) => s.id === selectedSectionId)
        : 0;

    const updated = [...activeSections];
    updated[targetIndex] = {
      ...updated[targetIndex],
      items: [...(updated[targetIndex].items || []), item],
    };

    handleSectionsChange(updated);
    toast.success(`Added "${item.label}" to "${updated[targetIndex].title}"`);
    setSelectedItemId(item.id);
  };

  const handleAddSection = () => {
    const newSec: MenuSection = {
      id: `section-${Date.now()}`,
      title: 'New Section',
      items: [],
    };
    handleSectionsChange([...activeSections, newSec]);
    setSelectedSectionId(newSec.id);
  };

  const handleDropToolboxItem = (sectionId: string, toolData: any) => {
    const { toolType } = toolData;
    setSelectedSectionId(sectionId);
    if (toolType === 'link') {
      const newItem: MenuItem = {
        id: `link-${Date.now()}`,
        label: 'Custom Link',
        iconName: 'Link2',
        to: '/workspace/custom-link',
        isVisible: true,
      };
      const updated = activeSections.map((sec) =>
        sec.id === sectionId ? { ...sec, items: [...sec.items, newItem] } : sec
      );
      handleSectionsChange(updated);
      setSelectedItemId(newItem.id);
      toast.success('Added Custom Link');
    } else if (toolType === 'subtitle') {
      const newItem: MenuItem = {
        id: `sub-${Date.now()}`,
        label: 'GROUP HEADING',
        iconName: 'Sliders',
        isSubtitle: true,
        isVisible: true,
      };
      const updated = activeSections.map((sec) =>
        sec.id === sectionId ? { ...sec, items: [...sec.items, newItem] } : sec
      );
      handleSectionsChange(updated);
      setSelectedItemId(newItem.id);
      toast.success('Added Group Heading');
    } else {
      setActiveAddTool(toolType);
    }
  };

  const handleAddCustomItem = (type: 'link' | 'subtitle') => {
    if (!customLabel.trim()) {
      toast.error('Please enter a label.');
      return;
    }
    if (type === 'link' && /^\s*(javascript|data|vbscript)\s*:/i.test(customPath)) {
      toast.error('Unsafe URL protocol is not allowed.');
      return;
    }
    const isSubtitle = type === 'subtitle';
    const newItem: MenuItem = {
      id: `custom:${Date.now()}`,
      label: customLabel.trim(),
      iconName: customIcon || 'Link2',
      isVisible: true,
      ...(isSubtitle
        ? { isSubtitle: true }
        : {
            to: customPath.trim(),
            openInNewTab: customOpenInNewTab || /^https?:\/\//i.test(customPath.trim()),
          }),
    };
    addItemToActiveSection(newItem);
    setCustomLabel('');
    setCustomPath('');
    setCustomOpenInNewTab(false);
    setActiveAddTool(null);
  };

  // Filtered asset lists
  const activeCustomModules = useMemo(() => {
    return modules.filter((mod: any) => {
      if (mod.type === 'PAGE') return false;
      if (mod.status !== 'ACTIVE' && !mod.enabled) return false;
      const isPlatform = PLATFORM_MODULES.some(
        (pm) => pm.id === mod.id || pm.id === mod.templateId || pm.name === mod.name || pm.slug === mod.templateId
      );
      if (isPlatform) return false;
      if (mod.isGlobal || mod.isIntakeTriage || mod.config?.isIntakeTriage) return false;
      return true;
    });
  }, [modules]);

  const availableCatalogApps = useMemo(() => {
    const list: CatalogAppItem[] = [...AURORA_APPS];
    if (tenant?.enabledApps && Array.isArray(tenant.enabledApps)) {
      for (const appId of tenant.enabledApps) {
        if (!list.some((a) => a.id === appId)) {
          list.push({
            id: appId,
            label: appId.charAt(0).toUpperCase() + appId.slice(1).replace(/-/g, ' '),
            iconName: 'Layout',
            description: 'Workspace utility app',
            color: 'text-indigo-500',
            to: `/workspace/apps/${appId}`,
            category: 'Productivity',
            status: 'active',
          });
        }
      }
    }
    return list;
  }, [tenant?.enabledApps]);

  const filteredCatalogApps = useMemo(() => {
    let list = availableCatalogApps;
    if (appCategoryFilter !== 'All') list = list.filter((a) => a.category === appCategoryFilter);
    if (!appSearchQuery.trim()) return list;
    const q = appSearchQuery.toLowerCase().trim();
    return list.filter(
      (a) => a.label.toLowerCase().includes(q) || a.id.toLowerCase().includes(q) || (a.description || '').toLowerCase().includes(q)
    );
  }, [availableCatalogApps, appSearchQuery, appCategoryFilter]);

  const filteredSites = useMemo(() => {
    const q = siteSearchQuery.toLowerCase().trim();
    if (!q) return sites;
    return sites.filter(
      (s) => s.name?.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q) || (s.domain || '').toLowerCase().includes(q)
    );
  }, [sites, siteSearchQuery]);

  const filteredSavedSearches = useMemo(() => {
    const q = searchFilterQuery.toLowerCase().trim();
    if (!q) return savedSearches;
    return savedSearches.filter((s) => s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q));
  }, [savedSearches, searchFilterQuery]);

  const filteredReports = useMemo(() => {
    const q = reportFilterQuery.toLowerCase().trim();
    if (!q) return reportsList;
    return reportsList.filter((r) => r.name?.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q));
  }, [reportsList, reportFilterQuery]);

  const filteredForms = useMemo(() => {
    const q = formFilterQuery.toLowerCase().trim();
    if (!q) return formsList;
    return formsList.filter((f) => (f.name || f.title || '').toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q));
  }, [formsList, formFilterQuery]);

  const filteredGlobalLists = useMemo(() => {
    const q = listFilterQuery.toLowerCase().trim();
    if (!q) return globalLists;
    return globalLists.filter((l) => (l.name || '').toLowerCase().includes(q) || (l.description || '').toLowerCase().includes(q));
  }, [globalLists, listFilterQuery]);

  // Selected Item Resolution
  const selectedItemInfo = useMemo(() => {
    if (!selectedItemId) return null;
    for (const sec of activeSections) {
      for (const item of sec.items || []) {
        if (item.id === selectedItemId) return { item, sectionId: sec.id, isChild: false, parentId: null };
        if (item.children) {
          for (const child of item.children) {
            if (child.id === selectedItemId) return { item: child, sectionId: sec.id, isChild: true, parentId: item.id };
          }
        }
      }
    }
    return null;
  }, [selectedItemId, activeSections]);

  const updateSelectedItemInSections = (updates: Partial<MenuItem>) => {
    if (!selectedItemInfo) return;
    handleSectionsChange(
      activeSections.map((sec) => {
        if (sec.id !== selectedItemInfo.sectionId) return sec;
        return {
          ...sec,
          items: sec.items.map((it) => {
            if (it.id === selectedItemInfo.item.id) return { ...it, ...updates };
            if (it.children) {
              return {
                ...it,
                children: it.children.map((c) => (c.id === selectedItemInfo.item.id ? { ...c, ...updates } : c)),
              };
            }
            return it;
          }),
        };
      })
    );
  };

  const duplicateSelectedItem = () => {
    if (!selectedItemInfo) return;
    const copy: MenuItem = {
      ...JSON.parse(JSON.stringify(selectedItemInfo.item)),
      id: `item-${Date.now()}`,
      label: `${selectedItemInfo.item.label} (Copy)`,
    };
    handleSectionsChange(
      activeSections.map((sec) => {
        if (sec.id !== selectedItemInfo.sectionId) return sec;
        return { ...sec, items: [...sec.items, copy] };
      })
    );
    setSelectedItemId(copy.id);
    toast.success('Duplicated menu item');
  };

  const isSelectedItemQueue = Boolean(
    selectedItemInfo?.item.queueConfig ||
      selectedItemInfo?.item.isUnifiedQueue ||
      selectedItemInfo?.item.to?.startsWith('/workspace/queues/') ||
      selectedItemInfo?.item.to?.includes('queueId=')
  );

  const brokenItemIdsForCurrentScope = useMemo(() => {
    const set = new Set<string>();
    for (const iss of healthIssues) {
      if (iss.scopeType === activeScope.type && (iss.scopeId || '') === (activeScope.id || '')) {
        set.add(iss.itemId);
      }
    }
    return set;
  }, [healthIssues, activeScope]);

  const selectedItemHealthIssue = useMemo(() => {
    if (!selectedItemInfo) return null;
    return (
      healthIssues.find(
        (iss) =>
          iss.itemId === selectedItemInfo.item.id &&
          iss.scopeType === activeScope.type &&
          (iss.scopeId || '') === (activeScope.id || '')
      ) || null
    );
  }, [healthIssues, selectedItemInfo, activeScope]);

  const handleRemoveBrokenLinksInCurrentScope = () => {
    if (brokenItemIdsForCurrentScope.size === 0) return;
    handleSectionsChange(
      activeSections.map((sec) => ({
        ...sec,
        items: (sec.items || [])
          .filter((it) => !brokenItemIdsForCurrentScope.has(it.id))
          .map((it) => ({
            ...it,
            children: it.children?.filter((c) => !brokenItemIdsForCurrentScope.has(c.id)),
          })),
      }))
    );
    setShowHealthModal(false);
    toast.success(`Removed ${brokenItemIdsForCurrentScope.size} broken link(s). Click Save to apply.`);
  };

  // Queue Studio handlers
  const handleAddQueueItem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const selectedQueue = libraryQueues.find((q) => q.id === selectedLibraryQueueId);
    if (!selectedQueue) {
      toast.error('Please select a queue.');
      return;
    }
    const targetMod = selectedQueue.moduleId ? (modules || []).find((m: any) => m.id === selectedQueue.moduleId) : undefined;
    const targetSlug = selectedQueue.slug || slugify(selectedQueue.name);
    addItemToActiveSection({
      id: `nav_queue_${selectedQueue.id}_${Date.now()}`,
      label: selectedQueue.name,
      iconName: selectedQueue.iconName || (selectedQueue.isUnifiedQueue ? 'Inbox' : 'ListOrdered'),
      description: selectedQueue.description,
      isVisible: true,
      moduleId: selectedQueue.moduleId,
      moduleIds: selectedQueue.moduleIds,
      isUnifiedQueue: selectedQueue.isUnifiedQueue,
      to: selectedQueue.isUnifiedQueue
        ? `/workspace/queues/${targetSlug}`
        : targetMod
          ? `/workspace/modules/${targetMod.id}?queueId=${targetSlug}`
          : `/workspace/queues/${targetSlug}`,
      queueConfig: selectedQueue.queueConfig,
    });
    setActiveAddTool(null);
    setSelectedLibraryQueueId('');
  };

  const handleSaveFromQueueStudio = async (queueData: QueueEntity) => {
    if (!tenant?.id) return;
    try {
      const apiRes = await fetch(`${API_BASE_URL}/api/queues`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(queueData),
      });
      if (!apiRes.ok) {
        const err = await apiRes.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save queue');
      }
      await fetchLibraryQueues();
      setSelectedLibraryQueueId(queueData.id);
      toast.success(`Queue "${queueData.name}" saved.`);
      setIsQueueStudioOpen(false);
      setEditingQueueForStudio(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save queue');
    }
  };

  // Exit & Lifecycle
  const performExitMenu = () => {
    setIsBuilderFullscreen(false);
    if (returnUrl) navigate(returnUrl);
    else navigate('/workspace/settings/navigation');
  };
  const { isVisible: isOverlayVisible, triggerExit: triggerMenuExit, handleExitComplete: handleMenuExitComplete } =
    useBuilderExit(performExitMenu);

  const requestExitMenu = () => {
    if (isDirty) setShowUnsavedConfirm(true);
    else triggerMenuExit(performExitMenu);
  };

  const menuLifecycle = useStudioLifecycle({
    studioType: 'menu',
    artifactId: `menu_${activeScope.type}_${activeScope.id || 'default'}`,
    artifactName: navigationName || 'Workspace Menu',
    isDirty,
    getSnapshot: () => ({
      navigationName,
      layoutStyle,
      showBreadcrumbs,
      activeScope,
      menuConfigState,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.navigationName) setNavigationName(snap.navigationName);
      if (snap.layoutStyle) setLayoutStyle(snap.layoutStyle);
      if (snap.showBreadcrumbs !== undefined) setShowBreadcrumbs(snap.showBreadcrumbs);
      if (snap.menuConfigState) setMenuConfigState(snap.menuConfigState);
      setIsDirty(true);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
  });

  // Toolbox groups
  const toolboxGroups = useMemo(() => {
    const q = toolboxSearch.toLowerCase().trim();
    const groups = [
      {
        title: 'Structure',
        items: [
          { type: 'link', label: 'Custom or External Link', desc: 'Internal route or external URL', icon: ListPlus, accent: 'group-hover:text-indigo-500' },
          { type: 'subtitle', label: 'Group Heading', desc: 'Visual label inside a section', icon: Sliders, accent: 'group-hover:text-indigo-500' },
        ],
      },
      {
        title: 'Modules & Data',
        items: [
          { type: 'custom', label: 'Modules', desc: 'Modules from Module Studio', icon: Layers, accent: 'group-hover:text-indigo-500' },
          { type: 'system', label: 'Aurora Platform Modules', desc: 'Directory, Records, Service Desk', icon: Shield, accent: 'group-hover:text-indigo-500' },
          { type: 'list', label: 'Global Lists', desc: 'Reference lists & lookup tables', icon: ListChecks, accent: 'group-hover:text-indigo-500' },
          { type: 'form', label: 'Forms', desc: 'Intake & data capture forms', icon: FileText, accent: 'group-hover:text-indigo-500' },
        ],
      },
      {
        title: 'Views & Analytics',
        items: [
          { type: 'queue', label: 'Work Queues', desc: 'Filtered single or unified queues', icon: Cpu, accent: 'group-hover:text-indigo-500' },
          { type: 'page', label: 'Workspace Pages', desc: 'Published visual dashboards', icon: Layout, accent: 'group-hover:text-indigo-500' },
          { type: 'search', label: 'Saved Searches', desc: 'Cross-module search views', icon: Search, accent: 'group-hover:text-indigo-500' },
          { type: 'report', label: 'Reports & Dashboards', desc: 'BI charts & KPI reports', icon: BarChart3, accent: 'group-hover:text-amber-500' },
        ],
      },
      {
        title: 'Apps & Portals',
        items: [
          { type: 'app', label: 'Workspace Apps', desc: 'Inbox, Drive, Docs & suite apps', icon: LayoutGrid, accent: 'group-hover:text-indigo-500' },
          { type: 'site', label: 'Sites & Portals', desc: 'Published portals & websites', icon: Globe, accent: 'group-hover:text-emerald-500' },
        ],
      },
    ];
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => it.label.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0);
  }, [toolboxSearch]);

  const currentScopeKey = activeScope.type === 'default' ? 'default' : `${activeScope.type}:${activeScope.id}`;
  const currentAffectedSeats = impactCounts[currentScopeKey] ?? (activeScope.type === 'default' ? members.length : 0);

  const aiEntityContext = useMemo(
    () => ({
      domain: 'menu',
      id: `menu_${activeScope.type}_${activeScope.id || 'default'}`,
      title: navigationName || 'Workspace Menu',
      status: isDirty ? 'Unsaved Changes' : 'Published',
      keyAttributes: {
        scopeType: activeScope.type,
        scopeId: activeScope.id || 'default',
        scopeLabel: resolveScopeDisplayName(activeScope.type, activeScope.id),
        layoutStyle,
        showBreadcrumbs,
        sectionCount: activeSections.length,
        brokenLinksCount: brokenItemIdsForCurrentScope.size,
        sections: activeSections.map((s) => ({
          id: s.id,
          title: s.title,
          itemCount: s.items?.length || 0,
          items: (s.items || []).map((i) => ({ label: i.label, to: i.to, isVisible: i.isVisible !== false })),
        })),
      },
    }),
    [
      activeScope,
      navigationName,
      isDirty,
      layoutStyle,
      showBreadcrumbs,
      activeSections,
      brokenItemIdsForCurrentScope.size,
      resolveScopeDisplayName,
    ]
  );

  if (loading) {
    return (
      <StudioAccessGuard studioName="Menu Studio" requiredCapability="manage:settings">
        <BuilderOverlayShell
          isOpen={isOverlayVisible}
          onBackdropClick={requestExitMenu}
          onEscape={requestExitMenu}
          onExitComplete={handleMenuExitComplete}
        >
          <BuilderLoader label="Loading Menu Studio..." icon={Compass} />
        </BuilderOverlayShell>
      </StudioAccessGuard>
    );
  }

  return (
    <StudioAccessGuard studioName="Menu Studio" requiredCapability="manage:settings">
      <BuilderOverlayShell
        isOpen={isOverlayVisible}
        onBackdropClick={requestExitMenu}
        onEscape={showUnsavedConfirm ? undefined : requestExitMenu}
        onExitComplete={handleMenuExitComplete}
        loaderLabel="Loading Menu Studio..."
        loaderIcon={Compass}
        isLoading={loading}
      >
        <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden font-sans select-none">
          {/* Unified Google-Style 48px Top Header Bar (Module Studio Exemplar) */}
          <div className="h-12 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 flex items-center justify-between gap-2 z-20 relative">
            {/* Left: Studio Icon + Breadcrumb + Editable Name */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Compass size={15} />
              </div>
              <span className="hidden md:inline-flex items-center text-sm font-medium text-zinc-500 dark:text-zinc-400 tracking-tight whitespace-nowrap shrink-0">
                Menu Studio
              </span>
              <span className="hidden md:inline text-zinc-300 dark:text-zinc-700 text-sm shrink-0">/</span>
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="text"
                  placeholder="Untitled Menu"
                  value={navigationName}
                  onChange={(e) => {
                    setNavigationName(e.target.value);
                    setIsTitleEdited(true);
                  }}
                  className="text-sm font-semibold text-zinc-900 dark:text-white bg-transparent border-none outline-none focus:ring-1 focus:ring-indigo-500/30 rounded-md px-1.5 py-0.5 min-w-[120px] max-w-[220px] truncate"
                />
                {isDirty && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />}
                <StudioVersionBadge lifecycle={menuLifecycle} />
                <span
                  className={cn(
                    'hidden xl:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0',
                    isOverrideActive
                      ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                      : 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                  )}
                >
                  {resolveScopeDisplayName(activeScope.type, activeScope.id)}
                </span>
              </div>
            </div>

            {/* Right: Scope Switcher, Preview, Properties, AI Copilot, Save, Lifecycle, Close */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Scope Selector */}
              <div className="flex items-center gap-1.5 bg-zinc-100/80 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 h-8 text-xs font-medium">
                <Sliders size={12} className="text-zinc-400 shrink-0" />
                <select
                  className="bg-transparent text-zinc-800 dark:text-zinc-200 outline-none cursor-pointer max-w-[175px]"
                  value={`${activeScope.type}:${activeScope.id}`}
                  onChange={(e) => {
                    const idx = e.target.value.indexOf(':');
                    const type = e.target.value.slice(0, idx) as any;
                    const id = e.target.value.slice(idx + 1);
                    setActiveScope({ type, id });
                    setSelectedItemId(null);
                    setSearchParams(type === 'default' ? { scopeType: 'default' } : { scopeType: type, scopeId: id });
                  }}
                >
                  <option value="default:" className="bg-white dark:bg-zinc-900">
                    Default (All Members)
                  </option>
                  {Object.keys(menuConfigState.apps || {}).length > 0 && (
                    <optgroup label="App Profiles (App Switcher)" className="bg-white dark:bg-zinc-900">
                      {Object.entries(menuConfigState.apps || {}).map(([appId, cfg]) => (
                        <option key={appId} value={`app:${appId}`}>
                          App: {cfg.name || appId}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Roles (Role Studio)" className="bg-white dark:bg-zinc-900">
                    {permissionGroups.map((g) => (
                      <option key={g.id} value={`role:${g.id}`}>
                        Role: {g.name}
                      </option>
                    ))}
                    <option value="role:ADMIN">System Role: Workspace Admin</option>
                    <option value="role:USER">System Role: Standard Member</option>
                  </optgroup>
                  {teams.length > 0 && (
                    <optgroup label="Teams" className="bg-white dark:bg-zinc-900">
                      {teams.map((t) => (
                        <option key={t.id} value={`team:${t.id}`}>
                          Team: {t.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {positions.length > 0 && (
                    <optgroup label="Positions" className="bg-white dark:bg-zinc-900">
                      {positions.map((p) => (
                        <option key={p.id} value={`position:${p.id}`}>
                          Position: {p.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {members.length > 0 && (
                    <optgroup label="People" className="bg-white dark:bg-zinc-900">
                      {members.map((m) => (
                        <option key={m.id} value={`user:${m.id}`}>
                          Person: {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Full-screen preview & simulate as Role or Person"
              >
                <Eye size={13} className="text-indigo-500" />
                <span className="hidden lg:inline">Preview As</span>
              </button>

              <button
                type="button"
                onClick={togglePropertiesPanel}
                className={cn(
                  'h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  showPropertiesPanel
                    ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
                title="Toggle Properties Panel"
              >
                <PanelRight size={14} />
              </button>

              <button
                type="button"
                onClick={toggleAIPanel}
                className={cn(
                  'h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  isAIOpen
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-300'
                )}
                title="Toggle Aurora AI Assistant"
              >
                <Sparkles size={13} className="text-indigo-500" />
                <span className="hidden xl:inline">AI</span>
              </button>

              <BuilderSaveButton onClick={handleSave} hasChanges={isDirty} isSaving={saving} />
              <StudioLifecycleToolbar lifecycle={menuLifecycle} showStatusPill={false} />

              <button
                type="button"
                onClick={requestExitMenu}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                title="Close (Esc)"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* h-11 Canvas Utility Toolbar (Exact Module Studio Pattern) */}
          <div className="h-11 px-3.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/80 shrink-0 flex items-center justify-between gap-2 overflow-x-auto z-10">
            <div className="flex items-center gap-2 shrink-0">
              {/* Edit | Preview Toggle */}
              <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCanvasMode('edit')}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                    canvasMode === 'edit'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  )}
                >
                  <Pencil size={12} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCanvasMode('preview');
                    setSelectedItemId(null);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                    canvasMode === 'preview'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  )}
                >
                  <Play size={12} /> Preview
                </button>
              </div>

              {/* Layout Style + Breadcrumbs (Default scope) */}
              {!isOverrideActive && (
                <div className="flex items-center gap-2 pl-2 border-l border-zinc-200 dark:border-zinc-800">
                  <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                    {[
                      { id: 'sidebar', icon: PanelLeft, title: 'Left Sidebar' },
                      { id: 'slim', icon: PanelLeftClose, title: 'Slim Icon Rail' },
                      { id: 'top', icon: PanelTop, title: 'Top Navigation Bar' },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLayoutStyle(opt.id as LayoutStyle)}
                          title={opt.title}
                          className={cn(
                            'p-1.5 rounded-md transition-all cursor-pointer',
                            layoutStyle === opt.id
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                          )}
                        >
                          <Icon size={13} />
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer pl-1">
                    <input
                      type="checkbox"
                      checked={showBreadcrumbs}
                      onChange={(e) => setShowBreadcrumbs(e.target.checked)}
                      className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="hidden sm:inline">Breadcrumbs</span>
                  </label>
                </div>
              )}

              {/* Undo / Redo */}
              <div className="flex items-center gap-0.5 pl-2 border-l border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Undo (Ctrl+Z)"
                  className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  title="Redo (Ctrl+Shift+Z)"
                  className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                >
                  <Redo2 size={14} />
                </button>
              </div>
            </div>

            {/* Right Utility Controls: Search, Zoom, Link Health, Add Section, Export/Import, Revert */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative hidden md:block w-44">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={canvasSearch}
                  onChange={(e) => setCanvasSearch(e.target.value)}
                  placeholder="Filter menu items..."
                  className="w-full h-7 pl-7 pr-6 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-400"
                />
                {canvasSearch && (
                  <button
                    type="button"
                    onClick={() => setCanvasSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>

              {/* Zoom */}
              <div className="hidden lg:inline-flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg px-1 h-7 text-[11px] text-zinc-600 dark:text-zinc-300">
                <button
                  type="button"
                  onClick={() => setZoom(zoom === 125 ? 100 : 75)}
                  disabled={zoom === 75}
                  className="p-1 disabled:opacity-35 cursor-pointer"
                  title="Zoom out"
                >
                  <ZoomOut size={12} />
                </button>
                <span className="px-1 font-medium">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom(zoom === 75 ? 100 : 125)}
                  disabled={zoom === 125}
                  className="p-1 disabled:opacity-35 cursor-pointer"
                  title="Zoom in"
                >
                  <ZoomIn size={12} />
                </button>
              </div>

              {/* Link Health Pill */}
              <button
                type="button"
                onClick={() => setShowHealthModal(true)}
                className={cn(
                  'h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  healthIssues.length > 0
                    ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                )}
                title="Inspect broken or orphaned links"
              >
                {healthIssues.length > 0 ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
                <span>{healthIssues.length > 0 ? `${healthIssues.length} Broken` : 'Links Healthy'}</span>
              </button>

              {/* Usage Analytics Pill */}
              <button
                type="button"
                onClick={() => {
                  setShowAnalyticsModal(true);
                  fetchAnalytics();
                }}
                className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="View menu click analytics & unused links"
              >
                <BarChart3 size={12} className="text-indigo-500" />
                <span className="hidden xl:inline">Analytics</span>
              </button>

              {canvasMode === 'edit' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddSection}
                  className="h-7 px-2.5 text-xs gap-1.5"
                >
                  <FolderPlus size={13} className="text-indigo-500" />
                  <span>Add Section</span>
                </Button>
              )}

              <button
                type="button"
                onClick={handleExportJson}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Export Menu JSON"
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                onClick={() => fileImportRef.current?.click()}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                title="Import Menu JSON"
              >
                <Upload size={13} />
              </button>
              <input ref={fileImportRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />

              {isOverrideActive && (
                <button
                  type="button"
                  onClick={() => setShowRevertConfirm(true)}
                  className="h-7 px-2.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Revert to Default</span>
                </button>
              )}
            </div>
          </div>

          {/* Main 3-Column + AI Copilot Workspace */}
          <div className="flex-1 flex overflow-hidden min-h-0 relative">
            {/* LEFT SIDEBAR: Grouped Add-to-Menu Toolbox */}
            <div className="w-68 border-r border-zinc-200 dark:border-zinc-800 p-3.5 bg-white dark:bg-zinc-900 flex flex-col gap-3 overflow-y-auto shrink-0 z-20 custom-scrollbar">
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">Add to Menu</h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Click or drag items onto any section.
                </p>
              </div>

              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={toolboxSearch}
                  onChange={(e) => setToolboxSearch(e.target.value)}
                  placeholder="Filter item types..."
                  className="w-full h-8 pl-7 pr-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-400"
                />
              </div>

              <div className="space-y-4">
                {toolboxGroups.map((group) => (
                  <div key={group.title} className="space-y-1.5">
                    <p className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 px-1">{group.title}</p>
                    <div className="space-y-1.5">
                      {group.items.map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <button
                            key={tool.type}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/json', JSON.stringify({ toolType: tool.type }));
                            }}
                            onClick={() => setActiveAddTool(tool.type as any)}
                            className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-zinc-50/60 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
                          >
                            <div className={cn('p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-zinc-500 shrink-0 transition-colors', tool.accent)}>
                              <Icon size={14} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {tool.label}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {tool.desc}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CENTER CANVAS */}
            <div
              className="flex-1 p-6 overflow-auto bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px] relative custom-scrollbar select-none z-10"
              onClick={() => setSelectedItemId(null)}
            >
              <div
                style={{
                  transform: zoom === 100 ? undefined : `scale(${zoom / 100})`,
                  transformOrigin: 'top center',
                }}
              >
                <NavigationArchitect
                  sections={activeSections}
                  onChange={handleSectionsChange}
                  layout={layoutStyle}
                  showBreadcrumbs={showBreadcrumbs}
                  modules={modules}
                  selectedItemId={selectedItemId}
                  onSelectItem={(id) => {
                    setSelectedItemId(id);
                    if (id && !showPropertiesPanel) setShowPropertiesPanel(true);
                  }}
                  onDropToolboxItem={handleDropToolboxItem}
                  canvasMode={canvasMode}
                  onCanvasModeChange={setCanvasMode}
                  hideFloatingToolbar
                  brokenItemIds={brokenItemIdsForCurrentScope}
                  searchQuery={canvasSearch}
                />
              </div>
            </div>

            {/* RIGHT PROPERTIES PANEL */}
            {showPropertiesPanel && (
              <div className="w-80 border-l border-zinc-200 dark:border-zinc-800 p-4 bg-white dark:bg-zinc-900 flex flex-col gap-4 overflow-y-auto shrink-0 z-20 custom-scrollbar">
                {selectedItemInfo ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                      <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Settings size={14} className="text-indigo-500" />
                        Item Properties
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSelectedItemId(null)}
                        className="text-[11px] font-medium text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                      >
                        Done
                      </button>
                    </div>

                    {selectedItemHealthIssue && (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                          <AlertTriangle size={13} />
                          <span>Broken Link Detected</span>
                        </div>
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                          {selectedItemHealthIssue.reason}
                        </p>
                      </div>
                    )}

                    <div className="space-y-3.5 text-xs">
                      {/* Label */}
                      <div className="space-y-1">
                        <label className="font-medium text-zinc-600 dark:text-zinc-400 block">Label</label>
                        <input
                          type="text"
                          value={selectedItemInfo.item.label}
                          onChange={(e) => updateSelectedItemInSections({ label: e.target.value })}
                          className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                        />
                      </div>

                      {/* Destination Link */}
                      {!selectedItemInfo.item.isSubtitle && (
                        <>
                          <div className="space-y-1">
                            <label className="font-medium text-zinc-600 dark:text-zinc-400 block">Destination Link</label>
                            <input
                              type="text"
                              value={selectedItemInfo.item.to || ''}
                              onChange={(e) => updateSelectedItemInSections({ to: e.target.value })}
                              placeholder="/workspace/... or https://..."
                              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500 font-mono"
                            />
                          </div>

                          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                            <span className="text-zinc-600 dark:text-zinc-300 font-medium">Open in new tab</span>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedItemInfo.item.openInNewTab)}
                              onChange={(e) => updateSelectedItemInSections({ openInNewTab: e.target.checked })}
                              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </label>
                        </>
                      )}

                      {/* Visual Icon Picker */}
                      {!selectedItemInfo.item.isSubtitle && (
                        <div className="space-y-1">
                          <label className="font-medium text-zinc-600 dark:text-zinc-400 block">Icon</label>
                          <MenuIconPicker
                            value={selectedItemInfo.item.iconName}
                            onChange={(iconName) => updateSelectedItemInSections({ iconName })}
                          />
                        </div>
                      )}

                      {/* Optional Badge Pill */}
                      {!selectedItemInfo.item.isSubtitle && (
                        <div className="space-y-1">
                          <label className="font-medium text-zinc-600 dark:text-zinc-400 block">Badge Pill (Optional)</label>
                          <input
                            type="text"
                            maxLength={20}
                            placeholder="e.g., New, Beta, VIP"
                            value={selectedItemInfo.item.badge || ''}
                            onChange={(e) => updateSelectedItemInSections({ badge: e.target.value || undefined })}
                            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
                          />
                        </div>
                      )}

                      {/* Visibility Toggle */}
                      <div className="flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 pt-3">
                        <div>
                          <span className="font-medium text-zinc-800 dark:text-zinc-200 block">Visible in Menu</span>
                          <span className="text-[11px] text-zinc-400">Hide without removing this item.</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedItemInSections({ isVisible: selectedItemInfo.item.isVisible === false })
                          }
                          className={cn(
                            'p-2 rounded-xl border transition-all cursor-pointer',
                            selectedItemInfo.item.isVisible !== false
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 border-zinc-200 dark:border-zinc-700'
                          )}
                        >
                          {selectedItemInfo.item.isVisible !== false ? <Eye size={15} /> : <EyeOff size={15} />}
                        </button>
                      </div>

                      {/* Per-Item Role Visibility (RBAC) */}
                      <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                            <Lock size={12} className="text-indigo-500" />
                            Limit Visibility by Role
                          </span>
                          {(selectedItemInfo.item.visibleToRoles?.length || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => updateSelectedItemInSections({ visibleToRoles: [] })}
                              className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                            >
                              Show to all
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400">
                          Leave unchecked to show to everyone in this menu.
                        </p>
                        <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2 bg-zinc-50/50 dark:bg-zinc-950/50">
                          {[
                            ...permissionGroups.map((g) => ({ id: g.id, label: g.name })),
                            { id: 'ADMIN', label: 'Workspace Admin' },
                            { id: 'USER', label: 'Standard Member' },
                          ].map((roleOpt) => {
                            const selectedRoles = selectedItemInfo.item.visibleToRoles || [];
                            const checked = selectedRoles.includes(roleOpt.id);
                            return (
                              <label key={roleOpt.id} className="flex items-center gap-2 py-0.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? selectedRoles.filter((r) => r !== roleOpt.id)
                                      : [...selectedRoles, roleOpt.id];
                                    updateSelectedItemInSections({ visibleToRoles: next });
                                  }}
                                  className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                />
                                <span className="truncate">{roleOpt.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Contextual Queue Studio Deep Link */}
                      {!selectedItemInfo.item.isSubtitle && isSelectedItemQueue && (
                        <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingQueueForStudio({
                                id: selectedItemInfo.item.id,
                                tenantId: tenant?.id || '',
                                name: selectedItemInfo.item.label,
                                slug: slugify(selectedItemInfo.item.label),
                                description: selectedItemInfo.item.description,
                                iconName: selectedItemInfo.item.iconName || 'ListOrdered',
                                isGlobal: true,
                                isUnifiedQueue: Boolean(selectedItemInfo.item.isUnifiedQueue),
                                moduleId: selectedItemInfo.item.moduleId,
                                moduleIds: selectedItemInfo.item.moduleIds,
                                queueConfig: selectedItemInfo.item.queueConfig || {
                                  conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
                                  columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'],
                                },
                                status: 'PUBLISHED',
                              });
                              setIsQueueStudioOpen(true);
                            }}
                            className="w-full gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 cursor-pointer"
                          >
                            <Sliders size={13} /> Edit in Queue Studio
                          </Button>
                        </div>
                      )}

                      {/* Duplicate & Remove */}
                      <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3 grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={duplicateSelectedItem}
                          className="gap-1.5 text-xs cursor-pointer"
                        >
                          <Copy size={13} /> Duplicate
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            handleSectionsChange(
                              activeSections.map((sec) => {
                                if (sec.id !== selectedItemInfo.sectionId) return sec;
                                return {
                                  ...sec,
                                  items: sec.items
                                    .filter((it) => it.id !== selectedItemInfo.item.id)
                                    .map((it) => ({
                                      ...it,
                                      children: it.children?.filter((c) => c.id !== selectedItemInfo.item.id),
                                    })),
                                };
                              })
                            );
                            setSelectedItemId(null);
                            toast.success(`Removed "${selectedItemInfo.item.label}"`);
                          }}
                          className="gap-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 size={13} /> Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                      <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Compass size={14} className="text-indigo-500" />
                        Menu Summary
                      </h3>
                    </div>
                    <div className="space-y-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Audience</span>
                          <span className="font-medium text-zinc-900 dark:text-white">
                            {resolveScopeDisplayName(activeScope.type, activeScope.id)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Affected Members</span>
                          <span className="font-medium text-zinc-900 dark:text-white">{currentAffectedSeats}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Sections</span>
                          <span className="font-medium text-zinc-900 dark:text-white">{activeSections.length}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Layout</span>
                          <span className="font-medium text-zinc-900 dark:text-white capitalize">{layoutStyle}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        Click any menu item on the canvas to edit its label, icon, destination, badge, or role visibility rules.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* UNIFIED AURORA AI COPILOT DRAWER (Exact Module Studio Pattern) */}
            <StudioAICopilotDrawer
              isOpen={isAIOpen}
              onClose={() => setIsAIOpen(false)}
              entityContext={aiEntityContext}
            />
          </div>

          {/* ADD CUSTOM / EXTERNAL LINK MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'link'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <ListPlus size={16} className="text-indigo-500" /> Add Custom or External Link
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block">Label</label>
                <input
                  type="text"
                  placeholder="e.g., Xero Accounting or Support Portal"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block">Destination URL</label>
                <input
                  type="text"
                  placeholder="/workspace/... or https://..."
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block">Icon</label>
                <MenuIconPicker value={customIcon} onChange={setCustomIcon} />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customOpenInNewTab}
                  onChange={(e) => setCustomOpenInNewTab(e.target.checked)}
                  className="rounded border-zinc-300 text-indigo-600"
                />
                <span className="text-zinc-700 dark:text-zinc-300">Open link in a new browser tab</span>
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
              <Button onClick={() => handleAddCustomItem('link')}>Add to Menu</Button>
            </div>
          </AuroraModal>

          {/* ADD GROUP HEADING MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'subtitle'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Sliders size={16} className="text-indigo-500" /> Add Group Heading
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 text-xs space-y-1">
              <label className="font-medium text-zinc-700 dark:text-zinc-300 block">Heading Text</label>
              <input
                type="text"
                placeholder="e.g., OPERATIONS"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
              <Button onClick={() => handleAddCustomItem('subtitle')}>Add Heading</Button>
            </div>
          </AuroraModal>

          {/* ADD WORK QUEUE MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'queue'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Cpu size={16} className="text-indigo-500" /> Add Work Queue
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 text-xs">
              <select
                value={selectedLibraryQueueId}
                onChange={(e) => setSelectedLibraryQueueId(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2.5 text-xs outline-none focus:border-indigo-500"
              >
                <option value="">Choose a queue...</option>
                {libraryQueues.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} ({q.isUnifiedQueue ? 'Unified' : 'Single Module'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setEditingQueueForStudio(null);
                  setIsQueueStudioOpen(true);
                }}
                className="w-full flex items-center justify-center gap-1.5 p-2.5 border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 rounded-xl text-xs font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                <Plus size={14} /> Create New in Queue Studio
              </button>
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
              <Button onClick={() => handleAddQueueItem()} disabled={!selectedLibraryQueueId}>Add to Menu</Button>
            </div>
          </AuroraModal>

          {/* ADD WORKSPACE PAGE MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'page'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Layout size={16} className="text-indigo-500" /> Select Workspace Page
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
              {modules.filter((m: any) => m.type === 'PAGE' && (m.status === 'ACTIVE' || m.enabled)).map((page: any) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => {
                    addItemToActiveSection({
                      id: `module:${page.id}`,
                      label: page.name,
                      iconName: page.iconName || page.icon || 'Layers',
                      to: `/workspace/pages/${slugify(page.name)}`,
                      isVisible: true,
                    });
                    setActiveAddTool(null);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                >
                  <span>{page.name}</span>
                  <Plus size={14} className="text-zinc-400" />
                </button>
              ))}
            </div>
          </AuroraModal>

          {/* ADD AURORA PLATFORM MODULE MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'system'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Shield size={16} className="text-indigo-500" /> Aurora Platform Modules
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
              {PLATFORM_MODULES.map((mod) => (
                <button
                  key={mod.path}
                  type="button"
                  onClick={() => {
                    addItemToActiveSection({
                      id: `platform-${mod.path.split('/').pop()}-${Date.now()}`,
                      label: mod.name,
                      iconName: mod.iconName,
                      to: mod.path,
                      isVisible: true,
                    });
                    setActiveAddTool(null);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                >
                  <span>{mod.name}</span>
                  <Plus size={14} className="text-zinc-400" />
                </button>
              ))}
            </div>
          </AuroraModal>

          {/* ADD CUSTOM MODULE MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'custom'}
            onClose={() => setActiveAddTool(null)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Layers size={16} className="text-indigo-500" /> Select Module
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
              {activeCustomModules.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">No active custom modules found.</p>
              ) : (
                activeCustomModules.map((mod: any) => (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `module:${mod.id}`,
                        label: mod.name,
                        iconName: mod.icon || 'Box',
                        to: `/workspace/modules/${mod.id}`,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <span>{mod.name}</span>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* ADD FORM MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'form'}
            onClose={() => { setActiveAddTool(null); setFormFilterQuery(''); }}
            className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <FileText size={16} className="text-indigo-500" /> Select Form
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
              <input
                type="text"
                placeholder="Search forms..."
                value={formFilterQuery}
                onChange={(e) => setFormFilterQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              {loadingForms ? (
                <PageLoader variant="compact" label="Loading forms..." className="py-6" />
              ) : filteredForms.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">No forms found.</p>
              ) : (
                filteredForms.map((form: any) => (
                  <button
                    key={form.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `form:${form.id}-${Date.now()}`,
                        label: form.name || form.title || 'Form',
                        iconName: 'FileText',
                        to: `/public/forms/${form.id}`,
                        openInNewTab: true,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <div>
                      <div>{form.name || form.title}</div>
                      {form.description && <div className="text-[11px] text-zinc-400 truncate">{form.description}</div>}
                    </div>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* ADD GLOBAL LIST MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'list'}
            onClose={() => { setActiveAddTool(null); setListFilterQuery(''); }}
            className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <ListChecks size={16} className="text-indigo-500" /> Select Global List
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
              <input
                type="text"
                placeholder="Search global lists..."
                value={listFilterQuery}
                onChange={(e) => setListFilterQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              {loadingLists ? (
                <PageLoader variant="compact" label="Loading global lists..." className="py-6" />
              ) : filteredGlobalLists.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">No global lists found.</p>
              ) : (
                filteredGlobalLists.map((list: any) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `list:${list.id}-${Date.now()}`,
                        label: list.name,
                        iconName: 'ListChecks',
                        to: `/workspace/platform/global-lists?listId=${list.id}`,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <span>{list.name}</span>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* ADD WORKSPACE APP MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'app'}
            onClose={() => { setActiveAddTool(null); setAppSearchQuery(''); setAppCategoryFilter('All'); }}
            className="max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[82vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <LayoutGrid size={16} className="text-indigo-500" /> Select Workspace App
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar flex-1">
              <input
                type="text"
                placeholder="Search workspace apps..."
                value={appSearchQuery}
                onChange={(e) => setAppSearchQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                {(['All', 'Productivity', 'Data & Search', 'Communication', 'Creation & Tools'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAppCategoryFilter(cat)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg whitespace-nowrap cursor-pointer',
                      appCategoryFilter === cat ? 'bg-indigo-600 text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {filteredCatalogApps.map((app) => {
                  const IconComp = (LucideIcons as any)[app.iconName] || LucideIcons.Layout;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        addItemToActiveSection({
                          id: `app:${app.id}-${Date.now()}`,
                          label: app.label,
                          iconName: app.iconName,
                          to: app.to,
                          isVisible: true,
                        });
                        setActiveAddTool(null);
                      }}
                      className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <IconComp size={15} className={app.color || 'text-indigo-500'} />
                        <span className="text-xs font-medium truncate">{app.label}</span>
                      </div>
                      <Plus size={14} className="text-zinc-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </AuroraModal>

          {/* ADD SITE / PORTAL MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'site'}
            onClose={() => { setActiveAddTool(null); setSiteSearchQuery(''); }}
            className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Globe size={16} className="text-emerald-500" /> Select Site or Portal
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
              <input
                type="text"
                placeholder="Search sites & portals..."
                value={siteSearchQuery}
                onChange={(e) => setSiteSearchQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              {loadingSites ? (
                <PageLoader variant="compact" label="Loading sites..." className="py-6" />
              ) : (
                filteredSites.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `site:${site.id}-${Date.now()}`,
                        label: site.name,
                        iconName: 'Globe',
                        to: `/public/portal/${site.id}`,
                        openInNewTab: true,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <span>{site.name}</span>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* ADD SAVED SEARCH MODAL */}
          <AuroraModal
            isOpen={activeAddTool === 'search'}
            onClose={() => { setActiveAddTool(null); setSearchFilterQuery(''); }}
            className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Search size={16} className="text-indigo-500" /> Select Saved Search
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
              <input
                type="text"
                placeholder="Search saved searches..."
                value={searchFilterQuery}
                onChange={(e) => setSearchFilterQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              {loadingSearches ? (
                <PageLoader variant="compact" label="Loading saved searches..." className="py-6" />
              ) : (
                filteredSavedSearches.map((search) => (
                  <button
                    key={search.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `search:${search.id}-${Date.now()}`,
                        label: search.name,
                        iconName: search.iconName || 'Search',
                        description: search.description,
                        to: `/workspace/searches/${search.id}`,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <span>{search.name}</span>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* ADD REPORT MODAL (Fixed canonical /workspace/platform/reports route) */}
          <AuroraModal
            isOpen={activeAddTool === 'report'}
            onClose={() => { setActiveAddTool(null); setReportFilterQuery(''); }}
            className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[80vh]"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <BarChart3 size={16} className="text-amber-500" /> Select Report or Dashboard
              </h3>
              <button type="button" onClick={() => setActiveAddTool(null)} className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
              <input
                type="text"
                placeholder="Search reports..."
                value={reportFilterQuery}
                onChange={(e) => setReportFilterQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-indigo-500"
              />
              {loadingReports ? (
                <PageLoader variant="compact" label="Loading reports..." className="py-6" />
              ) : (
                filteredReports.map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => {
                      addItemToActiveSection({
                        id: `report:${report.id}-${Date.now()}`,
                        label: report.name,
                        iconName: 'BarChart2',
                        description: report.description,
                        to: `/workspace/platform/reports?reportId=${report.id}`,
                        isVisible: true,
                      });
                      setActiveAddTool(null);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-amber-500 text-left text-xs font-medium cursor-pointer"
                  >
                    <span>{report.name}</span>
                    <Plus size={14} className="text-zinc-400" />
                  </button>
                ))
              )}
            </div>
          </AuroraModal>

          {/* LINK HEALTH AUDIT MODAL */}
          <MenuHealthModal
            isOpen={showHealthModal}
            onClose={() => setShowHealthModal(false)}
            issues={healthIssues}
            totalItems={healthTotalItems}
            loading={loadingHealth}
            onRefresh={fetchHealth}
            activeScopeType={activeScope.type}
            activeScopeId={activeScope.id}
            onSelectIssue={(issue) => {
              setActiveScope({ type: issue.scopeType as any, id: issue.scopeId || '' });
              setSelectedItemId(issue.itemId);
              setShowPropertiesPanel(true);
              setShowHealthModal(false);
            }}
            onRemoveBrokenInCurrentScope={handleRemoveBrokenLinksInCurrentScope}
          />

          {/* MENU USAGE ANALYTICS MODAL */}
          <MenuAnalyticsModal
            isOpen={showAnalyticsModal}
            onClose={() => setShowAnalyticsModal(false)}
            analytics={analyticsData}
            loading={loadingAnalytics}
            onRefresh={fetchAnalytics}
            onSelectItem={(itemId) => {
              setSelectedItemId(itemId);
              setShowPropertiesPanel(true);
            }}
          />

          {/* FULL-SCREEN END-USER PREVIEW-AS MODAL */}
          <MenuPreviewAsModal
            isOpen={showPreviewModal}
            onClose={() => setShowPreviewModal(false)}
            tenantId={tenant?.id}
            token={(import.meta as any).env.VITE_DEV_TOKEN || session?.access_token}
            layoutStyle={layoutStyle}
            showBreadcrumbs={showBreadcrumbs}
            permissionGroups={permissionGroups}
            teams={teams}
            positions={positions}
            members={members}
            fallbackSections={activeSections}
          />

          {/* REVERT OVERRIDE CONFIRMATION MODAL */}
          <AuroraModal
            isOpen={showRevertConfirm}
            onClose={() => !reverting && setShowRevertConfirm(false)}
            className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <RotateCcw size={18} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Revert to Default Menu?</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                  <strong>{currentAffectedSeats}</strong>{' '}
                  {currentAffectedSeats === 1 ? 'member' : 'members'} in{' '}
                  <strong>{resolveScopeDisplayName(activeScope.type, activeScope.id)}</strong> will immediately inherit
                  the Default Workspace Menu.
                </p>
              </div>
            </div>
            <div className="px-5 py-3.5 flex justify-end gap-2 bg-zinc-50/70 dark:bg-zinc-950/40">
              <Button variant="ghost" disabled={reverting} onClick={() => setShowRevertConfirm(false)}>
                Cancel
              </Button>
              <Button disabled={reverting} onClick={handleConfirmRevertOverride} className="bg-rose-600 hover:bg-rose-700 text-white">
                {reverting ? 'Reverting...' : 'Revert to Default'}
              </Button>
            </div>
          </AuroraModal>

          {/* IN-CONTEXT QUEUE STUDIO */}
          {isQueueStudioOpen && (
            <InContextBuilderModal
              isOpen={isQueueStudioOpen}
              onClose={() => {
                setIsQueueStudioOpen(false);
                setEditingQueueForStudio(null);
              }}
              builderContext={{ mode: 'global' }}
              builderName="Queue Studio"
              backLabel="Back to Menu Studio"
              title={editingQueueForStudio ? editingQueueForStudio.name : 'New Queue'}
            >
              <QueueBuilder
                initialQueue={editingQueueForStudio || undefined}
                onSave={handleSaveFromQueueStudio}
                onCancel={() => {
                  setIsQueueStudioOpen(false);
                  setEditingQueueForStudio(null);
                }}
              />
            </InContextBuilderModal>
          )}

          {/* UNSAVED CHANGES GUARD */}
          {showUnsavedConfirm && (
            <UnsavedChangesModal
              isOpen={showUnsavedConfirm}
              entityName="menu"
              isSaving={saving}
              onSaveAndExit={async () => {
                await handleSave();
                setIsDirty(false);
                setShowUnsavedConfirm(false);
                triggerMenuExit(performExitMenu);
              }}
              onDiscardAndExit={() => {
                setIsDirty(false);
                setShowUnsavedConfirm(false);
                triggerMenuExit(performExitMenu);
              }}
              onCancel={() => setShowUnsavedConfirm(false)}
            />
          )}
        </div>
      </BuilderOverlayShell>
    </StudioAccessGuard>
  );
};
