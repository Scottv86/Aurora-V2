import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  Plus,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  DollarSign,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { InvoiceLedgerBlockConfig, PlatformBlockRuntimeProps } from './types';

export const InvoiceLedgerBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: InvoiceLedgerBlockConfig = (field.invoiceLedgerConfig as InvoiceLedgerBlockConfig) || {};
  const currency = cfg.currencySymbol || '$';

  const partyId = useMemo(() => {
    if (cfg.partyFieldId && recordData?.[cfg.partyFieldId]) {
      const v = recordData[cfg.partyFieldId];
      return typeof v === 'object' ? v.id || v.value : String(v);
    }
    return '';
  }, [cfg.partyFieldId, recordData]);

  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const qs = partyId ? `?partyId=${encodeURIComponent(partyId)}` : '';
      const res = await platformApiFetch<any>(tenantId, `/api/invoices${qs}`);
      const list = Array.isArray(res) ? res : Array.isArray(res?.invoices) ? res.invoices : [];
      const filtered = recordId
        ? list.filter(
            (inv: any) =>
              inv.recordId === recordId ||
              inv.reference?.includes(recordId) ||
              (partyId && inv.partyId === partyId) ||
              !partyId
          )
        : list;
      setInvoices(filtered.slice(0, 15));
    } catch (e: any) {
      setError(e.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, partyId, recordId]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    if (cfg.defaultAmountFieldId && recordData?.[cfg.defaultAmountFieldId] && !newAmount) {
      setNewAmount(String(recordData[cfg.defaultAmountFieldId]));
    }
  }, [cfg.defaultAmountFieldId, recordData, newAmount]);

  const summary = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const inv of invoices) {
      const amt = Number(inv.totalAmount ?? inv.total ?? inv.amount ?? 0);
      total += amt;
      if (String(inv.status || '').toUpperCase() === 'PAID') {
        paid += amt;
      } else {
        paid += Number(inv.amountPaid ?? 0);
      }
    }
    return { total, paid, balance: Math.max(0, total - paid) };
  }, [invoices]);

  const handleCreateInvoice = async () => {
    const amt = Number(newAmount);
    if (!amt || amt <= 0 || readonly) return;
    setCreating(true);
    setError(null);
    try {
      await platformApiFetch(tenantId, '/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          partyId: partyId || undefined,
          reference: recordData?._record_key || recordId || undefined,
          dueDate: new Date(Date.now() + 14 * 86400000).toISOString(),
          lineItems: [
            {
              description: newDesc.trim() || `${field.label || 'Invoice'} (${recordData?._record_key || 'Record'})`,
              quantity: 1,
              unitPrice: amt,
              taxRate: 0,
            },
          ],
        }),
      });
      setShowCreate(false);
      setNewDesc('');
      await loadInvoices();
    } catch (e: any) {
      setError(e.message || 'Failed to create invoice');
    } finally {
      setCreating(false);
    }
  };

  const handleMarkPaid = async (inv: any) => {
    if (readonly) return;
    setError(null);
    try {
      await platformApiFetch(tenantId, `/api/invoices/${inv.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(inv.totalAmount ?? inv.total ?? inv.amount ?? 0),
          paymentMethod: 'BANK_TRANSFER',
        }),
      });
      await loadInvoices();
    } catch (e: any) {
      setError(e.message || 'Failed to record payment');
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Receipt size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Invoices & Billing Ledger'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Accounting • AR Invoices, Paid vs Balance Due, One-Click Billing
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            Accounting
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {['Billed', 'Paid', 'Balance Due'].map((k) => (
            <div key={k} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[9px] text-zinc-400">{k}</div>
              <div className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{currency}0.00</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Receipt size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Invoices & Billing Ledger'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {invoices.length} invoice{invoices.length === 1 ? '' : 's'} • Balance Due {currency}
              {summary.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!readonly && cfg.allowCreateInvoice !== false && (
            <button
              type="button"
              onClick={() => setShowCreate((s) => !s)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1 shadow-xs"
            >
              <Plus size={12} /> Create Invoice
            </button>
          )}
          <button
            type="button"
            onClick={loadInvoices}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
            <div className="text-[10px] text-zinc-500">Total Billed</div>
            <div className="text-sm font-bold text-zinc-900 dark:text-white">
              {currency}{summary.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-emerald-500/[0.04]">
            <div className="text-[10px] text-zinc-500">Paid</div>
            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {currency}{summary.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-amber-500/[0.04]">
            <div className="text-[10px] text-zinc-500">Balance Due</div>
            <div className="text-sm font-bold text-amber-700 dark:text-amber-400">
              {currency}{summary.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        )}

        {showCreate && !readonly && (
          <div className="p-3 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <div className="sm:col-span-2">
              <label className="text-[10px] font-semibold text-zinc-500">Description</label>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Services rendered / milestone billing..."
                className="w-full mt-0.5 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-zinc-500">Amount ({currency})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                placeholder="0.00"
                className="w-full mt-0.5 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-2.5 py-1 rounded-lg text-[11px] text-zinc-500"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !Number(newAmount)}
                onClick={handleCreateInvoice}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1"
              >
                {creating ? <Loader2 size={11} className="animate-spin" /> : <DollarSign size={11} />}
                Issue Invoice
              </button>
            </div>
          </div>
        )}

        {loading && invoices.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading invoices...
          </div>
        ) : invoices.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">No invoices linked yet.</div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {invoices.map((inv) => {
              const status = String(inv.status || 'DRAFT').toUpperCase();
              const isPaid = status === 'PAID';
              const amt = Number(inv.totalAmount ?? inv.total ?? inv.amount ?? 0);
              return (
                <div
                  key={inv.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                      <span>{inv.invoiceNumber || inv.reference || `INV-${String(inv.id).slice(0, 6)}`}</span>
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase',
                          isPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : status === 'OVERDUE'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        )}
                      >
                        {status}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      {inv.dueDate ? `Due ${new Date(inv.dueDate).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-zinc-900 dark:text-white">
                      {currency}{amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    {!isPaid && !readonly && cfg.allowMarkPaid !== false && (
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(inv)}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/20 flex items-center gap-1"
                      >
                        <CheckCircle2 size={11} /> Mark Paid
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
