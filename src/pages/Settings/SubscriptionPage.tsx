import { useState, useEffect } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import {
  CreditCard,
  ChevronRight,
  ChevronLeft,
  Zap,
  Users,
  Shield,
  Download,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Receipt,
  BarChart3,
  Wallet,
  ShieldCheck,
  Search,
  Bot,
  Activity,
  Loader2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../hooks/useAuth';
import { Invoice } from '../../types/platform';
import { LicenseGate, LicenseRestrictedPlaceholder } from '../../components/Auth/LicenseGate';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import { PageLoader } from '../../components/UI/PageLoader';
import { useUsers } from '../../hooks/useUsers';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';

const PAGE_SIZE = 10;

export const SubscriptionPage = () => {
  const { tenant, billingUsage, billingLoading, refreshBilling } = usePlatform();
  const { session } = useAuth();
  const { members, loading: membersLoading, updateMember } = useUsers();

  const [activeTab, setActiveTab] = useState('overview');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [licensePage, setLicensePage] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);

  useEffect(() => {
    const fetchInvoices = async () => {
      if (!tenant?.id) return;
      setInvoicesLoading(true);
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await fetch(`${API_BASE_URL}/api/billing/invoices`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant.id,
          },
        });
        if (res.ok) {
          const data = await res.json();
          setInvoices(data);
        }
      } catch (err) {
        console.error('Failed to fetch invoices:', err);
      } finally {
        setInvoicesLoading(false);
      }
    };

    fetchInvoices();
  }, [tenant?.id, session?.access_token]);

  useEffect(() => {
    setLicensePage(1);
  }, [searchQuery]);

  const defaultUsage = {
    plan: tenant?.plan || 'ENTERPRISE',
    quota: { developerSeats: 5, standardSeats: 25, price: 299 },
    usage: { developer: 2, standard: 8 },
  };

  const activeBillingUsage = billingUsage || defaultUsage;

  if (billingLoading) {
    return <PageLoader label="Loading Subscription..." fullscreen={false} className="min-h-[500px]" />;
  }

  const { plan, quota, usage } = activeBillingUsage;
  const devPercent = Math.min(100, (usage.developer / quota.developerSeats) * 100);
  const stdPercent = Math.min(100, (usage.standard / quota.standardSeats) * 100);
  const formattedPlan = plan.charAt(0).toUpperCase() + plan.slice(1).toLowerCase();

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3, description: 'Current plan & seats' },
    { id: 'licenses', label: 'Licenses & Seats', icon: ShieldCheck, description: 'Member seat allocation' },
    { id: 'invoices', label: 'Invoices', icon: Receipt, description: 'Payment & billing history' },
    { id: 'payment', label: 'Payment Methods', icon: Wallet, description: 'Cards & billing info' },
    { id: 'activity', label: 'Recent Activity', icon: Activity, description: 'Usage logs & events' },
  ];

  const handleLicenseChange = async (memberId: string, newType: string) => {
    try {
      await updateMember(memberId, { licenceType: newType });
      await refreshBilling();
    } catch (err) {
      // Error handled in hook
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.licenceType?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const licenseTotalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safeLicensePage = Math.min(licensePage, licenseTotalPages);
  const paginatedMembers = filteredMembers.slice(
    (safeLicensePage - 1) * PAGE_SIZE,
    safeLicensePage * PAGE_SIZE
  );

  const invoiceTotalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE));
  const safeInvoicePage = Math.min(invoicePage, invoiceTotalPages);
  const paginatedInvoices = invoices.slice(
    (safeInvoicePage - 1) * PAGE_SIZE,
    safeInvoicePage * PAGE_SIZE
  );

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <SettingsSubNavLayout
        title="Subscription & Seats"
        description="Manage your platform subscription software seats, seat licenses, payment methods, and invoice history."
        icon={CreditCard}
        items={subNavItems}
        activeId={activeTab}
        onTabChange={setActiveTab}
      >
        <div className="w-full">
          {activeTab === 'overview' && (
            <div className="w-full space-y-6">
              {/* Plan Hero Card */}
              <div className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
                <div className="flex flex-col md:flex-row items-stretch">
                  {/* Left Side: Current Plan */}
                  <div className="flex-1 p-6 space-y-6">
                    <ConfigureCardHeader
                      icon={<Zap size={16} />}
                      tone="indigo"
                      title={
                        <span className="inline-flex items-center gap-2 flex-wrap">
                          <span className="text-base font-semibold text-zinc-900 dark:text-white">
                            {formattedPlan} Plan
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                            <CheckCircle2 size={11} /> Active
                          </span>
                        </span>
                      }
                      description="Current workspace subscription and monthly billing summary."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 px-3.5 py-2.5 space-y-0.5">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Renewal date</p>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          May 1, 2026
                        </p>
                      </div>
                      <div className="rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 px-3.5 py-2.5 space-y-0.5">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Base rate</p>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          ${quota.price}/mo
                        </p>
                      </div>
                      <div className="rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 px-3.5 py-2.5 space-y-0.5">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Status</p>
                        <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-sm font-semibold">
                          <CheckCircle2 size={14} /> Active
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button type="button" className={cn(CONFIGURE_PRIMARY_BTN, 'group')}>
                        Upgrade plan
                        <ArrowUpRight
                          size={14}
                          className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </button>
                      <button type="button" className={CONFIGURE_SECONDARY_BTN}>
                        Manage add-ons
                      </button>
                    </div>
                  </div>

                  {/* Right Side: Quick Stats Summary */}
                  <div className="md:w-72 bg-zinc-50/70 dark:bg-zinc-950/50 p-6 flex flex-col justify-center gap-6 border-t md:border-t-0 md:border-l border-zinc-200/80 dark:border-zinc-800">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total active seats</p>
                      <p className="text-2xl font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {usage.developer + usage.standard}
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span>Projected spend</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          ${quota.price.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full" style={{ width: '100%' }} />
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Fixed monthly cost with no overage fees.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Seat Usage Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Developer Licenses */}
                <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                  <ConfigureCardHeader
                    icon={<Shield size={16} />}
                    tone="blue"
                    title="Developer licenses"
                    description="System & workspace management"
                    actions={
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/25">
                        {usage.developer} / {quota.developerSeats} seats
                      </span>
                    }
                  />

                  <div className="space-y-2">
                    <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-700 ease-out',
                          devPercent > 90 ? 'bg-rose-500' : 'bg-blue-600 dark:bg-blue-500'
                        )}
                        style={{ width: `${devPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{Math.round(100 - devPercent)}% capacity available</span>
                      {devPercent > 90 && (
                        <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 font-medium">
                          <AlertCircle size={12} /> Limited
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Developer licenses are assigned to members who need to manage teams, design org structures, and configure security.
                  </p>
                </div>

                {/* Standard Licenses */}
                <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                  <ConfigureCardHeader
                    icon={<Users size={16} />}
                    tone="violet"
                    title="Standard licenses"
                    description="Humans & AI agents"
                    actions={
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-500/25">
                        {usage.standard} / {quota.standardSeats} seats
                      </span>
                    }
                  />

                  <div className="space-y-2">
                    <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-violet-600 dark:bg-violet-500 rounded-full transition-all duration-700 ease-out"
                        style={{ width: `${stdPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{Math.round(100 - stdPercent)}% capacity available</span>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Standard licenses apply to all workforce members without administrative needs, including provisioned digital coworkers.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'licenses' && (
            <div className="space-y-6">
              {/* Seats Summary Bar */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cn(CONFIGURE_CARD, 'p-5 flex items-center justify-between gap-4')}>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg border bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Shield size={16} />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Developer licenses</p>
                      <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {usage.developer} / {quota.developerSeats}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Utilization</p>
                    <p className="text-base font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {Math.round(devPercent)}%
                    </p>
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-5 flex items-center justify-between gap-4')}>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                      <Users size={16} />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Standard licenses</p>
                      <p className="text-lg font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {usage.standard} / {quota.standardSeats}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Utilization</p>
                    <p className="text-base font-semibold text-violet-600 dark:text-violet-400 tabular-nums">
                      {Math.round(stdPercent)}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Search Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
                    size={14}
                  />
                  <input
                    type="text"
                    placeholder="Search member name, email or licence..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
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
                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {filteredMembers.length} {filteredMembers.length === 1 ? 'member' : 'members'}
                </span>
              </div>

              {/* Licenses Table */}
              <div className={CONFIGURE_TABLE_WRAP}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className={CONFIGURE_THEAD}>
                      <tr>
                        <th className="px-4 py-2.5">Member</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Current licence</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                      {membersLoading ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-12 text-center">
                            <div className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <Loader2 size={14} className="animate-spin text-indigo-600 dark:text-indigo-400" />
                              Loading members...
                            </div>
                          </td>
                        </tr>
                      ) : paginatedMembers.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            No members found matching your search.
                          </td>
                        </tr>
                      ) : (
                        paginatedMembers.map((member) => (
                          <tr
                            key={member.id}
                            className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 overflow-hidden border border-zinc-200/80 dark:border-zinc-700/80 shrink-0">
                                  {member.avatarUrl ? (
                                    <img
                                      src={member.avatarUrl}
                                      alt={member.name}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="h-full w-full flex items-center justify-center text-zinc-500 dark:text-zinc-400">
                                      {member.isSynthetic ? <Bot size={15} /> : <Users size={15} />}
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {member.name}
                                  </p>
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                    {member.email}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border',
                                  member.isSynthetic
                                    ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80'
                                )}
                              >
                                {member.isSynthetic ? 'AI Agent' : 'Human'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
                                  member.licenceType === 'Developer'
                                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-500/25'
                                    : member.licenceType === 'Standard'
                                    ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80'
                                )}
                              >
                                {member.licenceType || 'None'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleLicenseChange(member.id, 'Standard')}
                                  disabled={member.licenceType === 'Standard'}
                                  className={cn(
                                    'h-7 px-3 rounded-full text-xs font-medium inline-flex items-center justify-center transition-colors',
                                    member.licenceType === 'Standard'
                                      ? 'bg-violet-600 dark:bg-violet-500 text-white cursor-default'
                                      : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-200 cursor-pointer'
                                  )}
                                >
                                  Standard
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLicenseChange(member.id, 'Developer')}
                                  disabled={member.licenceType === 'Developer'}
                                  className={cn(
                                    'h-7 px-3 rounded-full text-xs font-medium inline-flex items-center justify-center transition-colors',
                                    member.licenceType === 'Developer'
                                      ? 'bg-blue-600 dark:bg-blue-500 text-white cursor-default'
                                      : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-200 cursor-pointer'
                                  )}
                                >
                                  Developer
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {filteredMembers.length > PAGE_SIZE && (
                  <div className="flex items-center justify-between px-4 py-2.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/60">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Page {safeLicensePage} of {licenseTotalPages}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeLicensePage <= 1}
                        onClick={() => setLicensePage((p) => Math.max(1, p - 1))}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5')}
                      >
                        <ChevronLeft size={14} /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeLicensePage >= licenseTotalPages}
                        onClick={() => setLicensePage((p) => Math.min(licenseTotalPages, p + 1))}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5')}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'invoices' && (
            <div className="space-y-4">
              <ConfigureCardHeader
                icon={<Receipt size={16} />}
                tone="zinc"
                title="Invoice history"
                description="Review past billing statements and download receipts."
              />

              <div className={CONFIGURE_TABLE_WRAP}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className={CONFIGURE_THEAD}>
                      <tr>
                        <th className="px-4 py-2.5">Invoice ID</th>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Amount</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                      {invoicesLoading ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center">
                            <div className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <Loader2 size={14} className="animate-spin text-indigo-600 dark:text-indigo-400" />
                              Loading invoices...
                            </div>
                          </td>
                        </tr>
                      ) : paginatedInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            No invoices available yet.
                          </td>
                        </tr>
                      ) : (
                        paginatedInvoices.map((inv) => (
                          <tr
                            key={inv.id}
                            className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="px-4 py-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100 font-mono">
                              {inv.id}
                            </td>
                            <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                              {new Date(inv.date).toLocaleDateString('en-US', {
                                month: 'long',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                              ${inv.amount.toFixed(2)}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                                <CheckCircle2 size={11} /> {inv.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                aria-label={`Download invoice ${inv.id}`}
                                className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 w-7 px-0')}
                              >
                                <Download size={14} />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {invoices.length > PAGE_SIZE && (
                  <div className="flex items-center justify-between px-4 py-2.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/60">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Page {safeInvoicePage} of {invoiceTotalPages}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeInvoicePage <= 1}
                        onClick={() => setInvoicePage((p) => Math.max(1, p - 1))}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5')}
                      >
                        <ChevronLeft size={14} /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeInvoicePage >= invoiceTotalPages}
                        onClick={() => setInvoicePage((p) => Math.min(invoiceTotalPages, p + 1))}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5')}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'payment' && (
            <div className="space-y-4">
              <ConfigureCardHeader
                icon={<Wallet size={16} />}
                tone="zinc"
                title="Payment methods"
                description="Manage cards and default billing details for your workspace."
              />

              <div className={cn(CONFIGURE_CARD, 'p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4')}>
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center shrink-0">
                    <CreditCard size={18} />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white tabular-nums">
                        Visa ending in 4242
                      </h3>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700/80">
                        Primary
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Expires 12 / 2028
                    </p>
                  </div>
                </div>
                <button type="button" className={CONFIGURE_SECONDARY_BTN}>
                  Change method <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'activity' && (
            <div className={cn(CONFIGURE_CARD, 'flex flex-col items-center justify-center py-16 px-6 text-center space-y-3')}>
              <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-500 dark:text-zinc-400">
                <Activity size={18} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No recent activity</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm leading-relaxed">
                  Detailed logs of model calls and token consumption will appear here once you start using AI features.
                </p>
              </div>
            </div>
          )}
        </div>
      </SettingsSubNavLayout>
    </LicenseGate>
  );
};
