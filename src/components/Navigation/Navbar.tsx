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
  ChevronDown,
  Check,
  MessageSquare,
  LayoutGrid,
  Trash2,
  ShieldCheck,
  StickyNote,
  Calculator,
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
  const [showPresencePicker, setShowPresencePicker] = useState(false);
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
        setShowPresencePicker(false);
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
            onClick={() => {
              setShowUserMenu((prev) => {
                if (prev) setShowPresencePicker(false);
                return !prev;
              });
            }}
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

          {/* User Dropdown Menu (Google Account Style) */}
          {showUserMenu && (() => {
            const presenceOptions = [
              { id: 'AVAILABLE' as const, label: 'Available', dot: 'bg-emerald-500' },
              { id: 'AWAY_TWIN' as const, label: 'Away — Twin Active', dot: 'bg-amber-500' },
              { id: 'NIGHT_SHIFT' as const, label: 'Night Shift', dot: 'bg-purple-500' },
              { id: 'OFFLINE' as const, label: 'Twin Off', dot: 'bg-zinc-400' },
            ];
            const currentPresence = presenceOptions.find((p) => p.id === presenceStatus) || presenceOptions[0];
            const roleLabel = (platformUser?.position || platformUser?.role?.replace(/_/g, ' ') || '')
              .toLowerCase()
              .replace(/\b\w/g, (c) => c.toUpperCase());
            const queueReady = isQueueActive && !isQueuePaused && presenceStatus === 'AVAILABLE';

            return (
              <div className="absolute right-0 top-full mt-2 w-72 bg-[#f8f9fa] dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl shadow-xl shadow-black/10 dark:shadow-black/40 p-2 space-y-1.5 z-[60] animate-in fade-in slide-in-from-top-2 duration-150">
                {/* Identity Card */}
                <div className="bg-white dark:bg-zinc-950/60 rounded-xl px-3.5 py-3 border border-zinc-200/60 dark:border-zinc-800/80">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={displayName} className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon size={18} className="text-zinc-500 dark:text-zinc-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate leading-tight">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {user?.email}
                      </p>
                      {roleLabel && (
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate">
                          {roleLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  <LicenseGate>
                    <button
                      type="button"
                      onClick={() => openAccountWithTab('profile')}
                      className="mt-3 w-full py-1.5 px-3 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 transition-colors"
                    >
                      Manage account
                    </button>
                  </LicenseGate>
                </div>

                {/* Status & Queue Card */}
                <div className="bg-white dark:bg-zinc-950/60 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {/* Collapsible Presence Picker */}
                  <div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowPresencePicker((prev) => !prev);
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", currentPresence.dot)} />
                        {currentPresence.label}
                      </span>
                      <ChevronDown
                        size={14}
                        className={cn(
                          "text-zinc-400 transition-transform duration-150",
                          showPresencePicker && "rotate-180"
                        )}
                      />
                    </button>

                    {showPresencePicker && (
                      <div className="px-1.5 pb-1.5 pt-0.5 space-y-0.5 bg-zinc-50/70 dark:bg-zinc-900/50 border-t border-zinc-100 dark:border-zinc-800/80">
                        {presenceOptions.map((option) => {
                          const isSelected = presenceStatus === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPresenceStatus(option.id);
                                setShowPresencePicker(false);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors",
                                isSelected
                                  ? "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium"
                                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/5 hover:text-zinc-900 dark:hover:text-zinc-100"
                              )}
                            >
                              <span className="flex items-center gap-2.5">
                                <span className={cn("w-2 h-2 rounded-full shrink-0", option.dot)} />
                                {option.label}
                              </span>
                              {isSelected && <Check size={13} className="text-zinc-600 dark:text-zinc-300" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Service Desk Queue Readiness */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleQueuePaused();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <span className="font-medium">
                      {activeVoiceCall
                        ? "Service Desk · On call"
                        : activeWrapUpSessionId
                        ? "Service Desk · Wrapping up"
                        : "Service Desk Queue"}
                    </span>
                    {activeVoiceCall || activeWrapUpSessionId ? (
                      <span className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            activeVoiceCall ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                          )}
                        />
                        {activeVoiceCall ? "Live" : "Wrap-up"}
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "w-8 h-[18px] rounded-full p-0.5 transition-colors flex items-center shrink-0",
                          queueReady
                            ? "bg-indigo-600 justify-end"
                            : "bg-zinc-200 dark:bg-zinc-700 justify-start"
                        )}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                      </span>
                    )}
                  </button>
                </div>

                {/* Workspace Links Card */}
                <div className="bg-white dark:bg-zinc-950/60 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 p-1">
                  <button
                    type="button"
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-white/5 rounded-lg transition-colors"
                    onClick={() => {
                      setShowUserMenu(false);
                      setIsSettingsOpen(true);
                    }}
                  >
                    <Sparkles size={15} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
                    Twin Studio
                  </button>

                  <button
                    type="button"
                    className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-white/5 rounded-lg transition-colors"
                    onClick={() => {
                      setShowUserMenu(false);
                      setIsHandoverOpen(true);
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <Sun size={15} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
                      Morning Handover
                    </span>
                    {pendingDraftsCount > 0 && (
                      <span className="text-[10px] font-semibold bg-indigo-600 text-white px-1.5 py-0.5 rounded-full leading-none">
                        {pendingDraftsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-white/5 rounded-lg transition-colors"
                    onClick={() => openAccountWithTab('hr-overview')}
                  >
                    <Briefcase size={15} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
                    Workplace & HR
                  </button>
                </div>

                {/* Quiet Footer Bar */}
                <div className="flex items-center justify-between pt-0.5 px-1">
                  <div
                    className="inline-flex items-center bg-zinc-200/70 dark:bg-zinc-800 p-0.5 rounded-full"
                    role="group"
                    aria-label="Appearance"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (theme !== 'light') toggleTheme();
                      }}
                      className={cn(
                        "p-1.5 rounded-full transition-colors",
                        theme === 'light'
                          ? "bg-white text-zinc-800 shadow-sm"
                          : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title="Light mode"
                    >
                      <Sun size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (theme !== 'dark') toggleTheme();
                      }}
                      className={cn(
                        "p-1.5 rounded-full transition-colors",
                        theme === 'dark'
                          ? "bg-zinc-700 text-zinc-100 shadow-sm"
                          : "text-zinc-500 hover:text-zinc-700"
                      )}
                      title="Dark mode"
                    >
                      <Moon size={12} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      logout();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors"
                  >
                    <LogOut size={13} className="text-zinc-500 dark:text-zinc-400" />
                    Sign out
                  </button>
                </div>
              </div>
            );
          })()}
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
