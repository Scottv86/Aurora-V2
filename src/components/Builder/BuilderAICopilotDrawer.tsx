import React, { useEffect, useMemo } from 'react';
import { Field } from '../../types/versionControl';
import { StudioAICopilotDrawer } from '../Builders/Common/StudioAICopilotDrawer';
import { getSharedSocket } from '../../lib/socketClient';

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
  onApplyModuleSync?: (config: {
    layout?: Field[];
    tabs?: any[];
    validationRules?: any[];
    interfaceSettings?: any;
  }) => void;
  onRefreshModule?: () => void;
  interfaceSettings?: any;
  validationRulesCount?: number;
  workflowsCount?: number;
  connectorsCount?: number;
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
 * Module Studio, Solution Studio, and all other Studios share one unified AI sidebar.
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
  onApplyChanges,
  onApplyModuleSync,
  onRefreshModule,
  interfaceSettings,
  validationRulesCount,
  workflowsCount,
  connectorsCount,
}) => {
  const activeContextLabel = TAB_CONTEXT_LABELS[activeTab] || 'Module';

  // Refresh open Module Studio canvas whenever the unified AI engine mutates this module
  useEffect(() => {
    if (!isOpen || !moduleId || moduleId === 'new') return;

    const applyIncomingConfig = (cfg: any) => {
      if (!cfg || typeof cfg !== 'object') return;
      if (onApplyModuleSync) {
        onApplyModuleSync({
          layout: Array.isArray(cfg.layout) ? cfg.layout : undefined,
          tabs: Array.isArray(cfg.tabs) ? cfg.tabs : undefined,
          validationRules: Array.isArray(cfg.validationRules) ? cfg.validationRules : undefined,
          interfaceSettings: cfg.interfaceSettings && typeof cfg.interfaceSettings === 'object' ? cfg.interfaceSettings : undefined,
        });
      } else if (Array.isArray(cfg.layout) && onApplyChanges) {
        onApplyChanges(cfg.layout, 'Canvas updated by Aurora AI');
      }
      onRefreshModule?.();
    };

    const sock = getSharedSocket();
    const handleModuleUpdate = (payload: any) => {
      const updatedId = typeof payload === 'string' ? payload : payload?.id;
      if (updatedId && updatedId === moduleId) {
        applyIncomingConfig(payload?.config || payload);
      }
    };
    const handleStudioUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const toolName = detail?.toolName || '';
      if (
        !toolName.startsWith('manage_module_') &&
        toolName !== 'create_or_update_module'
      ) {
        return;
      }
      const mod = detail?.result?.module || detail?.result;
      if (mod?.id && mod.id !== moduleId) return;
      const cfg = mod?.config || detail?.result;
      applyIncomingConfig(cfg);
    };

    sock.on('module_updated', handleModuleUpdate);
    window.addEventListener('aurora:studio-updated', handleStudioUpdated);
    return () => {
      sock.off('module_updated', handleModuleUpdate);
      window.removeEventListener('aurora:studio-updated', handleStudioUpdated);
    };
  }, [isOpen, moduleId, onApplyModuleSync, onApplyChanges, onRefreshModule]);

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
          .map((f) => `${f.label || f.name} (${f.type}, id=${f.id})`)
          .join('; '),
        ...(interfaceSettings?.master?.layoutType ? { masterView: interfaceSettings.master.layoutType } : {}),
        ...(interfaceSettings?.detail?.layoutType ? { detailView: interfaceSettings.detail.layoutType } : {}),
        ...(typeof validationRulesCount === 'number' ? { validationRulesCount } : {}),
        ...(typeof workflowsCount === 'number' ? { workflowsCount } : {}),
        ...(typeof connectorsCount === 'number' ? { connectorsCount } : {}),
      },
    }),
    [moduleId, moduleName, activeContextLabel, layout, tabs, interfaceSettings, validationRulesCount, workflowsCount, connectorsCount]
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
