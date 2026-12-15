import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  Rocket,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  FileCode,
  Plus,
  Minus,
  Pencil,
  ArrowUpRight,
  Download,
  Search,
  X,
  CalendarClock,
  Trash2,
  Loader2,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { usePlatform } from '../../../hooks/usePlatform';
import { StudioLifecycleController } from '../../../hooks/useStudioLifecycle';
import { StudioArtifactVersionRecord } from '../../../types/studioLifecycle';
import { UserAvatarWithPresence, UserProfileTrigger } from '../../Common/UserPresenceBadge';
import {
  AuroraModal,
  AuroraModalHeader,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export interface StudioVersionHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lifecycle: StudioLifecycleController<any>;
  onOpenDeployModal?: (targetVersionId?: string) => void;
  /** Optional custom diff renderer provided by a studio */
  renderCustomDiff?: (version: StudioArtifactVersionRecord) => React.ReactNode;
}

/**
 * Unified "Versions & Releases" modal shared across all Aurora builders.
 * Styled to match Module Studio's VersionsModal + VersionsSetupTab experience.
 */
export const StudioVersionHistoryDrawer: React.FC<StudioVersionHistoryDrawerProps> = ({
  isOpen,
  onClose,
  lifecycle,
  onOpenDeployModal,
  renderCustomDiff,
}) => {
  const { members = [] } = usePlatform();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'drafts' | 'rollbacks'>('all');
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [fullPayloadMap, setFullPayloadMap] = useState<Record<string, any>>({});
  const [loadingPayload, setLoadingPayload] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Inline save version bar
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      lifecycle.refresh();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (
      lifecycle.versions.length > 0 &&
      (!selectedId || !lifecycle.versions.some((v) => v.id === selectedId))
    ) {
      setSelectedId(lifecycle.versions[0].id);
    }
  }, [isOpen, lifecycle.versions, selectedId]);

  const versions = lifecycle.versions;
  const liveVersion = lifecycle.liveVersion;
  const latestVersion = lifecycle.latestVersion;

  const selectedVersion = useMemo(
    () => versions.find((v) => v.id === selectedId) || versions[0] || null,
    [versions, selectedId]
  );

  const selectedIndex = useMemo(
    () => (selectedVersion ? versions.findIndex((v) => v.id === selectedVersion.id) : -1),
    [versions, selectedVersion]
  );

  const previousVersion = useMemo(() => {
    if (selectedIndex < 0 || selectedIndex >= versions.length - 1) return null;
    return versions[selectedIndex + 1];
  }, [versions, selectedIndex]);

  const isSelectedLive = Boolean(selectedVersion && liveVersion?.id === selectedVersion.id);
  const isSelectedOlderThanLive = Boolean(
    selectedVersion &&
      liveVersion &&
      selectedVersion.id !== liveVersion.id &&
      selectedVersion.versionNumber < liveVersion.versionNumber
  );

  const hasUnpublishedVersions = Boolean(
    latestVersion && (!liveVersion || latestVersion.id !== liveVersion.id)
  );

  const resolveAuthorMember = (ver: StudioArtifactVersionRecord): any | null => {
    if (!members || members.length === 0) return null;
    if (ver.createdById) {
      const byId = members.find((m: any) => m.id === ver.createdById || m.userId === ver.createdById);
      if (byId) return byId;
    }
    const raw = String(ver.createdByName || '').trim().toLowerCase();
    if (!raw || raw === 'system' || raw === 'builder') return null;
    return (
      members.find((m: any) => {
        const name = String(m.name || `${m.firstName || ''} ${m.familyName || ''}`).trim().toLowerCase();
        const email = String(m.email || '').trim().toLowerCase();
        const emailPrefix = email.includes('@') ? email.split('@')[0] : '';
        return name === raw || email === raw || (emailPrefix && emailPrefix === raw);
      }) || null
    );
  };

  const filteredVersions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return versions.filter((v) => {
      const isLive = v.status === 'DEPLOYED';
      const isRollback = v.status === 'ROLLED_BACK';
      if (statusFilter === 'live' && !isLive) return false;
      if (statusFilter === 'drafts' && isLive) return false;
      if (statusFilter === 'rollbacks' && !isRollback) return false;
      if (!q) return true;
      const haystack = [
        v.versionTag,
        v.summary || '',
        v.releaseNotes || '',
        v.createdByName || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [versions, searchQuery, statusFilter]);

  // Lazy-load full JSON snapshot only when expanding Technical details
  useEffect(() => {
    if (!isOpen || !showTechnicalDetails || !selectedVersion) return;
    if (fullPayloadMap[selectedVersion.id] !== undefined) return;
    let cancelled = false;
    setLoadingPayload(true);
    lifecycle.getVersionPayload(selectedVersion.id).then((full) => {
      if (!cancelled && full) {
        setFullPayloadMap((prev) => ({ ...prev, [selectedVersion.id]: full.payload }));
      }
      if (!cancelled) setLoadingPayload(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showTechnicalDetails, selectedVersion?.id]);

  const handleCreateSnapshot = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const created = await lifecycle.createVersion({
      versionTag: newTag.trim() || undefined,
      releaseNotes: newNotes.trim() || undefined,
    });
    if (created) {
      setSelectedId(created.id);
      setShowCreateForm(false);
      setNewTag('');
      setNewNotes('');
    }
  };

  const handleRestoreDraftClick = async (ver: StudioArtifactVersionRecord) => {
    setRestoringId(ver.id);
    try {
      const ok = await lifecycle.restoreVersionToDraft(ver.id);
      if (ok) onClose();
    } finally {
      setRestoringId(null);
    }
  };

  const handleCopyJson = () => {
    if (!selectedVersion) return;
    const raw = JSON.stringify(fullPayloadMap[selectedVersion.id] ?? {}, null, 2);
    navigator.clipboard.writeText(raw);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const triggerDeploy = (targetVersionId?: string) => {
    if (onOpenDeployModal) {
      onClose();
      onOpenDeployModal(targetVersionId);
    } else {
      void lifecycle.deploy({ versionId: targetVersionId });
    }
  };

  const getVersionTitle = (v: StudioArtifactVersionRecord) => {
    if (v.releaseNotes?.trim()) {
      const firstLine = v.releaseNotes.trim().split('\n')[0];
      return firstLine.length > 90 ? `${firstLine.slice(0, 90)}…` : firstLine;
    }
    return v.summary || `${lifecycle.config.artifactNoun} ${v.versionTag}`;
  };

  const releaseNoteLines = useMemo(() => {
    if (!selectedVersion) return [];
    const raw = selectedVersion.releaseNotes?.trim() || selectedVersion.summary?.trim() || '';
    if (!raw) return [];
    return raw
      .split('\n')
      .map((l) => l.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }, [selectedVersion]);

  const artifactDisplayName = lifecycle.artifactName || lifecycle.config.artifactNoun;
  const canDeploy = !lifecycle.readOnly && lifecycle.config.mode !== 'version_only';

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      containerClassName="p-3 sm:p-6"
      className="w-[95vw] max-w-[1440px] h-[92vh] bg-zinc-50 dark:bg-zinc-950"
    >
      <AuroraModalHeader
        title="Versions & Releases"
        subtitle={`${artifactDisplayName} · Browse version history, restore drafts, or promote to production`}
        icon={<History size={18} />}
        tone="indigo"
        actions={
          !lifecycle.readOnly ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={lifecycle.isBusy}
                onClick={() => setShowCreateForm((v) => !v)}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                <Plus size={13} />
                <span>Save Version</span>
              </button>
              {canDeploy && (
                <button
                  type="button"
                  disabled={lifecycle.isBusy}
                  onClick={() => triggerDeploy()}
                  className={AURORA_MODAL_PRIMARY_BTN}
                >
                  <Rocket size={13} />
                  <span>{lifecycle.config.deployVerb}</span>
                </button>
              )}
            </div>
          ) : undefined
        }
        onClose={onClose}
      />

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-4 sm:p-6 space-y-4">
        {/* Scheduled Deployment Banner */}
        {lifecycle.scheduledDeployment && (
          <div className="px-4 py-2.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/25 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-indigo-800 dark:text-indigo-200">
              <CalendarClock size={15} className="shrink-0" />
              <span>
                <strong>{lifecycle.scheduledDeployment.versionTag}</strong> scheduled to deploy to{' '}
                <strong>{lifecycle.scheduledDeployment.environment}</strong> on{' '}
                {new Date(lifecycle.scheduledDeployment.scheduledFor || '').toLocaleString()}
              </span>
            </div>
            {!lifecycle.readOnly && (
              <button
                type="button"
                disabled={lifecycle.isBusy}
                onClick={() => lifecycle.cancelScheduledDeployment(lifecycle.scheduledDeployment!.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={11} />
                <span>Cancel Schedule</span>
              </button>
            )}
          </div>
        )}

        {/* Inline Save Version Bar */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSnapshot}
            className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/30 shadow-xs space-y-3 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                Save New Version Snapshot
              </span>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder={`Tag (default v${(latestVersion?.versionNumber || 0) + 1})`}
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Describe what changed in this version..."
                className="sm:col-span-2 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <button
                type="submit"
                disabled={lifecycle.isBusy}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {lifecycle.isBusy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                <span>Save Snapshot</span>
              </button>
            </div>
          </form>
        )}

        {/* Status Summary Strip (Exact Module Studio 2-Card Layout) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 shrink-0">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-500">Live in Workspace</span>
                  {liveVersion && (
                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                      {liveVersion.versionTag}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-zinc-900 dark:text-white truncate mt-0.5">
                  {liveVersion ? getVersionTitle(liveVersion) : 'Not yet deployed'}
                </p>
              </div>
            </div>
            {liveVersion?.deployedAt && (
              <span className="text-[11px] text-zinc-400 shrink-0">
                {formatRelativeTime(liveVersion.deployedAt)}
              </span>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                  hasUnpublishedVersions || lifecycle.isDirty
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                )}
              >
                <History size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-zinc-500">Latest Saved Version</span>
                  {latestVersion && (
                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {latestVersion.versionTag}
                    </span>
                  )}
                  {hasUnpublishedVersions && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400">
                      Ready to promote
                    </span>
                  )}
                  {lifecycle.isDirty && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      Unsaved edits
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-zinc-900 dark:text-white truncate mt-0.5">
                  {latestVersion
                    ? getVersionTitle(latestVersion)
                    : 'Save your first version to begin history'}
                </p>
              </div>
            </div>
            {hasUnpublishedVersions && latestVersion && canDeploy && (
              <button
                type="button"
                onClick={() => triggerDeploy(latestVersion.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
              >
                <span>Promote</span>
                <ArrowUpRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Main Split Card: Timeline + Inspector */}
        {lifecycle.isLoading && versions.length === 0 ? (
          <div className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 size={20} className="animate-spin text-indigo-500" />
            <span>Loading version history...</span>
          </div>
        ) : versions.length === 0 ? (
          <div className="flex-1 bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col items-center justify-center py-16 px-6 text-center">
            <History size={28} className="text-zinc-400 mb-3" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No saved versions yet</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1 mb-4">
              Save your first version snapshot or deploy this {lifecycle.config.artifactNoun.toLowerCase()} to start tracking release history and rollbacks.
            </p>
            {!lifecycle.readOnly && (
              <button
                type="button"
                disabled={lifecycle.isBusy}
                onClick={() => handleCreateSnapshot()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} />
                <span>Save Initial Version</span>
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0">
            {/* Left Column: Chronological Version List */}
            <div className="lg:col-span-5 xl:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 overflow-hidden">
              <div className="p-3.5 border-b border-zinc-100 dark:border-zinc-800 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Version History ({filteredVersions.length}
                    {filteredVersions.length !== versions.length ? ` of ${versions.length}` : ''})
                  </span>
                  <span className="text-[11px] text-zinc-400">Newest first</span>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search versions, commits, authors..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'live', label: 'Live' },
                      { id: 'drafts', label: 'Drafts' },
                      { id: 'rollbacks', label: 'Rollbacks' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                        statusFilter === pill.id
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      )}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-y-auto custom-scrollbar flex-1 min-h-0">
                {filteredVersions.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-2">
                    <p className="text-xs text-zinc-500">No versions match your filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                      }}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Clear search &amp; filters
                    </button>
                  </div>
                ) : (
                  filteredVersions.map((ver) => {
                    const isSelected = selectedVersion?.id === ver.id;
                    const isLive = ver.status === 'DEPLOYED';
                    const isRollback = ver.status === 'ROLLED_BACK';
                    const authorMember = resolveAuthorMember(ver);

                    return (
                      <div
                        key={ver.id}
                        onClick={() => {
                          setSelectedId(ver.id);
                          setShowTechnicalDetails(false);
                        }}
                        className={cn(
                          'px-4 py-3.5 cursor-pointer transition-colors relative group',
                          isSelected
                            ? 'bg-indigo-50/60 dark:bg-indigo-500/10'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        {isSelected && (
                          <div className="absolute left-0 inset-y-0 w-0.5 bg-indigo-600 dark:bg-indigo-400" />
                        )}

                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-white">
                              {ver.versionTag}
                            </span>
                            {isLive ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Live
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                                Saved
                              </span>
                            )}
                            {isRollback && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400">
                                <RotateCcw size={9} />
                                Rollback
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-zinc-400 shrink-0">
                            {formatRelativeTime(ver.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 mt-1.5 line-clamp-1">
                          {getVersionTitle(ver)}
                        </p>

                        <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-1.5">
                          {authorMember ? (
                            <UserProfileTrigger
                              memberId={authorMember.id}
                              userId={authorMember.userId || authorMember.id}
                              name={authorMember.name}
                              avatarUrl={authorMember.avatarUrl}
                              status={authorMember.status}
                              className="inline-flex items-center gap-1.5 min-w-0 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                            >
                              <UserAvatarWithPresence
                                avatarUrl={authorMember.avatarUrl}
                                name={authorMember.name}
                                status={authorMember.status}
                                size="xs"
                              />
                              <span className="truncate font-medium text-zinc-600 dark:text-zinc-300">
                                {authorMember.name}
                              </span>
                            </UserProfileTrigger>
                          ) : (
                            <span className="truncate">{ver.createdByName || 'Builder'}</span>
                          )}

                          {ver.diffSummary && ver.diffSummary.total > 0 && (
                            <span className="font-mono text-[10px] flex items-center gap-1.5 shrink-0">
                              {ver.diffSummary.added > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  +{ver.diffSummary.added}
                                </span>
                              )}
                              {ver.diffSummary.modified > 0 && (
                                <span className="text-amber-600 dark:text-amber-400">
                                  ~{ver.diffSummary.modified}
                                </span>
                              )}
                              {ver.diffSummary.removed > 0 && (
                                <span className="text-rose-600 dark:text-rose-400">
                                  -{ver.diffSummary.removed}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Selected Version Details */}
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 overflow-hidden">
              {selectedVersion ? (
                <div className="p-6 lg:p-7 space-y-6 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                  {/* Top Title & Action Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-white">
                          {selectedVersion.versionTag}
                        </span>
                        {isSelectedLive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Live in {selectedVersion.environment === 'PROD' ? 'Production' : selectedVersion.environment}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            Saved Draft
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {lifecycle.config.label}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                        {getVersionTitle(selectedVersion)}
                      </h3>

                      <div className="flex items-center gap-3 text-xs text-zinc-500 flex-wrap">
                        {(() => {
                          const authorMember = resolveAuthorMember(selectedVersion);
                          if (!authorMember) {
                            return <span>{selectedVersion.createdByName || 'Builder'}</span>;
                          }
                          return (
                            <UserProfileTrigger
                              memberId={authorMember.id}
                              userId={authorMember.userId || authorMember.id}
                              name={authorMember.name}
                              avatarUrl={authorMember.avatarUrl}
                              status={authorMember.status}
                              className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            >
                              <UserAvatarWithPresence
                                avatarUrl={authorMember.avatarUrl}
                                name={authorMember.name}
                                status={authorMember.status}
                                size="xs"
                              />
                              <span className="font-medium text-zinc-700 dark:text-zinc-200">
                                {authorMember.name}
                              </span>
                            </UserProfileTrigger>
                          );
                        })()}
                        <span>&middot;</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />
                          {new Date(selectedVersion.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {selectedVersion.checksum && (
                          <>
                            <span>&middot;</span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              #{selectedVersion.checksum.slice(0, 8)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Clear, Non-Cluttered Actions */}
                    {!lifecycle.readOnly && (
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {lifecycle.canRestore && (
                          <button
                            type="button"
                            onClick={() => handleRestoreDraftClick(selectedVersion)}
                            disabled={restoringId === selectedVersion.id || lifecycle.isBusy}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Load this version into the builder canvas without changing production"
                          >
                            <Download size={13} />
                            <span>
                              {restoringId === selectedVersion.id ? 'Loading...' : 'Load into Draft'}
                            </span>
                          </button>
                        )}

                        {canDeploy && !isSelectedLive && (
                          <button
                            type="button"
                            disabled={lifecycle.isBusy}
                            onClick={() => triggerDeploy(selectedVersion.id)}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors shadow-xs cursor-pointer disabled:opacity-50',
                              isSelectedOlderThanLive
                                ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                            )}
                          >
                            {isSelectedOlderThanLive ? (
                              <>
                                <RotateCcw size={13} />
                                <span>Rollback Live to {selectedVersion.versionTag}</span>
                              </>
                            ) : (
                              <>
                                <Rocket size={13} />
                                <span>Promote to Production</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Release Notes */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Sparkles size={13} className="text-indigo-500" />
                      <span>Release Notes</span>
                    </h4>
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-4">
                      {releaseNoteLines.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                          {releaseNoteLines.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-zinc-400">No release notes recorded for this version.</p>
                      )}
                    </div>
                  </div>

                  {/* Changes from Previous Version */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <History size={13} className="text-zinc-400" />
                        <span>
                          {previousVersion
                            ? `Changes from ${previousVersion.versionTag}`
                            : 'Initial Baseline Changes'}
                        </span>
                      </h4>
                      {selectedVersion.diffSummary && (
                        <span className="text-[11px] text-zinc-400">
                          {selectedVersion.diffSummary.total} change
                          {selectedVersion.diffSummary.total === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>

                    {renderCustomDiff ? (
                      renderCustomDiff(selectedVersion)
                    ) : selectedVersion.diffSummary?.changes &&
                      selectedVersion.diffSummary.changes.length > 0 ? (
                      <div className="space-y-2">
                        {selectedVersion.diffSummary.changes.map((ch, idx) => (
                          <div
                            key={`${ch.path}-${idx}`}
                            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3.5 py-2.5 flex items-start gap-3"
                          >
                            <div
                              className={cn(
                                'w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5',
                                ch.type === 'added' &&
                                  'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                                ch.type === 'modified' &&
                                  'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                                ch.type === 'removed' &&
                                  'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {ch.type === 'added' ? (
                                <Plus size={12} />
                              ) : ch.type === 'removed' ? (
                                <Minus size={12} />
                              ) : (
                                <Pencil size={11} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-zinc-900 dark:text-white font-mono break-all">
                                {ch.path}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 break-all">
                                {ch.type === 'added' && (
                                  <span>Added {JSON.stringify(ch.after)}</span>
                                )}
                                {ch.type === 'removed' && (
                                  <span>Removed {JSON.stringify(ch.before)}</span>
                                )}
                                {ch.type === 'modified' && (
                                  <>
                                    <span className="line-through text-rose-500/80 mr-1.5">
                                      {JSON.stringify(ch.before)}
                                    </span>
                                    <span>→</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 ml-1.5">
                                      {JSON.stringify(ch.after)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 px-4 py-3 text-xs text-zinc-500">
                        {selectedVersion.summary || 'Initial baseline snapshot.'}
                      </div>
                    )}
                  </div>

                  {/* Collapsible Technical Details (Snapshot JSON) */}
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setShowTechnicalDetails((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                    >
                      {showTechnicalDetails ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <FileCode size={13} />
                      <span>Technical details (Snapshot JSON)</span>
                    </button>

                    {showTechnicalDetails && (
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-zinc-400">
                            Immutable snapshot payload ({selectedVersion.versionTag})
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyJson}
                            className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedJson ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={12} />
                            )}
                            <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                          </button>
                        </div>
                        {loadingPayload ? (
                          <div className="py-8 text-center text-xs text-zinc-400 flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <Loader2 size={14} className="animate-spin" />
                            <span>Loading snapshot JSON...</span>
                          </div>
                        ) : (
                          <pre className="p-4 rounded-xl bg-zinc-950 text-zinc-200 text-[11px] font-mono overflow-x-auto max-h-80">
                            {JSON.stringify(fullPayloadMap[selectedVersion.id] ?? {}, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-zinc-400">
                  Select a version to inspect release notes and changes.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
