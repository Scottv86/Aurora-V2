import { API_BASE_URL } from '../config';
import { supabase } from './supabase';

export interface GlobalListLookupOptions {
  token?: string | null;
  tenantId?: string | null;
}

function getEffectiveAuth(options?: GlobalListLookupOptions) {
  const token =
    (import.meta as any).env?.VITE_DEV_TOKEN ||
    options?.token ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_token') : null) ||
    '';
  const tenantId =
    options?.tenantId ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('aurora_tenant_id') : null) ||
    '';
  return { token: token && token !== 'undefined' ? token : '', tenantId };
}

/**
 * Fetches active rows for a Global List by name (case-insensitive),
 * keyed by both column name and column ID for VLOOKUP evaluation.
 * Uses the authenticated tenant-scoped API endpoint first to avoid RLS failures.
 */
export async function fetchGlobalListRowsByName(
  listName: string,
  options?: GlobalListLookupOptions
): Promise<Record<string, any>[]> {
  const trimmedName = (listName || '').trim();
  if (!trimmedName) return [];

  const { token, tenantId } = getEffectiveAuth(options);

  if (token && tenantId) {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/global-lists/lookup?name=${encodeURIComponent(trimmedName)}`,
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-tenant-id': tenantId,
          },
        }
      );

      if (res.ok) {
        const payload = await res.json();
        if (Array.isArray(payload.rows)) {
          return payload.rows;
        }
        const columns = payload.list?.columns || [];
        const idToName: Record<string, string> = {};
        columns.forEach((c: any) => {
          if (c?.id && c?.name) idToName[c.id] = c.name;
        });
        return (payload.items || []).map((i: any) => {
          const row: Record<string, any> = {};
          const itemData = i.data || {};
          Object.entries(itemData).forEach(([id, val]) => {
            row[id] = val;
            if (idToName[id]) row[idToName[id]] = val;
          });
          return row;
        });
      }
      if (res.status === 404) {
        return [];
      }
    } catch (err) {
      console.warn(`[GlobalListLookup] API lookup failed for "${trimmedName}", trying fallback:`, err);
    }
  }

  // Fallback for unauthenticated contexts (e.g. public portal)
  try {
    let listQuery = supabase
      .from('global_lists')
      .select('id, columns')
      .ilike('name', trimmedName);
    if (tenantId) {
      listQuery = listQuery.eq('tenant_id', tenantId);
    }
    const { data: lists } = await listQuery;

    if (lists && lists.length > 0) {
      let itemQuery = supabase
        .from('global_list_items')
        .select('data')
        .eq('list_id', lists[0].id)
        .eq('is_active', true);
      if (tenantId) {
        itemQuery = itemQuery.eq('tenant_id', tenantId);
      }
      const { data: items } = await itemQuery;
      if (items) {
        const columns = lists[0].columns || [];
        const idToName: Record<string, string> = {};
        columns.forEach((c: any) => {
          if (c?.id && c?.name) idToName[c.id] = c.name;
        });
        return items.map((i: any) => {
          const row: Record<string, any> = {};
          const itemData = i.data || {};
          Object.entries(itemData).forEach(([id, val]) => {
            row[id] = val;
            if (idToName[id]) row[idToName[id]] = val;
          });
          return row;
        });
      }
    }
  } catch (err) {
    console.error(`[GlobalListLookup] Fallback lookup failed for "${trimmedName}":`, err);
  }

  return [];
}

/**
 * Fetches the directory of Global Lists for the active tenant.
 */
export async function fetchGlobalListsDirectory(
  options?: GlobalListLookupOptions
): Promise<any[]> {
  const { token, tenantId } = getEffectiveAuth(options);

  if (token && tenantId) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/global-lists`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'x-tenant-id': tenantId,
        },
      });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn('[GlobalListLookup] API directory fetch failed, trying fallback:', err);
    }
  }

  try {
    let query = supabase.from('global_lists').select('*').order('name');
    if (tenantId) query = query.eq('tenant_id', tenantId);
    const { data } = await query;
    return data || [];
  } catch (err) {
    console.error('[GlobalListLookup] Fallback directory fetch failed:', err);
    return [];
  }
}
