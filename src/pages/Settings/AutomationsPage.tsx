import React, { useState, useEffect, useMemo } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../../components/Builders/Common/StudioArtifactDetailsModal';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { AutomationsTab } from '../../components/Builder/AutomationsTab';
import { StudioAICopilotDrawer } from '../../components/Builders/Common/StudioAICopilotDrawer';
import { Zap, Plus, Trash2, Search, X, AlertCircle, RefreshCw } from 'lucide-react';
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
  const [deleteImpactWarning, setDeleteImpactWarning] = useState<string | null>(null);
  const [isDeletingRule, setIsDeletingRule] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAICopilot, setShowAICopilot] = useState(false);

  const selectedRule = useMemo(
    () => automations.find(a => a.id === selectedRuleId) || null,
    [automations, selectedRuleId]
  );

  const activeFields = useMemo(() => {
    const targetMod = modules?.find((m: any) => m.id === selectedRule?.moduleId);
    return targetMod ? flattenFields(targetMod.layout || []) : [];
  }, [modules, selectedRule?.moduleId]);

  const authHeaders = () => ({
    'x-tenant-id': tenant?.id || '',
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
  });

  const fetchAutomations = async () => {
    if (!builderCache.has('automations_all')) setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations`, {
        headers: authHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setAutomations(list);
        builderCache.set('automations_all', list);
      } else {
        const errBody = await res.json().catch(() => ({}));
        setLoadError(errBody.error || `Could not load automations (HTTP ${res.status}).`);
      }
    } catch {
      setLoadError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAutomations();
  }, [tenant?.id, session?.access_token]);

  // Keep AutomationsPage selection & cache synced when Aurora AI Copilot updates the active automation
  useEffect(() => {
    const onAiUpdated = (e: Event) => {
      const updated = (e as CustomEvent<{ automation?: any }>).detail?.automation;
      if (!updated?.id) return;
      setAutomations((prev) => {
        const next = prev.some((a) => a.id === updated.id)
          ? prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a))
          : selectedRuleId && String(selectedRuleId).startsWith('temp-')
          ? prev.map((a) => (a.id === selectedRuleId ? updated : a))
          : [...prev, updated];
        builderCache.set('automations_all', next);
        return next;
      });
      if (selectedRuleId && String(selectedRuleId).startsWith('temp-')) {
        setSelectedRuleId(updated.id);
      }
      setIsAutomationDirty(false);
    };
    window.addEventListener('aurora:automation-updated', onAiUpdated);
    return () => window.removeEventListener('aurora:automation-updated', onAiUpdated);
  }, [selectedRuleId]);

  // Sync deletions queued inside AutomationsTab back to the backend (with TrashService soft-delete)
  useEffect(() => {
    if (deletedAutomationIds.length === 0) return;
    const idsToDelete = [...deletedAutomationIds];
    setDeletedAutomationIds([]);
    Promise.all(
      idsToDelete.map(async (id) => {
        const res = await fetch(`${API_BASE_URL}/api/automations/${id}`, {
          method: 'DELETE',
          headers: authHeaders()
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to delete automation (HTTP ${res.status})`);
        }
      })
    )
      .then(() => {
        toast.success('Automation deleted');
        fetchAutomations();
      })
      .catch((err: any) => {
        toast.error(err?.message || 'Failed to delete automation');
        fetchAutomations();
      });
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

  const automationDetailsGuard = useArtifactDetailsGuard('Automation', selectedRule?.name || '');

  const handleSaveRule = async (rule: any, override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = automationDetailsGuard.ensureNamed('saving', (vals) => {
        void handleSaveRule(rule, vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? rule?.name ?? '').trim();
    const effectiveDescription = override?.description ?? rule?.description ?? '';
    if (!effectiveName) {
      toast.error('Automation name is required');
      return;
    }
    setIsSavingRule(true);
    try {
      const isNew = String(rule.id).startsWith('temp-') || rule.id === 'new';
      const url = isNew ? `${API_BASE_URL}/api/automations` : `${API_BASE_URL}/api/automations/${rule.id}`;
      const payload = {
        name: effectiveName,
        description: effectiveDescription,
        moduleId: rule.moduleId || null,
        inputs: rule.inputs || {},
        actions: rule.actions || [],
        triggers: rule.triggers || [],
        isActive: rule.isActive !== false,
        conditions: rule.conditions || null
      };
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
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

  const handleDeleteRule = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const rule = automations.find(a => a.id === id);
    if (!rule) return;
    setRuleToDelete(rule);
    setDeleteImpactWarning(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/${id}/impact`, { headers: authHeaders() });
      if (res.ok) {
        const imp = await res.json();
        const parts: string[] = [];
        if (imp.referencingWorkflows?.length > 0) {
          parts.push(`referenced by ${imp.referencingWorkflows.length} workflow(s): ${imp.referencingWorkflows.map((w: any) => w.name).join(', ')}`);
        }
        if (imp.recentRunCount > 0) parts.push(`${imp.recentRunCount} recorded run(s)`);
        if (parts.length > 0) {
          setDeleteImpactWarning(`Warning: This automation is ${parts.join(' and ')}. Deleting it will stop those triggers.`);
        }
      }
    } catch {
      // non-fatal
    }
  };

  const confirmDeleteRule = async () => {
    if (!ruleToDelete) return;
    setIsDeletingRule(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/${ruleToDelete.id}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || `Failed to delete automation (HTTP ${res.status})`);
        return;
      }
      await TrashService.softDelete({
        tenantId: tenant.id || '',
        token: session?.access_token,
        itemType: 'AUTOMATION',
        itemId: ruleToDelete.id,
        title: ruleToDelete.name,
        subtitle: ruleToDelete.description || `Automation: ${ruleToDelete.name}`,
        payload: ruleToDelete
      }).catch(() => {});
      if (selectedRuleId === ruleToDelete.id) {
        setSelectedRuleId(null);
        setIsStudioOpen(false);
      }
      toast.success(`"${ruleToDelete.name}" moved to Trash`);
      setRuleToDelete(null);
      setDeleteImpactWarning(null);
      fetchAutomations();
    } catch (err: any) {
      toast.error(err?.message || 'Network error while deleting automation');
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

  const automationLifecycle = useStudioLifecycle({
    studioType: 'automation',
    artifactId:
      isStudioOpen && selectedRule?.id && !String(selectedRule.id).startsWith('temp-')
        ? String(selectedRule.id)
        : null,
    artifactName: selectedRule?.name || 'Untitled Automation',
    isDirty: isAutomationDirty,
    getSnapshot: () => selectedRule || {},
    onPersistDraft: async () => {
      if (selectedRule) await handleSaveRule(selectedRule);
    },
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
            setShowAICopilot(false);
          }}
          isDirty={isAutomationDirty}
          onSave={selectedRule ? () => handleSaveRule(selectedRule) : undefined}
          isSaving={isSavingRule}
          onDiscardAndExit={() => {
            setIsAutomationDirty(false);
            setIsStudioOpen(false);
            setSelectedRuleId(null);
            setShowAICopilot(false);
            fetchAutomations();
          }}
          title={selectedRule ? selectedRule.name : 'New Automation'}
          builderName="Automations Studio"
          builderIcon={Zap}
          backLabel="Back to Automations"
          builderContext={{ mode: 'global' }}
          lifecycle={isStudioOpen && selectedRule ? automationLifecycle : undefined}
          artifactDetails={
            selectedRule
              ? {
                  artifactType: 'Automation',
                  name: selectedRule.name || '',
                  description: selectedRule.description || '',
                  placeholder: 'Untitled Automation',
                  promptOnLaunch: Boolean(
                    isStudioOpen && String(selectedRule.id).startsWith('temp-')
                  ),
                  onCancelCreate: () => {
                    const tempIdToRemove = selectedRule.id;
                    setAutomations((prev) => prev.filter((a) => a.id !== tempIdToRemove));
                    setIsStudioOpen(false);
                    setIsAutomationDirty(false);
                    setSelectedRuleId(null);
                    setShowAICopilot(false);
                  },
                  onUpdate: ({ name: nextName, description: nextDesc }) => {
                    setAutomations((prev) =>
                      prev.map((a) =>
                        a.id === selectedRule.id
                          ? { ...a, name: nextName, description: nextDesc }
                          : a
                      )
                    );
                    setIsAutomationDirty(true);
                  },
                  externalOpen: automationDetailsGuard.isGuardOpen,
                  externalPromptMessage: automationDetailsGuard.guardPromptMessage,
                  onExternalConfirm: automationDetailsGuard.handleGuardConfirm,
                  onExternalClose: automationDetailsGuard.handleGuardClose,
                }
              : undefined
          }
        >
          <div className="h-full w-full flex min-h-0 overflow-hidden">
            <div className="flex-1 min-w-0 overflow-hidden">
              <AutomationsTab
                mode="global"
                moduleId={selectedRule?.moduleId || undefined}
                fields={activeFields}
                automations={automations}
                setAutomations={setAutomations}
                deletedAutomationIds={deletedAutomationIds}
                setDeletedAutomationIds={setDeletedAutomationIds}
                initialSelectedRuleId={selectedRuleId}
                onDirtyChange={setIsAutomationDirty}
                onToggleAICopilot={() => setShowAICopilot((prev) => !prev)}
                isAICopilotOpen={showAICopilot}
              />
            </div>
            <StudioAICopilotDrawer
              isOpen={showAICopilot}
              onClose={() => setShowAICopilot(false)}
              entityContext={{
                domain: 'automation_builder',
                id: selectedRule?.id || 'automation_studio',
                title: selectedRule?.name || 'Automations Studio',
                status: selectedRule?.isActive === false ? 'PAUSED' : 'ACTIVE',
                keyAttributes: {
                  automationId: selectedRule?.id || null,
                  moduleId: selectedRule?.moduleId || null,
                  triggers: selectedRule?.triggers || [],
                  conditions: selectedRule?.conditions || null,
                  actions: Array.isArray(selectedRule?.actions) ? selectedRule.actions : [],
                  actionCount: Array.isArray(selectedRule?.actions) ? selectedRule.actions.length : 0,
                },
              }}
            />
          </div>
        </InContextBuilderModal>

        <DeleteConfirmationModal
          isOpen={Boolean(ruleToDelete)}
          onClose={() => {
            setRuleToDelete(null);
            setDeleteImpactWarning(null);
          }}
          onConfirm={confirmDeleteRule}
          title="Delete Automation"
          description={
            deleteImpactWarning ||
            'Are you sure you want to delete this automation? It will be moved to Trash.'
          }
          itemName={ruleToDelete?.name}
          isDeleting={isDeletingRule}
        />
      </div>
    </div>
  );
};
