import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as LucideIcons from 'lucide-react';
import {
  Search,
  ArrowRight,
  ArrowUpRight,
  UserPlus,
  Plus,
  Boxes,
  Users,
  Layers,
  Sparkles,
  Plug,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  Clock,
  RefreshCw,
  X,
  History,
  Building2,
  Globe2,
  ShieldCheck,
  Network,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { useNewModuleModal } from '../../context/NewModuleModalContext';
import { PageHeader } from '../../components/UI/PageHeader';
import { PageWrapper } from '../../components/Common/PageWrapper';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import {
  SETTINGS_CATALOG,
  SettingsCatalogGroup,
  SettingsCatalogItem,
  getRecentSettingsVisits,
  RecentSettingVisit,
} from '../../config/settingsNavigation';

interface OverviewSummary {
  counts: {
    solutions: number;
    brands: number;
    modules: number;
    pages: number;
    draftModules: number;
    lists: number;
    queries: number;
    searches: number;
    metrics: number;
    rules: number;
    roles: number;
    integrations: number;
    activeIntegrations: number;
    workflows: number;
    automations: number;
    activeAutomations: number;
    agents: number;
    forms: number;
    sites: number;
    content: number;
    reports: number;
    mailboxes: number;
    connectedMailboxes: number;
    erroredMailboxes: number;
    sharedMailboxes: number;
    paymentGateways: number;
    enabledPaymentGateways: number;
    sandboxPaymentGateways: number;
    unhealthyPaymentGateways: number;
    posRegisters: number;
    pricingItems: number;
    webhooks: number;
    [key: string]: number;
  };
  ai: {
    byokKeyCount: number;
    providers: string[];
    requests30d: number;
    tokens30d: number;
    estimatedCost30d: number;
  };
}

interface AuditFeedEntry {
  id: string;
  timestamp: string;
  action: string;
  category: string;
  moduleName?: string;
  resourceTitle?: string;
  resourceKey?: string;
  description: string;
  actor?: {
    id?: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
    type?: string;
  };
}

interface AttentionItem {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  actionLabel: string;
  to: string;
}

const INVENTORY_TABS: Array<'All' | SettingsCatalogGroup> = [
  'All',
  'Core',
  'Studios',
  'Platform',
  'Developer',
];

const GROUP_TONE: Record<SettingsCatalogGroup, string> = {
  Core: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400',
  Studios: 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400',
  Platform: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400',
  Developer: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400',
};

const ENV_BADGE_TONE: Record<string, string> = {
  PROD: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
  UAT: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
  QA: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
  DEV: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700',
};

function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

function formatRelativeTime(input: string | number): string {
  const ts = typeof input === 'number' ? input : new Date(input).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}

function getLucideIcon(name: string): React.ElementType {
  return (LucideIcons as Record<string, any>)[name] || LucideIcons.Box;
}

export const SettingsOverview = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const {
    tenant,
    environment,
    modules,
    members,
    teams,
    billingUsage,
  } = usePlatform();
  const { openNewModuleModal } = useNewModuleModal();

  const [summary, setSummary] = useState<OverviewSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [auditEntries, setAuditEntries] = useState<AuditFeedEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [recentVisits, setRecentVisits] = useState<RecentSettingVisit[]>(() =>
    getRecentSettingsVisits()
  );

  const [inventoryTab, setInventoryTab] = useState<'All' | SettingsCatalogGroup>('All');
  const [jumpQuery, setJumpQuery] = useState('');
  const [isJumpOpen, setIsJumpOpen] = useState(false);
  const jumpContainerRef = useRef<HTMLDivElement>(null);

  const fetchOverviewData = useCallback(async () => {
    if (!session?.access_token || !tenant?.id) return;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.access_token}`,
      'x-tenant-id': tenant.id,
      'Content-Type': 'application/json',
    };

    setSummaryLoading(true);
    setAuditLoading(true);

    const summaryPromise = fetch(`${API_BASE_URL}/api/platform/settings-overview`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.counts) setSummary(data);
      })
      .catch(() => {})
      .finally(() => setSummaryLoading(false));

    const auditPromise = fetch(`${API_BASE_URL}/api/audit/feed?limit=7&includeViews=false`, {
      headers,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const items = Array.isArray(data) ? data : Array.isArray(data?.logs) ? data.logs : [];
        setAuditEntries(items.slice(0, 7));
      })
      .catch(() => {})
      .finally(() => setAuditLoading(false));

    await Promise.all([summaryPromise, auditPromise]);
  }, [session?.access_token, tenant?.id]);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);

  useEffect(() => {
    setRecentVisits(getRecentSettingsVisits());
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (jumpContainerRef.current && !jumpContainerRef.current.contains(event.target as Node)) {
        setIsJumpOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Workforce & seat utilization
  const seatMetrics = useMemo(() => {
    const usedDev = billingUsage?.usage?.developer ?? 0;
    const usedStd = billingUsage?.usage?.standard ?? 0;
    const quotaDev = billingUsage?.quota?.developerSeats ?? 0;
    const quotaStd = billingUsage?.quota?.standardSeats ?? 0;
    const usedTotal = usedDev + usedStd || members.length;
    const quotaTotal = quotaDev + quotaStd;
    const pct = quotaTotal > 0 ? Math.min(100, Math.round((usedTotal / quotaTotal) * 100)) : 0;
    return { usedTotal, quotaTotal, pct };
  }, [billingUsage, members.length]);

  // Dynamic "Needs Attention" workspace readiness checks
  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const c = summary?.counts;

    if (seatMetrics.quotaTotal > 0 && seatMetrics.pct >= 85) {
      items.push({
        id: 'seats-capacity',
        severity: seatMetrics.pct >= 100 ? 'error' : 'warning',
        title:
          seatMetrics.pct >= 100
            ? 'Seat license limit reached'
            : `Seat capacity at ${seatMetrics.pct}%`,
        detail: `${seatMetrics.usedTotal} of ${seatMetrics.quotaTotal} licensed seats are assigned.`,
        actionLabel: 'Manage seats',
        to: '/workspace/settings/subscription',
      });
    }

    if (c && c.erroredMailboxes > 0) {
      items.push({
        id: 'errored-mailboxes',
        severity: 'error',
        title: `${c.erroredMailboxes} email ${c.erroredMailboxes === 1 ? 'connection' : 'connections'} failing`,
        detail: 'Reconnect affected mailboxes so inbound and outbound mail stays synced.',
        actionLabel: 'Fix email',
        to: '/workspace/settings/email-connections',
      });
    }

    if (c && c.unhealthyPaymentGateways > 0) {
      items.push({
        id: 'unhealthy-gateways',
        severity: 'error',
        title: `${c.unhealthyPaymentGateways} payment ${c.unhealthyPaymentGateways === 1 ? 'gateway' : 'gateways'} unhealthy`,
        detail: 'Check merchant credentials and gateway health status.',
        actionLabel: 'Inspect payments',
        to: '/workspace/settings/platform-modules/payment-gateways',
      });
    }

    if (c && c.draftModules > 0) {
      items.push({
        id: 'draft-modules',
        severity: 'warning',
        title: `${c.draftModules} ${c.draftModules === 1 ? 'module has' : 'modules have'} unpublished changes`,
        detail: 'Review and deploy pending draft schemas to your active environment.',
        actionLabel: 'Open modules',
        to: '/workspace/settings/platform-modules',
      });
    }

    if (tenant?.workspaceSettings?.triageAutoDistributionPaused) {
      items.push({
        id: 'triage-paused',
        severity: 'warning',
        title: 'Triage auto-distribution is paused',
        detail: 'Incoming work items are not being automatically routed to queues.',
        actionLabel: 'Resume triage',
        to: '/workspace/settings/platform-modules/work-distribution',
      });
    }

    if (c && c.sandboxPaymentGateways > 0 && environment === 'PROD') {
      items.push({
        id: 'sandbox-gateways-prod',
        severity: 'warning',
        title: `${c.sandboxPaymentGateways} payment ${c.sandboxPaymentGateways === 1 ? 'gateway is' : 'gateways are'} in test mode`,
        detail: 'Switch active gateways to live credentials before accepting production payments.',
        actionLabel: 'Configure gateways',
        to: '/workspace/settings/platform-modules/payment-gateways',
      });
    }

    if (tenant?.branding?.aiEnabled === false) {
      items.push({
        id: 'ai-disabled',
        severity: 'info',
        title: 'Workspace AI features are turned off',
        detail: 'Enable AI services or add a BYOK provider key to unlock assistants and agents.',
        actionLabel: 'Configure AI',
        to: '/workspace/settings/ai-services',
      });
    }

    if (c && c.mailboxes === 0) {
      items.push({
        id: 'no-mailboxes',
        severity: 'info',
        title: 'No email inboxes connected yet',
        detail: 'Connect a shared department inbox or SMTP relay to enable email workflows.',
        actionLabel: 'Connect email',
        to: '/workspace/settings/email-connections',
      });
    }

    return items;
  }, [summary, seatMetrics, tenant, environment]);

  // Smart Jump Bar results (searches Settings catalog + live Modules + Teams)
  const jumpResults = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return { settings: [] as SettingsCatalogItem[], modules: [] as any[], teams: [] as any[] };

    const matchedSettings = SETTINGS_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
    ).slice(0, 6);

    const matchedModules = (modules || [])
      .filter((m) => String(m.type) !== 'PAGE' && m.name?.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedTeams = (teams || [])
      .filter((t) => t.name?.toLowerCase().includes(q))
      .slice(0, 3);

    return { settings: matchedSettings, modules: matchedModules, teams: matchedTeams };
  }, [jumpQuery, modules, teams]);

  const hasJumpMatches =
    jumpResults.settings.length > 0 ||
    jumpResults.modules.length > 0 ||
    jumpResults.teams.length > 0;

  const handleJumpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setJumpQuery('');
      setIsJumpOpen(false);
      return;
    }
    if (e.key === 'Enter' && jumpQuery.trim()) {
      if (jumpResults.settings[0]) {
        navigate(jumpResults.settings[0].to);
        setIsJumpOpen(false);
      } else if (jumpResults.modules[0]) {
        navigate(`/workspace/settings/builder/${jumpResults.modules[0].id}`);
        setIsJumpOpen(false);
      } else if (jumpResults.teams[0]) {
        navigate(`/workspace/settings/teams/${jumpResults.teams[0].id}`);
        setIsJumpOpen(false);
      }
    }
  };

  const visibleInventory = useMemo(() => {
    if (inventoryTab === 'All') return SETTINGS_CATALOG;
    return SETTINGS_CATALOG.filter((item) => item.group === inventoryTab);
  }, [inventoryTab]);

  const recordModulesCount =
    summary?.counts?.modules ?? (modules || []).filter((m) => String(m.type) !== 'PAGE').length;

  const tenantInitials = (tenant?.name || 'A')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <PageWrapper className="flex flex-col flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-zinc-950">
      <PageHeader
        title="Settings Overview"
        description="Workspace health, capacity, recent admin activity, and quick access to studios and platform configuration."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchOverviewData}
              disabled={summaryLoading}
              title="Refresh workspace status"
              className={cn(CONFIGURE_SECONDARY_BTN, 'px-2.5')}
            >
              <RefreshCw size={13} className={cn(summaryLoading && 'animate-spin')} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/platform-modules/workforce-management')}
              className={CONFIGURE_SECONDARY_BTN}
            >
              <UserPlus size={13} />
              Invite Member
            </button>
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/system-map')}
              className={CONFIGURE_SECONDARY_BTN}
            >
              <Network size={13} />
              System Map
            </button>
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/platform-modules/solutions')}
              className={CONFIGURE_SECONDARY_BTN}
            >
              <Boxes size={13} />
              Solutions
            </button>
            <button
              type="button"
              onClick={() => openNewModuleModal()}
              className={CONFIGURE_PRIMARY_BTN}
            >
              <Plus size={13} />
              New Module
            </button>
          </div>
        }
      />

      <div className="flex-1 px-6 lg:px-8 py-6 pb-14 space-y-6">
        {/* 1. Workspace Identity & Smart Jump Bar */}
        <section className={cn(CONFIGURE_CARD, 'p-4 sm:p-5')}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {tenant?.branding?.logoUrl ? (
                <img
                  src={tenant.branding.logoUrl}
                  alt={tenant.name}
                  className="w-11 h-11 rounded-xl object-contain border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-sm font-bold shrink-0">
                  {tenantInitials || <Building2 size={18} />}
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-semibold text-zinc-900 dark:text-white truncate">
                    {tenant?.name || 'Workspace'}
                  </h1>
                  {tenant?.plan && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                      {tenant.plan}
                    </span>
                  )}
                  <span
                    className={cn(
                      'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border',
                      ENV_BADGE_TONE[environment] || ENV_BADGE_TONE.DEV
                    )}
                  >
                    {environment}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {tenant?.slug && <span className="font-mono text-[11px]">{tenant.slug}</span>}
                  {tenant?.localization?.timezone && (
                    <span className="inline-flex items-center gap-1">
                      <Globe2 size={12} className="text-zinc-400" />
                      {tenant.localization.timezone}
                    </span>
                  )}
                  {tenant?.localization?.currency && (
                    <span>{tenant.localization.currency}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/workspace/settings/organization')}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                  >
                    Edit organisation
                  </button>
                </div>
              </div>
            </div>

            {/* Smart Jump Bar */}
            <div ref={jumpContainerRef} className="relative w-full lg:w-96 shrink-0">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
              />
              <input
                type="text"
                value={jumpQuery}
                onFocus={() => setIsJumpOpen(true)}
                onChange={(e) => {
                  setJumpQuery(e.target.value);
                  setIsJumpOpen(true);
                }}
                onKeyDown={handleJumpKeyDown}
                placeholder="Jump to a setting, module, or team..."
                className={cn(CONFIGURE_INPUT, 'h-9.5 rounded-full pl-9 pr-9 bg-zinc-50/70 dark:bg-zinc-950')}
              />
              {jumpQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setJumpQuery('');
                    setIsJumpOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}

              {isJumpOpen && jumpQuery.trim().length > 0 && (
                <div className="absolute right-0 left-0 top-full mt-1.5 z-40 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg overflow-hidden">
                  {hasJumpMatches ? (
                    <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                      {jumpResults.settings.length > 0 && (
                        <div className="p-1.5">
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Settings &amp; Studios
                          </p>
                          {jumpResults.settings.map((item) => {
                            const Icon = getLucideIcon(item.iconName);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  navigate(item.to);
                                  setIsJumpOpen(false);
                                }}
                                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
                              >
                                <div
                                  className={cn(
                                    'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0',
                                    GROUP_TONE[item.group]
                                  )}
                                >
                                  <Icon size={14} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {item.label}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {item.description}
                                  </div>
                                </div>
                                <span className="text-[10px] font-medium text-zinc-400 shrink-0">
                                  {item.group}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {jumpResults.modules.length > 0 && (
                        <div className="p-1.5">
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Open in Module Builder
                          </p>
                          {jumpResults.modules.map((mod) => (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => {
                                navigate(`/workspace/settings/builder/${mod.id}`);
                                setIsJumpOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Layers size={14} className="text-violet-500 shrink-0" />
                                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                  {mod.name}
                                </span>
                              </div>
                              <ArrowUpRight size={13} className="text-zinc-400 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      {jumpResults.teams.length > 0 && (
                        <div className="p-1.5">
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Teams
                          </p>
                          {jumpResults.teams.map((team) => (
                            <button
                              key={team.id}
                              type="button"
                              onClick={() => {
                                navigate(`/workspace/settings/teams/${team.id}`);
                                setIsJumpOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Users size={14} className="text-indigo-500 shrink-0" />
                                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                  {team.name}
                                </span>
                              </div>
                              <ArrowUpRight size={13} className="text-zinc-400 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-4 py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      No settings, modules, or teams match &ldquo;{jumpQuery}&rdquo;.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Dynamic "Needs Attention" Readiness Strip */}
        {!summaryLoading && attentionItems.length === 0 ? (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20">
            <div className="flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-medium">Workspace healthy</span>
              <span className="text-emerald-700/80 dark:text-emerald-300/75 hidden sm:inline">
                &middot; Seats, connections, and core services look good in {environment}.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/testing')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              Run QA harness
              <ArrowRight size={12} />
            </button>
          </div>
        ) : attentionItems.length > 0 ? (
          <section className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
            <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/60 dark:bg-zinc-900/60">
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-amber-600 dark:text-amber-400" />
                <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Needs attention
                </h2>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 tabular-nums">
                  {attentionItems.length}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                Live workspace readiness checks
              </span>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {attentionItems.map((item) => {
                const Icon =
                  item.severity === 'error'
                    ? AlertCircle
                    : item.severity === 'warning'
                    ? AlertTriangle
                    : Info;
                const iconTone =
                  item.severity === 'error'
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-500/25'
                    : item.severity === 'warning'
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25'
                    : 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0',
                          iconTone
                        )}
                      >
                        <Icon size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                      {item.actionLabel}
                      <ArrowRight size={13} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* 3. Live Capacity & Footprint KPI Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {/* Workforce & Seats */}
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/workforce-management')}
            className={cn(
              CONFIGURE_CARD,
              'p-4 text-left hover:border-indigo-400/70 dark:hover:border-indigo-500/50 transition-all cursor-pointer group flex flex-col justify-between gap-3'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Workforce &amp; Seats
              </span>
              <div className="w-7 h-7 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Users size={14} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                  {seatMetrics.usedTotal}
                </span>
                {seatMetrics.quotaTotal > 0 && (
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                    / {seatMetrics.quotaTotal} seats
                  </span>
                )}
              </div>
              {seatMetrics.quotaTotal > 0 && (
                <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 mt-2 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      seatMetrics.pct >= 95
                        ? 'bg-rose-500'
                        : seatMetrics.pct >= 80
                        ? 'bg-amber-500'
                        : 'bg-indigo-600'
                    )}
                    style={{ width: `${seatMetrics.pct}%` }}
                  />
                </div>
              )}
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2">
                {teams.length} {teams.length === 1 ? 'team' : 'teams'} &middot;{' '}
                {summary?.counts?.agents ?? 0} AI {summary?.counts?.agents === 1 ? 'agent' : 'agents'}
              </p>
            </div>
          </button>

          {/* Builder Footprint */}
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules')}
            className={cn(
              CONFIGURE_CARD,
              'p-4 text-left hover:border-indigo-400/70 dark:hover:border-indigo-500/50 transition-all cursor-pointer group flex flex-col justify-between gap-3'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Builder Footprint
              </span>
              <div className="w-7 h-7 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                <Layers size={14} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                  {recordModulesCount}
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500">modules</span>
                {(summary?.counts?.draftModules ?? 0) > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25">
                    {summary?.counts?.draftModules} draft
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2">
                {summary?.counts?.workflows ?? 0} workflows &middot;{' '}
                {summary?.counts?.activeAutomations ?? 0} active automations &middot;{' '}
                {summary?.counts?.solutions ?? 0} solutions
              </p>
            </div>
          </button>

          {/* AI Services */}
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/ai-services')}
            className={cn(
              CONFIGURE_CARD,
              'p-4 text-left hover:border-indigo-400/70 dark:hover:border-indigo-500/50 transition-all cursor-pointer group flex flex-col justify-between gap-3'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                AI Services (30d)
              </span>
              <div className="w-7 h-7 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Sparkles size={14} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                  {summary ? formatCompactNumber(summary.ai.requests30d) : '—'}
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500">requests</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2">
                {summary && summary.ai.byokKeyCount > 0
                  ? `BYOK (${summary.ai.byokKeyCount} ${summary.ai.byokKeyCount === 1 ? 'key' : 'keys'})`
                  : 'Platform managed'}{' '}
                &middot;{' '}
                {summary
                  ? `${formatCompactNumber(summary.ai.tokens30d)} tokens ($${summary.ai.estimatedCost30d.toFixed(2)})`
                  : 'Loading...'}
              </p>
            </div>
          </button>

          {/* Channels & Connections */}
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/integration-management')}
            className={cn(
              CONFIGURE_CARD,
              'p-4 text-left hover:border-indigo-400/70 dark:hover:border-indigo-500/50 transition-all cursor-pointer group flex flex-col justify-between gap-3'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Channels &amp; Connections
              </span>
              <div className="w-7 h-7 rounded-lg border bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Plug size={14} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                  {summary
                    ? summary.counts.connectedMailboxes +
                      summary.counts.activeIntegrations +
                      summary.counts.enabledPaymentGateways
                    : '—'}
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500">active</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-2">
                {summary?.counts?.connectedMailboxes ?? 0} mailboxes &middot;{' '}
                {summary?.counts?.activeIntegrations ?? 0} integrations &middot;{' '}
                {summary?.counts?.enabledPaymentGateways ?? 0} gateways
              </p>
            </div>
          </button>
        </section>

        {/* 4. Main Two-Column Body: Recent + Live Inventory (Left) | Governance Activity (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* Pick Up Where You Left Off */}
            {recentVisits.length > 0 && (
              <section className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-zinc-400" />
                    <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Pick up where you left off
                    </h2>
                  </div>
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    Recently visited in Settings
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {recentVisits.map((visit) => {
                    const Icon = getLucideIcon(visit.iconName);
                    return (
                      <button
                        key={visit.id}
                        type="button"
                        onClick={() => navigate(visit.to)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60 hover:bg-white dark:hover:bg-zinc-800/60 hover:border-indigo-400/60 dark:hover:border-indigo-500/40 transition-all text-left cursor-pointer group"
                      >
                        <div
                          className={cn(
                            'w-6 h-6 rounded-md border flex items-center justify-center shrink-0',
                            GROUP_TONE[visit.group]
                          )}
                        >
                          <Icon size={13} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                            {visit.label}
                          </div>
                          <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
                            {visit.group} &middot; {formatRelativeTime(visit.visitedAt)}
                          </div>
                        </div>
                        <ArrowRight
                          size={12}
                          className="text-zinc-300 dark:text-zinc-600 group-hover:text-indigo-500 shrink-0"
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Live Workspace Inventory */}
            <section className={cn(CONFIGURE_CARD, 'p-4 sm:p-5')}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <ConfigureCardHeader
                  title="Workspace Inventory"
                  description="Live counts across studios, platform capabilities, and developer tools."
                />
                <div className="flex items-center gap-1 p-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 self-start sm:self-auto">
                  {INVENTORY_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setInventoryTab(tab)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                        inventoryTab === tab
                          ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {visibleInventory.map((item) => {
                  const Icon = getLucideIcon(item.iconName);
                  const liveCount =
                    item.countKey && summary?.counts
                      ? summary.counts[item.countKey]
                      : undefined;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.to)}
                      title={item.description}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800 hover:border-indigo-400/70 dark:hover:border-indigo-500/50 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-all text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0',
                            GROUP_TONE[item.group]
                          )}
                        >
                          <Icon size={14} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                            {item.group}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {liveCount !== undefined && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 tabular-nums">
                            {liveCount}
                          </span>
                        )}
                        <ArrowRight
                          size={12}
                          className="text-zinc-300 dark:text-zinc-600 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Recent Governance & Admin Activity */}
          <aside className="lg:col-span-4 space-y-5">
            <section className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
              <div className="p-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History size={14} className="text-zinc-400" />
                  <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Recent workspace activity
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/workspace/settings/platform-modules/workforce-management')}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              {auditLoading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="flex items-start gap-2.5 animate-pulse">
                      <div className="w-7 h-7 rounded-full bg-zinc-200/80 dark:bg-zinc-800 shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-3/4 rounded bg-zinc-200/80 dark:bg-zinc-800" />
                        <div className="h-2.5 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800/60" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : auditEntries.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center mx-auto mb-2.5">
                    <History size={15} className="text-zinc-400" />
                  </div>
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    No recent activity
                  </p>
                  <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                    Configuration changes and record events will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {auditEntries.map((entry) => {
                    const actorName = entry.actor?.name || 'System';
                    const initials = actorName
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || '')
                      .join('');
                    return (
                      <div key={entry.id} className="px-4 py-3 flex items-start gap-2.5">
                        {entry.actor?.avatarUrl ? (
                          <img
                            src={entry.actor.avatarUrl}
                            alt={actorName}
                            className="w-7 h-7 rounded-full object-cover border border-zinc-200/80 dark:border-zinc-700 shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 mt-0.5">
                            {initials || 'S'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-snug line-clamp-2">
                            <span className="font-semibold text-zinc-900 dark:text-white">
                              {actorName}
                            </span>{' '}
                            {entry.description}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[10px] text-zinc-400 dark:text-zinc-500">
                            <span>{formatRelativeTime(entry.timestamp)}</span>
                            {entry.moduleName && (
                              <>
                                <span>&middot;</span>
                                <span className="truncate">{entry.moduleName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </PageWrapper>
  );
};
