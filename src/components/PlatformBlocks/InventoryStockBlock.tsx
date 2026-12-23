import React, { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Plus,
  Minus,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { InventoryStockBlockConfig, PlatformBlockRuntimeProps } from './types';

export const InventoryStockBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  readonly,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: InventoryStockBlockConfig = (field.inventoryStockConfig as InventoryStockBlockConfig) || {};
  const threshold = cfg.lowStockThreshold ?? 10;

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, '/api/inventory/status');
      const list = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
      const filtered = cfg.catalogItemId
        ? list.filter((i: any) => i.catalogItemId === cfg.catalogItemId || i.id === cfg.catalogItemId)
        : list;
      setItems(filtered.slice(0, 12));
    } catch (e: any) {
      setError(e.message || 'Unable to load inventory status');
    } finally {
      setLoading(false);
    }
  }, [tenantId, editMode, cfg.catalogItemId]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const adjustStock = async (item: any, delta: number) => {
    if (readonly || !cfg.allowAdjust) return;
    const catId = item.catalogItemId || item.id;
    setAdjustingId(catId);
    setError(null);
    try {
      await platformApiFetch(tenantId, '/api/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          catalogItemId: catId,
          locationId: cfg.locationId || item.locationId || undefined,
          quantityDelta: delta,
          movementType: delta > 0 ? 'PURCHASE_RECEIPT' : 'TRANSFER_OUT',
          notes: `Adjusted from record (${field.label || 'Inventory'})`,
        }),
      });
      await loadInventory();
    } catch (e: any) {
      setError(e.message || 'Stock adjustment failed');
    } finally {
      setAdjustingId(null);
    }
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Boxes size={16} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Inventory Stock & Allocation'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Inventory Manager • Live Stock On-Hand, Low-Stock Alerts & Adjustments
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300">
          Inventory
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Boxes size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Inventory Stock & Allocation'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {items.length} SKU{items.length === 1 ? '' : 's'} tracked • Alert threshold ≤ {threshold}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadInventory}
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

        {loading && items.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Loading stock levels...
          </div>
        ) : items.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">No tracked inventory items found.</div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {items.map((item) => {
              const catId = item.catalogItemId || item.id;
              const qty = Number(item.quantityOnHand ?? item.onHand ?? item.quantity ?? 0);
              const isLow = qty <= threshold;
              const busy = adjustingId === catId;
              return (
                <div
                  key={catId}
                  className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {item.name || item.catalogItem?.name || catId}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      {item.sku || item.code || item.catalogItem?.code || 'SKU'}
                      {item.locationName ? ` • ${item.locationName}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1',
                        qty <= 0
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : isLow
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      )}
                    >
                      {isLow ? <AlertTriangle size={10} /> : <CheckCircle2 size={10} />}
                      {qty} in stock
                    </span>
                    {!readonly && cfg.allowAdjust !== false && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || qty <= 0}
                          onClick={() => adjustStock(item, -1)}
                          className="p-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                          title="Reserve / Deduct 1"
                        >
                          <Minus size={11} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => adjustStock(item, 1)}
                          className="p-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                          title="Restock +1"
                        >
                          <Plus size={11} />
                        </button>
                      </div>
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
