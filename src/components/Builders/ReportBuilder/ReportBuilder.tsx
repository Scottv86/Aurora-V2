import React from 'react';
import { BarChart3 } from 'lucide-react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { ReportManagementSettings } from '../../../pages/Settings/PlatformModules/ReportManagementSettings';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';

export interface ReportBuilderProps {
  builderContext: StandaloneBuilderContext;
}

export const ReportBuilder: React.FC<ReportBuilderProps> = ({
  builderContext
}) => {
  const lifecycle = useStudioLifecycle({
    studioType: 'report',
    artifactId: 'platform_reports_library',
    artifactName: 'Platform Report Library',
    getSnapshot: () => ({ scope: 'platform_reports' }),
  });

  return (
    <div className="h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      {builderContext.mode !== 'in_context' && (
        <BuilderTopBar
          builderName="Report Studio"
          builderIcon={BarChart3}
          title="Platform Report Library"
          lifecycle={lifecycle}
        />
      )}

      <div className="flex-1 overflow-y-auto p-4">
        <ReportManagementSettings />
      </div>
    </div>
  );
};
