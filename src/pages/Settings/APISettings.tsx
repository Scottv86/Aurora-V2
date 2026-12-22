import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Code,
  Search,
  Play,
  ChevronRight,
  Copy,
  Check,
  Loader2,
  Globe,
  Lock,
  ExternalLink,
  PanelRightClose,
  PanelRightOpen,
  Terminal,
  X,
  KeyRound,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  SettingsSubNavLayout,
  SettingsSubNavGroup,
} from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import {
  API_CATALOG,
  API_CATEGORIES,
  APICatalogEntry,
  APIOperation,
  HttpMethod,
} from '../../config/apiCatalog';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

const METHOD_BADGE_MAP: Record<HttpMethod, string> = {
  GET: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-500/25',
  POST: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/25',
  PUT: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/25',
  PATCH: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25',
  DELETE: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-500/25',
};

const LANGUAGE_LABELS: Record<'curl' | 'javascript' | 'python', string> = {
  curl: 'cURL',
  javascript: 'JavaScript',
  python: 'Python',
};

export const APISettings = () => {
  const location = useLocation();
  const isSettingsMode = location.pathname.startsWith('/workspace/settings');
  const { tenant } = usePlatform();
  const { session } = useAuth();

  const [selectedApiId, setSelectedApiId] = useState<string>(API_CATALOG[0]?.id || 'modules');
  const [selectedOpId, setSelectedOpId] = useState<string>(API_CATALOG[0]?.operations[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');

  // Sandbox State
  const [devLanguage, setDevLanguage] = useState<'curl' | 'javascript' | 'python'>('curl');
  const [sandboxSelectedSku, setSandboxSelectedSku] = useState('');
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [sandboxResponse, setSandboxResponse] = useState<any>(null);
  const [sandboxStatus, setSandboxStatus] = useState<number | null>(null);
  const [sandboxRunning, setSandboxRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(true);

  // Developer API Keys Management State
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>(['read:workflows', 'execute:workflows']);
  const [creatingKey, setCreatingKey] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);

  const AVAILABLE_SCOPES = [
    { id: 'read:pages', label: 'Read Workspace Pages & Dependencies' },
    { id: 'write:pages', label: 'Create, Update, Duplicate & Delete Workspace Pages' },
    { id: 'read:reports', label: 'Read Reports & Dependencies' },
    { id: 'write:reports', label: 'Create, Update, Duplicate, AI-Generate & Delete Reports' },
    { id: 'execute:reports', label: 'Execute & Export Report Datasets (CSV/JSON)' },
    { id: 'read:sites', label: 'Read Sites, Portals, Pages, Analytics & Domain Status' },
    { id: 'write:sites', label: 'Create, Update, Duplicate, Manage Pages & Delete Sites' },
    { id: 'publish:sites', label: 'Publish & Unpublish Live Sites & Portals' },
    { id: 'read:menus', label: 'Read Workspace Menus, Resolved Views & Link Health' },
    { id: 'write:menus', label: 'Update Menus & Reset Role/Team/User Overrides' },
    { id: 'read:modules', label: 'Read Modules, Schemas, Dependencies & Export Bundles' },
    { id: 'write:modules', label: 'Create, Update, Duplicate, Import, Manage Fields & Deploy Modules' },
    { id: 'read:records', label: 'Read & Query Records across Modules' },
    { id: 'write:records', label: 'Create, Bulk-Import, Update & Delete Records' },
    { id: 'read:forms', label: 'Read Forms, Schemas & Dependencies' },
    { id: 'write:forms', label: 'Create, Update, Publish & Delete Forms' },
    { id: 'read:form_submissions', label: 'Read Form Submissions, Drafts & Analytics' },
    { id: 'execute:forms', label: 'Submit Forms, Dry-Run Validate & Mint Prefill Links' },
    { id: 'read:agents', label: 'Read AI Agents & Run Logs' },
    { id: 'execute:agents', label: 'Run & Invoke AI Agents' },
    { id: 'write:agents', label: 'Create, Update & Delete AI Agents' },
    { id: 'read:workflows', label: 'Read Workflows & Runs' },
    { id: 'execute:workflows', label: 'Trigger, Simulate & Resume Workflows' },
    { id: 'write:workflows', label: 'Create, Update & Publish Workflows' },
    { id: 'read:automations', label: 'Read Automations, Runs & Quarantine' },
    { id: 'execute:automations', label: 'Trigger, Simulate & Replay Automations' },
    { id: 'write:automations', label: 'Create, Update & Publish Automations' },
    { id: 'read:content', label: 'Read Content Templates, Dependencies & Generated Documents' },
    { id: 'write:content', label: 'Create, Update, Duplicate & Delete Content Templates' },
    { id: 'execute:content', label: 'Render Content Templates & Generate Documents' },
    { id: 'read:testing', label: 'Read Test Suites, Runs, Recordings & Deploy Gates' },
    { id: 'execute:testing', label: 'Trigger Test Runs, Update Steps & Record UAT Sign-Off' },
    { id: 'write:testing', label: 'Create, Update & Delete Test Suites, Cases & Sign-In Profiles' },
    { id: 'manage:settings', label: 'Full Settings Admin' },
  ];

  const fetchApiKeys = async () => {
    if (!tenant?.id) return;
    setLoadingKeys(true);
    try {
      const token = session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/api-keys`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setApiKeys(Array.isArray(data) ? data : []);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingKeys(false);
    }
  };

  useEffect(() => {
    if (selectedApiId === 'developer-api-keys') {
      fetchApiKeys();
    }
  }, [selectedApiId, tenant?.id, session?.access_token]);

  const handleCreateApiKey = async () => {
    if (!newKeyName.trim() || !tenant?.id) {
      toast.error('Please enter a name for the API key');
      return;
    }
    setCreatingKey(true);
    setNewlyCreatedKey(null);
    try {
      const token = session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/api-keys`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ name: newKeyName.trim(), scopes: newKeyScopes }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to create API key');
        return;
      }
      const created = await res.json();
      setNewlyCreatedKey(created.rawKey || null);
      setNewKeyName('');
      toast.success('Developer API key created');
      fetchApiKeys();
    } catch {
      toast.error('Network error while creating API key');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (id: string) => {
    if (!tenant?.id) return;
    setRevokingKeyId(id);
    try {
      const token = session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/api-keys/${id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) {
        toast.error('Failed to revoke API key');
        return;
      }
      toast.success('API key revoked');
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
    } finally {
      setRevokingKeyId(null);
    }
  };

  const activeApi: APICatalogEntry | undefined = useMemo(
    () => API_CATALOG.find((api) => api.id === selectedApiId) || API_CATALOG[0],
    [selectedApiId]
  );

  const activeOperation: APIOperation | undefined = useMemo(() => {
    if (!activeApi) return undefined;
    return activeApi.operations.find((op) => op.id === selectedOpId) || activeApi.operations[0];
  }, [activeApi, selectedOpId]);

  useEffect(() => {
    if (activeApi && (!activeOperation || !activeApi.operations.some((o) => o.id === selectedOpId))) {
      setSelectedOpId(activeApi.operations[0]?.id || '');
    }
  }, [activeApi, activeOperation, selectedOpId]);

  useEffect(() => {
    fetchCatalogItems();
  }, []);

  const fetchCatalogItems = async () => {
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/pricing-catalog`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-tenant-id': tenant?.id || '',
        },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data) && data.length > 0) {
        setCatalogItems(data);
        setSandboxSelectedSku(data[0].code || '');
      }
    } catch (err) {
      console.error('Failed to load sandbox options:', err);
    }
  };

  const handleSelectApi = (id: string) => {
    const nextApi = API_CATALOG.find((a) => a.id === id);
    setSelectedApiId(id);
    setSelectedOpId(nextApi?.operations[0]?.id || '');
    setSandboxResponse(null);
    setSandboxStatus(null);
  };

  const handleSelectOperation = (opId: string) => {
    setSelectedOpId(opId);
    setSandboxResponse(null);
    setSandboxStatus(null);
  };

  const canRunSandbox = Boolean(
    activeOperation &&
      activeOperation.method === 'GET' &&
      activeOperation.sandboxSafe &&
      !activeOperation.path.includes(':')
  );

  const runSandbox = async () => {
    if (!activeOperation || !canRunSandbox) return;
    setSandboxRunning(true);
    setSandboxResponse(null);
    setSandboxStatus(null);

    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const querySuffix =
        activeOperation.id === 'list-pricing' && sandboxSelectedSku
          ? `?code=${encodeURIComponent(sandboxSelectedSku)}`
          : '';
      const targetUrl = `${API_BASE_URL}${activeOperation.path}${querySuffix}`;

      const headers: Record<string, string> = {};
      if (!activeOperation.isPublic) {
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-tenant-id'] = tenant?.id || '';
      }

      const res = await fetch(targetUrl, { headers });
      setSandboxStatus(res.status);
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json() : await res.text();

      if (res.ok) {
        if (Array.isArray(data) && data.length > 25) {
          setSandboxResponse({
            _previewNote: `Showing first 10 of ${data.length} records`,
            count: data.length,
            items: data.slice(0, 10),
          });
        } else {
          setSandboxResponse(data);
        }
        toast.success(`Live API request succeeded (${res.status})`);
      } else {
        setSandboxResponse(typeof data === 'object' ? data : { error: data || 'Request failed' });
        toast.error(`Sandbox API call failed (${res.status})`);
      }
    } catch (err: any) {
      setSandboxResponse({ error: err.message });
      setSandboxStatus(0);
      toast.error('Connection issue');
    } finally {
      setSandboxRunning(false);
    }
  };

  const copyToClipboard = (text: string, label = 'Copied to clipboard') => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success(label);
    setTimeout(() => setCopied(false), 2000);
  };

  const activeParameters = useMemo(() => {
    if (!activeApi || !activeOperation) return [];
    if (activeOperation.parameters && activeOperation.parameters.length > 0) {
      return activeOperation.parameters;
    }
    if (activeOperation.id === activeApi.operations[0]?.id) {
      return activeApi.parameters;
    }
    return [];
  }, [activeApi, activeOperation]);

  const activeRequestBody = useMemo(() => {
    if (!activeApi || !activeOperation) return undefined;
    if (activeOperation.requestBody) return activeOperation.requestBody;
    if (
      activeOperation.method !== 'GET' &&
      activeOperation.method !== 'DELETE' &&
      activeOperation.id === activeApi.operations[0]?.id
    ) {
      return activeApi.requestBody;
    }
    return undefined;
  }, [activeApi, activeOperation]);

  const getRequestCodeSnippet = () => {
    if (!activeOperation) return '';
    const querySuffix =
      activeOperation.id === 'list-pricing' && sandboxSelectedSku
        ? `?code=${sandboxSelectedSku}`
        : '';
    const fullUrl = `${API_BASE_URL}${activeOperation.path}${querySuffix}`;
    const hasBody = Boolean(activeRequestBody) && !['GET', 'DELETE'].includes(activeOperation.method);
    const tenantIdValue = tenant?.id || 'TENANT-ID';

    if (devLanguage === 'curl') {
      const headerLines = activeOperation.isPublic
        ? hasBody
          ? [`  -H "Content-Type: application/json"`]
          : []
        : [
            `  -H "Authorization: Bearer YOUR_API_TOKEN"`,
            `  -H "x-tenant-id: ${tenantIdValue}"`,
            ...(hasBody ? [`  -H "Content-Type: application/json"`] : []),
          ];
      const parts = [`curl -X ${activeOperation.method} \\`, `  "${fullUrl}"`];
      headerLines.forEach((h) => {
        parts[parts.length - 1] += ' \\';
        parts.push(h);
      });
      if (hasBody && activeRequestBody) {
        parts[parts.length - 1] += ' \\';
        parts.push(`  -d '${activeRequestBody}'`);
      }
      return parts.join('\n');
    }

    if (devLanguage === 'javascript') {
      const headersObj: string[] = [];
      if (!activeOperation.isPublic) {
        headersObj.push(`      'Authorization': 'Bearer YOUR_API_TOKEN'`);
        headersObj.push(`      'x-tenant-id': '${tenantIdValue}'`);
      }
      if (hasBody) {
        headersObj.push(`      'Content-Type': 'application/json'`);
      }
      const bodyBlock =
        hasBody && activeRequestBody
          ? `,\n    body: JSON.stringify(${activeRequestBody.replace(/\n/g, '\n    ')})`
          : '';
      return `const response = await fetch(\n  '${fullUrl}',\n  {\n    method: '${activeOperation.method}',\n    headers: {\n${headersObj.join(',\n')}\n    }${bodyBlock}\n  }\n);\n\nconst data = await response.json();\nconsole.log(data);`;
    }

    if (devLanguage === 'python') {
      const headersLines = activeOperation.isPublic
        ? []
        : [
            `    "Authorization": "Bearer YOUR_API_TOKEN",`,
            `    "x-tenant-id": "${tenantIdValue}"`,
          ];
      const headersBlock =
        headersLines.length > 0 ? `headers = {\n${headersLines.join('\n')}\n}\n` : 'headers = {}\n';
      const payloadBlock =
        hasBody && activeRequestBody ? `payload = ${activeRequestBody}\n` : '';
      const callArgs =
        hasBody && activeRequestBody
          ? 'url, headers=headers, json=payload'
          : 'url, headers=headers';
      return `import requests\n\nurl = "${fullUrl}"\n${headersBlock}${payloadBlock}res = requests.${activeOperation.method.toLowerCase()}(${callArgs})\nprint(res.json())`;
    }

    return '';
  };

  // Grouped sidebar items for SettingsSubNavLayout
  const apiNavGroups: SettingsSubNavGroup[] = useMemo(() => {
    return API_CATEGORIES.map((category) => ({
      id: category.id,
      title: category.label,
      items: API_CATALOG.filter((api) => api.category === category.id).map((api) => ({
        id: api.id,
        label: api.name.replace(/ API$/, ''),
        icon: api.icon || Code,
        description: `${api.method} ${api.endpoint}`,
        badge: api.operations.length,
        searchKeywords: [
          api.name,
          api.endpoint,
          api.description,
          category.label,
          ...api.scopes,
          ...api.operations.map((o) => `${o.method} ${o.path} ${o.summary}`),
        ].join(' '),
      })),
    })).filter((g) => g.items.length > 0);
  }, []);

  // Filtered catalog for standalone mode
  const filteredStandaloneGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return API_CATEGORIES.map((category) => ({
      category,
      apis: API_CATALOG.filter((api) => {
        if (api.category !== category.id) return false;
        if (!q) return true;
        return (
          api.name.toLowerCase().includes(q) ||
          api.endpoint.toLowerCase().includes(q) ||
          api.description.toLowerCase().includes(q) ||
          category.label.toLowerCase().includes(q) ||
          api.operations.some(
            (op) =>
              op.path.toLowerCase().includes(q) || op.summary.toLowerCase().includes(q)
          )
        );
      }),
    })).filter((g) => g.apis.length > 0);
  }, [searchQuery]);

  const totalEndpointsCount = useMemo(
    () => API_CATALOG.reduce((sum, api) => sum + api.operations.length, 0),
    []
  );

  const renderApiDetail = () => {
    if (!activeApi || !activeOperation) {
      return (
        <div className={cn(CONFIGURE_CARD, 'p-12 text-center')}>
          <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 dark:text-zinc-500 flex items-center justify-center mx-auto mb-3">
            <Code size={20} />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">No API selected</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Select an API from the catalog to inspect endpoints, parameters, and run live tests.
          </p>
        </div>
      );
    }

    const categoryMeta = API_CATEGORIES.find((c) => c.id === activeApi.category);

    return (
      <div className="flex flex-col xl:flex-row items-start gap-6 w-full">
        {/* Main Docs & Endpoints Column */}
        <div className={cn(CONFIGURE_CARD, 'flex-1 min-w-0 w-full p-6 space-y-6')}>
          {/* Header details */}
          <ConfigureCardHeader
            icon={<activeApi.icon size={16} />}
            tone="indigo"
            title={
              <span className="inline-flex items-center gap-2 flex-wrap">
                <span className="text-base font-semibold text-zinc-900 dark:text-white">
                  {activeApi.name}
                </span>
                {categoryMeta && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                    {categoryMeta.label}
                  </span>
                )}
              </span>
            }
            description={activeApi.description}
            actions={
              <div className="flex items-center gap-1.5 flex-wrap">
                {activeApi.scopes.map((scope) => (
                  <span
                    key={scope}
                    className="text-[11px] font-mono font-medium bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 px-2 py-0.5 rounded-full text-zinc-600 dark:text-zinc-300"
                  >
                    {scope}
                  </span>
                ))}
              </div>
            }
            className="flex-col sm:flex-row sm:items-start pb-5 border-b border-zinc-200/80 dark:border-zinc-800"
          />

          {/* Operations / Sub-Endpoints Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Available Endpoints ({activeApi.operations.length})
              </label>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                Select an operation to inspect &amp; test
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {activeApi.operations.map((op) => {
                const isSelectedOp = op.id === activeOperation.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleSelectOperation(op.id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer',
                      isSelectedOp
                        ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/35'
                        : 'bg-zinc-50/50 dark:bg-zinc-950/60 border-zinc-200/70 dark:border-zinc-800 hover:bg-zinc-100/70 dark:hover:bg-zinc-900'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'inline-flex items-center justify-center w-14 py-0.5 rounded text-[10px] font-semibold font-mono border shrink-0',
                          METHOD_BADGE_MAP[op.method]
                        )}
                      >
                        {op.method}
                      </span>
                      <span className="font-mono text-xs text-zinc-800 dark:text-zinc-200 truncate">
                        {op.path}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden 2xl:inline text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[220px]">
                        {op.summary}
                      </span>
                      {op.isPublic ? (
                        <span
                          title="Unauthenticated public endpoint"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25"
                        >
                          <Globe size={10} />
                          Public
                        </span>
                      ) : (
                        <span
                          title="Requires Bearer JWT + x-tenant-id"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-700/80"
                        >
                          <Lock size={10} />
                          Tenant
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Operation Endpoint URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Selected Endpoint — <span className="text-zinc-800 dark:text-zinc-200">{activeOperation.summary}</span>
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 rounded-lg px-3.5 py-2.5 font-mono text-xs text-zinc-800 dark:text-zinc-200">
              <span className="flex items-center gap-2 min-w-0 truncate select-all">
                <span
                  className={cn(
                    'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0',
                    METHOD_BADGE_MAP[activeOperation.method]
                  )}
                >
                  {activeOperation.method}
                </span>
                <span className="truncate">
                  {API_BASE_URL}
                  {activeOperation.path}
                </span>
              </span>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(`${API_BASE_URL}${activeOperation.path}`, 'Endpoint URL copied')
                }
                className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5 text-[11px] shrink-0')}
              >
                <Copy size={12} />
                <span>Copy URL</span>
              </button>
            </div>
          </div>

          {/* Parameters Table */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Parameters
            </label>
            <div className={CONFIGURE_TABLE_WRAP}>
              <table className="w-full text-left text-xs">
                <thead className={CONFIGURE_THEAD}>
                  <tr>
                    <th className="px-4 py-2.5 text-left">Parameter</th>
                    <th className="px-4 py-2.5 text-left">Location</th>
                    <th className="px-4 py-2.5 text-left">Type</th>
                    <th className="px-4 py-2.5 text-left">Required</th>
                    <th className="px-4 py-2.5 text-left">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                  {activeParameters.length > 0 ? (
                    activeParameters.map((param) => (
                      <tr
                        key={param.name}
                        className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {param.name}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {param.in || 'query'}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {param.type}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {param.required ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25">
                              Required
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80">
                              Optional
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {param.description}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-5 text-center text-xs text-zinc-500 dark:text-zinc-400"
                      >
                        No query or path parameters required for this endpoint.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Developer API Key Manager when viewing Developer API Keys */}
          {activeApi?.id === 'developer-api-keys' && (
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={KeyRound}
                title="Tenant Developer API Keys"
                description="Mint scoped keys (aurora_sk_...) for external scripts, CI/CD, and webhook integrations."
              />

              {newlyCreatedKey && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    Copy your new API key now — it will not be shown again:
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-emerald-200 dark:border-emerald-500/30 text-xs font-mono text-emerald-700 dark:text-emerald-300 truncate">
                      {newlyCreatedKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(newlyCreatedKey, 'API key copied to clipboard')}
                      className={cn(CONFIGURE_PRIMARY_BTN, 'h-8 px-3 text-xs shrink-0')}
                    >
                      <Copy size={12} />
                      <span>Copy Key</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Create New Key Form */}
              <div className="p-3.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Key label (e.g. ERP Sync Worker)"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className={cn(CONFIGURE_INPUT, 'flex-1 h-8 text-xs')}
                  />
                  <button
                    type="button"
                    disabled={creatingKey || !newKeyName.trim()}
                    onClick={handleCreateApiKey}
                    className={cn(CONFIGURE_PRIMARY_BTN, 'h-8 px-3.5 text-xs shrink-0')}
                  >
                    {creatingKey ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                    <span>Create API Key</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_SCOPES.map((s) => {
                    const checked = newKeyScopes.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors',
                          checked
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setNewKeyScopes((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                            )
                          }
                          className="w-3.5 h-3.5 rounded text-indigo-600"
                        />
                        <span>{s.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Active Keys Table */}
              <div className={CONFIGURE_TABLE_WRAP}>
                <table className="w-full text-left text-xs">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Prefix</th>
                      <th className="px-4 py-2.5">Scopes</th>
                      <th className="px-4 py-2.5">Last Used</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                    {loadingKeys ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-5 text-center text-zinc-400">
                          Loading API keys...
                        </td>
                      </tr>
                    ) : apiKeys.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-5 text-center text-zinc-500">
                          No active Developer API keys yet. Create one above to authenticate external requests.
                        </td>
                      </tr>
                    ) : (
                      apiKeys.map((k) => (
                        <tr key={k.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                          <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">{k.name}</td>
                          <td className="px-4 py-2.5 font-mono text-zinc-500">{k.keyPrefix}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {(k.scopes || []).map((sc: string) => (
                                <span
                                  key={sc}
                                  className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300"
                                >
                                  {sc}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-zinc-500">
                            {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString() : 'Never'}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={revokingKeyId === k.id}
                              onClick={() => handleRevokeApiKey(k.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 size={12} />
                              <span>Revoke</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Sandbox & Testing Sidebar */}
        {sandboxOpen && (
          <aside className="w-full xl:w-[390px] 2xl:w-[440px] shrink-0 xl:sticky xl:top-0">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Terminal size={15} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      Sandbox &amp; Testing
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      Live snippets &amp; tenant-scoped GET runner
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center p-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 shrink-0">
                  {(['curl', 'javascript', 'python'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setDevLanguage(lang)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                        devLanguage === lang
                          ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      )}
                    >
                      {lang === 'javascript' ? 'JS' : LANGUAGE_LABELS[lang]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Code Snippet Box */}
              <div className="rounded-xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-100/80 dark:bg-zinc-900/80 border-b border-zinc-200/80 dark:border-zinc-800">
                  <span className="text-[11px] font-mono font-medium text-zinc-500 dark:text-zinc-400 truncate">
                    {activeOperation.method} {activeOperation.path}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(getRequestCodeSnippet(), 'Code snippet copied')}
                    className={cn(CONFIGURE_SECONDARY_BTN, 'h-6 px-2 text-[11px] shrink-0')}
                  >
                    {copied ? (
                      <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy size={11} />
                    )}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3.5 font-mono text-[11px] text-zinc-800 dark:text-zinc-200 overflow-x-auto max-h-60 custom-scrollbar leading-relaxed whitespace-pre-wrap break-all">
                  {getRequestCodeSnippet()}
                </pre>
              </div>

              {/* Example Request Body (when present) */}
              {activeRequestBody && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Example JSON Request Body
                  </label>
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 font-mono text-[11px] text-zinc-800 dark:text-zinc-200 overflow-x-auto max-h-44 custom-scrollbar">
                    <pre className="whitespace-pre-wrap leading-relaxed">{activeRequestBody}</pre>
                  </div>
                </div>
              )}

              {/* Run Sandbox Controls */}
              <div className="space-y-3 pt-1">
                {activeOperation.id === 'list-pricing' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="sandbox-sku-select"
                      className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block"
                    >
                      SKU Filter
                    </label>
                    <select
                      id="sandbox-sku-select"
                      value={sandboxSelectedSku}
                      onChange={(e) => setSandboxSelectedSku(e.target.value)}
                      className={cn(CONFIGURE_SELECT, 'w-full font-mono text-xs')}
                    >
                      <option value="">All Catalog Items</option>
                      {catalogItems.map((item) => (
                        <option key={item.id} value={item.code}>
                          {item.code} - {item.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={runSandbox}
                  disabled={sandboxRunning || !canRunSandbox}
                  className={cn(
                    CONFIGURE_PRIMARY_BTN,
                    'w-full h-9 justify-center disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                >
                  {sandboxRunning ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Play size={14} />
                  )}
                  <span>{sandboxRunning ? 'Executing Test...' : 'Run Live GET Test'}</span>
                </button>

                {!canRunSandbox && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {activeOperation.method !== 'GET'
                      ? 'Mutating endpoints are snippet-only in the live sandbox to prevent unintended changes.'
                      : 'Endpoints with path parameters (e.g. :id) are snippet-only — substitute an ID in your client.'}
                  </p>
                )}
              </div>

              {/* Sandbox Response Output */}
              {sandboxResponse !== null && (
                <div className="space-y-2 pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      HTTP Response Output
                    </label>
                    {sandboxStatus && sandboxStatus >= 200 && sandboxStatus < 300 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                        {sandboxStatus} OK
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25">
                        {sandboxStatus ? `HTTP ${sandboxStatus}` : 'Error'}
                      </span>
                    )}
                  </div>
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 font-mono text-[11px] text-zinc-800 dark:text-emerald-300 max-h-72 overflow-y-auto custom-scrollbar">
                    <pre className="whitespace-pre-wrap leading-relaxed break-words">
                      {typeof sandboxResponse === 'string'
                        ? sandboxResponse
                        : JSON.stringify(sandboxResponse, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    );
  };

  if (isSettingsMode) {
    return (
      <SettingsSubNavLayout
        title="API"
        description={`Tenant-scoped REST API catalog (${API_CATALOG.length} APIs · ${totalEndpointsCount} documented operations) with OpenAPI 3.1 and live execution sandbox.`}
        icon={Code}
        groups={apiNavGroups}
        searchable
        searchPlaceholder="Search APIs or paths..."
        sidebarWidthClass="w-64"
        activeId={selectedApiId}
        onTabChange={handleSelectApi}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSandboxOpen((prev) => !prev)}
              className={cn(CONFIGURE_SECONDARY_BTN, 'h-8 px-3 text-xs')}
            >
              {sandboxOpen ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
              <span>{sandboxOpen ? 'Hide Sandbox' : 'Show Sandbox'}</span>
            </button>
            <a
              href={`${API_BASE_URL}/api/docs/openapi.json`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(CONFIGURE_SECONDARY_BTN, 'h-8 px-3 text-xs')}
            >
              <ExternalLink size={13} />
              <span>OpenAPI 3.1 JSON</span>
            </a>
          </div>
        }
      >
        <div className="w-full text-left">{renderApiDetail()}</div>
      </SettingsSubNavLayout>
    );
  }

  return (
    <div className="flex flex-col w-full text-left px-6 lg:px-8 pt-6 pb-14 relative">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start relative z-10">
        <div className="lg:col-span-1 space-y-6">
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
            <ConfigureCardHeader
              icon={<Code size={16} />}
              tone="indigo"
              title={`API Catalog (${API_CATALOG.length})`}
              description="Tenant-scoped REST endpoints, webhooks, and programmatic sandboxes."
            />
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                size={14}
              />
              <input
                type="text"
                placeholder="Search APIs or paths..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <div className="space-y-4 max-h-[65vh] overflow-y-auto custom-scrollbar pr-1">
              {filteredStandaloneGroups.map(({ category, apis }) => (
                <div key={category.id} className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500 px-1">
                    {category.label}
                  </p>
                  {apis.map((api) => {
                    const isSelected = api.id === selectedApiId;
                    return (
                      <button
                        key={api.id}
                        type="button"
                        onClick={() => handleSelectApi(api.id)}
                        className={cn(
                          'w-full flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-colors border text-left',
                          isSelected
                            ? 'bg-indigo-50/80 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                              isSelected
                                ? 'bg-indigo-600 text-white'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                            )}
                          >
                            <api.icon size={14} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{api.name}</p>
                            <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {api.endpoint}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          size={14}
                          className={cn(
                            'shrink-0',
                            isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">{renderApiDetail()}</div>
      </div>
    </div>
  );
};
