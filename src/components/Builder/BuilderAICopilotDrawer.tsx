import React, { useMemo } from 'react';
import { Field } from '../../types/versionControl';
import { StudioAICopilotDrawer } from '../Builders/Common/StudioAICopilotDrawer';

interface BuilderAICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  moduleId?: string;
  layout: Field[];
  tabs: any[];
  moduleName: string;
  activeTab?: string;
  width?: number;
  isResizing?: boolean;
  overlayMode?: boolean;
  onStartResize?: (e: React.MouseEvent) => void;
  onApplyChanges?: (newLayout: Field[], description?: string) => void;
  onRefreshModule?: () => void;
}

const TAB_CONTEXT_LABELS: Record<string, string> = {
  details: 'Setup',
  builder: 'Interface',
  forms: 'Forms',
  workflow: 'Workflow',
  validations: 'Rules',
  connectors: 'Integrations',
  automation: 'Automations',
  preview: 'Preview',
};

/**
 * Module Studio adapter over the shared StudioAICopilotDrawer so
 * Module Studio, Brand Studio, and all future Studios share one AI sidebar.
 */
export const BuilderAICopilotDrawer: React.FC<BuilderAICopilotDrawerProps> = ({
  isOpen,
  onClose,
  moduleId,
  layout,
  tabs,
  moduleName,
  activeTab = 'builder',
  width = 360,
  isResizing = false,
  overlayMode = false,
  onStartResize,
}) => {
  const activeContextLabel = TAB_CONTEXT_LABELS[activeTab] || 'Module';

  const moduleEntityContext = useMemo(
    () => ({
      domain: 'module_builder',
      id: moduleId || 'new',
      title: moduleName || 'Custom Module',
      status: 'EDITING',
      activeTab: activeContextLabel,
      module: {
        id: moduleId,
        name: moduleName || 'Custom Module',
      },
      keyAttributes: {
        fieldsCount: layout.length,
        tabsCount: tabs.length,
        tabs: tabs.map((t) => `${t.label || t.id} (id=${t.id})`).join(', '),
        fields: layout
          .slice(0, 60)
          .map((f) => `${f.label || f.name} (${f.type}, id=${f.id})`)
          .join('; '),
      },
    }),
    [moduleId, moduleName, activeContextLabel, layout, tabs]
  );

  return (
    <StudioAICopilotDrawer
      isOpen={isOpen}
      onClose={onClose}
      entityContext={moduleEntityContext}
      width={width}
      isResizing={isResizing}
      overlayMode={overlayMode}
      onStartResize={onStartResize}
    />
  );
};
