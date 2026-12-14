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

async function resolveAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { data } = await supabase.auth.getSession();
    const token =
      data?.session?.access_token ||
      (import.meta as any).env?.VITE_DEV_TOKEN ||
      localStorage.getItem('aurora_token') ||
      '';
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let tenantId = localStorage.getItem('aurora_active_tenant_id') || '';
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
    options?: { environment?: LifecycleEnvironment; solutionId?: string }
  ): Promise<StudioLifecycleSummary> {
    const headers = await resolveAuthHeaders();
    const params = new URLSearchParams();
    if (options?.environment) params.set('environment', options.environment);
    if (options?.solutionId) params.set('solutionId', options.solutionId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/summary${qs}`,
      { headers }
    );
    return handleJsonResponse<StudioLifecycleSummary>(res);
  },

  async listVersions(
    studioType: StudioType,
    artifactId: string
  ): Promise<StudioArtifactVersionRecord[]> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/versions`,
      { headers }
    );
    return handleJsonResponse<StudioArtifactVersionRecord[]>(res);
  },

  async getVersion(
    studioType: StudioType,
    artifactId: string,
    versionId: string
  ): Promise<StudioArtifactVersionRecord> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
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
    }
  ): Promise<StudioArtifactVersionRecord> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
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
    }
  ): Promise<StudioPreflightReport> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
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
    }
  ): Promise<{ deployment: StudioDeploymentRecord; version: StudioArtifactVersionRecord }> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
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
    }
  ): Promise<{ deployment: StudioDeploymentRecord; version: StudioArtifactVersionRecord }> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
      `${API_BASE_URL}/api/studio-lifecycle/${encodeURIComponent(studioType)}/${encodeURIComponent(artifactId)}/rollback`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }
    );
    return handleJsonResponse(res);
  },

  async cancelScheduledDeployment(deploymentId: string): Promise<StudioDeploymentRecord> {
    const headers = await resolveAuthHeaders();
    const res = await fetch(
      `${API_BASE_URL}/api/studio-lifecycle/deployments/${encodeURIComponent(deploymentId)}`,
      {
        method: 'DELETE',
        headers,
      }
    );
    return handleJsonResponse<StudioDeploymentRecord>(res);
  },
};
