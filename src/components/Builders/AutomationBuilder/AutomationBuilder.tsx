import React, { useState } from 'react';
import { Zap } from 'lucide-react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { AutomationsTab } from '../../Builder/AutomationsTab';
import { BuilderTopBar } from '../Common/BuilderTopBar';

export interface AutomationBuilderProps {
  builderContext: StandaloneBuilderContext;
  moduleId?: string;
  fields?: any[];
  automations?: any[];
  setAutomations?: React.Dispatch<React.SetStateAction<any[]>>;
  deletedAutomationIds?: string[];
  setDeletedAutomationIds?: React.Dispatch<React.SetStateAction<string[]>>;
}

export const AutomationBuilder: React.FC<AutomationBuilderProps> = ({
  builderContext,
  moduleId,
  fields = [],
  automations: externalAutomations,
  setAutomations: externalSetAutomations,
  deletedAutomationIds: externalDeletedIds,
  setDeletedAutomationIds: externalSetDeletedIds
}) => {
  const [internalAutomations, setInternalAutomations] = useState<any[]>([]);
  const [internalDeletedIds, setInternalDeletedIds] = useState<string[]>([]);

  const automations = externalAutomations ?? internalAutomations;
  const setAutomations = externalSetAutomations ?? setInternalAutomations;
  const deletedAutomationIds = externalDeletedIds ?? internalDeletedIds;
  const setDeletedAutomationIds = externalSetDeletedIds ?? setInternalDeletedIds;

  const effectiveModuleId = moduleId || (builderContext.hostType === 'module' ? builderContext.hostId : undefined);

  if (builderContext.mode === 'in_context') {
    return (
      <div className="h-full w-full overflow-hidden">
        <AutomationsTab
          moduleId={effectiveModuleId}
          fields={fields}
          automations={automations}
          setAutomations={setAutomations}
          deletedAutomationIds={deletedAutomationIds}
          setDeletedAutomationIds={setDeletedAutomationIds}
        />
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-zinc-950 flex flex-col overflow-hidden">
      <BuilderTopBar
        builderName="Automation Builder"
        builderIcon={Zap}
        title="Tenant Global Automations"
      />

      <div className="flex-1 overflow-hidden">
        <AutomationsTab
          moduleId={effectiveModuleId}
          fields={fields}
          automations={automations}
          setAutomations={setAutomations}
          deletedAutomationIds={deletedAutomationIds}
          setDeletedAutomationIds={setDeletedAutomationIds}
        />
      </div>
    </div>
  );
};
