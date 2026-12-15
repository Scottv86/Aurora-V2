import { globalPrisma } from '../lib/prisma';
import { AutomationEngine } from './automationEngine';
import { executeGlobalListConnectorSync } from '../routes/globalListRoutes';

const SCHEDULE_INTERVAL_MS: Record<string, number> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
};

const TICK_INTERVAL_MS = 60 * 1000; // Check every 60 seconds

/**
 * Background worker for Global Lists Studio:
 * 1. Runs scheduled Connector Syncs (hourly | daily | weekly) on enabled lists.
 * 2. Fires LIST_REPLACEMENT_ACTIVATED automations when a future effective-dated
 *    replacement row crosses its `valid_from` cutover timestamp.
 */
export class ListSchedulerService {
  private static timer: NodeJS.Timeout | null = null;
  private static isRunning = false;
  private static lastCutoverScanAt: Date = new Date();

  static start() {
    if (this.timer) return;
    this.lastCutoverScanAt = new Date();
    console.log('[ListScheduler] Starting Global Lists background scheduler (60s interval)');

    // Run an initial check 15s after startup so DB/routes are settled
    setTimeout(() => {
      this.tick().catch((err) => console.error('[ListScheduler] initial tick error:', err));
    }, 15_000);

    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('[ListScheduler] tick error:', err));
    }, TICK_INTERVAL_MS);
  }

  static stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  static async tick() {
    if (this.isRunning) return;
    this.isRunning = true;
    const now = new Date();

    try {
      await this.runScheduledConnectorSyncs(now);
      await this.runEffectiveDateCutovers(now);
    } finally {
      this.lastCutoverScanAt = now;
      this.isRunning = false;
    }
  }

  private static async runScheduledConnectorSyncs(now: Date) {
    try {
      const lists = await globalPrisma.globalList.findMany({
        select: { id: true, tenantId: true, name: true, config: true },
      });

      for (const list of lists) {
        const cfg = (list.config && typeof list.config === 'object' ? list.config : {}) as Record<string, any>;
        const syncCfg = cfg.connectorSync;
        if (!syncCfg?.enabled) continue;

        const schedule = String(syncCfg.schedule || 'manual').toLowerCase();
        const intervalMs = SCHEDULE_INTERVAL_MS[schedule];
        if (!intervalMs) continue; // manual or unsupported

        const lastSyncedMs = syncCfg.lastSyncedAt ? new Date(syncCfg.lastSyncedAt).getTime() : 0;
        const isDue = !lastSyncedMs || Number.isNaN(lastSyncedMs) || now.getTime() - lastSyncedMs >= intervalMs;
        if (!isDue) continue;

        console.log(`[ListScheduler] Running ${schedule} connector sync for list "${list.name}" (${list.id})`);
        try {
          await executeGlobalListConnectorSync({
            listId: list.id,
            tenantId: list.tenantId,
            db: globalPrisma,
          });
        } catch (err: any) {
          console.error(`[ListScheduler] Connector sync failed for "${list.name}":`, err?.message || err);
        }
      }
    } catch (err) {
      console.error('[ListScheduler] runScheduledConnectorSyncs error:', err);
    }
  }

  private static async runEffectiveDateCutovers(now: Date) {
    try {
      const windowStart = this.lastCutoverScanAt;
      // Find active rows whose validFrom just crossed into (windowStart, now]
      const activatedRows = await globalPrisma.globalListItem.findMany({
        where: {
          isActive: true,
          validFrom: {
            gt: windowStart,
            lte: now,
          },
        },
        include: {
          list: { select: { id: true, name: true } },
        },
        take: 100,
      });

      for (const row of activatedRows) {
        // Only treat as a scheduled replacement cutover when validFrom was set significantly after row creation
        const createdMs = row.createdAt ? new Date(row.createdAt).getTime() : 0;
        const validFromMs = row.validFrom ? new Date(row.validFrom).getTime() : 0;
        if (createdMs && validFromMs - createdMs < 15_000) continue;

        console.log(
          `[ListScheduler] Effective-dated replacement went live on "${row.list?.name || row.listId}" (row ${row.id})`
        );

        AutomationEngine.handleListEvent(
          {
            type: 'LIST_REPLACEMENT_ACTIVATED',
            tenantId: row.tenantId,
            listId: row.listId,
            listName: row.list?.name || 'Global List',
            row,
            metadata: {
              activatedAt: now.toISOString(),
              validFrom: row.validFrom?.toISOString() || null,
              lineageId: row.lineageId || row.id,
              changeNote: row.changeNote || null,
            },
          },
          globalPrisma
        ).catch(() => {});
      }
    } catch (err) {
      console.error('[ListScheduler] runEffectiveDateCutovers error:', err);
    }
  }
}
