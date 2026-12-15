import { API_BASE_URL } from '../config';
import { supabase } from '../lib/supabase';
import {
  LifecycleEnvironment,
  StudioArtifactVersionRecord,
  StudioDeploymentRecord,
  StudioLifecycleSummary,
  StudioPreflightReport,
  StudioType,
} from '../types/studioLifecycle';

export interface LifecycleAuthContext {
  token?: string | null;
  tenantId?: string | null;
}

const REQUEST_TIMEOUT_MS = 20000;

async function getSupabaseTokenWithTimeout(timeoutMs = 2000): Promise<string> {
  try {
    const result = await Promise.race([
      supabase.auth.getSession(),
      new Promise<{ data: { session: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { session: null } }), timeoutMs)
      ),
    ]);
    return result?.data?.session?.access_token || '';
  } catch {
    return '';
  }
}

async function resolveAuthHeaders(auth?: LifecycleAuthContext): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    let token =
      auth?.token ||
      (import.meta as any).env?.VITE_DEV_TOKEN ||
      localStorage.getItem('aurora_token') ||
      '';

    if (!token) {
      const authRaw = localStorage.getItem('aurora_auth');
      if (authRaw) {
        const parsed = JSON.parse(authRaw);
        token = parsed?.access_token || parsed?.token || '';
      }
    }

    if (!token) {
      token = await getSupabaseTokenWithTimeout(2000);
    }

    if (token) headers['Authorization'] = `Bearer ${token}`;

    let tenantId =
      auth?.tenantId ||
      localStorage.getItem('aurora_tenant_id') ||
      localStorage.getItem('aurora_active_tenant_id') ||
      '';

    if (!tenantId) {
      const cacheRaw = localStorage.getItem('aurora_platform_cache');
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        tenantId = parsed?.tenant?.id || '';
      }
    }

    if (tenantId) headers['x-tenant-id'] = tenantId;
  } catch {
    // Ignore storage read errors
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export const studioLifecycleApi = {
  async getSummary(
    studioType: StudioType,
    artifactId: string,
    options?: { environment?: LifecycleEnvironment; solutionId?: string; auth?: LifecycleAuthContext }
  ): Promise<StudioLifecycleSummary> {
    const headers = await resolveAuthHeaders(options?.auth);
    const params = new URLSearchParams();
    if (options?.environment) params.set('environment', options.environment);
    if (options?.solutionId) params.set('solutionId', options.solutionId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/summary${qs}`,
      { headers }
    );
    return handleJsonResponse<StudioLifecycleSummary>(res);
  },

  async listVersions(
    studioType: StudioType,
    artifactId: string,
    auth?: LifecycleAuthContext
  ): Promise<StudioArtifactVersionRecord[]> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/versions`,
      { headers }
    );
    return handleJsonResponse<StudioArtifactVersionRecord[]>(res);
  },

  async getVersion(
    studioType: StudioType,
    artifactId: string,
    versionId: string,
    auth?: LifecycleAuthContext
  ): Promise<StudioArtifactVersionRecord> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/versions/${encodeURIComponent(versionId)}`,
      { headers }
    );
    return handleJsonResponse<StudioArtifactVersionRecord>(res);
  },

  async createVersion(
    studioType: StudioType,
    artifactId: string,
    body: {
      artifactName: string;
      payload: any;
      versionTag?: string;
      summary?: string;
      releaseNotes?: string;
      environment?: LifecycleEnvironment;
      solutionId?: string;
    },
    auth?: LifecycleAuthContext
  ): Promise<StudioArtifactVersionRecord> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/versions`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }
    );
    return handleJsonResponse<StudioArtifactVersionRecord>(res);
  },

  async runPreflight(
    studioType: StudioType,
    artifactId: string,
    body: {
      versionId?: string;
      payload?: any;
      environment?: LifecycleEnvironment;
      solutionId?: string;
    },
    auth?: LifecycleAuthContext
  ): Promise<StudioPreflightReport> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/preflight`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }
    );
    return handleJsonResponse<StudioPreflightReport>(res);
  },

  async deploy(
    studioType: StudioType,
    artifactId: string,
    body: {
      artifactName: string;
      versionId?: string;
      payload?: any;
      versionTag?: string;
      releaseNotes?: string;
      environment?: LifecycleEnvironment;
      mode?: 'IMMEDIATE' | 'SCHEDULED' | 'QUICK_PUBLISH' | 'ROLLBACK';
      scheduledFor?: string | null;
      solutionId?: string;
      bypassTestGates?: boolean;
    },
    auth?: LifecycleAuthContext
  ): Promise<{ deployment: StudioDeploymentRecord; version: StudioArtifactVersionRecord }> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/deploy`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }
    );
    return handleJsonResponse(res);
  },

  async rollback(
    studioType: StudioType,
    artifactId: string,
    body: {
      artifactName: string;
      versionId: string;
      releaseNotes?: string;
      environment?: LifecycleEnvironment;
    },
    auth?: LifecycleAuthContext
  ): Promise<{ deployment: StudioDeploymentRecord; version: StudioArtifactVersionRecord }> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/rollback`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }
    );
    return handleJsonResponse(res);
  },

  async cancelScheduledDeployment(
    deploymentId: string,
    auth?: LifecycleAuthContext
  ): Promise<StudioDeploymentRecord> {
    const headers = await resolveAuthHeaders(auth);
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/api/studio-lifecycle/deployments/${encodeURIComponent(deploymentId)}`,
      {
        method: 'DELETE',
        headers,
      }
    );
    return handleJsonResponse<StudioDeploymentRecord>(res);
  },
};
