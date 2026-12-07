import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { usePlatform } from './usePlatform';
import { useAuth } from './useAuth';
import { API_BASE_URL } from '../config';
import { toast } from 'sonner';
import { builderCache } from '../utils/builderCache';

export type ListColumnType =
  | 'text'
  | 'number'
  | 'date'
  | 'boolean'
  | 'choice'
  | 'multi_choice'
  | 'status_pill'
  | 'calculation'
  | 'uuid'
  | 'autonumber'
  | 'currency'
  | 'percentage'
  | 'email'
  | 'phone'
  | 'url'
  | 'user'
  | 'linked_list';

export type ListGovernanceMode = 'standard' | 'append_only' | 'locked';
export type ListLifecycleStatus = 'active' | 'scheduled' | 'retired';

export interface StatusPillOption {
  id: string;
  label: string;
  color: 'emerald' | 'amber' | 'rose' | 'blue' | 'indigo' | 'purple' | 'zinc' | 'cyan';
}

export interface ListColumn {
  id: string;
  name: string;
  type: ListColumnType;
  options?: string[];
  required?: boolean;
  unique?: boolean;
  is_locked?: boolean;
  is_custom?: boolean;
  is_synced?: boolean;
  // Cross-list linked column metadata
  linked_list_id?: string;
  linked_display_column_id?: string;
  // Cascading / parent link metadata
  parent_list_id?: string;
  parent_column_id?: string;
  // Calculation metadata
  calculation_formula?: string;
  calculation_triggers?: string[];
  calculation_show_as_currency?: boolean;
  calculation_currency_symbol?: string;
  // Identifiers metadata
  uuid_prefix?: string;
  autonumber_prefix?: string;
  autonumber_padding?: number;
  autonumber_start?: number;
  // Financial metadata
  currency_symbol?: string;
  // Status pill metadata
  status_options?: StatusPillOption[];
}

export interface ListConnectorSyncConfig {
  enabled: boolean;
  tenantConnectorId?: string;
  connectorName?: string;
  endpointUrl?: string;
  externalIdField?: string;
  schedule?: 'manual' | 'hourly' | 'daily' | 'weekly';
  lastSyncedAt?: string;
  lastSyncStatus?: 'success' | 'error';
  lastSyncMessage?: string;
  syncedColumnIds?: string[];
}

export interface ListConfig {
  governanceMode?: ListGovernanceMode;
  allowRetireSystemRows?: boolean;
  displayColumnId?: string;
  subtitleColumnId?: string;
  defaultItemId?: string;
  parentListId?: string;
  parentLinkColumnId?: string;
  connectorSync?: ListConnectorSyncConfig;
}

export interface GlobalListItem {
  id: string;
  list_id: string;
  tenant_id: string;
  lineage_id?: string;
  data: Record<string, any>;
  sort_order: number;
  is_active: boolean;
  is_system_row?: boolean;
  valid_from: string;
  valid_to: string | null;
  changed_by?: string | null;
  change_note?: string | null;
  lifecycle_status?: ListLifecycleStatus;
}

export interface GlobalList {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  columns: ListColumn[];
  config?: ListConfig;
  created_at: string;
  is_system?: boolean;
  item_count?: number;
  items?: GlobalListItem[];
}

export interface ListDependencyItem {
  id: string;
  name: string;
  type: 'site' | 'workspace' | 'module';
  url?: string;
}

interface UseGlobalListOptions {
  referenceDate?: Date;
  includeItemId?: string;
  showAllHistory?: boolean;
  includeScheduled?: boolean;
}

export function computeRowLifecycle(
  item: Pick<GlobalListItem, 'is_active' | 'valid_from' | 'valid_to'>,
  refTime: Date = new Date()
): ListLifecycleStatus {
  if (item.is_active === false) return 'retired';
  const nowMs = refTime.getTime();
  const vfMs = item.valid_from ? new Date(item.valid_from).getTime() : 0;
  const vtMs = item.valid_to ? new Date(item.valid_to).getTime() : null;
  if (vtMs !== null && !isNaN(vtMs) && vtMs <= nowMs) return 'retired';
  if (!isNaN(vfMs) && vfMs > nowMs) return 'scheduled';
  return 'active';
}

// Tenant-scoped global caches so switching tenants never leaks data across boundaries
const globalListDetailCache = new Map<string, GlobalList>();
const globalListItemsCache = new Map<string, { items: GlobalListItem[]; timestamp: number }>();
const LIST_CACHE_TTL = 1000 * 60 * 10; // 10 minutes

const getScopedKey = (tenantId: string | undefined, listId: string) => `${tenantId || 'default'}:${listId}`;

const getAuthHeaders = (token?: string, tenantId?: string): Record<string, string> => {
  const effectiveToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_token') || '' : '');
  const effectiveTenant = tenantId || (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_tenant_id') || '' : '');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (effectiveToken) headers['Authorization'] = `Bearer ${effectiveToken}`;
  if (effectiveTenant) headers['x-tenant-id'] = effectiveTenant;
  return headers;
};

export const useGlobalList = (listId: string | null, options: UseGlobalListOptions = {}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const scopedKey = listId ? getScopedKey(tenant?.id, listId) : null;

  const [list, setList] = useState<GlobalList | null>(scopedKey ? globalListDetailCache.get(scopedKey) || null : null);
  const [items, setItems] = useState<GlobalListItem[]>(scopedKey ? globalListItemsCache.get(scopedKey)?.items || [] : []);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!scopedKey) return;
    const cachedList = globalListDetailCache.get(scopedKey);
    if (cachedList && cachedList !== list) setList(cachedList);
    const cachedItems = globalListItemsCache.get(scopedKey);
    if (cachedItems && cachedItems.items !== items) setItems(cachedItems.items);
  }, [scopedKey]);

  const referenceDateValue = options.referenceDate?.getTime();
  const includeItemId = options.includeItemId;
  const showAllHistory = options.showAllHistory || false;
  const includeScheduled = options.includeScheduled || false;

  const fetchListAndItems = useCallback(
    async (force = false) => {
      if (!listId || !tenant?.id) {
        setItems([]);
        setList(null);
        return;
      }

      const key = getScopedKey(tenant.id, listId);
      const isDefaultQuery = !showAllHistory && !includeScheduled && !referenceDateValue && !includeItemId;

      if (force) {
        globalListDetailCache.delete(key);
        globalListItemsCache.delete(key);
      }

      if (isDefaultQuery) {
        const cachedList = globalListDetailCache.get(key);
        const cachedItems = globalListItemsCache.get(key);
        if (cachedList && cachedItems && Date.now() - cachedItems.timestamp < LIST_CACHE_TTL) {
          setList(cachedList);
          setItems(cachedItems.items);
          return;
        }
      }

      setDetailLoading(true);
      setItemsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (showAllHistory) params.set('showAllHistory', 'true');
        if (includeScheduled) params.set('includeScheduled', 'true');
        if (referenceDateValue) params.set('referenceDate', new Date(referenceDateValue).toISOString());
        if (includeItemId) params.set('includeItemId', includeItemId);

        const qs = params.toString();
        const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}${qs ? `?${qs}` : ''}`, {
          headers: getAuthHeaders(session?.access_token, tenant.id),
        });

        if (res.ok) {
          const payload = await res.json();
          const fetchedList = payload.list as GlobalList;
          const fetchedItems = (payload.items || []) as GlobalListItem[];
          globalListDetailCache.set(key, fetchedList);
          if (isDefaultQuery) {
            globalListItemsCache.set(key, { items: fetchedItems, timestamp: Date.now() });
          }
          setList(fetchedList);
          setItems(fetchedItems);
          return;
        }

        // Strictly tenant-scoped Supabase fallback (e.g. anonymous public portal)
        const { data: listData, error: listErr } = await supabase
          .from('global_lists')
          .select('*')
          .eq('id', listId)
          .eq('tenant_id', tenant.id)
          .single();
        if (listErr) throw listErr;

        let itemQuery = supabase
          .from('global_list_items')
          .select('*')
          .eq('list_id', listId)
          .eq('tenant_id', tenant.id)
          .order('sort_order', { ascending: true });

        if (showAllHistory) {
          itemQuery = itemQuery.order('valid_from', { ascending: false });
        } else if (referenceDateValue) {
          const refIso = new Date(referenceDateValue).toISOString();
          itemQuery = itemQuery.lte('valid_from', refIso).or(`valid_to.is.null,valid_to.gt.${refIso}`);
        } else {
          itemQuery = itemQuery.eq('is_active', true);
        }

        const { data: itemData, error: itemErr } = await itemQuery;
        if (itemErr) throw itemErr;

        const finalItems = (itemData || []) as GlobalListItem[];
        globalListDetailCache.set(key, listData as GlobalList);
        if (isDefaultQuery) {
          globalListItemsCache.set(key, { items: finalItems, timestamp: Date.now() });
        }
        setList(listData as GlobalList);
        setItems(finalItems);
      } catch (err: any) {
        console.error('[useGlobalList] Fetch error:', err);
        setError(err.message || 'Unable to load list');
      } finally {
        setDetailLoading(false);
        setItemsLoading(false);
      }
    },
    [listId, tenant?.id, session?.access_token, referenceDateValue, includeItemId, showAllHistory, includeScheduled]
  );

  useEffect(() => {
    fetchListAndItems();
  }, [fetchListAndItems]);

  const restoreHistoricalItem = async (itemId: string) => {
    if (!listId || !tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/items/${itemId}/restore`, {
        method: 'POST',
        headers: getAuthHeaders(session?.access_token, tenant.id),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not restore historical version');
      }
      const restored = (await res.json()) as GlobalListItem;
      toast.success('Historical version restored');
      await fetchListAndItems(true);
      return restored;
    } catch (err: any) {
      toast.error(err.message || 'Could not restore historical version');
      throw err;
    }
  };

  const scheduleReplacement = async (
    itemId: string,
    effectiveDate: string,
    data: Record<string, any>,
    changeNote?: string
  ) => {
    if (!listId || !tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/items/${itemId}/schedule-replacement`, {
        method: 'POST',
        headers: getAuthHeaders(session?.access_token, tenant.id),
        body: JSON.stringify({ effectiveDate, data, changeNote }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not schedule replacement');
      }
      const payload = await res.json();
      toast.success('Replacement scheduled');
      await fetchListAndItems(true);
      return payload;
    } catch (err: any) {
      toast.error(err.message || 'Could not schedule replacement');
      throw err;
    }
  };

  const fetchRowTimeline = useCallback(
    async (lineageId: string): Promise<GlobalListItem[]> => {
      if (!listId || !tenant?.id || !lineageId) return [];
      try {
        const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/items/${lineageId}/timeline`, {
          headers: getAuthHeaders(session?.access_token, tenant.id),
        });
        if (!res.ok) return [];
        const payload = await res.json();
        return Array.isArray(payload.versions) ? payload.versions : [];
      } catch {
        return [];
      }
    },
    [listId, tenant?.id, session?.access_token]
  );

  const fetchDependencies = useCallback(async (): Promise<ListDependencyItem[]> => {
    if (!listId || !tenant?.id) return [];
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/dependencies`, {
        headers: getAuthHeaders(session?.access_token, tenant.id),
      });
      if (!res.ok) return [];
      const payload = await res.json();
      return Array.isArray(payload.dependencies) ? payload.dependencies : [];
    } catch {
      return [];
    }
  }, [listId, tenant?.id, session?.access_token]);

  const syncConnector = async (overrideConfig?: Partial<ListConnectorSyncConfig>) => {
    if (!listId || !tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/sync-connector`, {
        method: 'POST',
        headers: getAuthHeaders(session?.access_token, tenant.id),
        body: JSON.stringify(overrideConfig || {}),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Connector sync failed');
      }
      const payload = await res.json();
      toast.success(payload.message || 'List synced from connector');
      await fetchListAndItems(true);
      return payload;
    } catch (err: any) {
      toast.error(err.message || 'Connector sync failed');
      throw err;
    }
  };

  return {
    list,
    items,
    loading: itemsLoading || detailLoading,
    error,
    refetch: fetchListAndItems,
    restoreHistoricalItem,
    scheduleReplacement,
    fetchRowTimeline,
    fetchDependencies,
    syncConnector,
  };
};

export const useGlobalLists = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const cacheKey = `global_lists_${tenant?.id || 'default'}`;
  const [lists, setLists] = useState<GlobalList[]>(() => builderCache.get<GlobalList[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));

  const fetchLists = useCallback(
    async (force = false) => {
      if (!tenant?.id) return;
      if (force) {
        builderCache.delete(cacheKey);
        setLoading(true);
      }
      try {
        const res = await fetch(`${API_BASE_URL}/api/global-lists`, {
          headers: getAuthHeaders(session?.access_token, tenant.id),
        });

        if (res.ok) {
          const data = (await res.json()) as GlobalList[];
          setLists(data);
          builderCache.set(cacheKey, data);
          return;
        }

        const { data, error } = await supabase
          .from('global_lists')
          .select('*, global_list_items(count)')
          .eq('tenant_id', tenant.id)
          .order('name', { ascending: true });

        if (error) throw error;
        const next = (data || []).map((l: any) => ({
          ...l,
          item_count: l.global_list_items?.[0]?.count ?? l.item_count ?? 0,
        }));
        setLists(next);
        builderCache.set(cacheKey, next);
      } catch (err) {
        console.error('[useGlobalLists] Fetch error:', err);
      } finally {
        setLoading(false);
      }
    },
    [tenant?.id, session?.access_token, cacheKey]
  );

  useEffect(() => {
    fetchLists();
  }, [fetchLists]);

  const createListWithItems = async (
    name: string,
    description: string | undefined,
    columns: ListColumn[],
    itemsData: Record<string, any>[],
    config?: ListConfig,
    changeNote?: string
  ) => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists`, {
        method: 'POST',
        headers: getAuthHeaders(session?.access_token, tenant.id),
        body: JSON.stringify({ name, description, columns, config, items: itemsData, changeNote }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create list');
      }
      const newList = (await res.json()) as GlobalList;
      toast.success(`List "${name}" created with ${itemsData.length} ${itemsData.length === 1 ? 'row' : 'rows'}`);
      await fetchLists(true);
      return newList;
    } catch (err: any) {
      toast.error(err.message || 'Failed to create list');
      throw err;
    }
  };

  const saveFullList = async (
    listId: string,
    metadata: { name: string; description?: string; columns: ListColumn[]; config?: ListConfig },
    itemsData: any[],
    changeNote?: string
  ): Promise<{ list: GlobalList; items: GlobalListItem[] } | null> => {
    if (!tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${listId}/save`, {
        method: 'PUT',
        headers: getAuthHeaders(session?.access_token, tenant.id),
        body: JSON.stringify({
          name: metadata.name,
          description: metadata.description,
          columns: metadata.columns,
          config: metadata.config,
          items: itemsData,
          changeNote,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save list');
      }
      const saved = (await res.json()) as { list: GlobalList; items: GlobalListItem[] };
      const key = getScopedKey(tenant.id, listId);
      globalListDetailCache.set(key, saved.list);
      globalListItemsCache.set(key, { items: saved.items, timestamp: Date.now() });
      await fetchLists(true);
      return saved;
    } catch (err: any) {
      toast.error(err.message || 'Failed to save list');
      throw err;
    }
  };

  const duplicateList = async (id: string, name?: string) => {
    if (!tenant?.id) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${id}/duplicate`, {
        method: 'POST',
        headers: getAuthHeaders(session?.access_token, tenant.id),
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to duplicate list');
      }
      const copy = (await res.json()) as GlobalList;
      toast.success(`Duplicated as "${copy.name}"`);
      await fetchLists(true);
      return copy;
    } catch (err: any) {
      toast.error(err.message || 'Failed to duplicate list');
      throw err;
    }
  };

  const deleteList = async (id: string) => {
    if (!tenant?.id) return false;
    try {
      const target = lists.find((l) => l.id === id);
      if (target?.is_system) {
        toast.error('System lists are required by Aurora and cannot be deleted.');
        return false;
      }
      const res = await fetch(`${API_BASE_URL}/api/global-lists/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(session?.access_token, tenant.id),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete list');
      }
      const key = getScopedKey(tenant.id, id);
      globalListDetailCache.delete(key);
      globalListItemsCache.delete(key);
      await fetchLists(true);
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete list');
      throw err;
    }
  };

  const fetchListDependencies = useCallback(
    async (id: string): Promise<ListDependencyItem[]> => {
      if (!tenant?.id || !id || id === 'draft') return [];
      try {
        const res = await fetch(`${API_BASE_URL}/api/global-lists/${id}/dependencies`, {
          headers: getAuthHeaders(session?.access_token, tenant.id),
        });
        if (!res.ok) return [];
        const payload = await res.json();
        return Array.isArray(payload.dependencies) ? payload.dependencies : [];
      } catch {
        return [];
      }
    },
    [tenant?.id, session?.access_token]
  );

  return {
    lists,
    loading,
    refetch: fetchLists,
    createListWithItems,
    saveFullList,
    duplicateList,
    deleteList,
    fetchListDependencies,
  };
};
