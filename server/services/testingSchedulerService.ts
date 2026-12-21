import { globalPrisma } from '../lib/prisma';
import { TestingService, testRunnerAdapter } from './testingService';

const TICK_INTERVAL_MS = 60 * 1000; // Poll every 60 seconds

function matchCronField(field: string, value: number, min: number, max: number): boolean {
  const trimmed = field.trim();
  if (trimmed === '*') return true;

  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;

    if (token.startsWith('*/')) {
      const step = parseInt(token.slice(2), 10);
      if (step > 0 && (value - min) % step === 0) return true;
      continue;
    }

    const [rangePart, stepPart] = token.split('/');
    const step = stepPart ? parseInt(stepPart, 10) : 1;
    if (rangePart === '*') {
      if (step > 0 && (value - min) % step === 0) return true;
      continue;
    }

    if (rangePart.includes('-')) {
      const [startStr, endStr] = rangePart.split('-');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (!Number.isNaN(start) && !Number.isNaN(end) && value >= start && value <= end && step > 0) {
        if ((value - start) % step === 0) return true;
      }
      continue;
    }

    const exact = parseInt(rangePart, 10);
    if (!Number.isNaN(exact) && exact >= min && exact <= max && value === exact) {
      return true;
    }
  }

  return false;
}

/**
 * Evaluates a standard 5-field cron expression (min hour dom month dow) against `date`.
 */
export function matchesCronExpression(cronExpr: string, date: Date): boolean {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length !== 5) return false;

  const [minF, hourF, domF, monthF, dowF] = parts;
  return (
    matchCronField(minF, date.getMinutes(), 0, 59) &&
    matchCronField(hourF, date.getHours(), 0, 23) &&
    matchCronField(domF, date.getDate(), 1, 31) &&
    matchCronField(monthF, date.getMonth() + 1, 1, 12) &&
    matchCronField(dowF, date.getDay(), 0, 6)
  );
}

/**
 * Background worker that executes scheduled Test Suites (scheduleCron) on time,
 * respecting tenant isolation, SSRF validation, and the Production Safety Guard.
 */
export class TestingSchedulerService {
  private static timer: NodeJS.Timeout | null = null;
  private static isRunning = false;

  static start() {
    if (this.timer) return;
    console.log('[TestingScheduler] Starting Test Studio cron scheduler (60s interval)');

    setTimeout(() => {
      this.tick().catch((err) => console.error('[TestingScheduler] initial tick error:', err));
    }, 20_000);

    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('[TestingScheduler] tick error:', err));
    }, TICK_INTERVAL_MS);
  }

  static stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  static async tick(now = new Date()) {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      const suites = await globalPrisma.testSuite.findMany({
        where: {
          status: 'ACTIVE',
          scheduleCron: { not: null },
        },
        include: {
          testCases: {
            where: { status: 'ACTIVE' },
            orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
          },
          runs: {
            where: { triggerSource: 'SCHEDULE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, createdAt: true },
          },
        },
      });

      for (const suite of suites) {
        const cron = (suite.scheduleCron || '').trim();
        if (!cron || !matchesCronExpression(cron, now)) continue;

        // Deduplicate: do not fire twice in the same minute
        const lastRunAt = suite.runs[0]?.createdAt;
        if (lastRunAt && now.getTime() - new Date(lastRunAt).getTime() < 55_000) {
          continue;
        }

        // Enforce Production Safety Guard
        if (suite.environment === 'PROD' && !suite.prodSafe) {
          console.warn(
            `[TestingScheduler] Skipping suite "${suite.name}" (${suite.id}) — PROD suite is not marked prodSafe.`
          );
          continue;
        }

        try {
          if (suite.targetType === 'EXTERNAL_URL') {
            await TestingService.validateTargetUrl(suite.targetType, suite.baseUrl);
          }

          const run = await globalPrisma.testRun.create({
            data: {
              tenantId: suite.tenantId,
              suiteId: suite.id,
              environment: suite.environment || 'DEV',
              triggerSource: 'SCHEDULE',
              runnerMode: testRunnerAdapter.mode,
              status: 'QUEUED',
              totalCases: suite.testCases.length,
              triggeredByName: 'Scheduled Runner',
            },
          });

          console.log(`[TestingScheduler] Executing scheduled suite "${suite.name}" (${suite.id}) -> run ${run.id}`);
          await testRunnerAdapter.executeRun({
            tenantId: suite.tenantId,
            runId: run.id,
            suite,
            testCases: suite.testCases,
            db: globalPrisma,
          });
        } catch (suiteErr: any) {
          console.error(
            `[TestingScheduler] Failed executing scheduled suite "${suite.name}" (${suite.id}):`,
            suiteErr?.message || suiteErr
          );
        }
      }
    } catch (err) {
      console.error('[TestingScheduler] tick error:', err);
    } finally {
      this.isRunning = false;
    }
  }
}
