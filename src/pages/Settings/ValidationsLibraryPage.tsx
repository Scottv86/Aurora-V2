import React, { useState, useEffect } from 'react';
import { ShieldCheck, Plus, Search, Trash2, X } from 'lucide-react';

import { ValidationRulesetEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { ValidationBuilder } from '../../components/Builders/ValidationBuilder/ValidationBuilder';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { BuilderLibraryGrid, BuilderLibraryCard } from '../../components/Builders/Common/BuilderLibraryCard';

import { EmptyState } from '../../components/UI/EmptyState';
import { builderCache } from '../../utils/builderCache';

export const ValidationsLibraryPage: React.FC = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;
  const cacheKey = `validations_${tenant?.id || 'default'}`;
  const [rulesets, setRulesets] = useState<ValidationRulesetEntity[]>(() => builderCache.get<ValidationRulesetEntity[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isValidationDirty, setIsValidationDirty] = useState(false);
  const [selectedRuleset, setSelectedRuleset] = useState<ValidationRulesetEntity | null>(null);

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
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setRulesets(next);
        builderCache.set(cacheKey, next);
      } else {
        if (!builderCache.has(cacheKey)) setRulesets([]);
      }
    } catch (err) {
      console.error('Failed to fetch validation rulesets:', err);
      if (!builderCache.has(cacheKey)) setRulesets([]);
    } finally {
      if (tenant?.id) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchRulesets();
  }, [tenant?.id, token]);

  const [rulesetToDelete, setRulesetToDelete] = useState<ValidationRulesetEntity | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent, ruleset: ValidationRulesetEntity) => {
    e.stopPropagation();
    setRulesetToDelete(ruleset);
  };

  const confirmDeleteRuleset = async () => {
    if (!rulesetToDelete) return;
    const ruleset = rulesetToDelete;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'VALIDATION',
          itemId: ruleset.id,
          title: ruleset.name,
          subtitle: ruleset.description || `Validation: ${ruleset.name}`,
          payload: ruleset
        });
      }
      await fetch(`${API_BASE_URL}/api/validations/${ruleset.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      }).catch(() => {});
      toast.success('Validation ruleset moved to Recycling Bin');
      setRulesets(prev => {
        const next = prev.filter(r => r.id !== ruleset.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err) {
      toast.error('Failed to delete validation ruleset');
    } finally {
      setIsDeleting(false);
      setRulesetToDelete(null);
    }
  };

  const [filterTab, setFilterTab] = useState<'all' | 'global' | 'module'>('all');

  const filteredRulesets = rulesets.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(search.toLowerCase()) || 
                          (r.description && r.description.toLowerCase().includes(search.toLowerCase())) ||
                          (r.moduleName && r.moduleName.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;
    if (filterTab === 'global') return r.scope === 'GLOBAL';
    if (filterTab === 'module') return r.scope !== 'GLOBAL';
    return true;
  });


  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized PageHeader matching Modules & Sites */}
      <PageHeader
        title="Rules"
        description="Create and maintain reusable field and cross-entity validation rulesets."
        actions={
          <Button
            onClick={() => {
              setSelectedRuleset(null);
              setIsBuilderOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'global', label: 'Global Rules' },
              { id: 'module', label: 'Module Rulesets' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Google-style Grid */}
        {loading ? (
          <BuilderLibraryGrid>
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[136px] rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </BuilderLibraryGrid>
        ) : filteredRulesets.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={search ? "No rules match your search" : "No rules found"}
            description={
              search
                ? "Try searching for a different keyword or clear your search query."
                : "Configure enterprise validation constraints, regex patterns, and compliance rulesets."
            }
            action={{
              label: "Create Rule",
              onClick: () => {
                setSelectedRuleset(null);
                setIsBuilderOpen(true);
              }
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredRulesets.map((ruleset) => {
              const ruleCount = ruleset.rules?.length || 0;
              const isGlobal = ruleset.scope === 'GLOBAL';
              return (
                <BuilderLibraryCard
                  key={ruleset.id}
                  icon={<ShieldCheck size={16} />}
                  title={ruleset.name}
                  subtitle={isGlobal ? 'Global ruleset' : ruleset.moduleName || 'Module-bound'}
                  description={ruleset.description || 'No description provided.'}
                  onClick={() => {
                    setSelectedRuleset(ruleset);
                    setIsBuilderOpen(true);
                  }}
                  badge={
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        isGlobal
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {isGlobal ? 'Global' : ruleset.moduleName || ruleset.scope || 'Module'}
                    </span>
                  }
                  actions={
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(e, ruleset)}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      title="Delete Ruleset"
                    >
                      <Trash2 size={13} />
                    </button>
                  }
                  footerLeft={
                    <span>
                      {ruleCount} {ruleCount === 1 ? 'rule' : 'rules'}
                    </span>
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Standalone Builder Modal */}
      <InContextBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => {
          setIsBuilderOpen(false);
          setIsValidationDirty(false);
          setSelectedRuleset(null);
        }}
        isDirty={isValidationDirty}
        onDiscardAndExit={() => {
          setIsValidationDirty(false);
          setIsBuilderOpen(false);
          setSelectedRuleset(null);
        }}
        title={selectedRuleset ? selectedRuleset.name : 'New Rule'}
        builderName="Rule Studio"
        builderIcon={ShieldCheck}
        backLabel="Back to Rules"
        builderContext={{ mode: 'global' }}
      >
        <ValidationBuilder
          initialRuleset={selectedRuleset || undefined}
          onDirtyChange={setIsValidationDirty}
          builderContext={{
            mode: 'global',
            onSaveSuccess: () => {
              toast.success('Validation ruleset saved!');
              setIsValidationDirty(false);
              setIsBuilderOpen(false);
              fetchRulesets();
            }
          }}
        />
      </InContextBuilderModal>

      <DeleteConfirmationModal
        isOpen={Boolean(rulesetToDelete)}
        onClose={() => setRulesetToDelete(null)}
        onConfirm={confirmDeleteRuleset}
        title="Delete Validation Ruleset"
        description="Are you sure you want to delete this validation ruleset? It will be moved to the Recycling Bin."
        itemName={rulesetToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
