import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Search,
  Settings2,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Zap,
  Layout,
  Play,
  AlertCircle,
  Plus,
  ArrowRightLeft,
  FileText,
  Plug,
  GitBranch,
  Trash2,
  Code,
  X,
  Sparkles,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode2,
  Wand2,
  Link2,
  Save,
  KeyRound,
  Webhook,
  MoreHorizontal,
  Download,
} from 'lucide-react';
import { NexusSelectionModal } from '../../components/Builder/NexusSelectionModal';
import { OutboundWebhooksPanel } from '../../components/Builders/ConnectorBuilder/OutboundWebhooksPanel';
import { BuilderTopBar } from '../../components/Builders/Common/BuilderTopBar';
import { BuilderOverlayShell } from '../../components/Builders/Common/BuilderOverlayShell';
import { StudioAICopilotDrawer } from '../../components/Builders/Common/StudioAICopilotDrawer';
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
import { Button, AuroraSpinner } from '../../components/UI/Primitives';
import { clsx } from 'clsx';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { flattenFields } from '../../lib/utils';
import { builderCache } from '../../utils/builderCache';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { PageLoader } from '../../components/UI/PageLoader';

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

type DetailTab = 'setup' | 'endpoints' | 'mapping' | 'test' | 'logs' | 'usage';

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
        { name: 'tokenUrl', label: 'Token URL', type: 'text', description: 'OAuth 2.0 token endpoint (e.g. https://auth.example.com/oauth/token).' },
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

  const [activeTab, setActiveTab] = useState<DetailTab>('setup');
  const [listTab, setListTab] = useState<'all' | 'active' | 'vault' | 'webhooks'>('all');
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [showBuilderModal, setShowBuilderModal] = useState<'rest' | 'curl' | 'openapi' | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);

  // Builder modal state (REST / cURL / OpenAPI)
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

  // Detail editing & dirty state
  const [isConnectorDirty, setIsConnectorDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [pendingSaveFn, setPendingSaveFn] = useState<(() => Promise<boolean>) | null>(null);
  const [isSavingHeader, setIsSavingHeader] = useState(false);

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

  useEffect(() => {
    setIsConnectorDirty(false);
    setPendingSaveFn(null);
  }, [selectedConnectorId]);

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

  const handleHeaderSave = async () => {
    if (!pendingSaveFn) return;
    setIsSavingHeader(true);
    try {
      await pendingSaveFn();
    } finally {
      setIsSavingHeader(false);
    }
  };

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

  // =========================================================================
  // STUDIO MODAL OVERLAY CONFIG (Aligned with Role & Brand Studios)
  // =========================================================================
  const versionLabel = selectedConnector?.config?.version || selectedConnector?.version || '1.0.0';
  const authModeLabel =
    selectedConnector?.config?.auth?.type === 'oauth2_client_credentials'
      ? 'OAuth 2.0'
      : selectedConnector?.config?.auth?.type === 'apikey'
        ? 'API Key'
        : selectedConnector?.config?.auth?.type === 'bearer'
          ? 'Bearer'
          : selectedConnector?.config?.auth?.type === 'basic'
            ? 'Basic Auth'
            : selectedConnector?.ioSchema?.config?.length
              ? 'API Key'
              : 'None';

  const detailTabs: Array<{ id: DetailTab; label: string; subtitle: string; icon: React.ElementType; count?: number }> = [
    {
      id: 'setup',
      label: 'Configuration',
      subtitle: 'Manage encrypted credentials, authentication mode, and retry policies.',
      icon: Settings2,
      count: selectedTenantConnector?.secrets?.length || undefined,
    },
    {
      id: 'endpoints',
      label: 'Endpoints & Schema',
      subtitle: 'Inspect or edit the HTTP endpoint, operations, and input/output schema.',
      icon: Code,
      count: selectedConnector?.config?.actions?.length || undefined,
    },
    {
      id: 'mapping',
      label: 'Data Mapping',
      subtitle: 'Map connector output fields directly to fields in your workspace Modules.',
      icon: ArrowRightLeft,
    },
    {
      id: 'test',
      label: 'Test Connection',
      subtitle: 'Send a live request through the server-side proxy and infer output fields.',
      icon: Play,
    },
    {
      id: 'logs',
      label: 'Activity Logs',
      subtitle: 'Inspect recent proxy executions, HTTP status codes, and latency.',
      icon: FileText,
    },
    {
      id: 'usage',
      label: 'Where Used',
      subtitle: 'Review every Module, Automation, Workflow, List, and Query using this connector.',
      icon: Link2,
    },
  ];

  const activeTabMeta = detailTabs.find((t) => t.id === activeTab) || detailTabs[0];

  const requestCloseStudio = useCallback(() => {
    if (isConnectorDirty) {
      setShowUnsavedConfirm(true);
    } else {
      navigate(basePath);
    }
  }, [isConnectorDirty, navigate, basePath]);

  const handleUpdateConnectorDetails = async ({ name: nextName, description: nextDesc }: { name: string; description: string }) => {
    if (!selectedConnector) return;
    const trimmedName = nextName.trim() || selectedConnector.name;
    try {
      if (selectedConnector.isCustom) {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${selectedConnector.id}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            name: trimmedName,
            config: { ...(selectedConnector.config || {}), description: nextDesc },
          }),
        });
        if (!res.ok) throw new Error('Failed to update connector details');
      } else {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${selectedConnector.id}/config`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            displayName: trimmedName,
          }),
        });
        if (!res.ok) throw new Error('Failed to update connector details');
      }
      toast.success('Connector details updated');
      fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Could not update connector details');
    }
  };

  const handleExportConnectorJson = () => {
    if (!selectedConnector) return;
    const blob = new Blob([JSON.stringify(selectedConnector, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedConnector.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.connector.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported connector definition JSON');
  };

  const studioOverlayContent = selectedConnectorId ? (
    <div className="flex flex-col h-full w-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      <BuilderTopBar
        builderName="Integrations Studio"
        builderIcon={Plug}
        onClose={requestCloseStudio}
        isDirty={isConnectorDirty}
        artifactDetails={{
          artifactType: 'Connector',
          name: selectedTenantConnector?.displayName || selectedConnector?.name || '',
          description: selectedConnector?.config?.description || selectedConnector?.description || '',
          placeholder: 'Untitled Connector',
          onUpdate: handleUpdateConnectorDetails,
        }}
        leftExtra={
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              v{versionLabel}
            </span>
            <span
              className={clsx(
                'px-2 py-0.5 rounded-full text-[11px] font-medium',
                selectedTenantConnector?.isActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
              )}
            >
              {selectedTenantConnector?.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        }
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleActivation}
              className={clsx(
                'h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                selectedTenantConnector?.isActive
                  ? 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/30'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
              )}
            >
              {selectedTenantConnector?.isActive ? 'Deactivate' : 'Activate'}
            </button>
            <button
              type="button"
              onClick={() => setAiDrawerOpen((prev) => !prev)}
              title="Toggle AI Assistant"
              className={clsx(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                aiDrawerOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
              )}
            >
              <Sparkles size={13} className="text-indigo-500" />
              <span className="hidden sm:inline">AI</span>
            </button>
            {selectedConnector && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowOverflowMenu((prev) => !prev)}
                  title="More connector actions"
                  aria-label="More connector actions"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <MoreHorizontal size={15} />
                </button>
                {showOverflowMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowOverflowMenu(false)} />
                    <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1.5 z-50 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowOverflowMenu(false);
                          handleExportConnectorJson();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-left cursor-pointer"
                      >
                        <Download size={13} className="text-zinc-400" />
                        Export JSON
                      </button>
                      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                      <button
                        type="button"
                        onClick={(e) => {
                          setShowOverflowMenu(false);
                          handleDeleteClick(e, selectedConnector);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left cursor-pointer"
                      >
                        <Trash2 size={13} />
                        {selectedConnector.isCustom ? 'Delete Connector' : 'Disconnect'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        }
        onSave={pendingSaveFn ? handleHeaderSave : undefined}
        isSaving={isSavingHeader}
        saveDisabled={!isConnectorDirty}
      />

      {/* Studio Body: Left Nav Rail + Center Workspace + Right AI Drawer */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Navigation Rail (matches Role Studio & Brand Studio) */}
        <aside className="hidden md:flex w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3 flex-col justify-between overflow-y-auto">
          <nav className="space-y-1">
            <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Connector
            </div>
            {detailTabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={clsx(
                    'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0 truncate">
                    <Icon size={15} className="shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {typeof t.count === 'number' && t.count > 0 && (
                    <span
                      className={clsx(
                        'px-1.5 py-0.5 rounded-md text-[10px] font-semibold',
                        isActive
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      )}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Connector Summary Card */}
          {selectedConnector && (
            <div className="mt-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-4 space-y-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Summary
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">Category</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[115px]">
                  {selectedConnector.category}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">Auth Mode</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{authModeLabel}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">Credentials</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {selectedTenantConnector?.secrets?.length || 0} saved
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">Type</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {selectedConnector.isCustom ? 'Custom REST' : 'Official'}
                </span>
              </div>
            </div>
          )}
        </aside>

        {/* Center Canvas */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          {/* Mobile Tab Bar */}
          <div className="flex md:hidden items-center gap-1 mb-5 pb-2 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
            {detailTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={clsx(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer',
                  activeTab === t.id
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                <t.icon size={13} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {loading && !selectedConnector ? (
            <PageLoader variant="compact" label="Loading connector..." className="py-20" />
          ) : !selectedConnector ? (
            <EmptyState
              icon={Plug}
              title="Connector not found"
              description="This connector may have been removed or is not accessible in this workspace."
              action={{ label: 'Back to Integrations', onClick: () => navigate(basePath) }}
            />
          ) : (
            <div className="mx-auto max-w-4xl space-y-6">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeTabMeta.label}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {activeTabMeta.subtitle}
                </p>
              </div>

              {activeTab === 'setup' && (
                <ConnectorSetupTab
                  connector={selectedConnector}
                  activeConnector={selectedTenantConnector}
                  onRefresh={fetchData}
                  onActivate={toggleActivation}
                  onDirtyChange={setIsConnectorDirty}
                  registerSave={setPendingSaveFn}
                  authHeaders={authHeaders}
                />
              )}
              {activeTab === 'endpoints' && (
                <ConnectorEndpointsTab
                  connector={selectedConnector}
                  onRefresh={fetchData}
                  onDirtyChange={setIsConnectorDirty}
                  registerSave={setPendingSaveFn}
                  authHeaders={authHeaders}
                />
              )}
              {activeTab === 'mapping' && (
                <ConnectorMappingTab
                  connector={selectedConnector}
                  modules={modules || []}
                  onRefreshModules={refreshModules}
                  authHeaders={authHeaders}
                />
              )}
              {activeTab === 'test' && (
                <ConnectorTestTab
                  connector={selectedConnector}
                  onRefresh={fetchData}
                  authHeaders={authHeaders}
                />
              )}
              {activeTab === 'logs' && (
                <ConnectorLogsTab connector={selectedConnector} authHeaders={authHeaders} />
              )}
              {activeTab === 'usage' && (
                <ConnectorWhereUsedTab connector={selectedConnector} authHeaders={authHeaders} />
              )}
            </div>
          )}
        </main>

        {selectedConnector && (
          <StudioAICopilotDrawer
            isOpen={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            entityContext={{
              domain: 'integration',
              id: selectedConnector.id,
              title: selectedConnector.name,
              status: selectedTenantConnector?.isActive ? 'active' : 'inactive',
              activeTab,
              keyAttributes: {
                category: selectedConnector.category,
                isCustom: Boolean(selectedConnector.isCustom),
                method: selectedConnector.config?.method || 'GET',
                endpointUrl: selectedConnector.config?.url || '',
                authType: selectedConnector.config?.auth?.type || 'none',
                version: versionLabel,
                outputsCount: selectedConnector.ioSchema?.outputs?.length || 0,
              },
            }}
          />
        )}
      </div>
    </div>
  ) : null;

  // =========================================================================
  // LIBRARY VIEW (Connectors + Outbound Webhooks) + STUDIO MODAL OVERLAY
  // =========================================================================
  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Integrations Studio"
        description="Connect external APIs, manage encrypted credentials, and configure outbound webhooks."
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
        {/* Filter & Tab Bar */}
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

        {/* Mode Switcher */}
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
                Aurora extracts the HTTP method, URL, authentication type, headers, and input fields without storing raw secrets from your command.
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

      {/* Integrations Studio Modal Overlay (matches Module, Brand, Validation, Workflow & Page Studios) */}
      <BuilderOverlayShell
        isOpen={Boolean(selectedConnectorId)}
        onBackdropClick={requestCloseStudio}
        onEscape={showUnsavedConfirm ? undefined : requestCloseStudio}
        loaderLabel="Loading Integrations Studio..."
        loaderIcon={Plug}
        isLoading={loading && !selectedConnector}
      >
        {studioOverlayContent}
      </BuilderOverlayShell>

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="connector settings"
          isSaving={isSavingHeader}
          onSaveAndExit={async () => {
            if (pendingSaveFn) {
              setIsSavingHeader(true);
              const ok = await pendingSaveFn();
              setIsSavingHeader(false);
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

// ============================================================================
// TAB 1: CONFIGURATION (Credentials, Auth Mode & Resilience Policy)
// ============================================================================
const ConnectorSetupTab: React.FC<{
  connector: Connector;
  activeConnector?: TenantConnector;
  onRefresh: () => void;
  onActivate: () => void;
  onDirtyChange: (dirty: boolean) => void;
  registerSave: React.Dispatch<React.SetStateAction<(() => Promise<boolean>) | null>>;
  authHeaders: () => Record<string, string>;
}> = ({ connector, activeConnector, onRefresh, onActivate, onDirtyChange, registerSave, authHeaders }) => {
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [authType, setAuthType] = useState<string>(connector.config?.auth?.type || connector.ioSchema?.authType || 'none');
  const [maxRetries, setMaxRetries] = useState<number>(connector.config?.retryPolicy?.maxRetries ?? 2);
  const [timeoutMs, setTimeoutMs] = useState<number>(connector.config?.retryPolicy?.timeoutMs ?? 15000);
  const [saving, setSaving] = useState(false);
  const [revokingKey, setRevokingKey] = useState<string | null>(null);

  useEffect(() => {
    setSecrets({});
    setAuthType(connector.config?.auth?.type || connector.ioSchema?.authType || 'none');
    setMaxRetries(connector.config?.retryPolicy?.maxRetries ?? 2);
    setTimeoutMs(connector.config?.retryPolicy?.timeoutMs ?? 15000);
    onDirtyChange(false);
  }, [connector.id]);

  const configFields = useMemo(() => {
    if (connector.ioSchema?.config && connector.ioSchema.config.length > 0) {
      return connector.ioSchema.config;
    }
    return getAuthConfigFields(authType);
  }, [connector.ioSchema?.config, authType]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    try {
      // 1. Save encrypted credentials if any were entered
      const nonEmptySecrets = Object.fromEntries(
        Object.entries(secrets).filter(([, v]) => v && v.trim() !== '')
      );
      if (Object.keys(nonEmptySecrets).length > 0) {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/config`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({ secrets: nonEmptySecrets }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Failed to save credentials (HTTP ${res.status})`);
        }
      }

      // 2. If custom connector, also save authType & retryPolicy
      if (connector.isCustom) {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            config: {
              ...(connector.config || {}),
              auth: { ...(connector.config?.auth || {}), type: authType },
              retryPolicy: { maxRetries, baseDelayMs: 500, timeoutMs },
            },
            ioSchema: {
              ...(connector.ioSchema || {}),
              config: configFields,
            },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Failed to save settings (HTTP ${res.status})`);
        }
      }

      toast.success('Configuration saved');
      setSecrets({});
      onDirtyChange(false);
      onRefresh();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Failed to save configuration');
      return false;
    } finally {
      setSaving(false);
    }
  }, [secrets, connector, authType, maxRetries, timeoutMs, configFields, authHeaders, onDirtyChange, onRefresh]);

  useEffect(() => {
    registerSave(() => handleSave);
    return () => registerSave(null);
  }, [handleSave, registerSave]);

  const handleRevokeSecret = async (secretKey: string) => {
    setRevokingKey(secretKey);
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/secrets/${encodeURIComponent(secretKey)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to revoke credential');
      toast.success(`Credential "${secretKey}" revoked`);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Could not revoke credential');
    } finally {
      setRevokingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {!activeConnector?.isActive && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Connector is currently inactive
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300/80 mt-0.5">
                Activate this connector to enable live API calls across Modules, Automations, and Workflows.
              </p>
            </div>
          </div>
          <Button
            onClick={onActivate}
            className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium px-3.5 py-1.5 rounded-lg cursor-pointer"
          >
            Activate Connector
          </Button>
        </div>
      )}

      {/* Credentials Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Authentication &amp; Encrypted Credentials
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Credentials are encrypted with AES-256-GCM, isolated to this workspace, and redacted from all logs.
            </p>
          </div>
          {connector.isCustom && (
            <select
              value={authType}
              onChange={(e) => {
                setAuthType(e.target.value);
                onDirtyChange(true);
              }}
              className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
            >
              <option value="none">No Authentication</option>
              <option value="bearer">Bearer Token</option>
              <option value="apikey">API Key</option>
              <option value="basic">Basic Auth</option>
              <option value="oauth2_client_credentials">OAuth 2.0 (Client Credentials)</option>
            </select>
          )}
        </div>

        {configFields.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
            No credentials are required for this authentication mode.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {configFields.map((field: any) => {
              const vaulted = activeConnector?.secrets?.find((s) => s.secretKey === field.name);
              return (
                <div key={field.name} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {field.label}
                    </label>
                    {vaulted && (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={12} />
                          Saved
                        </span>
                        <button
                          type="button"
                          disabled={revokingKey === field.name}
                          onClick={() => handleRevokeSecret(field.name)}
                          className="text-[11px] text-rose-500 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                        >
                          {revokingKey === field.name ? 'Revoking...' : 'Revoke'}
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type={field.type === 'password' ? 'password' : 'text'}
                    placeholder={vaulted ? '•••••••• (enter new value to rotate)' : field.description || `Enter ${field.label}`}
                    value={secrets[field.name] || ''}
                    onChange={(e) => {
                      setSecrets((prev) => ({ ...prev, [field.name]: e.target.value }));
                      onDirtyChange(true);
                    }}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  />
                  {field.description && (
                    <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{field.description}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Resilience & Retry Policy */}
      {connector.isCustom && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Resilience &amp; Retry Policy
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Automatically retry transient HTTP 429 and 5xx errors with exponential backoff.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Max Automatic Retries (0–5)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                value={maxRetries}
                onChange={(e) => {
                  setMaxRetries(Number(e.target.value));
                  onDirtyChange(true);
                }}
                className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Request Timeout (ms)
              </label>
              <input
                type="number"
                min={1000}
                max={60000}
                step={1000}
                value={timeoutMs}
                onChange={(e) => {
                  setTimeoutMs(Number(e.target.value));
                  onDirtyChange(true);
                }}
                className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />
        <span>SSRF-protected server proxy · Credentials are encrypted at rest and never reach the browser</span>
      </div>
    </div>
  );
};

// ============================================================================
// TAB 2: ENDPOINTS & SCHEMA (HTTP Config, Multi-Action Operations, SemVer)
// ============================================================================
const ConnectorEndpointsTab: React.FC<{
  connector: Connector;
  onRefresh: () => void;
  onDirtyChange: (dirty: boolean) => void;
  registerSave: React.Dispatch<React.SetStateAction<(() => Promise<boolean>) | null>>;
  authHeaders: () => Record<string, string>;
}> = ({ connector, onRefresh, onDirtyChange, registerSave, authHeaders }) => {
  const [name, setName] = useState(connector.name);
  const [version, setVersion] = useState(connector.config?.version || connector.version || '1.0.0');
  const [method, setMethod] = useState(connector.config?.method || connector.ioSchema?.method || 'GET');
  const [url, setUrl] = useState(connector.config?.url || connector.ioSchema?.endpointUrl || '');
  const [bodyTemplate, setBodyTemplate] = useState(
    connector.config?.body ? (typeof connector.config.body === 'string' ? connector.config.body : JSON.stringify(connector.config.body, null, 2)) : ''
  );
  const [inputs, setInputs] = useState<any[]>(connector.ioSchema?.inputs || []);
  const [outputs, setOutputs] = useState<any[]>(connector.ioSchema?.outputs || []);
  const [saving, setSaving] = useState(false);

  const actions = connector.config?.actions || [];
  const readOnly = !connector.isCustom;

  useEffect(() => {
    setName(connector.name);
    setVersion(connector.config?.version || connector.version || '1.0.0');
    setMethod(connector.config?.method || connector.ioSchema?.method || 'GET');
    setUrl(connector.config?.url || connector.ioSchema?.endpointUrl || '');
    setBodyTemplate(
      connector.config?.body
        ? typeof connector.config.body === 'string'
          ? connector.config.body
          : JSON.stringify(connector.config.body, null, 2)
        : ''
    );
    setInputs(connector.ioSchema?.inputs || []);
    setOutputs(connector.ioSchema?.outputs || []);
    onDirtyChange(false);
  }, [connector.id]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (readOnly) return true;
    setSaving(true);
    try {
      let parsedBody: any = bodyTemplate.trim() || undefined;
      if (parsedBody && (parsedBody.startsWith('{') || parsedBody.startsWith('['))) {
        try {
          parsedBody = JSON.parse(parsedBody);
        } catch {}
      }

      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          name: name.trim() || connector.name,
          config: {
            ...(connector.config || {}),
            url: url.trim(),
            method,
            version: version.trim() || '1.0.0',
            body: parsedBody,
          },
          ioSchema: {
            ...(connector.ioSchema || {}),
            inputs: inputs.filter((i) => i.name?.trim()),
            outputs: outputs.filter((o) => o.name?.trim()),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save endpoint settings');
      toast.success('Endpoint & schema updated');
      onDirtyChange(false);
      onRefresh();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Save failed');
      return false;
    } finally {
      setSaving(false);
    }
  }, [readOnly, connector, name, url, method, version, bodyTemplate, inputs, outputs, authHeaders, onDirtyChange, onRefresh]);

  useEffect(() => {
    if (!readOnly) {
      registerSave(() => handleSave);
      return () => registerSave(null);
    }
  }, [handleSave, readOnly, registerSave]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Endpoint Definition
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Use <code className="font-mono">{'{{paramName}}'}</code> placeholders in URLs or JSON bodies to inject runtime inputs.
            </p>
          </div>
          {readOnly && (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
              Official connector (read-only schema)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Name</label>
            <input
              type="text"
              disabled={readOnly}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                onDirtyChange(true);
              }}
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 disabled:opacity-60 outline-none focus:border-indigo-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Version (SemVer)
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={version}
              onChange={(e) => {
                setVersion(e.target.value);
                onDirtyChange(true);
              }}
              placeholder="1.0.0"
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">HTTP Method</label>
            <select
              disabled={readOnly}
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                onDirtyChange(true);
              }}
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60 outline-none focus:border-indigo-500"
            >
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="col-span-3 space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Target URL</label>
            <input
              type="url"
              disabled={readOnly}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                onDirtyChange(true);
              }}
              placeholder="https://api.example.com/v1/resource"
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {method !== 'GET' && method !== 'HEAD' && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Request Body Template (JSON)
            </label>
            <textarea
              rows={4}
              disabled={readOnly}
              value={bodyTemplate}
              onChange={(e) => {
                setBodyTemplate(e.target.value);
                onDirtyChange(true);
              }}
              placeholder='{"query": "{{query}}"}'
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60 outline-none focus:border-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Multi-Action Operations (e.g. from OpenAPI import) */}
      {actions.length > 0 && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Operations ({actions.length})
          </h3>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
            {actions.map((act) => (
              <div key={act.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-semibold">
                    {act.method}
                  </span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{act.name}</span>
                </div>
                <span className="font-mono text-[11px] text-zinc-500 truncate max-w-sm">{act.url}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inputs & Outputs Schema */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Input Parameters ({inputs.length})</h4>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setInputs((prev) => [...prev, { name: '', label: '', type: 'string', required: false }]);
                  onDirtyChange(true);
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + Add Input
              </button>
            )}
          </div>
          {inputs.length === 0 ? (
            <p className="text-xs text-zinc-400">No inputs defined.</p>
          ) : (
            <div className="space-y-2">
              {inputs.map((inp, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    placeholder="key"
                    value={inp.name}
                    onChange={(e) => {
                      const next = [...inputs];
                      next[idx] = { ...next[idx], name: e.target.value, label: next[idx].label || e.target.value };
                      setInputs(next);
                      onDirtyChange(true);
                    }}
                    className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                  />
                  <select
                    disabled={readOnly}
                    value={inp.type || 'string'}
                    onChange={(e) => {
                      const next = [...inputs];
                      next[idx] = { ...next[idx], type: e.target.value };
                      setInputs(next);
                      onDirtyChange(true);
                    }}
                    className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-700 dark:text-zinc-300"
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="boolean">boolean</option>
                    <option value="object">object</option>
                  </select>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setInputs((prev) => prev.filter((_, i) => i !== idx));
                        onDirtyChange(true);
                      }}
                      className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Output Fields ({outputs.length})</h4>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setOutputs((prev) => [...prev, { name: '', label: '', type: 'string' }]);
                  onDirtyChange(true);
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + Add Output
              </button>
            )}
          </div>
          {outputs.length === 0 ? (
            <p className="text-xs text-zinc-400">
              No outputs defined. Run a test in "Test Connection" to infer outputs automatically.
            </p>
          ) : (
            <div className="space-y-2">
              {outputs.map((out, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    placeholder="key"
                    value={out.name}
                    onChange={(e) => {
                      const next = [...outputs];
                      next[idx] = { ...next[idx], name: e.target.value, label: next[idx].label || e.target.value };
                      setOutputs(next);
                      onDirtyChange(true);
                    }}
                    className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                  />
                  <select
                    disabled={readOnly}
                    value={out.type || 'string'}
                    onChange={(e) => {
                      const next = [...outputs];
                      next[idx] = { ...next[idx], type: e.target.value };
                      setOutputs(next);
                      onDirtyChange(true);
                    }}
                    className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-700 dark:text-zinc-300"
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="boolean">boolean</option>
                    <option value="array">array</option>
                    <option value="object">object</option>
                  </select>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setOutputs((prev) => prev.filter((_, i) => i !== idx));
                        onDirtyChange(true);
                      }}
                      className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// TAB 3: DATA MAPPING (Real Module connectorMappings Persistence)
// ============================================================================
const ConnectorMappingTab: React.FC<{
  connector: Connector;
  modules: any[];
  onRefreshModules?: () => Promise<void>;
  authHeaders: () => Record<string, string>;
}> = ({ connector, modules, onRefreshModules, authHeaders }) => {
  const dataModules = useMemo(() => {
    return (modules || []).filter((mod: any) => {
      if (!mod || !mod.id) return false;
      const typeUpper = String(mod.type || '').toUpperCase();
      if (['PAGE', 'QUEUE', 'SYSTEM', 'EXTERNAL', 'FORM', 'DASHBOARD', 'SITE'].includes(typeUpper)) return false;
      if (['Queue', 'System', 'Page', 'Dashboard', 'Workspace Page'].includes(mod.category)) return false;
      if (
        mod.isGlobal ||
        mod.isIntakeTriage ||
        mod.config?.isIntakeTriage ||
        mod.config?.isWorkspacePage ||
        mod.config?.isQueue
      ) {
        return false;
      }
      return true;
    });
  }, [modules]);

  const [selectedModuleId, setSelectedModuleId] = useState<string>(() => dataModules[0]?.id || '');
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dataModules.length > 0 && !dataModules.some((m) => m.id === selectedModuleId)) {
      setSelectedModuleId(dataModules[0].id);
    } else if (dataModules.length === 0 && selectedModuleId) {
      setSelectedModuleId('');
    }
  }, [dataModules, selectedModuleId]);

  const selectedModule = useMemo(
    () => dataModules.find((m) => m.id === selectedModuleId),
    [dataModules, selectedModuleId]
  );

  const targetFields = useMemo(() => {
    if (!selectedModule) return [];
    const layout = selectedModule.layout || selectedModule.config?.layout || selectedModule.config?.fields || [];
    return flattenFields(layout).filter(
      (f: any) => !['heading', 'divider', 'spacer', 'alert', 'connector'].includes(f.type)
    );
  }, [selectedModule]);

  const outputs = connector.ioSchema?.outputs || [];

  useEffect(() => {
    if (!selectedModule) {
      setMappings({});
      return;
    }
    const existing = selectedModule.config?.connectorMappings?.[connector.id] || {};
    setMappings({ ...existing });
  }, [selectedModule, connector.id]);

  const handleAutoMap = () => {
    const next = { ...mappings };
    let count = 0;
    outputs.forEach((out) => {
      if (next[out.name]) return;
      const match = targetFields.find(
        (f: any) =>
          f.name?.toLowerCase() === out.name.toLowerCase() ||
          f.label?.toLowerCase() === (out.label || out.name).toLowerCase()
      );
      if (match) {
        next[out.name] = match.id;
        count++;
      }
    });
    setMappings(next);
    toast.info(count > 0 ? `Auto-mapped ${count} fields` : 'No matching fields found');
  };

  const handleSaveMapping = async () => {
    if (!selectedModule) return;
    setSaving(true);
    try {
      const nextConfig = {
        ...(selectedModule.config || {}),
        connectorMappings: {
          ...(selectedModule.config?.connectorMappings || {}),
          [connector.id]: mappings,
        },
      };
      const res = await fetch(`${API_BASE_URL}/api/data/modules/${selectedModule.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ config: nextConfig }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save module mapping');
      }
      toast.success(`Data mapping saved to ${selectedModule.name}`);
      if (onRefreshModules) await onRefreshModules();
    } catch (err: any) {
      toast.error(err.message || 'Could not save mapping');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Module Field Mapping
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Map output fields from this connector directly to fields in any workspace Module.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedModuleId}
            onChange={(e) => setSelectedModuleId(e.target.value)}
            className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
          >
            {dataModules.length === 0 && <option value="">No modules available</option>}
            {dataModules.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAutoMap}
            disabled={outputs.length === 0 || targetFields.length === 0}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <Wand2 size={13} />
            <span>Auto-Map</span>
          </button>
        </div>
      </div>

      {outputs.length === 0 ? (
        <p className="text-xs text-zinc-500 py-6 text-center">
          This connector has no output fields defined yet. Add outputs in "Endpoints &amp; Schema" or run a live test to infer them.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-4 px-3 py-1.5 text-[11px] font-medium text-zinc-500 border-b border-zinc-100 dark:border-zinc-800">
            <div>Connector Output Field</div>
            <div>Target Module Field ({selectedModule?.name || '—'})</div>
          </div>
          {outputs.map((out) => (
            <div
              key={out.name}
              className="grid grid-cols-2 gap-4 px-3 py-2 items-center rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-950/60"
            >
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">{out.label || out.name}</p>
                <p className="text-[11px] font-mono text-zinc-400">{out.name} ({out.type || 'string'})</p>
              </div>
              <select
                value={mappings[out.name] || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setMappings((prev) => {
                    const next = { ...prev };
                    if (!val) delete next[out.name];
                    else next[out.name] = val;
                    return next;
                  });
                }}
                className="h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
              >
                <option value="">Unmapped</option>
                {targetFields.map((f: any) => (
                  <option key={f.id} value={f.id}>
                    {f.label || f.name} ({f.name})
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {selectedModule && outputs.length > 0 && (
        <div className="flex justify-end pt-2">
          <Button
            onClick={handleSaveMapping}
            disabled={saving}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-4 py-2 rounded-lg cursor-pointer"
          >
            {saving ? <AuroraSpinner className="w-3.5 h-3.5" /> : <Save size={14} />}
            <span>Save Module Mapping</span>
          </Button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// TAB 4: TEST CONNECTION (Postman-style Live Runner + Infer Output Schema)
// ============================================================================
const ConnectorTestTab: React.FC<{
  connector: Connector;
  onRefresh: () => void;
  authHeaders: () => Record<string, string>;
}> = ({ connector, onRefresh, authHeaders }) => {
  const actions = connector.config?.actions || [];
  const [selectedActionId, setSelectedActionId] = useState<string>(actions[0]?.id || '');
  const [testData, setTestData] = useState<Record<string, any>>({});
  const [result, setResult] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [inferring, setInferring] = useState(false);

  const activeAction = actions.find((a) => a.id === selectedActionId);
  const inputs =
    (activeAction?.inputs && activeAction.inputs.length > 0 ? activeAction.inputs : connector.ioSchema?.inputs) || [];

  const runTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/nexus-proxy/execute`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          connectorId: connector.id,
          actionId: selectedActionId || undefined,
          payload: testData,
          test: true,
        }),
      });
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      setResult({ ...data, _ok: res.ok, _status: data.httpStatus || res.status });
    } catch (err: any) {
      setResult({ _ok: false, _status: 0, error: err.message || 'Network error while executing test' });
    } finally {
      setTesting(false);
    }
  };

  const handleInferSchema = async () => {
    if (!connector.isCustom || !result?.data || typeof result.data !== 'object') return;
    setInferring(true);
    try {
      const sampleObj = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!sampleObj || typeof sampleObj !== 'object') {
        toast.info('Response is not a JSON object');
        return;
      }
      const inferredOutputs = Object.entries(sampleObj).map(([k, v]) => ({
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
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          ioSchema: {
            ...(connector.ioSchema || {}),
            outputs: inferredOutputs,
          },
        }),
      });
      if (!res.ok) throw new Error('Failed to update output schema');
      toast.success(`Inferred ${inferredOutputs.length} output fields from live response`);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Schema inference failed');
    } finally {
      setInferring(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Test Request</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Send a live request through Aurora's encrypted server-side proxy.
          </p>
        </div>

        {actions.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Operation</label>
            <select
              value={selectedActionId}
              onChange={(e) => setSelectedActionId(e.target.value)}
              className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
            >
              {actions.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.method}] {a.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-3">
          {inputs.length === 0 ? (
            <p className="text-xs text-zinc-400">No input parameters configured. Click Send Test Request to run.</p>
          ) : (
            inputs.map((inp: any) => (
              <div key={inp.name} className="space-y-1">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  {inp.label || inp.name}
                  {inp.required && <span className="text-rose-500 ml-1">*</span>}
                </label>
                <input
                  type="text"
                  placeholder={inp.description || `Enter ${inp.label || inp.name}`}
                  value={testData[inp.name] || ''}
                  onChange={(e) => setTestData((prev) => ({ ...prev, [inp.name]: e.target.value }))}
                  className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                />
              </div>
            ))
          )}
        </div>

        <Button
          onClick={runTest}
          disabled={testing}
          className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg text-xs font-medium cursor-pointer"
        >
          {testing ? <AuroraSpinner className="w-4 h-4" /> : <Play size={14} />}
          <span>{testing ? 'Sending request...' : 'Send Test Request'}</span>
        </Button>
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Response</span>
          <div className="flex items-center gap-2">
            {result && (
              <>
                <span
                  className={clsx(
                    'px-2 py-0.5 rounded-full text-[11px] font-mono font-medium',
                    result._ok
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  )}
                >
                  {result._status ? `HTTP ${result._status}` : 'Error'}
                </span>
                {result.durationMs != null && (
                  <span className="text-[11px] font-mono text-zinc-500">{result.durationMs}ms</span>
                )}
              </>
            )}
            {connector.isCustom && result?._ok && result?.data && (
              <button
                type="button"
                disabled={inferring}
                onClick={handleInferSchema}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium hover:bg-indigo-100 cursor-pointer"
              >
                <Wand2 size={11} />
                <span>{inferring ? 'Inferring...' : 'Infer Output Schema'}</span>
              </button>
            )}
          </div>
        </div>

        {result?.requestPreview && (
          <div className="px-4 py-2 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-500 truncate">
            {result.requestPreview.method} {result.requestPreview.url}
          </div>
        )}

        <div className="flex-1 p-4 bg-zinc-50/50 dark:bg-zinc-950 font-mono text-[11px] overflow-auto max-h-[420px] text-zinc-800 dark:text-zinc-200">
          {result ? (
            <pre className="whitespace-pre-wrap break-words">
              {JSON.stringify(result.error ? { error: result.error, requestPreview: result.requestPreview } : result.data, null, 2)}
            </pre>
          ) : (
            <div className="h-48 flex flex-col items-center justify-center text-zinc-400">
              <Zap className="w-6 h-6 mb-2 opacity-40" />
              <p className="text-xs font-sans">Run a test request to inspect the live response.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// TAB 5: ACTIVITY LOGS (Real Redacted ConnectorLog with Expandable Inspector)
// ============================================================================
const ConnectorLogsTab: React.FC<{
  connector: Connector;
  authHeaders: () => Record<string, string>;
}> = ({ connector, authHeaders }) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'SUCCESS' | 'ERROR'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/logs${qs}`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load activity logs (HTTP ${res.status})`);
      }
      const data = await res.json();
      setLogs(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Could not load activity logs');
    } finally {
      setLoading(false);
    }
  }, [connector.id, statusFilter, authHeaders]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Activity Logs</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Audited execution history with automatic credential redaction.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
            {(['all', 'SUCCESS', 'ERROR'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={clsx(
                  'px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer',
                  statusFilter === s
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                {s === 'all' ? 'All' : s === 'SUCCESS' ? 'Success' : 'Failed'}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={fetchLogs} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg">
            <RefreshCw size={12} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {error ? (
        <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      ) : loading ? (
        <PageLoader variant="compact" label="Loading activity logs..." className="py-10" />
      ) : logs.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-10">
          No executions recorded yet for this filter.
        </p>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500">
              <tr>
                <th className="py-2.5 px-3 w-6" />
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {logs.map((log) => {
                const meta = log.payload?.metadata || {};
                const isOk = log.status === 'SUCCESS';
                const expanded = expandedId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedId(expanded ? null : log.id)}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-950/60 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 text-zinc-400">
                        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={clsx(
                            'px-2 py-0.5 rounded-full text-[11px] font-medium',
                            isOk
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {meta.httpStatus ? `HTTP ${meta.httpStatus}` : log.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-400">
                        {meta.isTest ? 'Test' : meta.source || log.moduleName || 'Proxy'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-500">
                        {meta.durationMs != null ? `${meta.durationMs}ms` : '—'}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-zinc-50/70 dark:bg-zinc-950/70">
                        <td colSpan={5} className="p-4 space-y-3">
                          {log.errorMessage && (
                            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-xs text-rose-700 dark:text-rose-300 font-mono">
                              {log.errorMessage}
                            </div>
                          )}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <p className="text-[11px] font-medium text-zinc-500 mb-1">Request (Redacted)</p>
                              <pre className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono overflow-auto max-h-44">
                                {JSON.stringify(log.payload || {}, null, 2)}
                              </pre>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium text-zinc-500 mb-1">Response</p>
                              <pre className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono overflow-auto max-h-44">
                                {JSON.stringify(log.response || {}, null, 2)}
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// TAB 6: WHERE USED (Cross-Aurora Dependency Inspector)
// ============================================================================
const ConnectorWhereUsedTab: React.FC<{
  connector: Connector;
  authHeaders: () => Record<string, string>;
}> = ({ connector, authHeaders }) => {
  const navigate = useNavigate();
  const [references, setReferences] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/dependencies`, {
          headers: authHeaders(),
        });
        if (res.ok && active) {
          const data = await res.json();
          setReferences(Array.isArray(data.references) ? data.references : []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [connector.id, authHeaders]);

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Where This Connector Is Used
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Live references across Modules, Automations, Workflows, Global Lists, and Saved Queries.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
          {references.length} {references.length === 1 ? 'Reference' : 'References'}
        </span>
      </div>

      {loading ? (
        <PageLoader variant="compact" label="Scanning workspace dependencies..." className="py-10" />
      ) : references.length === 0 ? (
        <div className="py-12 text-center space-y-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
            Not attached to any workspace assets yet
          </p>
          <p className="text-xs text-zinc-400">
            Use this connector inside a Module, Automation, Workflow, or Global List sync.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/workspace/settings/platform-modules/automation-management')}
              className="inline-flex items-center gap-1.5 text-xs rounded-lg"
            >
              <Zap size={13} />
              <span>Open Automations</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/workspace/settings/platform-modules/workflows-library')}
              className="inline-flex items-center gap-1.5 text-xs rounded-lg"
            >
              <GitBranch size={13} />
              <span>Open Workflows</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {references.map((ref) => (
            <button
              key={`${ref.assetType}-${ref.id}`}
              type="button"
              onClick={() => navigate(ref.route)}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Layout size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {ref.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {ref.detail}
                  </p>
                </div>
              </div>
              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
