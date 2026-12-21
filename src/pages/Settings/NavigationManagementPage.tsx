import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Plus,
  Shield,
  Users,
  Briefcase,
  UserCheck,
  Trash2,
  Edit3,
  Layers,
  Search,
  X,
  Copy,
  AlertTriangle,
  CheckCircle2,
  Boxes,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  RotateCcw,
} from 'lucide-react';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { builderCache } from '../../utils/builderCache';
import { AdvancedMenuConfig, MenuAppProfile, MenuSection, SolutionMenuSummary } from '../../types/menu';

interface PermissionGroupOption {
  id: string;
  name: string;
  description?: string;
}

interface MenuHealthSummary {
  totalItems: number;
  brokenCount: number;
  healthyCount: number;
  issues: any[];
}

export const NavigationManagementPage = () => {
  const navigate = useNavigate();
  const { tenant, refetchContext, members, teams, isLoading } = usePlatform();
  const { session } = useAuth();

  const positionsCacheKey = `positions_${tenant?.id || 'none'}`;
  const [positions, setPositions] = useState<any[]>(() => builderCache.get<any[]>(positionsCacheKey) || []);
  const [permissionGroups, setPermissionGroups] = useState<PermissionGroupOption[]>([]);
  const [menusPayload, setMenusPayload] = useState<{
    layoutStyle: string;
    showBreadcrumbs: boolean;
    default: { title?: string; sections: MenuSection[] };
    roles: Record<string, { title?: string; sections: MenuSection[] }>;
    teams: Record<string, { title?: string; sections: MenuSection[] }>;
    positions: Record<string, { title?: string; sections: MenuSection[] }>;
    users: Record<string, { title?: string; sections: MenuSection[] }>;
    apps?: Record<string, MenuAppProfile>;
    solutionMenus: SolutionMenuSummary[];
    impactCounts: Record<string, number>;
    totalMembers: number;
  } | null>(null);
  const [healthSummary, setHealthSummary] = useState<MenuHealthSummary | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'default' | 'app' | 'role' | 'team' | 'position' | 'user' | 'solution'>('all');

  // Create / Clone Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [targetType, setTargetType] = useState<'app' | 'role' | 'team' | 'position' | 'user'>('role');
  const [targetId, setTargetId] = useState('');
  const [newAppName, setNewAppName] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [cloneSourceKey, setCloneSourceKey] = useState<string>('default:');
  const [creatingOverride, setCreatingOverride] = useState(false);

  // Destructive Confirmation Modal State
  const [confirmResetTarget, setConfirmResetTarget] = useState<{
    type: 'app' | 'role' | 'team' | 'position' | 'user';
    id: string;
    title: string;
    affectedSeats: number;
  } | null>(null);
  const [resetting, setResetting] = useState(false);

  const authHeaders = useMemo(() => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tenant?.id ? { 'x-tenant-id': tenant.id } : {}),
    };
  }, [session?.access_token, tenant?.id]);

  const loadAllMenuData = async () => {
    if (!tenant?.id) return;
    setLoadingData(true);
    try {
      const [menusRes, healthRes, posRes, permRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/menus`, { headers: authHeaders }).catch((): Response | null => null),
        fetch(`${API_BASE_URL}/api/menus/health`, { headers: authHeaders }).catch((): Response | null => null),
        fetch(`${API_BASE_URL}/api/positions`, { headers: authHeaders }).catch((): Response | null => null),
        fetch(`${API_BASE_URL}/api/permissions/groups`, { headers: authHeaders }).catch((): Response | null => null),
      ]);

      if (menusRes?.ok) {
        const data = await menusRes.json();
        setMenusPayload(data);
      }
      if (healthRes?.ok) {
        const h = await healthRes.json();
        setHealthSummary(h);
      }
      if (posRes?.ok) {
        const p = await posRes.json();
        const arr = Array.isArray(p) ? p : [];
        setPositions(arr);
        builderCache.set(positionsCacheKey, arr);
      }
      if (permRes?.ok) {
        const g = await permRes.json();
        const list = Array.isArray(g) ? g : Array.isArray(g?.groups) ? g.groups : [];
        setPermissionGroups(list.map((item: any) => ({ id: item.id, name: item.name, description: item.description })));
      }
    } catch (err) {
      console.error('Failed to load menus data:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadAllMenuData();
  }, [tenant?.id, session?.access_token]);

  const advancedConfig: AdvancedMenuConfig = useMemo(() => {
    if (menusPayload) {
      return {
        default: menusPayload.default || { sections: [] },
        roles: menusPayload.roles || {},
        teams: menusPayload.teams || {},
        positions: menusPayload.positions || {},
        users: menusPayload.users || {},
        apps: menusPayload.apps || {},
        solutionMenus: menusPayload.solutionMenus || [],
      };
    }
    const tConfig = (tenant?.menuConfig as any) || {};
    return {
      default: tConfig?.default || (tConfig?.sections ? tConfig : { sections: [] }),
      roles: tConfig?.roles || {},
      teams: tConfig?.teams || {},
      positions: tConfig?.positions || {},
      users: tConfig?.users || {},
      apps: tConfig?.apps || {},
      solutionMenus: Array.isArray(tConfig?.solutionMenus) ? tConfig.solutionMenus : [],
    };
  }, [menusPayload, tenant?.menuConfig]);

  const countItems = (sections: MenuSection[]) => {
    let count = 0;
    sections.forEach((sec) => {
      count += (sec.items || []).length;
      sec.items?.forEach((item) => {
        if (item.children) count += item.children.length;
      });
    });
    return count;
  };

  const resolveRoleLabel = (roleKey: string) => {
    const pg = permissionGroups.find((g) => g.id === roleKey || g.name.toLowerCase() === roleKey.toLowerCase());
    return pg ? pg.name : roleKey;
  };

  const handleConfirmReset = async () => {
    if (!confirmResetTarget || !tenant?.id) return;
    setResetting(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/menus/${confirmResetTarget.type}/${encodeURIComponent(confirmResetTarget.id)}`,
        {
          method: 'DELETE',
          headers: authHeaders,
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to revert custom menu');
      }
      await Promise.all([loadAllMenuData(), refetchContext()]);
      toast.success(`"${confirmResetTarget.title}" reverted to the default workspace menu.`);
      setConfirmResetTarget(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to revert custom menu');
    } finally {
      setResetting(false);
    }
  };

  const handleCreateCustomMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveTargetId =
      targetType === 'app'
        ? newAppName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
        : targetId;

    if (!effectiveTargetId) {
      toast.error(targetType === 'app' ? 'Please enter an App Menu name.' : 'Please select a target.');
      return;
    }

    // If cloning from an existing menu (or creating an App Profile), persist first
    if ((cloneSourceKey || targetType === 'app') && tenant?.id) {
      setCreatingOverride(true);
      try {
        const [srcType, srcId] = cloneSourceKey.split(':');
        let sourceSections: MenuSection[] = advancedConfig.default?.sections || [];
        if (srcType === 'role' && advancedConfig.roles[srcId]) sourceSections = advancedConfig.roles[srcId].sections || [];
        else if (srcType === 'team' && advancedConfig.teams[srcId]) sourceSections = advancedConfig.teams[srcId].sections || [];
        else if (srcType === 'position' && advancedConfig.positions[srcId]) sourceSections = advancedConfig.positions[srcId].sections || [];
        else if (srcType === 'user' && advancedConfig.users[srcId]) sourceSections = advancedConfig.users[srcId].sections || [];
        else if (srcType === 'app' && advancedConfig.apps?.[srcId]) sourceSections = advancedConfig.apps[srcId].sections || [];

        const targetLabel =
          targetType === 'app'
            ? newAppName.trim()
            : targetType === 'role'
              ? `${resolveRoleLabel(effectiveTargetId)} Menu`
              : targetType === 'team'
                ? `${teams.find((t) => t.id === effectiveTargetId)?.name || effectiveTargetId} Menu`
                : targetType === 'position'
                  ? `${positions.find((p) => p.id === effectiveTargetId)?.title || effectiveTargetId} Menu`
                  : `${members.find((m) => m.id === effectiveTargetId)?.name || effectiveTargetId} Menu`;

        const res = await fetch(`${API_BASE_URL}/api/menus/${targetType}/${encodeURIComponent(effectiveTargetId)}`, {
          method: 'PUT',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: targetLabel,
            ...(targetType === 'app' ? { name: targetLabel, iconName: 'Compass' } : {}),
            sections: JSON.parse(JSON.stringify(sourceSections)),
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to create custom menu');
        }
        await refetchContext();
      } catch (err: any) {
        toast.error(err.message || 'Failed to create custom menu');
        setCreatingOverride(false);
        return;
      } finally {
        setCreatingOverride(false);
      }
    }

    setShowCreateModal(false);
    setNewAppName('');
    navigate(`/workspace/settings/navigation/builder?scopeType=${targetType}&scopeId=${encodeURIComponent(effectiveTargetId)}`);
  };

  // Build unified cards list
  const navigationCards = useMemo(() => {
    const cards: Array<{
      id: string;
      type: 'default' | 'app' | 'role' | 'team' | 'position' | 'user' | 'solution';
      targetId: string;
      title: string;
      subtitle: string;
      icon: any;
      sections: MenuSection[];
      itemCountOverride?: number;
      affectedSeats?: number;
      isDefault?: boolean;
      solutionId?: string;
    }> = [
      {
        id: 'default',
        type: 'default',
        targetId: '',
        title: advancedConfig.default?.title || 'Default Workspace Menu',
        subtitle: 'Primary navigation menu shown to all workspace members unless a custom menu applies.',
        icon: Compass,
        sections: advancedConfig.default?.sections || [],
        affectedSeats: menusPayload?.totalMembers ?? members.length,
        isDefault: true,
      },
    ];

    Object.entries(advancedConfig.roles).forEach(([roleKey, config]) => {
      const label = resolveRoleLabel(roleKey);
      cards.push({
        id: `role:${roleKey}`,
        type: 'role',
        targetId: roleKey,
        title: config.title || `${label} Menu`,
        subtitle: `Custom menu for the ${label} role`,
        icon: Shield,
        sections: config.sections || [],
        affectedSeats: menusPayload?.impactCounts?.[`role:${roleKey}`] ?? 0,
      });
    });

    Object.entries(advancedConfig.teams).forEach(([teamId, config]) => {
      const t = teams.find((team) => team.id === teamId);
      const teamName = t ? t.name : teamId;
      cards.push({
        id: `team:${teamId}`,
        type: 'team',
        targetId: teamId,
        title: config.title || `${teamName} Menu`,
        subtitle: `Custom menu for the ${teamName} team`,
        icon: Users,
        sections: config.sections || [],
        affectedSeats: menusPayload?.impactCounts?.[`team:${teamId}`] ?? 0,
      });
    });

    Object.entries(advancedConfig.positions).forEach(([posId, config]) => {
      const p = positions.find((pos) => pos.id === posId);
      const posTitle = p ? p.title : posId;
      cards.push({
        id: `position:${posId}`,
        type: 'position',
        targetId: posId,
        title: config.title || `${posTitle} Menu`,
        subtitle: `Custom menu for the ${posTitle} position`,
        icon: Briefcase,
        sections: config.sections || [],
        affectedSeats: menusPayload?.impactCounts?.[`position:${posId}`] ?? 0,
      });
    });

    Object.entries(advancedConfig.users).forEach(([userId, config]) => {
      const m = members.find((mem) => mem.id === userId);
      const userName = m ? m.name : userId;
      cards.push({
        id: `user:${userId}`,
        type: 'user',
        targetId: userId,
        title: config.title || `${userName} Menu`,
        subtitle: `Personalised menu for ${userName}`,
        icon: UserCheck,
        sections: config.sections || [],
        affectedSeats: menusPayload?.impactCounts?.[`user:${userId}`] ?? 1,
      });
    });

    Object.entries(advancedConfig.apps || {}).forEach(([appId, config]) => {
      cards.push({
        id: `app:${appId}`,
        type: 'app',
        targetId: appId,
        title: config.name || (config as any).title || appId,
        subtitle: config.description || 'Switchable App Menu available in the workspace App Launcher.',
        icon: Boxes,
        sections: config.sections || [],
      });
    });

    (advancedConfig.solutionMenus || []).forEach((sm) => {
      cards.push({
        id: `solution:${sm.id}`,
        type: 'solution',
        targetId: sm.id,
        title: sm.name || 'Solution App Menu',
        subtitle: 'Deployed from Solution Studio and synced into your default workspace navigation.',
        icon: Boxes,
        sections: sm.sections || [],
        itemCountOverride: Array.isArray(sm.items) ? sm.items.length : undefined,
        solutionId: sm.solutionId,
      });
    });

    return cards;
  }, [advancedConfig, permissionGroups, teams, positions, members, menusPayload]);

  const filteredNavigationCards = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return navigationCards.filter((card) => {
      const matchesSearch = !q || card.title.toLowerCase().includes(q) || card.subtitle.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (activeTab === 'all') return true;
      return card.type === activeTab;
    });
  }, [navigationCards, searchQuery, activeTab]);

  const overrideCount = navigationCards.filter((c) => !c.isDefault && c.type !== 'solution').length;
  const layoutStyle = menusPayload?.layoutStyle || (tenant?.branding as any)?.layout_style || 'sidebar';
  const LayoutIcon = layoutStyle === 'top' ? PanelTop : layoutStyle === 'slim' ? PanelLeftClose : PanelLeft;
  const layoutLabel = layoutStyle === 'top' ? 'Top Bar' : layoutStyle === 'slim' ? 'Slim Rail' : 'Sidebar';

  // Available target options for Create Custom Menu modal
  const targetOptions = useMemo(() => {
    const q = targetSearch.toLowerCase().trim();
    let list: Array<{ id: string; label: string; meta?: string; exists: boolean }> = [];
    if (targetType === 'role') {
      const roleItems = [
        ...permissionGroups.map((g) => ({
          id: g.id,
          label: g.name,
          meta: 'Role Studio Group',
          exists: Boolean(advancedConfig.roles[g.id]),
        })),
        { id: 'ADMIN', label: 'Workspace Admin', meta: 'System Role', exists: Boolean(advancedConfig.roles['ADMIN'] || advancedConfig.roles['Admin']) },
        { id: 'USER', label: 'Standard Member', meta: 'System Role', exists: Boolean(advancedConfig.roles['USER'] || advancedConfig.roles['Standard']) },
      ];
      list = roleItems;
    } else if (targetType === 'team') {
      list = teams.map((t) => ({ id: t.id, label: t.name, meta: 'Team', exists: Boolean(advancedConfig.teams[t.id]) }));
    } else if (targetType === 'position') {
      list = positions.map((p) => ({ id: p.id, label: p.title, meta: 'Position', exists: Boolean(advancedConfig.positions[p.id]) }));
    } else if (targetType === 'user') {
      list = members.map((m) => ({ id: m.id, label: m.name, meta: m.email || 'Member', exists: Boolean(advancedConfig.users[m.id]) }));
    }
    if (!q) return list;
    return list.filter((item) => item.label.toLowerCase().includes(q) || (item.meta || '').toLowerCase().includes(q));
  }, [targetType, targetSearch, permissionGroups, teams, positions, members, advancedConfig]);

  return (
    <StudioAccessGuard studioName="Menu Studio" requiredCapability="manage:settings">
      <div className="flex flex-col w-full min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 relative select-none">
        <PageHeader
          title="Menus"
          description="Organise the navigation menus your team sees across Aurora, with tailored menus for specific roles, teams, or people."
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => navigate('/workspace/settings/navigation/builder?scopeType=default')}
                className="flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl cursor-pointer"
              >
                <Edit3 size={14} />
                <span>Edit Default Menu</span>
              </Button>
              <Button
                onClick={() => {
                  setCloneSourceKey('default:');
                  setTargetId('');
                  setTargetSearch('');
                  setShowCreateModal(true);
                }}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Plus size={15} />
                <span>Create Custom Menu</span>
              </Button>
            </div>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Enterprise Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Active Menus</p>
                <p className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">{navigationCards.length}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Compass size={16} />
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Custom Overrides</p>
                <p className="text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">{overrideCount}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Shield size={16} />
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Workspace Layout</p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-1">{layoutLabel}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center">
                <LayoutIcon size={16} />
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Link Health</p>
                {healthSummary ? (
                  healthSummary.brokenCount === 0 ? (
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-1">All Links Healthy</p>
                  ) : (
                    <p className="text-sm font-semibold text-amber-600 dark:text-amber-400 mt-1">
                      {healthSummary.brokenCount} Broken {healthSummary.brokenCount === 1 ? 'Link' : 'Links'}
                    </p>
                  )
                ) : (
                  <p className="text-sm font-medium text-zinc-400 mt-1">Checking...</p>
                )}
              </div>
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center',
                  healthSummary && healthSummary.brokenCount > 0
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                )}
              >
                {healthSummary && healthSummary.brokenCount > 0 ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
              </div>
            </div>
          </div>

          {/* Search & Scope Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
              <input
                type="text"
                placeholder="Search menus by name or audience..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-9 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-400 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg overflow-x-auto">
              {[
                { id: 'all', label: 'All' },
                { id: 'default', label: 'Default' },
                { id: 'app', label: 'App Profiles' },
                { id: 'role', label: 'Roles' },
                { id: 'team', label: 'Teams' },
                { id: 'position', label: 'Positions' },
                { id: 'user', label: 'People' },
                { id: 'solution', label: 'Solutions' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    'px-2.5 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap',
                    activeTab === tab.id
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {isLoading || loadingData ? (
            <BuilderLibraryLoader icon={Compass} label="Loading menus..." />
          ) : filteredNavigationCards.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="No menus match your filter"
              description="Create a custom menu for a role, team, position, or person, or clear your search filter."
              action={{
                label: 'Create Custom Menu',
                onClick: () => setShowCreateModal(true),
              }}
            />
          ) : (
            <BuilderLibraryGrid className="relative z-10">
              {filteredNavigationCards.map((card) => {
                const IconComponent = card.icon;
                const categoryCount = card.sections.length;
                const itemTotal = card.itemCountOverride ?? countItems(card.sections);

                return (
                  <BuilderLibraryCard
                    key={card.id}
                    onClick={() => {
                      if (card.type === 'solution') {
                        navigate('/workspace/settings/navigation/builder?scopeType=default');
                      } else {
                        navigate(
                          `/workspace/settings/navigation/builder?scopeType=${card.type}&scopeId=${encodeURIComponent(card.targetId)}`
                        );
                      }
                    }}
                    className={card.isDefault ? 'border-indigo-500/40 dark:border-indigo-500/30' : undefined}
                    icon={<IconComponent size={16} />}
                    title={card.title}
                    description={card.subtitle}
                    badge={
                      <span
                        className={cn(
                          'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                          card.isDefault
                            ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-500/20'
                            : card.type === 'solution'
                              ? 'bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-200/60 dark:border-teal-500/20'
                              : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                        )}
                      >
                        {card.isDefault ? 'Default' : card.type === 'app' ? 'App Profile' : card.type === 'solution' ? 'Managed by Solution' : 'Custom Menu'}
                      </span>
                    }
                    actions={
                      card.type !== 'solution' ? (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCloneSourceKey(`${card.type}:${card.targetId}`);
                              setTargetId('');
                              setTargetSearch('');
                              setShowCreateModal(true);
                            }}
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                            title="Clone as New Custom Menu"
                          >
                            <Copy size={13} />
                          </button>
                          {!card.isDefault && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmResetTarget({
                                  type: card.type as 'app' | 'role' | 'team' | 'position' | 'user',
                                  id: card.targetId,
                                  title: card.title,
                                  affectedSeats: card.affectedSeats ?? 0,
                                });
                              }}
                              className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Revert to Default Menu"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      ) : undefined
                    }
                    footerLeft={
                      <span className="inline-flex items-center gap-1.5">
                        <Layers size={11} className="text-zinc-400" />
                        <span>
                          {card.type === 'solution'
                            ? `${itemTotal} ${itemTotal === 1 ? 'item' : 'items'}`
                            : `${categoryCount} ${categoryCount === 1 ? 'section' : 'sections'} · ${itemTotal} ${itemTotal === 1 ? 'item' : 'items'}`}
                        </span>
                      </span>
                    }
                    footerRight={
                      card.affectedSeats !== undefined ? (
                        <span className="text-[11px] text-zinc-400">
                          {card.affectedSeats} {card.affectedSeats === 1 ? 'member' : 'members'}
                        </span>
                      ) : undefined
                    }
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        {/* CREATE CUSTOM MENU MODAL */}
        <AuroraModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
        >
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                <Plus size={16} className="text-indigo-500" />
                Create Custom Menu
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Choose a role, team, position, or person to give them a tailored workspace menu.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleCreateCustomMenu} className="flex flex-col min-h-0 flex-1">
            <div className="px-5 py-4 space-y-4 overflow-y-auto text-xs">
              {/* Audience Type */}
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Audience Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'app', label: 'App Profile', icon: Boxes },
                    { id: 'role', label: 'Role', icon: Shield },
                    { id: 'team', label: 'Team', icon: Users },
                    { id: 'position', label: 'Position', icon: Briefcase },
                    { id: 'user', label: 'Person', icon: UserCheck },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTargetType(opt.id as any);
                          setTargetId('');
                          setTargetSearch('');
                        }}
                        className={cn(
                          'py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-medium transition-all cursor-pointer',
                          targetType === opt.id
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        )}
                      >
                        <Icon size={13} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Searchable Target Picker OR App Profile Name */}
              {targetType === 'app' ? (
                <div>
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                    App Profile Name
                  </label>
                  <input
                    type="text"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    placeholder="e.g., Sales Hub, Service Desk, Finance Ops"
                    className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Users can switch to this menu anytime from the top-right App Launcher.
                  </p>
                </div>
              ) : (
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  Select {targetType === 'user' ? 'Person' : targetType.charAt(0).toUpperCase() + targetType.slice(1)}
                </label>
                <div className="relative mb-2">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={targetSearch}
                    onChange={(e) => setTargetSearch(e.target.value)}
                    placeholder={`Filter ${targetType}s...`}
                    className="w-full pl-8 pr-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1 border border-zinc-200 dark:border-zinc-800 rounded-xl p-1.5 bg-zinc-50/50 dark:bg-zinc-950/40">
                  {targetOptions.length === 0 ? (
                    <p className="py-5 text-center text-xs text-zinc-400">No matching {targetType}s found.</p>
                  ) : (
                    targetOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTargetId(opt.id)}
                        className={cn(
                          'w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors cursor-pointer',
                          targetId === opt.id
                            ? 'bg-indigo-600 text-white'
                            : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200'
                        )}
                      >
                        <div className="min-w-0">
                          <span className="font-medium block truncate">{opt.label}</span>
                          {opt.meta && (
                            <span
                              className={cn(
                                'text-[10px] block truncate',
                                targetId === opt.id ? 'text-indigo-100' : 'text-zinc-400'
                              )}
                            >
                              {opt.meta}
                            </span>
                          )}
                        </div>
                        {opt.exists && (
                          <span
                            className={cn(
                              'text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ml-2',
                              targetId === opt.id
                                ? 'bg-white/20 text-white'
                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            )}
                          >
                            Existing
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>
              )}

              {/* Starting Template / Clone Source */}
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Start From</label>
                <select
                  value={cloneSourceKey}
                  onChange={(e) => setCloneSourceKey(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                >
                  <option value="default:">Default Workspace Menu</option>
                  {navigationCards
                    .filter((c) => !c.isDefault && c.type !== 'solution')
                    .map((c) => (
                      <option key={c.id} value={`${c.type}:${c.targetId}`}>
                        Clone: {c.title}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
              <Button type="button" variant="ghost" onClick={() => setShowCreateModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={(targetType === 'app' ? !newAppName.trim() : !targetId) || creatingOverride} className="gap-1.5">
                <Edit3 size={14} /> {creatingOverride ? 'Creating...' : 'Create & Open Studio'}
              </Button>
            </div>
          </form>
        </AuroraModal>

        {/* DESTRUCTIVE REVERT CONFIRMATION MODAL */}
        <AuroraModal
          isOpen={Boolean(confirmResetTarget)}
          onClose={() => !resetting && setConfirmResetTarget(null)}
          className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
        >
          {confirmResetTarget && (
            <>
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <RotateCcw size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Revert to Default Menu?</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    Removing <strong>{confirmResetTarget.title}</strong> will revert{' '}
                    <strong>
                      {confirmResetTarget.affectedSeats}{' '}
                      {confirmResetTarget.affectedSeats === 1 ? 'workspace member' : 'workspace members'}
                    </strong>{' '}
                    back to the Default Workspace Menu immediately.
                  </p>
                </div>
              </div>
              <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-zinc-50/70 dark:bg-zinc-950/40">
                <Button variant="ghost" disabled={resetting} onClick={() => setConfirmResetTarget(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={resetting}
                  onClick={handleConfirmReset}
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                >
                  {resetting ? 'Reverting...' : 'Revert to Default'}
                </Button>
              </div>
            </>
          )}
        </AuroraModal>
      </div>
    </StudioAccessGuard>
  );
};
