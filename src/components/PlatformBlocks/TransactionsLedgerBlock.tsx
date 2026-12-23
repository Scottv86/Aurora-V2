import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  RefreshCw,
  Loader2,
  RotateCcw,
  AlertCircle,
  CreditCard,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { PlatformBlockRuntimeProps, TransactionsLedgerBlockConfig } from './types';

export const TransactionsLedgerBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: TransactionsLedgerBlockConfig =
    (field.transactionsLedgerConfig as TransactionsLedgerBlockConfig) || {};
  const currency = cfg.currencySymbol || '$';

  const [txs, setTxs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTxs = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const search = recordData?._record_key || recordId || '';
      const qs = search ? `?search=${encodeURIComponent(String(search))}` : '';
      const res = await platformApiFetch<any>(tenantId, `/api/transactions${qs}`);
      const list = Array.isArray(res) ? res : Array.isArray(res?.transactions) ? res.transactions : [];
      setTxs(list.slice(0, cfg.maxRows || 15));
    } catch (e: any) {
      setError(e.message || 'Unable to load transactions');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, recordData?._record_key, recordId, cfg.maxRows]);

  useEffect(() => {
    loadTxs();
  }, [loadTxs]);

  const handleRefund = async (tx: any) => {
    if (readonly || !cfg.allowRefund) return;
    setRefundingId(tx.id);
    setError(null);
    try {
      await platformApiFetch(tenantId, `/api/transactions/${tx.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(tx.amount ?? 0),
          reason: 'Requested from record',
        }),
      });
      await loadTxs();
    } catch (e: any) {
      setError(e.message || 'Refund failed');
    } finally {
      setRefundingId(null);
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ArrowLeftRight size={16} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Transactions & Refunds'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Payment Ledger • Authorizations, Settlements & Refunds
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
          Payments
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ArrowLeftRight size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Transactions & Refunds'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {txs.length} transaction{txs.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTxs}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="p-3.5 space-y-2.5">
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {loading && txs.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading transactions...
          </div>
        ) : txs.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">No payment transactions recorded.</div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {txs.map((tx) => {
              const status = String(tx.status || 'SETTLED').toUpperCase();
              const isRefunded = status.includes('REFUND');
              return (
                <div
                  key={tx.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CreditCard size={14} className="text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                        <span className="truncate">{tx.reference || tx.gatewayRef || tx.id.slice(0, 10)}</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase',
                            status === 'SUCCEEDED' || status === 'SETTLED' || status === 'COMPLETED'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : isRefunded
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                          )}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {tx.paymentMethod || tx.channel || 'Card'}
                        {tx.createdAt ? ` • ${new Date(tx.createdAt).toLocaleString()}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">
                      {currency}{Number(tx.amount ?? 0).toFixed(2)}
                    </span>
                    {!readonly && cfg.allowRefund && !isRefunded && (
                      <button
                        type="button"
                        disabled={refundingId === tx.id}
                        onClick={() => handleRefund(tx)}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 flex items-center gap-1 disabled:opacity-50"
                      >
                        {refundingId === tx.id ? (
                          <Loader2 size={10} className="animate-spin" />
                        ) : (
                          <RotateCcw size={10} />
                        )}
                        Refund
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
