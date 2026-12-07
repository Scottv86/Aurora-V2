import React, { useState, useEffect, useMemo } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { AutomationsTab } from '../../components/Builder/AutomationsTab';
import { Zap, Plus, Trash2, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { TrashService } from '../../services/trashService';
import { flattenFields } from '../../lib/utils';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { builderCache } from '../../utils/builderCache';

export const AutomationsPage: React.FC = () => {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();

  const [automations, setAutomations] = useState<any[]>(() => builderCache.get<any[]>('automations_all') || []);
  const [deletedAutomationIds, setDeletedAutomationIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(() => !builderCache.has('automations_all'));
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<'ALL' | 'GLOBAL' | 'LOCAL'>('ALL');
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [isAutomationDirty, setIsAutomationDirty] = useState(false);
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<any | null>(null);
  const [isDeletingRule, setIsDeletingRule] = useState(false);

  const selectedRule = useMemo(
    () => automations.find(a => a.id === selectedRuleId) || null,
    [automations, selectedRuleId]
  );

  const activeFields = useMemo(() => {
    const targetMod = modules?.find((m: any) => m.id === selectedRule?.moduleId);
    return targetMod ? flattenFields(targetMod.layout || []) : [];
  }, [modules, selectedRule?.moduleId]);

  const fetchAutomations = async () => {
    if (!builderCache.has('automations_all')) setLoading(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
      const res = await fetch(`${API_BASE_URL}/api/automations`, {
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setAutomations(list);
        builderCache.set('automations_all', list);
      }
    } catch (err) {
      console.error('Error fetching automations:', err);
      toast.error('Failed to load automations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAutomations();
  }, [tenant?.id]);

  // Sync deletions queued inside AutomationsTab back to the backend
  useEffect(() => {
    if (deletedAutomationIds.length === 0) return;
    const idsToDelete = [...deletedAutomationIds];
    setDeletedAutomationIds([]);
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
    Promise.all(
      idsToDelete.map(id =>
        fetch(`${API_BASE_URL}/api/automations/${id}`, {
          method: 'DELETE',
          headers: {
            'x-tenant-id': tenant.id || '',
            'Authorization': `Bearer ${token}`
          }
        })
      )
    )
      .then(() => fetchAutomations())
      .catch(err => console.error('Failed to delete automation:', err));
  }, [deletedAutomationIds]);

  const handleCreateRule = () => {
    const tempId = `temp-${Date.now()}`;
    const defaultModuleId = modules?.[0]?.id || null;
    const newRule: any = {
      id: tempId,
      name: 'New Automation',
      description: '',
      moduleId: defaultModuleId,
      scope: defaultModuleId ? 'LOCAL' : 'GLOBAL',
      inputs: { visualConditions: [], conditionMatchType: 'AND' },
      actions: [],
      triggers: [{ type: 'MODULE_EVENT', on: 'RECORD_CREATED', moduleId: defaultModuleId }],
      isActive: true,
      conditions: null
    };
    setAutomations(prev => [...prev, newRule]);
    setSelectedRuleId(tempId);
    setIsAutomationDirty(true);
    setIsStudioOpen(true);
  };

  const handleSaveRule = async (rule: any) => {
    if (!rule?.name?.trim()) {
      toast.error('Automation name is required');
      return;
    }
    setIsSavingRule(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
      const isNew = String(rule.id).startsWith('temp-') || rule.id === 'new';
      const url = isNew ? `${API_BASE_URL}/api/automations` : `${API_BASE_URL}/api/automations/${rule.id}`;
      const payload = {
        name: rule.name.trim(),
        description: rule.description || '',
        moduleId: rule.moduleId || null,
        inputs: rule.inputs || {},
        actions: rule.actions || [],
        triggers: rule.triggers || [],
        isActive: rule.isActive !== false,
        conditions: rule.conditions || null
      };
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to save automation');
      }
      const saved = await res.json();
      setIsAutomationDirty(false);
      toast.success(isNew ? 'Automation created' : 'Automation saved');
      if (isNew && saved?.id) {
        setAutomations(prev => prev.map(a => (a.id === rule.id ? saved : a)));
        setSelectedRuleId(saved.id);
      } else {
        await fetchAutomations();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error saving automation');
    } finally {
      setIsSavingRule(false);
    }
  };

  const handleDeleteRule = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const rule = automations.find(a => a.id === id);
    if (rule) setRuleToDelete(rule);
  };

  const confirmDeleteRule = async () => {
    if (!ruleToDelete) return;
    setIsDeletingRule(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
      await TrashService.softDelete({
        tenantId: tenant.id || '',
        token: session?.access_token,
        itemType: 'AUTOMATION',
        itemId: ruleToDelete.id,
        title: ruleToDelete.name,
        subtitle: ruleToDelete.description || `Automation: ${ruleToDelete.name}`,
        payload: ruleToDelete
      });
      await fetch(`${API_BASE_URL}/api/automations/${ruleToDelete.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      }).catch(() => {});
      if (selectedRuleId === ruleToDelete.id) {
        setSelectedRuleId(null);
        setIsStudioOpen(false);
      }
      toast.success('Automation moved to Recycling Bin');
      setRuleToDelete(null);
      fetchAutomations();
    } catch (err: any) {
      toast.error(err?.message || 'Error deleting automation');
    } finally {
      setIsDeletingRule(false);
    }
  };

  const filteredCatalogRules = automations.filter(rule => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (rule.name || '').toLowerCase().includes(q) ||
      (rule.description || '').toLowerCase().includes(q);
    if (filterScope === 'GLOBAL') return matchesSearch && (!rule.moduleId || rule.scope === 'GLOBAL');
    if (filterScope === 'LOCAL') return matchesSearch && Boolean(rule.moduleId) && rule.scope !== 'GLOBAL';
    return matchesSearch;
  });

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Automations"
        description="Design visual trigger conditions, automated actions, and multi-step workflow rules."
        actions={
          <Button
            onClick={handleCreateRule}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search automations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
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

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg w-full sm:w-auto">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'GLOBAL', label: 'Global' },
              { id: 'LOCAL', label: 'Local' }
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setFilterScope(mode.id as any)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filterScope === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <BuilderLibraryLoader icon={Zap} label="Loading automations..." />
        ) : filteredCatalogRules.length === 0 ? (
          <EmptyState
            icon={Zap}
            title="No automations found"
            description="Design visual trigger conditions, automated actions, and multi-step background workflow rules."
            action={{ label: 'Create', onClick: handleCreateRule }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredCatalogRules.map((rule) => {
              const isGlobal = !rule.moduleId || rule.scope === 'GLOBAL';
              const targetMod = !isGlobal
                ? modules?.find((m: any) => m.id === rule.moduleId)
                : undefined;
              const actionCount = rule.actions?.length || 0;

              return (
                <BuilderLibraryCard
                  key={rule.id}
                  icon={<Zap size={16} />}
                  title={rule.name}
                  subtitle={targetMod?.name}
                  description={rule.description || 'No description provided.'}
                  badge={
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        isGlobal
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {isGlobal ? 'Global' : 'Local'}
                    </span>
                  }
                  actions={
                    <button
                      type="button"
                      onClick={(e) => handleDeleteRule(rule.id, e)}
                      className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Delete Rule"
                    >
                      <Trash2 size={13} />
                    </button>
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-1">
                      <Zap size={12} />
                      {actionCount} {actionCount === 1 ? 'action' : 'actions'}
                    </span>
                  }
                  footerRight={
                    <span
                      className={
                        rule.isActive === false
                          ? 'text-zinc-400 dark:text-zinc-500'
                          : 'text-emerald-600 dark:text-emerald-400 font-medium'
                      }
                    >
                      {rule.isActive === false ? 'Paused' : 'Active'}
                    </span>
                  }
                  onClick={() => {
                    setSelectedRuleId(rule.id);
                    setIsStudioOpen(true);
                  }}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}

        <InContextBuilderModal
          isOpen={isStudioOpen}
          onClose={() => {
            setIsStudioOpen(false);
            setIsAutomationDirty(false);
            setSelectedRuleId(null);
          }}
          isDirty={isAutomationDirty}
          onDiscardAndExit={() => {
            setIsAutomationDirty(false);
            setIsStudioOpen(false);
            setSelectedRuleId(null);
          }}
          title={selectedRule ? selectedRule.name : 'New Automation'}
          builderName="Automation Studio"
          builderIcon={Zap}
          backLabel="Back to Automations"
          builderContext={{ mode: 'global' }}
        >
          <div className="h-full w-full overflow-hidden">
            <AutomationsTab
              mode="global"
              moduleId={selectedRule?.moduleId || undefined}
              fields={activeFields}
              automations={automations}
              setAutomations={setAutomations}
              deletedAutomationIds={deletedAutomationIds}
              setDeletedAutomationIds={setDeletedAutomationIds}
              initialSelectedRuleId={selectedRuleId}
              onSaveRule={handleSaveRule}
              isSaving={isSavingRule}
              onDirtyChange={setIsAutomationDirty}
            />
          </div>
        </InContextBuilderModal>

        <DeleteConfirmationModal
          isOpen={Boolean(ruleToDelete)}
          onClose={() => setRuleToDelete(null)}
          onConfirm={confirmDeleteRule}
          title="Delete Automation"
          description="Are you sure you want to delete this automation rule? It will be moved to the Recycling Bin."
          itemName={ruleToDelete?.name}
          isDeleting={isDeletingRule}
        />
      </div>
    </div>
  );
};
