import React, { useMemo } from 'react';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { CanonicalFormDefinition } from '../../../lib/formFieldUtils';

interface FormBuilderAICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  form: CanonicalFormDefinition;
  moduleName?: string;
  activeView?: string;
  width?: number;
  isResizing?: boolean;
  overlayMode?: boolean;
  onStartResize?: (e: React.MouseEvent) => void;
}

/**
 * Form Studio adapter over the shared StudioAICopilotDrawer so
 * Form Studio, Module Studio, and all Aurora Studios share one unified AI sidebar.
 */
export const FormBuilderAICopilotDrawer: React.FC<FormBuilderAICopilotDrawerProps> = ({
  isOpen,
  onClose,
  form,
  moduleName,
  activeView = 'editor',
  width = 360,
  isResizing = false,
  overlayMode = false,
  onStartResize,
}) => {
  const formEntityContext = useMemo(() => {
    const allFields = form.isMultistep
      ? (form.steps || []).flatMap((s) => s.fields || [])
      : form.fields || [];

    return {
      domain: 'form_builder',
      id: form.id || 'new',
      title: form.name || 'Untitled Form',
      status: 'EDITING',
      activeTab: activeView,
      module: form.moduleId
        ? {
            id: form.moduleId,
            name: moduleName || 'Linked Module',
          }
        : undefined,
      keyAttributes: {
        usage: form.usage,
        layoutMode: form.settings?.layoutMode || (form.isMultistep ? 'multistep' : 'classic'),
        isMultistep: Boolean(form.isMultistep),
        stepsCount: (form.steps || []).length,
        fieldsCount: allFields.length,
        allowSaveDraft: form.settings?.allowSaveDraft !== false,
        upsertDirectoryParty: Boolean(form.settings?.upsertDirectoryParty),
        paymentEnabled: Boolean(form.settings?.payment?.enabled),
        steps: (form.steps || []).map((s, i) => `${i + 1}. ${s.title} (${(s.fields || []).length} fields)`).join('; '),
        fields: allFields
          .slice(0, 60)
          .map((f: any) => `${f.labelOverride || f.label || f.id} (${f.type || 'field'}, required=${Boolean(f.required)})`)
          .join('; '),
      },
    };
  }, [form, moduleName, activeView]);

  return (
    <StudioAICopilotDrawer
      isOpen={isOpen}
      onClose={onClose}
      entityContext={formEntityContext}
      width={width}
      isResizing={isResizing}
      overlayMode={overlayMode}
      onStartResize={onStartResize}
    />
  );
};
