import React from 'react';
import { BarChart3 } from 'lucide-react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { ReportManagementSettings } from '../../../pages/Settings/PlatformModules/ReportManagementSettings';
import { BuilderTopBar } from '../Common/BuilderTopBar';

export interface ReportBuilderProps {
  builderContext: StandaloneBuilderContext;
}

export const ReportBuilder: React.FC<ReportBuilderProps> = ({
  builderContext
}) => {
  return (
    <div className="h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      {builderContext.mode !== 'in_context' && (
        <BuilderTopBar
          builderName="Report Builder"
          builderIcon={BarChart3}
          title="Platform Report Library"
        />
      )}

      <div className="flex-1 overflow-y-auto p-4">
        <ReportManagementSettings />
      </div>
    </div>
  );
};
