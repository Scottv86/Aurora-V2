import React, { useState, useCallback, useMemo } from 'react';
import { GitBranch, FlaskConical, Sparkles, Rocket, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Workflow, WorkflowEntity, StandaloneBuilderContext } from '../../../types/platform';
import { WorkflowGraphEditor } from '../../Builder/Workflow/GraphEditor';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderOverlayShell } from '../Common/BuilderOverlayShell';
import { BuilderSaveButton } from '../Common/BuilderSaveButton';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { API_BASE_URL } from '../../../config';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';

export interface WorkflowBuilderProps {
  initialWorkflow?: Partial<WorkflowEntity>;
  builderContext: StandaloneBuilderContext;
  onSave?: (workflow: WorkflowEntity) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  onClose?: () => void;
  fields?: any[];
  /** When true (e.g. inside Solution Studio), saves purely to draft state without hitting live REST API */
  draftMode?: boolean;
  /** When true, omits BuilderOverlayShell (used when hosted inside InContextBuilderModal) */
  embedded?: boolean;
}

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  initialWorkflow,
  builderContext,
  onSave,
  onDirtyChange,
  onClose,
  fields = [],
  draftMode = false,
  embedded = false,
}) => {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;

  const [name, setName] = useState(initialWorkflow?.name || 'Untitled Workflow');
  const [description, setDescription] = useState(initialWorkflow?.description || '');
  const [associatedModuleId, setAssociatedModuleId] = useState<string>(
    initialWorkflow?.moduleId ||
      builderContext.parentModuleId ||
      (builderContext.hostType === 'module' ? builderContext.hostId || '' : '')
  );
  const [version, setVersion] = useState<number>(initialWorkflow?.version || 1);
  const [status, setStatus] = useState<string>(initialWorkflow?.status || (draftMode ? 'DRAFT' : 'PUBLISHED'));

  const defaultWorkflow: Workflow = useMemo(
    () => ({
      id: initialWorkflow?.id || `wf_${Date.now()}`,
      name: initialWorkflow?.name || 'Untitled Workflow',
      moduleId: initialWorkflow?.moduleId || undefined,
      nodes:
        initialWorkflow?.nodes && initialWorkflow.nodes.length > 0
          ? initialWorkflow.nodes
          : [
              { id: 'node_start', type: 'START', name: 'Trigger', position: { x: -140, y: 40 } },
              { id: 'node_end', type: 'END', name: 'Complete', position: { x: -140, y: 206 } },
            ],
      edges:
        initialWorkflow?.edges && initialWorkflow.edges.length > 0
          ? initialWorkflow.edges
          : [{ id: 'e_start_end', source: 'node_start', target: 'node_end' }],
    }),
    [initialWorkflow?.id]
  );

  const [currentWorkflow, setCurrentWorkflow] = useState<Workflow>(defaultWorkflow);

  // Undo / Redo history stack
  const [undoStack, setUndoStack] = useState<Workflow[]>([]);
  const [redoStack, setRedoStack] = useState<Workflow[]>([]);

  const [showDebugger, setShowDebugger] = useState(true);
  const [showAICopilot, setShowAICopilot] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [rightSidebarTab, setRightSidebarTab] = useState<'inspector' | 'debugger'>('inspector');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Publish & In-Flight Migration Policy Modal
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishNotes, setPublishNotes] = useState('');
  const [migrationPolicy, setMigrationPolicy] = useState<'keep_existing' | 'migrate_in_place'>('keep_existing');
  const [activeRunsCount, setActiveRunsCount] = useState<number>(0);

  const markDirty = useCallback(
    (dirty: boolean) => {
      setIsDirty(dirty);
      onDirtyChange?.(dirty);
    },
    [onDirtyChange]
  );

  React.useEffect(() => {
    if (initialWorkflow) {
      setName(initialWorkflow.name || 'Untitled Workflow');
      setDescription(initialWorkflow.description || '');
      setVersion(initialWorkflow.version || 1);
      setStatus(initialWorkflow.status || (draftMode ? 'DRAFT' : 'PUBLISHED'));
      setAssociatedModuleId(
        initialWorkflow.moduleId ||
          builderContext.parentModuleId ||
          (builderContext.hostType === 'module' ? builderContext.hostId || '' : '')
      );
      if (initialWorkflow.nodes && initialWorkflow.edges) {
        setCurrentWorkflow({
          id: initialWorkflow.id || `wf_${Date.now()}`,
          name: initialWorkflow.name || 'Untitled Workflow',
          moduleId: initialWorkflow.moduleId || undefined,
          nodes: initialWorkflow.nodes,
          edges: initialWorkflow.edges,
        });
      }
      setUndoStack([]);
      setRedoStack([]);
    }
    markDirty(false);
  }, [initialWorkflow?.id, builderContext.parentModuleId, builderContext.hostId, builderContext.hostType]);

  const handleWorkflowChange = useCallback(
    (updatedWf: Workflow) => {
      setUndoStack((prev) => [...prev.slice(-29), currentWorkflow]);
      setRedoStack([]);
      setCurrentWorkflow(updatedWf);
      markDirty(true);
    },
    [currentWorkflow, markDirty]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-29), currentWorkflow]);
    setCurrentWorkflow(previous);
    markDirty(true);
  }, [undoStack, currentWorkflow, markDirty]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-29), currentWorkflow]);
    setCurrentWorkflow(next);
    markDirty(true);
  }, [redoStack, currentWorkflow, markDirty]);

  const effectiveFields = React.useMemo(() => {
    if (fields && fields.length > 0) return fields;
    if (associatedModuleId) {
      const mod = (modules || []).find((m) => m.id === associatedModuleId);
      if (mod?.layout) return mod.layout;
    }
    return [];
  }, [fields, associatedModuleId, modules]);

  const isExistingPersistedId = Boolean(
    currentWorkflow.id && !currentWorkflow.id.startsWith('wf_') && !currentWorkflow.id.startsWith('workflow_')
  );

  const detailsGuard = useArtifactDetailsGuard('Workflow', name);

  const handleSaveWorkflow = async (override?: StudioArtifactDetailsValues): Promise<boolean> => {
    if (!override) {
      let allowed = false;
      allowed = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSaveWorkflow(vals);
      });
      if (!allowed) return false;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = override?.description ?? description;
    if (!effectiveName) {
      toast.error('Please enter a workflow name before saving.');
      return false;
    }
    setSaving(true);
    try {
      const effectiveModuleId =
        associatedModuleId ||
        builderContext.parentModuleId ||
        (builderContext.hostType === 'module' ? builderContext.hostId : undefined) ||
        undefined;

      const workflowEntity: WorkflowEntity = {
        id: currentWorkflow.id,
        tenantId: tenant?.id || initialWorkflow?.tenantId || '',
        moduleId: effectiveModuleId,
        name: effectiveName,
        description: effectiveDescription,
        isGlobal: !effectiveModuleId,
        triggerType: initialWorkflow?.triggerType || 'RECORD_EVENT',
        nodes: currentWorkflow.nodes,
        edges: currentWorkflow.edges,
        version,
        status: (draftMode ? 'DRAFT' : status || 'PUBLISHED') as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
      };

      if (draftMode) {
        markDirty(false);
        onSave?.(workflowEntity);
        builderContext.onSaveSuccess?.(workflowEntity.id, workflowEntity);
        return true;
      }

      const res = await fetch(`${API_BASE_URL}/api/workflows${isExistingPersistedId ? `/${currentWorkflow.id}` : ''}`, {
        method: isExistingPersistedId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(workflowEntity),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        toast.error(errBody.error || `Failed to save workflow (HTTP ${res.status})`);
        return false;
      }

      const saved = await res.json();
      setCurrentWorkflow((prev) => ({ ...prev, id: saved.id }));
      setVersion(saved.version || version);
      setStatus(saved.status || 'PUBLISHED');
      markDirty(false);
      onSave?.(saved);
      builderContext.onSaveSuccess?.(saved.id, saved);
      return true;
    } catch (err: any) {
      toast.error(err?.message || 'Network error while saving workflow');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPublishModal = async () => {
    if (isDirty) {
      const ok = await handleSaveWorkflow();
      if (!ok) return;
    }
    if (isExistingPersistedId) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/workflows/${currentWorkflow.id}/impact`, {
          headers: {
            'x-tenant-id': tenant?.id || '',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (res.ok) {
          const imp = await res.json();
          setActiveRunsCount((imp.activeRunCount || 0) + (imp.activeRecordCount || 0));
        }
      } catch {
        setActiveRunsCount(0);
      }
    }
    setPublishNotes('');
    setShowPublishModal(true);
  };

  const handleConfirmPublish = async () => {
    if (!isExistingPersistedId) return;
    setPublishing(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/workflows/${currentWorkflow.id}/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ notes: publishNotes, migrationPolicy }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to publish workflow');
        return;
      }
      const published = await res.json();
      setVersion(published.version || version + 1);
      setStatus('PUBLISHED');
      setShowPublishModal(false);
      toast.success(`Published v${published.version} of "${name}"`);
    } catch {
      toast.error('Failed to publish workflow');
    } finally {
      setPublishing(false);
    }
  };

  const handleRequestClose = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
      return;
    }
    onClose?.();
  };

  // Mutual exclusion for AI Copilot vs Properties on smaller viewports (matching Module Studio)
  const toggleAICopilot = () => {
    setShowAICopilot((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setShowDebugger(false);
      }
      return next;
    });
  };

  const lifecycle = useStudioLifecycle({
    studioType: 'workflow',
    artifactId: isExistingPersistedId ? currentWorkflow.id : null,
    artifactName: name || 'Untitled Workflow',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      description,
      associatedModuleId,
      nodes: currentWorkflow.nodes,
      edges: currentWorkflow.edges,
      status,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (snap.associatedModuleId !== undefined) setAssociatedModuleId(snap.associatedModuleId);
      if (snap.nodes || snap.edges) {
        setCurrentWorkflow((prev) => ({
          ...prev,
          name: snap.name || prev.name,
          nodes: snap.nodes ?? prev.nodes,
          edges: snap.edges ?? prev.edges,
        }));
      }
      markDirty(true);
    },
    onPersistDraft: async () => {
      await handleSaveWorkflow();
    },
    onAfterDeploy: async (ver) => {
      setVersion(ver.versionNumber);
      setStatus('PUBLISHED');
    },
  });

  const studioContent = (
    <div className="flex flex-col h-full w-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Single Unified Module-Studio-Style Top Bar */}
      <BuilderTopBar
        compact={draftMode || embedded}
        builderIcon={GitBranch}
        builderName={draftMode || embedded ? '' : 'Workflow Studio'}
        isDirty={isDirty}
        lifecycle={draftMode ? undefined : lifecycle}
        artifactDetails={{
          artifactType: 'Workflow',
          name,
          description,
          placeholder: 'Untitled Workflow',
          promptOnLaunch: !isExistingPersistedId && !draftMode,
          onCancelCreate: onClose,
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
            setCurrentWorkflow((prev) => ({ ...prev, name: nextName }));
            markDirty(true);
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        leftExtra={
          isExistingPersistedId && !draftMode ? (
            <button
              type="button"
              onClick={handleOpenPublishModal}
              className={cn(
                'hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer shrink-0',
                status === 'PUBLISHED'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              )}
              title="Manage workflow version & publish"
            >
              <span>v{version}</span>
              <span>·</span>
              <span>{status === 'PUBLISHED' ? 'Live' : status === 'ARCHIVED' ? 'Archived' : 'Draft'}</span>
            </button>
          ) : undefined
        }
        right={
          <div className="flex items-center gap-1.5">
            {builderContext.mode === 'global' && (
              <select
                value={associatedModuleId}
                onChange={(e) => {
                  setAssociatedModuleId(e.target.value);
                  markDirty(true);
                }}
                className="h-8 px-2.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer transition-colors max-w-[190px]"
                title="Link this workflow to a Module or run it globally"
              >
                <option value="">Global Workflow</option>
                <optgroup label="Custom Modules">
                  {(modules || [])
                    .filter((m) => (m as any).type !== 'PAGE')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Platform Modules">
                  {PLATFORM_MODULES.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                setRightSidebarTab('debugger');
                setShowDebugger(true);
              }}
              className={cn(
                'h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer',
                showDebugger && rightSidebarTab === 'debugger'
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Run dry-run simulation and inspect run history"
            >
              <FlaskConical size={14} className="text-indigo-500" />
              <span className="hidden lg:inline">Test & Runs</span>
            </button>

            <button
              type="button"
              onClick={toggleAICopilot}
              className={cn(
                'h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer',
                showAICopilot
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Open Aurora AI Copilot"
            >
              <Sparkles size={14} className="text-indigo-500" />
              <span className="hidden 2xl:inline">AI</span>
            </button>

            {!draftMode && isExistingPersistedId && (
              <button
                type="button"
                onClick={handleOpenPublishModal}
                className="h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                title="Publish a new version"
              >
                <Rocket size={13} className="text-indigo-500" />
                <span className="hidden md:inline">Publish</span>
              </button>
            )}

            <BuilderSaveButton
              onClick={() => handleSaveWorkflow()}
              isSaving={saving}
              hasChanges={isDirty || !isExistingPersistedId}
              title={draftMode ? 'Apply Draft' : 'Save Workflow'}
            />

            {!draftMode && !embedded && onClose && (
              <button
                type="button"
                onClick={handleRequestClose}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Close Workflow Studio"
              >
                <X size={16} />
              </button>
            )}
          </div>
        }
      />

      {/* Main Workspace: Canvas + Unified Studio AI Copilot Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 min-w-0 relative overflow-hidden">
          <WorkflowGraphEditor
            workflow={{ ...currentWorkflow, name, moduleId: associatedModuleId || undefined }}
            onChange={handleWorkflowChange}
            showDebugger={showDebugger}
            setShowDebugger={setShowDebugger}
            selectedNodeId={selectedNodeId}
            onNodeSelect={setSelectedNodeId}
            selectedEdgeId={selectedEdgeId}
            onEdgeSelect={setSelectedEdgeId}
            rightSidebarTab={rightSidebarTab}
            setRightSidebarTab={setRightSidebarTab}
            fields={effectiveFields}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
          />
        </div>

        {/* Unified Aurora AI Copilot Drawer (same engine as Module Studio & Solution Studio) */}
        <StudioAICopilotDrawer
          isOpen={showAICopilot}
          onClose={() => setShowAICopilot(false)}
          entityContext={{
            domain: 'workflow_builder',
            id: currentWorkflow.id,
            title: name,
            name,
            status,
            summary: `${currentWorkflow.nodes.length} steps, ${currentWorkflow.edges.length} connections`,
            keyAttributes: {
              workflowId: currentWorkflow.id,
              moduleId: associatedModuleId || null,
              nodeCount: currentWorkflow.nodes.length,
              edgeCount: currentWorkflow.edges.length,
              selectedNodeId,
              selectedEdgeId,
              nodes: currentWorkflow.nodes.map((n) => ({ id: n.id, type: n.type, name: n.name })),
            },
          }}
        />
      </div>

      {/* Publish & In-Flight Migration Policy Modal */}
      {showPublishModal && (
        <div className="fixed inset-0 z-[10060] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Publish v{version + 1} of {name}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Creates an immutable version snapshot and activates this workflow for new runs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {activeRunsCount > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                  <span>{activeRunsCount} active in-flight records or runs detected</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-200">
                    <input
                      type="radio"
                      name="migrationPolicy"
                      checked={migrationPolicy === 'keep_existing'}
                      onChange={() => setMigrationPolicy('keep_existing')}
                    />
                    <span>Let active runs finish on v{version} (Recommended)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-200">
                    <input
                      type="radio"
                      name="migrationPolicy"
                      checked={migrationPolicy === 'migrate_in_place'}
                      onChange={() => setMigrationPolicy('migrate_in_place')}
                    />
                    <span>Migrate active runs in-place to v{version + 1}</span>
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Release Notes (optional)</label>
              <input
                type="text"
                value={publishNotes}
                onChange={(e) => setPublishNotes(e.target.value)}
                placeholder="e.g. Added Manager Approval gate with 24h SLA"
                className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handleConfirmPublish}
                className="h-8 px-3.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 size={13} />
                {publishing ? 'Publishing...' : `Publish v${version + 1}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Guardrail */}
      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        entityName={name}
        isSaving={saving}
        onCancel={() => setShowUnsavedModal(false)}
        onDiscardAndExit={() => {
          setShowUnsavedModal(false);
          markDirty(false);
          onClose?.();
        }}
        onSaveAndExit={async () => {
          const ok = await handleSaveWorkflow();
          if (ok) {
            setShowUnsavedModal(false);
            onClose?.();
          }
        }}
      />
    </div>
  );

  if (draftMode || embedded) {
    return studioContent;
  }

  return (
    <BuilderOverlayShell
      isOpen
      onEscape={handleRequestClose}
      onBackdropClick={handleRequestClose}
      zIndex={10020}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
