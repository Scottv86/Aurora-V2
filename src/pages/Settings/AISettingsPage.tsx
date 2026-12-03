import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { 
  Key, 
  Cpu, 
  BarChart3, 
  Zap, 
  Plus, 
  Trash2, 
  RefreshCw, 
  Sliders, 
  Sparkles, 
  ShieldCheck,
  Users,
  Shield,
  CheckCircle2,
  XCircle,
  Lock
} from 'lucide-react';
import { Badge, cn } from '../../components/UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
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
import { PageLoader } from '../../components/UI/PageLoader';
import { AI_FEATURES_CATALOG, AI_CATEGORY_LABELS, AIFeatureCategory } from '../../types/aiGovernance';
import { toast } from 'sonner';

interface TenantAIKey {
  id: string;
  provider: string;
  alias: string | null;
  keyHint: string;
  baseUrl: string | null;
  isDefault: boolean;
  status: string;
  createdAt: string;
}

interface TenantAIMapping {
  lowModel: string;
  mediumModel: string;
  highModel: string;
  zeroDataRetention: boolean;
  piiRedaction: boolean;
  allowLocalOnly: boolean;
}

interface UsageSummary {
  totalRequests: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUSD: number;
}

// Provider Vector Logos
const GeminiLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C12 6.62742 6.62742 12 0 12C6.62742 12 12 17.3726 12 24C12 17.3726 17.3726 12 24 12C17.3726 12 12 6.62742 12 0Z" fill="currentColor"/>
  </svg>
);

const OpenAILogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9013 6.027 6.027 0 0 0-4.4841-2.0084 6.0526 6.0526 0 0 0-5.836 4.238 6.0357 6.0357 0 0 0-4.0416 2.9304 6.0462 6.0462 0 0 0 .7419 7.0979 5.98 5.98 0 0 0 .5143 4.9108 6.052 6.052 0 0 0 6.5098 2.9013 6.01 6.01 0 0 0 4.4841 2.0084 6.0567 6.0567 0 0 0 5.836-4.238 6.0357 6.0357 0 0 0 4.0416-2.9304 6.0442 6.0442 0 0 0-.7419-7.0979z"/>
  </svg>
);

const AnthropicLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M13.827 3.524h3.766l5.228 16.952h-3.805l-1.129-3.799H11.517l-1.129 3.799H6.583L11.811 3.524h2.016zm3.037 10.155l-2.016-6.776-2.016 6.776h4.032zM3.18 3.524h3.738l-3.738 16.952H0L3.18 3.524z"/>
  </svg>
);

const XAILogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
  </svg>
);

const DeepSeekLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
  </svg>
);

const AzureLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L2 7l10 5 10-5-10-5zm0 9L4 7v6.5l8 4 8-4V7l-8 4zm0 6l-8-4v3.5l8 4 8-4v-3.5l-8 4z"/>
  </svg>
);

const AWSLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2L2 7v10l10 5 10-5V7L12 2zm0 2.2L19.5 8 12 11.8 4.5 8 12 4.2zM4.5 9.8l6.5 3.3v7.4l-6.5-3.3V9.8zm15 7.4l-6.5 3.3v-7.4l6.5-3.3v7.4z"/>
  </svg>
);

const OllamaLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16zm-1-13h2v6h-2V7zm0 8h2v2h-2v-2z"/>
  </svg>
);

const GroqLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
  </svg>
);

const OpenRouterLogo = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="10"/>
    <path d="M12 8v8M8 12h8"/>
  </svg>
);

const PROVIDERS = [
  { id: 'google', name: 'Google Gemini', icon: GeminiLogo, desc: 'Gemini 3.5 Flash, 3.1 Flash-Lite, 2.0 Flash & 1.5 Pro models', badgeTone: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400' },
  { id: 'openai', name: 'OpenAI', icon: OpenAILogo, desc: 'GPT-4o, GPT-4o-mini, o1, o1-mini & o3-mini models', badgeTone: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400' },
  { id: 'anthropic', name: 'Anthropic', icon: AnthropicLogo, desc: 'Claude 3.5 Sonnet, 3.5 Haiku & 3 Opus models', badgeTone: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400' },
  { id: 'groq', name: 'Groq', icon: GroqLogo, desc: 'Ultra-fast LPU inference (Llama 3.3 70B, DeepSeek R1, Mixtral)', badgeTone: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400' },
  { id: 'openrouter', name: 'OpenRouter', icon: OpenRouterLogo, desc: 'Unified gateway to 100+ AI models & open weights', badgeTone: 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400' },
  { id: 'xai', name: 'xAI Grok', icon: XAILogo, desc: 'Grok-2 & Grok vision models', badgeTone: 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400' },
  { id: 'deepseek', name: 'DeepSeek', icon: DeepSeekLogo, desc: 'DeepSeek-V3 & DeepSeek-R1 reasoning models', badgeTone: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400' },
  { id: 'azure_openai', name: 'Azure OpenAI', icon: AzureLogo, desc: 'Enterprise isolated Azure OpenAI deployments', badgeTone: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400' },
  { id: 'aws_bedrock', name: 'AWS Bedrock', icon: AWSLogo, desc: 'Amazon Bedrock managed model endpoints', badgeTone: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400' },
  { id: 'ollama', name: 'Ollama / Local AI', icon: OllamaLogo, desc: 'Self-hosted air-gapped local models (Llama 3.3, Qwen 2.5, DeepSeek R1)', badgeTone: 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300' }
];

export const AISettingsPage = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  
  const [activeTab, setActiveTab] = useState(tabFromUrl || 'governance');

  useEffect(() => {
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl]);
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<TenantAIKey[]>([]);
  const [mapping, setMapping] = useState<TenantAIMapping>({
    lowModel: 'gemini-2.0-flash',
    mediumModel: 'claude-3-5-sonnet',
    highModel: 'gpt-4o',
    zeroDataRetention: true,
    piiRedaction: false,
    allowLocalOnly: false
  });
  const [usage, setUsage] = useState<{
    summary: UsageSummary;
    rollingLimits?: {
      fiveHour: { tokensUsed: number; requestsUsed: number; tokenBudget: number; percentage: number; resetHours: number };
      sevenDay: { tokensUsed: number; requestsUsed: number; tokenBudget: number; percentage: number; resetDays: number };
    };
    recentMetrics: any[];
    pricingCatalog: any;
  }>({
    summary: { totalRequests: 0, totalTokens: 0, promptTokens: 0, completionTokens: 0, estimatedCostUSD: 0 },
    rollingLimits: {
      fiveHour: { tokensUsed: 0, requestsUsed: 0, tokenBudget: 250000, percentage: 0, resetHours: 5 },
      sevenDay: { tokensUsed: 0, requestsUsed: 0, tokenBudget: 5000000, percentage: 0, resetDays: 7 }
    },
    recentMetrics: [],
    pricingCatalog: {}
  });

  // Governance State
  const [featureDefaults, setFeatureDefaults] = useState<Record<string, boolean>>({});
  const [savingGovernance, setSavingGovernance] = useState(false);
  const [teamsList, setTeamsList] = useState<any[]>([]);
  const [memberOverridesCount, setMemberOverridesCount] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('openai');
  const [keyAlias, setKeyAlias] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const getAuthHeader = () => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-tenant-id': tenant?.id || ''
    };
  };

  const fetchData = async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const [keysRes, configRes, usageRes, govRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/ai/keys`, { headers }),
        fetch(`${API_BASE_URL}/api/ai/config`, { headers }),
        fetch(`${API_BASE_URL}/api/ai/usage`, { headers }),
        fetch(`${API_BASE_URL}/api/ai/governance`, { headers })
      ]);

      if (keysRes.ok) setKeys(await keysRes.json());
      if (configRes.ok) setMapping(await configRes.json());
      if (usageRes.ok) setUsage(await usageRes.json());
      if (govRes.ok) {
        const govData = await govRes.json();
        setFeatureDefaults(govData.featureDefaults || {});
        setTeamsList(govData.teams || []);
        setMemberOverridesCount(govData.memberOverridesCount || 0);
      }
    } catch (err: any) {
      console.error('Failed to load AI settings data:', err);
      toast.error('Failed to load AI settings');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFeature = (key: string) => {
    setFeatureDefaults(prev => ({
      ...prev,
      [key]: prev[key] === false ? true : false
    }));
  };

  const handleApplyPreset = (preset: 'all' | 'productivity' | 'zero') => {
    const updated: Record<string, boolean> = {};
    if (preset === 'all') {
      AI_FEATURES_CATALOG.forEach(f => {
        updated[f.key] = true;
      });
      toast.info('Enabled all AI features preset');
    } else if (preset === 'zero') {
      AI_FEATURES_CATALOG.forEach(f => {
        updated[f.key] = false;
      });
      toast.warning('Air-gapped Zero-AI preset applied');
    } else if (preset === 'productivity') {
      AI_FEATURES_CATALOG.forEach(f => {
        if (
          f.key === 'ai:formula_assistant' ||
          f.key === 'ai:record_summary' ||
          f.key === 'ai:report_generator' ||
          f.key === 'ai:document_template' ||
          f.key === 'ai:document_ocr' ||
          f.key === 'ai:document_copilot' ||
          f.key === 'ai:document_magic_populate' ||
          f.key === 'ai:document_classification_pii'
        ) {
          updated[f.key] = true;
        } else {
          updated[f.key] = false;
        }
      });
      toast.info('Strict Productivity AI preset applied');
    }
    setFeatureDefaults(updated);
  };

  const handleSaveGovernanceDefaults = async () => {
    setSavingGovernance(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/governance/defaults`, {
        method: 'PUT',
        headers: getAuthHeader(),
        body: JSON.stringify({ featureDefaults })
      });
      if (res.ok) {
        toast.success('AI Feature Governance policies saved successfully');
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to save governance defaults');
      }
    } catch (err: any) {
      toast.error('Failed to save governance defaults');
    } finally {
      setSavingGovernance(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [tenant?.id, session?.access_token]);

  const handleTestConnection = async (provider: string, rawKey: string, baseUrl?: string) => {
    setIsTesting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/keys/test`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({ provider, keyId: rawKey, apiKey: rawKey, baseUrl })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Connection successful');
      } else {
        toast.error(data.error || 'Connection test failed');
      }
    } catch (err: any) {
      toast.error('Connection test failed');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveKey = async () => {
    if (!apiKeyInput) {
      toast.error('Please enter an API Key');
      return;
    }
    setSavingKey(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/keys`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({
          provider: selectedProvider,
          alias: keyAlias || `${selectedProvider.toUpperCase()} Key`,
          apiKey: apiKeyInput,
          baseUrl: baseUrlInput || null,
          isDefault: true
        })
      });

      if (res.ok) {
        toast.success('API Key saved successfully');
        setIsAddModalOpen(false);
        setApiKeyInput('');
        setKeyAlias('');
        setBaseUrlInput('');
        fetchData();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to save key');
      }
    } catch (err: any) {
      toast.error('Failed to save API Key');
    } finally {
      setSavingKey(false);
    }
  };

  const handleDeleteKey = async (id: string) => {
    if (!confirm('Are you sure you want to delete this API Key?')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/keys/${id}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (res.ok) {
        toast.success('API Key removed');
        setKeys(keys.filter(k => k.id !== id));
      }
    } catch (err: any) {
      toast.error('Failed to delete key');
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/config`, {
        method: 'PUT',
        headers: getAuthHeader(),
        body: JSON.stringify(mapping)
      });
      if (res.ok) {
        toast.success('AI Model configuration updated');
      } else {
        toast.error('Failed to save configuration');
      }
    } catch (err: any) {
      toast.error('Failed to save configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'governance', label: 'Feature Governance', icon: ShieldCheck, description: `${AI_FEATURES_CATALOG.length}-Feature Policy Matrix` },
    { id: 'keys', label: 'API Keys & Providers', icon: Key, description: 'BYOK Provider Keys' },
    { id: 'routing', label: 'Model Tiers & Routing', icon: Sliders, description: 'Cost & performance' },
    { id: 'telemetry', label: 'Usage & Quotas', icon: BarChart3, description: 'Token consumption' },
    { id: 'privacy', label: 'Data Privacy & Rules', icon: Lock, description: 'Zero-retention rules' }
  ];

  const filteredFeatures = AI_FEATURES_CATALOG.filter(f => {
    if (selectedCategory === 'all') return true;
    return f.category === selectedCategory;
  });

  const enabledFeaturesCount = AI_FEATURES_CATALOG.filter(f => featureDefaults[f.key] !== false).length;
  const restrictedFeaturesCount = AI_FEATURES_CATALOG.length - enabledFeaturesCount;

  return (
    <SettingsSubNavLayout
      title="AI Services & Governance"
      description="Manage enterprise AI features, configure hierarchical user/team policies, connect BYOK providers, and monitor telemetry."
      icon={Sparkles}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        activeTab === 'governance' ? (
          <button
            type="button"
            onClick={handleSaveGovernanceDefaults}
            disabled={savingGovernance}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <ShieldCheck size={14} /> {savingGovernance ? 'Saving...' : 'Save AI policies'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <Plus size={14} /> Add API key
          </button>
        )
      }
    >
      {loading ? (
        <PageLoader label="Loading AI Services..." fullscreen={false} className="min-h-[400px]" />
      ) : (
        <>
          {/* TAB 0: AI FEATURE GOVERNANCE & POLICY GATING */}
          {activeTab === 'governance' && (
            <div className="w-full space-y-5">
              {/* Governance Stats Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3')}>
                  <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active features</p>
                    <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums leading-tight mt-0.5">
                      {enabledFeaturesCount}{' '}
                      <span className="text-xs text-zinc-400 dark:text-zinc-500 font-normal">/ {AI_FEATURES_CATALOG.length}</span>
                    </p>
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3')}>
                  <div className="w-8 h-8 rounded-lg border bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <XCircle size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Restricted features</p>
                    <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums leading-tight mt-0.5">
                      {restrictedFeaturesCount}
                    </p>
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3')}>
                  <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Users size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Teams configured</p>
                    <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums leading-tight mt-0.5">
                      {teamsList.length}
                    </p>
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3')}>
                  <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Shield size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">User overrides</p>
                    <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums leading-tight mt-0.5">
                      {memberOverridesCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* Presets & Controls Card */}
              <div className={cn(CONFIGURE_CARD, 'p-5')}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <ConfigureCardHeader
                    icon={<Sparkles size={16} />}
                    tone="indigo"
                    title="Governance quick presets"
                    description={`Apply pre-configured compliance templates across all ${AI_FEATURES_CATALOG.length} platform AI capabilities with one click.`}
                  />
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('all')}
                      className={CONFIGURE_SECONDARY_BTN}
                    >
                      <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                      Full Enterprise AI
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('productivity')}
                      className={CONFIGURE_SECONDARY_BTN}
                    >
                      <Sliders size={13} className="text-indigo-600 dark:text-indigo-400" />
                      Strict Productivity
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('zero')}
                      className="h-8 px-3.5 rounded-full bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100/80 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/25 text-rose-700 dark:text-rose-400 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <XCircle size={13} className="text-rose-600 dark:text-rose-400" />
                      Air-Gapped (Zero AI)
                    </button>
                  </div>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    'h-8 px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap border cursor-pointer tabular-nums',
                    selectedCategory === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                  )}
                >
                  All Features ({AI_FEATURES_CATALOG.length})
                </button>
                {(Object.keys(AI_CATEGORY_LABELS) as AIFeatureCategory[]).map(catKey => {
                  const count = AI_FEATURES_CATALOG.filter(f => f.category === catKey).length;
                  const isCatSelected = selectedCategory === catKey;
                  return (
                    <button
                      type="button"
                      key={catKey}
                      onClick={() => setSelectedCategory(catKey)}
                      className={cn(
                        'h-8 px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap border cursor-pointer tabular-nums',
                        isCatSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                      )}
                    >
                      {AI_CATEGORY_LABELS[catKey].title} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Features List Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredFeatures.map(feat => {
                  const isEnabled = featureDefaults[feat.key] !== false;
                  return (
                    <div
                      key={feat.key}
                      className={cn(
                        CONFIGURE_CARD,
                        'p-4 flex flex-col justify-between gap-3.5 transition-colors',
                        !isEnabled && 'bg-zinc-50/70 dark:bg-zinc-900/50 border-zinc-200/60 dark:border-zinc-800/60'
                      )}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={cn(
                                'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors',
                                isEnabled
                                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400'
                                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 dark:text-zinc-500'
                              )}
                            >
                              <Cpu size={16} />
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 leading-snug truncate">
                                {feat.name}
                              </h4>
                              <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500 block truncate">
                                {feat.key}
                              </span>
                            </div>
                          </div>

                          {/* Toggle Switch */}
                          <button
                            type="button"
                            onClick={() => handleToggleFeature(feat.key)}
                            className={cn(
                              'relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none',
                              isEnabled ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-2xs ring-0 transition duration-200 ease-in-out',
                                isEnabled ? 'translate-x-4' : 'translate-x-0'
                              )}
                            />
                          </button>
                        </div>

                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {feat.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
                        <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                          {AI_CATEGORY_LABELS[feat.category].title}
                        </span>
                        <Badge variant={isEnabled ? 'green' : 'zinc'} className="text-[11px] font-medium">
                          {isEnabled ? 'Enabled org-wide' : 'Restricted org-wide'}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Info Note */}
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 text-center">
                Changes apply immediately as baseline defaults for all users unless overridden at the team or member level.
              </div>
            </div>
          )}

          {activeTab === 'keys' && (
            <div className="w-full space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-4 flex flex-col md:flex-row md:items-center justify-between gap-4')}>
                <ConfigureCardHeader
                  icon={<Sparkles size={16} />}
                  tone="indigo"
                  title={
                    <span className="inline-flex items-center gap-2 flex-wrap">
                      <span>Default baseline active model</span>
                      <Badge variant="green" className="text-[11px] font-medium">
                        Zero-config baseline
                      </Badge>
                    </span>
                  }
                  description="Powered by Gemini 3.1 Flash-Lite (Free Tier)"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Rate limit protection:{' '}
                    <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                      5 RPM intercept active
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {PROVIDERS.map((prov) => {
                  const existingKeys = keys.filter(k => k.provider === prov.id);
                  const isConnected = existingKeys.length > 0;
                  const Icon = prov.icon;

                  return (
                    <div
                      key={prov.id}
                      className={cn(
                        CONFIGURE_CARD,
                        'p-4 flex flex-col justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors'
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className={cn('w-8 h-8 rounded-lg border flex items-center justify-center shrink-0', prov.badgeTone)}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <Badge variant={isConnected ? 'green' : 'zinc'} className="text-[11px] font-medium">
                            {isConnected ? 'Connected' : 'Not configured'}
                          </Badge>
                        </div>
                        <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">{prov.name}</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">{prov.desc}</p>
                      </div>

                      {isConnected ? (
                        <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
                          {existingKeys.map(k => (
                            <div
                              key={k.id}
                              className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800"
                            >
                              <span className="font-mono text-zinc-700 dark:text-zinc-300 font-medium truncate">{k.keyHint}</span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleTestConnection(k.provider, k.id, k.baseUrl || undefined)}
                                  className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Test Connection"
                                >
                                  <RefreshCw size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteKey(k.id)}
                                  className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                  title="Delete Key"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProvider(prov.id);
                            setIsAddModalOpen(true);
                          }}
                          className={cn(CONFIGURE_SECONDARY_BTN, 'w-full')}
                        >
                          Configure key
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: ROUTING & SYSTEM TOPOLOGY */}
          {activeTab === 'routing' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Cpu size={16} />}
                  tone="indigo"
                  title="4-tier connection architecture"
                  description="Multi-tiered AI backend selector supporting zero-config native baseline, enterprise VPC, BYOK, and custom OpenAI-compatible endpoints."
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Tier 1 */}
                  <div className="p-4 rounded-lg bg-indigo-50/40 dark:bg-indigo-500/[0.06] border border-indigo-200/80 dark:border-indigo-500/30 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                        <Zap size={14} /> Tier 1: Aurora Native AI (Default)
                      </span>
                      <Badge variant="green" className="text-[11px] font-medium">
                        Active free tier
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Gemini 3.1 Flash-Lite (Native Baseline)
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Zero-configuration platform baseline using Google Gemini Free Tier via GEMINI_API_KEY. Optimized for speed and cost efficiency.
                    </p>
                  </div>

                  {/* Tier 2 */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <ShieldCheck size={14} /> Tier 2: Tenant-Hosted Native AI
                      </span>
                      <Badge variant="amber" className="text-[11px] font-medium">
                        Enterprise orgs
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Private Endpoint Docker Container
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Runs self-hosted model containers inside tenant private cloud (VPC) with custom endpoint URLs and tokens.
                    </p>
                  </div>

                  {/* Tier 3 */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
                        <Key size={14} /> Tier 3: OpenRouter & BYOK
                      </span>
                      <Badge variant="indigo" className="text-[11px] font-medium">
                        Supabase Vault
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Claude 3.5 Sonnet, GPT-4o, DeepSeek-V3
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Encrypted API keys stored in Vault. Direct tenant billing with Anthropic, OpenAI, or OpenRouter.
                    </p>
                  </div>

                  {/* Tier 4 */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                        <Cpu size={14} /> Tier 4: Custom Local Models
                      </span>
                      <Badge variant="blue" className="text-[11px] font-medium">
                        OpenAI compatible
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Ollama / Local LLM Endpoints
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Air-gapped flexibility. Connects local OpenAI-compatible endpoints with custom headers.
                    </p>
                  </div>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Sliders size={16} />}
                  tone="blue"
                  title="Preset capability tiers"
                  description="Map capability tiers to your preferred model. When users select Low, Medium, or High in Aurora Chat, requests are automatically routed to these model configurations."
                />

                <div className="space-y-3">
                  {/* LOW TIER */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Zap size={16} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Low (Fast / Budget Tier)</h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">High speed, lowest latency, ideal for quick triage & simple responses.</p>
                      </div>
                    </div>
                    <select
                      value={mapping.lowModel}
                      onChange={(e) => setMapping({ ...mapping, lowModel: e.target.value })}
                      className={cn(CONFIGURE_SELECT, 'md:w-80 shrink-0 font-mono')}
                    >
                      <optgroup label="Direct Providers">
                        <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite (Aurora Default)</option>
                        <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
                        <option value="llama-3.1-8b-instant">Groq Llama 3.1 8B Instant (30k TPM)</option>
                        <option value="gpt-5.6-luna">GPT-5.6 Luna</option>
                        <option value="gpt-5.5-instant">GPT-5.5 Instant</option>
                        <option value="deepseek-v4-flash">DeepSeek V4-Flash</option>
                      </optgroup>
                      <optgroup label="OpenRouter (Unified API)">
                        <option value="openrouter/google/gemini-2.0-flash-lite-001">OpenRouter: Gemini Flash-Lite (Aurora Default Stunt Double)</option>
                        <option value="openrouter/auto">OpenRouter Auto (Best Available)</option>
                        <option value="openrouter/meta-llama/llama-3.3-70b-instruct:free">OpenRouter: Llama 3.3 70B (Free)</option>
                        <option value="openrouter/deepseek/deepseek-chat:free">OpenRouter: DeepSeek V3 (Free)</option>
                        <option value="openrouter/openai/gpt-4o-mini">OpenRouter: GPT-4o Mini</option>
                      </optgroup>
                    </select>
                  </div>

                  {/* MEDIUM TIER */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <Cpu size={16} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Medium (Balanced Workhorse)</h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Balanced intelligence & speed for everyday enterprise assistant workflows.</p>
                      </div>
                    </div>
                    <select
                      value={mapping.mediumModel}
                      onChange={(e) => setMapping({ ...mapping, mediumModel: e.target.value })}
                      className={cn(CONFIGURE_SELECT, 'md:w-80 shrink-0 font-mono')}
                    >
                      <optgroup label="Direct Providers">
                        <option value="llama-3.3-70b-versatile">Groq Llama 3.3 70B Versatile</option>
                        <option value="grok-4.5">xAI Grok 4.5</option>
                        <option value="claude-sonnet-4.6">Claude Sonnet 4.6</option>
                        <option value="gpt-5.6-terra">GPT-5.6 Terra</option>
                        <option value="gpt-5.5">GPT-5.5</option>
                        <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
                      </optgroup>
                      <optgroup label="OpenRouter (Unified API)">
                        <option value="openrouter/deepseek/deepseek-r1:free">OpenRouter: DeepSeek R1 Reasoning (Free)</option>
                        <option value="openrouter/meta-llama/llama-3.3-70b-instruct">OpenRouter: Llama 3.3 70B Instruct</option>
                        <option value="openrouter/anthropic/claude-3.5-sonnet">OpenRouter: Claude 3.5 Sonnet</option>
                        <option value="openrouter/openai/gpt-4o-mini">OpenRouter: GPT-4o Mini</option>
                        <option value="openrouter/mistralai/mistral-small-24b-instruct-2501:free">OpenRouter: Mistral Small 24B (Free)</option>
                      </optgroup>
                    </select>
                  </div>

                  {/* HIGH TIER */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                        <Sparkles size={16} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">High (Pro Reasoning & Deep Analysis)</h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Flagship reasoning models for complex architecture & long context analysis.</p>
                      </div>
                    </div>
                    <select
                      value={mapping.highModel}
                      onChange={(e) => setMapping({ ...mapping, highModel: e.target.value })}
                      className={cn(CONFIGURE_SELECT, 'md:w-80 shrink-0 font-mono')}
                    >
                      <optgroup label="Direct Providers">
                        <option value="llama-3.3-70b-versatile">Groq Llama 3.3 70B Versatile</option>
                        <option value="claude-fable-5">Claude Fable 5</option>
                        <option value="gpt-5.6-sol">GPT-5.6 Sol</option>
                        <option value="gemini-3.1-pro">Gemini 3.1 Pro</option>
                        <option value="deepseek-v4-pro">DeepSeek V4-Pro (1M Context)</option>
                        <option value="grok-4.5">xAI Grok 4.5</option>
                      </optgroup>
                      <optgroup label="OpenRouter (Unified API)">
                        <option value="openrouter/deepseek/deepseek-r1">OpenRouter: DeepSeek R1 (Full)</option>
                        <option value="openrouter/openai/gpt-4o">OpenRouter: OpenAI GPT-4o</option>
                        <option value="openrouter/anthropic/claude-3.5-sonnet">OpenRouter: Claude 3.5 Sonnet</option>
                        <option value="openrouter/google/gemini-pro-1.5">OpenRouter: Gemini 1.5 Pro</option>
                        <option value="openrouter/qwen/qwen-2.5-coder-32b-instruct">OpenRouter: Qwen 2.5 Coder 32B</option>
                      </optgroup>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    disabled={savingConfig}
                    className={CONFIGURE_PRIMARY_BTN}
                  >
                    {savingConfig ? 'Saving...' : 'Save tier routing'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: USAGE & TELEMETRY */}
          {activeTab === 'telemetry' && (
            <div className="space-y-5">
              {/* Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className={cn(CONFIGURE_CARD, 'p-4')}>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total requests</p>
                  <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-1">
                    {usage.summary.totalRequests.toLocaleString()}
                  </p>
                </div>
                <div className={cn(CONFIGURE_CARD, 'p-4')}>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total tokens</p>
                  <p className="text-xl font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums mt-1">
                    {usage.summary.totalTokens.toLocaleString()}
                  </p>
                </div>
                <div className={cn(CONFIGURE_CARD, 'p-4')}>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Prompt / completion</p>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums mt-2">
                    {usage.summary.promptTokens.toLocaleString()} / {usage.summary.completionTokens.toLocaleString()}
                  </p>
                </div>
                <div className={cn(CONFIGURE_CARD, 'p-4')}>
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Est. provider cost</p>
                  <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                    ${usage.summary.estimatedCostUSD.toFixed(4)}
                  </p>
                </div>
              </div>

              {/* Real-Time Rolling Limit Gauges */}
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<BarChart3 size={16} />}
                  tone="blue"
                  title="Real-time rolling usage limits & gauges"
                  description="Tracks model activity across rolling time windows (matching IDE/Antigravity rate limit indicators)."
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* 5-Hour Window */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Zap size={14} className="text-amber-500" /> 5-hour rolling window
                      </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                        {usage.rollingLimits?.fiveHour.percentage || 0}% capacity
                      </span>
                    </div>

                    <div className="h-2 w-full bg-zinc-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full transition-all duration-500 rounded-full',
                          (usage.rollingLimits?.fiveHour.percentage || 0) > 80
                            ? 'bg-rose-500'
                            : 'bg-indigo-600 dark:bg-indigo-500'
                        )}
                        style={{ width: `${Math.max(5, usage.rollingLimits?.fiveHour.percentage || 0)}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      <span>{usage.rollingLimits?.fiveHour.tokensUsed.toLocaleString() || 0} / {usage.rollingLimits?.fiveHour.tokenBudget.toLocaleString() || 250000} tokens</span>
                      <span>5h rolling window</span>
                    </div>
                  </div>

                  {/* 7-Day Window */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <BarChart3 size={14} className="text-violet-500" /> 7-day weekly window
                      </span>
                      <span className="text-violet-600 dark:text-violet-400 font-mono tabular-nums">
                        {usage.rollingLimits?.sevenDay.percentage || 0}% capacity
                      </span>
                    </div>

                    <div className="h-2 w-full bg-zinc-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full transition-all duration-500 rounded-full',
                          (usage.rollingLimits?.sevenDay.percentage || 0) > 80
                            ? 'bg-rose-500'
                            : 'bg-violet-600 dark:bg-violet-500'
                        )}
                        style={{ width: `${Math.max(5, usage.rollingLimits?.sevenDay.percentage || 0)}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      <span>{usage.rollingLimits?.sevenDay.tokensUsed.toLocaleString() || 0} / {usage.rollingLimits?.sevenDay.tokenBudget.toLocaleString() || 5000000} tokens</span>
                      <span>7d rolling window</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Benchmark Rates Table */}
              <div className={CONFIGURE_TABLE_WRAP}>
                <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
                  <ConfigureCardHeader
                    title="BYOK provider benchmark rate table"
                    description="Reference pricing per 1M prompt and completion tokens."
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className={CONFIGURE_THEAD}>
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Model</th>
                        <th className="py-2.5 px-4 font-semibold">Prompt rate / 1M</th>
                        <th className="py-2.5 px-4 font-semibold">Completion rate / 1M</th>
                        <th className="py-2.5 px-4 font-semibold">Category</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {Object.entries(usage.pricingCatalog || {}).map(([model, info]: [string, any]) => (
                        <tr key={model} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors">
                          <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900 dark:text-zinc-100">{model}</td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">${info.promptPer1M.toFixed(2)}</td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">${info.completionPer1M.toFixed(2)}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={info.promptPer1M === 0 ? 'green' : 'zinc'} className="text-[11px] font-medium">
                              {info.promptPer1M === 0 ? 'Free / Local' : 'Commercial API'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DATA PRIVACY & GOVERNANCE */}
          {activeTab === 'privacy' && (
            <div className="w-full space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<ShieldCheck size={16} />}
                  tone="emerald"
                  title="Data privacy & zero training guarantees"
                  description="Aurora guarantees that your organization's prompt payloads are transmitted directly to your BYOK providers and strictly bound by enterprise non-training API terms."
                />

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {/* Zero Data Retention Toggle */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-4">
                    <div>
                      <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Enforce Zero Data Retention (ZDR)</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Appends ZDR header flags where supported to prevent provider logging.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={mapping.zeroDataRetention}
                      onChange={(e) => setMapping({ ...mapping, zeroDataRetention: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                    />
                  </div>

                  {/* PII Redaction Toggle */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Client-side PII masking & redaction</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Automatically redacts SSNs, credit card numbers, and API tokens before transmission.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={mapping.piiRedaction}
                      onChange={(e) => setMapping({ ...mapping, piiRedaction: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                    />
                  </div>

                  {/* Local Only Toggle */}
                  <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Enforce local / air-gapped models only</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Blocks all cloud AI providers and forces routing exclusively through local Ollama/vLLM endpoints.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={mapping.allowLocalOnly}
                      onChange={(e) => setMapping({ ...mapping, allowLocalOnly: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    disabled={savingConfig}
                    className={CONFIGURE_PRIMARY_BTN}
                  >
                    {savingConfig ? 'Saving...' : 'Save privacy controls'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add API Key Modal */}
      <AuroraModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        className="max-w-md max-h-[90vh]"
      >
        <AuroraModalHeader
          title={`Configure ${selectedProvider.toUpperCase()} Key`}
          icon={<Key size={18} />}
          tone="blue"
          onClose={() => setIsAddModalOpen(false)}
        />

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Key alias / name</label>
            <input
              type="text"
              value={keyAlias}
              onChange={(e) => setKeyAlias(e.target.value)}
              placeholder="e.g. Primary Enterprise Key"
              className={CONFIGURE_INPUT}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">API key / token</label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="sk-..."
              className={cn(CONFIGURE_INPUT, 'font-mono')}
            />
          </div>

          {(selectedProvider === 'azure_openai' || selectedProvider === 'ollama' || selectedProvider === 'openrouter') && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Custom endpoint base URL</label>
              <input
                type="text"
                value={baseUrlInput}
                onChange={(e) => setBaseUrlInput(e.target.value)}
                placeholder="https://your-resource.openai.azure.com/"
                className={cn(CONFIGURE_INPUT, 'font-mono')}
              />
            </div>
          )}
        </div>

        <AuroraModalFooter
          left={
            <button
              type="button"
              onClick={() => handleTestConnection(selectedProvider, apiKeyInput, baseUrlInput || undefined)}
              disabled={isTesting || !apiKeyInput}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              {isTesting ? 'Testing...' : 'Test Connection'}
            </button>
          }
        >
          <button
            type="button"
            onClick={() => setIsAddModalOpen(false)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={savingKey}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            {savingKey ? 'Saving...' : 'Save API Key'}
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </SettingsSubNavLayout>
  );
};
