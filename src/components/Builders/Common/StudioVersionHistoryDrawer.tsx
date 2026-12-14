import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  History,
  Rocket,
  RotateCcw,
  CheckCircle2,
  Clock,
  Tag,
  Plus,
  Copy,
  Check,
  FileCode,
  GitCompare,
  FileText,
  CalendarClock,
  Loader2,
  Trash2,
  ArrowDownToLine,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { StudioLifecycleController } from '../../../hooks/useStudioLifecycle';
import { StudioArtifactVersionRecord } from '../../../types/studioLifecycle';

export interface StudioVersionHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lifecycle: StudioLifecycleController<any>;
  onOpenDeployModal?: (targetVersionId?: string) => void;
  /** Optional custom diff renderer provided by a studio */
  renderCustomDiff?: (version: StudioArtifactVersionRecord) => React.ReactNode;
}

export const StudioVersionHistoryDrawer: React.FC<StudioVersionHistoryDrawerProps> = ({
  isOpen,
  onClose,
  lifecycle,
  onOpenDeployModal,
  renderCustomDiff,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'diff' | 'notes' | 'json'>('diff');
  const [fullPayloadMap, setFullPayloadMap] = useState<Record<string, any>>({});
  const [loadingPayload, setLoadingPayload] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Inline create checkpoint form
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
    if (lifecycle.versions.length > 0 && (!selectedId || !lifecycle.versions.some((v) => v.id === selectedId))) {
      setSelectedId(lifecycle.versions[0].id);
    }
  }, [isOpen, lifecycle.versions, selectedId]);

  const selectedVersion = useMemo(
    () => lifecycle.versions.find((v) => v.id === selectedId) || lifecycle.versions[0] || null,
    [lifecycle.versions, selectedId]
  );

  useEffect(() => {
    if (!isOpen || activeTab !== 'json' || !selectedVersion) return;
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
  }, [isOpen, activeTab, selectedVersion?.id]);

  if (!isOpen) return null;

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handleCopyJson = () => {
    if (!selectedVersion) return;
    const raw = JSON.stringify(fullPayloadMap[selectedVersion.id] ?? {}, null, 2);
    navigator.clipboard.writeText(raw);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const isSelectedLive = Boolean(selectedVersion && lifecycle.liveVersion?.id === selectedVersion.id);
  const isSelectedOlderThanLive = Boolean(
    selectedVersion &&
      lifecycle.liveVersion &&
      selectedVersion.versionNumber < lifecycle.liveVersion.versionNumber
  );

  return (
    <div className="fixed inset-0 z-[120] flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col h-full">
        {/* Header */}
        <div className="h-14 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-white dark:bg-zinc-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <History size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                Version History — {lifecycle.artifactName || lifecycle.config.artifactNoun}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {lifecycle.config.label} · {lifecycle.versions.length} version{lifecycle.versions.length === 1 ? '' : 's'} · {lifecycle.environment}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!lifecycle.readOnly && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="h-8 px-3 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={13} />
                <span>Create Version</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scheduled deployment banner */}
        {lifecycle.scheduledDeployment && (
          <div className="px-5 py-2.5 bg-indigo-50/80 dark:bg-indigo-500/10 border-b border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-indigo-800 dark:text-indigo-200">
              <CalendarClock size={14} className="shrink-0" />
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
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={11} />
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Inline create checkpoint form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSnapshot}
            className="px-5 py-3.5 bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Save Immutable Version Snapshot
              </span>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder={`Version tag (e.g. v${(lifecycle.latestVersion?.versionNumber || 0) + 1})`}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Release notes / what changed in this version..."
                className="sm:col-span-2 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={lifecycle.isBusy}
                className="h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {lifecycle.isBusy && <Loader2 size={12} className="animate-spin" />}
                Save Version
              </button>
            </div>
          </form>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 flex">
          {/* Left: Version Timeline */}
          <div className="w-72 border-r border-zinc-200 dark:border-zinc-800 overflow-y-auto p-3 space-y-1.5 shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
            {lifecycle.isLoading && lifecycle.versions.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-400 flex flex-col items-center gap-2">
                <Loader2 size={18} className="animate-spin" />
                <span>Loading versions...</span>
              </div>
            ) : lifecycle.versions.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <Tag size={22} className="mx-auto text-zinc-300 dark:text-zinc-700" />
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No versions yet</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Create your first version snapshot or deploy this draft to start tracking history.
                </p>
              </div>
            ) : (
              lifecycle.versions.map((ver) => {
                const isSelected = ver.id === selectedVersion?.id;
                const isLive = ver.status === 'DEPLOYED';
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => setSelectedId(ver.id)}
                    className={cn(
                      'w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-1',
                      isSelected
                        ? 'bg-white dark:bg-zinc-900 border-indigo-400 dark:border-indigo-500/60 shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-white/80 dark:hover:bg-zinc-900/60 hover:border-zinc-200 dark:hover:border-zinc-800'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-white inline-flex items-center gap-1.5">
                        <Tag size={11} className="text-indigo-500" />
                        {ver.versionTag}
                      </span>
                      {isLive ? (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                          LIVE
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                          {ver.status === 'SUPERSEDED' ? 'PRIOR' : 'SNAPSHOT'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                      {ver.releaseNotes || ver.summary || 'Version snapshot'}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 dark:text-zinc-500 pt-0.5">
                      <span className="truncate max-w-[120px]">{ver.createdByName || 'Builder'}</span>
                      <span>{new Date(ver.createdAt).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Version Inspector */}
          <div className="flex-1 min-w-0 flex flex-col">
            {selectedVersion ? (
              <>
                <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-lg">
                    {(
                      [
                        { id: 'diff', label: 'Changes', icon: GitCompare },
                        { id: 'notes', label: 'Details', icon: FileText },
                        { id: 'json', label: 'Snapshot', icon: FileCode },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveTab(t.id)}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                            activeTab === t.id
                              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-2xs'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                          )}
                        >
                          <Icon size={12} />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] text-zinc-400 font-mono">
                    {selectedVersion.checksum ? `#${selectedVersion.checksum.slice(0, 8)}` : ''}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                  {activeTab === 'diff' && (
                    <div className="space-y-4">
                      {renderCustomDiff ? (
                        renderCustomDiff(selectedVersion)
                      ) : (
                        <>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              +{selectedVersion.diffSummary?.added ?? 0} added
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              ~{selectedVersion.diffSummary?.modified ?? 0} modified
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              -{selectedVersion.diffSummary?.removed ?? 0} removed
                            </span>
                          </div>

                          {selectedVersion.diffSummary?.changes && selectedVersion.diffSummary.changes.length > 0 ? (
                            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
                              {selectedVersion.diffSummary.changes.map((ch, idx) => (
                                <div key={`${ch.path}-${idx}`} className="px-3.5 py-2 text-xs flex items-start gap-2.5">
                                  <span
                                    className={cn(
                                      'px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 mt-0.5',
                                      ch.type === 'added' && 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                                      ch.type === 'modified' && 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
                                      ch.type === 'removed' && 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    )}
                                  >
                                    {ch.type}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="font-mono text-[11px] text-zinc-800 dark:text-zinc-200 break-all">
                                      {ch.path}
                                    </div>
                                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 break-all">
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
                                      {ch.type === 'added' && (
                                        <span className="text-emerald-600 dark:text-emerald-400">
                                          {JSON.stringify(ch.after)}
                                        </span>
                                      )}
                                      {ch.type === 'removed' && (
                                        <span className="text-rose-500/80">{JSON.stringify(ch.before)}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {selectedVersion.summary || 'Initial baseline snapshot.'}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {activeTab === 'notes' && (
                    <div className="space-y-4 text-xs">
                      <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                        <div className="font-semibold text-zinc-900 dark:text-white">Release Notes</div>
                        <p className="text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap">
                          {selectedVersion.releaseNotes || selectedVersion.summary || 'No release notes recorded.'}
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                          <dt className="text-[10px] uppercase text-zinc-400">Version Tag</dt>
                          <dd className="font-semibold text-zinc-900 dark:text-white mt-0.5">{selectedVersion.versionTag}</dd>
                        </div>
                        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                          <dt className="text-[10px] uppercase text-zinc-400">Status</dt>
                          <dd className="font-semibold text-zinc-900 dark:text-white mt-0.5">{selectedVersion.status}</dd>
                        </div>
                        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                          <dt className="text-[10px] uppercase text-zinc-400">Created By</dt>
                          <dd className="text-zinc-800 dark:text-zinc-200 mt-0.5">{selectedVersion.createdByName || 'Builder'}</dd>
                        </div>
                        <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                          <dt className="text-[10px] uppercase text-zinc-400">Created At</dt>
                          <dd className="text-zinc-800 dark:text-zinc-200 mt-0.5">
                            {new Date(selectedVersion.createdAt).toLocaleString()}
                          </dd>
                        </div>
                        {selectedVersion.deployedAt && (
                          <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 col-span-2">
                            <dt className="text-[10px] uppercase text-zinc-400">Deployed At ({selectedVersion.environment})</dt>
                            <dd className="text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                              {new Date(selectedVersion.deployedAt).toLocaleString()}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  )}

                  {activeTab === 'json' && (
                    <div className="space-y-2">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleCopyJson}
                          className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedJson ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          {copiedJson ? 'Copied' : 'Copy JSON'}
                        </button>
                      </div>
                      {loadingPayload ? (
                        <div className="py-12 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                          <Loader2 size={14} className="animate-spin" />
                          Loading snapshot payload...
                        </div>
                      ) : (
                        <pre className="p-3.5 rounded-xl bg-zinc-950 text-zinc-200 text-[11px] font-mono overflow-x-auto max-h-[55vh]">
                          {JSON.stringify(fullPayloadMap[selectedVersion.id] ?? {}, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer actions for selected version */}
                {!lifecycle.readOnly && (
                  <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 flex items-center justify-between gap-2 shrink-0">
                    <div>
                      {lifecycle.canRestore && (
                        <button
                          type="button"
                          disabled={lifecycle.isBusy}
                          onClick={async () => {
                            const ok = await lifecycle.restoreVersionToDraft(selectedVersion.id);
                            if (ok) onClose();
                          }}
                          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ArrowDownToLine size={13} />
                          Restore to Draft
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {lifecycle.config.mode !== 'version_only' && !isSelectedLive && (
                        isSelectedOlderThanLive ? (
                          <button
                            type="button"
                            disabled={lifecycle.isBusy}
                            onClick={async () => {
                              const ok = await lifecycle.rollbackToVersion(selectedVersion.id);
                              if (ok) onClose();
                            }}
                            className="h-8 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw size={13} />
                            Rollback to {selectedVersion.versionTag}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={lifecycle.isBusy}
                            onClick={() => {
                              if (onOpenDeployModal) {
                                onClose();
                                onOpenDeployModal(selectedVersion.id);
                              } else {
                                lifecycle.deploy({ versionId: selectedVersion.id });
                              }
                            }}
                            className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Rocket size={13} />
                            {lifecycle.config.deployVerb} {selectedVersion.versionTag}
                          </button>
                        )
                      )}
                      {isSelectedLive && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={14} />
                          Currently live in {selectedVersion.environment}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-zinc-400">
                Select a version to inspect changes and release details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
