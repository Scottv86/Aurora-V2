import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeftRight, 
  Search, 
  Download, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  DollarSign, 
  CreditCard, 
  Receipt, 
  RotateCcw, 
  ExternalLink, 
  ChevronRight, 
  X, 
  ShieldAlert, 
  FileText, 
  Banknote,
  Printer
} from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { TransactionClientService, PaymentTransaction, TransactionMetrics } from '../../../services/transactionService';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_SELECT,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader
} from '../../../components/Settings/ConfigurePrimitives';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import { PosReturnSlipModal, PosReturnSlipData } from '../../../components/Platform/POS/PosReturnSlipModal';
import { CreditNoteDocumentModal, CreditNoteData } from '../../../components/Platform/Invoices/CreditNoteDocument';
import { RmaClientService } from '../../../services/rmaService';
import { RmaTriageModal } from '../../../components/Platform/RMA/RmaTriageModal';
import { AuroraModal } from '../../../components/UI/AuroraModal';
import { PageLoader } from '../../../components/UI/PageLoader';

export const TransactionsPage: React.FC = () => {
  const { tenant } = usePlatform();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [metrics, setMetrics] = useState<TransactionMetrics | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  // Modals & Drawers
  const [selectedTxn, setSelectedTxn] = useState<PaymentTransaction | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [refundModalTxn, setRefundModalTxn] = useState<PaymentTransaction | null>(null);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundForm, setRefundForm] = useState({
    amount: '',
    reason: 'CUSTOMER_RETURN',
    reasonNotes: '',
    refundMethod: 'ORIGINAL_TENDER'
  });

  // Blind Return Modal
  const [showBlindModal, setShowBlindModal] = useState(false);
  const [blindForm, setBlindForm] = useState({
    amount: '',
    reason: 'CUSTOMER_RETURN',
    reasonNotes: '',
    refundMethod: 'CASH',
    managerApproved: false
  });
  const [isSubmittingBlind, setIsSubmittingBlind] = useState(false);
  const [activeReturnSlip, setActiveReturnSlip] = useState<PosReturnSlipData | null>(null);
  const [showReturnSlipModal, setShowReturnSlipModal] = useState(false);
  const [activeCreditNote, setActiveCreditNote] = useState<CreditNoteData | null>(null);
  const [showCreditNoteModal, setShowCreditNoteModal] = useState(false);

  // Hub Navigation Tabs
  const [activeTab, setActiveTab] = useState<'ledger' | 'rma'>('ledger');
  const [rmaRequests, setRmaRequests] = useState<any[]>([]);
  const [rmaLoading, setRmaLoading] = useState(false);
  const [selectedRmaForTriage, setSelectedRmaForTriage] = useState<any | null>(null);
  const [showRmaTriageModal, setShowRmaTriageModal] = useState(false);

  // Compute date range
  const dateParams = useMemo(() => {
    if (dateRangeFilter === 'today') {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return { dateFrom: start.toISOString() };
    }
    if (dateRangeFilter === '7d') {
      const d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      return { dateFrom: d.toISOString() };
    }
    if (dateRangeFilter === '30d') {
      const d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      return { dateFrom: d.toISOString() };
    }
    return {};
  }, [dateRangeFilter]);

  const fetchData = async () => {
    if (!tenant?.id) return;
    try {
      setLoading(true);
      const [listRes, metricsRes] = await Promise.all([
        TransactionClientService.getTransactions({
          tenantId: tenant.id,
          channel: channelFilter,
          type: typeFilter,
          status: statusFilter,
          search: searchQuery,
          ...dateParams,
          limit: 100
        }),
        TransactionClientService.getMetrics({
          tenantId: tenant.id,
          ...dateParams
        })
      ]);

      setTransactions(listRes.transactions || []);
      setTotalCount(listRes.total || 0);
      setMetrics(metricsRes);
    } catch (err: any) {
      console.error('[Transactions] Fetch error:', err);
      toast.error(err.message || 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const fetchRmaRequests = async () => {
    if (!tenant?.id) return;
    try {
      setRmaLoading(true);
      const res = await RmaClientService.listRequests();
      const list = Array.isArray(res) ? res : (res?.requests || []);
      setRmaRequests(list);
    } catch (err: any) {
      console.error('[RMA] Fetch error:', err);
      toast.error(err.message || 'Failed to load return requests');
      setRmaRequests([]);
    } finally {
      setRmaLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'ledger') {
      fetchData();
    } else if (activeTab === 'rma') {
      fetchRmaRequests();
    }
  }, [tenant?.id, channelFilter, typeFilter, statusFilter, dateRangeFilter, activeTab]);

  // Handle Search Debounce
  useEffect(() => {
    if (activeTab === 'ledger') {
      const timer = setTimeout(() => {
        fetchData();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [searchQuery, activeTab]);

  const handleOpenRefundModal = (txn: PaymentTransaction) => {
    setRefundModalTxn(txn);
    setRefundForm({
      amount: String(Math.abs(Number(txn.grossAmount))),
      reason: 'CUSTOMER_RETURN',
      reasonNotes: '',
      refundMethod: txn.paymentMethod || 'ORIGINAL_TENDER'
    });
  };

  const handleExecuteRefund = async () => {
    if (!refundModalTxn || !tenant?.id) return;
    const amountNum = parseFloat(refundForm.amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error('Please enter a valid positive refund amount');
      return;
    }

    try {
      setIsRefunding(true);
      await TransactionClientService.refundTransaction(refundModalTxn.id, {
        amount: amountNum,
        reason: refundForm.reason,
        reasonNotes: refundForm.reasonNotes,
        refundMethod: refundForm.refundMethod
      }, tenant.id);

      toast.success(`Refund of $${amountNum.toFixed(2)} processed successfully!`);
      setRefundModalTxn(null);
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Refund failed');
    } finally {
      setIsRefunding(false);
    }
  };

  const handleExecuteBlindRefund = async () => {
    if (!tenant?.id) return;
    const amountNum = parseFloat(blindForm.amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error('Please enter a valid positive refund amount');
      return;
    }

    if (!blindForm.managerApproved) {
      toast.error('Manager authorization checkbox is required for returns without receipt');
      return;
    }

    try {
      setIsSubmittingBlind(true);
      await TransactionClientService.processBlindRefund({
        amount: amountNum,
        refundMethod: blindForm.refundMethod as any,
        reason: blindForm.reason,
        reasonNotes: blindForm.reasonNotes,
        managerApproval: true
      }, tenant.id);

      toast.success(`Blind refund of $${amountNum.toFixed(2)} processed and posted to GL!`);
      setShowBlindModal(false);
      setBlindForm({
        amount: '',
        reason: 'CUSTOMER_RETURN',
        reasonNotes: '',
        refundMethod: 'CASH',
        managerApproved: false
      });
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to process blind return');
    } finally {
      setIsSubmittingBlind(false);
    }
  };

  const handleExportCsv = () => {
    const url = TransactionClientService.getExportCsvUrl({
      channel: channelFilter,
      type: typeFilter,
      status: statusFilter,
      search: searchQuery,
      ...dateParams
    }, tenant?.id);
    window.open(url, '_blank');
  };

  const handleOpenDrawer = async (txn: PaymentTransaction) => {
    setSelectedTxn(txn);
    setIsDrawerOpen(true);
    // Fetch deep details with lines
    try {
      const full = await TransactionClientService.getTransactionById(txn.id, tenant?.id);
      setSelectedTxn(full);
    } catch (_) {}
  };

  const subNavItems: SettingsSubNavItem[] = [
    { 
      id: 'ledger', 
      label: 'Omnichannel Ledger', 
      icon: ArrowLeftRight, 
      description: 'All tenders & transaction history', 
      badge: totalCount > 0 ? totalCount : undefined 
    },
    { 
      id: 'rma', 
      label: 'Returns & RMA Queue', 
      icon: RotateCcw, 
      description: 'Customer returns & triage queue', 
      badge: Array.isArray(rmaRequests) && rmaRequests.filter(r => r.status === 'PENDING_REVIEW').length > 0 
        ? rmaRequests.filter(r => r.status === 'PENDING_REVIEW').length 
        : undefined 
    }
  ];

  return (
    <SettingsSubNavLayout
      title="Transactions & Settlement Ledger"
      description="Unified payment ledger across POS registers, customer invoicing, online portals, and customer returns."
      icon={ArrowLeftRight}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBlindModal(true)}
            className="h-8 px-3.5 rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100/80 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Manual / Blind Return</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Download size={13} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={fetchData}
            title="Refresh Transactions"
            className="h-8 w-8 p-0 rounded-full bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/payment-gateways')}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <CreditCard size={13} />
            <span>Payment Gateways</span>
            <ExternalLink size={12} className="opacity-80" />
          </button>
        </div>
      }
    >
      <div className="space-y-5 text-left">
        {/* KPI Metrics Ribbon */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-start gap-3')}>
            <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <DollarSign size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Gross volume</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                {metrics ? `$${metrics.grossVolume.toLocaleString('en-AU', { minimumFractionDigits: 2 })}` : (loading ? '...' : '$0.00')}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {metrics ? `${metrics.successfulCount} successful transactions` : (loading ? 'Calculating volume...' : '0 successful transactions')}
              </p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-start gap-3')}>
            <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Banknote size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Net settled</p>
              <p className="text-xl font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
                {metrics ? `$${metrics.netSettled.toLocaleString('en-AU', { minimumFractionDigits: 2 })}` : (loading ? '...' : '$0.00')}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {metrics ? `Fees: $${metrics.totalFees.toFixed(2)}` : 'Fees: $0.00'}
              </p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-start gap-3')}>
            <div className="w-8 h-8 rounded-lg border bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <RotateCcw size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Refunds & returns</p>
              <p className="text-xl font-semibold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {metrics ? `$${metrics.totalRefunded.toLocaleString('en-AU', { minimumFractionDigits: 2 })}` : (loading ? '...' : '$0.00')}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {metrics ? `Refund rate: ${metrics.refundRatePct}%` : 'Refund rate: 0%'}
              </p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-start gap-3')}>
            <div className={cn(
              "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
              (metrics?.failedCount || 0) > 0
                ? "bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400"
                : "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
            )}>
              <XCircle size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Declines / failed</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                {metrics ? metrics.failedCount : (loading ? '...' : 0)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {(metrics?.failedCount || 0) === 0 ? "Zero payment failures" : "Requires attention"}
              </p>
            </div>
          </div>
        </div>

        {/* TAB 1: LEDGER VIEW */}
        {activeTab === 'ledger' && (
          <div className="space-y-4">
            {/* Filter and Search Bar */}
            <div className={cn(CONFIGURE_CARD, 'p-3.5 flex flex-wrap items-center justify-between gap-3')}>
              <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md">
                <div className="relative w-full">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    placeholder="Search reference, card last 4, customer name, ARN..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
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
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Channel selector */}
                <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 rounded-full p-0.5 text-xs">
                  {[
                    { id: 'ALL', label: 'All Channels' },
                    { id: 'POS', label: 'POS' },
                    { id: 'INVOICE', label: 'Invoices' },
                    { id: 'PORTAL', label: 'Portal' }
                  ].map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setChannelFilter(c.id)}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer",
                        channelFilter === c.id
                          ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Type selector */}
                <select
                  value={typeFilter}
                  onChange={e => setTypeFilter(e.target.value)}
                  className="h-8 px-3 rounded-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors cursor-pointer"
                >
                  <option value="ALL">All Types</option>
                  <option value="SALE">Sales</option>
                  <option value="REFUND">Refunds</option>
                  <option value="VOID">Voids</option>
                </select>

                {/* Status selector */}
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="h-8 px-3 rounded-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="SUCCEEDED">Succeeded</option>
                  <option value="REFUNDED">Refunded</option>
                  <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
                  <option value="FAILED">Failed</option>
                </select>

                {/* Date range */}
                <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 rounded-full p-0.5 text-xs">
                  {[
                    { id: 'ALL', label: 'All Time' },
                    { id: 'TODAY', label: 'Today' },
                    { id: '7D', label: '7 Days' },
                    { id: '30D', label: '30 Days' }
                  ].map(d => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDateRangeFilter(d.id as any)}
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer",
                        dateRangeFilter === d.id
                          ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Main Table */}
            <div className={cn(CONFIGURE_TABLE_WRAP, 'min-h-[300px]')}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Date / Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Channel</th>
                      <th className="py-2.5 px-4 font-semibold">Customer</th>
                      <th className="py-2.5 px-4 font-semibold">Payment Tender</th>
                      <th className="py-2.5 px-4 font-semibold">Type</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Gross Amount</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                    {loading && transactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <PageLoader variant="compact" label="Loading payment transactions..." className="py-4" />
                        </td>
                      </tr>
                    ) : transactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <Receipt size={28} className="mx-auto mb-2 text-zinc-400 dark:text-zinc-500" />
                          No transactions found matching the selected filters.
                        </td>
                      </tr>
                    ) : (
                      transactions.map(txn => {
                        const isRefund = txn.type === 'REFUND' || Number(txn.grossAmount) < 0;
                        const isSuccess = txn.status === 'SUCCEEDED';
                        const isFailed = txn.status === 'FAILED';
                        const isRefunded = txn.status === 'REFUNDED' || txn.status === 'PARTIALLY_REFUNDED';
                        const customerName = txn.customer?.organization?.legalName || 
                          `${txn.customer?.person?.firstName || ''} ${txn.customer?.person?.lastName || ''}`.trim() || 
                          'Walk-in Customer';

                        return (
                          <tr 
                            key={txn.id} 
                            className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors group cursor-pointer"
                            onClick={() => handleOpenDrawer(txn)}
                          >
                            {/* Ref & Date */}
                            <td className="py-3 px-4">
                              <div className="font-mono font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {txn.transactionRef}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                {new Date(txn.createdAt).toLocaleString('en-AU', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </div>
                            </td>

                            {/* Channel */}
                            <td className="py-3 px-4">
                              <span className={cn(
                                "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                                txn.channel === 'POS' ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20" :
                                txn.channel === 'INVOICE' ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20" :
                                txn.channel === 'PORTAL' ? "bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-200/80 dark:border-violet-500/20" :
                                "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700"
                              )}>
                                {txn.channel}
                              </span>
                            </td>

                            {/* Customer */}
                            <td className="py-3 px-4">
                              <div className="text-zinc-900 dark:text-zinc-100 font-medium truncate max-w-[180px]">
                                {customerName}
                              </div>
                              {txn.posOrder && (
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                                  Order #{txn.posOrder.orderNumber}
                                </div>
                              )}
                              {txn.invoice && (
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                                  Invoice #{txn.invoice.invoiceNumber}
                                </div>
                              )}
                            </td>

                            {/* Payment Tender */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                                {txn.paymentMethod === 'CARD' ? <CreditCard size={13} className="text-indigo-500 shrink-0" /> :
                                 txn.paymentMethod === 'CASH' ? <Banknote size={13} className="text-emerald-500 shrink-0" /> :
                                 <Receipt size={13} className="text-zinc-400 shrink-0" />}
                                <span className="font-medium">{txn.paymentMethod}</span>
                                {txn.cardLast4 && (
                                  <span className="font-mono text-zinc-500 dark:text-zinc-400 text-[11px] tabular-nums">•••• {txn.cardLast4}</span>
                                )}
                              </div>
                            </td>

                            {/* Type */}
                            <td className="py-3 px-4">
                              <span className={cn(
                                "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                                isRefund ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/20" :
                                txn.type === 'VOID' ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-700" :
                                "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200/80 dark:border-zinc-700"
                              )}>
                                {txn.type}
                              </span>
                            </td>

                            {/* Status */}
                            <td className="py-3 px-4">
                              <span className={cn(
                                "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border",
                                isSuccess ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20" :
                                isRefunded ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20" :
                                isFailed ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/20" :
                                "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-700"
                              )}>
                                {isSuccess && <CheckCircle2 size={11} />}
                                {isRefunded && <RotateCcw size={11} />}
                                {isFailed && <XCircle size={11} />}
                                {txn.status.replace('_', ' ')}
                              </span>
                            </td>

                            {/* Amount */}
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                              <span className={isRefund ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-white"}>
                                {isRefund ? "-" : ""}${Math.abs(Number(txn.grossAmount)).toFixed(2)}
                              </span>
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                {/* 1-Click Refund button for eligible successful sales */}
                                {txn.type === 'SALE' && txn.status !== 'REFUNDED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenRefundModal(txn)}
                                    title="Issue Full or Partial Refund"
                                    className="h-7 px-2.5 rounded-full border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-200 dark:hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400 text-zinc-700 dark:text-zinc-300 text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <RotateCcw size={11} />
                                    <span>Refund</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenDrawer(txn)}
                                  title="Inspect Audit Trail"
                                  className="h-7 w-7 rounded-full border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <ChevronRight size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: RMA TRIAGE & RETURNS QUEUE */}
        {activeTab === 'rma' && (
          <div className="space-y-4">
            <div className={cn(CONFIGURE_CARD, 'p-4')}>
              <ConfigureCardHeader
                icon={<RotateCcw size={16} />}
                tone="indigo"
                title="Customer Return Authorizations (RMA)"
                description="Staff triage queue for inspecting, approving, and 1-click refunding customer return submissions."
                actions={
                  <button
                    type="button"
                    onClick={fetchRmaRequests}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <RefreshCw size={13} className={rmaLoading ? "animate-spin" : ""} />
                    <span>Refresh RMA Queue</span>
                  </button>
                }
              />
            </div>

            <div className={cn(CONFIGURE_TABLE_WRAP, 'min-h-[300px]')}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">RMA Number</th>
                      <th className="py-2.5 px-4 font-semibold">Date</th>
                      <th className="py-2.5 px-4 font-semibold">Customer</th>
                      <th className="py-2.5 px-4 font-semibold">Reason / Notes</th>
                      <th className="py-2.5 px-4 font-semibold">Requested Action</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Triage Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                    {rmaLoading && rmaRequests.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <PageLoader variant="compact" label="Loading return requests..." className="py-4" />
                        </td>
                      </tr>
                    ) : rmaRequests.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <RotateCcw size={28} className="mx-auto mb-2 text-zinc-400 dark:text-zinc-500" />
                          No customer return requests found.
                        </td>
                      </tr>
                    ) : (
                      rmaRequests.map((r: any) => (
                        <tr key={r.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                            {r.rmaNumber}
                          </td>
                          <td className="py-3 px-4 text-zinc-500 dark:text-zinc-400 text-[11px] tabular-nums">
                            {new Date(r.createdAt).toLocaleDateString('en-AU')}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">{r.customer?.name || 'Customer'}</span>
                            {r.customer?.email && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{r.customer.email}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs truncate">
                            <div className="font-medium text-zinc-800 dark:text-zinc-200">{r.reason.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{r.customerComments || 'No comment provided'}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700">
                              {r.requestedMethod}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                              r.status === 'PENDING_REVIEW' ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20" :
                              r.status === 'APPROVED' ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20" :
                              r.status === 'COMPLETED' ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20" :
                              r.status === 'REJECTED' ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/20" :
                              "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-700"
                            )}>
                              {r.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRmaForTriage(r);
                                setShowRmaTriageModal(true);
                              }}
                              className="h-7 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              Triage & Review
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      {/* 1-Click Refund Modal */}
      <AuroraModal
        isOpen={Boolean(refundModalTxn)}
        onClose={() => setRefundModalTxn(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        {refundModalTxn && (
          <>
            <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/80">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg border bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <RotateCcw size={15} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Process refund</h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">Ref: {refundModalTxn.transactionRef}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setRefundModalTxn(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Max refundable info */}
              <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex justify-between items-center">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Original transaction</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                  ${Math.abs(Number(refundModalTxn.grossAmount)).toFixed(2)} AUD
                </span>
              </div>

              {/* Refund Amount input */}
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Refund amount ($ AUD)</label>
                <div className="relative">
                  <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="number"
                    step="0.01"
                    value={refundForm.amount}
                    onChange={e => setRefundForm({ ...refundForm, amount: e.target.value })}
                    className={cn(CONFIGURE_INPUT, 'pl-8 font-mono tabular-nums')}
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Adjust for partial refund or keep as total for a full refund.
                </p>
              </div>

              {/* Refund Method */}
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Refund tender</label>
                <select
                  value={refundForm.refundMethod}
                  onChange={e => setRefundForm({ ...refundForm, refundMethod: e.target.value })}
                  className={CONFIGURE_SELECT}
                >
                  <option value="ORIGINAL_TENDER">Original Tender ({refundModalTxn.paymentMethod})</option>
                  <option value="CASH">Cash Out (Register Till)</option>
                  <option value="CARD">Card Reversal (Terminal)</option>
                  <option value="STORE_CREDIT">Store Credit / Digital Voucher</option>
                  <option value="BANK_TRANSFER">Bank Wire / Electronic Transfer</option>
                </select>
              </div>

              {/* Reason */}
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Reason for refund</label>
                <select
                  value={refundForm.reason}
                  onChange={e => setRefundForm({ ...refundForm, reason: e.target.value })}
                  className={CONFIGURE_SELECT}
                >
                  <option value="CUSTOMER_RETURN">Customer Return / Regret</option>
                  <option value="DEFECTIVE_GOODS">Defective / Damaged Goods</option>
                  <option value="DUPLICATE_CHARGE">Duplicate Charge</option>
                  <option value="INCORRECT_PRICING">Incorrect Pricing</option>
                  <option value="ORDER_CANCELLED">Order Cancelled</option>
                  <option value="GOODWILL">Customer Goodwill / Satisfaction</option>
                  <option value="OTHER">Other Reason</option>
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Audit notes (optional)</label>
                <textarea
                  value={refundForm.reasonNotes}
                  onChange={e => setRefundForm({ ...refundForm, reasonNotes: e.target.value })}
                  placeholder="Additional context or customer request notes..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none"
                />
              </div>

              {/* Accounting Notice */}
              <div className="p-3 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 rounded-lg flex items-start gap-2 text-indigo-700 dark:text-indigo-300 text-[11px]">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <span>
                  Double-entry GL reversal will automatically debit <strong>4100 Sales Returns</strong>, debit <strong>2020 GST Collected</strong> (10%), and credit the selected tender account.
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/80 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundModalTxn(null)}
                className={CONFIGURE_SECONDARY_BTN}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRefunding}
                onClick={handleExecuteRefund}
                className="h-8 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isRefunding && <RefreshCw size={12} className="animate-spin" />}
                <span>Execute refund</span>
              </button>
            </div>
          </>
        )}
      </AuroraModal>

      {/* Blind / Manual Return Modal */}
      <AuroraModal
        isOpen={showBlindModal}
        onClose={() => setShowBlindModal(false)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/80">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg border bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert size={15} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Manual / Blind Return</h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Refund without original receipt</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={() => setShowBlindModal(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Refund gross amount ($ AUD)</label>
            <div className="relative">
              <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={blindForm.amount}
                onChange={e => setBlindForm({ ...blindForm, amount: e.target.value })}
                className={cn(CONFIGURE_INPUT, 'pl-8 font-mono tabular-nums')}
              />
            </div>
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Refund tender</label>
            <select
              value={blindForm.refundMethod}
              onChange={e => setBlindForm({ ...blindForm, refundMethod: e.target.value })}
              className={CONFIGURE_SELECT}
            >
              <option value="STORE_CREDIT">Store Credit / Digital Voucher (Recommended)</option>
              <option value="CASH">Cash Out (Till)</option>
              <option value="CARD">Card Reversal</option>
            </select>
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Reason</label>
            <select
              value={blindForm.reason}
              onChange={e => setBlindForm({ ...blindForm, reason: e.target.value })}
              className={CONFIGURE_SELECT}
            >
              <option value="CUSTOMER_RETURN">No Receipt Customer Return</option>
              <option value="DEFECTIVE_GOODS">Damaged / Defective Goods</option>
              <option value="GOODWILL">Goodwill Compensation</option>
              <option value="OTHER">Other Reason</option>
            </select>
          </div>

          <div>
            <label className="text-zinc-700 dark:text-zinc-300 font-medium block mb-1.5">Manager notes & customer info</label>
            <textarea
              value={blindForm.reasonNotes}
              onChange={e => setBlindForm({ ...blindForm, reasonNotes: e.target.value })}
              placeholder="Customer contact details and justification..."
              rows={2}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none"
            />
          </div>

          {/* Manager Override Checkbox */}
          <label className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 rounded-lg flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={blindForm.managerApproved}
              onChange={e => setBlindForm({ ...blindForm, managerApproved: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 text-amber-600 focus:ring-amber-500"
            />
            <div className="text-[11px] text-amber-800 dark:text-amber-300">
              <strong className="block text-zinc-900 dark:text-white font-semibold">Manager override confirmed</strong>
              I authorize this refund without proof of purchase. All ledger movements are immutably logged to my user account.
            </div>
          </label>
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowBlindModal(false)}
            className={CONFIGURE_SECONDARY_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmittingBlind}
            onClick={handleExecuteBlindRefund}
            className="h-8 px-4 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmittingBlind && <RefreshCw size={12} className="animate-spin" />}
            <span>Authorize & post return</span>
          </button>
        </div>
      </AuroraModal>

      {/* Slide-out Audit Drawer */}
      <AuroraModal
        isOpen={Boolean(isDrawerOpen && selectedTxn)}
        onClose={() => setIsDrawerOpen(false)}
        drawer={true}
      >
        {selectedTxn && (
          <>
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-50/70 dark:bg-zinc-900/80">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <FileText size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white font-mono tabular-nums">{selectedTxn.transactionRef}</h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Payment audit inspector</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Financial Snapshot */}
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 rounded-xl space-y-2.5">
                <div className="flex justify-between items-center text-zinc-500 dark:text-zinc-400">
                  <span>Gross amount</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-white text-base tabular-nums">
                    ${Number(selectedTxn.grossAmount).toFixed(2)} {selectedTxn.currency}
                  </span>
                </div>
                <div className="flex justify-between items-center text-zinc-500 dark:text-zinc-400 text-[11px]">
                  <span>GST component (10% inc.)</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">${Number(selectedTxn.taxAmount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-zinc-500 dark:text-zinc-400 text-[11px]">
                  <span>Processor fees</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">${Number(selectedTxn.feeAmount || 0).toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 flex justify-between items-center font-semibold text-zinc-900 dark:text-zinc-100">
                  <span>Net settled</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">${Number(selectedTxn.netAmount).toFixed(2)}</span>
                </div>
              </div>

              {/* Channel & Identification */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Channel & instrument</div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg">
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Channel</div>
                    <div className="font-semibold text-zinc-900 dark:text-white mt-0.5">{selectedTxn.channel}</div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg">
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Tender method</div>
                    <div className="font-semibold text-zinc-900 dark:text-white mt-0.5">{selectedTxn.paymentMethod}</div>
                  </div>
                </div>
                {selectedTxn.cardLast4 && (
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex justify-between items-center">
                    <span className="text-zinc-500 dark:text-zinc-400">Card fingerprint</span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200 tabular-nums">{selectedTxn.cardBrand || 'Card'} •••• {selectedTxn.cardLast4}</span>
                  </div>
                )}
                {selectedTxn.gatewayRef && (
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex justify-between items-center">
                    <span className="text-zinc-500 dark:text-zinc-400">Gateway ref</span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200 truncate max-w-[200px] tabular-nums">{selectedTxn.gatewayRef}</span>
                  </div>
                )}
              </div>

              {/* Linked Order / Invoice */}
              {(selectedTxn.posOrder || selectedTxn.invoice) && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Originating entity</div>
                  {selectedTxn.posOrder && (
                    <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-white tabular-nums">POS Order #{selectedTxn.posOrder.orderNumber}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Status: {selectedTxn.posOrder.status}</div>
                      </div>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">${Number(selectedTxn.posOrder.total).toFixed(2)}</span>
                    </div>
                  )}
                  {selectedTxn.invoice && (
                    <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-white tabular-nums">Invoice #{selectedTxn.invoice.invoiceNumber}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Status: {selectedTxn.invoice.status}</div>
                      </div>
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">${Number(selectedTxn.invoice.total).toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Double-Entry GL Journal Lines */}
              {selectedTxn.journalEntry && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
                    <span>General ledger journal</span>
                    <span className="font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">#{selectedTxn.journalEntry.entryNumber}</span>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-2">
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 italic mb-2">"{selectedTxn.journalEntry.narration}"</p>
                    {selectedTxn.journalEntry.lines && selectedTxn.journalEntry.lines.map((l: any, i: number) => (
                      <div key={i} className="flex justify-between items-center text-[11px] border-b border-zinc-200/70 dark:border-zinc-800/80 pb-1.5 last:border-0 last:pb-0">
                        <div>
                          <span className="font-mono text-zinc-900 dark:text-zinc-200 font-semibold tabular-nums">{l.account?.accountCode}</span>
                          <span className="text-zinc-500 dark:text-zinc-400 ml-1.5">{l.account?.accountName}</span>
                        </div>
                        <div className="font-mono tabular-nums">
                          {Number(l.debit) > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Dr ${Number(l.debit).toFixed(2)}</span>
                          ) : (
                            <span className="text-zinc-600 dark:text-zinc-400">Cr ${Number(l.credit).toFixed(2)}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Associated Refunds */}
              {selectedTxn.refunds && selectedTxn.refunds.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">Associated refunds</div>
                  {selectedTxn.refunds.map(r => (
                    <div key={r.id} className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 rounded-lg flex items-center justify-between">
                      <div>
                        <div className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">{r.refundNumber}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">{r.reason} • {new Date(r.createdAt).toLocaleDateString()}</div>
                      </div>
                      <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">-${Number(r.amount).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-5 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/80 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono truncate max-w-[140px] tabular-nums">{selectedTxn.id}</span>
              <div className="flex items-center gap-2">
                {/* Document Printing for refunds */}
                {(selectedTxn.type === 'REFUND' || (selectedTxn.refunds && selectedTxn.refunds.length > 0)) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const refId = selectedTxn.refunds?.[0]?.id || selectedTxn.metadata?.refundId;
                        let fullRefund: any = null;
                        if (refId) {
                          fullRefund = await TransactionClientService.getRefundById(refId, tenant?.id);
                        }

                        if (selectedTxn.channel === 'POS') {
                          setActiveReturnSlip({
                            id: fullRefund?.id || selectedTxn.id,
                            refundNumber: fullRefund?.refundNumber || `RET-${selectedTxn.transactionRef}`,
                            orderNumber: selectedTxn.posOrder?.orderNumber || fullRefund?.posOrder?.orderNumber,
                            createdAt: fullRefund?.createdAt || selectedTxn.createdAt,
                            amount: Math.abs(Number(selectedTxn.grossAmount)),
                            taxAmount: Math.abs(Number(selectedTxn.taxAmount || 0)),
                            refundMethod: selectedTxn.paymentMethod || 'CASH',
                            reason: fullRefund?.reason || selectedTxn.metadata?.reason || 'CUSTOMER_RETURN',
                            reasonNotes: fullRefund?.reasonNotes || selectedTxn.metadata?.reasonNotes,
                            storeName: tenant?.name || 'AURORA RETAIL & COMMERCE',
                            items: fullRefund?.items || fullRefund?.posOrder?.items
                          });
                          setShowReturnSlipModal(true);
                        } else {
                          const cust = selectedTxn.customer;
                          const custName = cust?.organization?.legalName ||
                            `${cust?.person?.firstName || ''} ${cust?.person?.lastName || ''}`.trim() || 'Valued Client';
                          setActiveCreditNote({
                            id: fullRefund?.id || selectedTxn.id,
                            refundNumber: fullRefund?.refundNumber || `CN-${selectedTxn.transactionRef}`,
                            invoiceNumber: selectedTxn.invoice?.invoiceNumber || fullRefund?.invoice?.invoiceNumber || selectedTxn.transactionRef,
                            invoiceDate: fullRefund?.invoice?.issueDate || selectedTxn.createdAt,
                            createdAt: fullRefund?.createdAt || selectedTxn.createdAt,
                            amount: Math.abs(Number(selectedTxn.grossAmount)),
                            taxAmount: Math.abs(Number(selectedTxn.taxAmount || 0)),
                            refundMethod: selectedTxn.paymentMethod || 'BANK_TRANSFER',
                            reason: fullRefund?.reason || selectedTxn.metadata?.reason || 'ORDER_CANCELLED',
                            reasonNotes: fullRefund?.reasonNotes,
                            customerName: custName,
                            businessName: tenant?.name || 'AURORA ENTERPRISE COMMERCE PTY LTD'
                          });
                          setShowCreditNoteModal(true);
                        }
                      } catch (err) {
                        toast.error('Failed to load document for printing');
                      }
                    }}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Printer size={12} />
                    <span>{selectedTxn.channel === 'POS' ? 'Print Slip' : 'Print Credit Note'}</span>
                  </button>
                )}

                {selectedTxn.type === 'SALE' && selectedTxn.status !== 'REFUNDED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      handleOpenRefundModal(selectedTxn);
                    }}
                    className="h-8 px-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Refund</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </AuroraModal>

      {/* POS Thermal Return Slip Modal */}
      {showReturnSlipModal && activeReturnSlip && (
        <PosReturnSlipModal
          isOpen={showReturnSlipModal}
          onClose={() => setShowReturnSlipModal(false)}
          refund={activeReturnSlip}
        />
      )}

      {/* Formal A4 Credit Note Modal */}
      {showCreditNoteModal && activeCreditNote && (
        <CreditNoteDocumentModal
          isOpen={showCreditNoteModal}
          onClose={() => setShowCreditNoteModal(false)}
          creditNote={activeCreditNote}
        />
      )}

      {/* Staff RMA Triage & Inspection Modal */}
      {showRmaTriageModal && selectedRmaForTriage && tenant?.id && (
        <RmaTriageModal
          isOpen={showRmaTriageModal}
          onClose={() => {
            setShowRmaTriageModal(false);
            setSelectedRmaForTriage(null);
          }}
          rma={selectedRmaForTriage}
          tenantId={tenant.id}
          onUpdated={fetchRmaRequests}
        />
      )}
    </div>
    </SettingsSubNavLayout>
  );
};
export default TransactionsPage;
