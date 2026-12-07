import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { GitBranch, Plus, Search, Trash2, Layers, X } from 'lucide-react';



import { WorkflowEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { WorkflowBuilder } from '../../components/Builders/WorkflowBuilder/WorkflowBuilder';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';

import { EmptyState } from '../../components/UI/EmptyState';
import { builderCache } from '../../utils/builderCache';

export const WorkflowsLibraryPage: React.FC = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;
  const cacheKey = `workflows_${tenant?.id || 'default'}`;
  const [workflows, setWorkflows] = useState<WorkflowEntity[]>(() => builderCache.get<WorkflowEntity[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isWorkflowDirty, setIsWorkflowDirty] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowEntity | null>(null);

  const fetchWorkflows = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/workflows`, {
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setWorkflows(next);
        builderCache.set(cacheKey, next);
      } else {
        if (!builderCache.has(cacheKey)) setWorkflows([]);
      }
    } catch (err) {
      console.error('Failed to fetch workflows:', err);
      if (!builderCache.has(cacheKey)) setWorkflows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
  }, [tenant?.id, token]);

  const location = useLocation();
  useEffect(() => {
    if (location.state?.draftArtifact) {
      const draft = location.state.draftArtifact;
      setSelectedWorkflow({
        id: `workflow_${Date.now()}`,
        name: draft.name || 'Draft Workflow from Solution',
        description: draft.description || '',
        schema: draft.schema || draft,
        tenantId: tenant?.id || 't1',
        isGlobal: true,
        status: 'PUBLISHED',
        version: 1
      } as unknown as WorkflowEntity);
      setIsBuilderOpen(true);
      toast.info('Loaded workflow draft from Solution Studio');
    }
  }, [location.state]);

  const [workflowToDelete, setWorkflowToDelete] = useState<WorkflowEntity | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent, wf: WorkflowEntity) => {
    e.stopPropagation();
    setWorkflowToDelete(wf);
  };

  const confirmDeleteWorkflow = async () => {
    if (!workflowToDelete) return;
    const wf = workflowToDelete;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'WORKFLOW',
          itemId: wf.id,
          title: wf.name,
          subtitle: wf.description || `Workflow: ${wf.name}`,
          payload: wf
        });
      }
      await fetch(`${API_BASE_URL}/api/workflows/${wf.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      }).catch(() => {});
      toast.success('Workflow moved to Recycling Bin');
      setWorkflows(prev => {
        const next = prev.filter(w => w.id !== wf.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err) {
      toast.error('Failed to delete workflow');
    } finally {
      setIsDeleting(false);
      setWorkflowToDelete(null);
    }
  };

  const [filterTab, setFilterTab] = useState<'all' | 'global' | 'module'>('all');

  const filteredWorkflows = workflows.filter(w => {
    const matchesSearch = w.name.toLowerCase().includes(search.toLowerCase()) || 
                          (w.description && w.description.toLowerCase().includes(search.toLowerCase())) ||
                          (w.moduleName && w.moduleName.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;
    if (filterTab === 'global') return w.isGlobal;
    if (filterTab === 'module') return !w.isGlobal;
    return true;
  });


  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized PageHeader matching Modules & Sites */}
      <PageHeader
        title="Workflows"
        description="Visual graph studio for building and managing automated process chains across your platform."
        actions={
          <Button
            onClick={() => {
              setSelectedWorkflow(null);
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
        {/* Compact Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search workflows..."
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
                <X size={12} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg w-full sm:w-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'global', label: 'Global Flows' },
              { id: 'module', label: 'Module Processes' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id as any)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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

        {/* Compact Google-Style Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={GitBranch} label="Loading workflows..." />
        ) : filteredWorkflows.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No workflows found"
            description="Create multi-node visual workflows, trigger automations, and manage business logic graphs."
            action={{
              label: "Create",
              onClick: () => {
                setSelectedWorkflow(null);
                setIsBuilderOpen(true);
              }
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredWorkflows.map((wf) => (
              <BuilderLibraryCard
                key={wf.id}
                icon={<GitBranch size={16} />}
                title={wf.name}
                description={wf.description || 'No description provided.'}
                badge={
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      wf.isGlobal
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {wf.isGlobal ? 'Global' : (wf.moduleName || 'Module')}
                  </span>
                }
                actions={
                  <button
                    type="button"
                    onClick={(e) => handleDeleteClick(e, wf)}
                    className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Delete Workflow"
                  >
                    <Trash2 size={13} />
                  </button>
                }
                footerLeft={
                  <span className="inline-flex items-center gap-1">
                    <Layers size={12} />
                    {wf.nodes?.length || 0} {wf.nodes?.length === 1 ? 'node' : 'nodes'}
                  </span>
                }
                onClick={() => {
                  setSelectedWorkflow(wf);
                  setIsBuilderOpen(true);
                }}
              />
            ))}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Standalone Workflow Builder Modal */}
      <InContextBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => {
          setIsBuilderOpen(false);
          setIsWorkflowDirty(false);
          setSelectedWorkflow(null);
        }}
        isDirty={isWorkflowDirty}
        onDiscardAndExit={() => {
          setIsWorkflowDirty(false);
          setIsBuilderOpen(false);
          setSelectedWorkflow(null);
        }}
        title={selectedWorkflow ? selectedWorkflow.name : 'New Workflow'}
        builderName="Workflow Studio"
        builderIcon={GitBranch}
        backLabel="Back to Workflows"
        builderContext={{ mode: 'global' }}
      >
        <WorkflowBuilder
          initialWorkflow={selectedWorkflow || undefined}
          onDirtyChange={setIsWorkflowDirty}
          builderContext={{
            mode: 'global',
            onSaveSuccess: (_id, savedWf) => {
              toast.success(`Workflow "${savedWf.name}" saved!`);
              setIsWorkflowDirty(false);
              setIsBuilderOpen(false);
              fetchWorkflows();
            }
          }}
        />
      </InContextBuilderModal>

      <DeleteConfirmationModal
        isOpen={Boolean(workflowToDelete)}
        onClose={() => setWorkflowToDelete(null)}
        onConfirm={confirmDeleteWorkflow}
        title="Delete Workflow"
        description="Are you sure you want to delete this workflow? It will be moved to the Recycling Bin."
        itemName={workflowToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
