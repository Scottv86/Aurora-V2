import { API_BASE_URL } from '../config';
import type {
  TestAuthProfile,
  TestAuthType,
  TestCase,
  TestCaseMode,
  TestPriority,
  TestRecording,
  TestRun,
  TestStep,
  TestSuite,
  TestTargetType,
  TestingOverviewSummary,
} from '../types/testing';

function buildHeaders(token: string, tenantId: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': tenantId,
    'Content-Type': 'application/json',
  };
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const testingApi = {
  async getSummary(token: string, tenantId: string, environment?: string): Promise<TestingOverviewSummary> {
    const qs = environment ? `?environment=${encodeURIComponent(environment)}` : '';
    const res = await fetch(`${API_BASE_URL}/api/testing/summary${qs}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestingOverviewSummary>(res);
  },

  async listSuites(
    token: string,
    tenantId: string,
    filters?: { environment?: string; targetType?: string; solutionId?: string; status?: string }
  ): Promise<TestSuite[]> {
    const params = new URLSearchParams();
    if (filters?.environment) params.set('environment', filters.environment);
    if (filters?.targetType) params.set('targetType', filters.targetType);
    if (filters?.solutionId) params.set('solutionId', filters.solutionId);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/api/testing/suites${qs}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestSuite[]>(res);
  },

  async getSuite(token: string, tenantId: string, suiteId: string): Promise<TestSuite & { runs?: TestRun[] }> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestSuite & { runs?: TestRun[] }>(res);
  },

  async createSuite(
    token: string,
    tenantId: string,
    payload: {
      name: string;
      description?: string;
      category?: string;
      environment?: string;
      targetType?: TestTargetType;
      baseUrl?: string;
      solutionId?: string;
      linkedModuleId?: string;
      authProfileId?: string;
      scheduleCron?: string;
      isDeployGate?: boolean;
      prodSafe?: boolean;
      tags?: string[];
    }
  ): Promise<TestSuite> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestSuite>(res);
  },

  async updateSuite(
    token: string,
    tenantId: string,
    suiteId: string,
    payload: Partial<TestSuite>
  ): Promise<TestSuite> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}`, {
      method: 'PATCH',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestSuite>(res);
  },

  async getSuiteImpact(
    token: string,
    tenantId: string,
    suiteId: string
  ): Promise<{
    suiteId: string;
    name: string;
    isDeployGate: boolean;
    linkedSolutionName: string | null;
    testCaseCount: number;
    runCount: number;
    pinnedRecordings: number;
    warnings: string[];
  }> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}/impact`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson(res);
  },

  async deleteSuite(token: string, tenantId: string, suiteId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}`, {
      method: 'DELETE',
      headers: buildHeaders(token, tenantId),
    });
    await handleJson(res);
  },

  async createCase(
    token: string,
    tenantId: string,
    suiteId: string,
    payload: {
      title: string;
      description?: string;
      mode?: TestCaseMode;
      priority?: TestPriority;
      preconditions?: string;
      steps?: TestStep[];
      tags?: string[];
    }
  ): Promise<TestCase> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}/cases`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestCase>(res);
  },

  async updateCase(
    token: string,
    tenantId: string,
    caseId: string,
    payload: Partial<TestCase>
  ): Promise<TestCase> {
    const res = await fetch(`${API_BASE_URL}/api/testing/cases/${encodeURIComponent(caseId)}`, {
      method: 'PATCH',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestCase>(res);
  },

  async duplicateCase(token: string, tenantId: string, suiteId: string, caseId: string): Promise<TestCase> {
    const res = await fetch(
      `${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}/cases/${encodeURIComponent(caseId)}/duplicate`,
      {
        method: 'POST',
        headers: buildHeaders(token, tenantId),
      }
    );
    return handleJson<TestCase>(res);
  },

  async deleteCase(token: string, tenantId: string, caseId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/testing/cases/${encodeURIComponent(caseId)}`, {
      method: 'DELETE',
      headers: buildHeaders(token, tenantId),
    });
    await handleJson(res);
  },

  async triggerRun(
    token: string,
    tenantId: string,
    suiteId: string,
    payload?: { environment?: string; triggerSource?: string; testCaseIds?: string[] }
  ): Promise<TestRun> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}/runs`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload || {}),
    });
    return handleJson<TestRun>(res);
  },

  async listRuns(token: string, tenantId: string, suiteId?: string): Promise<TestRun[]> {
    const qs = suiteId ? `?suiteId=${encodeURIComponent(suiteId)}` : '';
    const res = await fetch(`${API_BASE_URL}/api/testing/runs${qs}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestRun[]>(res);
  },

  async getRun(token: string, tenantId: string, runId: string): Promise<TestRun> {
    const res = await fetch(`${API_BASE_URL}/api/testing/runs/${encodeURIComponent(runId)}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestRun>(res);
  },

  async signOffRun(
    token: string,
    tenantId: string,
    runId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ): Promise<TestRun> {
    const res = await fetch(`${API_BASE_URL}/api/testing/runs/${encodeURIComponent(runId)}/signoff`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify({ decision, notes }),
    });
    return handleJson<TestRun>(res);
  },

  async listAuthProfiles(token: string, tenantId: string): Promise<TestAuthProfile[]> {
    const res = await fetch(`${API_BASE_URL}/api/testing/auth-profiles`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestAuthProfile[]>(res);
  },

  async createAuthProfile(
    token: string,
    tenantId: string,
    payload: {
      name: string;
      description?: string;
      targetType: TestTargetType;
      authType: TestAuthType;
      secretPayload: Record<string, any> | string;
    }
  ): Promise<TestAuthProfile> {
    const res = await fetch(`${API_BASE_URL}/api/testing/auth-profiles`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestAuthProfile>(res);
  },

  async getAuthProfileImpact(
    token: string,
    tenantId: string,
    profileId: string
  ): Promise<{
    profileId: string;
    linkedSuiteCount: number;
    linkedSuites: Array<{ id: string; name: string; isDeployGate: boolean }>;
    warnings: string[];
  }> {
    const res = await fetch(`${API_BASE_URL}/api/testing/auth-profiles/${encodeURIComponent(profileId)}/impact`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson(res);
  },

  async deleteAuthProfile(token: string, tenantId: string, profileId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/testing/auth-profiles/${encodeURIComponent(profileId)}`, {
      method: 'DELETE',
      headers: buildHeaders(token, tenantId),
    });
    await handleJson(res);
  },

  async listRecordings(token: string, tenantId: string): Promise<TestRecording[]> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson<TestRecording[]>(res);
  },

  async createRecording(
    token: string,
    tenantId: string,
    payload: {
      title: string;
      testCaseId?: string;
      runId?: string;
      targetType?: TestTargetType;
      targetUrl?: string;
      durationMs?: number;
      stepTimestamps?: Array<{ stepIndex: number; label: string; offsetMs: number }>;
      viewport?: { width: number; height: number };
      pinnedForCompliance?: boolean;
    }
  ): Promise<TestRecording> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestRecording>(res);
  },

  async uploadRecordingMedia(
    token: string,
    tenantId: string,
    recordingId: string,
    blob: Blob
  ): Promise<TestRecording> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings/${encodeURIComponent(recordingId)}/media`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-tenant-id': tenantId,
        'Content-Type': blob.type || 'video/webm',
      },
      body: blob,
    });
    return handleJson<TestRecording>(res);
  },

  async fetchRecordingBlobUrl(token: string, tenantId: string, recordingId: string): Promise<string> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings/${encodeURIComponent(recordingId)}/media`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-tenant-id': tenantId,
      },
    });
    if (!res.ok) throw new Error('Failed to load recording media');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async updateRecording(
    token: string,
    tenantId: string,
    recordingId: string,
    payload: { pinnedForCompliance?: boolean; title?: string }
  ): Promise<TestRecording> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings/${encodeURIComponent(recordingId)}`, {
      method: 'PATCH',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestRecording>(res);
  },

  async deleteRecording(token: string, tenantId: string, recordingId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/testing/recordings/${encodeURIComponent(recordingId)}`, {
      method: 'DELETE',
      headers: buildHeaders(token, tenantId),
    });
    await handleJson(res);
  },

  async updateStepResult(
    token: string,
    tenantId: string,
    runId: string,
    stepResultId: string,
    payload: {
      status?: string;
      actualResult?: string;
      errorMessage?: string;
      videoOffsetMs?: number;
      linkedDefectRecordId?: string;
    }
  ): Promise<{ stepResult: any; run: TestRun }> {
    const res = await fetch(
      `${API_BASE_URL}/api/testing/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepResultId)}`,
      {
        method: 'PATCH',
        headers: buildHeaders(token, tenantId),
        body: JSON.stringify(payload),
      }
    );
    return handleJson(res);
  },

  async logDefectFromStep(
    token: string,
    tenantId: string,
    runId: string,
    stepResultId: string,
    payload: { moduleId: string; title?: string; notes?: string }
  ): Promise<{
    record: { id: string; moduleId: string; moduleName: string; title: string };
    stepResult: any;
  }> {
    const res = await fetch(
      `${API_BASE_URL}/api/testing/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepResultId)}/log-defect`,
      {
        method: 'POST',
        headers: buildHeaders(token, tenantId),
        body: JSON.stringify(payload),
      }
    );
    return handleJson(res);
  },

  async listConnectors(
    token: string,
    tenantId: string
  ): Promise<Array<{ id: string; name: string; provider: string; category?: string | null }>> {
    const res = await fetch(`${API_BASE_URL}/api/testing/connectors`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson(res);
  },

  async listSolutions(
    token: string,
    tenantId: string
  ): Promise<Array<{ id: string; name: string; category: string; status: string; artifactCount: number }>> {
    const res = await fetch(`${API_BASE_URL}/api/testing/solutions`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson(res);
  },

  async scaffoldFromSolution(
    token: string,
    tenantId: string,
    solutionId: string,
    environment?: string
  ): Promise<TestSuite> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/scaffold-from-solution`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify({ solutionId, environment }),
    });
    return handleJson<TestSuite>(res);
  },

  async saveInAppReplayRun(
    token: string,
    tenantId: string,
    suiteId: string,
    payload: {
      environment?: string;
      durationMs: number;
      outcomes: Array<{
        testCaseId: string;
        stepIndex: number;
        stepTitle: string;
        action: string;
        status: 'PASSED' | 'FAILED' | 'SKIPPED';
        expectedResult?: string;
        actualResult?: string;
        errorMessage?: string;
        durationMs: number;
      }>;
    }
  ): Promise<TestRun> {
    const res = await fetch(`${API_BASE_URL}/api/testing/suites/${encodeURIComponent(suiteId)}/runs/in-app`, {
      method: 'POST',
      headers: buildHeaders(token, tenantId),
      body: JSON.stringify(payload),
    });
    return handleJson<TestRun>(res);
  },

  async getDeployGates(
    token: string,
    tenantId: string,
    solutionId: string
  ): Promise<{
    solutionId: string;
    passed: boolean;
    totalGates: number;
    blockingSuites: Array<{ suiteId: string; name: string; latestStatus: string; lastRunAt: string | null }>;
  }> {
    const res = await fetch(`${API_BASE_URL}/api/testing/deploy-gates/${encodeURIComponent(solutionId)}`, {
      headers: buildHeaders(token, tenantId),
    });
    return handleJson(res);
  },
};
