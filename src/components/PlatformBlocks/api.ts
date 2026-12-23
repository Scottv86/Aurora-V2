import { API_BASE_URL } from '../../config';
import { supabase } from '../../lib/supabase';

export async function getPlatformAuthHeaders(
  tenantId: string,
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const { data: sessData } = await supabase.auth.getSession();
  const token = sessData?.session?.access_token || localStorage.getItem('aurora_token') || '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tenant-id': tenantId || 'default-tenant',
    ...(extra || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function platformApiFetch<T = any>(
  tenantId: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const headers = await getPlatformAuthHeaders(
    tenantId,
    (init?.headers as Record<string, string>) || undefined
  );
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const errMsg = json?.error || json?.message || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return json as T;
}

/**
 * Interpolate `{{field_id}}` or `{{record.field_id}}` tokens against live recordData.
 */
export function interpolateRecordTokens(
  template: string,
  recordData?: Record<string, any>,
  recordId?: string
): string {
  if (!template) return '';
  const data = recordData || {};
  return template.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_, rawKey: string) => {
    const key = rawKey.trim();
    if (key === 'recordId' || key === 'record.id' || key === 'id') {
      return recordId || String(data.id || '');
    }
    const cleanKey = key.startsWith('record.') ? key.slice(7) : key;
    const val = data[cleanKey] ?? data[key];
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });
}
