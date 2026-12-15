import React from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { WorkspaceWidgetRenderer } from '../Pages/WorkspaceWidgetRenderer';

export interface UniversalWidgetProps {
  widget: {
    id: string;
    type: string;
    title?: string;
    subtitle?: string;
    properties?: Record<string, any>;
    formFields?: any[];
    buttonLabel?: string;
  };
  mode?: 'site' | 'workspace';
}

/**
 * Thin compatibility wrapper delegating directly to the single canonical
 * WorkspaceWidgetRenderer so Sites and Pages never drift or render stale mocks.
 */
export const UniversalWidgetRenderer: React.FC<UniversalWidgetProps> = ({ widget }) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  return <WorkspaceWidgetRenderer widget={widget} tenant={tenant} session={session} />;
};
