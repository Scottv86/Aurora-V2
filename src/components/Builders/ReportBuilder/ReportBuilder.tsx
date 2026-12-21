import React from 'react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { ReportManagementSettings } from '../../../pages/Settings/PlatformModules/ReportManagementSettings';
import { StudioAccessGuard } from '../Common/StudioAccessGuard';

export interface ReportBuilderProps {
  builderContext: StandaloneBuilderContext;
}

export const ReportBuilder: React.FC<ReportBuilderProps> = ({ builderContext }) => {
  const isInContext = builderContext.mode === 'in_context';

  const content = (
    <div className="h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      <div className="flex-1 overflow-y-auto">
        <ReportManagementSettings
          initialReportId={builderContext.hostId}
          embeddedInModal={isInContext}
        />
      </div>
    </div>
  );

  if (isInContext) {
    return content;
  }

  return <StudioAccessGuard studioName="Report Studio">{content}</StudioAccessGuard>;
};
