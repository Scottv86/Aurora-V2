import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  useNavigate,
  useSearchParams,
  useLocation } from 'react-router-dom';
import { BuilderSaveButton } from '../../components/Builders/Common/BuilderSaveButton';
import {
  StudioLifecycleToolbar,
  StudioVersionBadge,
} from '../../components/Builders/Common/StudioLifecycleControls';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import { 
  Save,
  Plus,
  ListPlus,
  RefreshCw,
  Layout,
  Layers,
  Cpu,
  Trash2,
  ArrowLeft,
  Compass,
  Sliders,
  Shield,
  Settings,
  Eye,
  EyeOff,
  LayoutGrid,
  Search,
  ExternalLink,
  Globe,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  BarChart3,
  X,
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/UI/Primitives';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { NavigationArchitect } from '../../components/Settings/NavigationArchitect';
import { systemDefaultMenuConfig } from '../../config/menuDefaults';
import { cn, slugify } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { BuilderLoader } from '../../components/Builders/Common/BuilderLoader';
import { BuilderOverlayShell, useBuilderExit } from '../../components/Builders/Common/BuilderOverlayShell';
import { QueueBuilder } from '../../components/Builders/QueueBuilder/QueueBuilder';
import { QueueEntity } from '../../types/platform';
import { MenuItem, MenuSection } from '../../types/menu';
import { SiteService, Site } from '../../services/siteService';
import { fetchSavedSearches } from '../../services/searchService';
import { SavedSearchEntity } from '../../types/searchBuilder';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';

// Types
type LayoutStyle = 'sidebar' | 'slim' | 'top';

interface AdvancedMenuConfig {
  default: { sections: MenuSection[] };
  roles: Record<string, { sections: MenuSection[] }>;
  teams: Record<string, { sections: MenuSection[] }>;
  positions: Record<string, { sections: MenuSection[] }>;
  users: Record<string, { sections: MenuSection[] }>;
}

const COMMON_ICONS = [
  'LayoutDashboard', 'Users', 'ClipboardList', 'FileText', 'Inbox', 'BookOpen', 
  'BarChart', 'Settings', 'Database', 'Lock', 'Shield', 'Globe', 'Layers', 
  'MessageSquare', 'Calendar', 'Folder', 'Zap', 'Terminal', 'Heart', 'HelpCircle'
];

import { AURORA_APPS, AppItem as CatalogAppItem } from '../../config/appsCatalog';
import { PageLoader } from '../../components/UI/PageLoader';

export const NavigationSettingsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const returnUrl = (location.state as any)?.returnUrl || searchParams.get('returnUrl');
  const { tenant, menuConfig, updateMenuConfig, updateTenant, refetchContext, modules, members, teams, isBuilderFullscreen, setIsBuilderFullscreen } = usePlatform();
  const { session } = useAuth();

  useEffect(() => {
    setIsBuilderFullscreen(true);
    return () => {
      setIsBuilderFullscreen(false);
    };
  }, [setIsBuilderFullscreen]);
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('sidebar');
  const [showBreadcrumbs, setShowBreadcrumbs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [positions, setPositions] = useState<any[]>([]);
  const [navigationName, setNavigationName] = useState('');

  // Selection state for Right Properties Panel
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');

  // Target scope: default, role, team, position, user
  const initialScopeType = (searchParams.get('scopeType') as any) || 'default';
  const initialScopeId = searchParams.get('scopeId') || '';
  const [activeScope, setActiveScope] = useState<{ type: 'default' | 'role' | 'team' | 'position' | 'user'; id: string }>({ 
    type: initialScopeType, 
    id: initialScopeId 
  });

  // Advanced Menu Config State
  const [menuConfigState, setMenuConfigState] = useState<AdvancedMenuConfig>({
    default: { sections: [] },
    roles: {},
    teams: {},
    positions: {},
    users: {}
  });
  const [isDirty, setIsDirty] = useState(false);
  const [isTitleEdited, setIsTitleEdited] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  // Track navigation modifications via baseline snapshot (excludes activeScope & async hydration)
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

  // Synchronize navigation title based on active scope
  useEffect(() => {
    const { type, id } = activeScope;
    if (type === 'default') {
      setNavigationName((menuConfigState.default as any)?.title || 'Workspace Navigation');
    } else if (type === 'role') {
      setNavigationName((menuConfigState.roles?.[id] as any)?.title || `${id} Role Navigation`);
    } else if (type === 'team') {
      const t = teams.find(team => team.id === id);
      const teamName = t ? t.name : id;
      setNavigationName((menuConfigState.teams?.[id] as any)?.title || `${teamName} Team Navigation`);
    } else if (type === 'position') {
      const p = positions.find(pos => pos.id === id);
      const posTitle = p ? p.title : id;
      setNavigationName((menuConfigState.positions?.[id] as any)?.title || `${posTitle} Position Navigation`);
    } else if (type === 'user') {
      const m = members.find(mem => mem.id === id);
      const userName = m ? m.name : id;
      setNavigationName((menuConfigState.users?.[id] as any)?.title || `${userName} Navigation`);
    }
  }, [activeScope, menuConfigState, teams, positions, members]);

  const [activeAddTool, setActiveAddTool] = useState<'link' | 'subtitle' | 'queue' | 'page' | 'system' | 'custom' | 'app' | 'site' | 'search' | 'report' | null>(null);
  const [appSearchQuery, setAppSearchQuery] = useState('');
  const [appCategoryFilter, setAppCategoryFilter] = useState<string>('All');
  const [siteSearchQuery, setSiteSearchQuery] = useState('');
  const [searchFilterQuery, setSearchFilterQuery] = useState('');
  const [reportFilterQuery, setReportFilterQuery] = useState('');

  // Reports state for Navigation
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  const fetchReports = async () => {
    try {
      setLoadingReports(true);
      const res = await fetch(`${API_BASE_URL}/api/reports`, {
        headers: {
          'x-tenant-id': tenant?.id || 't1',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        setReportsList(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Failed to fetch reports for navigation', e);
    } finally {
      setLoadingReports(false);
    }
  };

  // Saved Searches state
  const [savedSearches, setSavedSearches] = useState<SavedSearchEntity[]>([]);
  const [loadingSearches, setLoadingSearches] = useState(false);

  const fetchSearches = async () => {
    try {
      setLoadingSearches(true);
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const data = await fetchSavedSearches(tenant?.id || 't1', token);
      setSavedSearches(data || []);
    } catch (err) {
      console.error('Failed to fetch saved searches for navigation', err);
    } finally {
      setLoadingSearches(false);
    }
  };

  useEffect(() => {
    if (activeAddTool === 'search') {
      fetchSearches();
    }
  }, [activeAddTool, tenant?.id]);

  const filteredSavedSearches = useMemo(() => {
    if (!searchFilterQuery.trim()) return savedSearches;
    const q = searchFilterQuery.toLowerCase();
    return savedSearches.filter(s => 
      s.name.toLowerCase().includes(q) || 
      (s.description || '').toLowerCase().includes(q) ||
      (s.category || '').toLowerCase().includes(q)
    );
  }, [savedSearches, searchFilterQuery]);

  const filteredReports = useMemo(() => {
    if (!reportFilterQuery.trim()) return reportsList;
    const q = reportFilterQuery.toLowerCase();
    return reportsList.filter(r => 
      r.name?.toLowerCase().includes(q) || 
      (r.description || '').toLowerCase().includes(q)
    );
  }, [reportsList, reportFilterQuery]);

  // Sites state
  const [sites, setSites] = useState<Site[]>([]);
  const [loadingSites, setLoadingSites] = useState(false);

  const fetchSites = async () => {
    try {
      setLoadingSites(true);
      const data = await SiteService.getSites();
      setSites(data || []);
    } catch (err) {
      console.error('Failed to fetch sites', err);
    } finally {
      setLoadingSites(false);
    }
  };

  useEffect(() => {
    fetchSites();
  }, [tenant?.id]);

  const filteredSites = useMemo(() => {
    if (!siteSearchQuery.trim()) return sites;
    const q = siteSearchQuery.toLowerCase();
    return sites.filter(s => 
      s.name?.toLowerCase().includes(q) ||
      s.description?.toLowerCase().includes(q) ||
      s.domain?.toLowerCase().includes(q) ||
      s.category?.toLowerCase().includes(q)
    );
  }, [sites, siteSearchQuery]);

  // Custom link form state
  const [customLabel, setCustomLabel] = useState('');
  const [customPath, setCustomPath] = useState('');
  const [customIcon, setCustomIcon] = useState('Link2');
  const [customIconInput, setCustomIconInput] = useState('');

  // Queue library state
  const [libraryQueues, setLibraryQueues] = useState<QueueEntity[]>([]);
  const [selectedLibraryQueueId, setSelectedLibraryQueueId] = useState<string>('');
  const [isQueueStudioOpen, setIsQueueStudioOpen] = useState(false);
  const [editingQueueForStudio, setEditingQueueForStudio] = useState<QueueEntity | null>(null);

  const fetchLibraryQueues = async () => {
    if (!tenant?.id) return;
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/queues`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (res.ok) {
        const data = await res.json();
        setLibraryQueues((data || []).filter((q: any) => q.id !== 'queue_support_priority' && q.id !== 'queue_global_triage'));
      }
    } catch (err) {
      console.error('Failed to fetch library queues', err);
    }
  };

  useEffect(() => {
    fetchLibraryQueues();
  }, [tenant?.id, session?.access_token]);

  // Fetch Positions on Mount
  useEffect(() => {
    const fetchPositions = async () => {
      if (!tenant?.id) return;
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await fetch(`${API_BASE_URL}/api/positions`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant.id
          }
        });
        if (res.ok) {
          const data = await res.json();
          setPositions(data);
        }
      } catch (err) {
        console.error('Failed to fetch positions:', err);
      }
    };
    fetchPositions();
  }, [tenant, session]);

  // Initialize from tenant branding and tenant.menuConfig
  useEffect(() => {
    if (tenant) {
      pendingNavBaselineRef.current = true;
      const tConfig = tenant.menuConfig as any;
      const advanced: AdvancedMenuConfig = {
        default: tConfig?.default || (tConfig?.sections ? tConfig : { sections: [] }),
        roles: tConfig?.roles || {},
        teams: tConfig?.teams || {},
        positions: tConfig?.positions || {},
        users: tConfig?.users || {}
      };

      if (!advanced.default.sections || advanced.default.sections.length === 0) {
        advanced.default = JSON.parse(JSON.stringify(systemDefaultMenuConfig));
      }

      setMenuConfigState(advanced);

      if (tenant?.branding) {
        if (tenant.branding.layout_style) {
          setLayoutStyle(tenant.branding.layout_style as LayoutStyle);
        }
        setShowBreadcrumbs(tenant.branding.show_breadcrumbs !== false);
      }

      setLoading(false);
    }
  }, [tenant]);

  // Set default selected section once sections load
  const activeSections = useMemo(() => {
    const { type, id } = activeScope;
    if (type === 'default') return menuConfigState.default?.sections || [];
    if (type === 'role') return menuConfigState.roles?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'team') return menuConfigState.teams?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'position') return menuConfigState.positions?.[id]?.sections || menuConfigState.default?.sections || [];
    if (type === 'user') return menuConfigState.users?.[id]?.sections || menuConfigState.default?.sections || [];
    return [];
  }, [menuConfigState, activeScope]);

  useEffect(() => {
    if (activeSections.length > 0 && (!selectedSectionId || !activeSections.some(s => s.id === selectedSectionId))) {
      setSelectedSectionId(activeSections[0].id);
    }
  }, [activeSections, selectedSectionId]);

  const handleSectionsChange = (newSections: MenuSection[]) => {
    setMenuConfigState(prev => {
      const { type, id } = activeScope;
      const updated = { ...prev };

      if (type === 'default') {
        updated.default = { ...updated.default, sections: newSections };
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
  };

  const handleDropToolboxItem = (sectionId: string, toolData: any) => {
    const { toolType } = toolData;
    let newItem: MenuItem | null = null;

    if (toolType === 'link') {
      newItem = {
        id: `link-${Date.now()}`,
        label: 'Custom Link',
        iconName: 'Link2',
        to: '/workspace/custom-link',
        isVisible: true
      };
    } else if (toolType === 'subtitle') {
      newItem = {
        id: `sub-${Date.now()}`,
        label: 'SECTION LABEL',
        iconName: 'Sliders',
        isSubtitle: true,
        isVisible: true
      };
    } else if (toolType === 'page') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('page');
      return;
    } else if (toolType === 'system') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('system');
      return;
    } else if (toolType === 'custom') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('custom');
      return;
    } else if (toolType === 'app') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('app');
      return;
    } else if (toolType === 'queue') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('queue');
      return;
    } else if (toolType === 'site') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('site');
      return;
    } else if (toolType === 'search') {
      if (toolData.search) {
        const search = toolData.search;
        newItem = {
          id: `search:${search.id}-${Date.now()}`,
          label: search.name,
          iconName: search.iconName || 'Search',
          description: search.description,
          to: `/workspace/searches/${search.id}`,
          isVisible: true
        };
      } else {
        setSelectedSectionId(sectionId);
        setActiveAddTool('search');
        return;
      }
    } else if (toolType === 'report') {
      setSelectedSectionId(sectionId);
      setActiveAddTool('report');
      if (reportsList.length === 0) fetchReports();
      return;
    }

    if (newItem) {
      const updated = activeSections.map(sec => {
        if (sec.id === sectionId) {
          return { ...sec, items: [...sec.items, newItem!] };
        }
        return sec;
      });
      handleSectionsChange(updated);
      setSelectedItemId(newItem.id);
      toast.success(`Added "${newItem.label}" to section`);
    }
  };

  const handleResetOverride = () => {
    const { type, id } = activeScope;
    if (type === 'default') return;

    setMenuConfigState(prev => {
      const updated = { ...prev };
      if (type === 'role') {
        const { [id]: _, ...rest } = updated.roles;
        updated.roles = rest;
      } else if (type === 'team') {
        const { [id]: _, ...rest } = updated.teams;
        updated.teams = rest;
      } else if (type === 'position') {
        const { [id]: _, ...rest } = updated.positions;
        updated.positions = rest;
      } else if (type === 'user') {
        const { [id]: _, ...rest } = updated.users;
        updated.users = rest;
      }
      return updated;
    });
    toast.success('Override reset. Target will now inherit default navigation.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const promises: Promise<any>[] = [];

      const brandingLayoutChanged = tenant?.branding?.layout_style !== layoutStyle;
      const brandingBreadcrumbsChanged = (tenant?.branding?.show_breadcrumbs !== false) !== showBreadcrumbs;

      if (!isOverrideActive && (brandingLayoutChanged || brandingBreadcrumbsChanged)) {
        promises.push(updateTenant({
          branding: {
            ...tenant?.branding,
            layout_style: layoutStyle,
            show_breadcrumbs: showBreadcrumbs
          }
        }));
      }

      const updatedConfig = { ...menuConfigState };
      const { type, id } = activeScope;

      if (type === 'default') {
        updatedConfig.default = { ...updatedConfig.default, title: navigationName } as any;
      } else if (type === 'role') {
        updatedConfig.roles[id] = { ...(updatedConfig.roles[id] || { sections: [] }), title: navigationName } as any;
      } else if (type === 'team') {
        updatedConfig.teams[id] = { ...(updatedConfig.teams[id] || { sections: [] }), title: navigationName } as any;
      } else if (type === 'position') {
        updatedConfig.positions[id] = { ...(updatedConfig.positions[id] || { sections: [] }), title: navigationName } as any;
      } else if (type === 'user') {
        updatedConfig.users[id] = { ...(updatedConfig.users[id] || { sections: [] }), title: navigationName } as any;
      }

      promises.push(updateMenuConfig(updatedConfig as any, 'tenant'));

      await Promise.all(promises);
      pendingNavBaselineRef.current = true;
      baselineNavSnapshotRef.current = serializedNavState;
      setIsTitleEdited(false);
      await refetchContext();
      setIsDirty(false);
      toast.success('Navigation layout saved successfully!');
    } catch (error) {
      toast.error('Failed to update navigation settings');
    } finally {
      setSaving(false);
    }
  };

  const addItemToActiveSection = (item: MenuItem) => {
    if (activeSections.length === 0) {
      toast.error('Please create a section in the structure first.');
      return;
    }

    const targetIndex = activeSections.findIndex(s => s.id === selectedSectionId) !== -1
      ? activeSections.findIndex(s => s.id === selectedSectionId)
      : 0;

    const updated = [...activeSections];
    updated[targetIndex] = {
      ...updated[targetIndex],
      items: [...(updated[targetIndex].items || []), item]
    };

    handleSectionsChange(updated);
    toast.success(`Added "${item.label}" to section "${updated[targetIndex].title}"`);
    setSelectedItemId(item.id);
  };

  const handleAddCustomItem = (type: 'link' | 'subtitle') => {
    if (!customLabel.trim()) {
      toast.error('Please enter a label.');
      return;
    }

    const icon = customIconInput.trim() || customIcon;
    const isSubtitle = type === 'subtitle';

    const newItem: MenuItem = {
      id: `custom:${Date.now()}`,
      label: customLabel,
      iconName: icon,
      isVisible: true,
      ...(isSubtitle ? { isSubtitle: true } : { to: customPath })
    };

    addItemToActiveSection(newItem);
    setCustomLabel('');
    setCustomPath('');
    setCustomIconInput('');
    setActiveAddTool(null);
  };

  const activeCustomModules = useMemo(() => {
    return modules.filter((mod: any) => {
      if (mod.type === 'PAGE') return false;
      if (mod.status !== 'ACTIVE' && !mod.enabled) return false;
      const isPlatform = PLATFORM_MODULES.some(pm => pm.id === mod.id || pm.id === mod.templateId || pm.name === mod.name || pm.slug === mod.templateId);
      if (isPlatform) return false;
      if (mod.isGlobal || mod.isIntakeTriage || mod.config?.isIntakeTriage) return false;
      return true;
    });
  }, [modules]);

  const allAvailableLibraryQueues = useMemo(() => {
    const list: QueueEntity[] = [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const seenSlugs = new Set<string>();

    // 1. Authoritative API library queues
    (libraryQueues || []).forEach(q => {
      if (q.id === 'queue_support_priority' || q.id === 'queue_global_triage') return;
      const slug = q.slug || slugify(q.name || '');
      const nameKey = (q.name || '').trim().toLowerCase();
      if (!seenIds.has(q.id) && !seenNames.has(nameKey) && !seenSlugs.has(slug)) {
        seenIds.add(q.id);
        if (nameKey) seenNames.add(nameKey);
        if (slug) seenSlugs.add(slug);
        list.push(q);
      }
    });

    // 2. Discover inline queues from active navigation items that are not in the library
    const walk = (items: any[]) => {
      if (!Array.isArray(items)) return;
      for (const it of items) {
        const isQ = Boolean(
          it.queueConfig ||
          it.isUnifiedQueue ||
          (it.moduleIds && it.moduleIds.length > 0) ||
          it.to?.startsWith('/workspace/queues/') ||
          it.to?.includes('queueId=')
        );

        if (isQ) {
          const name = it.label || 'Work Queue';
          const nameKey = name.trim().toLowerCase();
          const slug = slugify(name);
          const queueParam = it.to?.includes('queueId=') ? it.to.split('queueId=')[1]?.split('&')[0] : null;
          const directQueueSlug = it.to?.startsWith('/workspace/queues/') ? it.to.replace('/workspace/queues/', '') : null;

          const isAlreadyKnown = 
            seenIds.has(it.id) ||
            seenNames.has(nameKey) ||
            seenSlugs.has(slug) ||
            Boolean(queueParam && (seenIds.has(queueParam) || seenSlugs.has(queueParam))) ||
            Boolean(directQueueSlug && (seenIds.has(directQueueSlug) || seenSlugs.has(directQueueSlug)));

          if (!isAlreadyKnown) {
            seenIds.add(it.id);
            if (nameKey) seenNames.add(nameKey);
            if (slug) seenSlugs.add(slug);
            list.push({
              id: it.id,
              tenantId: tenant?.id || 't1',
              name: name,
              slug: slug,
              description: it.description || (it.isUnifiedQueue ? 'Unified Multi-Module Queue' : 'Single Module Queue'),
              iconName: it.iconName || 'ListOrdered',
              isGlobal: true,
              isUnifiedQueue: Boolean(it.isUnifiedQueue),
              moduleId: it.moduleId,
              moduleIds: it.moduleIds || (it.moduleId ? [it.moduleId] : []),
              queueConfig: it.queueConfig || {
                conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
                columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt']
              },
              status: 'PUBLISHED'
            });
          }
        }
        if (it.children) walk(it.children);
      }
    };
    activeSections.forEach(s => walk(s.items || []));

    return list;
  }, [libraryQueues, activeSections, tenant?.id]);

  const handleAddQueueItem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedLibraryQueueId) {
      toast.error('Please select a queue from your library or create a new one.');
      return;
    }

    const selectedQueue = allAvailableLibraryQueues.find(q => q.id === selectedLibraryQueueId);
    if (!selectedQueue) {
      toast.error('Selected queue could not be found.');
      return;
    }

    const targetMod = selectedQueue.moduleId ? (modules || []).find((m: any) => m.id === selectedQueue.moduleId) : undefined;
    const targetSlug = selectedQueue.slug || slugify(selectedQueue.name);

    const newItem: MenuItem = {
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
        : (targetMod ? `/workspace/modules/${slugify(targetMod.name)}?queueId=${targetSlug}` : `/workspace/queues/${targetSlug}`),
      queueConfig: selectedQueue.queueConfig || {
        conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
        columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt']
      }
    };

    addItemToActiveSection(newItem);
    setActiveAddTool(null);
    setSelectedLibraryQueueId('');
    toast.success(`Added queue "${selectedQueue.name}" to navigation`);
  };

  const handleSaveFromStudio = async (queueData: QueueEntity) => {
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const apiRes = await fetch(`${API_BASE_URL}/api/queues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(queueData)
      });

      if (!apiRes.ok) {
        const errJson = await apiRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with ${apiRes.status}`);
      }

      await fetchLibraryQueues();

      if (editingQueueForStudio) {
        handleSectionsChange(activeSections.map(sec => ({
          ...sec,
          items: (sec.items || []).map(item => {
            if (item.id === editingQueueForStudio.id || (item.to && item.to.includes(editingQueueForStudio.slug))) {
              const targetMod = queueData.moduleId ? (modules || []).find((m: any) => m.id === queueData.moduleId) : undefined;
              const targetSlug = queueData.slug || slugify(queueData.name);
              return {
                ...item,
                label: queueData.name,
                iconName: queueData.iconName || item.iconName,
                description: queueData.description,
                moduleId: queueData.moduleId,
                moduleIds: queueData.moduleIds,
                isUnifiedQueue: queueData.isUnifiedQueue,
                to: queueData.isUnifiedQueue
                  ? `/workspace/queues/${targetSlug}`
                  : (targetMod ? `/workspace/modules/${slugify(targetMod.name)}?queueId=${targetSlug}` : `/workspace/queues/${targetSlug}`),
                queueConfig: queueData.queueConfig
              };
            }
            return item;
          })
        })));
      } else {
        setSelectedLibraryQueueId(queueData.id);
      }

      toast.success(`Queue "${queueData.name}" saved!`);
      setIsQueueStudioOpen(false);
      setEditingQueueForStudio(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save queue');
    }
  };

  const PLATFORM_MODULES_LIST = PLATFORM_MODULES.map(mod => ({
    label: mod.name,
    icon: mod.iconName,
    path: mod.path
  }));

  const availableCatalogApps = useMemo(() => {
    const list: CatalogAppItem[] = [...AURORA_APPS];
    if (tenant?.enabledApps && Array.isArray(tenant.enabledApps)) {
      for (const appId of tenant.enabledApps) {
        if (!list.some(a => a.id === appId)) {
          list.push({
            id: appId,
            label: appId.charAt(0).toUpperCase() + appId.slice(1).replace(/-/g, ' '),
            iconName: 'Layout',
            description: 'Custom tenant utility application',
            color: 'text-indigo-500',
            to: `/workspace/apps/${appId}`,
            category: 'Productivity',
            status: 'active'
          });
        }
      }
    }
    return list;
  }, [tenant?.enabledApps]);

  const filteredCatalogApps = useMemo(() => {
    let list = availableCatalogApps;
    if (appCategoryFilter !== 'All') {
      list = list.filter(app => app.category === appCategoryFilter);
    }
    if (!appSearchQuery.trim()) return list;
    const q = appSearchQuery.toLowerCase().trim();
    return list.filter(app => 
      app.label.toLowerCase().includes(q) || 
      app.id.toLowerCase().includes(q) ||
      (app.description && app.description.toLowerCase().includes(q))
    );
  }, [availableCatalogApps, appSearchQuery, appCategoryFilter]);

  const isOverrideActive = activeScope.type !== 'default';

  // Find currently selected item across sections & children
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

  // Helper to update the currently selected item in activeSections
  const updateSelectedItemInSections = (updates: Partial<MenuItem>) => {
    if (!selectedItemInfo) return;
    handleSectionsChange(activeSections.map(sec => {
      if (sec.id !== selectedItemInfo.sectionId) return sec;
      return {
        ...sec,
        items: sec.items.map(it => {
          if (it.id === selectedItemInfo.item.id) return { ...it, ...updates };
          if (it.children) {
            return {
              ...it,
              children: it.children.map(child => child.id === selectedItemInfo.item.id ? { ...child, ...updates } : child)
            };
          }
          return it;
        })
      };
    }));
  };

  const isSelectedItemQueue = Boolean(
    selectedItemInfo?.item.queueConfig || 
    selectedItemInfo?.item.isUnifiedQueue || 
    selectedItemInfo?.item.moduleId || 
    (selectedItemInfo?.item.moduleIds && selectedItemInfo.item.moduleIds.length > 0) || 
    selectedItemInfo?.item.to?.startsWith('/workspace/queues/') || 
    selectedItemInfo?.item.to?.includes('queueId=')
  );

  const selectedItemPage = useMemo(() => {
    if (!selectedItemInfo?.item) return null;
    const it = selectedItemInfo.item;
    return (modules || []).find((m: any) => 
      m.type === 'PAGE' && (
        `module:${m.id}` === it.id ||
        m.id === it.id ||
        (it.to && (
          it.to === `/workspace/pages/${slugify(m.name)}` ||
          it.to === `/workspace/pages/${m.id}` ||
          it.to.replace('/workspace/pages/', '') === slugify(m.name) ||
          it.to.replace('/workspace/pages/', '').toLowerCase() === m.name.toLowerCase()
        )) ||
        (it.to?.startsWith('/workspace/pages/') && slugify(m.name) === slugify(it.label))
      )
    ) || (it.to?.startsWith('/workspace/pages/') ? { id: it.id, name: it.label, type: 'PAGE' } : null);
  }, [selectedItemInfo, modules]);

  const isSelectedItemPage = Boolean(
    !isSelectedItemQueue && (
      selectedItemPage || 
      selectedItemInfo?.item.to?.startsWith('/workspace/pages/') ||
      (selectedItemInfo?.item.id && modules?.some((m: any) => m.type === 'PAGE' && (`module:${m.id}` === selectedItemInfo.item.id || m.id === selectedItemInfo.item.id)))
    )
  );

  const selectedItemSite = useMemo(() => {
    if (!selectedItemInfo?.item) return null;
    const it = selectedItemInfo.item;
    const siteIdFromId = it.id?.startsWith('site:') ? it.id.replace('site:', '').split('-')[0] : null;
    const siteIdFromTo = it.to?.startsWith('/public/portal/') ? it.to.replace('/public/portal/', '').split('?')[0] : null;
    return (sites || []).find((s: Site) => 
      s.id === siteIdFromId || 
      s.id === siteIdFromTo || 
      s.domain === siteIdFromTo ||
      (it.to && (it.to === `/public/portal/${s.id}` || it.to === `/public/portal/${s.domain}`))
    ) || null;
  }, [selectedItemInfo, sites]);

  const isSelectedItemSite = Boolean(
    !isSelectedItemQueue &&
    !isSelectedItemPage &&
    (
      selectedItemSite ||
      selectedItemInfo?.item.id?.startsWith('site:') ||
      selectedItemInfo?.item.to?.startsWith('/public/portal/') ||
      selectedItemInfo?.item.to?.startsWith('/workspace/platform/sites/')
    )
  );

  const performExitMenu = () => {
    setIsBuilderFullscreen(false);
    if (returnUrl) {
      navigate(returnUrl);
    } else {
      navigate('/workspace/settings/navigation');
    }
  };

  const { isVisible: isOverlayVisible, triggerExit: triggerMenuExit, handleExitComplete: handleMenuExitComplete } = useBuilderExit(performExitMenu);

  const requestExitMenu = () => {
    if (isDirty) {
      setShowUnsavedConfirm(true);
    } else {
      triggerMenuExit(performExitMenu);
    }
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

  if (loading) {
    return (
      <BuilderOverlayShell isOpen={isOverlayVisible} onBackdropClick={requestExitMenu} onEscape={requestExitMenu} onExitComplete={handleMenuExitComplete}>
        <BuilderLoader label="Loading Menu Studio..." icon={Compass} />
      </BuilderOverlayShell>
    );
  }

  return (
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
      
      {/* Unified Google-Style Top Header Bar (48px) */}
      <div className="h-12 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 flex items-center justify-between gap-2 z-20 relative">
        
        {/* Left: Builder Icon + Name / Asset Name */}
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
              onChange={(e) => { setNavigationName(e.target.value); setIsTitleEdited(true); }}
              className="text-sm font-semibold text-zinc-900 dark:text-white bg-transparent border-none outline-none focus:ring-1 focus:ring-indigo-500/30 rounded-md px-1.5 py-0.5 min-w-[120px] max-w-[200px] truncate"
            />
            {isDirty && (
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
            )}
            <StudioVersionBadge lifecycle={menuLifecycle} />
            <span className={cn(
              "hidden xl:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider border shrink-0",
              isOverrideActive
                ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
                : "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/30"
            )}>
              {activeScope.type === 'default' ? 'Default' : `${activeScope.type}: ${activeScope.id}`}
            </span>
          </div>
        </div>

        {/* Right Header Controls & Save Button */}
        <div className="flex items-center gap-3">
          
          {/* Scope Selector */}
          <div className="flex items-center gap-2 bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-xs font-medium">
            <Sliders size={13} className="text-zinc-400" />
            <select
              className="bg-transparent text-zinc-800 dark:text-zinc-200 outline-none cursor-pointer"
              value={`${activeScope.type}:${activeScope.id}`}
              onChange={(e) => {
                const [type, id] = e.target.value.split(':');
                setActiveScope({ type: type as any, id });
              }}
            >
              <option value="default:" className="bg-white dark:bg-zinc-900">Default (All Users)</option>
              <optgroup label="Roles" className="bg-white dark:bg-zinc-900 font-bold">
                <option value="role:Admin">Role: Admin</option>
                <option value="role:Developer">Role: Developer</option>
                <option value="role:Standard">Role: Standard</option>
              </optgroup>
              <optgroup label="Teams" className="bg-white dark:bg-zinc-900 font-bold">
                {teams.map(t => (
                  <option key={t.id} value={`team:${t.id}`}>Team: {t.name}</option>
                ))}
              </optgroup>
              <optgroup label="Positions" className="bg-white dark:bg-zinc-900 font-bold">
                {positions.map(p => (
                  <option key={p.id} value={`position:${p.id}`}>Position: {p.title}</option>
                ))}
              </optgroup>
              <optgroup label="Users" className="bg-white dark:bg-zinc-900 font-bold">
                {members.map(m => (
                  <option key={m.id} value={`user:${m.id}`}>User: {m.name}</option>
                ))}
              </optgroup>
            </select>
          </div>

          {isOverrideActive && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetOverride}
              className="gap-1.5 text-xs text-red-500 hover:text-red-600 hover:bg-red-500/10 font-bold"
            >
              <RefreshCw size={13} />
              Reset Override
            </Button>
          )}

          {/* Layout Presentation Toggle */}
          {!isOverrideActive && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl p-1 text-xs">
                <button
                  onClick={() => setLayoutStyle('sidebar')}
                  className={cn("px-2.5 py-1 rounded-lg font-bold transition-all", layoutStyle === 'sidebar' ? "bg-indigo-600 text-white shadow-sm" : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800")}
                  title="Standard Sidebar layout (Left)"
                >
                  <PanelLeft size={15} />
                </button>
                <button
                  onClick={() => setLayoutStyle('slim')}
                  className={cn("px-2.5 py-1 rounded-lg font-bold transition-all", layoutStyle === 'slim' ? "bg-indigo-600 text-white shadow-sm" : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800")}
                  title="Slim Sidebar layout (Compact left rail)"
                >
                  <PanelLeftClose size={15} />
                </button>
                <button
                  onClick={() => setLayoutStyle('top')}
                  className={cn("px-2.5 py-1 rounded-lg font-bold transition-all", layoutStyle === 'top' ? "bg-indigo-600 text-white shadow-sm" : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800")}
                  title="Top Mega Menu layout (Horizontal top bar)"
                >
                  <PanelTop size={15} />
                </button>
              </div>

              <div className="flex items-center gap-2 pl-3 border-l border-zinc-200 dark:border-white/10">
                <span className="text-xs font-medium text-zinc-400 select-none">Breadcrumbs:</span>
                <button
                  type="button"
                  onClick={() => setShowBreadcrumbs(!showBreadcrumbs)}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                    showBreadcrumbs ? "bg-indigo-600" : "bg-zinc-300 dark:bg-zinc-700"
                  )}
                  title="Toggle breadcrumbs display"
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out",
                      showBreadcrumbs ? "translate-x-4" : "translate-x-0"
                    )}
                  />
                </button>
              </div>
            </div>
          )}

          <BuilderSaveButton
            onClick={handleSave}
            hasChanges={isDirty}
            isSaving={saving}
          />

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

      {/* Main Split Screen Workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {/* LEFT SIDEBAR (Navigation Toolbox - Page Builder style) */}
        <div className="w-72 border-r border-zinc-200 dark:border-zinc-800 p-4 bg-white dark:bg-zinc-900 flex flex-col gap-4 overflow-y-auto shrink-0 z-20">
          <div>
            <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-widest">Navigation Toolbox</h3>
            <p className="text-[10px] text-zinc-500 mt-0.5">Click an item to add it to your navigation canvas.</p>
          </div>

          {/* Quick Add Cards */}
          <div className="grid grid-cols-1 gap-2 text-xs">
            
            {/* Custom Route Link */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'link' }));
              }}
              onClick={() => setActiveAddTool('link')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <ListPlus size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Custom Link</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Drag to canvas or click to add custom URL.</p>
              </div>
            </button>

            {/* Subtitle / Section Header */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'subtitle' }));
              }}
              onClick={() => setActiveAddTool('subtitle')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Sliders size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Subtitle / Label</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Drag section headers inside menu categories.</p>
              </div>
            </button>

            {/* Work Queue Builder */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'queue' }));
              }}
              onClick={() => setActiveAddTool('queue')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Cpu size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Work Queue</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Build filtered single or unified queues.</p>
              </div>
            </button>

            {/* Workspace Pages */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'page' }));
              }}
              onClick={() => setActiveAddTool('page')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Layout size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Workspace Pages</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Embed published visual workspace pages.</p>
              </div>
            </button>

            {/* Platform System Panels */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'system' }));
              }}
              onClick={() => setActiveAddTool('system')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Shield size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Platform System Panels</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Add core system modules like Records Management.</p>
              </div>
            </button>

            {/* Custom Modules */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'custom' }));
              }}
              onClick={() => setActiveAddTool('custom')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Layers size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Custom Modules</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Link custom modules created in Module Studio.</p>
              </div>
            </button>

            {/* Catalog Apps */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'app' }));
              }}
              onClick={() => setActiveAddTool('app')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <LayoutGrid size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Catalog Apps</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Add enabled apps from tenant catalog.</p>
              </div>
            </button>

            {/* Sites & Portals */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'site' }));
              }}
              onClick={() => setActiveAddTool('site')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-emerald-500 group-hover:scale-105 transition-all">
                <Globe size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Sites & Portals</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Link published websites, portals, and domains.</p>
              </div>
            </button>

            {/* Saved Searches */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'search' }));
              }}
              onClick={() => setActiveAddTool('search')}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-indigo-500 group-hover:scale-105 transition-all">
                <Search size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Saved Searches</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Pin federated cross-module searches from library.</p>
              </div>
            </button>

            {/* Reports & Dashboards */}
            <button
              draggable={true}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ toolType: 'report' }));
              }}
              onClick={() => {
                setActiveAddTool('report');
                if (reportsList.length === 0) fetchReports();
              }}
              className="flex items-start gap-3 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:bg-white dark:hover:bg-zinc-900 transition-all text-left group cursor-grab active:cursor-grabbing"
            >
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-white/5 text-zinc-400 group-hover:text-amber-500 group-hover:scale-105 transition-all">
                <BarChart3 size={16} />
              </div>
              <div>
                <h4 className="font-bold text-zinc-800 dark:text-white">Reports & Dashboards</h4>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-normal mt-0.5">Pin BI charts and analytics dashboards.</p>
              </div>
            </button>

          </div>
        </div>

        {/* CENTER CANVAS AREA */}
        <div 
          className="flex-1 p-6 overflow-y-auto bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px] relative custom-scrollbar select-none z-10"
          onClick={() => setSelectedItemId(null)}
        >
          {/* Live Menu Canvas */}
          <NavigationArchitect 
            sections={activeSections} 
            onChange={handleSectionsChange}
            layout={layoutStyle}
            showBreadcrumbs={showBreadcrumbs}
            modules={modules}
            selectedItemId={selectedItemId}
            onSelectItem={setSelectedItemId}
            onDropToolboxItem={handleDropToolboxItem}
          />
        </div>

        {/* RIGHT SIDEBAR (Properties Panel - Page Builder style) */}
        <div className="w-80 border-l border-zinc-200 dark:border-zinc-800 p-5 bg-white dark:bg-zinc-900 flex flex-col gap-4 overflow-y-auto shrink-0 z-20">
          {selectedItemInfo ? (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-white/5 pb-2">
                <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-widest flex items-center gap-1.5">
                  <Settings size={14} className="text-indigo-500" />
                  Item Properties
                </h3>
                <button 
                  onClick={() => setSelectedItemId(null)}
                  className="text-[10px] font-bold text-zinc-400 hover:text-zinc-900 dark:hover:text-white uppercase"
                >
                  Deselect
                </button>
              </div>

              <div className="space-y-4 text-xs">
                {/* Item Label */}
                <div className="space-y-1.5">
                  <label className="font-medium text-zinc-500 block">Item Label</label>
                  <input
                    type="text"
                    value={selectedItemInfo.item.label}
                    onChange={(e) => {
                      const updatedLabel = e.target.value;
                      let updatedTo = selectedItemInfo.item.to;

                      if (isSelectedItemQueue) {
                        const labelSlug = slugify(updatedLabel);
                        if (selectedItemInfo.item.isUnifiedQueue) {
                          updatedTo = `/workspace/queues/${labelSlug}`;
                        } else if (selectedItemInfo.item.moduleId) {
                          const mod = modules.find((m: any) => m.id === selectedItemInfo.item.moduleId);
                          const modSlug = mod ? slugify(mod.name) : selectedItemInfo.item.moduleId;
                          updatedTo = `/workspace/modules/${modSlug}?queueId=${labelSlug}`;
                        }
                      }

                      updateSelectedItemInSections({ label: updatedLabel, ...(updatedTo ? { to: updatedTo } : {}) });
                    }}
                    className="w-full bg-zinc-50/50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                  />
                </div>

                {/* Route Path */}
                {!selectedItemInfo.item.isSubtitle && (
                  <div className="space-y-1.5">
                    <label className="font-medium text-zinc-500 block">Route Path</label>
                    <input
                      type="text"
                      value={selectedItemInfo.item.to || ''}
                      onChange={(e) => {
                        updateSelectedItemInSections({ to: e.target.value });
                      }}
                      className="w-full bg-zinc-50/50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30 font-mono"
                    />
                  </div>
                )}

                {/* Icon Selection */}
                <div className="space-y-1.5">
                  <label className="font-medium text-zinc-500 block">Icon Name</label>
                  <select
                    value={selectedItemInfo.item.iconName}
                    onChange={(e) => {
                      updateSelectedItemInSections({ iconName: e.target.value });
                    }}
                    className="w-full bg-zinc-50/50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 outline-none"
                  >
                    {COMMON_ICONS.map(i => (
                      <option key={i} value={i} className="bg-white dark:bg-zinc-900">{i}</option>
                    ))}
                  </select>
                </div>

                {/* Visibility Toggle */}
                <div className="flex items-center justify-between border-t border-zinc-200/50 dark:border-white/5 pt-3">
                  <div>
                    <span className="font-bold text-zinc-700 dark:text-zinc-300 block">Item Visibility</span>
                    <span className="text-[10px] text-zinc-400">Show or hide this item in the sidebar navigation.</span>
                  </div>
                  <button
                    onClick={() => {
                      updateSelectedItemInSections({ isVisible: selectedItemInfo.item.isVisible === false });
                    }}
                    className={cn(
                      "p-2 rounded-xl border transition-all",
                      selectedItemInfo.item.isVisible !== false ? "bg-indigo-500/10 text-indigo-500 border-indigo-500/30" : "bg-zinc-100 dark:bg-white/5 text-zinc-400 border-zinc-200 dark:border-white/10"
                    )}
                  >
                    {selectedItemInfo.item.isVisible !== false ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                </div>

                {/* Work Queue Configuration Section */}
                {!selectedItemInfo.item.isSubtitle && isSelectedItemQueue && (
                  <div className="border-t border-zinc-200/50 dark:border-white/5 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="font-medium text-zinc-500 block flex items-center gap-1.5 text-xs">
                        <Cpu size={13} className="text-indigo-500" /> Work Queue Configuration
                      </label>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                        {selectedItemInfo.item.isUnifiedQueue ? 'Unified' : 'Single Module'}
                      </span>
                    </div>

                    <div className="p-3.5 bg-indigo-500/[0.04] border border-indigo-500/20 rounded-2xl space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-zinc-800 dark:text-zinc-200">
                            {selectedItemInfo.item.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Query rules, target schema, and display columns are managed centrally in Queue Studio.
                        </p>
                      </div>

                      <div className="flex items-center gap-3 text-[10px] text-zinc-400 font-medium">
                        <span>{(selectedItemInfo.item.queueConfig?.conditions?.rules || []).length} Filter Rules</span>
                        <span>•</span>
                        <span>{(selectedItemInfo.item.queueConfig?.columns || []).length} Columns</span>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const queueEntity: QueueEntity = {
                            id: selectedItemInfo.item.id,
                            tenantId: tenant?.id || 't1',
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
                              columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt']
                            },
                            status: 'PUBLISHED'
                          };
                          setEditingQueueForStudio(queueEntity);
                          setIsQueueStudioOpen(true);
                        }}
                        className="w-full gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer"
                      >
                        <Sliders size={13} /> Edit in Queue Studio
                      </Button>

                      {/* Switch Queue from Library */}
                      <div className="pt-2 border-t border-zinc-200/60 dark:border-white/5 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-400 block">Switch Queue</label>
                        <select
                          value=""
                          onChange={(e) => {
                            const qId = e.target.value;
                            if (!qId) return;
                            const targetQ = allAvailableLibraryQueues.find(q => q.id === qId);
                            if (targetQ) {
                              const newSlug = targetQ.slug || slugify(targetQ.name);
                              let newTo = `/workspace/queues/${newSlug}`;
                              if (!targetQ.isUnifiedQueue && targetQ.moduleId) {
                                const mod = modules.find((m: any) => m.id === targetQ.moduleId);
                                const modSlug = mod ? slugify(mod.name) : targetQ.moduleId;
                                newTo = `/workspace/modules/${modSlug}?queueId=${newSlug}`;
                              }
                              updateSelectedItemInSections({
                                label: targetQ.name,
                                iconName: targetQ.iconName || selectedItemInfo.item.iconName,
                                description: targetQ.description,
                                isUnifiedQueue: targetQ.isUnifiedQueue,
                                moduleId: targetQ.moduleId,
                                moduleIds: targetQ.moduleIds,
                                queueConfig: targetQ.queueConfig,
                                to: newTo
                              });
                              toast.success(`Switched to "${targetQ.name}"`);
                            }
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1.5 text-[11px] outline-none text-zinc-700 dark:text-zinc-300"
                        >
                          <option value="">Select from library to switch...</option>
                          {allAvailableLibraryQueues.map(q => (
                            <option key={q.id} value={q.id}>{q.name} ({q.isUnifiedQueue ? 'Unified' : 'Single'})</option>
                          ))}
                        </select>
                      </div>

                      {/* Detach Option */}
                      <button
                        type="button"
                        onClick={() => {
                          updateSelectedItemInSections({
                            isUnifiedQueue: false,
                            moduleId: undefined,
                            moduleIds: undefined,
                            queueConfig: undefined
                          });
                          toast.info('Item detached from queue.');
                        }}
                        className="text-[10px] text-zinc-400 hover:text-red-500 underline block text-center w-full pt-1 cursor-pointer"
                      >
                        Detach queue (convert to regular link)
                      </button>
                    </div>
                  </div>
                )}

                {/* Workspace Page Configuration Section */}
                {!selectedItemInfo.item.isSubtitle && isSelectedItemPage && (
                  <div className="border-t border-zinc-200/50 dark:border-white/5 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="font-medium text-zinc-500 block flex items-center gap-1.5 text-xs">
                        <Layout size={13} className="text-indigo-500" /> Linked Workspace Page
                      </label>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                        Workspace Page
                      </span>
                    </div>

                    <div className="p-3.5 bg-indigo-500/[0.04] border border-indigo-500/20 rounded-2xl space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-zinc-800 dark:text-zinc-200">
                            {selectedItemPage?.name || selectedItemInfo.item.label}
                          </span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {(selectedItemPage as any)?.status || 'Active'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {(selectedItemPage as any)?.description || 'Custom interactive page with embedded widgets and workspace layouts.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 text-[10px] text-zinc-400 font-medium">
                        <span>{((selectedItemPage as any)?.config?.widgets || []).length} Widgets</span>
                        <span>•</span>
                        <span className="font-mono truncate max-w-[140px]">{selectedItemInfo.item.to}</span>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const targetSlug = slugify(selectedItemPage?.name || selectedItemInfo.item.label);
                          navigate(`/workspace/pages/${targetSlug}`);
                        }}
                        className="w-full gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer"
                      >
                        <ExternalLink size={13} /> Open in Page View
                      </Button>

                      {/* Switch Page from Library */}
                      <div className="pt-2 border-t border-zinc-200/60 dark:border-white/5 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-400 block">Switch Linked Page</label>
                        <select
                          value={selectedItemPage?.id || ''}
                          onChange={(e) => {
                            const targetPageId = e.target.value;
                            if (!targetPageId) return;
                            const targetPage = modules.find((m: any) => m.id === targetPageId && m.type === 'PAGE');
                            if (targetPage) {
                              const pageSlug = slugify(targetPage.name);
                              updateSelectedItemInSections({
                                id: `module:${targetPage.id}`,
                                label: targetPage.name,
                                iconName: (targetPage as any).iconName || (targetPage as any).icon || selectedItemInfo.item.iconName || 'Layers',
                                to: `/workspace/pages/${pageSlug}`
                              });
                              toast.success(`Switched to page "${targetPage.name}"`);
                            }
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1.5 text-[11px] outline-none text-zinc-700 dark:text-zinc-300"
                        >
                          <option value="">Select page to switch...</option>
                          {modules.filter((m: any) => m.type === 'PAGE').map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Linked Site / Portal Configuration Section */}
                {!selectedItemInfo.item.isSubtitle && isSelectedItemSite && (
                  <div className="border-t border-zinc-200/50 dark:border-white/5 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="font-medium text-zinc-500 block flex items-center gap-1.5 text-xs">
                        <Globe size={13} className="text-emerald-500" /> Linked Site / Portal
                      </label>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Site / Portal
                      </span>
                    </div>

                    <div className="p-3.5 bg-emerald-500/[0.04] border border-emerald-500/20 rounded-2xl space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-zinc-800 dark:text-zinc-200">
                            {selectedItemSite?.name || selectedItemInfo.item.label}
                          </span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {selectedItemSite?.status || 'Active'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {selectedItemSite?.description || 'Published site portal with custom branding, public forms, and knowledge base.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 text-[10px] text-zinc-400 font-medium">
                        <span>Category: {selectedItemSite?.category || 'Public'}</span>
                        <span>•</span>
                        <span className="font-mono truncate max-w-[140px]">{selectedItemInfo.item.to}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            if (selectedItemInfo.item.to) {
                              window.open(selectedItemInfo.item.to, '_blank');
                            }
                          }}
                          className="gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          <ExternalLink size={12} /> View Portal
                        </Button>
                        {selectedItemSite && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              navigate(`/workspace/settings/builder/site/${selectedItemSite.id}`);
                            }}
                            className="gap-1.5 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Sliders size={12} /> Site Studio
                          </Button>
                        )}
                      </div>

                      {/* Switch Site from Library */}
                      <div className="pt-2 border-t border-zinc-200/60 dark:border-white/5 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-400 block">Switch Linked Site</label>
                        <select
                          value={selectedItemSite?.id || ''}
                          onChange={(e) => {
                            const targetSiteId = e.target.value;
                            if (!targetSiteId) return;
                            const targetSite = sites.find(s => s.id === targetSiteId);
                            if (targetSite) {
                              updateSelectedItemInSections({
                                id: `site:${targetSite.id}-${Date.now()}`,
                                label: targetSite.name,
                                iconName: selectedItemInfo.item.iconName || 'Globe',
                                to: `/public/portal/${targetSite.id}`
                              });
                              toast.success(`Switched to site "${targetSite.name}"`);
                            }
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1.5 text-[11px] outline-none text-zinc-700 dark:text-zinc-300"
                        >
                          <option value="">Select site to switch...</option>
                          {sites.map(s => (
                            <option key={s.id} value={s.id}>{s.name} ({s.category})</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Remove Item */}
                <div className="border-t border-zinc-200/50 dark:border-white/5 pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleSectionsChange(activeSections.map(sec => {
                        if (sec.id !== selectedItemInfo.sectionId) return sec;
                        return {
                          ...sec,
                          items: sec.items.filter(it => it.id !== selectedItemInfo.item.id).map(it => ({
                            ...it,
                            children: it.children?.filter(c => c.id !== selectedItemInfo.item.id)
                          }))
                        };
                      }));
                      setSelectedItemId(null);
                      toast.success(`Removed "${selectedItemInfo.item.label}"`);
                    }}
                    className="w-full gap-2 text-red-500 hover:text-red-600 hover:bg-red-500/10 font-bold"
                  >
                    <Trash2 size={14} /> Remove Item
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Settings size={28} className="text-zinc-300 dark:text-zinc-500" />
              <h4 className="text-xs font-bold text-zinc-700 dark:text-zinc-300">No Item Selected</h4>
              <p className="text-[10px] text-zinc-500 leading-normal">Click on any menu item on the canvas to configure its settings.</p>
            </div>
          )}
        </div>
      </div>

      {/* QUICK ADD MODAL DRAWERS FOR TOOLBOX ITEMS */}
      <AuroraModal
        isOpen={activeAddTool === 'link'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <ListPlus size={16} className="text-indigo-500" /> Add Custom Link
          </h3>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto text-xs">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Label</label>
            <input
              type="text"
              placeholder="E.g., Client Portal"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Route Path</label>
            <input
              type="text"
              placeholder="E.g., /workspace/custom"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Icon</label>
            <select
              value={customIcon}
              onChange={(e) => setCustomIcon(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            >
              {COMMON_ICONS.map(i => (
                <option key={i} value={i} className="bg-white dark:bg-zinc-900">{i}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
          <Button onClick={() => handleAddCustomItem('link')}>Add to Canvas</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'subtitle'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Sliders size={16} className="text-indigo-500" /> Add Subtitle Header
          </h3>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto text-xs">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Subtitle Text</label>
            <input
              type="text"
              placeholder="E.g., MANAGEMENT PANELS"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
          <Button onClick={() => handleAddCustomItem('subtitle')}>Add Subtitle</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'queue'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
              <ListPlus size={16} className="text-indigo-500" /> Add Work Queue
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Select an existing queue from your library or build a new one in the Queue Studio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Select Queue from Library</label>
            <select
              value={selectedLibraryQueueId}
              onChange={(e) => setSelectedLibraryQueueId(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            >
              <option value="">Choose a queue...</option>
              {allAvailableLibraryQueues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name} ({q.isUnifiedQueue ? 'Unified Multi-Module' : 'Single Module'})
                </option>
              ))}
            </select>
          </div>

          {selectedLibraryQueueId && (() => {
            const selectedQ = allAvailableLibraryQueues.find(q => q.id === selectedLibraryQueueId);
            if (!selectedQ) return null;
            const ruleCount = selectedQ.queueConfig?.conditions?.rules?.length || 0;
            const colCount = selectedQ.queueConfig?.columns?.length || 0;
            return (
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{selectedQ.name}</span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    {selectedQ.isUnifiedQueue ? 'Unified' : 'Single Module'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{selectedQ.description || 'Dynamic work queue with visual condition filtering.'}</p>
                <div className="flex items-center gap-3 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>{ruleCount} {ruleCount === 1 ? 'Rule' : 'Rules'}</span>
                  <span>•</span>
                  <span>{colCount} Columns</span>
                </div>
              </div>
            );
          })()}

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800"></div>
            <span className="flex-shrink mx-3 text-xs font-medium text-zinc-400 dark:text-zinc-500">or</span>
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800"></div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingQueueForStudio(null);
              setIsQueueStudioOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 p-3 border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500/60 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 rounded-xl text-xs font-medium text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
          >
            <Plus size={16} /> Create New in Queue Studio
          </button>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Cancel</Button>
          <Button onClick={() => handleAddQueueItem()} disabled={!selectedLibraryQueueId}>
            Add to Navigation
          </Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'page'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Layout size={16} className="text-indigo-500" /> Select Workspace Page
          </h3>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
          {modules.filter((mod: any) => mod.type === 'PAGE' && (mod.status === 'ACTIVE' || mod.enabled)).map(page => (
            <button
              key={page.id}
              type="button"
              onClick={() => {
                addItemToActiveSection({
                  id: `module:${page.id}`,
                  label: page.name,
                  iconName: (page as any).iconName || (page as any).icon || 'Layers',
                  to: `/workspace/pages/${slugify(page.name)}`,
                  isVisible: true
                });
                setActiveAddTool(null);
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-left transition-all group cursor-pointer"
            >
              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100">{page.name}</span>
              <Plus size={16} className="text-zinc-400 group-hover:text-indigo-500" />
            </button>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Close</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'system'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Shield size={16} className="text-indigo-500" /> Select Platform Module
          </h3>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
          {PLATFORM_MODULES_LIST.map(mod => (
            <button
              key={mod.path}
              type="button"
              onClick={() => {
                addItemToActiveSection({
                  id: `platform-${mod.path.split('/').pop()}-${Date.now()}`,
                  label: mod.label,
                  iconName: mod.icon,
                  to: mod.path,
                  isVisible: true
                });
                setActiveAddTool(null);
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-left transition-all group cursor-pointer"
            >
              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100">{mod.label}</span>
              <Plus size={16} className="text-zinc-400 group-hover:text-indigo-500" />
            </button>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Close</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'custom'}
        onClose={() => setActiveAddTool(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Layers size={16} className="text-indigo-500" /> Select Custom Module
          </h3>
          <button
            type="button"
            onClick={() => setActiveAddTool(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2 overflow-y-auto custom-scrollbar">
          {activeCustomModules.map(mod => (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                addItemToActiveSection({
                  id: `module:${mod.id}`,
                  label: mod.name,
                  iconName: mod.icon || 'Box',
                  to: `/workspace/modules/${mod.id}`,
                  isVisible: true
                });
                setActiveAddTool(null);
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-left transition-all group cursor-pointer"
            >
              <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100">{mod.name}</span>
              <Plus size={16} className="text-zinc-400 group-hover:text-indigo-500" />
            </button>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => setActiveAddTool(null)}>Close</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'app'}
        onClose={() => { setActiveAddTool(null); setAppSearchQuery(''); setAppCategoryFilter('All'); }}
        className="max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
              <LayoutGrid size={16} className="text-indigo-500" /> Select Catalog App
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Pin Aurora workspace suite apps directly into your navigation menu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setActiveAddTool(null); setAppSearchQuery(''); setAppCategoryFilter('All'); }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {/* Search Filter & Category Tabs */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
              <input
                type="text"
                placeholder="Search catalog apps (e.g. Searches, Query, Drive, Docs)..."
                value={appSearchQuery}
                onChange={(e) => setAppSearchQuery(e.target.value)}
                autoFocus
                className="w-full pl-9 pr-8 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
              />
              {appSearchQuery && (
                <button
                  type="button"
                  onClick={() => setAppSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-medium custom-scrollbar">
              {(['All', 'Productivity', 'Data & Search', 'Communication', 'Creation & Tools'] as const).map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAppCategoryFilter(cat)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer",
                    appCategoryFilter === cat
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  )}
                >
                  {cat}
                </button>
              ))}
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 ml-auto pl-2 shrink-0">
                {filteredCatalogApps.length} apps
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {filteredCatalogApps.length === 0 ? (
              <div className="col-span-2 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No catalog apps matching &quot;{appSearchQuery}&quot; in {appCategoryFilter}
              </div>
            ) : (
              filteredCatalogApps.map((app) => {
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
                        isVisible: true
                      });
                      setActiveAddTool(null);
                      setAppSearchQuery('');
                      setAppCategoryFilter('All');
                    }}
                    className="flex items-start justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-left transition-all group cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className={cn(
                        "p-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shrink-0 group-hover:scale-105 transition-all",
                        app.color || "text-indigo-500"
                      )}>
                        <IconComp size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs truncate text-zinc-900 dark:text-zinc-100">{app.label}</span>
                          {app.category && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                              {app.category}
                            </span>
                          )}
                          {app.status === 'coming_soon' && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                              Preview
                            </span>
                          )}
                        </div>
                        {app.description && (
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                            {app.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <Plus size={14} className="text-zinc-400 group-hover:text-indigo-500 shrink-0 ml-1.5 mt-0.5" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => { setActiveAddTool(null); setAppSearchQuery(''); setAppCategoryFilter('All'); }}>Close</Button>
        </div>
      </AuroraModal>

      <AuroraModal
        isOpen={activeAddTool === 'site'}
        onClose={() => { setActiveAddTool(null); setSiteSearchQuery(''); }}
        className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Globe size={16} className="text-emerald-500" /> Select Site or Portal
          </h3>
          <button
            type="button"
            onClick={() => { setActiveAddTool(null); setSiteSearchQuery(''); }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {/* Search Filter */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input
              type="text"
              placeholder="Search published sites & portals..."
              value={siteSearchQuery}
              onChange={(e) => setSiteSearchQuery(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-8 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />
            {siteSearchQuery && (
              <button
                type="button"
                onClick={() => setSiteSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="space-y-2">
            {loadingSites ? (
              <PageLoader variant="compact" label="Loading sites..." className="py-8" />
            ) : filteredSites.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                <p>No sites found matching &quot;{siteSearchQuery}&quot;</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setActiveAddTool(null);
                    navigate('/workspace/settings/platform-modules/sites');
                  }}
                  className="gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                >
                  <Plus size={13} /> Create Site in Site Studio
                </Button>
              </div>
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
                      isVisible: true
                    });
                    setActiveAddTool(null);
                    setSiteSearchQuery('');
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-500/10 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-emerald-500 shrink-0 group-hover:bg-emerald-500 group-hover:text-white transition-colors mt-0.5">
                      <Globe size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">{site.name}</span>
                        <span className={cn(
                          "text-[10px] font-medium px-1.5 py-0.5 rounded capitalize",
                          site.status === 'active'
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        )}>
                          {site.status || 'draft'}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 capitalize">
                          {site.category || 'public'}
                        </span>
                      </div>
                      {site.description && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">{site.description}</p>
                      )}
                      <p className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-1">/public/portal/{site.id}</p>
                    </div>
                  </div>
                  <Plus size={16} className="text-zinc-400 group-hover:text-emerald-500 shrink-0 ml-2" />
                </button>
              ))
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => { setActiveAddTool(null); setSiteSearchQuery(''); }}>Close</Button>
        </div>
      </AuroraModal>

      {/* SEARCH TOOL MODAL */}
      <AuroraModal
        isOpen={activeAddTool === 'search'}
        onClose={() => { setActiveAddTool(null); setSearchFilterQuery(''); }}
        className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
              <Search size={16} className="text-indigo-500" /> Select Saved Search
            </h3>
            {activeSections.find(s => s.id === selectedSectionId) && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Adding to Category: <span className="font-medium text-indigo-600 dark:text-indigo-400">{activeSections.find(s => s.id === selectedSectionId)?.title}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => { setActiveAddTool(null); setSearchFilterQuery(''); }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {/* Search Filter */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input
              type="text"
              placeholder="Search across saved searches..."
              value={searchFilterQuery}
              onChange={(e) => setSearchFilterQuery(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-8 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />
            {searchFilterQuery && (
              <button
                type="button"
                onClick={() => setSearchFilterQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="space-y-2">
            {loadingSearches ? (
              <PageLoader variant="compact" label="Loading searches..." className="py-8" />
            ) : filteredSavedSearches.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                <p>No searches found matching &quot;{searchFilterQuery}&quot;</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setActiveAddTool(null);
                    navigate('/workspace/settings/platform-modules/searches-library');
                  }}
                  className="gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10"
                >
                  <Plus size={13} /> Create in Searches Studio
                </Button>
              </div>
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
                      isVisible: true
                    });
                    setActiveAddTool(null);
                    setSearchFilterQuery('');
                    toast.success(`Added "${search.name}" to navigation`);
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-indigo-500 shrink-0 group-hover:bg-indigo-500 group-hover:text-white transition-colors mt-0.5">
                      <Search size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">{search.name}</span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          {search.category || 'Operations'}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                          {search.targetModuleIds?.length || 0} modules
                        </span>
                      </div>
                      {search.description && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">{search.description}</p>
                      )}
                      <p className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-1">/workspace/searches/{search.id}</p>
                    </div>
                  </div>
                  <Plus size={16} className="text-zinc-400 group-hover:text-indigo-500 shrink-0 ml-2" />
                </button>
              ))
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => { setActiveAddTool(null); setSearchFilterQuery(''); }}>Close</Button>
        </div>
      </AuroraModal>

      {/* Select Report Modal */}
      <AuroraModal
        isOpen={activeAddTool === 'report'}
        onClose={() => { setActiveAddTool(null); setReportFilterQuery(''); }}
        className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
              <BarChart3 size={16} className="text-amber-500" /> Select Report / Dashboard
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Pin BI charts, operational reports, or cross-module KPI dashboards to your menu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setActiveAddTool(null); setReportFilterQuery(''); }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input
              type="text"
              placeholder="Search across reports..."
              value={reportFilterQuery}
              onChange={(e) => setReportFilterQuery(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-8 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />
            {reportFilterQuery && (
              <button
                type="button"
                onClick={() => setReportFilterQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="space-y-2">
            {loadingReports ? (
              <PageLoader variant="compact" label="Loading reports..." className="py-8" />
            ) : filteredReports.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                <p>No reports found matching &quot;{reportFilterQuery}&quot;</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setActiveAddTool(null);
                    navigate('/workspace/settings/platform-modules/reports-management');
                  }}
                  className="gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                >
                  <Plus size={13} /> Open Report Studio
                </Button>
              </div>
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
                      to: `/workspace/settings/platform-modules/reports-management?reportId=${report.id}`,
                      isVisible: true
                    });
                    setActiveAddTool(null);
                    setReportFilterQuery('');
                    toast.success(`Added "${report.name}" to navigation`);
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 hover:border-amber-500 hover:bg-amber-50/50 dark:hover:bg-amber-500/10 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-amber-500 shrink-0 group-hover:bg-amber-500 group-hover:text-white transition-colors mt-0.5">
                      <BarChart3 size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">{report.name}</span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 capitalize">
                          {report.status || 'Report'}
                        </span>
                      </div>
                      {report.description && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">{report.description}</p>
                      )}
                      <p className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-1">
                        {report.config?.widgets?.length || 0} Widgets
                      </p>
                    </div>
                  </div>
                  <Plus size={16} className="text-zinc-400 group-hover:text-amber-500 shrink-0 ml-2" />
                </button>
              ))
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end shrink-0">
          <Button variant="ghost" onClick={() => { setActiveAddTool(null); setReportFilterQuery(''); }}>Close</Button>
        </div>
      </AuroraModal>

      {/* In-Context Queue Studio Modal */}
      {isQueueStudioOpen && (
        <InContextBuilderModal
          isOpen={isQueueStudioOpen}
          onClose={() => {
            setIsQueueStudioOpen(false);
            setEditingQueueForStudio(null);
          }}
          builderContext={{ mode: 'global' }}
          builderName="Queue Studio"
          backLabel="Back to Menus"
          title={editingQueueForStudio ? editingQueueForStudio.name : 'New Queue'}
        >
          <QueueBuilder
            initialQueue={editingQueueForStudio || undefined}
            onSave={handleSaveFromStudio}
            onCancel={() => {
              setIsQueueStudioOpen(false);
              setEditingQueueForStudio(null);
            }}
          />
        </InContextBuilderModal>
      )}

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="navigation layout"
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
  );
};
