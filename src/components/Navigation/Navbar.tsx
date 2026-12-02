import {
  useState,
  useRef,
  useEffect } from 'react';
import { useLocation,
  useNavigate } from 'react-router-dom';
import { 
  Sparkles,
  Search,
  Moon,
  Sun,
  Bell,
  User as UserIcon,
  LogOut,
  Settings as SettingsIcon,
  ChevronDown,
  MessageSquare,
  LayoutGrid,
  Trash2,
  ShieldCheck,
  StickyNote,
  Calculator,
  Plane,
  Clock,
  FileText,
  Briefcase,
} from 'lucide-react';
import { QuickCalculatorModal } from '../Calculator/QuickCalculatorModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { Environment } from '../../types/platform';
import { LicenseGate } from '../Auth/LicenseGate';
import { useDigitalTwin } from '../../context/DigitalTwinContext';
import { useServiceDesk } from '../../context/ServiceDeskContext';
import { DigitalTwinSettingsModal } from '../Twin/DigitalTwinSettingsModal';
import { MorningHandoverModal } from '../Twin/MorningHandoverModal';
import { AccountModal } from '../Settings/AccountModal';
import { WorkspaceCommandPalette } from './WorkspaceCommandPalette';
import { WidgetBar } from './Widgets/WidgetBar';
import { AuroraSpinner } from '../UI/Primitives';

export const Navbar = () => {
  const { 
    tenant, 
    environment, 
    setEnvironment, 
    user: platformUser, 
    isDeveloper,
    setIsAIAssistantOpen,
    isChatOpen,
    setIsChatOpen,
    isAppLauncherOpen,
    setIsAppLauncherOpen,
    isNotificationsOpen,
    setIsNotificationsOpen,
    isRecyclingBinOpen,
    setIsRecyclingBinOpen,
    isCalculatorDocked,
    setIsCalculatorDocked,
    isQuickCalculatorOpen,
    setIsQuickCalculatorOpen,
    setIsCalculatorLaunchModalOpen,
    setIsServiceDeskLaunchModalOpen,
    unreadCount = 0,
    runningTasks = []
  } = usePlatform();

  const isDevUser = isDeveloper || platformUser?.licenceType === 'Developer';
  const safeRunningTasks = isDevUser && Array.isArray(runningTasks) ? runningTasks : [];
  const safeUnreadCount = typeof unreadCount === 'number' ? unreadCount : 0;
  const { logout, user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { 
    presenceStatus, 
    setPresenceStatus, 
    setIsSettingsOpen, 
    setIsHandoverOpen, 
    drafts 
  } = useDigitalTwin();
  const {
    isQueueActive,
    isQueuePaused,
    toggleQueuePaused,
    activeVoiceCall,
    activeWrapUpSessionId
  } = useServiceDesk();
  const pendingDraftsCount = drafts.filter(d => d.status === 'PENDING').length;
  const location = useLocation();
  const navigate = useNavigate();
  let lastPlatformPath = localStorage.getItem('lastPlatformPath') || '/workspace';
  if (lastPlatformPath.includes('/settings')) {
    lastPlatformPath = '/workspace';
  }
  const isAurora = location.pathname.startsWith('/workspace/aurora-vibe');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showEnvMenu, setShowEnvMenu] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountModalInitialTab, setAccountModalInitialTab] = useState<string>('hr-overview');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const envMenuRef = useRef<HTMLDivElement>(null);

  const openAccountWithTab = (tab: string) => {
    setAccountModalInitialTab(tab);
    setShowUserMenu(false);
    setIsAccountModalOpen(true);
  };
  
  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
      if (envMenuRef.current && !envMenuRef.current.contains(event.target as Node)) {
        setShowEnvMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
      if (event.altKey && event.key.toLowerCase() === 'c') {
        event.preventDefault();
        if (isCalculatorDocked) {
          setIsCalculatorDocked(false);
        } else if (isQuickCalculatorOpen) {
          setIsQuickCalculatorOpen(false);
        } else {
          setIsCalculatorLaunchModalOpen(true);
        }
      }
      if (event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        setIsServiceDeskLaunchModalOpen(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCalculatorDocked, isQuickCalculatorOpen, setIsCalculatorDocked, setIsQuickCalculatorOpen, setIsCalculatorLaunchModalOpen, setIsServiceDeskLaunchModalOpen]);

  useEffect(() => {
    // Branding handled via style bindings below
  }, [tenant]);

  const isTenantBrandingEnabled = tenant?.branding?.useTenantBranding === true || 
                                  (tenant?.branding as any)?.useTenantBranding === 'true';
  
  // Get user details from Platform Context (Database) or fallback to Supabase metadata/email
  const platformName = platformUser?.firstName && platformUser?.lastName 
    ? `${platformUser.firstName} ${platformUser.lastName}`
    : (platformUser?.firstName || platformUser?.lastName);

  const displayName = platformName || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
  // Prioritize persistent DB avatar from platform context over Supabase metadata
  const avatarUrl = platformUser?.avatarUrl || user?.user_metadata?.avatar_url;

  const isAdminPath = location.pathname.startsWith('/admin');
  const isSuperAdminUser = platformUser?.isSuperAdmin || (platformUser as any)?.role === 'SUPER_ADMIN' || user?.user_metadata?.isSuperAdmin || user?.email === 'superadmin@aurora.com';

  return (
    <>
      <header className="h-[52px] border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between px-5 sticky top-0 z-50">
      <div className="flex items-center gap-4 flex-1">
        <div 
          className="flex items-center gap-2 cursor-pointer hover:opacity-85 transition-all"
          onClick={() => navigate(isAdminPath || isSuperAdminUser ? '/admin' : '/workspace')}
          title={isAdminPath || isSuperAdminUser ? "Super Admin Dashboard" : "Back to Workspace Home"}
        >
          <div 
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center shadow-lg overflow-hidden",
              !isTenantBrandingEnabled && "bg-gradient-to-br from-indigo-500 to-purple-600 shadow-indigo-500/20"
            )}
            style={isTenantBrandingEnabled && !tenant?.branding?.logoUrl ? { 
              backgroundColor: tenant?.branding?.primaryColor || '#2563eb',
              boxShadow: `0 10px 15px -3px ${tenant?.branding?.primaryColor}33`
            } : undefined}
          >
            {isTenantBrandingEnabled ? (
              tenant?.branding?.logoUrl ? (
                <img src={tenant.branding.logoUrl} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white font-bold text-sm uppercase">
                  {tenant?.name?.charAt(0) || 'A'}
                </span>
              )
            ) : (
              <Sparkles size={18} className="text-white" />
            )}
          </div>
          <span className="text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
            {isTenantBrandingEnabled ? (tenant?.name || 'Organization') : 'Aurora'}
          </span>
        </div>
        {location.pathname.includes('/settings') && (
          <>
            <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 shrink-0 mx-2" />
            <div className="relative" ref={envMenuRef}>
              <button 
                onClick={() => setShowEnvMenu(!showEnvMenu)}
                className="group relative flex items-center gap-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/30 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 rounded-full pl-3 pr-2 py-1 transition-all duration-300 shadow-sm"
              >
                <div className="flex items-center gap-1.5 pointer-events-none">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mt-0.5">Env:</span>
                </div>
                <div className="flex items-center">
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 pr-4 transition-colors">
                    {environment}
                  </span>
                  <ChevronDown size={12} className={cn("absolute right-2 text-zinc-400 dark:text-zinc-500 group-hover:text-indigo-500 dark:group-hover:text-indigo-400 transition-all duration-200", showEnvMenu && "rotate-180")} />
                </div>
              </button>

              {/* Environment Dropdown Menu */}
              {showEnvMenu && (
                <div className="absolute left-0 top-full mt-2 w-48 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl shadow-black/10 dark:shadow-black/40 overflow-hidden py-1 z-[60] animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
                    <p className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">Select Environment</p>
                  </div>
                  <div className="p-1">
                    {(tenant?.environments || ['production']).map(env => (
                      <button
                        key={env}
                        onClick={() => {
                          setEnvironment(env as Environment);
                          setShowEnvMenu(false);
                        }}
                        className={cn(
                          "w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors",
                          environment === env 
                            ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" 
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-white/5"
                        )}
                      >
                        {env}
                        {environment === env && (
                          <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.5)]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="hidden md:flex flex-1 justify-center px-4">
        <button
          type="button"
          onClick={() => {
            setIsCommandPaletteOpen(true);
            setIsAppLauncherOpen(false);
            setIsChatOpen(false);
            setIsAIAssistantOpen(false);
            setIsNotificationsOpen(false);
            setIsRecyclingBinOpen(false);
          }}
          className="relative w-full max-w-md group cursor-pointer"
        >
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-hover:text-indigo-500 transition-colors" size={15} />
          <div className="w-full bg-zinc-100/80 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800 rounded-xl pl-9 pr-2.5 py-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 text-left flex items-center justify-between group-hover:border-indigo-500/40 dark:group-hover:border-indigo-500/40 group-hover:bg-white dark:group-hover:bg-zinc-900 transition-all shadow-2xs">
            <span>Search records, modules, or type a command...</span>
            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
              <kbd className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[10px] font-bold text-zinc-400">⌘</kbd>
              <kbd className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[10px] font-bold text-zinc-400">K</kbd>
            </div>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-2.5 flex-1 justify-end h-full">
        {/* Ambient Configurable Header Widgets */}
        <WidgetBar />

        {!isAdminPath && !isSuperAdminUser && (
          <button 
            onClick={() => {
              setIsAppLauncherOpen(!isAppLauncherOpen);
              if (!isAppLauncherOpen) {
                setIsChatOpen(false);
                setIsAIAssistantOpen(false);
                setIsNotificationsOpen(false);
                setIsRecyclingBinOpen(false);
              }
            }}
            className={cn(
              "p-2 transition-all duration-300 rounded-lg group",
              isAppLauncherOpen 
                ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-lg shadow-indigo-500/10" 
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            )}
            data-tooltip="App Launcher"
            data-tooltip-side="bottom"
          >
            <LayoutGrid size={20} />
          </button>
        )}

        <button 
          onClick={() => {
            setIsNotificationsOpen(!isNotificationsOpen);
            if (!isNotificationsOpen) {
              setIsChatOpen(false);
              setIsAIAssistantOpen(false);
              setIsAppLauncherOpen(false);
              setIsRecyclingBinOpen(false);
            }
          }}
          className={cn(
            "p-2 transition-all duration-300 rounded-lg relative flex items-center gap-1.5",
            isNotificationsOpen
              ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-lg shadow-indigo-500/10"
              : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          )}
          data-tooltip={safeRunningTasks.length > 0 ? `${safeRunningTasks.length} Scheduled Task(s) Running...` : "Notifications"}
          data-tooltip-side="bottom"
        >
          <div className="relative flex items-center justify-center">
            <Bell size={20} />
            {safeRunningTasks.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
              </span>
            )}
            {!isNotificationsOpen && safeUnreadCount > 0 && safeRunningTasks.length === 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 bg-indigo-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center border border-white dark:border-zinc-950">
                {safeUnreadCount > 9 ? '9+' : safeUnreadCount}
              </span>
            )}
          </div>
          {safeRunningTasks.length > 0 && (
            <span className="hidden md:flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">
              <AuroraSpinner size={10} className="text-amber-500 shrink-0" />
              <span>Task Running</span>
            </span>
          )}
        </button>
        {/* Divider */}
        <div className="self-stretch w-px bg-zinc-200 dark:bg-zinc-800 shrink-0" />

        <div className="flex items-center gap-3 relative shrink-0" ref={menuRef}>
          <button 
            onClick={() => setShowUserMenu(!showUserMenu)}
            className={cn(
              "flex items-center gap-2 p-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all relative",
              showUserMenu && "bg-zinc-100 dark:bg-zinc-800"
            )}
          >
            <div className="relative w-8 h-8 rounded-full bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/20 dark:border-indigo-500/30 flex items-center justify-center overflow-hidden">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <UserIcon size={16} className="text-indigo-600 dark:text-indigo-400" />
              )}
            </div>
            {/* Presence Badge Indicator */}
            <span className={cn(
              "absolute bottom-0 right-5 w-3 h-3 rounded-full border-2 border-white dark:border-zinc-950 flex items-center justify-center text-[8px]",
              presenceStatus === 'AVAILABLE' && "bg-emerald-500",
              presenceStatus === 'AWAY_TWIN' && "bg-amber-500 shadow-sm shadow-amber-500/50",
              presenceStatus === 'DND_INTERCEPT' && "bg-red-500",
              presenceStatus === 'NIGHT_SHIFT' && "bg-purple-600"
            )}>
              {presenceStatus === 'AWAY_TWIN' && <Sparkles size={7} className="text-white animate-pulse" />}
            </span>
            <ChevronDown size={14} className={cn("text-zinc-400 transition-transform duration-200", showUserMenu && "rotate-180")} />
          </button>

          {/* User Dropdown Menu */}
          {showUserMenu && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl shadow-black/10 dark:shadow-black/40 overflow-hidden py-1 z-[60] animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">{displayName}</p>
                  <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded uppercase tracking-tight shrink-0">
                    {platformUser?.position || platformUser?.role?.replace(/_/g, ' ') || 'User'}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">{user?.email}</p>
              </div>
              
              {/* Presence Status Selector (Teams Style) */}
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/20 dark:bg-zinc-950/20 space-y-0.5">
                <div className="px-3 py-1 flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase text-zinc-400 tracking-wider">Digital Twin</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setPresenceStatus(presenceStatus === 'OFFLINE' ? 'AVAILABLE' : 'OFFLINE');
                    }}
                    className={cn(
                      "text-[9px] font-bold px-2 py-0.5 rounded-full transition-all flex items-center gap-1",
                      presenceStatus !== 'OFFLINE'
                        ? "bg-indigo-500 text-white shadow-sm shadow-indigo-500/20"
                        : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500"
                    )}
                  >
                    {presenceStatus !== 'OFFLINE' ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>

                <button
                  onClick={() => { setPresenceStatus('AVAILABLE'); setShowUserMenu(false); }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                    presenceStatus === 'AVAILABLE' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold" : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Available
                  </div>
                  {presenceStatus === 'AVAILABLE' && <span className="text-[9px] font-bold">Active</span>}
                </button>
                <button
                  onClick={() => { setPresenceStatus('AWAY_TWIN'); setShowUserMenu(false); }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                    presenceStatus === 'AWAY_TWIN' ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold" : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 flex items-center justify-center text-white">
                      <Sparkles size={6} />
                    </span>
                    Away — Twin Active
                  </div>
                  {presenceStatus === 'AWAY_TWIN' && <span className="text-[9px] font-bold">Active</span>}
                </button>
                <button
                  onClick={() => { setPresenceStatus('NIGHT_SHIFT'); setShowUserMenu(false); }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                    presenceStatus === 'NIGHT_SHIFT' ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold" : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    Night Shift Mode
                  </div>
                  {presenceStatus === 'NIGHT_SHIFT' && <span className="text-[9px] font-bold">Active</span>}
                </button>
                <button
                  onClick={() => { setPresenceStatus('OFFLINE'); setShowUserMenu(false); }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
                    presenceStatus === 'OFFLINE' ? "bg-zinc-500/10 text-zinc-500 font-bold" : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-zinc-400" />
                    Twin Disabled (Off)
                  </div>
                  {presenceStatus === 'OFFLINE' && <span className="text-[9px] font-bold">Off</span>}
                </button>

                {/* Unified Service Desk Queue Readiness Toggle */}
                <div className="pt-1 mt-1 border-t border-zinc-100 dark:border-zinc-800/80 px-2 pb-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleQueuePaused();
                    }}
                    className={cn(
                      "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors",
                      activeVoiceCall
                        ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300"
                        : activeWrapUpSessionId
                        ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                        : isQueueActive
                        ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-300"
                        : "bg-zinc-100/80 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          activeVoiceCall
                            ? "bg-indigo-600 animate-ping"
                            : activeWrapUpSessionId
                            ? "bg-amber-500"
                            : isQueueActive
                            ? "bg-emerald-500"
                            : "bg-zinc-400"
                        )}
                      />
                      {activeVoiceCall
                        ? "Service Desk: On Call"
                        : activeWrapUpSessionId
                        ? "Service Desk: Wrapping Up"
                        : isQueueActive
                        ? "Service Desk Queue: Active"
                        : "Service Desk Queue: Paused"}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider opacity-75">
                      {isQueuePaused || presenceStatus !== 'AVAILABLE' ? 'Resume' : 'Pause'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Digital Twin Studio & Handover Links */}
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800">
                <button 
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors group"
                  onClick={() => {
                    setShowUserMenu(false);
                    setIsSettingsOpen(true);
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-indigo-500 group-hover:rotate-12 transition-transform" />
                    Aurora Twin Studio
                  </div>
                  <span className="text-[9px] bg-indigo-500/10 text-indigo-500 px-1.5 py-0.5 rounded font-extrabold uppercase">
                    Config
                  </span>
                </button>

                <button 
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-lg transition-colors group"
                  onClick={() => {
                    setShowUserMenu(false);
                    setIsHandoverOpen(true);
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Sun size={14} className="text-amber-500" />
                    Morning Handover Digest
                  </div>
                  {pendingDraftsCount > 0 && (
                    <span className="text-[10px] bg-amber-500 text-white px-1.5 py-0.2 rounded-full font-bold">
                      {pendingDraftsCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Workforce & HR Hub */}
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800">
                <button
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors group"
                  onClick={() => openAccountWithTab('hr-overview')}
                >
                  <div className="flex items-center gap-2">
                    <Briefcase size={14} className="text-indigo-500 group-hover:scale-110 transition-transform" />
                    My Workplace & HR Hub
                  </div>
                  <span className="text-[9px] bg-indigo-500/10 text-indigo-500 px-1.5 py-0.5 rounded font-extrabold uppercase">
                    Hub
                  </span>
                </button>

                {/* Quick Action Chips */}
                <div className="grid grid-cols-3 gap-1 px-1 pt-1 pb-1">
                  <button
                    onClick={() => openAccountWithTab('hr-leave')}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[10px] font-medium transition-colors border border-zinc-200/60 dark:border-zinc-700/60"
                  >
                    <Plane size={12} className="mb-0.5 text-indigo-500" />
                    Leave
                  </button>
                  <button
                    onClick={() => openAccountWithTab('hr-timesheet')}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 hover:bg-purple-50 dark:hover:bg-purple-950/30 text-zinc-600 dark:text-zinc-300 hover:text-purple-600 dark:hover:text-purple-400 text-[10px] font-medium transition-colors border border-zinc-200/60 dark:border-zinc-700/60"
                  >
                    <Clock size={12} className="mb-0.5 text-purple-500" />
                    Hours
                  </button>
                  <button
                    onClick={() => openAccountWithTab('hr-requests')}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-zinc-600 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 text-[10px] font-medium transition-colors border border-zinc-200/60 dark:border-zinc-700/60"
                  >
                    <FileText size={12} className="mb-0.5 text-emerald-500" />
                    Claims
                  </button>
                </div>
              </div>

              <div className="p-1">
                <button 
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-white/5 rounded-lg transition-colors group"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTheme();
                  }}
                >
                  <div className="flex items-center gap-2">
                    {theme === 'light' ? (
                      <Sun size={14} className="text-zinc-400 group-hover:text-indigo-500 transition-colors" />
                    ) : (
                      <Moon size={14} className="text-zinc-400 group-hover:text-indigo-500 transition-colors" />
                    )}
                    Appearance
                  </div>
                  <span className="text-[10px] uppercase font-bold text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                    {theme}
                  </span>
                </button>
                <LicenseGate>
                  <button 
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-white/5 rounded-lg transition-colors group"
                    onClick={() => openAccountWithTab('profile')}
                  >
                    <SettingsIcon size={14} className="text-zinc-400 group-hover:text-indigo-500 transition-colors" />
                    Account Settings
                  </button>
                </LicenseGate>
              </div>

              <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-1" />

              <div className="p-1">
                <button 
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors group"
                >
                  <LogOut size={14} className="text-red-500 group-hover:scale-110 transition-transform" />
                  Log Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>

      {/* Digital Twin Modals & Account Modal */}
      <DigitalTwinSettingsModal />
      <MorningHandoverModal />
      <AccountModal 
        isOpen={isAccountModalOpen} 
        onClose={() => setIsAccountModalOpen(false)} 
        initialTab={accountModalInitialTab as any}
      />
      <WorkspaceCommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
      />
      <QuickCalculatorModal
        isOpen={isQuickCalculatorOpen}
        onClose={() => setIsQuickCalculatorOpen(false)}
      />
    </>
  );
};
