import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ShieldCheck, Plus, Search, Trash2, X, Layers, Table2, Code, SlidersHorizontal } from 'lucide-react';
import { ValidationRulesetEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { BuilderOverlayShell } from '../../components/Builders/Common/BuilderOverlayShell';
import { ValidationBuilder } from '../../components/Builders/ValidationBuilder/ValidationBuilder';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { EmptyState } from '../../components/UI/EmptyState';
import { builderCache } from '../../utils/builderCache';
import { invalidateValidationRulesetsCache } from '../../lib/validationEngine';
import { cn } from '../../lib/utils';

export const ValidationsLibraryPage: React.FC = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;
  const cacheKey = `validations_${tenant?.id || 'default'}`;

  const [rulesets, setRulesets] = useState<ValidationRulesetEntity[]>(
    () => builderCache.get<ValidationRulesetEntity[]>(cacheKey) || []
  );
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'global' | 'module'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>('all');

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isValidationDirty, setIsValidationDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [isSavingOnExit, setIsSavingOnExit] = useState(false);
  const saveActionRef = useRef<(() => Promise<void>) | null>(null);
  const [selectedRuleset, setSelectedRuleset] = useState<ValidationRulesetEntity | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'VALIDATION' | 'FUNCTION' | 'SCORING'>('all');

  // Where Used Drawer from landing page
  const [depsTarget, setDepsTarget] = useState<ValidationRulesetEntity | null>(null);
  const [depsItems, setDepsItems] = useState<DependencyItem[]>([]);

  // Delete Confirmation + Impact Awareness
  const [rulesetToDelete, setRulesetToDelete] = useState<ValidationRulesetEntity | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<DependencyItem[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchRulesets = async () => {
    if (!tenant?.id) {
      setLoading(true);
      return;
    }
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setRulesets(next);
        builderCache.set(cacheKey, next);
      } else if (!builderCache.has(cacheKey)) {
        setRulesets([]);
      }
    } catch (err) {
      console.error('Failed to load rules:', err);
      if (!builderCache.has(cacheKey)) setRulesets([]);
    } finally {
      if (tenant?.id) setLoading(false);
    }
  };

  useEffect(() => {
    fetchRulesets();
  }, [tenant?.id, token]);

  const fetchDepsFor = async (rulesetId: string): Promise<DependencyItem[]> => {
    if (!tenant?.id) return [];
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${rulesetId}/dependencies`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.dependencies) ? data.dependencies : [];
    } catch {
      return [];
    }
  };

  const handleOpenWhereUsed = async (e: React.MouseEvent, ruleset: ValidationRulesetEntity) => {
    e.stopPropagation();
    setDepsTarget(ruleset);
    setDepsItems([]);
    const deps = await fetchDepsFor(ruleset.id);
    setDepsItems(deps);
  };

  const handleDeleteClick = async (e: React.MouseEvent, ruleset: ValidationRulesetEntity) => {
    e.stopPropagation();
    setRulesetToDelete(ruleset);
    const deps = await fetchDepsFor(ruleset.id);
    setDeleteDeps(deps);
  };

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const handleTogglePause = async (e: React.MouseEvent, ruleset: ValidationRulesetEntity) => {
    e.stopPropagation();
    if (!tenant?.id || togglingId === ruleset.id) return;
    const currentStatus = (ruleset.status || 'ACTIVE').toUpperCase();
    const nextStatus: 'ACTIVE' | 'PAUSED' = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';

    setTogglingId(ruleset.id);
    // Optimistic update
    setRulesets((prev) => {
      const next = prev.map((r) => (r.id === ruleset.id ? { ...r, status: nextStatus } : r));
      builderCache.set(cacheKey, next);
      return next;
    });

    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${ruleset.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Unable to update rule status');
      }
      invalidateValidationRulesetsCache(tenant.id);
      toast.success(nextStatus === 'PAUSED' ? `"${ruleset.name}" paused` : `"${ruleset.name}" activated`);
    } catch (err: any) {
      // Revert on failure
      setRulesets((prev) => {
        const next = prev.map((r) => (r.id === ruleset.id ? { ...r, status: currentStatus as any } : r));
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.error(err?.message || 'Unable to update rule status.');
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDeleteRuleset = async () => {
    if (!rulesetToDelete || !tenant?.id) return;
    const ruleset = rulesetToDelete;
    setIsDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${ruleset.id}?force=true`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body?.error || 'You do not have permission to delete this rule.');
        return;
      }

      await TrashService.softDelete({
        tenantId: tenant.id,
        itemType: 'VALIDATION',
        itemId: ruleset.id,
        title: ruleset.name,
        subtitle: ruleset.description || `Rule: ${ruleset.name}`,
        payload: ruleset,
      }).catch(() => {});

      invalidateValidationRulesetsCache(tenant.id);
      toast.success('Rule moved to Recycling Bin');
      setRulesets((prev) => {
        const next = prev.filter((r) => r.id !== ruleset.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch {
      toast.error('Unable to delete this rule. Please try again.');
    } finally {
      setIsDeleting(false);
      setRulesetToDelete(null);
      setDeleteDeps([]);
    }
  };

  const counts = useMemo(() => {
    const globalCount = rulesets.filter((r) => r.scope === 'GLOBAL').length;
    const moduleCount = rulesets.length - globalCount;
    return { all: rulesets.length, global: globalCount, module: moduleCount };
  }, [rulesets]);

  const filteredRulesets = useMemo(() => {
    return rulesets.filter((r) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        (r.moduleName && r.moduleName.toLowerCase().includes(q));
      if (!matchesSearch) return false;
      if (scopeFilter === 'global' && r.scope !== 'GLOBAL') return false;
      if (scopeFilter === 'module' && r.scope === 'GLOBAL') return false;
      const st = (r.status || 'ACTIVE').toUpperCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      const rt = (r.ruleType || 'VALIDATION').toUpperCase();
      if (typeFilter !== 'all' && rt !== typeFilter) return false;
      return true;
    });
  }, [rulesets, search, scopeFilter, statusFilter, typeFilter]);

  const getRuleModeInfo = (rs: ValidationRulesetEntity) => {
    const first = Array.isArray(rs.rules) ? rs.rules[0] : null;
    if (first?.mode === 'decision_table' || first?.decisionTable) {
      return { label: 'Decision Table', icon: <Table2 size={11} /> };
    }
    if (first?.mode === 'expression' && !first?.conditionTree) {
      return { label: 'Formula', icon: <Code size={11} /> };
    }
    return { label: 'Visual', icon: <SlidersHorizontal size={11} /> };
  };

  const closeStudio = () => {
    setShowUnsavedModal(false);
    setIsBuilderOpen(false);
    setIsValidationDirty(false);
    setSelectedRuleset(null);
  };

  const requestCloseStudio = () => {
    if (isValidationDirty) {
      setShowUnsavedModal(true);
    } else {
      closeStudio();
    }
  };

  const handleSaveAndExit = async () => {
    if (saveActionRef.current) {
      setIsSavingOnExit(true);
      try {
        await saveActionRef.current();
      } finally {
        setIsSavingOnExit(false);
        setShowUnsavedModal(false);
      }
    } else {
      closeStudio();
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Rules"
        description="Create validation policies, decision tables, scoring models, and reusable functions across your workspace."
        actions={
          <Button
            onClick={() => {
              setSelectedRuleset(null);
              setIsBuilderOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>New Rule</span>
          </Button>
        }
      />

      {/* Main Content */}
      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Clean Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search rules..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-8 px-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="h-8 px-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">All types</option>
              <option value="VALIDATION">Validation Policies</option>
              <option value="FUNCTION">Callable Functions (UDF)</option>
              <option value="SCORING">Scoring Rules</option>
            </select>
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: `All (${counts.all})` },
              { id: 'global', label: `Global (${counts.global})` },
              { id: 'module', label: `Module-Bound (${counts.module})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  scopeFilter === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rules Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={ShieldCheck} label="Loading rules..." />
        ) : filteredRulesets.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={search || statusFilter !== 'all' ? 'No rules match your filter' : 'No rules created yet'}
            description={
              search || statusFilter !== 'all'
                ? 'Try clearing your search or status filter.'
                : 'Create your first rule to protect data quality, enforce approval limits, or validate form submissions.'
            }
            action={{
              label: 'New Rule',
              onClick: () => {
                setSelectedRuleset(null);
                setIsBuilderOpen(true);
              },
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredRulesets.map((ruleset) => {
              const isGlobal = ruleset.scope === 'GLOBAL';
              const st = (ruleset.status || 'ACTIVE').toUpperCase();
              const modeInfo = getRuleModeInfo(ruleset);
              return (
                <BuilderLibraryCard
                  key={ruleset.id}
                  icon={<ShieldCheck size={16} />}
                  title={ruleset.name}
                  subtitle={isGlobal ? 'Global rule' : ruleset.moduleName || 'Module rule'}
                  description={ruleset.description || 'No description added.'}
                  onClick={() => {
                    setSelectedRuleset(ruleset);
                    setIsBuilderOpen(true);
                  }}
                  badge={
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'text-[10px] font-medium px-2 py-0.5 rounded-full',
                          st === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : st === 'PAUSED'
                              ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
                              : st === 'DRAFT'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-500'
                        )}
                      >
                        {st === 'ACTIVE' ? 'Active' : st === 'PAUSED' ? 'Paused' : st === 'DRAFT' ? 'Draft' : 'Archived'}
                      </span>
                      {st !== 'ARCHIVED' && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={st === 'ACTIVE'}
                          disabled={togglingId === ruleset.id}
                          onClick={(e) => handleTogglePause(e, ruleset)}
                          title={st === 'ACTIVE' ? 'Temporarily pause this rule' : 'Activate this rule'}
                          className={cn(
                            'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50',
                            st === 'ACTIVE' ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
                          )}
                        >
                          <span
                            className={cn(
                              'inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform',
                              st === 'ACTIVE' ? 'translate-x-3.5' : 'translate-x-0.5'
                            )}
                          />
                        </button>
                      )}
                    </div>
                  }
                  actions={
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => handleOpenWhereUsed(e, ruleset)}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                        title="Where Used"
                      >
                        <Layers size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(e, ruleset)}
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Delete Rule"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  }
                  footerLeft={
                    ruleset.ruleType === 'FUNCTION' && ruleset.slug ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard?.writeText(`RULE("${ruleset.slug}")`);
                          toast.success(`Copied RULE("${ruleset.slug}")`);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 text-[10px] font-mono hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer"
                        title="Click to copy RULE(...) snippet"
                      >
                        RULE(&quot;{ruleset.slug}&quot;)
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                        {modeInfo.icon}
                        <span>{modeInfo.label}</span>
                      </span>
                    )
                  }
                  footerRight={
                    <span className="text-[11px] text-zinc-400">
                      {ruleset.ruleType === 'FUNCTION'
                        ? 'Callable UDF'
                        : ruleset.sweepSchedule && ruleset.sweepSchedule !== 'off'
                          ? `Order ${ruleset.priority ?? 100} · ${ruleset.sweepSchedule} sweep`
                          : `Order ${ruleset.priority ?? 100}`}
                    </span>
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Fullscreen Single-Header Studio Shell (No double header!) */}
      <BuilderOverlayShell
        isOpen={isBuilderOpen}
        onEscape={() => {
          if (!showUnsavedModal) requestCloseStudio();
        }}
        onBackdropClick={() => {
          if (!showUnsavedModal) requestCloseStudio();
        }}
        loaderLabel="Loading Rules Studio..."
        loaderIcon={ShieldCheck}
      >
        <ValidationBuilder
          initialRuleset={selectedRuleset || undefined}
          onDirtyChange={setIsValidationDirty}
          saveActionRef={saveActionRef}
          onClose={requestCloseStudio}
          builderContext={{
            mode: 'global',
            onSaveSuccess: () => {
              toast.success('Rule saved');
              setShowUnsavedModal(false);
              setIsValidationDirty(false);
              setIsBuilderOpen(false);
              setSelectedRuleset(null);
              fetchRulesets();
            },
          }}
        />
      </BuilderOverlayShell>

      {/* Unified Unsaved Changes Modal */}
      {showUnsavedModal && (
        <UnsavedChangesModal
          isOpen={showUnsavedModal}
          entityName={selectedRuleset?.name || 'rule'}
          isSaving={isSavingOnExit}
          onSaveAndExit={handleSaveAndExit}
          onDiscardAndExit={closeStudio}
          onCancel={() => setShowUnsavedModal(false)}
        />
      )}

      {/* Where Used Drawer */}
      <DependencyDrawer
        isOpen={Boolean(depsTarget)}
        onClose={() => setDepsTarget(null)}
        entityName={depsTarget?.name || ''}
        entityType="Rule"
        dependencies={depsItems}
      />

      {/* Delete Confirmation with Impact Awareness */}
      <DeleteConfirmationModal
        isOpen={Boolean(rulesetToDelete)}
        onClose={() => {
          setRulesetToDelete(null);
          setDeleteDeps([]);
        }}
        onConfirm={confirmDeleteRuleset}
        title="Delete Rule"
        description={
          deleteDeps.length > 0
            ? `This rule is currently referenced by ${deleteDeps.length} ${deleteDeps.length === 1 ? 'item' : 'items'} (${deleteDeps.map((d) => d.name).join(', ')}). Deleting it will stop enforcement on those items and move it to the Recycling Bin.`
            : 'Are you sure you want to delete this rule? It will be moved to the Recycling Bin.'
        }
        itemName={rulesetToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
