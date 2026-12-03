import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  Save, 
  Volume2, 
  Radio, 
  CheckCircle2, 
  Info, 
  AlertTriangle, 
  XCircle, 
  Clock, 
  Layers, 
  Sparkles, 
  Check, 
  Music, 
  Sliders,
  Play,
  VolumeX,
  Palette,
  Timer,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import { cn } from '../../lib/utils';
import { ToastPosition, ToastStylePreset, ToastNotificationConfig, SoundNotificationConfig, ChimeSoundId } from '../../types/platform';
import { CHIME_LIBRARY, playChimeSound } from '../../lib/audioNotification';

const TOAST_STYLE_PRESETS: {
  id: ToastStylePreset;
  name: string;
  badge: string;
  description: string;
}[] = [
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    badge: 'Default',
    description: 'Frosted glass with an ambient radial glow, squircle icon badge, and hover-reveal dismiss.',
  },
  {
    id: 'minimal-pill',
    name: 'Minimal Pill',
    badge: 'Compact',
    description: 'Ultra-clean monochrome capsules that hug single-line alerts and expand smoothly for rich content.',
  },
  {
    id: 'soft-tint',
    name: 'Soft Tinted',
    badge: 'Friendly',
    description: 'Delicate semantic color washes with rounded surfaces and circular status icons.',
  },
  {
    id: 'editorial-sharp',
    name: 'Editorial Sharp',
    badge: 'Classic',
    description: 'Crisp 0px architectural geometry with Aurora’s signature left accent bar.',
  },
];

const POSITION_OPTIONS: { id: ToastPosition; label: string; quadrant: string }[] = [
  { id: 'top-left', label: 'Top Left', quadrant: 'top-left' },
  { id: 'top-center', label: 'Top Center', quadrant: 'top-center' },
  { id: 'top-right', label: 'Top Right', quadrant: 'top-right' },
  { id: 'bottom-left', label: 'Bottom Left', quadrant: 'bottom-left' },
  { id: 'bottom-center', label: 'Bottom Center', quadrant: 'bottom-center' },
  { id: 'bottom-right', label: 'Bottom Right', quadrant: 'bottom-right' },
];

export const NotificationSettingsPage = () => {
  const { tenant, updateTenant } = usePlatform();
  const [activeTab, setActiveTab] = useState('toasts');
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [playingChimeId, setPlayingChimeId] = useState<string | null>(null);

  // Toast settings state
  const [toastConfig, setToastConfig] = useState<ToastNotificationConfig>({
    position: 'bottom-left',
    duration: 4000,
    closeButton: true,
    expand: false,
    style: 'aurora-glass',
    showProgressBar: true,
  });

  // Sound settings state
  const [soundConfig, setSoundConfig] = useState<SoundNotificationConfig>({
    enabled: true,
    volume: 0.22,
    defaultChime: 'aurora',
    toastChime: 'aurora',
  });

  const subNavItems: SettingsSubNavItem[] = [
    { 
      id: 'toasts', 
      label: 'Toast Notifications', 
      icon: Bell, 
      description: 'Positioning & toast behavior' 
    },
    { 
      id: 'sounds', 
      label: 'Sound & Chimes', 
      icon: Volume2, 
      description: '10-tone library & volume' 
    },
    { 
      id: 'channels', 
      label: 'Channels & Broadcasts', 
      icon: Radio, 
      description: 'In-app and external alerts' 
    },
  ];

  // Initialize from tenant configuration
  useEffect(() => {
    if (tenant && !initialized) {
      const existingNotifs = tenant.workspaceSettings?.notifications;
      const existingBrandingPos = tenant.branding?.toastPosition;

      if (existingNotifs?.toasts || existingBrandingPos) {
        setToastConfig({
          position: existingNotifs?.toasts?.position || existingBrandingPos || 'bottom-left',
          duration: existingNotifs?.toasts?.duration ?? 4000,
          closeButton: existingNotifs?.toasts?.closeButton ?? true,
          expand: existingNotifs?.toasts?.expand ?? false,
          style: existingNotifs?.toasts?.style || 'aurora-glass',
          showProgressBar: existingNotifs?.toasts?.showProgressBar ?? true,
        });
      }

      if (existingNotifs?.sounds) {
        setSoundConfig({
          enabled: existingNotifs.sounds.enabled ?? true,
          volume: existingNotifs.sounds.volume ?? 0.22,
          defaultChime: existingNotifs.sounds.defaultChime || 'aurora',
          toastChime: existingNotifs.sounds.toastChime || 'aurora',
        });
      }

      setInitialized(true);
    }
  }, [tenant, initialized]);

  // Live-preview selected toast style & progress bar before saving, and restore on unmount
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.toastStyle = toastConfig.style || 'aurora-glass';
    root.dataset.toastProgress = String(toastConfig.showProgressBar ?? true);
    root.style.setProperty('--aurora-toast-duration', `${toastConfig.duration || 4000}ms`);

    return () => {
      const saved = tenant?.workspaceSettings?.notifications?.toasts;
      root.dataset.toastStyle = saved?.style || 'aurora-glass';
      root.dataset.toastProgress = String(saved?.showProgressBar ?? true);
      root.style.setProperty('--aurora-toast-duration', `${saved?.duration ?? 4000}ms`);
    };
  }, [toastConfig.style, toastConfig.showProgressBar, toastConfig.duration, tenant]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateTenant({
        workspaceSettings: {
          ...tenant?.workspaceSettings,
          notifications: {
            toasts: toastConfig,
            sounds: soundConfig,
          }
        },
        branding: {
          ...tenant?.branding,
          toastPosition: toastConfig.position,
        }
      });
      toast.success('Notification settings saved successfully', {
        position: toastConfig.position,
        duration: toastConfig.duration || 4000,
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update notification settings');
    } finally {
      setSaving(false);
    }
  };

  const handlePlayChime = (chimeId: ChimeSoundId) => {
    setPlayingChimeId(chimeId);
    playChimeSound(chimeId, soundConfig.volume ?? 0.22);
    setTimeout(() => {
      setPlayingChimeId(null);
    }, 800);
  };

  const triggerSampleToast = (type: 'success' | 'info' | 'warning' | 'error' | 'compact', overrideStyle?: ToastStylePreset) => {
    const activeStyle = overrideStyle || toastConfig.style || 'aurora-glass';
    const presetMeta = TOAST_STYLE_PRESETS.find(p => p.id === activeStyle);
    const positionLabel = POSITION_OPTIONS.find(p => p.id === toastConfig.position)?.label || 'Bottom Left';

    // Ensure DOM reflects style immediately when previewing directly from a preset card
    document.documentElement.dataset.toastStyle = activeStyle;
    document.documentElement.dataset.toastProgress = String(toastConfig.showProgressBar ?? true);
    document.documentElement.style.setProperty('--aurora-toast-duration', `${toastConfig.duration || 4000}ms`);
    
    // Play selected toast chime if sound enabled
    if (soundConfig.enabled) {
      playChimeSound(soundConfig.defaultChime || 'aurora', soundConfig.volume ?? 0.22);
    }

    const toastOptions = {
      description: `${presetMeta?.name || 'Aurora Glass'} • ${positionLabel} (${toastConfig.duration || 4000}ms)`,
      position: toastConfig.position,
      duration: toastConfig.duration || 4000,
    };

    switch (type) {
      case 'compact':
        toast.success('Copied to clipboard', {
          position: toastConfig.position,
          duration: toastConfig.duration || 4000,
        });
        break;
      case 'success':
        toast.success(`Success Toast Triggered`, toastOptions);
        break;
      case 'info':
        toast.info(`System Information Alert`, {
          ...toastOptions,
          description: `Previewing ${presetMeta?.name || 'Aurora Glass'} at ${positionLabel}`,
        });
        break;
      case 'warning':
        toast.warning(`Workspace Notice`, {
          ...toastOptions,
          description: `Check your workspace preferences and quota limits.`,
        });
        break;
      case 'error':
        toast.error(`Action Failed Sample`, {
          ...toastOptions,
          description: `This demonstrates an error alert at ${positionLabel}.`,
        });
        break;
    }
  };

  return (
    <SettingsSubNavLayout
      title="Notification Settings"
      description="Configure toast alert positioning, sound chimes, display durations, and workspace notification behavior."
      icon={Bell}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={CONFIGURE_PRIMARY_BTN}
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      }
    >
      <div className="w-full space-y-6">
        <AnimatePresence mode="wait">
          {/* TAB 1: TOAST NOTIFICATIONS */}
          {activeTab === 'toasts' && (
            <motion.div
              key="toasts-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Toast Style Presets */}
              <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Palette size={16} />}
                  tone="indigo"
                  title="Toast style preset"
                  description="Choose the visual aesthetic for system notifications. Click any preset to preview it live."
                  actions={
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 shrink-0">
                      {TOAST_STYLE_PRESETS.find(p => p.id === (toastConfig.style || 'aurora-glass'))?.name}
                    </span>
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {TOAST_STYLE_PRESETS.map((preset) => {
                    const isSelected = (toastConfig.style || 'aurora-glass') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, style: preset.id }));
                          triggerSampleToast('success', preset.id);
                        }}
                        className={cn(
                          'text-left p-3.5 rounded-lg border transition-colors cursor-pointer flex flex-col justify-start gap-3 min-w-0',
                          isSelected
                            ? 'bg-indigo-50/60 dark:bg-indigo-500/10 border-indigo-500 dark:border-indigo-500/80 ring-1 ring-indigo-500/20'
                            : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        {/* Mini Visual Preview Mockup */}
                        <div className="w-full p-2.5 rounded-lg bg-zinc-100/90 dark:bg-zinc-950/80 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center min-h-[68px]">
                          {preset.id === 'aurora-glass' && (
                            <div
                              style={{ backgroundImage: 'radial-gradient(circle at 18px 18px, rgba(16,185,129,0.22) 0%, transparent 60%)' }}
                              className="relative w-full max-w-[230px] rounded-xl bg-white/90 dark:bg-[#0f1118]/90 border border-zinc-200/90 dark:border-white/12 px-3 py-2.5 shadow-xs flex items-center gap-2.5 overflow-hidden"
                            >
                              <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                <CheckCircle2 size={13} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">Changes saved</div>
                                <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400 truncate">Synced to workspace</div>
                              </div>
                              <div className="absolute left-0 bottom-0 h-[2px] bg-emerald-500/80 w-2/3" />
                            </div>
                          )}

                          {preset.id === 'minimal-pill' && (
                            <div className="rounded-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-white/15 px-3.5 py-2 shadow-xs flex items-center gap-2">
                              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                Copied to clipboard
                              </span>
                            </div>
                          )}

                          {preset.id === 'soft-tint' && (
                            <div className="relative w-full max-w-[230px] rounded-xl bg-emerald-50/95 dark:bg-[#06261d]/95 border border-emerald-300/70 dark:border-emerald-500/35 px-3 py-2.5 shadow-xs flex items-center gap-2.5 overflow-hidden">
                              <div className="w-6 h-6 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                <CheckCircle2 size={13} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">Workspace ready</div>
                                <div className="text-[9.5px] text-zinc-600 dark:text-zinc-300 truncate">All modules online</div>
                              </div>
                            </div>
                          )}

                          {preset.id === 'editorial-sharp' && (
                            <div className="relative w-full max-w-[230px] rounded-none bg-white dark:bg-[#0b0d13] border border-zinc-200 dark:border-white/12 pl-3.5 pr-3 py-2.5 shadow-xs flex items-center gap-2.5 overflow-hidden">
                              <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-emerald-500" />
                              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">Deployment complete</div>
                                <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">Build #482 live</div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{preset.name}</span>
                              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25 rounded-full shrink-0">
                                {preset.badge}
                              </span>
                            </div>
                            <div
                              className={cn(
                                'w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-zinc-300 dark:border-zinc-600'
                              )}
                            >
                              {isSelected && <Check size={10} className="stroke-[3]" />}
                            </div>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {preset.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toast Position Selector */}
              <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Sliders size={16} />}
                  tone="blue"
                  title="Toast screen placement"
                  description="Select the default screen quadrant where system toasts and action notifications will pop up."
                  actions={
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700/80 shrink-0">
                      {POSITION_OPTIONS.find(p => p.id === toastConfig.position)?.label}
                    </span>
                  }
                />

                {/* Visual Viewport Wireframe */}
                <div className="p-4 sm:p-5 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                  <div className="flex items-center justify-between mb-3.5 pb-3 border-b border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400/90" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
                      <span className="ml-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">Aurora viewport preview</span>
                    </span>
                    <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      Active: {POSITION_OPTIONS.find(p => p.id === toastConfig.position)?.label}
                    </span>
                  </div>

                  {/* 3x2 Grid for 6 positions */}
                  <div className="grid grid-cols-3 gap-2.5 min-h-[168px] p-3 bg-white dark:bg-zinc-900 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700/80">
                    {POSITION_OPTIONS.map((pos) => {
                      const isSelected = toastConfig.position === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, position: pos.id }))}
                          className={cn(
                            'flex flex-col items-center justify-center p-3 rounded-lg border transition-colors text-xs font-medium cursor-pointer',
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-zinc-50 dark:bg-zinc-950/60 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10'
                          )}
                        >
                          <div className="flex items-center gap-1.5">
                            {isSelected && <Check size={13} className="stroke-[3]" />}
                            <span>{pos.label}</span>
                          </div>
                          <span className={cn('text-[11px] mt-0.5', isSelected ? 'text-indigo-100' : 'text-zinc-400 dark:text-zinc-500')}>
                            {pos.id === 'bottom-left' ? 'Default' : pos.quadrant}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Live Preview Controls */}
                <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      Test active positioning
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">Triggers an instant sample notification</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => triggerSampleToast('success')}
                      className={cn(
                        CONFIGURE_SECONDARY_BTN,
                        'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-200 dark:hover:border-emerald-500/30'
                      )}
                    >
                      <CheckCircle2 size={14} />
                      Test success
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSampleToast('info')}
                      className={cn(
                        CONFIGURE_SECONDARY_BTN,
                        'text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:border-blue-200 dark:hover:border-blue-500/30'
                      )}
                    >
                      <Info size={14} />
                      Test info
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSampleToast('warning')}
                      className={cn(
                        CONFIGURE_SECONDARY_BTN,
                        'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:border-amber-200 dark:hover:border-amber-500/30'
                      )}
                    >
                      <AlertTriangle size={14} />
                      Test warning
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSampleToast('error')}
                      className={cn(
                        CONFIGURE_SECONDARY_BTN,
                        'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:border-rose-200 dark:hover:border-rose-500/30'
                      )}
                    >
                      <XCircle size={14} />
                      Test error
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSampleToast('compact')}
                      className={cn(
                        CONFIGURE_SECONDARY_BTN,
                        'text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:border-indigo-200 dark:hover:border-indigo-500/30'
                      )}
                    >
                      <Sparkles size={14} />
                      Test compact
                    </button>
                  </div>
                </div>
              </div>

              {/* Behavior & Display Duration */}
              <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Clock size={16} />}
                  tone="violet"
                  title="Toast duration and behavior"
                  description="Fine-tune how long alerts stay visible and how multiple toasts stack."
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Duration Selector */}
                  <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        Auto-dismiss duration
                      </label>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {toastConfig.duration || 4000}ms
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: '2.5s', value: 2500 },
                        { label: '4.0s (Std)', value: 4000 },
                        { label: '6.0s', value: 6000 },
                        { label: '8.0s', value: 8000 },
                      ].map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, duration: item.value }))}
                          className={cn(
                            'h-8 px-2 rounded-lg border text-xs font-medium tabular-nums transition-colors cursor-pointer',
                            (toastConfig.duration || 4000) === item.value
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-700 dark:text-indigo-300 font-semibold'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          )}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Close Button Toggle */}
                  <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">Show dismiss button</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Renders a small close icon on all toast popups.</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(toastConfig.closeButton)}
                      aria-label="Show dismiss button"
                      onClick={() => setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, closeButton: !prev.closeButton }))}
                      className={cn(
                        'h-6 w-11 rounded-full relative cursor-pointer transition-colors shrink-0',
                        toastConfig.closeButton ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all',
                          toastConfig.closeButton ? 'right-1' : 'left-1'
                        )}
                      />
                    </button>
                  </div>
                </div>

                {/* Stacking / Expansion Toggle */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Layers size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <p className="text-sm font-semibold text-zinc-900 dark:text-white">Expand multi-toasts</p>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Expand multiple simultaneous toasts into a full visible list rather than stacking.</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(toastConfig.expand)}
                      aria-label="Expand multi-toasts"
                      onClick={() => setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, expand: !prev.expand }))}
                      className={cn(
                        'h-6 w-11 rounded-full relative cursor-pointer transition-colors shrink-0',
                        toastConfig.expand ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all',
                          toastConfig.expand ? 'right-1' : 'left-1'
                        )}
                      />
                    </button>
                  </div>

                  {/* Countdown Progress Bar Toggle */}
                  <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Timer size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <p className="text-sm font-semibold text-zinc-900 dark:text-white">Countdown progress bar</p>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Shows a subtle hairline timer along the bottom edge that pauses on hover.</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(toastConfig.showProgressBar ?? true)}
                      aria-label="Countdown progress bar"
                      onClick={() => setToastConfig((prev: ToastNotificationConfig) => ({ ...prev, showProgressBar: !(prev.showProgressBar ?? true) }))}
                      className={cn(
                        'h-6 w-11 rounded-full relative cursor-pointer transition-colors shrink-0',
                        (toastConfig.showProgressBar ?? true) ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all',
                          (toastConfig.showProgressBar ?? true) ? 'right-1' : 'left-1'
                        )}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: SOUND & CHIMES */}
          {activeTab === 'sounds' && (
            <motion.div
              key="sounds-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Audio Controls Master Card */}
              <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Music size={16} />}
                  tone="emerald"
                  title="System audio cues and master volume"
                  description="Procedurally synthesized Web Audio chimes for incoming mail, chat messages, and background task completions."
                />

                {/* Audio Master Toggle */}
                <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Enable audio notifications</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
                      Plays subtle harmonic chimes when important system events, emails, or chat updates arrive.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(soundConfig.enabled)}
                    aria-label="Enable audio notifications"
                    onClick={() => setSoundConfig((prev: SoundNotificationConfig) => ({ ...prev, enabled: !prev.enabled }))}
                    className={cn(
                      'h-6 w-11 rounded-full relative cursor-pointer transition-colors shrink-0',
                      soundConfig.enabled ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all',
                        soundConfig.enabled ? 'right-1' : 'left-1'
                      )}
                    />
                  </button>
                </div>

                {/* Volume Slider */}
                <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {soundConfig.volume && soundConfig.volume > 0.4 ? (
                        <Volume2 size={15} className="text-indigo-600 dark:text-indigo-400" />
                      ) : soundConfig.volume && soundConfig.volume > 0.05 ? (
                        <Volume2 size={15} className="text-zinc-500 dark:text-zinc-400" />
                      ) : (
                        <VolumeX size={15} className="text-zinc-500 dark:text-zinc-400" />
                      )}
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        Chime master volume{' '}
                        <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">
                          ({Math.round((soundConfig.volume ?? 0.22) * 100)}%)
                        </span>
                      </label>
                    </div>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">Synthesized Web Audio API</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="0.8"
                    step="0.01"
                    value={soundConfig.volume ?? 0.22}
                    onChange={(e) => setSoundConfig((prev: SoundNotificationConfig) => ({ ...prev, volume: parseFloat(e.target.value) }))}
                    className="w-full accent-indigo-600 cursor-pointer h-2 bg-zinc-200 dark:bg-zinc-800 rounded-lg"
                  />
                </div>
              </div>

              {/* 10-Chime Sound Library Grid */}
              <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Sparkles size={16} />}
                  tone="indigo"
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Chime tone library</span>
                      <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 tabular-nums">
                        ({CHIME_LIBRARY.length} synthesized tones)
                      </span>
                    </span>
                  }
                  description="Choose the default acoustic tone for workspace notifications, email alerts, and system chimes."
                  actions={
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 shrink-0">
                      Selected: {CHIME_LIBRARY.find(c => c.id === (soundConfig.defaultChime || 'aurora'))?.name}
                    </span>
                  }
                />

                {/* 2-Column Chime Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {CHIME_LIBRARY.map((chime) => {
                    const isSelected = (soundConfig.defaultChime || 'aurora') === chime.id;
                    const isPlaying = playingChimeId === chime.id;

                    return (
                      <div
                        key={chime.id}
                        className={cn(
                          'p-4 rounded-lg border transition-colors flex flex-col justify-between gap-3',
                          isSelected
                            ? 'bg-indigo-50/60 dark:bg-indigo-500/10 border-indigo-500 dark:border-indigo-500/80 ring-1 ring-indigo-500/20'
                            : 'bg-zinc-50/60 dark:bg-zinc-950/40 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                {chime.name}
                              </h4>
                              {chime.badge && (
                                <span className="px-2 py-0.5 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/25 rounded-full">
                                  {chime.badge}
                                </span>
                              )}
                            </div>
                            <span className="inline-block text-xs text-zinc-500 dark:text-zinc-400">
                              {chime.category}
                            </span>
                          </div>

                          {/* Listen Preview Button */}
                          <button
                            type="button"
                            onClick={() => handlePlayChime(chime.id)}
                            className={cn(
                              'w-8 h-8 rounded-full border transition-colors cursor-pointer flex items-center justify-center shrink-0',
                              isPlaying
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-500/30'
                            )}
                            title="Play sample tone"
                            aria-label={`Play ${chime.name} sample tone`}
                          >
                            <Play size={13} className={isPlaying ? 'fill-current' : ''} />
                          </button>
                        </div>

                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {chime.description}
                        </p>

                        <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSoundConfig((prev: SoundNotificationConfig) => ({ ...prev, defaultChime: chime.id }));
                              handlePlayChime(chime.id);
                            }}
                            className={cn(
                              'flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors',
                              isSelected
                                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                            )}
                          >
                            <div
                              className={cn(
                                'w-4 h-4 rounded-full border flex items-center justify-center',
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-zinc-300 dark:border-zinc-600'
                              )}
                            >
                              {isSelected && <Check size={10} className="stroke-[3]" />}
                            </div>
                            <span>{isSelected ? 'Default tone active' : 'Set as default'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePlayChime(chime.id)}
                            className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5 text-[11px]')}
                          >
                            Listen preview →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: CHANNELS & BROADCASTS */}
          {activeTab === 'channels' && (
            <motion.div
              key="channels-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className={cn(CONFIGURE_CARD, 'p-8 sm:p-10 border-dashed flex flex-col items-center justify-center text-center space-y-4')}>
                <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Radio size={20} />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    External notification channels and webhooks
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Configure webhooks, SMS alerts, Slack/Discord dispatchers, and automated email summary digests across your organisation.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-medium">
                  <Sparkles size={13} />
                  Ready for extension
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </SettingsSubNavLayout>
  );
};
