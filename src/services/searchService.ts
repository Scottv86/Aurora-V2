import { API_BASE_URL } from '../config';
import {
  SavedSearchEntity,
  SearchExecutionPayload,
  SearchExecutionResult,
  SearchDependencyResponse,
  SearchPresetEntity,
  SearchAlertSubscription,
} from '../types/searchBuilder';

const buildHeaders = (tenantId: string, token?: string, isJson = false): Record<string, string> => {
  const headers: Record<string, string> = {
    'x-tenant-id': tenantId,
  };
  if (isJson) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
};

export const fetchSavedSearches = async (
  tenantId: string,
  token?: string,
  options?: { includeDrafts?: boolean }
): Promise<SavedSearchEntity[]> => {
  if (!tenantId) return [];
  const params = new URLSearchParams();
  if (options?.includeDrafts) params.set('includeDrafts', 'true');
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${API_BASE_URL}/api/searches${qs}`, {
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load searches');
  }
  return res.json();
};

export const fetchSavedSearch = async (
  id: string,
  tenantId: string,
  token?: string
): Promise<SavedSearchEntity> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(id)}`, {
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load search');
  }
  return res.json();
};

export const fetchSearchDependencies = async (
  id: string,
  tenantId: string,
  token?: string
): Promise<SearchDependencyResponse> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(id)}/dependencies`, {
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) {
    return { searchId: id, searchName: '', count: 0, dependencies: [] };
  }
  return res.json();
};

export const saveSavedSearch = async (
  search: Partial<SavedSearchEntity>,
  tenantId: string,
  token?: string
): Promise<SavedSearchEntity> => {
  const res = await fetch(`${API_BASE_URL}/api/searches`, {
    method: 'POST',
    headers: buildHeaders(tenantId, token, true),
    body: JSON.stringify(search),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to save search');
  }
  return res.json();
};

export const deleteSavedSearch = async (
  id: string,
  tenantId: string,
  token?: string
): Promise<boolean> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to delete search');
  }
  return true;
};

export const executeSearch = async (
  payload: SearchExecutionPayload,
  tenantId: string,
  token?: string
): Promise<SearchExecutionResult> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/execute`, {
    method: 'POST',
    headers: buildHeaders(tenantId, token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to run search');
  }
  return res.json();
};

export const compileSearchSql = async (
  payload: any,
  tenantId: string,
  token?: string
): Promise<string> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/compile`, {
    method: 'POST',
    headers: buildHeaders(tenantId, token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) return '';
  const data = await res.json();
  return data.sql || '';
};

// --- Server-Persisted Personal & Team Presets ---
export const fetchSearchPresets = async (
  searchId: string,
  tenantId: string,
  token?: string
): Promise<SearchPresetEntity[]> => {
  if (!searchId || !tenantId) return [];
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/presets`, {
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) return [];
  return res.json();
};

export const createSearchPreset = async (
  searchId: string,
  payload: { name: string; parameters: Record<string, any>; keyword?: string; isShared?: boolean },
  tenantId: string,
  token?: string
): Promise<SearchPresetEntity> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/presets`, {
    method: 'POST',
    headers: buildHeaders(tenantId, token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to save preset');
  }
  return res.json();
};

export const deleteSearchPreset = async (
  searchId: string,
  presetId: string,
  tenantId: string,
  token?: string
): Promise<boolean> => {
  const res = await fetch(
    `${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/presets/${encodeURIComponent(presetId)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(tenantId, token),
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to delete preset');
  }
  return true;
};

// --- Saved Search Subscriptions & Alerts ---
export const fetchSearchAlerts = async (
  searchId: string,
  tenantId: string,
  token?: string
): Promise<SearchAlertSubscription[]> => {
  if (!searchId || !tenantId) return [];
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/alerts`, {
    headers: buildHeaders(tenantId, token),
  });
  if (!res.ok) return [];
  return res.json();
};

export const saveSearchAlert = async (
  searchId: string,
  payload: Partial<SearchAlertSubscription>,
  tenantId: string,
  token?: string
): Promise<SearchAlertSubscription> => {
  const res = await fetch(`${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/alerts`, {
    method: 'POST',
    headers: buildHeaders(tenantId, token, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to save alert subscription');
  }
  return res.json();
};

export const testSearchAlert = async (
  searchId: string,
  alertId: string,
  tenantId: string,
  token?: string
): Promise<{ matchCount: number; triggeredAt: string; message: string }> => {
  const res = await fetch(
    `${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/alerts/${encodeURIComponent(alertId)}/test`,
    {
      method: 'POST',
      headers: buildHeaders(tenantId, token, true),
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to test alert');
  }
  return res.json();
};

export const deleteSearchAlert = async (
  searchId: string,
  alertId: string,
  tenantId: string,
  token?: string
): Promise<boolean> => {
  const res = await fetch(
    `${API_BASE_URL}/api/searches/${encodeURIComponent(searchId)}/alerts/${encodeURIComponent(alertId)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(tenantId, token),
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to delete alert');
  }
  return true;
};
