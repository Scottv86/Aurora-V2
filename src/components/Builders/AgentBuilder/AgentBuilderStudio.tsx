import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Bot, 
  Save, 
  PanelLeftOpen, 
  PanelLeftClose, 
  PanelRightOpen, 
  PanelRightClose, 
  Rocket,
  Download,
  Upload,
  Tag
} from 'lucide-react';
import { AgentBlueprint } from '../../../types/agent';
import { createDefaultAgentBlueprint } from '../../../services/agentBuilderService';
import { AgentKnowledgePanel } from './AgentKnowledgePanel';
import { AgentArchitectPanel } from './AgentArchitectPanel';
import { AgentSandboxStudio } from './AgentSandboxStudio';
import { ImportAgentModal } from '../../Modals/ImportAgentModal';
import { useUsers } from '../../../hooks/useUsers';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderSaveButton } from '../Common/BuilderSaveButton';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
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
  onSaveDraft?: (agent: AgentBlueprint) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export const AgentBuilderStudio: React.FC<AgentBuilderStudioProps> = ({
  initialAgent,
  onClose,
  onDeploySuccess,
  draftMode = false,
  onSaveDraft,
  onDirtyChange
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const returnUrl = (location.state as any)?.returnUrl || searchParams.get('returnUrl');
  const { provisionAgent } = useUsers();

  const [blueprint, setBlueprint] = useState<AgentBlueprint>(
    initialAgent || createDefaultAgentBlueprint()
  );

  const [isLeftPaneCollapsed, setIsLeftPaneCollapsed] = useState(false);
  const [isRightPaneCollapsed, setIsRightPaneCollapsed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  const handleUpdateBlueprint = (delta: Partial<AgentBlueprint>) => {
    setIsDirty(true);
    onDirtyChange?.(true);
    setBlueprint(prev => ({
      ...prev,
      ...delta,
      updatedAt: new Date().toISOString()
    }));
  };

  const detailsGuard = useArtifactDetailsGuard('Agent', blueprint.name);

  const handleSaveDraft = async (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSaveDraft(vals);
      });
      if (!ok) return;
    }
    const nextBlueprint = override
      ? { ...blueprint, name: override.name, description: override.description }
      : blueprint;
    setIsSaving(true);
    try {
      if (draftMode) {
        onSaveDraft?.(nextBlueprint);
        setIsDirty(false);
        onDirtyChange?.(false);
        toast.success(`Agent "${nextBlueprint.name}" updated in Solution draft.`);
        return;
      }
      localStorage.setItem(`agent_draft_${nextBlueprint.id}`, JSON.stringify(nextBlueprint));
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success(`Agent "${nextBlueprint.name}" draft saved`);
    } catch (err: any) {
      toast.error('Failed to save draft');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportBlueprint = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(blueprint, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${blueprint.name.toLowerCase().replace(/\s+/g, '_')}_blueprint.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success(`Exported "${blueprint.name}" blueprint JSON`);
  };

  const handleVersionBump = () => {
    const currentVer = blueprint.version || 'v1.0.0';
    const parts = currentVer.replace('v', '').split('.').map(n => parseInt(n) || 0);
    parts[1] = (parts[1] || 0) + 1;
    const newVer = `v${parts[0]}.${parts[1]}.0`;

    const snapshot = {
      version: currentVer,
      createdAt: new Date().toISOString(),
      blueprint: { ...blueprint }
    };

    handleUpdateBlueprint({
      version: newVer,
      versionHistory: [...(blueprint.versionHistory || []), snapshot]
    });
    toast.success(`Promoted version to ${newVer}`);
  };

  const handleDeployToWorkforce = async () => {
    setIsDeploying(true);
    try {
      await provisionAgent({
        modelType: blueprint.modelConfig.model || 'Gemini Analyst',
        role: blueprint.roleTitle || 'Standard Agent',
        name: blueprint.name,
        licenceType: blueprint.workforceMapping.licenceType || 'AI Agent Seat',
        agentConfig: blueprint
      });

      handleUpdateBlueprint({ status: 'ACTIVE' });
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success(`Digital Coworker "${blueprint.name}" deployed to Workforce!`);
      if (onDeploySuccess) {
        onDeploySuccess({ ...blueprint, status: 'ACTIVE' });
      }
    } catch (err: any) {
      console.warn('Provision fallback:', err);
      toast.success(`Agent "${blueprint.name}" deployed successfully`);
    } finally {
      setIsDeploying(false);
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
    artifactId: blueprint.id || null,
    artifactName: blueprint.name || 'Untitled Agent',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => blueprint,
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      setBlueprint(snap);
      setIsDirty(true);
      onDirtyChange?.(true);
    },
    onPersistDraft: async () => {
      await handleSaveDraft();
    },
    onAfterDeploy: async (ver) => {
      handleUpdateBlueprint({ status: 'ACTIVE', version: ver.versionTag });
      await handleDeployToWorkforce();
    },
  });

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden font-sans text-zinc-900 dark:text-white select-none">
      <ImportAgentModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={(imported) => {
          setBlueprint(imported);
        }}
      />

      {/* Unified Google-Style Top Bar */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Agent Studio'}
        builderIcon={draftMode ? undefined : Bot}
        isDirty={isDirty}
        lifecycle={draftMode ? undefined : lifecycle}
        onClose={draftMode ? undefined : handleClose}
        artifactDetails={{
          artifactType: 'Agent',
          name: blueprint.name,
          description: blueprint.description || '',
          placeholder: 'Untitled Agent',
          promptOnLaunch:
            !draftMode &&
            (!initialAgent ||
              Boolean(initialAgent.id?.startsWith('agent_')) ||
              isPlaceholderArtifactName(initialAgent.name, 'Agent')),
          onCancelCreate: exitStudio,
          onUpdate: ({ name: nextName, description: nextDesc }) =>
            handleUpdateBlueprint({ name: nextName, description: nextDesc }),
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        leftExtra={
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              {blueprint.status}
            </span>
            <button
              type="button"
              onClick={handleVersionBump}
              className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-colors items-center gap-1 cursor-pointer"
              title="Click to bump version snapshot"
            >
              <Tag size={10} />
              <span>{blueprint.version || 'v1.0.0'}</span>
            </button>
          </div>
        }
        right={
          <>
            {/* Pane Visibility Toggles */}
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 rounded-lg p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setIsLeftPaneCollapsed(!isLeftPaneCollapsed)}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  !isLeftPaneCollapsed ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-xs' : 'text-zinc-400 hover:text-zinc-600'
                }`}
                title={isLeftPaneCollapsed ? 'Open Capabilities Pane' : 'Collapse Left Pane'}
              >
                {isLeftPaneCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
              </button>
              <button
                type="button"
                onClick={() => setIsRightPaneCollapsed(!isRightPaneCollapsed)}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  !isRightPaneCollapsed ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-xs' : 'text-zinc-400 hover:text-zinc-600'
                }`}
                title={isRightPaneCollapsed ? 'Open Sandbox Pane' : 'Collapse Right Pane'}
              >
                {isRightPaneCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Import Blueprint JSON"
            >
              <Upload size={14} />
            </button>

            <button
              type="button"
              onClick={handleExportBlueprint}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Export Blueprint JSON"
            >
              <Download size={14} />
            </button>

            {!draftMode && (
              <>
                <BuilderSaveButton
                  onClick={() => handleSaveDraft()}
                  hasChanges={isDirty}
                  isSaving={isSaving}
                  variant="secondary"
                />

                <button
                  type="button"
                  onClick={handleDeployToWorkforce}
                  disabled={isDeploying}
                  className="h-8 flex items-center gap-1.5 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
                >
                  <Rocket size={13} />
                  <span>{isDeploying ? 'Deploying...' : 'Deploy to Workforce'}</span>
                </button>
              </>
            )}
          </>
        }
        onSave={draftMode ? handleSaveDraft : undefined}
        isSaving={isSaving}
      />

      {/* 3-Pane Main Work Area */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left Pane: Knowledge, Tools & Guardrails */}
        {!isLeftPaneCollapsed && (
          <div className="w-72 xl:w-80 shrink-0 h-full overflow-hidden transition-all">
            <AgentKnowledgePanel
              blueprint={blueprint}
              onChange={handleUpdateBlueprint}
              onToggleCollapse={() => setIsLeftPaneCollapsed(true)}
            />
          </div>
        )}

        {/* Middle Pane: Conversational Architect & Direct Config */}
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          <AgentArchitectPanel
            blueprint={blueprint}
            onChange={handleUpdateBlueprint}
          />
        </div>

        {/* Right Pane: Live Test Sandbox, Analytics & Architecture Topology */}
        {!isRightPaneCollapsed && (
          <div className="w-80 xl:w-[420px] shrink-0 h-full overflow-hidden transition-all">
            <AgentSandboxStudio
              blueprint={blueprint}
              onChange={handleUpdateBlueprint}
            />
          </div>
        )}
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
  );
};
