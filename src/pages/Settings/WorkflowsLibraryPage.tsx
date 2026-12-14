import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { GitBranch, Plus, Search, Trash2, Layers, X, AlertCircle, RefreshCw } from 'lucide-react';
import { WorkflowEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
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
  const { session, user } = useAuth();
  const token = session?.access_token;
  const cacheKey = `workflows_${tenant?.id || 'default'}`;
  const [workflows, setWorkflows] = useState<WorkflowEntity[]>(() => builderCache.get<WorkflowEntity[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowEntity | null>(null);

  // RBAC / Developer licence check
  const { user: platformUser } = usePlatform() as any;
  const effectiveUser: any = platformUser || user;
  const canManageWorkflows = Boolean(
    !effectiveUser ||
      effectiveUser.isSuperAdmin ||
      effectiveUser.licenceType === 'Developer' ||
      String(effectiveUser.role || effectiveUser.user_metadata?.role || '').toLowerCase().includes('admin')
  );

  const fetchWorkflows = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/workflows`, {
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setWorkflows(next);
        builderCache.set(cacheKey, next);
      } else {
        const errBody = await res.json().catch(() => ({}));
        setLoadError(errBody.error || `Could not load workflows (HTTP ${res.status}).`);
      }
    } catch {
      setLoadError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
  }, [tenant?.id, token]);

  const location = useLocation();
  useEffect(() => {
    const state = location.state as any;
    if (state?.draftArtifact) {
      const draft = state.draftArtifact;
      const content = draft.content || draft.schema || draft;
      setSelectedWorkflow({
        id: `wf_${Date.now()}`,
        name: draft.name || 'Draft Workflow',
        description: draft.description || '',
        nodes: Array.isArray(content?.nodes) ? content.nodes : [],
        edges: Array.isArray(content?.edges) ? content.edges : [],
        tenantId: tenant?.id || '',
        isGlobal: !draft.moduleId,
        moduleId: draft.moduleId || undefined,
        status: 'DRAFT',
        version: 1,
      } as WorkflowEntity);
      setIsBuilderOpen(true);
      toast.info('Loaded workflow draft from Solution Studio');
    } else if (state?.attachConnectorId) {
      setSelectedWorkflow({
        id: `wf_${Date.now()}`,
        name: `${state.attachConnectorName || 'Connector'} Workflow`,
        description: `Automated workflow using ${state.attachConnectorName || 'Connector'}`,
        nodes: [
          { id: 'node_start', type: 'START', name: 'Trigger', position: { x: -140, y: 40 } },
          {
            id: 'node_conn',
            type: 'ACTION',
            name: `Run ${state.attachConnectorName || 'Connector'}`,
            config: { actionType: 'CALL_CONNECTOR', connectorId: state.attachConnectorId },
            position: { x: -140, y: 180 },
          },
          { id: 'node_end', type: 'END', name: 'Complete', position: { x: -140, y: 320 } },
        ],
        edges: [
          { id: 'e_1', source: 'node_start', target: 'node_conn' },
          { id: 'e_2', source: 'node_conn', target: 'node_end' },
        ],
        tenantId: tenant?.id || '',
        isGlobal: true,
        status: 'DRAFT',
        version: 1,
      } as WorkflowEntity);
      setIsBuilderOpen(true);
      toast.info(`Ready to configure "${state.attachConnectorName || 'Connector'}" in Workflow Studio`);
    }
  }, [location.state]);

  const [workflowToDelete, setWorkflowToDelete] = useState<WorkflowEntity | null>(null);
  const [deleteImpactWarning, setDeleteImpactWarning] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = async (e: React.MouseEvent, wf: WorkflowEntity) => {
    e.stopPropagation();
    setWorkflowToDelete(wf);
    setDeleteImpactWarning(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/workflows/${wf.id}/impact`, {
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const imp = await res.json();
        const parts: string[] = [];
        if (imp.linkedModuleName) parts.push(`linked to Module "${imp.linkedModuleName}"`);
        if (imp.activeRecordCount > 0) parts.push(`${imp.activeRecordCount} active record(s)`);
        if (imp.activeRunCount > 0) parts.push(`${imp.activeRunCount} in-flight run(s)`);
        if (parts.length > 0) {
          setDeleteImpactWarning(`Warning: This workflow is currently ${parts.join(', ')}. Deleting it will stop future transitions.`);
        }
      }
    } catch {
      // Non-fatal
    }
  };

  const confirmDeleteWorkflow = async () => {
    if (!workflowToDelete) return;
    const wf = workflowToDelete;
    setIsDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/workflows/${wf.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        toast.error(errBody.error || `Could not delete workflow (HTTP ${res.status})`);
        return;
      }

      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'WORKFLOW',
          itemId: wf.id,
          title: wf.name,
          subtitle: wf.description || `Workflow: ${wf.name}`,
          payload: wf,
        }).catch(() => {});
      }

      toast.success(`"${wf.name}" moved to Trash`);
      setWorkflows((prev) => {
        const next = prev.filter((w) => w.id !== wf.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch {
      toast.error('Failed to delete workflow due to a network error.');
    } finally {
      setIsDeleting(false);
      setWorkflowToDelete(null);
      setDeleteImpactWarning(null);
    }
  };

  const [filterTab, setFilterTab] = useState<'all' | 'global' | 'module'>('all');

  const filteredWorkflows = workflows.filter((w) => {
    const matchesSearch =
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      (w.description && w.description.toLowerCase().includes(search.toLowerCase())) ||
      (w.moduleName && w.moduleName.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;
    if (filterTab === 'global') return w.isGlobal;
    if (filterTab === 'module') return !w.isGlobal;
    return true;
  });

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Workflows"
        description="Design step-by-step approval processes, stage progressions, and automated actions across your workspace."
        actions={
          canManageWorkflows ? (
            <Button
              onClick={() => {
                setSelectedWorkflow(null);
                setIsBuilderOpen(true);
              }}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span>New Workflow</span>
            </Button>
          ) : undefined
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {loadError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={fetchWorkflows}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/30 font-medium flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} />
              Retry
            </button>
          </div>
        )}

        {/* Search & Filter Bar */}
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
              { id: 'global', label: 'Global Workflows' },
              { id: 'module', label: 'Module Workflows' },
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

        {/* Workflow Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={GitBranch} label="Loading workflows..." />
        ) : filteredWorkflows.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No workflows yet"
            description="Build visual workflows to guide records through stages, request approvals, and trigger automated actions."
            action={
              canManageWorkflows
                ? {
                    label: 'New Workflow',
                    onClick: () => {
                      setSelectedWorkflow(null);
                      setIsBuilderOpen(true);
                    },
                  }
                : undefined
            }
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredWorkflows.map((wf) => (
              <BuilderLibraryCard
                key={wf.id}
                icon={<GitBranch size={16} />}
                title={wf.name}
                description={wf.description || 'No description added yet.'}
                badge={
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      wf.isGlobal
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {wf.isGlobal ? 'Global' : wf.moduleName || 'Module'}
                  </span>
                }
                actions={
                  canManageWorkflows ? (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(e, wf)}
                      className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Delete Workflow"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : undefined
                }
                footerLeft={
                  <span className="inline-flex items-center gap-1">
                    <Layers size={12} />
                    {wf.nodes?.length || 0} {wf.nodes?.length === 1 ? 'step' : 'steps'}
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

      {/* Standalone Workflow Studio Overlay (Single Top Bar via BuilderOverlayShell) */}
      {isBuilderOpen && (
        <WorkflowBuilder
          initialWorkflow={selectedWorkflow || undefined}
          onClose={() => {
            setIsBuilderOpen(false);
            setSelectedWorkflow(null);
          }}
          builderContext={{
            mode: 'global',
            onSaveSuccess: (_id, savedWf) => {
              toast.success(`Workflow "${savedWf.name}" saved`);
              fetchWorkflows();
            },
          }}
        />
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(workflowToDelete)}
        onClose={() => {
          setWorkflowToDelete(null);
          setDeleteImpactWarning(null);
        }}
        onConfirm={confirmDeleteWorkflow}
        title="Delete Workflow"
        description={
          deleteImpactWarning ||
          'Are you sure you want to delete this workflow? It will be moved to Trash.'
        }
        itemName={workflowToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
