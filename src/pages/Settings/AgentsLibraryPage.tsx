import React, { useState, useEffect, useMemo } from 'react';
import { 
  Bot, 
  Plus, 
  Search, 
  Trash2, 
  Wrench, 
  Copy,
  X 
} from 'lucide-react';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { toast } from 'sonner';
import { AgentBlueprint } from '../../types/agent';
import { NewAgentModal } from '../../components/Modals/NewAgentModal';
import { AgentBuilderStudio } from '../../components/Builders/AgentBuilder/AgentBuilderStudio';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useUsers } from '../../hooks/useUsers';
import { builderCache } from '../../utils/builderCache';
import { createDefaultAgentBlueprint } from '../../services/agentBuilderService';

export const AgentsLibraryPage: React.FC = () => {
  const { tenant, refreshMembers, isLoading } = usePlatform();
  const { members, loading: membersLoading } = useUsers();
  const cacheKey = `agents_${tenant?.id || 'default'}`;

  const [agents, setAgents] = useState<AgentBlueprint[]>(() => {
    const cached = builderCache.get<AgentBlueprint[]>(cacheKey) || [];
    // Filter out any template seeds
    return cached.filter(a => a && !a.id.startsWith('agent_tpl_'));
  });

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT'>('ALL');

  // Studio & Modal states
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentBlueprint | null>(null);
  const [agentToDelete, setAgentToDelete] = useState<AgentBlueprint | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync synthetic workforce members into agent blueprints if any exist
  useEffect(() => {
    if (members && members.length > 0) {
      const syntheticMembers = members.filter(m => m.isSynthetic);
      setAgents(prev => {
        // Clean out any lingering template seeds
        const nonTemplates = prev.filter(a => !a.id.startsWith('agent_tpl_'));
        const merged = [...nonTemplates];

        syntheticMembers.forEach(m => {
          const mName = m.name || `${m.firstName || ''} ${m.familyName || ''}`.trim() || (m as any).agentConfig?.name || 'Digital Coworker';
          const existingIdx = merged.findIndex(a => a.id === m.id || a.name === mName);
          if (existingIdx === -1) {
            const blueprintFromConfig = (m as any).agentConfig;
            merged.push(
              blueprintFromConfig ? {
                ...blueprintFromConfig,
                id: blueprintFromConfig.id || m.id,
                name: blueprintFromConfig.name || mName,
                status: blueprintFromConfig.status || 'ACTIVE'
              } : {
                ...createDefaultAgentBlueprint(mName),
                id: m.id,
                name: mName,
                roleTitle: m.role || 'Digital Coworker',
                status: 'ACTIVE',
                workforceMapping: {
                  assignedMemberId: m.id,
                  role: m.role,
                  licenceType: m.licenceType || 'AI Agent Seat'
                }
              }
            );
          }
        });
        builderCache.set(cacheKey, merged);
        return merged;
      });
    }
  }, [members, cacheKey]);

  const filteredAgents = useMemo(() => {
    return agents.filter(agent => {
      const name = agent.name || '';
      const role = agent.roleTitle || '';
      const desc = agent.description || '';
      const matchesSearch = 
        name.toLowerCase().includes(search.toLowerCase()) ||
        role.toLowerCase().includes(search.toLowerCase()) ||
        desc.toLowerCase().includes(search.toLowerCase());

      if (activeFilter === 'ACTIVE') return matchesSearch && agent.status === 'ACTIVE';
      if (activeFilter === 'DRAFT') return matchesSearch && agent.status === 'DRAFT';
      return matchesSearch;
    });
  }, [agents, search, activeFilter]);

  const handleCreateNew = () => {
    setIsNewModalOpen(true);
  };

  const handleSelectBlank = () => {
    setSelectedAgent(createDefaultAgentBlueprint());
    setIsNewModalOpen(false);
    setIsStudioOpen(true);
  };

  const handleSelectTemplate = (template: AgentBlueprint) => {
    setSelectedAgent({
      ...template,
      id: `agent_${Date.now()}`
    });
    setIsNewModalOpen(false);
    setIsStudioOpen(true);
  };

  const handleEditAgent = (agent: AgentBlueprint) => {
    setSelectedAgent(agent);
    setIsStudioOpen(true);
  };

  const handleDuplicateAgent = (e: React.MouseEvent, agent: AgentBlueprint) => {
    e.stopPropagation();
    const duplicated: AgentBlueprint = {
      ...agent,
      id: `agent_${Date.now()}`,
      name: `${agent.name} (Copy)`,
      status: 'DRAFT',
      updatedAt: new Date().toISOString()
    };
    setAgents(prev => {
      const next = [duplicated, ...prev];
      builderCache.set(cacheKey, next);
      return next;
    });
    toast.success(`Duplicated "${agent.name}"`);
  };

  const handleDeleteAgent = (e: React.MouseEvent, agent: AgentBlueprint) => {
    e.stopPropagation();
    setAgentToDelete(agent);
  };

  const confirmDelete = async () => {
    if (!agentToDelete) return;
    setIsDeleting(true);
    try {
      setAgents(prev => {
        const next = prev.filter(a => a.id !== agentToDelete.id);
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`Agent "${agentToDelete.name}" removed`);
    } finally {
      setIsDeleting(false);
      setAgentToDelete(null);
    }
  };

  const handleDeploySuccess = (deployedAgent: AgentBlueprint) => {
    setAgents(prev => {
      const idx = prev.findIndex(a => a.id === deployedAgent.id);
      let next: AgentBlueprint[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = deployedAgent;
      } else {
        next = [deployedAgent, ...prev];
      }
      builderCache.set(cacheKey, next);
      return next;
    });
    setIsStudioOpen(false);
    refreshMembers();
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized PageHeader matching Forms, Workflows, Queues & Solutions */}
      <PageHeader
        title="Agents"
        description="Centralized hub for designing, grounding with knowledge, and deploying autonomous AI agents across your workspace."
        actions={
          <Button
            onClick={handleCreateNew}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Search & Scope Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search agents..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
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
              { id: 'DRAFT', label: 'Drafts' }
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setActiveFilter(mode.id as any)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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

        {/* Agent Cards Grid or Empty State */}
        {(isLoading || membersLoading) && agents.length === 0 ? (
          <BuilderLibraryLoader icon={Bot} label="Loading agents..." />
        ) : filteredAgents.length === 0 ? (
          <EmptyState
            icon={Bot}
            title={search ? "No agents match your search" : "No agents created yet"}
            description={
              search 
                ? "Try searching for a different keyword or clear your search query." 
                : "Construct your first autonomous coworker to triage records, execute connector tools, and automate platform actions."
            }
            action={{
              label: "Create Agent",
              onClick: handleCreateNew
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredAgents.map((agent) => {
              const activeToolsCount = agent.tools?.filter(t => t.enabled).length || 0;

              return (
                <BuilderLibraryCard
                  key={agent.id}
                  icon={<Bot size={16} />}
                  title={agent.name}
                  subtitle={agent.roleTitle || undefined}
                  description={agent.description || 'No description provided.'}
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
                    <span className="inline-flex items-center gap-1">
                      <Wrench size={11} />
                      {activeToolsCount} {activeToolsCount === 1 ? 'tool' : 'tools'}
                    </span>
                  }
                  footerRight={
                    <span>{agent.modelConfig?.model || 'Gemini'}</span>
                  }
                  onClick={() => handleEditAgent(agent)}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* New Agent Modal */}
      <NewAgentModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSelectBlank={handleSelectBlank}
        onSelectTemplate={handleSelectTemplate}
      />

      {/* Delete Confirmation Modal */}
      {agentToDelete && (
        <DeleteConfirmationModal
          isOpen={Boolean(agentToDelete)}
          onClose={() => setAgentToDelete(null)}
          onConfirm={confirmDelete}
          title="Delete Agent"
          description={`Are you sure you want to delete "${agentToDelete.name}"? This will remove the agent from workforce handovers and workflow triggers.`}
          isDeleting={isDeleting}
        />
      )}

      {/* Fullscreen Agent Builder Studio */}
      {isStudioOpen && (
        <AgentBuilderStudio
          initialAgent={selectedAgent}
          onClose={() => setIsStudioOpen(false)}
          onDeploySuccess={handleDeploySuccess}
        />
      )}
    </div>
  );
};
