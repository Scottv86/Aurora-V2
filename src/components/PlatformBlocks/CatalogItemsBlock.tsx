import React, { useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Search,
  Loader2,
  Package,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type {
  CatalogItemsBlockConfig,
  CatalogLineItem,
  PlatformBlockRuntimeProps,
} from './types';

function recalcLine(item: CatalogLineItem): CatalogLineItem {
  const qty = Number(item.quantity) || 0;
  const price = Number(item.unitPrice) || 0;
  const disc = Math.min(Math.max(Number(item.discountPct) || 0, 0), 100);
  const net = qty * price * (1 - disc / 100);
  return {
    ...item,
    lineTotal: Math.round(net * 100) / 100,
  };
}

export const CatalogItemsBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  value,
  onChange,
  onUpdateField,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: CatalogItemsBlockConfig = (field.catalogConfig as CatalogItemsBlockConfig) || {};
  const currency = cfg.currencySymbol || '$';
  const defaultTaxRate = cfg.defaultTaxRate ?? 10;

  const lines: CatalogLineItem[] = useMemo(() => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return [];
      }
    }
    return [];
  }, [value]);

  const [catalog, setCatalog] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (editMode) return;
    let active = true;
    setLoading(true);
    platformApiFetch<any[]>(tenantId, '/api/pricing-catalog')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : [];
        const allowed = cfg.allowedTypes?.length ? new Set(cfg.allowedTypes.map((t) => t.toUpperCase())) : null;
        setCatalog(allowed ? list.filter((i) => allowed.has(String(i.type || '').toUpperCase())) : list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId, editMode, cfg.allowedTypes]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const l of lines) {
      const lt = Number(l.lineTotal) || 0;
      subtotal += lt;
      const rate = l.taxRate ?? defaultTaxRate;
      tax += lt * (rate / 100);
    }
    subtotal = Math.round(subtotal * 100) / 100;
    tax = Math.round(tax * 100) / 100;
    const grandTotal = Math.round((subtotal + tax) * 100) / 100;
    return { subtotal, tax, grandTotal };
  }, [lines, defaultTaxRate]);

  const commitLines = (next: CatalogLineItem[]) => {
    onChange?.(next);
    let sub = 0;
    let tx = 0;
    for (const l of next) {
      sub += Number(l.lineTotal) || 0;
      tx += (Number(l.lineTotal) || 0) * ((l.taxRate ?? defaultTaxRate) / 100);
    }
    sub = Math.round(sub * 100) / 100;
    tx = Math.round(tx * 100) / 100;
    const grand = Math.round((sub + tx) * 100) / 100;
    if (cfg.subtotalTargetFieldId) onUpdateField?.(cfg.subtotalTargetFieldId, sub);
    if (cfg.taxTargetFieldId) onUpdateField?.(cfg.taxTargetFieldId, tx);
    if (cfg.totalTargetFieldId) onUpdateField?.(cfg.totalTargetFieldId, grand);
  };

  const addCatalogItem = (item: any) => {
    const newLine = recalcLine({
      id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      catalogItemId: item.id,
      code: item.code || item.sku || undefined,
      name: item.name || 'Catalog Item',
      description: item.description || '',
      type: item.type || 'PRODUCT',
      quantity: 1,
      unitPrice: Number(item.basePrice ?? item.price ?? item.unitPrice ?? 0),
      discountPct: 0,
      taxRate: item.taxable === false ? 0 : defaultTaxRate,
      lineTotal: 0,
    });
    if (cfg.mode === 'single_picker') {
      commitLines([newLine]);
    } else {
      commitLines([...lines, newLine]);
    }
    setPickerOpen(false);
    setSearchTerm('');
  };

  const addCustomLine = () => {
    const newLine = recalcLine({
      id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'Custom Line Item',
      quantity: 1,
      unitPrice: 0,
      discountPct: 0,
      taxRate: defaultTaxRate,
      lineTotal: 0,
    });
    commitLines([...lines, newLine]);
  };

  const updateLine = (id: string, patch: Partial<CatalogLineItem>) => {
    commitLines(lines.map((l) => (l.id === id ? recalcLine({ ...l, ...patch }) : l)));
  };

  const removeLine = (id: string) => {
    commitLines(lines.filter((l) => l.id !== id));
  };

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return catalog.slice(0, 20);
    return catalog
      .filter(
        (i) =>
          String(i.name || '').toLowerCase().includes(q) ||
          String(i.code || '').toLowerCase().includes(q) ||
          String(i.description || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [catalog, searchTerm]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShoppingBag size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Catalog & Line Items'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Pricing Catalog • {cfg.mode === 'single_picker' ? 'Single Item Picker' : 'Line-Item Grid'} • Tax {defaultTaxRate}%
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            Pricing Catalog
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 flex items-center justify-between text-[10px] text-zinc-500">
          <span>Item / SKU • Qty • Unit Price</span>
          <span className="font-bold text-zinc-900 dark:text-white">Total: {currency}0.00</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ShoppingBag size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Catalog & Line Items'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {lines.length} {lines.length === 1 ? 'item' : 'items'} • Grand Total {currency}
              {totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {!readonly && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1 shadow-xs"
            >
              <Plus size={12} /> Add from Catalog
            </button>
            {cfg.allowCustomItems !== false && cfg.mode !== 'single_picker' && (
              <button
                type="button"
                onClick={addCustomLine}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200"
              >
                + Custom
              </button>
            )}
          </div>
        )}
      </div>

      {pickerOpen && !readonly && (
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-indigo-500/[0.03] space-y-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products, services, fees, or SKUs..."
              autoFocus
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
            {loading ? (
              <div className="p-4 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                <Loader2 size={13} className="animate-spin" /> Loading Pricing Catalog...
              </div>
            ) : filteredCatalog.length === 0 ? (
              <div className="p-4 text-center text-xs text-zinc-400">No matching catalog items.</div>
            ) : (
              filteredCatalog.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addCatalogItem(item)}
                  className="w-full px-3 py-2 text-left hover:bg-indigo-500/5 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">
                      {item.code ? `${item.code} • ` : ''}{item.type || 'ITEM'}
                      {item.description ? ` — ${item.description}` : ''}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                    {currency}{Number(item.basePrice ?? item.price ?? 0).toFixed(2)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {lines.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400 flex flex-col items-center gap-1.5">
          <Package size={20} className="text-zinc-300 dark:text-zinc-700" />
          <span>No catalog items added yet.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 text-[10px] uppercase tracking-wider text-zinc-500">
                <th className="text-left px-3 py-2 font-semibold">Item</th>
                <th className="text-right px-2 py-2 font-semibold w-20">Qty</th>
                <th className="text-right px-2 py-2 font-semibold w-28">Unit Price</th>
                {cfg.allowDiscount !== false && (
                  <th className="text-right px-2 py-2 font-semibold w-20">Disc %</th>
                )}
                <th className="text-right px-3 py-2 font-semibold w-28">Line Total</th>
                {!readonly && <th className="w-9" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {lines.map((line) => (
                <tr key={line.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40">
                  <td className="px-3 py-2">
                    {readonly ? (
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-white">{line.name}</div>
                        {line.code && <div className="text-[10px] text-zinc-400">{line.code}</div>}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={line.name}
                        onChange={(e) => updateLine(line.id, { name: e.target.value })}
                        className="w-full bg-transparent text-xs font-medium text-zinc-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/40 rounded px-1 py-0.5"
                      />
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      disabled={readonly}
                      value={line.quantity}
                      onChange={(e) => updateLine(line.id, { quantity: Number(e.target.value) })}
                      className="w-16 text-right px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs disabled:border-transparent disabled:bg-transparent"
                    />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={readonly}
                      value={line.unitPrice}
                      onChange={(e) => updateLine(line.id, { unitPrice: Number(e.target.value) })}
                      className="w-24 text-right px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs disabled:border-transparent disabled:bg-transparent"
                    />
                  </td>
                  {cfg.allowDiscount !== false && (
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="1"
                        disabled={readonly}
                        value={line.discountPct || 0}
                        onChange={(e) => updateLine(line.id, { discountPct: Number(e.target.value) })}
                        className="w-16 text-right px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs disabled:border-transparent disabled:bg-transparent"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 text-right font-semibold text-zinc-900 dark:text-white">
                    {currency}{Number(line.lineTotal || 0).toFixed(2)}
                  </td>
                  {!readonly && (
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 flex justify-end">
            <div className="w-56 space-y-1 text-xs">
              <div className="flex justify-between text-zinc-500">
                <span>Subtotal</span>
                <span>{currency}{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Tax ({defaultTaxRate}%)</span>
                <span>{currency}{totals.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-zinc-900 dark:text-white pt-1 border-t border-zinc-200 dark:border-zinc-700 text-sm">
                <span>Total</span>
                <span>{currency}{totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
