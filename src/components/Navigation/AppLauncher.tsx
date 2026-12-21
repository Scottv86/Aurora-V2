import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as LucideIcons from 'lucide-react';
import { LayoutGrid, Search, ExternalLink, X, Compass, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { toast } from 'sonner';
import { getEnabledApps } from '../../config/appsCatalog';
import { getWorkspaceAppById } from '../../config/workspaceAppViews';
import { MenuAppProfile } from '../../types/menu';

export const AppLauncher = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { 
    tenant, 
    setIsAppLauncherOpen, 
    inboxUnreadCount, 
    launchWorkspaceApp,
    setIsRecyclingBinOpen,
    setMenuConfig,
    refetchContext,
  } = usePlatform();
  const { session } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [appMenuProfiles, setAppMenuProfiles] = useState<MenuAppProfile[]>([]);
  const [activeAppMenuId, setActiveAppMenuId] = useState<string>(() =>
    tenant?.id ? localStorage.getItem(`aurora_active_app_menu_${tenant.id}`) || '' : ''
  );

  useEffect(() => {
    if (!tenant?.id) return;
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    if (!token) return;
    fetch(`${API_BASE_URL}/api/menus/apps`, {
      headers: { Authorization: `Bearer ${token}`, 'x-tenant-id': tenant.id },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.apps)) setAppMenuProfiles(d.apps);
      })
      .catch(() => {});
  }, [tenant?.id, session?.access_token]);

  const handleSwitchAppMenu = async (appId: string) => {
    if (!tenant?.id) return;
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    setActiveAppMenuId(appId);
    if (!appId) {
      localStorage.removeItem(`aurora_active_app_menu_${tenant.id}`);
      await refetchContext();
      toast.success('Switched to Default Workspace Menu');
      setIsAppLauncherOpen(false);
      return;
    }
    localStorage.setItem(`aurora_active_app_menu_${tenant.id}`, appId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/menus/resolved?appId=${encodeURIComponent(appId)}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'x-tenant-id': tenant.id },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.menuConfig?.sections) {
          setMenuConfig(data.menuConfig);
          const profile = appMenuProfiles.find((a) => a.id === appId);
          toast.success(`Switched to "${profile?.name || appId}" menu`);
        }
      }
    } catch {
      toast.error('Failed to switch app menu');
    }
    setIsAppLauncherOpen(false);
  };

  // Sourced from centralized apps catalog with core suite app persistence
  const visibleApps = getEnabledApps(tenant?.enabledApps);

  const filteredApps = visibleApps.filter(app => 
    app.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    app.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAppLaunch = (app: any) => {
    if (!app.to) return;
    setIsAppLauncherOpen(false);
    if (app.id === 'recycling-bin' || app.id === 'recycling_bin') {
      setIsRecyclingBinOpen(true);
      return;
    }
    if (getWorkspaceAppById(app.id)) {
      launchWorkspaceApp(app.id, undefined, navigate, location.pathname);
      return;
    }
    navigate(app.to);
  };

  return (
    <motion.aside
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 400, opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="fixed right-0 top-[52px] bottom-0 w-96 bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col z-40 shadow-2xl shadow-black/20"
    >
      
      {/* Header & Search */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 flex items-center justify-center border border-indigo-500/20">
              <LayoutGrid size={18} className="text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Aurora Apps</h3>
              <span className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Workspace Suite</span>
            </div>
          </div>
          <button 
            onClick={() => setIsAppLauncherOpen(false)}
            className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-all"
          >
            <X size={18} />
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
          <input
            type="text"
            placeholder="Search apps..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-2.5 text-xs text-zinc-600 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/50 transition-all shadow-sm"
            autoFocus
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
      </div>

      {/* App Grid */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-5">
        {appMenuProfiles.length > 0 && (
          <div className="space-y-2 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                App Menu Switcher
              </span>
              <span className="text-[10px] text-zinc-400">{appMenuProfiles.length + 1} views</span>
            </div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => handleSwitchAppMenu('')}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer',
                  !activeAppMenuId
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-300'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Compass size={14} className="shrink-0 text-indigo-500" />
                  <span className="truncate">Default Workspace</span>
                </span>
                {!activeAppMenuId && <Check size={13} className="shrink-0" />}
              </button>
              {appMenuProfiles.map((profile) => {
                const ProfileIcon = (LucideIcons as any)[profile.iconName || 'Compass'] || Compass;
                const isSelected = activeAppMenuId === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => handleSwitchAppMenu(profile.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200/70 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-300'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <ProfileIcon size={14} className="shrink-0 text-indigo-500" />
                      <span className="truncate">{profile.name}</span>
                    </span>
                    {isSelected && <Check size={13} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-3">
          {filteredApps.map((app) => {
            const Icon = (LucideIcons as any)[app.iconName] || LayoutGrid;
            const isClickable = Boolean(app.to);
            return (
              <button
                key={app.id}
                type="button"
                disabled={!isClickable}
                onClick={() => {
                  if (app.to) {
                    handleAppLaunch(app);
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center p-4 rounded-xl transition-all duration-200 relative group/app select-none outline-none",
                  isClickable
                    ? "hover:bg-zinc-100 dark:hover:bg-white/5 border border-transparent hover:border-zinc-200 dark:border-zinc-800 cursor-pointer focus:ring-2 focus:ring-indigo-500/30"
                    : "opacity-60 cursor-not-allowed grayscale-[0.5]"
                )}
              >
                <div className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center mb-2 transition-transform duration-300 group-hover/app:scale-110 shadow-sm relative",
                  "bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800",
                  app.color
                )}>
                  <Icon size={24} />
                  {app.id === 'inbox' && inboxUnreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 min-w-[18px] text-[10px] font-bold rounded-full bg-blue-600 text-white shadow-md flex items-center justify-center animate-in zoom-in-50 border border-white dark:border-zinc-900">
                      {inboxUnreadCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-zinc-900 dark:text-white mb-0.5 text-center leading-tight">{app.label}</span>
                {!isClickable && (
                  <span className="text-[8px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-tighter">Soon</span>
                )}
                
                {/* Tooltip-like description on hover */}
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/95 dark:bg-zinc-950/95 opacity-0 group-hover/app:opacity-100 transition-opacity p-2 rounded-xl border border-indigo-500/20 z-10 pointer-events-none">
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mb-1">{app.label}</span>
                  <p className="text-[9px] text-zinc-500 dark:text-zinc-400 text-center leading-tight line-clamp-2">{app.description}</p>
                  
                  {!isClickable ? (
                    <span className="mt-2 text-[8px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 uppercase">Coming Soon</span>
                  ) : getWorkspaceAppById(app.id) ? (
                    <div className="mt-2 text-indigo-600 dark:text-indigo-400 flex items-center gap-1 text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                      Launch Mode <ExternalLink size={10} />
                    </div>
                  ) : (
                    <div className="mt-2 text-indigo-600 dark:text-indigo-400 flex items-center gap-1 text-[9px] font-bold">
                      Open <ExternalLink size={10} />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-between">
        <button 
          onClick={() => {
            setIsAppLauncherOpen(false);
            navigate('/workspace/settings/platform-modules');
          }}
          className="text-[10px] font-bold text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors uppercase tracking-widest cursor-pointer"
        >
          Manage Modules
        </button>
        <button 
          onClick={() => alert('App Request submitted to workspace administrator.')}
          className="text-[10px] font-bold text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors uppercase tracking-widest cursor-pointer"
        >
          Request App
        </button>
      </div>
    </motion.aside>
  );
};

