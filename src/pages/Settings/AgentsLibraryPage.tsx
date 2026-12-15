import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Bot, Plus, Search, Trash2, Wrench, Copy, X } from 'lucide-react';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import { toast } from 'sonner';
import { AgentBlueprint } from '../../types/agent';
import { NewAgentModal } from '../../components/Modals/NewAgentModal';
import { AgentBuilderStudio } from '../../components/Builders/AgentBuilder/AgentBuilderStudio';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { builderCache } from '../../utils/builderCache';
import {
  createDefaultAgentBlueprint,
  normalizeAgentBlueprint,
  listAgents,
  duplicateAgent,
  deleteAgent,
  getAgentDependencies,
  AgentDependencyItem,
} from '../../services/agentBuilderService';

export const AgentsLibraryPage: React.FC = () => {
  const { tenant, refreshMembers, isLoading: platformLoading } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;
  const cacheKey = `agents_${tenant?.id || 'default'}`;

  const [agents, setAgents] = useState<AgentBlueprint[]>(() => {
    const cached = builderCache.get<AgentBlueprint[]>(cacheKey) || [];
    return cached.filter((a) => a && !a.id.startsWith('agent_tpl_'));
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT'>('ALL');

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentBlueprint | null>(null);

  const [agentToDelete, setAgentToDelete] = useState<AgentBlueprint | null>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<AgentDependencyItem[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadAgents = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const fetched = await listAgents(token, tenant.id);
      setAgents(fetched);
      builderCache.set(cacheKey, fetched);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load agents');
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, token, cacheKey]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const filteredAgents = useMemo(() => {
    return agents.filter((agent) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (agent.name || '').toLowerCase().includes(q) ||
        (agent.roleTitle || '').toLowerCase().includes(q) ||
        (agent.description || '').toLowerCase().includes(q);

      if (activeFilter === 'ACTIVE') return matchesSearch && agent.status === 'ACTIVE';
      if (activeFilter === 'DRAFT') return matchesSearch && agent.status === 'DRAFT';
      return matchesSearch;
    });
  }, [agents, search, activeFilter]);

  const handleCreateNew = () => setIsNewModalOpen(true);

  const handleSelectBlank = () => {
    setSelectedAgent(createDefaultAgentBlueprint());
    setIsNewModalOpen(false);
    setIsStudioOpen(true);
  };

  const handleSelectTemplate = (template: AgentBlueprint) => {
    setSelectedAgent(
      normalizeAgentBlueprint({
        ...template,
        id: `agent_draft_${Date.now()}`,
        status: 'DRAFT',
      })
    );
    setIsNewModalOpen(false);
    setIsStudioOpen(true);
  };

  const handleEditAgent = (agent: AgentBlueprint) => {
    setSelectedAgent(normalizeAgentBlueprint(agent));
    setIsStudioOpen(true);
  };

  const handleDuplicateAgent = async (e: React.MouseEvent, agent: AgentBlueprint) => {
    e.stopPropagation();
    try {
      const cloned = await duplicateAgent(agent.id, token, tenant?.id);
      setAgents((prev) => {
        const next = [cloned, ...prev];
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`Duplicated "${agent.name}"`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to duplicate agent');
    }
  };

  const handleDeleteAgent = async (e: React.MouseEvent, agent: AgentBlueprint) => {
    e.stopPropagation();
    setAgentToDelete(agent);
    setDeleteDependencies([]);
    try {
      const deps = await getAgentDependencies(agent.id, token, tenant?.id);
      setDeleteDependencies(deps);
    } catch {
      // Non-fatal
    }
  };

  const confirmDelete = async () => {
    if (!agentToDelete) return;
    setIsDeleting(true);
    try {
      await deleteAgent(agentToDelete.id, token, tenant?.id);
      setAgents((prev) => {
        const next = prev.filter((a) => a.id !== agentToDelete.id);
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`Deleted "${agentToDelete.name}"`);
      refreshMembers();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete agent');
    } finally {
      setIsDeleting(false);
      setAgentToDelete(null);
      setDeleteDependencies([]);
    }
  };

  const handleAgentSavedOrDeployed = (savedAgent: AgentBlueprint) => {
    setAgents((prev) => {
      const idx = prev.findIndex((a) => a.id === savedAgent.id);
      const next = idx >= 0 ? prev.map((a, i) => (i === idx ? savedAgent : a)) : [savedAgent, ...prev];
      builderCache.set(cacheKey, next);
      return next;
    });
    if (savedAgent.status === 'ACTIVE') {
      refreshMembers();
    }
  };

  const deleteDescription = useMemo(() => {
    if (!agentToDelete) return '';
    const base = `Are you sure you want to permanently delete "${agentToDelete.name}"? This also removes its linked workforce seat.`;
    if (deleteDependencies.length === 0) return base;
    const summary = deleteDependencies
      .slice(0, 4)
      .map((d) => `${d.type}: ${d.name}`)
      .join(', ');
    const extra = deleteDependencies.length > 4 ? ` (+${deleteDependencies.length - 4} more)` : '';
    return `${base} Warning: this agent is currently referenced by ${deleteDependencies.length} workspace item(s): ${summary}${extra}.`;
  }, [agentToDelete, deleteDependencies]);

  return (
    <StudioAccessGuard studioName="Agent Studio">
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
        <PageHeader
          title="Agents"
          description="Create, configure, test, and publish AI agents grounded in your workspace knowledge, Modules, and Connectors."
          actions={
            <Button
              onClick={handleCreateNew}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>New Agent</span>
            </Button>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Search & Status Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
              <input
                type="text"
                placeholder="Search agents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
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
                { id: 'ACTIVE', label: 'Active' },
                { id: 'DRAFT', label: 'Drafts' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setActiveFilter(mode.id as any)}
                  className={`flex-1 sm:flex-initial px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    activeFilter === mode.id
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid or Empty State */}
          {(platformLoading || loading) && agents.length === 0 ? (
            <BuilderLibraryLoader icon={Bot} label="Loading agents..." />
          ) : filteredAgents.length === 0 ? (
            <EmptyState
              icon={Bot}
              title={search ? 'No agents match your search' : 'No agents yet'}
              description={
                search
                  ? 'Try a different search term or clear your filter.'
                  : 'Create your first AI agent to answer questions from your knowledge base, look up Module records, and run approved actions.'
              }
              action={{
                label: 'New Agent',
                onClick: handleCreateNew,
              }}
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredAgents.map((agent) => {
                const activeToolsCount = agent.tools?.filter((t) => t.enabled).length || 0;
                const runCount = agent.analytics?.totalExecutions || 0;

                return (
                  <BuilderLibraryCard
                    key={agent.id}
                    icon={<Bot size={16} />}
                    title={agent.name}
                    subtitle={agent.roleTitle || undefined}
                    description={agent.description || 'No description added yet.'}
                    badge={
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                          agent.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {agent.status === 'ACTIVE' ? 'Active' : 'Draft'}
                      </span>
                    }
                    actions={
                      <>
                        <button
                          type="button"
                          onClick={(e) => handleDuplicateAgent(e, agent)}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Duplicate Agent"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteAgent(e, agent)}
                          className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                          title="Delete Agent"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    }
                    footerLeft={
                      <span className="inline-flex items-center gap-1.5">
                        <Wrench size={11} />
                        {activeToolsCount} {activeToolsCount === 1 ? 'tool' : 'tools'}
                        {runCount > 0 && <span className="text-zinc-400">• {runCount} runs</span>}
                      </span>
                    }
                    footerRight={<span>{agent.modelConfig?.model || 'gemini-2.5-flash'}</span>}
                    onClick={() => handleEditAgent(agent)}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        <NewAgentModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
          onSelectBlank={handleSelectBlank}
          onSelectTemplate={handleSelectTemplate}
        />

        {agentToDelete && (
          <DeleteConfirmationModal
            isOpen={Boolean(agentToDelete)}
            onClose={() => {
              setAgentToDelete(null);
              setDeleteDependencies([]);
            }}
            onConfirm={confirmDelete}
            title={
              deleteDependencies.length > 0
                ? 'Delete Agent (In Use)'
                : 'Delete Agent'
            }
            description={deleteDescription}
            isDeleting={isDeleting}
          />
        )}

        {isStudioOpen && (
          <AgentBuilderStudio
            initialAgent={selectedAgent}
            onClose={() => {
              setIsStudioOpen(false);
              loadAgents();
            }}
            onDeploySuccess={(deployed) => {
              handleAgentSavedOrDeployed(deployed);
            }}
          />
        )}
      </div>
    </StudioAccessGuard>
  );
};
