import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Search,
  AlertCircle,
  Plus,
  Plug,
  Trash2,
  Code,
  X,
  Terminal,
  FileCode2,
  Webhook,
} from 'lucide-react';
import { NexusSelectionModal } from '../../components/Builder/NexusSelectionModal';
import { OutboundWebhooksPanel } from '../../components/Builders/ConnectorBuilder/OutboundWebhooksPanel';
import { IntegrationStudioWorkspace } from '../../components/Builders/ConnectorBuilder/IntegrationStudioWorkspace';
import { BuilderOverlayShell } from '../../components/Builders/Common/BuilderOverlayShell';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { EmptyState } from '../../components/UI/EmptyState';
import { PageHeader } from '../../components/UI/PageHeader';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { toast } from 'sonner';
import { Button } from '../../components/UI/Primitives';
import { clsx } from 'clsx';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { builderCache } from '../../utils/builderCache';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';

export interface Connector {
  id: string;
  name: string;
  icon: string;
  category: string;
  edgeFunctionUrl?: string;
  isCustom?: boolean;
  tenantId?: string | null;
  config?: {
    url?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    version?: string;
    description?: string;
    auth?: {
      type?: 'none' | 'bearer' | 'apikey' | 'basic' | 'oauth2_client_credentials' | 'custom_headers';
      headerName?: string;
      queryParamName?: string;
      prefix?: string;
      tokenUrl?: string;
      scope?: string;
    };
    retryPolicy?: {
      maxRetries?: number;
      baseDelayMs?: number;
      timeoutMs?: number;
    };
    actions?: Array<{
      id: string;
      name: string;
      description?: string;
      method: string;
      url: string;
      inputs?: any[];
      outputs?: any[];
    }>;
  };
  ioSchema: {
    inputs?: { name: string; type: string; label: string; required?: boolean; description?: string }[];
    outputs?: { name: string; type: string; label: string; description?: string }[];
    config?: { name: string; type: string; label: string; description?: string }[];
    method?: string;
    endpointUrl?: string;
    authType?: string;
  };
  description?: string;
  version?: string;
  isOfficial?: boolean;
}

export interface TenantConnector {
  id: string;
  tenantId: string;
  connectorId: string;
  isActive: boolean;
  displayName?: string;
  secrets: { secretKey: string; updatedAt?: string }[];
}

function getAuthConfigFields(authType?: string) {
  switch (authType) {
    case 'bearer':
      return [{ name: 'api_token', label: 'Bearer Token', type: 'password', description: 'Sent in the Authorization: Bearer header.' }];
    case 'apikey':
      return [{ name: 'api_key', label: 'API Key', type: 'password', description: 'Sent in the configured API Key header or query parameter.' }];
    case 'basic':
      return [
        { name: 'username', label: 'Username', type: 'text', description: 'HTTP Basic Auth username.' },
        { name: 'password', label: 'Password', type: 'password', description: 'HTTP Basic Auth password.' },
      ];
    case 'oauth2_client_credentials':
      return [
        { name: 'clientId', label: 'OAuth Client ID', type: 'text', description: 'Client ID issued by the provider.' },
        { name: 'clientSecret', label: 'OAuth Client Secret', type: 'password', description: 'Client Secret issued by the provider.' },
        { name: 'tokenUrl', label: 'Token URL', type: 'text', description: 'OAuth 2.0 token endpoint.' },
      ];
    default:
      return [];
  }
}

export const ConnectorsPage: React.FC<{ isSettingsMode?: boolean }> = ({ isSettingsMode = true }) => {
  const { tenant, modules, refreshModules } = usePlatform();
  const { session } = useAuth();
  const { id: selectedConnectorId } = useParams();
  const navigate = useNavigate();

  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
  const cacheKey = `connectors_${tenant?.id || 'default'}`;

  const [registry, setRegistry] = useState<Connector[]>(() => builderCache.get<Connector[]>(cacheKey) || []);
  const [activeConnectors, setActiveConnectors] = useState<TenantConnector[]>(
    () => builderCache.get<TenantConnector[]>(`${cacheKey}_active`) || []
  );
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [listTab, setListTab] = useState<'all' | 'active' | 'vault' | 'webhooks'>('all');
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [showBuilderModal, setShowBuilderModal] = useState<'rest' | 'curl' | 'openapi' | null>(null);

  const [restForm, setRestForm] = useState({
    name: '',
    category: 'Custom REST',
    description: '',
    method: 'POST',
    endpointUrl: '',
    authType: 'bearer' as 'none' | 'bearer' | 'apikey' | 'basic' | 'oauth2_client_credentials',
    authHeaderName: 'X-API-Key',
    tokenUrl: '',
    sampleJson: '{\n  "id": "123",\n  "status": "active",\n  "email": "user@example.com"\n}',
  });
  const [curlInput, setCurlInput] = useState('');
  const [openApiUrl, setOpenApiUrl] = useState('');
  const [openApiJson, setOpenApiJson] = useState('');
  const [creatingConnector, setCreatingConnector] = useState(false);

  // Studio dirty & save-on-exit state
  const [isConnectorDirty, setIsConnectorDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [isSavingOnExit, setIsSavingOnExit] = useState(false);
  const studioSaveFnRef = useRef<(() => Promise<boolean>) | null>(null);

  // Deletion & dependency guard state
  const [connectorToDelete, setConnectorToDelete] = useState<Connector | null>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<any[]>([]);
  const [isDeletingConnector, setIsDeletingConnector] = useState(false);

  const basePath = isSettingsMode
    ? '/workspace/settings/platform-modules/integration-management'
    : '/workspace/platform/integration-management';

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-tenant-id': tenant?.id || '',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [tenant?.id, token]
  );

  const fetchData = useCallback(async () => {
    if (!tenant?.id) return;
    if (!builderCache.has(cacheKey)) setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load connectors (HTTP ${res.status})`);
      }
      const data = await res.json();
      const nextRegistry = Array.isArray(data.registry) ? data.registry : [];
      const nextActive = Array.isArray(data.active) ? data.active : [];
      setRegistry(nextRegistry);
      setActiveConnectors(nextActive);
      builderCache.set(cacheKey, nextRegistry);
      builderCache.set(`${cacheKey}_active`, nextActive);
    } catch (err: any) {
      setLoadError(err.message || 'Could not load integrations.');
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, cacheKey, authHeaders]);

  useEffect(() => {
    fetchData();
    const channel = new BroadcastChannel('nexus_connectors');
    channel.onmessage = (event) => {
      if (event.data === 'refresh') fetchData();
    };
    return () => channel.close();
  }, [fetchData]);

  const handleCreateCustomConnector = async (connectorPayload: any) => {
    if (!tenant?.id) return null;
    const response = await fetch(`${API_BASE_URL}/api/connectors/custom`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(connectorPayload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || 'Failed to create custom connector');
    }
    await fetchData();
    new BroadcastChannel('nexus_connectors').postMessage('refresh');
    return data;
  };

  const handleDeleteClick = async (e: React.MouseEvent, connector: Connector) => {
    e.stopPropagation();
    if (!tenant?.id) return;
    setConnectorToDelete(connector);
    setDeleteDependencies([]);
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/dependencies`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDeleteDependencies(Array.isArray(data.references) ? data.references : []);
      }
    } catch {}
  };

  const confirmDeleteConnector = async () => {
    if (!connectorToDelete || !tenant?.id) return;
    const connector = connectorToDelete;
    setIsDeletingConnector(true);
    try {
      await TrashService.softDelete({
        tenantId: tenant.id,
        token,
        itemType: 'CONNECTOR',
        itemId: connector.id,
        title: connector.name,
        subtitle: connector.config?.description || connector.description || `Connector: ${connector.name}`,
        payload: connector,
      }).catch(() => {});

      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Delete failed (HTTP ${res.status})`);
      }

      toast.success(
        data.mode === 'deactivated_global'
          ? `"${connector.name}" disconnected from workspace`
          : `"${connector.name}" deleted`
      );
      await fetchData();
      new BroadcastChannel('nexus_connectors').postMessage('refresh');
      if (selectedConnectorId === connector.id) {
        navigate(basePath);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete connector');
    } finally {
      setIsDeletingConnector(false);
      setConnectorToDelete(null);
      setDeleteDependencies([]);
    }
  };

  const handleActivateConnector = async (connectorId: string) => {
    const res = await fetch(`${API_BASE_URL}/api/connectors/${connectorId}/activate`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || 'Failed to activate connector');
      return null;
    }
    await fetchData();
    return data;
  };

  const selectedConnector = useMemo(() => {
    if (!selectedConnectorId) return undefined;
    return registry.find((c) => c.id === selectedConnectorId);
  }, [registry, selectedConnectorId]);

  const selectedTenantConnector = useMemo(() => {
    if (!selectedConnectorId) return undefined;
    return activeConnectors.find((ac) => ac.connectorId === selectedConnectorId);
  }, [activeConnectors, selectedConnectorId]);

  const filteredRegistry = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registry.filter((c) => {
      const desc = c.config?.description || c.description || '';
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (listTab === 'active') {
        return activeConnectors.some((ac) => ac.connectorId === c.id && ac.isActive);
      }
      if (listTab === 'vault') {
        return activeConnectors.some(
          (ac) => ac.connectorId === c.id && ac.secrets && ac.secrets.length > 0
        );
      }
      return true;
    });
  }, [registry, searchQuery, listTab, activeConnectors]);

  const toggleActivation = async () => {
    if (!tenant?.id || !selectedConnector) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/${selectedConnector.id}/toggle`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to update status (HTTP ${res.status})`);
      }
      toast.success(
        `${selectedConnector.name} ${data.isActive ? 'activated' : 'deactivated'}`
      );
      await fetchData();
      new BroadcastChannel('nexus_connectors').postMessage('refresh');
    } catch (err: any) {
      toast.error(err.message || 'Could not update activation status');
    }
  };

  const requestCloseStudio = useCallback(() => {
    if (isConnectorDirty) {
      setShowUnsavedConfirm(true);
    } else {
      navigate(basePath);
    }
  }, [isConnectorDirty, navigate, basePath]);

  const handleParseCurl = async () => {
    if (!curlInput.trim()) return;
    setCreatingConnector(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/parse-curl`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ curl: curlInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not parse cURL command');
      setRestForm((prev) => ({
        ...prev,
        name: data.name || prev.name,
        method: data.method || 'GET',
        endpointUrl: data.url || '',
        authType: data.auth?.type || 'none',
        authHeaderName: data.auth?.headerName || 'X-API-Key',
      }));
      setShowBuilderModal('rest');
      toast.success('cURL imported — review settings and click Create Connector');
    } catch (err: any) {
      toast.error(err.message || 'Failed to parse cURL');
    } finally {
      setCreatingConnector(false);
    }
  };

  const handleImportOpenApi = async () => {
    if (!openApiUrl.trim() && !openApiJson.trim()) return;
    setCreatingConnector(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/import-openapi`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          specUrl: openApiUrl.trim() || undefined,
          specJson: openApiJson.trim() || undefined,
        }),
      });
      const parsed = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(parsed.error || 'Failed to import OpenAPI spec');

      const created = await handleCreateCustomConnector(parsed);
      setShowBuilderModal(null);
      setOpenApiUrl('');
      setOpenApiJson('');
      toast.success(`Imported "${parsed.name}" with ${parsed.config?.actions?.length || 0} operations`);
      if (created?.connector?.id) {
        navigate(`${basePath}/${created.connector.id}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'OpenAPI import failed');
    } finally {
      setCreatingConnector(false);
    }
  };

  const handleCreateRestSubmit = async () => {
    if (!restForm.name.trim() || !restForm.endpointUrl.trim()) return;
    setCreatingConnector(true);
    try {
      let outputs: any[] = [];
      if (restForm.sampleJson.trim()) {
        try {
          const parsed = JSON.parse(restForm.sampleJson);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            outputs = Object.entries(parsed).map(([k, v]) => ({
              name: k,
              label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
              type:
                typeof v === 'number'
                  ? 'number'
                  : typeof v === 'boolean'
                    ? 'boolean'
                    : Array.isArray(v)
                      ? 'array'
                      : 'string',
            }));
          }
        } catch {
          toast.error('Sample JSON response is not valid JSON');
          return;
        }
      }

      const authConfigFields = getAuthConfigFields(restForm.authType);
      const created = await handleCreateCustomConnector({
        name: restForm.name.trim(),
        category: restForm.category,
        description: restForm.description.trim() || `${restForm.method} ${restForm.endpointUrl.trim()}`,
        config: {
          url: restForm.endpointUrl.trim(),
          method: restForm.method,
          description: restForm.description.trim() || `${restForm.method} ${restForm.endpointUrl.trim()}`,
          version: '1.0.0',
          auth: {
            type: restForm.authType,
            headerName: restForm.authType === 'apikey' ? restForm.authHeaderName : undefined,
            tokenUrl: restForm.authType === 'oauth2_client_credentials' ? restForm.tokenUrl : undefined,
          },
          retryPolicy: { maxRetries: 2, baseDelayMs: 500, timeoutMs: 15000 },
        },
        ioSchema: {
          config: authConfigFields,
          inputs: [{ name: 'query', label: 'Query / Payload', type: 'string', required: false }],
          outputs,
        },
      });

      setShowBuilderModal(null);
      setRestForm({
        name: '',
        category: 'Custom REST',
        description: '',
        method: 'POST',
        endpointUrl: '',
        authType: 'bearer',
        authHeaderName: 'X-API-Key',
        tokenUrl: '',
        sampleJson: '{\n  "id": "123",\n  "status": "active",\n  "email": "user@example.com"\n}',
      });
      toast.success('Custom REST connector created');
      if (created?.connector?.id) {
        navigate(`${basePath}/${created.connector.id}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to create connector');
    } finally {
      setCreatingConnector(false);
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Integrations Studio"
        description="Connect external APIs, visually wire data pipelines, manage encrypted credentials, and configure outbound webhooks."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowBuilderModal('openapi')}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg cursor-pointer"
            >
              <FileCode2 size={14} />
              <span>Import OpenAPI / cURL</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setShowBuilderModal('rest')}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg cursor-pointer"
            >
              <Code size={14} />
              <span>Custom REST</span>
            </Button>
            <Button
              onClick={() => setIsLibraryModalOpen(true)}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-3.5 py-2 rounded-lg shadow-xs cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Connector</span>
            </Button>
          </div>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              placeholder={listTab === 'webhooks' ? 'Search webhooks...' : 'Search connectors...'}
              className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: 'All Connectors' },
              { id: 'active', label: 'Active' },
              { id: 'vault', label: 'With Credentials' },
              { id: 'webhooks', label: 'Outbound Webhooks' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListTab(tab.id as any)}
                className={clsx(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5',
                  listTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                {tab.id === 'webhooks' && <Webhook size={12} />}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {listTab === 'webhooks' ? (
          <OutboundWebhooksPanel searchQuery={searchQuery} />
        ) : loadError ? (
          <div className="p-6 rounded-xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-800/60 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Could not load integrations
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{loadError}</p>
              </div>
            </div>
            <Button variant="secondary" onClick={fetchData} className="text-xs px-3 py-1.5 rounded-lg">
              Retry
            </Button>
          </div>
        ) : loading ? (
          <BuilderLibraryLoader icon={Plug} label="Loading connectors..." />
        ) : filteredRegistry.length === 0 ? (
          <EmptyState
            icon={Plug}
            title="No connectors found"
            description="Create a custom REST connector, import an OpenAPI specification, or paste a cURL command to get started."
            action={{ label: 'Custom REST Connector', onClick: () => setShowBuilderModal('rest') }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredRegistry.map((conn) => {
              const tenantConn = activeConnectors.find((ac) => ac.connectorId === conn.id);
              const isActive = Boolean(tenantConn?.isActive);
              const secretsCount = tenantConn?.secrets?.length || 0;
              const version = conn.config?.version || conn.version;

              return (
                <BuilderLibraryCard
                  key={conn.id}
                  icon={<DynamicIcon name={conn.icon || 'Plug'} size={16} />}
                  title={conn.name}
                  subtitle={conn.category}
                  description={conn.config?.description || conn.description || conn.config?.url || 'External API connector'}
                  onClick={() => navigate(`${basePath}/${conn.id}`)}
                  badge={
                    isActive ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        Active
                      </span>
                    ) : undefined
                  }
                  actions={
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(e, conn)}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      title={conn.isCustom ? 'Delete connector' : 'Disconnect connector'}
                    >
                      <Trash2 size={13} />
                    </button>
                  }
                  footerLeft={
                    <span>
                      {secretsCount > 0
                        ? `${secretsCount} encrypted ${secretsCount === 1 ? 'credential' : 'credentials'}`
                        : conn.isCustom
                          ? 'Custom connector'
                          : 'Official connector'}
                    </span>
                  }
                  footerRight={version ? <span>v{version}</span> : undefined}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Add from Library Modal */}
      <NexusSelectionModal
        isOpen={isLibraryModalOpen}
        onClose={() => setIsLibraryModalOpen(false)}
        activeConnectors={activeConnectors}
        registry={registry}
        onSelect={(conn: any) => {
          const targetId = conn?.connectorId || conn?.id;
          if (targetId) navigate(`${basePath}/${targetId}`);
          setIsLibraryModalOpen(false);
        }}
        onActivate={handleActivateConnector}
        onCreateCustom={handleCreateCustomConnector}
      />

      {/* Delete Confirmation with Live Dependency Impact Warning */}
      <DeleteConfirmationModal
        isOpen={Boolean(connectorToDelete)}
        onClose={() => {
          setConnectorToDelete(null);
          setDeleteDependencies([]);
        }}
        onConfirm={confirmDeleteConnector}
        title={connectorToDelete?.isCustom ? 'Delete Connector' : 'Disconnect Connector'}
        description={
          deleteDependencies.length > 0
            ? `Warning: This connector is actively referenced by ${deleteDependencies.length} workspace ${deleteDependencies.length === 1 ? 'asset' : 'assets'} (${deleteDependencies.slice(0, 3).map((d) => d.name).join(', ')}). Removing it may disrupt those flows.`
            : 'Are you sure you want to remove this connector? Custom connectors are moved to the Recycling Bin.'
        }
        itemName={connectorToDelete?.name}
        isDeleting={isDeletingConnector}
      />

      {/* Unified Custom REST / Import cURL / Import OpenAPI Modal */}
      <AuroraModal
        isOpen={Boolean(showBuilderModal)}
        onClose={() => setShowBuilderModal(null)}
        className="max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Create Custom Connector
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Define a declarative REST endpoint, paste a cURL command, or import an OpenAPI 3.x spec.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBuilderModal(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          {[
            { id: 'rest', label: 'REST Endpoint', icon: Code },
            { id: 'curl', label: 'Import cURL', icon: Terminal },
            { id: 'openapi', label: 'Import OpenAPI', icon: FileCode2 },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setShowBuilderModal(m.id as any)}
              className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer',
                showBuilderModal === m.id
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <m.icon size={13} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {showBuilderModal === 'rest' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Connector Name
                  </label>
                  <input
                    type="text"
                    value={restForm.name}
                    onChange={(e) => setRestForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Xero Invoice Lookup"
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Authentication
                  </label>
                  <select
                    value={restForm.authType}
                    onChange={(e) => setRestForm((p) => ({ ...p, authType: e.target.value as any }))}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  >
                    <option value="bearer">Bearer Token</option>
                    <option value="apikey">API Key Header</option>
                    <option value="basic">Basic Auth</option>
                    <option value="oauth2_client_credentials">OAuth 2.0 (Client Credentials)</option>
                    <option value="none">None (Public)</option>
                  </select>
                </div>
              </div>

              {restForm.authType === 'apikey' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    API Key Header Name
                  </label>
                  <input
                    type="text"
                    value={restForm.authHeaderName}
                    onChange={(e) => setRestForm((p) => ({ ...p, authHeaderName: e.target.value }))}
                    placeholder="X-API-Key"
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              {restForm.authType === 'oauth2_client_credentials' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    OAuth 2.0 Token URL
                  </label>
                  <input
                    type="url"
                    value={restForm.tokenUrl}
                    onChange={(e) => setRestForm((p) => ({ ...p, tokenUrl: e.target.value }))}
                    placeholder="https://auth.example.com/oauth/token"
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Method</label>
                  <select
                    value={restForm.method}
                    onChange={(e) => setRestForm((p) => ({ ...p, method: e.target.value }))}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>
                <div className="col-span-3 space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Endpoint URL
                  </label>
                  <input
                    type="url"
                    value={restForm.endpointUrl}
                    onChange={(e) => setRestForm((p) => ({ ...p, endpointUrl: e.target.value }))}
                    placeholder="https://api.example.com/v1/customers/{{query}}"
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  Sample JSON Response (optional — auto-infers output fields)
                </label>
                <textarea
                  rows={4}
                  value={restForm.sampleJson}
                  onChange={(e) => setRestForm((p) => ({ ...p, sampleJson: e.target.value }))}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                />
              </div>
            </>
          )}

          {showBuilderModal === 'curl' && (
            <div className="space-y-3">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Paste a cURL command
              </label>
              <textarea
                rows={7}
                value={curlInput}
                onChange={(e) => setCurlInput(e.target.value)}
                placeholder={`curl -X POST "https://api.example.com/v1/lookup" \\\n  -H "Authorization: Bearer YOUR_TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email": "user@example.com"}'`}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-zinc-500">
                Aurora extracts the HTTP method, URL, authentication type, headers, and input fields without storing raw secrets.
              </p>
            </div>
          )}

          {showBuilderModal === 'openapi' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  OpenAPI 3.x / Swagger JSON URL
                </label>
                <input
                  type="url"
                  value={openApiUrl}
                  onChange={(e) => setOpenApiUrl(e.target.value)}
                  placeholder="https://api.example.com/openapi.json"
                  className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="text-center text-[11px] text-zinc-400">or paste raw JSON below</div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  OpenAPI JSON Specification
                </label>
                <textarea
                  rows={6}
                  value={openApiJson}
                  onChange={(e) => setOpenApiJson(e.target.value)}
                  placeholder='{"openapi": "3.0.0", "info": {"title": "My API", "version": "1.0.0"}, "paths": { ... }}'
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <Button variant="secondary" onClick={() => setShowBuilderModal(null)} className="text-xs px-3 py-1.5 rounded-lg">
            Cancel
          </Button>
          {showBuilderModal === 'rest' && (
            <Button
              disabled={creatingConnector || !restForm.name.trim() || !restForm.endpointUrl.trim()}
              onClick={handleCreateRestSubmit}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-1.5 rounded-lg"
            >
              {creatingConnector ? 'Creating...' : 'Create Connector'}
            </Button>
          )}
          {showBuilderModal === 'curl' && (
            <Button
              disabled={creatingConnector || !curlInput.trim()}
              onClick={handleParseCurl}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-1.5 rounded-lg"
            >
              {creatingConnector ? 'Parsing...' : 'Parse & Review'}
            </Button>
          )}
          {showBuilderModal === 'openapi' && (
            <Button
              disabled={creatingConnector || (!openApiUrl.trim() && !openApiJson.trim())}
              onClick={handleImportOpenApi}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-1.5 rounded-lg"
            >
              {creatingConnector ? 'Importing...' : 'Import OpenAPI Spec'}
            </Button>
          )}
        </div>
      </AuroraModal>

      {/* Visual 3-Pane Integrations Studio Modal Overlay */}
      <BuilderOverlayShell
        isOpen={Boolean(selectedConnectorId)}
        onBackdropClick={requestCloseStudio}
        onEscape={showUnsavedConfirm ? undefined : requestCloseStudio}
        loaderLabel="Loading Integrations Studio..."
        loaderIcon={Plug}
        isLoading={loading && !selectedConnector}
      >
        {selectedConnectorId && (
          <IntegrationStudioWorkspace
            connector={selectedConnector}
            activeConnector={selectedTenantConnector}
            loading={loading}
            modules={modules || []}
            onRefresh={fetchData}
            onRefreshModules={refreshModules}
            onToggleActivation={toggleActivation}
            onDeleteRequest={handleDeleteClick}
            onClose={requestCloseStudio}
            onDirtyChange={setIsConnectorDirty}
            registerSaveFn={(fn) => {
              studioSaveFnRef.current = fn;
            }}
            authHeaders={authHeaders}
          />
        )}
      </BuilderOverlayShell>

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="connector settings"
          isSaving={isSavingOnExit}
          onSaveAndExit={async () => {
            if (studioSaveFnRef.current) {
              setIsSavingOnExit(true);
              const ok = await studioSaveFnRef.current();
              setIsSavingOnExit(false);
              if (!ok) return;
            }
            setIsConnectorDirty(false);
            setShowUnsavedConfirm(false);
            navigate(basePath);
          }}
          onDiscardAndExit={() => {
            setIsConnectorDirty(false);
            setShowUnsavedConfirm(false);
            navigate(basePath);
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}
    </div>
  );
};
