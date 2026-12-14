import React, { useState, useRef, useEffect } from 'react';
import {
  History,
  Rocket,
  ChevronDown,
  Tag,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { StudioLifecycleController } from '../../../hooks/useStudioLifecycle';
import { StudioArtifactVersionRecord } from '../../../types/studioLifecycle';
import { StudioVersionHistoryDrawer } from './StudioVersionHistoryDrawer';
import { StudioDeployModal } from './StudioDeployModal';

export interface StudioLifecyclePillProps {
  lifecycle: StudioLifecycleController<any>;
  onOpenHistory: () => void;
}

export const StudioLifecycleStatusPill: React.FC<StudioLifecyclePillProps> = ({
  lifecycle,
  onOpenHistory,
}) => {
  const { status, liveVersion, scheduledDeployment } = lifecycle;

  const badgeConfig =
    status === 'scheduled'
      ? {
          label: `Scheduled ${scheduledDeployment?.versionTag || ''}`.trim(),
          className:
            'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30',
          icon: CalendarClock,
        }
      : status === 'live'
        ? {
            label: `${liveVersion?.versionTag || 'v1'} Live`,
            className:
              'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
            icon: CheckCircle2,
          }
        : status === 'unpublished_changes'
          ? {
              label: `${liveVersion?.versionTag || 'v1'} Live · Draft`,
              className:
                'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
              icon: Sparkles,
            }
          : {
              label: lifecycle.latestVersion ? `Draft (${lifecycle.latestVersion.versionTag})` : 'Draft',
              className:
                'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700',
              icon: Tag,
            };

  const Icon = badgeConfig.icon;

  return (
    <button
      type="button"
      onClick={onOpenHistory}
      title="Open version history & deployment status"
      className={cn(
        'hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-opacity hover:opacity-85 cursor-pointer shrink-0',
        badgeConfig.className
      )}
    >
      <Icon size={11} />
      <span>{badgeConfig.label}</span>
    </button>
  );
};

export interface StudioLifecycleActionsProps {
  lifecycle: StudioLifecycleController<any>;
  isHistoryOpen: boolean;
  setIsHistoryOpen: (open: boolean) => void;
  isDeployOpen: boolean;
  setIsDeployOpen: (open: boolean) => void;
  deployTargetVersionId: string | null;
  setDeployTargetVersionId: (id: string | null) => void;
  renderCustomDiff?: (version: StudioArtifactVersionRecord) => React.ReactNode;
}

export const StudioLifecycleActions: React.FC<StudioLifecycleActionsProps> = ({
  lifecycle,
  isHistoryOpen,
  setIsHistoryOpen,
  isDeployOpen,
  setIsDeployOpen,
  deployTargetVersionId,
  setDeployTargetVersionId,
  renderCustomDiff,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const { config, readOnly, isBusy } = lifecycle;

  const handlePrimaryClick = async () => {
    if (readOnly) return;
    if (config.mode === 'version_only') {
      await lifecycle.createVersion();
      return;
    }
    if (config.mode === 'quick') {
      await lifecycle.quickPublish();
      return;
    }
    setDeployTargetVersionId(null);
    setIsDeployOpen(true);
  };

  return (
    <>
      <div className="inline-flex items-center gap-1 shrink-0">
        {/* Version History icon button */}
        <button
          type="button"
          onClick={() => setIsHistoryOpen(true)}
          title={`Version History (${lifecycle.versions.length})`}
          className="relative h-8 px-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
        >
          <History size={14} />
          {lifecycle.versions.length > 0 && (
            <span className="text-[11px] tabular-nums hidden lg:inline">
              {lifecycle.versions.length}
            </span>
          )}
          {lifecycle.scheduledDeployment && (
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 absolute top-1.5 right-1.5" />
          )}
        </button>

        {/* Primary Deploy / Publish / Snapshot Split Button */}
        {!readOnly && (
          <div className="relative inline-flex items-center" ref={menuRef}>
            <button
              type="button"
              disabled={isBusy}
              onClick={handlePrimaryClick}
              className={cn(
                'h-8 px-3 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50',
                config.mode === 'version_only'
                  ? 'rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900'
                  : 'rounded-l-lg bg-indigo-600 hover:bg-indigo-700 text-white'
              )}
            >
              {isBusy ? (
                <Loader2 size={13} className="animate-spin" />
              ) : config.mode === 'version_only' ? (
                <Tag size={13} />
              ) : (
                <Rocket size={13} />
              )}
              <span>{config.deployVerb}</span>
            </button>

            {config.mode !== 'version_only' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setMenuOpen((v) => !v)}
                title="More release actions"
                className="h-8 px-1.5 rounded-r-lg bg-indigo-600 hover:bg-indigo-700 text-white border-l border-indigo-500/60 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <ChevronDown size={13} />
              </button>
            )}

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg py-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setDeployTargetVersionId(null);
                    setIsDeployOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                >
                  <Rocket size={13} className="text-indigo-500" />
                  <span>{config.supportsSchedule ? 'Deploy / Schedule...' : 'Publish with Notes...'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setMenuOpen(false);
                    await lifecycle.createVersion();
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                >
                  <Tag size={13} className="text-zinc-500" />
                  <span>Save Version Snapshot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setIsHistoryOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                >
                  <History size={13} className="text-zinc-500" />
                  <span>Version History & Rollback</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <StudioVersionHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        lifecycle={lifecycle}
        renderCustomDiff={renderCustomDiff}
        onOpenDeployModal={(targetId) => {
          setDeployTargetVersionId(targetId || null);
          setIsDeployOpen(true);
        }}
      />

      {config.mode !== 'version_only' && (
        <StudioDeployModal
          isOpen={isDeployOpen}
          onClose={() => setIsDeployOpen(false)}
          lifecycle={lifecycle}
          initialVersionId={deployTargetVersionId}
        />
      )}
    </>
  );
};

/**
 * Drop-in combined status pill + history + deploy/publish controls for studios
 * that render a custom header instead of BuilderTopBar.
 */
export const StudioLifecycleToolbar: React.FC<{
  lifecycle: StudioLifecycleController<any>;
  showStatusPill?: boolean;
  renderCustomDiff?: (version: StudioArtifactVersionRecord) => React.ReactNode;
}> = ({ lifecycle, showStatusPill = true, renderCustomDiff }) => {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isDeployOpen, setIsDeployOpen] = useState(false);
  const [deployTargetVersionId, setDeployTargetVersionId] = useState<string | null>(null);

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {showStatusPill && (
        <StudioLifecycleStatusPill
          lifecycle={lifecycle}
          onOpenHistory={() => setIsHistoryOpen(true)}
        />
      )}
      <StudioLifecycleActions
        lifecycle={lifecycle}
        isHistoryOpen={isHistoryOpen}
        setIsHistoryOpen={setIsHistoryOpen}
        isDeployOpen={isDeployOpen}
        setIsDeployOpen={setIsDeployOpen}
        deployTargetVersionId={deployTargetVersionId}
        setDeployTargetVersionId={setDeployTargetVersionId}
        renderCustomDiff={renderCustomDiff}
      />
    </div>
  );
};

