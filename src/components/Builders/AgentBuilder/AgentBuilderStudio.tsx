import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Bot,
  PanelLeftOpen,
  PanelLeftClose,
  PanelRightOpen,
  PanelRightClose,
  Download,
  Upload,
  Sparkles,
  GitBranch,
} from 'lucide-react';
import { AgentBlueprint } from '../../../types/agent';
import { getSharedSocket } from '../../../lib/socketClient';
import {
  normalizeAgentBlueprint,
  sanitizeBlueprintForExport,
  createAgent,
  updateAgent,
  getAgentDependencies,
  fetchWorkspaceResourcesForAgent,
  AgentWorkspaceResources,
} from '../../../services/agentBuilderService';
import { AgentKnowledgePanel } from './AgentKnowledgePanel';
import { AgentArchitectPanel } from './AgentArchitectPanel';
import { AgentSandboxStudio } from './AgentSandboxStudio';
import { ImportAgentModal } from '../../Modals/ImportAgentModal';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderSaveButton } from '../Common/BuilderSaveButton';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import { StudioAccessGuard } from '../Common/StudioAccessGuard';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
  isPlaceholderArtifactName,
} from '../Common/StudioArtifactDetailsModal';

export interface AgentBuilderStudioProps {
  initialAgent?: AgentBlueprint | null;
  onClose?: () => void;
  onDeploySuccess?: (agent: AgentBlueprint) => void;
  draftMode?: boolean;
  hostManagedDetails?: boolean;
  onSaveDraft?: (agent: AgentBlueprint) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export const AgentBuilderStudio: React.FC<AgentBuilderStudioProps> = ({
  initialAgent,
  onClose,
  onDeploySuccess,
  draftMode = false,
  hostManagedDetails = false,
  onSaveDraft,
  onDirtyChange,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const returnUrl = (location.state as any)?.returnUrl || searchParams.get('returnUrl');
  const { tenant, refreshMembers } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;

  const [blueprint, setBlueprint] = useState<AgentBlueprint>(() =>
    normalizeAgentBlueprint(initialAgent)
  );
  const [resources, setResources] = useState<AgentWorkspaceResources>({
    modules: [],
    connectors: [],
    workflows: [],
    queues: [],
    teams: [],
  });

  const [isLeftPaneCollapsed, setIsLeftPaneCollapsed] = useState(false);
  const [isRightPaneCollapsed, setIsRightPaneCollapsed] = useState(false);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [isDepsOpen, setIsDepsOpen] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  const isPersistedId = Boolean(
    blueprint.id && !blueprint.id.startsWith('agent_draft_') && !blueprint.id.startsWith('agent_imp_')
  );

  // Load real workspace Modules, Connectors, Workflows, Queues, and Teams
  useEffect(() => {
    if (!tenant?.id) return;
    let active = true;
    fetchWorkspaceResourcesForAgent(token, tenant.id).then((res) => {
      if (active) setResources(res);
    });
    return () => {
      active = false;
    };
  }, [tenant?.id, token]);

  // Live canvas hydration when Aurora AI updates this agent blueprint after user clicks Proceed
  useEffect(() => {
    const applyLiveAgent = (rawAgent: any) => {
      if (!rawAgent || typeof rawAgent !== 'object') return;
      if (blueprint.id && rawAgent.id && rawAgent.id !== blueprint.id) return;
      const normalized = normalizeAgentBlueprint(rawAgent);
      setBlueprint(normalized);
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success('Canvas updated by Aurora AI');
    };
    const onStudioUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.toolName !== 'manage_agent_profile') return;
      if (detail?.result?.id) applyLiveAgent(detail.result);
    };
    const sock = getSharedSocket();
    const onAgentSocket = (payload: any) => {
      if (payload?.agent) applyLiveAgent(payload.agent);
    };
    window.addEventListener('aurora:studio-updated', onStudioUpdated);
    sock.on('agent_updated', onAgentSocket);
    return () => {
      window.removeEventListener('aurora:studio-updated', onStudioUpdated);
      sock.off('agent_updated', onAgentSocket);
    };
  }, [blueprint.id, onDirtyChange]);

  const handleUpdateBlueprint = useCallback(
    (delta: Partial<AgentBlueprint>) => {
      setIsDirty(true);
      onDirtyChange?.(true);
      setBlueprint((prev) => ({
        ...prev,
        ...delta,
        updatedAt: new Date().toISOString(),
      }));
    },
    [onDirtyChange]
  );

  const detailsGuard = useArtifactDetailsGuard('Agent', blueprint.name);

  const persistBlueprintToBackend = async (
    targetBlueprint: AgentBlueprint
  ): Promise<AgentBlueprint> => {
    const alreadyPersisted = Boolean(
      targetBlueprint.id &&
        !targetBlueprint.id.startsWith('agent_draft_') &&
        !targetBlueprint.id.startsWith('agent_imp_')
    );
    if (alreadyPersisted) {
      return updateAgent(targetBlueprint.id, targetBlueprint, token, tenant?.id);
    }
    return createAgent(targetBlueprint, token, tenant?.id);
  };

  const handleSaveDraft = async (override?: StudioArtifactDetailsValues) => {
    if (!override && !hostManagedDetails) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSaveDraft(vals);
      });
      if (!ok) return;
    }

    const nextBlueprint: AgentBlueprint = override
      ? { ...blueprint, name: override.name, description: override.description }
      : blueprint;

    setIsSaving(true);
    try {
      if (draftMode) {
        onSaveDraft?.(nextBlueprint);
        setBlueprint(nextBlueprint);
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success(`Agent "${nextBlueprint.name}" updated in Solution draft.`);
        return;
      }

      const saved = await persistBlueprintToBackend(nextBlueprint);
      setBlueprint(saved);
      setIsDirty(false);
      onDirtyChange?.(false);
      onDeploySuccess?.(saved);
      toast.success(`Saved "${saved.name}"`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save agent');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportBlueprint = () => {
    const safeCopy = sanitizeBlueprintForExport(blueprint);
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(safeCopy, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `${(blueprint.name || 'agent').toLowerCase().replace(/\s+/g, '_')}_blueprint.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success(`Exported "${blueprint.name}" (credentials redacted)`);
  };

  const handleOpenDependencies = async () => {
    setIsDepsOpen(true);
    if (!isPersistedId) {
      setDependencies([]);
      return;
    }
    try {
      const raw = await getAgentDependencies(blueprint.id, token, tenant?.id);
      const mapped: DependencyItem[] = raw.map((d) => ({
        id: d.id,
        name: d.name,
        type:
          d.type.toLowerCase() === 'automation'
            ? 'automation'
            : d.type.toLowerCase() === 'agent'
              ? 'agent'
              : 'workspace',
        lastUpdated: d.detail,
      }));
      setDependencies(mapped);
    } catch {
      setDependencies([]);
    }
  };

  const performExit = () => {
    setIsDirty(false);
    setShowUnsavedConfirm(false);
    if (onClose) {
      onClose();
    } else if (returnUrl) {
      navigate(returnUrl);
    } else {
      navigate('/workspace/settings/platform-modules/agents');
    }
  };

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(performExit);

  const exitStudio = () => {
    if (draftMode) {
      performExit();
    } else {
      triggerExit(performExit);
    }
  };

  const handleClose = () => {
    if (isDirty) {
      setShowUnsavedConfirm(true);
    } else {
      exitStudio();
    }
  };

  const lifecycle = useStudioLifecycle({
    studioType: 'agent',
    artifactId: isPersistedId ? blueprint.id : null,
    artifactName: blueprint.name || 'Untitled Agent',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => blueprint,
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      setBlueprint(normalizeAgentBlueprint(snap));
      setIsDirty(true);
      onDirtyChange?.(true);
    },
    onPersistDraft: async () => {
      await handleSaveDraft();
    },
    onAfterDeploy: async (ver) => {
      try {
        if (blueprint.lastEvalSummary && blueprint.lastEvalSummary.passRate < 100) {
          toast.warning(
            `Published with ${blueprint.lastEvalSummary.passedCases}/${blueprint.lastEvalSummary.totalCases} eval tests passing — review failing cases in the Evals tab.`
          );
        }
        const activeBlueprint: AgentBlueprint = {
          ...blueprint,
          status: 'ACTIVE',
          version: ver.versionTag,
        };
        const saved = await persistBlueprintToBackend(activeBlueprint);
        setBlueprint(saved);
        setIsDirty(false);
        onDirtyChange?.(false);
        refreshMembers();
        onDeploySuccess?.(saved);
        toast.success(`Published "${saved.name}" (${ver.versionTag}) to your workspace`);
      } catch (err: any) {
        toast.error(err?.message || 'Failed to publish agent');
      }
    },
  });

  const aiEntityContext = useMemo(
    () => ({
      domain: 'agent_studio',
      id: blueprint.id,
      title: blueprint.name,
      status: blueprint.status,
      keyAttributes: {
        roleTitle: blueprint.roleTitle,
        model: blueprint.modelConfig.model,
        temperature: blueprint.modelConfig.temperature,
        enabledTools: blueprint.tools.filter((t) => t.enabled).map((t) => t.name),
        knowledgeSourcesCount: blueprint.knowledgeSources.length,
        readOnlyMode: blueprint.guardrails.readOnlyMode,
        requireHumanApproval: blueprint.guardrails.requireHumanApproval,
        queueAutoPilotEnabled: Boolean(blueprint.queueAutoPilot?.enabled),
      },
    }),
    [blueprint]
  );

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden font-sans text-zinc-900 dark:text-white">
      <ImportAgentModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={(imported) => {
          setBlueprint(normalizeAgentBlueprint(imported));
          setIsDirty(true);
          onDirtyChange?.(true);
        }}
      />

      <DependencyDrawer
        isOpen={isDepsOpen}
        onClose={() => setIsDepsOpen(false)}
        entityName={blueprint.name}
        entityType="Agent"
        dependencies={dependencies}
      />

      {/* Unified Google-Style Studio Top Bar (aligned with Module Studio) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Agent Studio'}
        builderIcon={draftMode ? undefined : Bot}
        isDirty={isDirty}
        lifecycle={draftMode ? undefined : lifecycle}
        onClose={draftMode ? undefined : handleClose}
        artifactDetails={
          hostManagedDetails
            ? undefined
            : {
                artifactType: 'Agent',
                name: blueprint.name,
                description: blueprint.description || '',
                placeholder: 'Untitled Agent',
                promptOnLaunch:
                  !draftMode &&
                  (!initialAgent ||
                    Boolean(initialAgent.id?.startsWith('agent_draft_')) ||
                    isPlaceholderArtifactName(initialAgent.name, 'Agent')),
                onCancelCreate: exitStudio,
                onUpdate: ({ name: nextName, description: nextDesc }) =>
                  handleUpdateBlueprint({ name: nextName, description: nextDesc }),
                externalOpen: detailsGuard.isGuardOpen,
                externalPromptMessage: detailsGuard.guardPromptMessage,
                onExternalConfirm: detailsGuard.handleGuardConfirm,
                onExternalClose: detailsGuard.handleGuardClose,
              }
        }
        leftExtra={
          <span
            className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
              blueprint.status === 'ACTIVE'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {blueprint.status === 'ACTIVE' ? 'Active' : 'Draft'}
          </span>
        }
        right={
          <>
            {/* Pane Visibility Controls */}
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 rounded-lg p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setIsLeftPaneCollapsed(!isLeftPaneCollapsed)}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  !isLeftPaneCollapsed
                    ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-600'
                }`}
                title={isLeftPaneCollapsed ? 'Show Capabilities' : 'Hide Capabilities'}
              >
                {isLeftPaneCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
              </button>
              <button
                type="button"
                onClick={() => setIsRightPaneCollapsed(!isRightPaneCollapsed)}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  !isRightPaneCollapsed
                    ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-600'
                }`}
                title={isRightPaneCollapsed ? 'Show Test Sandbox' : 'Hide Test Sandbox'}
              >
                {isRightPaneCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
              </button>
            </div>

            {!draftMode && (
              <button
                type="button"
                onClick={handleOpenDependencies}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="View where this agent is used"
              >
                <GitBranch size={13} />
                <span className="hidden xl:inline">Where Used</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Import Agent JSON"
            >
              <Upload size={14} />
            </button>

            <button
              type="button"
              onClick={handleExportBlueprint}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Export Agent JSON"
            >
              <Download size={14} />
            </button>

            {/* Unified Aurora AI Assistant Toggle */}
            <button
              type="button"
              onClick={() => setIsAiDrawerOpen((v) => !v)}
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isAiDrawerOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Open Aurora AI Assistant"
            >
              <Sparkles size={13} />
              <span className="hidden lg:inline">AI Assistant</span>
            </button>

            {!draftMode && (
              <BuilderSaveButton
                onClick={() => handleSaveDraft()}
                hasChanges={isDirty}
                isSaving={isSaving}
                variant="secondary"
              />
            )}
          </>
        }
        onSave={draftMode ? () => handleSaveDraft() : undefined}
        isSaving={isSaving}
      />

      {/* Main Workspace Area + Docked Unified AI Drawer */}
      <main className="flex-1 flex overflow-hidden relative">
        {/* Left Pane: Knowledge, Tools & Connectors, Safety, Queues & Memory */}
        {!isLeftPaneCollapsed && (
          <div className="w-80 xl:w-[340px] shrink-0 h-full overflow-hidden border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <AgentKnowledgePanel
              blueprint={blueprint}
              resources={resources}
              onChange={handleUpdateBlueprint}
              onToggleCollapse={() => setIsLeftPaneCollapsed(true)}
            />
          </div>
        )}

        {/* Center Pane: Instructions, AI Model, Examples & Team Placement */}
        <div className="flex-1 min-w-0 h-full overflow-hidden bg-zinc-50/60 dark:bg-zinc-950">
          <AgentArchitectPanel
            blueprint={blueprint}
            teams={resources.teams}
            onChange={handleUpdateBlueprint}
            onOpenAiAssistant={() => setIsAiDrawerOpen(true)}
          />
        </div>

        {/* Right Pane: Real Test Sandbox, Run History & Overview */}
        {!isRightPaneCollapsed && (
          <div className="w-80 xl:w-[420px] shrink-0 h-full overflow-hidden border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <AgentSandboxStudio
              blueprint={blueprint}
              onChange={handleUpdateBlueprint}
            />
          </div>
        )}

        {/* Shared Unified Workspace AI Drawer (same engine as Module Studio & Solution Studio) */}
        <StudioAICopilotDrawer
          isOpen={isAiDrawerOpen}
          onClose={() => setIsAiDrawerOpen(false)}
          entityContext={aiEntityContext}
          overlayMode
        />
      </main>

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="agent"
          isSaving={isSaving}
          onSaveAndExit={async () => {
            await handleSaveDraft();
            exitStudio();
          }}
          onDiscardAndExit={() => {
            exitStudio();
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <StudioAccessGuard studioName="Agent Studio">
      <BuilderOverlayShell
        isOpen={isVisible}
        onBackdropClick={handleClose}
        onEscape={showUnsavedConfirm ? undefined : handleClose}
        onExitComplete={handleExitComplete}
        loaderLabel="Loading Agent Studio..."
        loaderIcon={Bot}
      >
        {studioContent}
      </BuilderOverlayShell>
    </StudioAccessGuard>
  );
};
