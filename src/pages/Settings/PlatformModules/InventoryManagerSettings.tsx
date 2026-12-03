import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Search,
  Package,
  Plus,
  AlertTriangle,
  ArrowUpDown,
  Warehouse,
  History,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { API_BASE_URL } from '../../../config';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import { Modal } from '../../../components/UI/TabsAndModal';
import { toast } from 'sonner';
import { PageLoader } from '../../../components/UI/PageLoader';
import { cn } from '../../../lib/utils';

interface StockAllocation {
  locationId: string;
  locationName: string;
  locationCode: string;
  variantId?: string | null;
  onHandQuantity: number;
  allocatedQuantity: number;
  reorderPoint: number;
}

interface InventoryItem {
  id: string;
  name: string;
  code: string;
  type: string;
  basePrice: number;
  trackInventory: boolean;
  stockLevel: number;
  reorderPoint: number;
  isLowStock: boolean;
  variants?: Array<{ id: string; sku: string; title: string; priceOverride?: number; unitCost: number }>;
  allocations: StockAllocation[];
  metadata?: any;
}

interface InventoryLocation {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  address?: string | null;
}

interface InventoryMovementRecord {
  id: string;
  catalogItemId: string;
  movementType: string;
  quantityDelta: number;
  unitCost: number;
  notes?: string | null;
  createdAt: string;
  location?: { code: string; name: string };
  catalogItem?: { code: string; name: string };
}

export const InventoryManagerSettings = () => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [locations, setLocations] = useState<InventoryLocation[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const { tenant } = usePlatform();
  const { session } = useAuth();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<'ALL' | 'LOW_STOCK' | 'MOVEMENTS' | 'LOCATIONS'>('ALL');

  // Adjust / Write-Off Modal State
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustFormData, setAdjustFormData] = useState({
    catalogItemId: '',
    variantId: '',
    locationId: '',
    quantityDelta: 1,
    movementType: 'ADJUSTMENT_WRITE_OFF' as 'PURCHASE_RECEIPT' | 'ADJUSTMENT_WRITE_OFF' | 'SHRINKAGE' | 'TRANSFER_IN' | 'TRANSFER_OUT',
    unitCost: 10,
    notes: '',
    postToGeneralLedger: true
  });

  // Location Modal State
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [locationFormData, setLocationFormData] = useState({
    code: '',
    name: '',
    isDefault: false
  });

  const getAuthHeaders = () => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    return {
      'Authorization': `Bearer ${token}`,
      'x-tenant-id': tenant?.id || ''
    };
  };

  useEffect(() => {
    fetchInventory();
    fetchLocations();
  }, [tenant?.id]);

  useEffect(() => {
    if (selectedTab === 'MOVEMENTS') {
      fetchMovements();
    }
  }, [selectedTab]);

  const fetchInventory = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/inventory/status`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok) {
        setItems(data.filter((item: InventoryItem) => item.type === 'PRODUCT' || item.trackInventory));
      } else {
        toast.error(data.error || 'Failed to load inventory status');
      }
    } catch (err) {
      console.error('Failed to fetch inventory:', err);
      toast.error('Failed to connect to backend server');
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/inventory/locations`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok) {
        setLocations(data);
        if (data.length > 0 && !adjustFormData.locationId) {
          const def = data.find((l: any) => l.isDefault) || data[0];
          setAdjustFormData(prev => ({ ...prev, locationId: def.id }));
        }
      }
    } catch (err) {
      console.error('Failed to fetch locations:', err);
    }
  };

  const fetchMovements = async () => {
    try {
      setMovementsLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/inventory/movements?limit=100`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok) {
        setMovements(data);
      }
    } catch (err) {
      console.error('Failed to fetch movements:', err);
    } finally {
      setMovementsLoading(false);
    }
  };

  const handleOpenAdjustModal = (item?: InventoryItem) => {
    setAdjustFormData({
      catalogItemId: item?.id || (items[0]?.id || ''),
      variantId: item?.variants?.[0]?.id || '',
      locationId: locations[0]?.id || '',
      quantityDelta: -1,
      movementType: 'ADJUSTMENT_WRITE_OFF',
      unitCost: item?.variants?.[0]?.unitCost || 10,
      notes: '',
      postToGeneralLedger: true
    });
    setIsAdjustModalOpen(true);
  };

  const handleExecuteAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isNegative = ['ADJUSTMENT_WRITE_OFF', 'SHRINKAGE', 'TRANSFER_OUT'].includes(adjustFormData.movementType);
      const absQty = Math.abs(Number(adjustFormData.quantityDelta));
      const delta = isNegative ? -absQty : absQty;

      const res = await fetch(`${API_BASE_URL}/api/inventory/adjust`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          catalogItemId: adjustFormData.catalogItemId,
          variantId: adjustFormData.variantId || null,
          locationId: adjustFormData.locationId || undefined,
          quantityDelta: delta,
          movementType: adjustFormData.movementType,
          unitCost: Number(adjustFormData.unitCost),
          notes: adjustFormData.notes || null,
          postToGeneralLedger: adjustFormData.postToGeneralLedger
        })
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(`Inventory adjustment posted: ${delta > 0 ? '+' : ''}${delta} units`);
        setIsAdjustModalOpen(false);
        fetchInventory();
        if (selectedTab === 'MOVEMENTS') fetchMovements();
      } else {
        throw new Error(data.error || 'Failed to adjust inventory');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/inventory/locations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(locationFormData)
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Location created: ${data.name}`);
        setIsLocationModalOpen(false);
        setLocationFormData({ code: '', name: '', isDefault: false });
        fetchLocations();
      } else {
        throw new Error(data.error || 'Failed to create location');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Filter logic
  const filteredItems = items.filter(item => {
    const matchesSearch = 
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      item.code.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (selectedTab === 'LOW_STOCK') return item.isLowStock;
    return true;
  });

  const filteredMovements = movements.filter(m => {
    return (
      (m.catalogItem?.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.catalogItem?.code || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.notes || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.movementType.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  // KPI Computations
  const totalTracked = items.length;
  const lowStockCount = items.filter(i => i.isLowStock).length;
  const totalLocations = locations.length;
  const totalUnitsOnHand = items.reduce((sum, item) => sum + (item.stockLevel || 0), 0);

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'ALL', label: 'All Stock & Locations', icon: Boxes, description: 'Multi-location inventory balances' },
    { id: 'LOW_STOCK', label: 'Low Stock Alerts', icon: AlertTriangle, description: 'SKUs at or below threshold' },
    { id: 'MOVEMENTS', label: 'Movement Audit Log', icon: History, description: 'Real-time perpetual ledger' },
    { id: 'LOCATIONS', label: 'Storage Locations', icon: Warehouse, description: 'Warehouses, hubs & storefronts' }
  ];

  return (
    <SettingsSubNavLayout
      title="Perpetual Inventory Manager"
      description="Location-aware stock control, real-time perpetual movement journal entries, and automated COGS relief."
      icon={Boxes}
      items={subNavItems}
      activeId={selectedTab}
      onTabChange={(id) => setSelectedTab(id as any)}
      actions={
        <div className="flex items-center gap-2">
          {selectedTab === 'LOCATIONS' ? (
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className={CONFIGURE_PRIMARY_BTN}
            >
              <Plus size={14} /> New location
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenAdjustModal()}
              className={CONFIGURE_PRIMARY_BTN}
            >
              <ArrowUpDown size={14} /> Stock adjustment
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5 text-left">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3.5')}>
            <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Boxes size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Tracked products</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">{totalTracked}</p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3.5')}>
            <div
              className={cn(
                'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
                lowStockCount > 0
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400'
                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-500 dark:text-zinc-400'
              )}
            >
              <AlertTriangle size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Low stock SKUs</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">{lowStockCount}</p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3.5')}>
            <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Package size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total units on hand</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">{totalUnitsOnHand}</p>
            </div>
          </div>

          <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center gap-3.5')}>
            <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Warehouse size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active locations</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-white tabular-nums mt-0.5">{totalLocations}</p>
            </div>
          </div>
        </div>

        {/* Search Controls */}
        <div className={cn(CONFIGURE_CARD, 'p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3')}>
          <div className="relative flex-1 w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none" size={14} />
            <input
              type="text"
              placeholder="Filter by product name, SKU or reference..."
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
          <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
            {selectedTab === 'MOVEMENTS'
              ? `${filteredMovements.length} movement${filteredMovements.length === 1 ? '' : 's'}`
              : selectedTab === 'LOCATIONS'
                ? `${locations.length} location${locations.length === 1 ? '' : 's'}`
                : `${filteredItems.length} item${filteredItems.length === 1 ? '' : 's'}`}
          </div>
        </div>

        {/* TAB 1 & 2: STOCK BALANCES */}
        {(selectedTab === 'ALL' || selectedTab === 'LOW_STOCK') && (
          <div className={cn(CONFIGURE_TABLE_WRAP, 'min-h-[300px]')}>
            <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
              <ConfigureCardHeader
                icon={selectedTab === 'LOW_STOCK' ? <AlertTriangle size={16} /> : <Boxes size={16} />}
                tone={selectedTab === 'LOW_STOCK' ? 'amber' : 'indigo'}
                title={selectedTab === 'LOW_STOCK' ? 'Low stock alerts' : 'Stock balances'}
                description={
                  selectedTab === 'LOW_STOCK'
                    ? 'Tracked SKUs currently at or below their reorder threshold.'
                    : 'Perpetual on-hand stock levels and location allocations across all tracked items.'
                }
              />
            </div>

            {loading ? (
              <PageLoader variant="compact" label="Loading perpetual stock status..." className="py-24" />
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
                <div className="w-10 h-10 rounded-lg border bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 dark:text-zinc-500 flex items-center justify-center mb-3">
                  <Boxes size={18} />
                </div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">No inventory items found</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mt-1">
                  Make sure you have catalog items configured with stock tracking enabled.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="py-3 px-5">Product & SKU</th>
                      <th className="py-3 px-4">Total stock</th>
                      <th className="py-3 px-4">Threshold</th>
                      <th className="py-3 px-4">Location allocations</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Quick action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {filteredItems.map(item => (
                      <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            {item.metadata?.imageUrl ? (
                              <img
                                src={item.metadata.imageUrl}
                                alt={item.name}
                                className="w-8 h-8 rounded-lg object-cover border border-zinc-200/80 dark:border-zinc-800 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-500 dark:text-zinc-400 shrink-0">
                                <Package size={15} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-zinc-900 dark:text-white leading-snug truncate">{item.name}</p>
                              <span className="inline-block mt-0.5 text-[11px] font-mono bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 px-1.5 py-0.5 rounded">
                                {item.code}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold tabular-nums">
                          <span
                            className={
                              item.stockLevel === 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : item.stockLevel <= item.reorderPoint
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {item.stockLevel} units
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {item.reorderPoint} units
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5 max-w-xs">
                            {item.allocations.length > 0 ? (
                              item.allocations.map((alloc, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] font-mono bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 px-2 py-0.5 rounded-md text-zinc-600 dark:text-zinc-300 tabular-nums"
                                >
                                  {alloc.locationCode}: <strong className="font-semibold text-zinc-900 dark:text-white">{alloc.onHandQuantity}</strong>
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                                Unallocated (Global: {item.stockLevel})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {item.stockLevel === 0 ? (
                            <span className="inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/25">
                              Out of stock
                            </span>
                          ) : item.stockLevel <= item.reorderPoint ? (
                            <span className="inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25">
                              Low stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25">
                              Optimal
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenAdjustModal(item)}
                            className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-3 ml-auto')}
                          >
                            <ArrowUpDown size={12} /> Adjust
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MOVEMENTS AUDIT LOG */}
        {selectedTab === 'MOVEMENTS' && (
          <div className={cn(CONFIGURE_TABLE_WRAP, 'min-h-[300px]')}>
            <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
              <ConfigureCardHeader
                icon={<History size={16} />}
                tone="blue"
                title="Movement audit log"
                description="Real-time perpetual ledger of receipts, sales, transfers, and adjustments."
              />
            </div>

            {movementsLoading ? (
              <PageLoader variant="compact" label="Loading inventory movements ledger..." className="py-24" />
            ) : filteredMovements.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
                <div className="w-10 h-10 rounded-lg border bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 dark:text-zinc-500 flex items-center justify-center mb-3">
                  <History size={18} />
                </div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">No movement records recorded yet</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mt-1">
                  Movements are automatically logged on POS sales, returns, and inventory write-offs.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-4">Item & SKU</th>
                      <th className="py-3 px-4">Movement event</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4">Quantity delta</th>
                      <th className="py-3 px-5 text-right">Unit cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {filteredMovements.map(m => (
                      <tr key={m.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-3.5 px-5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white leading-snug">
                            {m.catalogItem?.name || 'Catalog Item'}
                          </p>
                          {m.catalogItem?.code && (
                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                              {m.catalogItem.code}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border',
                              m.quantityDelta > 0
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/25'
                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/25'
                            )}
                          >
                            {m.quantityDelta > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                            {m.movementType
                              .replace(/_/g, ' ')
                              .toLowerCase()
                              .replace(/^\w/, c => c.toUpperCase())}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-zinc-600 dark:text-zinc-300">
                          {m.location?.code || 'MAIN'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold tabular-nums">
                          <span className={m.quantityDelta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          ${Number(m.unitCost).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: LOCATIONS */}
        {selectedTab === 'LOCATIONS' && (
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
            <ConfigureCardHeader
              icon={<Warehouse size={16} />}
              tone="violet"
              title="Storage locations"
              description="Warehouses, fulfillment hubs, and retail storefronts tracking on-hand inventory."
            />

            {locations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-10 h-10 rounded-lg border bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 dark:text-zinc-500 flex items-center justify-center mb-3">
                  <Warehouse size={18} />
                </div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">No storage locations configured</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mt-1">
                  Add a warehouse, hub, or storefront to track location-level inventory balances.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {locations.map(loc => (
                  <div
                    key={loc.id}
                    className="bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Warehouse size={16} />
                      </div>
                      {loc.isDefault && (
                        <span className="inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25">
                          Default site
                        </span>
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{loc.name}</h4>
                      <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">Code: {loc.code}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal: Adjust / Write-Off Stock */}
        <Modal
          isOpen={isAdjustModalOpen}
          onClose={() => setIsAdjustModalOpen(false)}
          title="Stock Adjustment & Perpetual GL Write-Off"
        >
          <form onSubmit={handleExecuteAdjustment} className="space-y-4 py-2 text-left">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Catalog item</label>
              <select
                value={adjustFormData.catalogItemId}
                onChange={e => {
                  const itm = items.find(i => i.id === e.target.value);
                  setAdjustFormData({
                    ...adjustFormData,
                    catalogItemId: e.target.value,
                    variantId: itm?.variants?.[0]?.id || '',
                    unitCost: itm?.variants?.[0]?.unitCost || 10
                  });
                }}
                className={CONFIGURE_SELECT}
                required
              >
                {items.map(item => (
                  <option key={item.id} value={item.id}>{item.name} ({item.code}) - On hand: {item.stockLevel}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Adjustment movement type</label>
                <select
                  value={adjustFormData.movementType}
                  onChange={e => setAdjustFormData({ ...adjustFormData, movementType: e.target.value as any })}
                  className={CONFIGURE_SELECT}
                >
                  <option value="ADJUSTMENT_WRITE_OFF">Write-Off (Damaged / Spoiled Stock)</option>
                  <option value="SHRINKAGE">Shrinkage (Missing Stock / Theft)</option>
                  <option value="PURCHASE_RECEIPT">Purchase Receipt (Stock Inbound)</option>
                  <option value="TRANSFER_IN">Transfer Inbound</option>
                  <option value="TRANSFER_OUT">Transfer Outbound</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Storage location</label>
                <select
                  value={adjustFormData.locationId}
                  onChange={e => setAdjustFormData({ ...adjustFormData, locationId: e.target.value })}
                  className={CONFIGURE_SELECT}
                >
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name} ({loc.code})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Adjustment quantity</label>
                <input
                  type="number"
                  min="1"
                  value={adjustFormData.quantityDelta}
                  onChange={e => setAdjustFormData({ ...adjustFormData, quantityDelta: Number(e.target.value) })}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Unit cost ($ AUD)</label>
                <input
                  type="number"
                  step="0.01"
                  value={adjustFormData.unitCost}
                  onChange={e => setAdjustFormData({ ...adjustFormData, unitCost: Number(e.target.value) })}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Audit note / reason</label>
              <input
                type="text"
                placeholder="e.g. Expired shelf goods or cycle count variance"
                value={adjustFormData.notes}
                onChange={e => setAdjustFormData({ ...adjustFormData, notes: e.target.value })}
                className={CONFIGURE_INPUT}
              />
            </div>

            <div className="p-3.5 bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">Post to General Ledger</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Debits 5050 Shrinkage and credits 1020 Inventory Asset in real time.
                </p>
              </div>
              <input
                type="checkbox"
                checked={adjustFormData.postToGeneralLedger}
                onChange={e => setAdjustFormData({ ...adjustFormData, postToGeneralLedger: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 focus:ring-indigo-500/20 cursor-pointer shrink-0"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className={CONFIGURE_SECONDARY_BTN}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={CONFIGURE_PRIMARY_BTN}
              >
                {saving ? 'Posting...' : 'Commit movement'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Modal: Create Location */}
        <Modal
          isOpen={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
          title="Add New Inventory Location"
        >
          <form onSubmit={handleCreateLocation} className="space-y-4 py-2 text-left">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Location name</label>
              <input
                type="text"
                placeholder="e.g. Secondary Warehouse B"
                value={locationFormData.name}
                onChange={e => setLocationFormData({ ...locationFormData, name: e.target.value })}
                className={CONFIGURE_INPUT}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Location code</label>
              <input
                type="text"
                placeholder="e.g. WH-02"
                value={locationFormData.code}
                onChange={e => setLocationFormData({ ...locationFormData, code: e.target.value.toUpperCase().replace(/\s+/g, '-') })}
                className={cn(CONFIGURE_INPUT, 'font-mono')}
                required
              />
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <input
                type="checkbox"
                id="isDef"
                checked={locationFormData.isDefault}
                onChange={e => setLocationFormData({ ...locationFormData, isDefault: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 focus:ring-indigo-500/20 cursor-pointer"
              />
              <label htmlFor="isDef" className="text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                Set as default fulfillment storefront
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                className={CONFIGURE_SECONDARY_BTN}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className={CONFIGURE_PRIMARY_BTN}
              >
                {saving ? 'Creating...' : 'Create location'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </SettingsSubNavLayout>
  );
};
