import React, { useState, useEffect } from 'react';
import { Plug, Sparkles } from 'lucide-react';
import { StandaloneBuilderContext } from '../../../types/platform';
import { ConnectorsTab } from '../../Builder/ConnectorsTab';
import { ConnectorModal } from '../../Builder/ConnectorModal';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { getSharedSocket } from '../../../lib/socketClient';
import { API_BASE_URL } from '../../../config';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { toast } from 'sonner';
import { clsx } from 'clsx';

export interface ConnectorBuilderProps {
  builderContext: StandaloneBuilderContext;
  layout?: any[];
  setLayout?: React.Dispatch<React.SetStateAction<any[]>>;
  activeConnectors?: any[];
  connectorRegistry?: any[];
  connectorMappings?: Record<string, Record<string, string>>;
  setConnectorMappings?: React.Dispatch<React.SetStateAction<Record<string, Record<string, string>>>>;
  dataPopulationRules?: any[];
  setDataPopulationRules?: React.Dispatch<React.SetStateAction<any[]>>;
  currentTabId?: string;
}

export const ConnectorBuilder: React.FC<ConnectorBuilderProps> = ({
  builderContext,
  layout: externalLayout,
  setLayout: externalSetLayout,
  activeConnectors: externalActive,
  connectorRegistry: externalRegistry,
  connectorMappings: externalMappings,
  setConnectorMappings: externalSetMappings,
  dataPopulationRules: externalRules,
  setDataPopulationRules: externalSetRules,
  currentTabId = 'default',
}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;

  const [localLayout, setLocalLayout] = useState<any[]>(externalLayout || []);
  const [localMappings, setLocalMappings] = useState<Record<string, Record<string, string>>>(externalMappings || {});
  const [localRules, setLocalRules] = useState<any[]>(externalRules || []);
  const [fetchedActive, setFetchedActive] = useState<any[]>(externalActive || []);
  const [fetchedRegistry, setFetchedRegistry] = useState<any[]>(externalRegistry || []);
  const [showConnectorModal, setShowConnectorModal] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  const effectiveLayout = externalSetLayout ? (externalLayout || []) : localLayout;
  const effectiveSetLayout = externalSetLayout || setLocalLayout;
  const effectiveMappings = externalSetMappings ? (externalMappings || {}) : localMappings;
  const effectiveSetMappings = externalSetMappings || setLocalMappings;
  const effectiveRules = externalSetRules ? (externalRules || []) : localRules;
  const effectiveSetRules = externalSetRules || setLocalRules;
  const effectiveActive = externalActive && externalActive.length > 0 ? externalActive : fetchedActive;
  const effectiveRegistry = externalRegistry && externalRegistry.length > 0 ? externalRegistry : fetchedRegistry;

  const fetchConnectors = async () => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.registry)) setFetchedRegistry(data.registry);
        if (Array.isArray(data.active)) setFetchedActive(data.active);
      }
    } catch (err) {
      console.error('Failed to fetch connectors:', err);
    }
  };

  useEffect(() => {
    if ((!externalActive || externalActive.length === 0) && tenant?.id) {
      fetchConnectors();
    }
  }, [tenant?.id]);

  // Live canvas hydration when Aurora AI creates/updates a connector after user clicks Proceed
  useEffect(() => {
    const refreshLive = () => {
      void fetchConnectors();
      toast.success('Integrations updated by Aurora AI');
    };
    const onStudioUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.toolName === 'create_or_update_connector') refreshLive();
    };
    const sock = getSharedSocket();
    sock.on('connector_updated', refreshLive);
    window.addEventListener('aurora:studio-updated', onStudioUpdated);
    return () => {
      sock.off('connector_updated', refreshLive);
      window.removeEventListener('aurora:studio-updated', onStudioUpdated);
    };
  }, [tenant?.id]);

  const handleForgeConnector = async (prompt: string) => {
    const res = await fetch(`${API_BASE_URL}/api/architect/forge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenant?.id || '',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate connector configuration');
    }
    return await res.json();
  };

  const handleCreateCustomConnector = async (connector: any) => {
    if (!tenant?.id) return null;
    const res = await fetch(`${API_BASE_URL}/api/connectors/custom`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenant.id,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(connector),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save custom connector');
    await fetchConnectors();
    return data;
  };

  const handleActivateConnector = async (connectorId: string) => {
    if (!tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connectorId}/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const activated = await res.json();
        await fetchConnectors();
        toast.success('Connector activated');
        return activated;
      }
      toast.error('Failed to activate connector');
      return null;
    } catch {
      toast.error('Failed to activate connector');
      return null;
    }
  };

  const lifecycle = useStudioLifecycle({
    studioType: 'integration',
    artifactId: builderContext.parentModuleId || 'workspace_connectors',
    artifactName: 'Integrations & Connectors',
    getSnapshot: () => ({
      activeConnectors: effectiveActive,
      layout: effectiveLayout,
    }),
  });

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col overflow-hidden">
      {builderContext.mode !== 'in_context' && (
        <BuilderTopBar
          builderName="Integrations Studio"
          builderIcon={Plug}
          title="Connectors"
          lifecycle={lifecycle}
          right={
            <button
              type="button"
              onClick={() => setAiDrawerOpen((prev) => !prev)}
              className={clsx(
                'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                aiDrawerOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
            >
              <Sparkles size={13} />
              <span>AI Assistant</span>
            </button>
          }
        />
      )}

      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="flex-1 overflow-hidden">
          <ConnectorsTab
            layout={effectiveLayout}
            setLayout={effectiveSetLayout}
            activeConnectors={effectiveActive}
            connectorRegistry={effectiveRegistry}
            connectorMappings={effectiveMappings}
            setConnectorMappings={effectiveSetMappings}
            dataPopulationRules={effectiveRules}
            setDataPopulationRules={effectiveSetRules}
            setShowConnectorModal={setShowConnectorModal}
            currentTabId={currentTabId}
            handleForgeConnector={handleForgeConnector}
            handleCreateCustomConnector={handleCreateCustomConnector}
            showAiAssist={false}
          />
        </div>

        <StudioAICopilotDrawer
          isOpen={aiDrawerOpen}
          onClose={() => setAiDrawerOpen(false)}
          entityContext={{
            domain: 'integration',
            id: 'connector_studio',
            title: 'Integrations Studio',
            keyAttributes: {
              activeCount: effectiveActive.length,
              registryCount: effectiveRegistry.length,
              mappingsCount: Object.keys(effectiveMappings).length,
            },
          }}
        />
      </div>

      <ConnectorModal
        isOpen={showConnectorModal}
        onClose={() => setShowConnectorModal(false)}
        activeConnectors={effectiveActive}
        registry={effectiveRegistry}
        onSelect={() => setShowConnectorModal(false)}
        onActivate={handleActivateConnector}
      />
    </div>
  );
};
