import { API_BASE_URL } from '../config';
import { supabase } from '../lib/supabase';
import {
  KpiDefinition,
  KpiEvaluationResult,
  KpiFormatType,
  KpiFormatOptions,
  KpiEvaluationContext,
  KpiBatchEvaluateItem,
  KpiBatchEvaluateResponse,
  KpiEmbedErrorCode,
  KpiUsageReference,
  KpiBreakdownResponse,
  KpiVersionEntry,
  KpiScorecard,
  KpiLinkedAutomation
} from '../types/kpi';
import { builderCache } from '../utils/builderCache';

export interface ResolvedMetricPayload {
  definition?: KpiDefinition;
  result?: KpiEvaluationResult;
  error?: { code: KpiEmbedErrorCode; message: string };
}

interface PendingBatchRequest {
  item: KpiBatchEvaluateItem;
  resolve: (payload: ResolvedMetricPayload) => void;
}

const clientMetricCache = new Map<string, { payload: ResolvedMetricPayload; expiresAt: number }>();
const pendingBatchByTenant = new Map<string, { timer: ReturnType<typeof setTimeout> | null; requests: PendingBatchRequest[] }>();

function buildClientContextKey(context?: KpiEvaluationContext): string {
  if (!context) return 'global';
  return JSON.stringify({
    r: context.recordId || '',
    m: context.moduleId || '',
    u: context.userId || '',
    p: context.portalAccountId || '',
    l: context.linkFieldId || '',
    t: context.timeHorizonOverride || '',
    f: context.extraFilters || []
  });
}

export class KpiService {
  private static async getHeaders(tenantId: string): Promise<Record<string, string>> {
    const { data: sessData } = await supabase.auth.getSession();
    const token = sessData?.session?.access_token || localStorage.getItem('aurora_token') || '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-tenant-id': tenantId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }

  public static async getKpis(
    tenantId: string,
    options?: { workspaceId?: string; category?: string; status?: string }
  ): Promise<KpiDefinition[]> {
    const cacheKey = `kpis_${tenantId}_${options?.workspaceId || 'all'}_${options?.status || 'all'}`;
    const headers = await this.getHeaders(tenantId);

    let url = `${API_BASE_URL}/api/kpis`;
    const params = new URLSearchParams();
    if (options?.workspaceId) params.append('workspaceId', options.workspaceId);
    if (options?.category) params.append('category', options.category);
    if (options?.status) params.append('status', options.status);
    if (params.toString()) url += `?${params.toString()}`;

    try {
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error('Failed to fetch metrics');
      const data = await res.json();
      builderCache.set(cacheKey, data);
      return data;
    } catch (err) {
      console.warn('[KpiService] API fetch failed, falling back to cache:', err);
      const cached = builderCache.get<KpiDefinition[]>(cacheKey);
      if (cached) return cached;
      throw err;
    }
  }

  public static async getKpi(tenantId: string, id: string): Promise<KpiDefinition | null> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(id)}`, { headers });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.error('[KpiService] getKpi error:', err);
      return null;
    }
  }

  public static async saveKpi(tenantId: string, kpi: Partial<KpiDefinition>): Promise<KpiDefinition> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis`, {
      method: 'POST',
      headers,
      body: JSON.stringify(kpi)
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to save metric');
    }

    builderCache.invalidate(`kpis_${tenantId}_all_all`);
    builderCache.invalidate(`kpis_${tenantId}_all_ACTIVE`);
    if (kpi.workspaceId) builderCache.invalidate(`kpis_${tenantId}_${kpi.workspaceId}_all`);
    const saved: KpiDefinition = await res.json();
    this.invalidateMetricCache(tenantId, saved.id);
    return saved;
  }

  public static async deleteKpi(
    tenantId: string,
    id: string,
    force: boolean = false
  ): Promise<{ success: boolean; conflictUsages?: KpiUsageReference[]; error?: string }> {
    const headers = await this.getHeaders(tenantId);
    const url = force
      ? `${API_BASE_URL}/api/kpis/${encodeURIComponent(id)}?force=true`
      : `${API_BASE_URL}/api/kpis/${encodeURIComponent(id)}`;
    const res = await fetch(url, { method: 'DELETE', headers });

    if (res.status === 409) {
      const data = await res.json().catch(() => ({}));
      return { success: false, conflictUsages: data.usages || [], error: data.error || 'Metric is in use' };
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete metric');
    }
    builderCache.invalidate(`kpis_${tenantId}_all_all`);
    builderCache.invalidate(`kpis_${tenantId}_all_ACTIVE`);
    this.invalidateMetricCache(tenantId, id);
    return { success: true };
  }

  public static invalidateMetricCache(tenantId: string, kpiId?: string) {
    const prefix = kpiId ? `${tenantId}::${kpiId}::` : `${tenantId}::`;
    for (const key of clientMetricCache.keys()) {
      if (key.startsWith(prefix)) clientMetricCache.delete(key);
    }
  }

  public static async getUsages(tenantId: string, kpiId: string): Promise<KpiUsageReference[]> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/usages`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.usages) ? data.usages : [];
    } catch {
      return [];
    }
  }

  public static async getLinkedAutomations(tenantId: string, kpiId: string): Promise<KpiLinkedAutomation[]> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/automations`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  public static async getHistory(tenantId: string, kpiId: string): Promise<Array<{ date: string; value: number }>> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/history`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.history) ? data.history : [];
    } catch {
      return [];
    }
  }

  public static async recordSnapshot(tenantId: string, kpiId: string): Promise<boolean> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/snapshot`, {
        method: 'POST',
        headers
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public static async getBreakdown(
    tenantId: string,
    kpiId: string,
    dimensionFieldId: string,
    context?: KpiEvaluationContext
  ): Promise<KpiBreakdownResponse | null> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/breakdown`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ dimensionFieldId, context })
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  public static async getVersions(tenantId: string, kpiId: string): Promise<KpiVersionEntry[]> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/versions`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.versions) ? data.versions : [];
    } catch {
      return [];
    }
  }

  public static async rollbackVersion(tenantId: string, kpiId: string, version: number): Promise<KpiDefinition> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(kpiId)}/rollback`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ version })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to rollback metric version');
    }
    const updated: KpiDefinition = await res.json();
    this.invalidateMetricCache(tenantId, updated.id);
    return updated;
  }

  public static async checkThresholds(tenantId: string, cooldownMinutes: number = 0): Promise<{ checked: number; breachCount: number; breaches: any[] }> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/check-thresholds`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ cooldownMinutes })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Threshold check failed');
    }
    return await res.json();
  }

  // Scorecards
  public static async getScorecards(tenantId: string): Promise<KpiScorecard[]> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/kpis/scorecards`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  public static async saveScorecard(tenantId: string, scorecard: Partial<KpiScorecard>): Promise<KpiScorecard> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/scorecards`, {
      method: 'POST',
      headers,
      body: JSON.stringify(scorecard)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save scorecard');
    }
    return await res.json();
  }

  public static async deleteScorecard(tenantId: string, scorecardId: string): Promise<boolean> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/scorecards/${encodeURIComponent(scorecardId)}`, {
      method: 'DELETE',
      headers
    });
    return res.ok;
  }

  public static async scheduleScorecardDigest(
    tenantId: string,
    scorecardId: string,
    payload: { recipients: string; schedule: string }
  ): Promise<{ success: boolean; automationId: string; automationName: string; schedule: string }> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/scorecards/${encodeURIComponent(scorecardId)}/schedule-digest`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to schedule digest');
    }
    return await res.json();
  }

  // Cross-Aurora helper lookups (authenticated via Supabase session)
  public static async getPublishedSavedQueries(tenantId: string): Promise<Array<{ id: string; name: string; columnsConfig?: any[] }>> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/saved-queries?status=PUBLISHED`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  public static async getPermissionGroups(tenantId: string): Promise<Array<{ id: string; name: string }>> {
    const headers = await this.getHeaders(tenantId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/groups`, { headers });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data.map((g: any) => ({ id: g.id, name: g.name })) : [];
    } catch {
      return [];
    }
  }

  public static async getWorkspaceOwners(tenantId: string): Promise<Array<{ id: string; name: string; type: 'member' | 'team' }>> {
    const headers = await this.getHeaders(tenantId);
    try {
      const [membersRes, teamsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/members`, { headers }).catch((): Response | null => null),
        fetch(`${API_BASE_URL}/api/teams`, { headers }).catch((): Response | null => null)
      ]);
      const owners: Array<{ id: string; name: string; type: 'member' | 'team' }> = [];
      if (teamsRes?.ok) {
        const teams = await teamsRes.json().catch((): any[] => []);
        if (Array.isArray(teams)) {
          for (const t of teams) {
            if (t?.name) owners.push({ id: `team:${t.id}`, name: `${t.name} (Team)`, type: 'team' });
          }
        }
      }
      if (membersRes?.ok) {
        const members = await membersRes.json().catch((): any[] => []);
        if (Array.isArray(members)) {
          for (const m of members) {
            const label = m.name || m.displayName || m.email;
            if (label) owners.push({ id: `member:${m.userId || m.id}`, name: label, type: 'member' });
          }
        }
      }
      return owners;
    } catch {
      return [];
    }
  }

  public static async evaluateBatch(
    tenantId: string,
    items: KpiBatchEvaluateItem[]
  ): Promise<KpiBatchEvaluateResponse> {
    if (items.length === 0) return { definitions: {}, results: {}, errors: {} };
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/evaluate-batch`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ items })
    });
    if (!res.ok) {
      throw new Error('Batch metric evaluation failed');
    }
    return await res.json();
  }

  public static requestMetric(
    tenantId: string,
    kpiId: string,
    context?: KpiEvaluationContext,
    forceRefresh: boolean = false
  ): Promise<ResolvedMetricPayload> {
    const cacheKey = `${tenantId}::${kpiId}::${buildClientContextKey(context)}`;
    if (!forceRefresh) {
      const cached = clientMetricCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return Promise.resolve(cached.payload);
      }
    }

    return new Promise<ResolvedMetricPayload>((resolve) => {
      let bucket = pendingBatchByTenant.get(tenantId);
      if (!bucket) {
        bucket = { timer: null, requests: [] };
        pendingBatchByTenant.set(tenantId, bucket);
      }

      const reqKey = `${kpiId}__${buildClientContextKey(context)}`;
      bucket.requests.push({
        item: { key: reqKey, kpiId, context, forceRefresh },
        resolve
      });

      if (!bucket.timer) {
        bucket.timer = setTimeout(async () => {
          const current = pendingBatchByTenant.get(tenantId);
          pendingBatchByTenant.delete(tenantId);
          if (!current || current.requests.length === 0) return;

          const uniqueItems = new Map<string, KpiBatchEvaluateItem>();
          for (const req of current.requests) {
            const existing = uniqueItems.get(req.item.key);
            if (!existing || req.item.forceRefresh) {
              uniqueItems.set(req.item.key, req.item);
            }
          }

          try {
            const batchRes = await this.evaluateBatch(tenantId, Array.from(uniqueItems.values()));
            for (const req of current.requests) {
              const k = req.item.key;
              const definition = batchRes.definitions?.[k];
              const result = batchRes.results?.[k];
              const error = batchRes.errors?.[k];
              const payload: ResolvedMetricPayload = { definition, result, error };

              if (definition && result && !error) {
                const ttlMs = Math.max(5, definition.cacheTtlSeconds || 60) * 1000;
                const cKey = `${tenantId}::${req.item.kpiId}::${buildClientContextKey(req.item.context)}`;
                clientMetricCache.set(cKey, { payload, expiresAt: Date.now() + ttlMs });
              }

              req.resolve(payload);
            }
          } catch (err: any) {
            for (const req of current.requests) {
              req.resolve({
                error: { code: 'EVALUATION_ERROR', message: err?.message || 'Failed to evaluate metric' }
              });
            }
          }
        }, 16);
      }
    });
  }

  public static async evaluatePublicKpi(
    tenantId: string,
    slugOrId: string,
    portalAccountId?: string
  ): Promise<ResolvedMetricPayload> {
    try {
      const params = new URLSearchParams({ tenantId });
      if (portalAccountId) params.append('accountId', portalAccountId);
      const res = await fetch(`${API_BASE_URL}/api/kpis/public/${encodeURIComponent(slugOrId)}?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { error: { code: (data.code || 'EVALUATION_ERROR') as KpiEmbedErrorCode, message: data.error || 'Unavailable' } };
      }
      return { definition: data.definition, result: data.result };
    } catch (err: any) {
      return { error: { code: 'EVALUATION_ERROR', message: err?.message || 'Network error' } };
    }
  }

  public static async evaluateKpi(
    tenantId: string,
    id: string,
    forceRefresh: boolean = false,
    context?: KpiEvaluationContext
  ): Promise<KpiEvaluationResult> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/${encodeURIComponent(id)}/evaluate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ forceRefresh, context })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Metric evaluation failed');
    }
    return await res.json();
  }

  public static async evaluateDraftKpi(
    tenantId: string,
    draftKpi: Partial<KpiDefinition>,
    context?: KpiEvaluationContext
  ): Promise<KpiEvaluationResult> {
    const headers = await this.getHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/kpis/evaluate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...draftKpi, context })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Draft evaluation failed');
    }
    return await res.json();
  }

  public static formatValue(value: number, format: KpiFormatType = 'number', options?: KpiFormatOptions): string {
    if (isNaN(value) || value === null || value === undefined) return '0';

    const precision = options?.decimalPrecision ?? (Number.isInteger(value) ? 0 : 2);
    const prefix = options?.prefix || '';
    const suffix = options?.suffix || '';
    const currencyCode = options?.currencyCode || 'USD';
    const isCompact = options?.compactNotation || false;

    let formattedNum = '';

    if (isCompact && Math.abs(value) >= 1000) {
      if (Math.abs(value) >= 1_000_000) {
        formattedNum = (value / 1_000_000).toFixed(1) + 'M';
      } else {
        formattedNum = (value / 1_000).toFixed(1) + 'K';
      }
    } else if (options?.useGrouping !== false) {
      formattedNum = value.toLocaleString('en-US', {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision
      });
    } else {
      formattedNum = value.toFixed(precision);
    }

    switch (format) {
      case 'currency': {
        const symbol = currencyCode === 'AUD' ? 'A$' : currencyCode === 'EUR' ? '€' : currencyCode === 'GBP' ? '£' : '$';
        return `${prefix}${symbol}${formattedNum}${suffix}`;
      }
      case 'percentage':
        return `${prefix}${formattedNum}%${suffix}`;
      case 'duration':
        if (value < 60) return `${Math.round(value)}s`;
        if (value < 3600) return `${Math.round(value / 60)}m`;
        return `${(value / 3600).toFixed(1)}h`;
      case 'bytes':
        if (value < 1024) return `${value} B`;
        if (value < 1048576) return `${(value / 1024).toFixed(1)} KB`;
        return `${(value / 1048576).toFixed(1)} MB`;
      default:
        return `${prefix}${formattedNum}${suffix}`;
    }
  }
}
