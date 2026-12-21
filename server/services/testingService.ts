import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { decryptSecret, encryptSecret } from '../lib/crypto';
import { validateSafeUrl } from '../lib/ssrfGuard';

export interface RunnerExecutionContext {
  tenantId: string;
  runId: string;
  suite: any;
  testCases: any[];
  db: PrismaClient;
}

export interface TestRunnerAdapter {
  readonly mode: 'LOCAL' | 'REMOTE' | 'IN_APP' | 'MANUAL';
  executeRun(ctx: RunnerExecutionContext): Promise<void>;
}

/**
 * Masks any {{secret.*}} tokens or sensitive values before persisting logs/results.
 */
export function maskSensitiveText(input?: string | null, secretValues: string[] = []): string | null {
  if (!input) return input ?? null;
  let masked = input.replace(/\{\{\s*secret\.[^}]+\s*\}\}/gi, '••••••••');
  for (const secret of secretValues) {
    if (secret && secret.length >= 4) {
      masked = masked.split(secret).join('••••••••');
    }
  }
  return masked;
}

function interpolateTemplate(
  raw: string | undefined | null,
  datasetRow: Record<string, any> = {},
  secrets: Record<string, string> = {}
): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\{\{\s*dataset\.([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
      const v = datasetRow?.[key];
      return v !== undefined && v !== null ? String(v) : '';
    })
    .replace(/\{\{\s*secret\.([a-zA-Z0-9_]+)\s*\}\}/gi, (_m, key) => {
      const v = secrets?.[key] ?? secrets?.default ?? '';
      return v !== undefined && v !== null ? String(v) : '';
    });
}

async function resolveSuiteAuthSecrets(
  db: PrismaClient,
  tenantId: string,
  authProfileId?: string | null
): Promise<{
  authType?: string;
  headers: Record<string, string>;
  secretsMap: Record<string, string>;
  secretValues: string[];
}> {
  const headers: Record<string, string> = {};
  const secretsMap: Record<string, string> = {};
  const secretValues: string[] = [];

  if (!authProfileId) return { headers, secretsMap, secretValues };

  const profile = await db.testAuthProfile.findFirst({
    where: { id: authProfileId, tenantId },
  });
  if (!profile?.encryptedPayload) return { headers, secretsMap, secretValues };

  try {
    const raw = decryptSecret(profile.encryptedPayload);
    if (raw) secretValues.push(raw);
    let parsed: any = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v) {
          secretsMap[k] = v;
          secretValues.push(v);
        }
      }
      if (profile.authType === 'BEARER' && (parsed.token || parsed.bearer)) {
        const tok = String(parsed.token || parsed.bearer);
        headers['Authorization'] = `Bearer ${tok}`;
        secretsMap.token = tok;
      } else if (profile.authType === 'BASIC' && parsed.username) {
        const encoded = Buffer.from(`${parsed.username}:${parsed.password || ''}`).toString('base64');
        headers['Authorization'] = `Basic ${encoded}`;
      } else if (profile.authType === 'CUSTOM_HEADERS') {
        const map = parsed.headers && typeof parsed.headers === 'object' ? parsed.headers : parsed;
        for (const [hk, hv] of Object.entries(map)) {
          if (typeof hv === 'string') headers[hk] = hv;
        }
      } else if (profile.authType === 'COOKIES' && parsed.cookie) {
        headers['Cookie'] = String(parsed.cookie);
      }
    } else if (raw) {
      secretsMap.default = raw;
      secretsMap.token = raw;
      secretsMap.password = raw;
      if (profile.authType === 'BEARER') {
        headers['Authorization'] = `Bearer ${raw.trim()}`;
      } else if (profile.authType === 'COOKIES') {
        headers['Cookie'] = raw.trim();
      }
    }

    return { authType: profile.authType, headers, secretsMap, secretValues };
  } catch {
    return { headers, secretsMap, secretValues };
  }
}

async function executeApiRequestStep(
  db: PrismaClient,
  tenantId: string,
  step: any,
  suite: any,
  datasetRow: Record<string, any>,
  auth: { headers: Record<string, string>; secretsMap: Record<string, string>; secretValues: string[] }
): Promise<{ status: 'PASSED' | 'FAILED'; actualResult: string | null; errorMessage: string | null }> {
  // If a vaulted Nexus Connector is selected, execute through connectorExecutionService
  if (step.connectorId) {
    try {
      const { executeConnectorRequest } = await import('./connectorExecutionService');
      const rawVal = interpolateTemplate(step.value, datasetRow, auth.secretsMap).trim();
      let payload: Record<string, any> = {};
      if (rawVal) {
        try {
          const parsed = JSON.parse(rawVal);
          payload = parsed && typeof parsed === 'object' ? parsed : { input: rawVal };
        } catch {
          payload = { input: rawVal };
        }
      }
      const connRes = await executeConnectorRequest({
        db,
        tenantId,
        connectorId: String(step.connectorId),
        actionId: step.connectorActionId || undefined,
        payload,
        source: 'test_studio',
      });
      const serialized = typeof connRes.data === 'string' ? connRes.data : JSON.stringify(connRes.data ?? {});
      const expected = interpolateTemplate(step.expected, datasetRow, auth.secretsMap).trim();
      if (!connRes.ok) {
        return {
          status: 'FAILED',
          actualResult: `Connector HTTP ${connRes.status || 'ERR'}`,
          errorMessage: connRes.error || `Connector call failed (${connRes.status || 'error'})`,
        };
      }
      if (expected && !serialized.toLowerCase().includes(expected.toLowerCase())) {
        return {
          status: 'FAILED',
          actualResult: `Connector HTTP ${connRes.status || 200} (${serialized.slice(0, 120)})`,
          errorMessage: `Expected connector response to contain "${expected}", but it did not.`,
        };
      }
      return {
        status: 'PASSED',
        actualResult: `Connector HTTP ${connRes.status || 200}${expected ? ` (matched "${expected}")` : ''}`,
        errorMessage: null,
      };
    } catch (err: any) {
      return {
        status: 'FAILED',
        actualResult: null,
        errorMessage: err?.message || 'Nexus Connector execution failed.',
      };
    }
  }

  const rawUrl = interpolateTemplate(step.url, datasetRow, auth.secretsMap).trim();
  const resolvedUrl =
    rawUrl && /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : suite.targetType === 'EXTERNAL_URL' && suite.baseUrl
        ? `${String(suite.baseUrl).replace(/\/+$/, '')}/${rawUrl.replace(/^\/+/, '')}`
        : rawUrl;

  if (!resolvedUrl || !/^https?:\/\//i.test(resolvedUrl)) {
    return {
      status: 'FAILED',
      actualResult: null,
      errorMessage: 'API_REQUEST requires a full https:// URL (or a suite Base URL).',
    };
  }

  await validateSafeUrl(resolvedUrl);

  let method = 'GET';
  let body: string | undefined;
  const reqHeaders: Record<string, string> = { ...auth.headers };
  const rawVal = interpolateTemplate(step.value, datasetRow, auth.secretsMap).trim();
  if (rawVal) {
    try {
      const parsed = JSON.parse(rawVal);
      if (parsed && typeof parsed === 'object' && (parsed.method || parsed.body || parsed.headers)) {
        if (parsed.method) method = String(parsed.method).toUpperCase();
        if (parsed.headers && typeof parsed.headers === 'object') {
          Object.assign(reqHeaders, parsed.headers);
        }
        if (parsed.body !== undefined) {
          body = typeof parsed.body === 'string' ? parsed.body : JSON.stringify(parsed.body);
          if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
        }
      } else {
        method = 'POST';
        body = rawVal;
        if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
      }
    } catch {
      method = 'POST';
      body = rawVal;
      if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'text/plain';
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(30000, Math.max(1000, Number(step.timeoutMs) || 10000)));
  try {
    const response = await fetch(resolvedUrl, {
      method,
      headers: reqHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
      signal: controller.signal,
    });
    const text = await response.text().catch(() => '');
    const expected = interpolateTemplate(step.expected, datasetRow, auth.secretsMap).trim();

    if (!response.ok && (!expected || !expected.includes(String(response.status)))) {
      return {
        status: 'FAILED',
        actualResult: `HTTP ${response.status} ${response.statusText}`,
        errorMessage: `API request returned HTTP ${response.status}: ${text.slice(0, 240)}`,
      };
    }

    if (expected && !String(response.status).includes(expected) && !text.toLowerCase().includes(expected.toLowerCase())) {
      return {
        status: 'FAILED',
        actualResult: `HTTP ${response.status} (${text.slice(0, 120)})`,
        errorMessage: `Expected response to contain "${expected}", but it did not.`,
      };
    }

    return {
      status: 'PASSED',
      actualResult: `HTTP ${response.status} ${response.statusText}${expected ? ` (matched "${expected}")` : ''}`,
      errorMessage: null,
    };
  } catch (err: any) {
    return {
      status: 'FAILED',
      actualResult: null,
      errorMessage: err?.name === 'AbortError' ? 'API request timed out.' : err?.message || 'API request failed.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function executeAssertRecordStep(
  db: PrismaClient,
  tenantId: string,
  suite: any,
  step: any,
  datasetRow: Record<string, any>,
  secretsMap: Record<string, string>
): Promise<{ status: 'PASSED' | 'FAILED'; actualResult: string | null; errorMessage: string | null }> {
  const fieldKey = (step.target?.auroraFieldKey || step.target?.label || '').trim();
  const expected = interpolateTemplate(step.expected || step.value, datasetRow, secretsMap).trim();

  const where: any = { tenantId };
  if (suite.linkedModuleId) {
    where.moduleId = suite.linkedModuleId;
  }

  const records = await db.record.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take: 25,
    select: { id: true, data: true, moduleId: true },
  });

  if (records.length === 0) {
    return {
      status: 'FAILED',
      actualResult: '0 records found',
      errorMessage: suite.linkedModuleId
        ? 'No records exist in the linked module to assert against.'
        : 'No tenant records found. Link a Module in Suite Settings for targeted record assertions.',
    };
  }

  if (!fieldKey && !expected) {
    return {
      status: 'PASSED',
      actualResult: `Verified ${records.length} record(s) exist`,
      errorMessage: null,
    };
  }

  const matched = records.find((rec) => {
    const data = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, any>;
    if (fieldKey) {
      const actualVal = data[fieldKey];
      if (actualVal === undefined || actualVal === null) return false;
      if (!expected) return true;
      return String(actualVal).toLowerCase().includes(expected.toLowerCase());
    }
    return JSON.stringify(data).toLowerCase().includes(expected.toLowerCase());
  });

  if (!matched) {
    return {
      status: 'FAILED',
      actualResult: `Checked ${records.length} recent record(s)`,
      errorMessage: fieldKey
        ? `No recent record had field "${fieldKey}" matching "${expected}".`
        : `No recent record contained "${expected}".`,
    };
  }

  const matchedVal = fieldKey ? (matched.data as any)?.[fieldKey] : expected;
  return {
    status: 'PASSED',
    actualResult: fieldKey
      ? `Matched record ${matched.id} (${fieldKey} = "${String(matchedVal)}")`
      : `Matched record ${matched.id}`,
    errorMessage: null,
  };
}

/**
 * Returns active runner configuration derived from environment variables.
 * See implementation_plan.md Production Readiness TO-DOs.
 */
export function getRunnerRuntimeConfig() {
  const mode = process.env.TEST_RUNNER_MODE === 'remote' ? 'remote' : 'local';
  const externalUrlsEnabled = process.env.TEST_EXTERNAL_URLS_ENABLED !== 'false';
  return {
    mode: mode as 'local' | 'remote',
    remoteUrlConfigured: Boolean(process.env.TEST_RUNNER_URL),
    externalUrlsEnabled,
  };
}

/**
 * Phase 1 baseline adapter: initializes step results for a TestRun and evaluates
 * structural / API-ready checks synchronously (or leaves MANUAL steps PENDING for QA Hub).
 * Phase 5 plugs LocalPlaywrightAdapter / RemotePlaywrightAdapter into this exact interface.
 */
class BaselineTestRunnerAdapter implements TestRunnerAdapter {
  readonly mode = 'LOCAL' as const;

  async executeRun(ctx: RunnerExecutionContext): Promise<void> {
    const { db, tenantId, runId, suite, testCases } = ctx;
    const startedAt = new Date();
    const auth = await resolveSuiteAuthSecrets(db, tenantId, suite?.authProfileId);

    await db.testRun.update({
      where: { id: runId },
      data: {
        status: 'RUNNING',
        startedAt,
        totalCases: testCases.length,
      },
    });

    const hasOnlyManual = testCases.length > 0 && testCases.every((tc) => tc.mode === 'MANUAL');

    let passedCases = 0;
    let failedCases = 0;
    let blockedCases = 0;
    let skippedCases = 0;

    const stepResultRows: Array<{
      tenantId: string;
      runId: string;
      testCaseId: string;
      stepIndex: number;
      stepTitle: string;
      action: string;
      status: string;
      expectedResult: string | null;
      actualResult: string | null;
      errorMessage: string | null;
      durationMs: number;
    }> = [];

    for (const tc of testCases) {
      const steps = Array.isArray(tc.steps) ? tc.steps : [];

      if (tc.mode === 'MANUAL') {
        if (steps.length === 0) {
          stepResultRows.push({
            tenantId,
            runId,
            testCaseId: tc.id,
            stepIndex: 0,
            stepTitle: tc.title,
            action: 'MANUAL_CHECK',
            status: 'PENDING',
            expectedResult: tc.description || 'Verify expected outcome manually',
            actualResult: null,
            errorMessage: null,
            durationMs: 0,
          });
        } else {
          steps.forEach((step: any, idx: number) => {
            stepResultRows.push({
              tenantId,
              runId,
              testCaseId: tc.id,
              stepIndex: idx,
              stepTitle: maskSensitiveText(step.instruction, auth.secretValues) || `Step ${idx + 1}`,
              action: step.action || 'MANUAL_CHECK',
              status: 'PENDING',
              expectedResult: maskSensitiveText(step.expected, auth.secretValues) || null,
              actualResult: null,
              errorMessage: null,
              durationMs: 0,
            });
          });
        }
        continue;
      }

      const datasetRows: Record<string, any>[] =
        Array.isArray(tc.dataset) && tc.dataset.length > 0 ? tc.dataset : [{}];

      let caseFailed = false;
      let caseAllSkipped = true;
      let globalStepIdx = 0;

      if (steps.length === 0) {
        stepResultRows.push({
          tenantId,
          runId,
          testCaseId: tc.id,
          stepIndex: 0,
          stepTitle: tc.title,
          action: 'MANUAL_CHECK',
          status: 'SKIPPED',
          expectedResult: 'Add at least one test step to execute this case',
          actualResult: 'Skipped — no steps defined',
          errorMessage: null,
          durationMs: 10,
        });
      } else {
        for (let rowIdx = 0; rowIdx < datasetRows.length; rowIdx++) {
          const datasetRow = datasetRows[rowIdx] && typeof datasetRows[rowIdx] === 'object' ? datasetRows[rowIdx] : {};
          const rowPrefix = datasetRows.length > 1 ? `[Row ${rowIdx + 1}] ` : '';

          for (let idx = 0; idx < steps.length; idx++) {
            const step = steps[idx] || {};
            const stepStart = Date.now();
            let status: 'PASSED' | 'FAILED' | 'SKIPPED' | 'PENDING' = 'PASSED';
            let actualResult: string | null = null;
            let errorMessage: string | null = null;

            try {
              if (step.action === 'MANUAL_CHECK') {
                status = 'PENDING';
                actualResult = 'Awaiting manual UAT verification';
                caseAllSkipped = false;
              } else if (step.action === 'WAIT') {
                const ms = Math.min(5000, Math.max(50, Number(step.value) || 250));
                await new Promise((r) => setTimeout(r, ms));
                actualResult = `Waited ${ms}ms`;
                caseAllSkipped = false;
              } else if (step.action === 'API_REQUEST') {
                const res = await executeApiRequestStep(db, tenantId, step, suite, datasetRow, auth);
                status = res.status;
                actualResult = res.actualResult;
                errorMessage = res.errorMessage;
                caseAllSkipped = false;
              } else if (step.action === 'ASSERT_RECORD') {
                const res = await executeAssertRecordStep(db, tenantId, suite, step, datasetRow, auth.secretsMap);
                status = res.status;
                actualResult = res.actualResult;
                errorMessage = res.errorMessage;
                caseAllSkipped = false;
              } else if (step.action === 'NAVIGATE' && step.url && /^https?:\/\//i.test(step.url)) {
                await validateSafeUrl(interpolateTemplate(step.url, datasetRow, auth.secretsMap));
                status = 'SKIPPED';
                actualResult = 'Browser UI step skipped (Playwright not installed — use Live In-App Replay in QA Hub or a remote runner)';
              } else {
                status = 'SKIPPED';
                actualResult = 'Browser UI step skipped (Playwright not installed — use Live In-App Replay in QA Hub or a remote runner)';
              }
            } catch (err: any) {
              status = 'FAILED';
              errorMessage = err?.message || 'Step execution failed';
              caseAllSkipped = false;
            }

            if (status === 'FAILED') caseFailed = true;

            stepResultRows.push({
              tenantId,
              runId,
              testCaseId: tc.id,
              stepIndex: globalStepIdx++,
              stepTitle: `${rowPrefix}${maskSensitiveText(step.instruction, auth.secretValues) || `Step ${idx + 1}`}`,
              action: step.action || 'CLICK',
              status,
              expectedResult: maskSensitiveText(step.expected, auth.secretValues) || null,
              actualResult: maskSensitiveText(actualResult, auth.secretValues),
              errorMessage: maskSensitiveText(errorMessage, auth.secretValues),
              durationMs: Math.max(10, Date.now() - stepStart),
            });

            if (status === 'FAILED' && !step.optional) break;
          }
        }
      }

      if (caseFailed) failedCases++;
      else if (caseAllSkipped) skippedCases++;
      else passedCases++;
    }

    if (stepResultRows.length > 0) {
      await db.testStepResult.createMany({ data: stepResultRows });
    }

    const completedAt = new Date();
    const durationMs = Math.max(50, completedAt.getTime() - startedAt.getTime());

    const hasPendingSteps = stepResultRows.some((r) => r.status === 'PENDING');
    const finalStatus =
      hasOnlyManual || hasPendingSteps
        ? 'RUNNING'
        : failedCases > 0
          ? 'FAILED'
          : 'PASSED';

    await db.testRun.update({
      where: { id: runId },
      data: {
        status: finalStatus,
        passedCases,
        failedCases,
        blockedCases,
        skippedCases,
        durationMs,
        completedAt: hasOnlyManual || hasPendingSteps ? null : completedAt,
        signOffStatus: finalStatus === 'PASSED' ? 'PENDING' : 'NONE',
      },
    });

    if (finalStatus === 'PASSED' || finalStatus === 'FAILED') {
      import('./automationEngine')
        .then(({ AutomationEngine }) =>
          AutomationEngine.handleTestEvent(
            {
              type: finalStatus === 'FAILED' ? 'TEST_RUN_FAILED' : 'TEST_RUN_PASSED',
              tenantId,
              suiteId: suite.id,
              suiteName: suite.name || 'Test Suite',
              runId,
              environment: suite.environment || 'DEV',
              passedCases,
              failedCases,
              totalCases: testCases.length,
            },
            db
          )
        )
        .catch(() => {});
    }
  }
}

export const baselineRunnerAdapter: TestRunnerAdapter = new BaselineTestRunnerAdapter();

/**
 * Remote isolated Playwright container adapter (Test / Staging / Production).
 * Dispatches an HMAC-SHA256 signed job to TEST_RUNNER_URL so headless Chromium
 * runs in a zero-privilege container with no DB credentials or internal network access.
 */
class RemotePlaywrightAdapter implements TestRunnerAdapter {
  readonly mode = 'REMOTE' as const;

  async executeRun(ctx: RunnerExecutionContext): Promise<void> {
    const runnerUrl = process.env.TEST_RUNNER_URL;
    const runnerSecret = process.env.TEST_RUNNER_SECRET || '';
    if (!runnerUrl) {
      throw new Error('TEST_RUNNER_MODE=remote requires TEST_RUNNER_URL to be configured.');
    }

    const { db, tenantId, runId, suite, testCases } = ctx;
    const startedAt = new Date();
    await db.testRun.update({
      where: { id: runId },
      data: { status: 'RUNNING', runnerMode: 'REMOTE', startedAt, totalCases: testCases.length },
    });

    let decryptedAuth: Record<string, any> | null = null;
    if (suite.authProfileId) {
      const profile = await db.testAuthProfile.findFirst({
        where: { id: suite.authProfileId, tenantId },
      });
      if (profile?.encryptedPayload) {
        try {
          const raw = decryptSecret(profile.encryptedPayload);
          decryptedAuth = { authType: profile.authType, payload: raw };
        } catch {
          decryptedAuth = null;
        }
      }
    }

    const jobBody = JSON.stringify({
      runId,
      tenantId,
      targetType: suite.targetType,
      baseUrl: suite.baseUrl || process.env.APP_URL || 'http://localhost:3000',
      auth: decryptedAuth,
      testCases: testCases.map((tc) => ({
        id: tc.id,
        key: tc.key,
        title: tc.title,
        mode: tc.mode,
        steps: tc.steps,
        dataset: tc.dataset,
      })),
    });

    const signature = crypto.createHmac('sha256', runnerSecret).update(jobBody).digest('hex');

    const res = await fetch(`${runnerUrl.replace(/\/+$/, '')}/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-aurora-signature': signature,
      },
      body: jobBody,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      await db.testRun.update({
        where: { id: runId },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          durationMs: Date.now() - startedAt.getTime(),
          metadata: { remoteError: maskSensitiveText(errText) },
        },
      });
      return;
    }

    const result: any = await res.json().catch(() => ({}));
    const steps: any[] = Array.isArray(result.stepResults) ? result.stepResults : [];
    if (steps.length > 0) {
      await db.testStepResult.createMany({
        data: steps.map((s) => ({
          tenantId,
          runId,
          testCaseId: s.testCaseId,
          stepIndex: Number(s.stepIndex) || 0,
          stepTitle: maskSensitiveText(s.stepTitle),
          action: s.action || null,
          status: s.status || 'PASSED',
          expectedResult: maskSensitiveText(s.expectedResult),
          actualResult: maskSensitiveText(s.actualResult),
          errorMessage: maskSensitiveText(s.errorMessage),
          durationMs: Number(s.durationMs) || 0,
        })),
      });
    }

    await TestingService.recomputeRunSummary(db, tenantId, runId);
  }
}

/**
 * Local Playwright adapter for dev environments.
 * Dynamically loads 'playwright' if installed; otherwise delegates cleanly to the
 * baseline structural runner without crashing.
 */
class LocalPlaywrightAdapter implements TestRunnerAdapter {
  readonly mode = 'LOCAL' as const;

  async executeRun(ctx: RunnerExecutionContext): Promise<void> {
    const hasAutomated = ctx.testCases.some((tc) => tc.mode === 'AUTOMATED_UI' || tc.mode === 'HYBRID');
    if (!hasAutomated) {
      return baselineRunnerAdapter.executeRun(ctx);
    }

    let playwrightModule: any = null;
    try {
      // Dynamic specifier avoids hard compile-time dependency when playwright is optional
      const modName = 'playwright';
      playwrightModule = await import(modName);
    } catch {
      return baselineRunnerAdapter.executeRun(ctx);
    }

    const { db, tenantId, runId, suite, testCases } = ctx;
    const startedAt = new Date();
    const auth = await resolveSuiteAuthSecrets(db, tenantId, suite?.authProfileId);
    await db.testRun.update({
      where: { id: runId },
      data: { status: 'RUNNING', runnerMode: 'LOCAL', startedAt, totalCases: testCases.length },
    });

    const browser = await playwrightModule.chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        extraHTTPHeaders: Object.keys(auth.headers).length > 0 ? auth.headers : undefined,
      });
      const page = await context.newPage();
      const baseUrl =
        suite.targetType === 'EXTERNAL_URL' && suite.baseUrl
          ? suite.baseUrl
          : process.env.APP_URL || 'http://localhost:3000';

      const stepRows: any[] = [];

      for (const tc of testCases) {
        const steps = Array.isArray(tc.steps) ? tc.steps : [];
        const datasetRows: Record<string, any>[] =
          Array.isArray(tc.dataset) && tc.dataset.length > 0 ? tc.dataset : [{}];
        let globalStepIdx = 0;

        for (let rowIdx = 0; rowIdx < datasetRows.length; rowIdx++) {
          const datasetRow = datasetRows[rowIdx] && typeof datasetRows[rowIdx] === 'object' ? datasetRows[rowIdx] : {};
          const rowPrefix = datasetRows.length > 1 ? `[Row ${rowIdx + 1}] ` : '';

          for (let idx = 0; idx < steps.length; idx++) {
            const step = steps[idx] || {};
            const stepStart = Date.now();
            let status: 'PASSED' | 'FAILED' | 'SKIPPED' = 'PASSED';
            let actualResult: string | null = null;
            let errorMessage: string | null = null;

            try {
              if (step.action === 'MANUAL_CHECK') {
                status = 'SKIPPED';
                actualResult = 'Manual check skipped in headless Chromium';
              } else if (step.action === 'API_REQUEST') {
                const res = await executeApiRequestStep(db, tenantId, step, suite, datasetRow, auth);
                status = res.status;
                actualResult = res.actualResult;
                errorMessage = res.errorMessage;
              } else if (step.action === 'ASSERT_RECORD') {
                const res = await executeAssertRecordStep(db, tenantId, suite, step, datasetRow, auth.secretsMap);
                status = res.status;
                actualResult = res.actualResult;
                errorMessage = res.errorMessage;
              } else if (step.action === 'NAVIGATE') {
                const resolvedStepUrl = interpolateTemplate(step.url, datasetRow, auth.secretsMap).trim();
                const target =
                  resolvedStepUrl && /^https?:\/\//i.test(resolvedStepUrl)
                    ? resolvedStepUrl
                    : `${baseUrl.replace(/\/+$/, '')}/${resolvedStepUrl.replace(/^\/+/, '')}`;
                if (suite.targetType === 'EXTERNAL_URL') {
                  await validateSafeUrl(target);
                }
                await page.goto(target, { waitUntil: 'domcontentloaded', timeout: step.timeoutMs || 15000 });
                actualResult = `Loaded ${target}`;
              } else if (step.action === 'WAIT') {
                const ms = Math.min(15000, Math.max(100, Number(step.value) || 1000));
                await page.waitForTimeout(ms);
                actualResult = `Waited ${ms}ms`;
              } else if (step.action === 'CLICK') {
                const selector = step.target?.dataTestId
                  ? `[data-testid="${step.target.dataTestId}"]`
                  : step.target?.cssFallback || `text=${step.target?.label || ''}`;
                await page.locator(selector).first().click({ timeout: step.timeoutMs || 10000 });
                actualResult = `Clicked ${selector}`;
              } else if (step.action === 'FILL') {
                const selector = step.target?.dataTestId
                  ? `[data-testid="${step.target.dataTestId}"]`
                  : step.target?.auroraFieldKey
                    ? `[name="${step.target.auroraFieldKey}"]`
                    : step.target?.cssFallback || 'input';
                const val = interpolateTemplate(step.value, datasetRow, auth.secretsMap);
                await page.locator(selector).first().fill(val, { timeout: step.timeoutMs || 10000 });
                actualResult = `Filled ${selector}`;
              } else if (step.action === 'SELECT') {
                const selector = step.target?.dataTestId
                  ? `[data-testid="${step.target.dataTestId}"]`
                  : step.target?.auroraFieldKey
                    ? `select[name="${step.target.auroraFieldKey}"]`
                    : step.target?.cssFallback || 'select';
                const val = interpolateTemplate(step.value, datasetRow, auth.secretsMap);
                await page.locator(selector).first().selectOption(val, { timeout: step.timeoutMs || 10000 });
                actualResult = `Selected "${val}" in ${selector}`;
              } else if (step.action === 'ASSERT_TEXT') {
                const expected = interpolateTemplate(step.expected || step.value, datasetRow, auth.secretsMap);
                await page.getByText(expected, { exact: false }).first().waitFor({ timeout: step.timeoutMs || 10000 });
                actualResult = `Found text "${expected}"`;
              } else if (step.action === 'ASSERT_VISIBLE') {
                const selector = step.target?.dataTestId
                  ? `[data-testid="${step.target.dataTestId}"]`
                  : step.target?.cssFallback || `text=${step.target?.label || ''}`;
                await page.locator(selector).first().waitFor({ state: 'visible', timeout: step.timeoutMs || 10000 });
                actualResult = `Verified visible: ${selector}`;
              }
            } catch (err: any) {
              status = 'FAILED';
              errorMessage = err?.message || 'Playwright step failed';
            }

            stepRows.push({
              tenantId,
              runId,
              testCaseId: tc.id,
              stepIndex: globalStepIdx++,
              stepTitle: `${rowPrefix}${maskSensitiveText(step.instruction, auth.secretValues) || `Step ${idx + 1}`}`,
              action: step.action || 'CLICK',
              status,
              expectedResult: maskSensitiveText(step.expected, auth.secretValues),
              actualResult: maskSensitiveText(actualResult, auth.secretValues),
              errorMessage: maskSensitiveText(errorMessage, auth.secretValues),
              durationMs: Math.max(10, Date.now() - stepStart),
            });

            if (status === 'FAILED' && !step.optional) break;
          }
        }
      }

      if (stepRows.length > 0) {
        await db.testStepResult.createMany({ data: stepRows });
      }
      await TestingService.recomputeRunSummary(db, tenantId, runId);
      await db.testRun.update({
        where: { id: runId },
        data: { durationMs: Date.now() - startedAt.getTime() },
      });
    } finally {
      await browser.close();
    }
  }
}

export function getActiveTestRunnerAdapter(): TestRunnerAdapter {
  const cfg = getRunnerRuntimeConfig();
  if (cfg.mode === 'remote' && cfg.remoteUrlConfigured) {
    return new RemotePlaywrightAdapter();
  }
  return new LocalPlaywrightAdapter();
}

export const testRunnerAdapter: TestRunnerAdapter = getActiveTestRunnerAdapter();

export class TestingService {
  /**
   * Generate next tenant-scoped TestCase key (TC-001, TC-002, ...)
   */
  static async generateNextCaseKey(db: PrismaClient, tenantId: string): Promise<string> {
    const existing = await db.testCase.findMany({
      where: { tenantId },
      select: { key: true },
    });

    let maxNum = 0;
    for (const row of existing) {
      const match = /^TC-(\d+)$/i.exec(row.key || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }

    return `TC-${String(maxNum + 1).padStart(3, '0')}`;
  }

  /**
   * Validate external URL target against SSRF guard and feature flag.
   */
  static async validateTargetUrl(targetType: string, baseUrl?: string | null): Promise<void> {
    if (targetType !== 'EXTERNAL_URL') return;
    const cfg = getRunnerRuntimeConfig();
    if (!cfg.externalUrlsEnabled) {
      throw new Error('External URL testing is disabled in this environment (TEST_EXTERNAL_URLS_ENABLED=false).');
    }
    if (!baseUrl || !baseUrl.trim()) {
      throw new Error('A valid baseUrl is required when targetType is EXTERNAL_URL.');
    }
    await validateSafeUrl(baseUrl.trim());
  }

  /**
   * Create an encrypted TestAuthProfile without ever exposing plaintext secrets back.
   */
  static async createAuthProfile(
    db: PrismaClient,
    tenantId: string,
    userId: string | undefined,
    input: {
      name: string;
      description?: string;
      targetType?: string;
      authType?: string;
      secretPayload: Record<string, any> | string;
    }
  ) {
    const serialized =
      typeof input.secretPayload === 'string'
        ? input.secretPayload
        : JSON.stringify(input.secretPayload || {});
    const { encryptedKey, keyHint } = encryptSecret(serialized);

    const created = await db.testAuthProfile.create({
      data: {
        tenantId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        targetType: input.targetType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'AURORA_APP',
        authType: input.authType || 'AURORA_SESSION',
        encryptedPayload: encryptedKey,
        keyHint,
        createdBy: userId || null,
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        description: true,
        targetType: true,
        authType: true,
        keyHint: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return created;
  }

  /**
   * Recalculate TestRun aggregate counts from its TestStepResults.
   */
  static async recomputeRunSummary(db: PrismaClient, tenantId: string, runId: string) {
    const results = await db.testStepResult.findMany({
      where: { tenantId, runId },
    });

    const byCase = new Map<string, string[]>();
    for (const r of results) {
      const list = byCase.get(r.testCaseId) || [];
      list.push(r.status);
      byCase.set(r.testCaseId, list);
    }

    let passedCases = 0;
    let failedCases = 0;
    let blockedCases = 0;
    let skippedCases = 0;
    let pendingCases = 0;

    for (const statuses of byCase.values()) {
      if (statuses.includes('FAILED')) failedCases++;
      else if (statuses.includes('BLOCKED')) blockedCases++;
      else if (statuses.includes('PENDING')) pendingCases++;
      else if (statuses.every((s) => s === 'SKIPPED')) skippedCases++;
      else passedCases++;
    }

    const totalCases = byCase.size;
    const isFinished = pendingCases === 0 && totalCases > 0;
    const status = !isFinished
      ? 'RUNNING'
      : failedCases > 0
        ? 'FAILED'
        : blockedCases > 0
          ? 'BLOCKED'
          : 'PASSED';

    const updatedRun = await db.testRun.update({
      where: { id: runId },
      data: {
        totalCases,
        passedCases,
        failedCases,
        blockedCases,
        skippedCases,
        status,
        completedAt: isFinished ? new Date() : null,
      },
      include: {
        suite: { select: { id: true, name: true } },
      },
    });

    if (isFinished && (status === 'PASSED' || status === 'FAILED')) {
      import('./automationEngine')
        .then(({ AutomationEngine }) =>
          AutomationEngine.handleTestEvent(
            {
              type: status === 'FAILED' ? 'TEST_RUN_FAILED' : 'TEST_RUN_PASSED',
              tenantId,
              suiteId: updatedRun.suiteId,
              suiteName: updatedRun.suite?.name || 'Test Suite',
              runId: updatedRun.id,
              environment: updatedRun.environment || 'DEV',
              passedCases,
              failedCases,
              totalCases,
            },
            db
          )
        )
        .catch(() => {});
    }

    return updatedRun;
  }

  /**
   * Evaluate all Solution Deploy Gate suites for a given solutionId before promoting environments.
   */
  static async evaluateDeployGates(db: PrismaClient, tenantId: string, solutionId: string) {
    const gateSuites = await db.testSuite.findMany({
      where: { tenantId, solutionId, isDeployGate: true, status: 'ACTIVE' },
      include: {
        runs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    const blockingSuites = gateSuites
      .filter((s) => {
        const latest = s.runs[0];
        return !latest || latest.status !== 'PASSED';
      })
      .map((s) => ({
        suiteId: s.id,
        name: s.name,
        suiteName: s.name,
        latestStatus: s.runs[0]?.status || 'NEVER_RUN',
        lastRunAt: s.runs[0]?.createdAt || null,
      }));

    return {
      solutionId,
      passed: blockingSuites.length === 0,
      totalGates: gateSuites.length,
      blockingSuites,
    };
  }

  /**
   * Inspect destructive impact before deleting a TestSuite.
   */
  static async getSuiteImpact(db: PrismaClient, tenantId: string, suiteId: string) {
    const suite = await db.testSuite.findFirst({
      where: { id: suiteId, tenantId },
      include: {
        _count: { select: { testCases: true, runs: true } },
      },
    });
    if (!suite) return null;

    let linkedSolutionName: string | null = null;
    if (suite.solutionId) {
      const sol = await db.solutionBlueprint.findFirst({
        where: { id: suite.solutionId, tenantId },
        select: { name: true },
      });
      linkedSolutionName = sol?.name || null;
    }

    const pinnedRecordings = await db.testRecording.count({
      where: {
        tenantId,
        pinnedForCompliance: true,
        OR: [
          { testCase: { suiteId } },
          { run: { suiteId } },
        ],
      },
    });

    const warnings: string[] = [];
    if (suite.isDeployGate) {
      warnings.push(
        linkedSolutionName
          ? `This suite is an active Deploy Gate for Solution "${linkedSolutionName}".`
          : 'This suite is configured as an active Deploy Gate.'
      );
    }
    if (suite._count.testCases > 0) {
      warnings.push(`Contains ${suite._count.testCases} test case(s) that will be permanently deleted.`);
    }
    if (suite._count.runs > 0) {
      warnings.push(`Contains ${suite._count.runs} historical test run(s) and UAT sign-off records.`);
    }
    if (pinnedRecordings > 0) {
      warnings.push(`${pinnedRecordings} compliance-pinned recording(s) are linked to this suite (recordings will be retained but unlinked).`);
    }

    return {
      suiteId: suite.id,
      name: suite.name,
      isDeployGate: suite.isDeployGate,
      linkedSolutionName,
      testCaseCount: suite._count.testCases,
      runCount: suite._count.runs,
      pinnedRecordings,
      warnings,
    };
  }

  /**
   * Inspect destructive impact before deleting a TestAuthProfile.
   */
  static async getAuthProfileImpact(db: PrismaClient, tenantId: string, profileId: string) {
    const suites = await db.testSuite.findMany({
      where: { tenantId, authProfileId: profileId },
      select: { id: true, name: true, isDeployGate: true },
    });
    return {
      profileId,
      linkedSuiteCount: suites.length,
      linkedSuites: suites,
      warnings:
        suites.length > 0
          ? [`Used by ${suites.length} test suite(s): ${suites.map((s) => s.name).join(', ')}. Deleting it will revert those suites to no auth profile.`]
          : [],
    };
  }
}
