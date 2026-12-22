import React, { useState } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { AutomationsTab } from '../../Builder/AutomationsTab';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { cn } from '../../../lib/utils';

export interface AutomationBuilderProps {
  builderContext: StandaloneBuilderContext;
  moduleId?: string;
  fields?: any[];
  automations?: any[];
  setAutomations?: React.Dispatch<React.SetStateAction<any[]>>;
  deletedAutomationIds?: string[];
  setDeletedAutomationIds?: React.Dispatch<React.SetStateAction<string[]>>;
  /** When true (e.g. Solution Studio), skips live run/simulate REST fetches */
  draftMode?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

export const AutomationBuilder: React.FC<AutomationBuilderProps> = ({
  builderContext,
  moduleId,
  fields = [],
  automations: externalAutomations,
  setAutomations: externalSetAutomations,
  deletedAutomationIds: externalDeletedIds,
  setDeletedAutomationIds: externalSetDeletedIds,
  draftMode = false,
  onDirtyChange,
}) => {
  const [internalAutomations, setInternalAutomations] = useState<any[]>([]);
  const [internalDeletedIds, setInternalDeletedIds] = useState<string[]>([]);
  const [showAICopilot, setShowAICopilot] = useState(false);

  const automations = externalAutomations ?? internalAutomations;
  const setAutomations = externalSetAutomations ?? setInternalAutomations;
  const deletedAutomationIds = externalDeletedIds ?? internalDeletedIds;
  const setDeletedAutomationIds = externalSetDeletedIds ?? setInternalDeletedIds;

  const effectiveModuleId = moduleId || (builderContext.hostType === 'module' ? builderContext.hostId : undefined);
  const activeRule = automations[0];

  const showStandaloneTopBar = builderContext.mode !== 'in_context' && !draftMode;

  const studioBody = (
    <div className="flex-1 flex min-h-0 overflow-hidden relative">
      <div className="flex-1 min-w-0 overflow-hidden">
        <AutomationsTab
          mode={builderContext.mode === 'in_context' ? 'module' : 'global'}
          moduleId={effectiveModuleId}
          fields={fields}
          automations={automations}
          setAutomations={setAutomations}
          deletedAutomationIds={deletedAutomationIds}
          setDeletedAutomationIds={setDeletedAutomationIds}
          draftMode={draftMode}
          onDirtyChange={onDirtyChange}
          onToggleAICopilot={!showStandaloneTopBar ? () => setShowAICopilot((prev) => !prev) : undefined}
          isAICopilotOpen={showAICopilot}
        />
      </div>

      {/* Unified Aurora AI Copilot Drawer (same engine as Module Studio & Workflow Studio) */}
      <StudioAICopilotDrawer
        isOpen={showAICopilot}
        onClose={() => setShowAICopilot(false)}
        entityContext={{
          domain: 'automation_builder',
          id: activeRule?.id || effectiveModuleId || 'automation_studio',
          title: activeRule?.name || 'Automations Studio',
          status: activeRule?.isActive === false ? 'PAUSED' : 'ACTIVE',
          keyAttributes: {
            automationId: activeRule?.id || null,
            moduleId: effectiveModuleId || null,
            ruleCount: automations.length,
            triggers: activeRule?.triggers || [],
            conditions: activeRule?.conditions || null,
            actions: Array.isArray(activeRule?.actions) ? activeRule.actions : [],
            actionCount: Array.isArray(activeRule?.actions) ? activeRule.actions.length : 0,
            draftMode,
          },
        }}
      />
    </div>
  );

  const lifecycle = useStudioLifecycle({
    studioType: 'automation',
    artifactId: activeRule?.id || effectiveModuleId || 'workspace_automations',
    artifactName: activeRule?.name || 'Workspace Automations',
    readOnly: draftMode,
    getSnapshot: () => ({
      activeRule: activeRule || null,
      automations,
      moduleId: effectiveModuleId || null,
    }),
  });

  if (builderContext.mode === 'in_context' || draftMode) {
    return <div className="h-full w-full flex flex-col overflow-hidden">{studioBody}</div>;
  }

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-zinc-950 flex flex-col overflow-hidden">
      <BuilderTopBar
        builderName="Automations Studio"
        builderIcon={Zap}
        title={activeRule?.name || 'Workspace Automations'}
        lifecycle={lifecycle}
        right={
          <button
            type="button"
            onClick={() => setShowAICopilot((prev) => !prev)}
            className={cn(
              'h-8 flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer',
              showAICopilot
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            )}
            title="Open Aurora AI Copilot"
          >
            <Sparkles size={14} className="text-indigo-500" />
            <span>AI</span>
          </button>
        }
      />
      {studioBody}
    </div>
  );
};
