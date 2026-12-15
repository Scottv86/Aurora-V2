import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plug,
  Play,
  Sparkles,
  MoreHorizontal,
  Download,
  Trash2,
  SlidersHorizontal,
  Lock,
  Globe,
  Box,
  Activity,
  GitBranch,
  Link2,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Layout,
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { clsx } from 'clsx';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../../config';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { EmptyState } from '../../UI/EmptyState';
import { PageLoader } from '../../UI/PageLoader';
import { Button } from '../../UI/Primitives';
import {
  IntegrationPipelineCanvas,
  PipelineStageId,
} from './IntegrationPipelineCanvas';
import {
  IntegrationInspectorPanel,
  IntegrationInspectorDraft,
} from './IntegrationInspectorPanel';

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

export interface IntegrationStudioWorkspaceProps {
  connector?: any;
  activeConnector?: any;
  loading: boolean;
  modules: any[];
  onRefresh: () => void;
  onRefreshModules?: () => Promise<void>;
  onToggleActivation: () => Promise<void>;
  onDeleteRequest: (e: React.MouseEvent, connector: any) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  registerSaveFn: (fn: (() => Promise<boolean>) | null) => void;
  authHeaders: () => Record<string, string>;
}

export const IntegrationStudioWorkspace: React.FC<IntegrationStudioWorkspaceProps> = ({
  connector,
  activeConnector,
  loading,
  modules,
  onRefresh,
  onRefreshModules,
  onToggleActivation,
  onDeleteRequest,
  onClose,
  onDirtyChange,
  registerSaveFn,
  authHeaders,
}) => {
  const navigate = useNavigate();

  const [studioMode, setStudioMode] = useState<'pipeline' | 'activity'>('pipeline');
  const [selectedStage, setSelectedStage] = useState<PipelineStageId>('endpoint');
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'test'>('properties');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);

  const actions: any[] = connector?.config?.actions || [];
  const [selectedActionId, setSelectedActionId] = useState<string>(actions[0]?.id || '');

  // Unified draft state for the top bar Save button
  const [draft, setDraft] = useState<IntegrationInspectorDraft>({
    authType: 'none',
    secrets: {},
    maxRetries: 2,
    timeoutMs: 15000,
    method: 'GET',
    url: '',
    version: '1.0.0',
    bodyTemplate: '',
    inputs: [],
    outputs: [],
  });
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [revokingKey, setRevokingKey] = useState<string | null>(null);

  // Live Test state (shared between Pipeline Canvas & Test Console)
  const [testInputs, setTestInputs] = useState<Record<string, string>>({});
  const [isTesting, setIsTesting] = useState(false);
  const [lastTestResult, setLastTestResult] = useState<any>(null);
  const [inferringOutputs, setInferringOutputs] = useState(false);

  // Where Used dependencies
  const [dependencies, setDependencies] = useState<any[]>([]);
  const [loadingDeps, setLoadingDeps] = useState(false);

  // Activity Logs state
  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'SUCCESS' | 'ERROR'>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Filter modules strictly to real Data Modules (no Workspace Pages, Queues, Dashboards, Forms)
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
  const [savingMapping, setSavingMapping] = useState(false);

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

  useEffect(() => {
    if (!selectedModule || !connector?.id) {
      setMappings({});
      return;
    }
    setMappings({ ...(selectedModule.config?.connectorMappings?.[connector.id] || {}) });
  }, [selectedModule, connector?.id]);

  // Sync draft when connector changes
  useEffect(() => {
    if (!connector) return;
    setDraft({
      authType: connector.config?.auth?.type || connector.ioSchema?.authType || 'none',
      secrets: {},
      maxRetries: connector.config?.retryPolicy?.maxRetries ?? 2,
      timeoutMs: connector.config?.retryPolicy?.timeoutMs ?? 15000,
      method: connector.config?.method || connector.ioSchema?.method || 'GET',
      url: connector.config?.url || connector.ioSchema?.endpointUrl || '',
      version: connector.config?.version || connector.version || '1.0.0',
      bodyTemplate: connector.config?.body
        ? typeof connector.config.body === 'string'
          ? connector.config.body
          : JSON.stringify(connector.config.body, null, 2)
        : '',
      inputs: connector.ioSchema?.inputs || [],
      outputs: connector.ioSchema?.outputs || [],
    });
    setSelectedActionId(connector.config?.actions?.[0]?.id || '');
    setIsDirty(false);
    onDirtyChange(false);
    setLastTestResult(null);
  }, [connector?.id]);

  // Fetch Where Used dependencies
  useEffect(() => {
    if (!connector?.id) return;
    let active = true;
    (async () => {
      setLoadingDeps(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/dependencies`, {
          headers: authHeaders(),
        });
        if (res.ok && active) {
          const data = await res.json();
          setDependencies(Array.isArray(data.references) ? data.references : []);
        }
      } finally {
        if (active) setLoadingDeps(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [connector?.id, authHeaders]);

  // Fetch Activity Logs when Activity mode is open
  const fetchLogs = useCallback(async () => {
    if (!connector?.id) return;
    setLoadingLogs(true);
    try {
      const qs = logStatusFilter !== 'all' ? `?status=${logStatusFilter}` : '';
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/logs${qs}`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, [connector?.id, logStatusFilter, authHeaders]);

  useEffect(() => {
    if (studioMode === 'activity') {
      fetchLogs();
    }
  }, [studioMode, fetchLogs]);

  const configFields = useMemo(() => {
    if (connector?.ioSchema?.config && connector.ioSchema.config.length > 0) {
      return connector.ioSchema.config;
    }
    return getAuthConfigFields(draft.authType);
  }, [connector?.ioSchema?.config, draft.authType]);

  const handleUpdateDraft = (patch: Partial<IntegrationInspectorDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
    onDirtyChange(true);
  };

  // Single unified Save handler for the top bar
  const handleSaveAll = useCallback(async (): Promise<boolean> => {
    if (!connector?.id) return true;
    setIsSaving(true);
    try {
      const nonEmptySecrets = Object.fromEntries(
        Object.entries(draft.secrets).filter(([, v]) => v && v.trim() !== '')
      );
      if (Object.keys(nonEmptySecrets).length > 0) {
        const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}/config`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({ secrets: nonEmptySecrets }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to save credentials (HTTP ${res.status})`);
      }

      // Save endpoint, auth, retry policy & schema (custom directly, or tenant-isolated override for official connectors)
      let parsedBody: any = draft.bodyTemplate.trim() || undefined;
      if (parsedBody && (parsedBody.startsWith('{') || parsedBody.startsWith('['))) {
        try {
          parsedBody = JSON.parse(parsedBody);
        } catch {}
      }

      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          config: {
            ...(connector.config || {}),
            url: draft.url.trim(),
            method: draft.method,
            version: draft.version.trim() || '1.0.0',
            body: parsedBody,
            auth: { ...(connector.config?.auth || {}), type: draft.authType },
            retryPolicy: {
              maxRetries: draft.maxRetries,
              baseDelayMs: 500,
              timeoutMs: draft.timeoutMs,
            },
          },
          ioSchema: {
            ...(connector.ioSchema || {}),
            config: configFields,
            inputs: draft.inputs.filter((i) => i.name?.trim()),
            outputs: draft.outputs.filter((o) => o.name?.trim()),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to save connector (HTTP ${res.status})`);

      toast.success('Connector saved');
      setDraft((prev) => ({ ...prev, secrets: {} }));
      setIsDirty(false);
      onDirtyChange(false);
      onRefresh();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Failed to save connector');
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [connector, draft, configFields, authHeaders, onDirtyChange, onRefresh]);

  useEffect(() => {
    registerSaveFn(handleSaveAll);
    return () => registerSaveFn(null);
  }, [handleSaveAll, registerSaveFn]);

  const handleRevokeSecret = async (secretKey: string) => {
    if (!connector?.id) return;
    setRevokingKey(secretKey);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/connectors/${connector.id}/secrets/${encodeURIComponent(secretKey)}`,
        { method: 'DELETE', headers: authHeaders() }
      );
      if (!res.ok) throw new Error('Failed to revoke credential');
      toast.success(`Credential "${secretKey}" revoked`);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Could not revoke credential');
    } finally {
      setRevokingKey(null);
    }
  };

  const handleRunTest = async () => {
    if (!connector?.id) return;
    setIsTesting(true);
    setLastTestResult(null);
    setStudioMode('pipeline');
    try {
      const res = await fetch(`${API_BASE_URL}/api/nexus-proxy/execute`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          connectorId: connector.id,
          actionId: selectedActionId || undefined,
          payload: testInputs,
          test: true,
        }),
      });
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      setLastTestResult({ ...data, _ok: res.ok, _status: data.httpStatus || res.status });
      setRightOpen(true);
      setInspectorTab('test');
      if (res.ok) {
        toast.success(`Test succeeded (${data.httpStatus || 200} OK · ${data.durationMs || 0}ms)`);
      } else {
        toast.error(data.error || `Test failed (HTTP ${res.status})`);
      }
    } catch (err: any) {
      setLastTestResult({ _ok: false, _status: 0, error: err.message || 'Network error' });
      toast.error(err.message || 'Test request failed');
    } finally {
      setIsTesting(false);
    }
  };

  const handleInferOutputs = async () => {
    if (!connector?.id || !lastTestResult?.data || typeof lastTestResult.data !== 'object') return;
    setInferringOutputs(true);
    try {
      const sample = Array.isArray(lastTestResult.data) ? lastTestResult.data[0] : lastTestResult.data;
      if (!sample || typeof sample !== 'object') {
        toast.info('Response is not a JSON object');
        return;
      }
      const inferred = Object.entries(sample).map(([k, v]) => ({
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
          ioSchema: { ...(connector.ioSchema || {}), outputs: inferred },
        }),
      });
      if (!res.ok) throw new Error('Failed to save inferred outputs');
      setDraft((prev) => ({ ...prev, outputs: inferred }));
      toast.success(`Inferred ${inferred.length} output fields from live response`);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Schema inference failed');
    } finally {
      setInferringOutputs(false);
    }
  };

  const handleSaveMapping = async () => {
    if (!selectedModule || !connector?.id) return;
    setSavingMapping(true);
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
        throw new Error(err.error || 'Failed to save mapping');
      }
      toast.success(`Field mapping saved to ${selectedModule.name}`);
      if (onRefreshModules) await onRefreshModules();
    } catch (err: any) {
      toast.error(err.message || 'Could not save mapping');
    } finally {
      setSavingMapping(false);
    }
  };

  const handleUpdateDetails = async ({ name: nextName, description: nextDesc }: { name: string; description: string }) => {
    if (!connector?.isCustom) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/connectors/${connector.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          name: nextName.trim() || connector.name,
          config: { ...(connector.config || {}), description: nextDesc },
        }),
      });
      if (!res.ok) throw new Error('Failed to update connector details');
      toast.success('Connector details updated');
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Could not update connector details');
    }
  };

  const handleExportJson = () => {
    if (!connector) return;
    const blob = new Blob([JSON.stringify(connector, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${connector.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.connector.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported connector JSON');
  };

  // Live merged connector view so canvas reflects draft edits immediately
  const liveConnector = useMemo(() => {
    if (!connector) return null;
    return {
      ...connector,
      config: {
        ...(connector.config || {}),
        url: draft.url,
        method: draft.method,
        version: draft.version,
        auth: { ...(connector.config?.auth || {}), type: draft.authType },
        retryPolicy: { maxRetries: draft.maxRetries, timeoutMs: draft.timeoutMs },
      },
      ioSchema: {
        ...(connector.ioSchema || {}),
        inputs: draft.inputs,
        outputs: draft.outputs,
        config: configFields,
      },
    };
  }, [connector, draft, configFields]);

  const savedSecretsCount = activeConnector?.secrets?.length || 0;
  const needsCredentials = configFields.length > 0 && savedSecretsCount === 0;

  const connectorLifecycle = useStudioLifecycle({
    studioType: 'integration',
    artifactId: connector?.id ? String(connector.id) : null,
    artifactName: connector?.name || 'Untitled Connector',
    isDirty,
    getSnapshot: () => ({
      connector,
      activeConnector,
      mappings,
    }),
    onPersistDraft: async () => {
      await handleSaveAll();
    },
  });

  return (
    <div className="flex flex-col h-full w-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      {/* Unified 48px Studio Top Bar (Exact Form/Module Studio Alignment) */}
      <BuilderTopBar
        builderName="Integrations Studio"
        builderIcon={Plug}
        onClose={onClose}
        isDirty={isDirty}
        lifecycle={connectorLifecycle}
        artifactDetails={{
          artifactType: 'Connector',
          name: connector?.name || '',
          description: connector?.config?.description || connector?.description || '',
          placeholder: 'Untitled Connector',
          readOnly: !connector?.isCustom,
          onUpdate: handleUpdateDetails,
        }}
        leftExtra={
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              v{draft.version || '1.0.0'}
            </span>
            <span
              className={clsx(
                'px-2 py-0.5 rounded-full text-[11px] font-medium',
                activeConnector?.isActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
              )}
            >
              {activeConnector?.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        }
        center={
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setStudioMode('pipeline')}
              className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                studioMode === 'pipeline'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              )}
            >
              <GitBranch size={13} />
              <span>Pipeline</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('activity')}
              className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                studioMode === 'activity'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              )}
            >
              <Activity size={13} />
              <span>Activity</span>
            </button>
          </div>
        }
        right={
          <div className="flex items-center gap-1.5">
            {studioMode === 'pipeline' && (
              <>
                <button
                  type="button"
                  onClick={() => setLeftOpen((v) => !v)}
                  title={leftOpen ? 'Hide Explorer' : 'Show Explorer'}
                  className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {leftOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => setRightOpen((v) => !v)}
                  title={rightOpen ? 'Hide Inspector' : 'Show Inspector'}
                  className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleRunTest}
              disabled={isTesting}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
            >
              <Play size={12} className="text-indigo-500" />
              <span className="hidden sm:inline">{isTesting ? 'Testing...' : 'Test'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleActivation}
              className={clsx(
                'h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                activeConnector?.isActive
                  ? 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/30'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
              )}
            >
              {activeConnector?.isActive ? 'Deactivate' : 'Activate'}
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

            {connector && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowOverflowMenu((prev) => !prev)}
                  title="More connector actions"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                          handleExportJson();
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
                          onDeleteRequest(e, connector);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left cursor-pointer"
                      >
                        <Trash2 size={13} />
                        {connector.isCustom ? 'Delete Connector' : 'Disconnect'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        }
        onSave={handleSaveAll}
        isSaving={isSaving}
        saveDisabled={!isDirty}
      />

      {/* Body */}
      {loading && !connector ? (
        <PageLoader variant="compact" label="Loading connector..." className="py-20" />
      ) : !connector || !liveConnector ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <EmptyState
            icon={Plug}
            title="Connector not found"
            description="This connector may have been removed or is not accessible in this workspace."
            action={{ label: 'Close Studio', onClick: onClose }}
          />
        </div>
      ) : studioMode === 'pipeline' ? (
        <div className="flex-1 flex overflow-hidden min-h-0">
          {/* LEFT EXPLORER PANEL */}
          {leftOpen && (
            <aside className="hidden md:flex w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 flex-col overflow-y-auto p-3 space-y-5 custom-scrollbar">
              {/* Pipeline Stages */}
              <div className="space-y-1">
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Pipeline Stages
                </div>
                {[
                  {
                    id: 'inputs' as PipelineStageId,
                    label: '1. Inputs',
                    icon: SlidersHorizontal,
                    badge: `${draft.inputs.length}`,
                    warn: false,
                  },
                  {
                    id: 'auth' as PipelineStageId,
                    label: '2. Auth & Security',
                    icon: Lock,
                    badge: needsCredentials ? 'Setup' : 'OK',
                    warn: needsCredentials,
                  },
                  {
                    id: 'endpoint' as PipelineStageId,
                    label: '3. HTTP Request',
                    icon: Globe,
                    badge: draft.method,
                    warn: !draft.url,
                  },
                  {
                    id: 'mapping' as PipelineStageId,
                    label: '4. Field Mapping',
                    icon: Box,
                    badge: `${Object.values(mappings).filter(Boolean).length}`,
                    warn: false,
                  },
                ].map((st) => {
                  const Icon = st.icon;
                  const active = selectedStage === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSelectedStage(st.id);
                        setInspectorTab('properties');
                        setRightOpen(true);
                      }}
                      className={clsx(
                        'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        <Icon size={14} className="shrink-0" />
                        <span className="truncate">{st.label}</span>
                      </span>
                      <span
                        className={clsx(
                          'px-1.5 py-0.5 rounded text-[10px] font-mono font-medium shrink-0',
                          st.warn
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        )}
                      >
                        {st.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Multi-action Operations (if OpenAPI / multi-action) */}
              {actions.length > 0 && (
                <div className="space-y-1 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Operations ({actions.length})
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto custom-scrollbar">
                    {actions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => setSelectedActionId(act.id)}
                        className={clsx(
                          'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer',
                          selectedActionId === act.id
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white font-medium'
                            : 'text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        )}
                      >
                        <span className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 w-9 shrink-0">
                          {act.method}
                        </span>
                        <span className="truncate">{act.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Where Used Dependencies */}
              <div className="space-y-1.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="px-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <Link2 size={11} />
                    Where Used
                  </span>
                  <span>{dependencies.length}</span>
                </div>
                {loadingDeps ? (
                  <p className="px-2 text-[11px] text-zinc-400">Scanning...</p>
                ) : dependencies.length === 0 ? (
                  <p className="px-2 text-[11px] text-zinc-400 leading-relaxed">
                    Not attached to any Modules, Automations, or Workflows yet.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {dependencies.map((ref) => (
                      <button
                        key={`${ref.assetType}-${ref.id}`}
                        type="button"
                        onClick={() => navigate(ref.route)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-zinc-200/70 dark:border-zinc-800 hover:border-indigo-400 text-left transition-colors cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                            {ref.name}
                          </p>
                          <p className="text-[10px] text-zinc-400 truncate">{ref.detail}</p>
                        </div>
                        <ArrowRight size={12} className="text-zinc-400 group-hover:text-indigo-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* CENTER VISUAL PIPELINE CANVAS */}
          <IntegrationPipelineCanvas
            connector={liveConnector}
            activeConnector={activeConnector}
            selectedStage={selectedStage}
            onSelectStage={(stage) => {
              setSelectedStage(stage);
              setInspectorTab('properties');
              setRightOpen(true);
            }}
            selectedActionId={selectedActionId}
            onRunQuickTest={handleRunTest}
            isTesting={isTesting}
            lastTestResult={lastTestResult}
            dataModules={dataModules}
            selectedModuleId={selectedModuleId}
            onSelectModuleId={setSelectedModuleId}
            mappings={mappings}
            onChangeMappings={setMappings}
            onSaveMapping={handleSaveMapping}
            savingMapping={savingMapping}
          />

          {/* RIGHT CONTEXTUAL INSPECTOR */}
          {rightOpen && (
            <aside className="hidden lg:block w-[360px] shrink-0 h-full overflow-hidden">
              <IntegrationInspectorPanel
                connector={connector}
                activeConnector={activeConnector}
                selectedStage={selectedStage}
                inspectorTab={inspectorTab}
                onChangeInspectorTab={setInspectorTab}
                draft={draft}
                onUpdateDraft={handleUpdateDraft}
                onRevokeSecret={handleRevokeSecret}
                revokingKey={revokingKey}
                testInputs={testInputs}
                onChangeTestInputs={setTestInputs}
                onRunTest={handleRunTest}
                isTesting={isTesting}
                lastTestResult={lastTestResult}
                onInferOutputs={handleInferOutputs}
                inferringOutputs={inferringOutputs}
                configFields={configFields}
              />
            </aside>
          )}

          {/* RIGHT DOCKED UNIFIED AI DRAWER */}
          <StudioAICopilotDrawer
            isOpen={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            entityContext={{
              domain: 'integration',
              id: connector.id,
              title: connector.name,
              status: activeConnector?.isActive ? 'active' : 'inactive',
              activeTab: selectedStage,
              keyAttributes: {
                category: connector.category,
                isCustom: Boolean(connector.isCustom),
                method: draft.method,
                endpointUrl: draft.url,
                authType: draft.authType,
                version: draft.version,
                outputsCount: draft.outputs.length,
              },
            }}
          />
        </div>
      ) : (
        /* ACTIVITY MODE: Full-width Redacted Execution Logs */
        <div className="flex-1 overflow-y-auto p-6 lg:p-8">
          <div className="max-w-5xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Execution Activity Logs
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Audited proxy requests with automatic credential redaction.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                  {(['all', 'SUCCESS', 'ERROR'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setLogStatusFilter(s)}
                      className={clsx(
                        'px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer',
                        logStatusFilter === s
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

            {loadingLogs ? (
              <PageLoader variant="compact" label="Loading activity logs..." className="py-12" />
            ) : logs.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-12">
                No executions recorded yet. Click "Test" in the top bar to send a live request.
              </p>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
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
                      const expanded = expandedLogId === log.id;
                      return (
                        <React.Fragment key={log.id}>
                          <tr
                            onClick={() => setExpandedLogId(expanded ? null : log.id)}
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
        </div>
      )}
    </div>
  );
};
