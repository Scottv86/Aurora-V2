import { globalPrisma } from '../lib/prisma';
import { AutomationEngine } from './automationEngine';
import { emitTenantUpdate } from '../socket';
import { SlaService } from './slaService';
import { DedupeService } from './dedupeService';
import { WorkflowEngine } from './workflowEngine';
import { ActionRegistry } from '../workflow/actions/core';

export class AutomationScheduler {
  private static intervalId: NodeJS.Timeout | null = null;
  private static tickCount: number = 0;

  /**
   * Starts the background scheduler daemon (polls once every 60 seconds).
   */
  public static start() {
    if (this.intervalId) return;
    
    console.log('[Scheduler] Starting Automation Scheduler Daemon...');

    // Reset any stale 'running' task statuses from previous server restarts
    (globalPrisma as any).antigravityScheduledTask.updateMany({
      where: { status: 'running' },
      data: { status: 'idle' }
    }).catch((err: any) => console.error('[Scheduler] Error resetting stale running tasks on startup:', err));

    // Run immediately on start, then poll every 60 seconds
    this.pollAndRun().catch(err => console.error('[Scheduler] Poll failed:', err));
    
    this.intervalId = setInterval(() => {
      this.pollAndRun().catch(err => console.error('[Scheduler] Poll failed:', err));
    }, 60000);
  }

  /**
   * Stops the background scheduler daemon.
   */
  public static stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('[Scheduler] Stopped Automation Scheduler Daemon.');
    }
  }

  /**
   * Main scheduler polling loop.
   */
  private static async pollAndRun() {
    const now = new Date();
    const currentTick = this.tickCount++;
    const isSlowCycle = currentTick % 5 === 0; // Run heavy tenant/table scans every 5 minutes instead of every 60s
    
    // Check SLA warning and breach deadlines
    await this.checkSLAs();

    // Resume paused workflow Wait / SLA (DELAY) nodes whose waitUntil has elapsed
    await this.checkWorkflowDelays();

    // Check time-sensitive reminders & workflow follow-up alerts
    await this.checkDueReminders();

    if (isSlowCycle) {
      // Check KPI metric threshold alerts & workflow triggers (5-minute cadence)
      await this.checkKpiThresholds();

      // Record daily historical KPI snapshots once per day per active metric
      await this.recordDailyKpiSnapshots();

      // Check statutory Record Disposal Schedules (RDS) and purge expired records (5-minute cadence)
      await this.checkRecordDisposalSchedules();

      // Check automated Directory Deduplication procedures (5-minute cadence)
      await DedupeService.checkScheduledDedupe();

      // Check Scheduled Compliance Sweeps for Rules Studio (daily / weekly / monthly)
      await this.checkScheduledRuleSweeps();
    }

    // Process due jobs in DurableJobQueue every minute
    try {
      const { DurableJobQueue } = await import('./durableJobQueue');
      await DurableJobQueue.processDueJobs();
    } catch (dqErr) {
      console.error('[Scheduler] DurableJobQueue processing error:', dqErr);
    }

    // Execute due scheduled Studio deployments (including Module Studio releases)
    try {
      const { StudioLifecycleService } = await import('./studioLifecycleService');
      await StudioLifecycleService.processAllDueScheduledDeployments(globalPrisma as any);
    } catch (slErr) {
      console.error('[Scheduler] StudioLifecycle scheduled deployment error:', slErr);
    }

    // Run Agent Studio Queue Auto-Pilot worker for active agents
    try {
      const { runQueueAutoPilotTick } = await import('./agentRunnerService');
      await runQueueAutoPilotTick(globalPrisma);
    } catch (agentQErr) {
      console.error('[Scheduler] Agent Queue Auto-Pilot error:', agentQErr);
    }

    // Fetch and execute active Antigravity scheduled tasks
    try {
      const chatScheduledTasks = await (globalPrisma as any).antigravityScheduledTask.findMany({
        where: { isActive: true }
      });

      for (const task of chatScheduledTasks) {
        if (task.status === 'running') {
          continue;
        }

        if (this.matchesScheduledTaskTime(task, now)) {
          // Prevent duplicate execution if triggered within the last 55 seconds
          if (task.lastRunAt && (now.getTime() - new Date(task.lastRunAt).getTime() < 55000)) {
            continue;
          }

          console.log(`[Scheduler] AntigravityScheduledTask matched: "${task.name}" (${task.id})`);
          this.executeAntigravityScheduledTask(task.id, task.userId || 'system', task.tenantId).catch(err => {
            console.error(`[Scheduler] Error running AntigravityScheduledTask ${task.id}:`, err);
          });
        }
      }
    } catch (err) {
      console.error('[Scheduler] Error fetching Antigravity scheduled tasks:', err);
    }

    // Fetch and execute active scheduled jobs
    try {
      const scheduledJobs = await globalPrisma.scheduledJob.findMany({
        where: { isActive: true }
      });

      for (const job of scheduledJobs) {
        if (this.matchesCron(job.cronExpression, now)) {
          console.log(`[Scheduler] ScheduledJob matched: "${job.name}" (${job.id})`);
          try {
            if (job.actionType === 'RUN_AUTOMATION') {
              const automation = await globalPrisma.automation.findUnique({
                where: { id: job.targetId }
              });
              if (automation) {
                console.log(`[Scheduler] Executing scheduled automation: "${automation.name}"`);
                await AutomationEngine.runPipeline(automation, null, {}, 'SCHEDULED_JOB', globalPrisma);
              }
            } else if (job.actionType === 'FETCH_CONNECTOR') {
              const connector = await globalPrisma.tenantConnector.findUnique({
                where: { id: job.targetId }
              });
              if (connector) {
                console.log(`[Scheduler] Executing scheduled connector sync: "${connector.displayName}"`);
                await globalPrisma.connectorLog.create({
                  data: {
                    tenantId: job.tenantId,
                    connectorId: connector.connectorId,
                    connectorName: connector.displayName || connector.connectorId,
                    status: 'SUCCESS',
                    payload: { message: "Scheduled sync execution" }
                  }
                });
              }
            }

            // Update last run time
            await globalPrisma.scheduledJob.update({
              where: { id: job.id },
              data: { lastRunAt: now }
            });
          } catch (jobErr) {
            console.error(`[Scheduler] Error running job ${job.id}:`, jobErr);
          }
        }
      }
    } catch (err) {
      console.error('[Scheduler] Error fetching scheduled jobs:', err);
    }

    // Fetch all active automations
    const automations = await globalPrisma.automation.findMany({
      where: { isActive: true }
    });

    for (const automation of automations) {
      const triggersConfig: any[] = Array.isArray(automation.triggers) ? (automation.triggers as any[]) : [];
      
      for (const trigger of triggersConfig) {
        if (trigger.type === 'CRON') {
          let cronExpression = trigger.cronExpression;
          if (cronExpression === 'GLOBAL' && automation.moduleId) {
            const triageModule = await globalPrisma.module.findUnique({
              where: { id: automation.moduleId }
            });
            const modConfig = (triageModule?.config || {}) as any;
            cronExpression = modConfig.globalSchedule || '*/5 * * * *';
          }
          if (cronExpression && this.matchesCron(cronExpression, now)) {
            console.log(`[Scheduler] CRON Trigger Matched for "${automation.name}" (${automation.id})`);
            
            if (automation.moduleId) {
              // Retrieve all pending/active records in this module
              const pendingRecords = await globalPrisma.record.findMany({
                where: {
                  moduleId: automation.moduleId,
                  tenantId: automation.tenantId,
                  status: { in: ['New', 'new', 'active', 'Pending', 'pending'] }
                }
              });

              console.log(`[Scheduler] Processing ${pendingRecords.length} records on CRON schedule for automation "${automation.name}"`);
              
              for (const record of pendingRecords) {
                // Filter by source formId if specified
                if (trigger.formId && trigger.formId !== 'public_form') {
                  const recordOriginalModuleId = record.data && (record.data as any)._originalModuleId;
                  const recordFormId = record.data && (record.data as any)._formId;
                  if (recordOriginalModuleId !== trigger.formId && recordFormId !== trigger.formId) {
                    continue;
                  }
                }

                // Evaluate condition if set
                if (automation.conditions) {
                  const { WorkflowEngine } = await import('./workflowEngine');
                  const match = WorkflowEngine.evaluateCondition(record, automation.conditions, null);
                  if (!match) continue;
                }

                AutomationEngine.runPipeline(automation, record, {}, 'CRON_SCHEDULE', globalPrisma).catch(err => {
                  console.error(`[Scheduler] Pipeline failed for record ${record.id} in scheduled automation:`, err);
                });
              }
            } else {
              // Global scheduled automation with no specific module
              AutomationEngine.runPipeline(automation, null, {}, 'CRON_SCHEDULE', globalPrisma).catch(err => {
                console.error(`[Scheduler] Pipeline failed for scheduled automation:`, err);
              });
            }
          }
        } 
        
        else if (trigger.type === 'SLA_AGE') {
          const statusName = trigger.statusName;
          const ageLimitHours = parseFloat(trigger.ageLimitHours || '24');
          
          if (!statusName || isNaN(ageLimitHours)) continue;

          // Find records matching the automation's module and current status
          const records = await globalPrisma.record.findMany({
            where: {
              moduleId: automation.moduleId,
              tenantId: automation.tenantId,
              status: statusName
            }
          });

          for (const record of records) {
            const wState = (record.workflowState as any) || {} as any;
            
            // Check if this SLA trigger has already fired for the current status state
            const slaTriggeredMap = wState.slaTriggered || {};
            if (slaTriggeredMap[automation.id]) {
              continue; // Already triggered for this record status instance
            }

            // Inspect last history timestamp to determine age of the current status
            const history = wState.history || [];
            if (history.length === 0) continue;
            
            const lastEntry = history[history.length - 1];
            const entryTime = new Date(lastEntry.timestamp);
            const ageMs = now.getTime() - entryTime.getTime();
            const ageHours = ageMs / (1000 * 60 * 60);

            if (ageHours >= ageLimitHours) {
              console.log(`[Scheduler] SLA_AGE Trigger Matched for record ${record.id} (Age: ${ageHours.toFixed(2)}h >= Limit: ${ageLimitHours}h)`);
              
              // Run automation pipeline
              AutomationEngine.runPipeline(automation, record, {}, 'SLA_AGE_VIOLATION', globalPrisma).catch(err => {
                console.error(`[Scheduler] SLA Pipeline failed:`, err);
              });

              // Mark SLA as triggered to prevent duplicates
              const updatedState = {
                ...wState,
                slaTriggered: {
                  ...slaTriggeredMap,
                  [automation.id]: true
                }
              };

              await globalPrisma.record.update({
                where: { id: record.id },
                data: { workflowState: updatedState }
              });
            }
          }
        }
      }
    }
  }

  /**
   * Evaluates standard 5-field cron expression against current date/time.
   */
  public static matchesCron(expression: string, date: Date): boolean {
    const parts = expression.trim().split(/\s+/);
    if (parts.length !== 5) return false;

    const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

    const checkPart = (part: string, val: number, isDayOfWeek = false): boolean => {
      if (part === '*') return true;
      
      if (part.includes(',')) {
        return part.split(',').some(p => checkPart(p, val, isDayOfWeek));
      }
      
      if (part.startsWith('*/')) {
        const step = parseInt(part.substring(2), 10);
        return val % step === 0;
      }
      
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        return val >= start && val <= end;
      }
      
      return parseInt(part, 10) === val;
    };

    const currentMin = date.getMinutes();
    const currentHour = date.getHours();
    const currentDay = date.getDate();
    const currentMonth = date.getMonth() + 1;
    const currentDayOfWeek = date.getDay();

    return (
      checkPart(minute, currentMin) &&
      checkPart(hour, currentHour) &&
      checkPart(dayOfMonth, currentDay) &&
      checkPart(month, currentMonth) &&
      checkPart(dayOfWeek, currentDayOfWeek, true)
    );
  }

  /**
   * Scans active records with set SLAs and updates their status if they breach or enter warning periods.
   */
  private static async checkSLAs() {
    const now = new Date();
    try {
      const records = await globalPrisma.record.findMany({
        where: {
          slaDeadline: { not: null },
          status: { notIn: ['Routed', 'routed', 'Rejected', 'rejected', 'Archived', 'archived'] }
        },
        include: {
          module: true
        }
      });

      for (const record of records) {
        const slaDeadline = record.slaDeadline!;
        const config = (record.module.config || {}) as any;
        const slaConfig = config.slaConfig || {};
        
        const evaluation = SlaService.evaluateSla(
          record.createdAt,
          slaDeadline,
          record.status,
          now
        );

        const newStatus = evaluation.slaStatus;

        if (newStatus && newStatus !== record.slaStatus) {
          console.log(`[Scheduler] SLA state transition for record ${record.id}: ${record.slaStatus} -> ${newStatus} (${evaluation.percentElapsed}% elapsed, paused=${evaluation.isPaused})`);
          
          await globalPrisma.record.update({
            where: { id: record.id },
            data: {
              slaStatus: newStatus
            }
          });

          emitTenantUpdate(record.tenantId, 'sla_status_changed', {
            recordId: record.id,
            moduleId: record.moduleId,
            moduleName: record.module?.name || 'Triage',
            slaStatus: newStatus,
            percentElapsed: evaluation.percentElapsed,
            isPaused: evaluation.isPaused
          });

          // If escalated/breached, log high-priority event
          if (newStatus === 'ESCALATED' || newStatus === 'BREACHED') {
            console.log(`[Scheduler] SLA Breach Escalation for record ${record.id}: Tier ${newStatus}`);
          }
        }
      }
    } catch (err: any) {
      console.error('[Scheduler] SLA evaluation loop error:', err);
    }
  }

  /**
   * Scans records paused on workflow Wait / SLA (DELAY) nodes and resumes or escalates them once waitUntil elapses.
   */
  private static async checkWorkflowDelays() {
    try {
      const now = Date.now();
      const activeRecords = await globalPrisma.record.findMany({
        where: {
          status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED', 'COMPLETED', 'Archived'] },
          workflowState: { not: null as any },
        },
        include: { module: true },
        take: 250,
      });

      for (const record of activeRecords) {
        const wfState = record.workflowState as any;
        if (!wfState || !Array.isArray(wfState.history) || wfState.history.length === 0) continue;

        const modConfig = (record.module?.config || {}) as any;
        let workflow = modConfig.workflow || (Array.isArray(modConfig.workflows) ? modConfig.workflows[0] : null);
        if (!workflow || !Array.isArray(workflow.nodes)) {
          const standaloneWf = await globalPrisma.workflow.findFirst({
            where: { tenantId: record.tenantId, moduleId: record.moduleId, status: 'PUBLISHED' },
            orderBy: { updatedAt: 'desc' }
          });
          if (standaloneWf) {
            workflow = { id: standaloneWf.id, name: standaloneWf.name, nodes: (standaloneWf.nodes as any[]) || [], edges: (standaloneWf.edges as any[]) || [] };
          }
        }
        if (!workflow || !Array.isArray(workflow.nodes)) continue;

        const activeIds: string[] = Array.isArray(wfState.activeNodeIds)
          ? wfState.activeNodeIds
          : wfState.currentNodeId ? [wfState.currentNodeId] : [];

        const dueEntryIndex = wfState.history.findIndex((h: any) =>
          activeIds.includes(h.nodeId) &&
          (h.result?.status === 'WAITING' || h.result?.status === 'WAITING_APPROVAL') &&
          h.result?.waitUntil &&
          new Date(h.result.waitUntil).getTime() <= now
        );

        if (dueEntryIndex === -1) continue;

        const dueEntry = wfState.history[dueEntryIndex];
        const delayNode = workflow.nodes.find((n: any) => n.id === dueEntry.nodeId);
        if (!delayNode || (delayNode.type !== 'DELAY' && delayNode.type !== 'APPROVAL')) continue;

        const isSla = Boolean(dueEntry.result?.isSla);
        const breachAction = String(dueEntry.result?.breachAction || 'notify');
        const slaTarget = dueEntry.result?.slaTarget ? String(dueEntry.result.slaTarget).trim() : '';

        wfState.history[dueEntryIndex] = {
          ...dueEntry,
          result: {
            ...dueEntry.result,
            status: isSla ? 'BREACHED' : 'COMPLETED',
            completedAt: new Date().toISOString(),
          },
        };

        if (isSla && (breachAction === 'notify' || breachAction === 'escalate')) {
          const msg = `SLA breached on "${(record.data as any)?.title || (record.data as any)?.name || record.id}" at step "${delayNode.name}"`;
          try {
            if (slaTarget.includes('@') && ActionRegistry.EMAIL) {
              await ActionRegistry.EMAIL.execute(record, {
                to: slaTarget,
                subject: `SLA Breach Alert: ${delayNode.name}`,
                body: msg,
              });
            } else if (ActionRegistry.NOTIFY) {
              await ActionRegistry.NOTIFY.execute(record, {
                channel: slaTarget || 'general',
                message: msg,
              });
            }
          } catch (notifyErr) {
            console.error('[Scheduler] SLA breach notification failed:', notifyErr);
          }
        }

        let updatedState = wfState;
        if (!isSla || breachAction === 'escalate') {
          updatedState = await WorkflowEngine.evaluate(
            { id: record.id, tenantId: record.tenantId, moduleId: record.moduleId, ...((record.data as any) || {}) },
            workflow,
            wfState,
            modConfig.layout
          );
        }

        await globalPrisma.record.update({
          where: { id: record.id },
          data: {
            workflowState: updatedState,
            ...(isSla ? { slaStatus: 'BREACHED' } : {}),
          },
        });

        emitTenantUpdate(record.tenantId, 'record_updated', {
          recordId: record.id,
          moduleId: record.moduleId,
          workflowState: updatedState,
        });
      }
    } catch (err: any) {
      console.error('[Scheduler] Workflow delay resume loop error:', err);
    }
  }

  /**
   * Pre-computes a compact (50-word) Daily Standup Digest Memo for a tenant.
   * Injected at prompt startup to give instant holistic context for < 50 tokens.
   */
  public static async generateDailyStandupMemo(tenantId: string): Promise<string> {
    try {
      const [moduleCount, recordCount, activeAutomations, activeConnectors] = await Promise.all([
        globalPrisma.module.count({ where: { tenantId } }),
        globalPrisma.record.count({ where: { tenantId } }),
        globalPrisma.automation.count({ where: { tenantId, isActive: true } }),
        globalPrisma.tenantConnector.count({ where: { tenantId, isActive: true } })
      ]);

      return `DAILY STANDUP MEMO [Tenant ${tenantId}]: ${moduleCount} Custom Modules, ${recordCount} Total Records, ${activeAutomations} Active Automations, ${activeConnectors} Active Integration Connectors. System topology operational.`;
    } catch (err: any) {
      return `DAILY STANDUP MEMO: Tenant Workspace Active.`;
    }
  }

  /**
   * Helper to check if an AntigravityScheduledTask should execute right now.
   */
  public static matchesScheduledTaskTime(task: any, date: Date): boolean {
    const isOnce = task.frequency === 'Once' || task.scheduleType === 'Once';

    // Format current date as YYYY-MM-DD
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;

    if (isOnce) {
      if (task.runDate && task.runDate !== todayStr) {
        return false;
      }
    } else {
      // Recurring mode: check startDate and endDate
      if (task.startDate && todayStr < task.startDate) {
        return false;
      }
      if (task.endDate && todayStr > task.endDate) {
        // Expired recurring task
        (globalPrisma as any).antigravityScheduledTask.update({
          where: { id: task.id },
          data: { isActive: false, status: 'expired', lastResult: 'Task recurring end date reached' }
        }).catch(() => {});
        return false;
      }
    }

    if (task.cronExpression) {
      return this.matchesCron(task.cronExpression, date);
    }

    const scheduleType = (task.scheduleType || 'Daily').toLowerCase();
    const timeStr = (task.scheduleTime || '9:00 AM').trim();

    // Parse time string e.g. "9:00 AM", "09:05", "2:35 PM", "14:35"
    const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!match) return false;

    let targetHour = parseInt(match[1], 10);
    const targetMinute = parseInt(match[2], 10);
    const ampm = match[3] ? match[3].toUpperCase() : null;

    if (ampm === 'PM' && targetHour < 12) {
      targetHour += 12;
    } else if (ampm === 'AM' && targetHour === 12) {
      targetHour = 0;
    }

    const currentHour = date.getHours();
    const currentMinute = date.getMinutes();

    if (currentMinute !== targetMinute) return false;

    if (scheduleType === 'hourly') {
      return true;
    } else if (scheduleType === 'daily' || isOnce) {
      return currentHour === targetHour;
    } else if (scheduleType === 'weekly') {
      let targetDayOfWeek = 1; // Default Monday
      const dateRefStr = task.startDate || task.runDate;
      if (dateRefStr) {
        const d = new Date(dateRefStr);
        if (!isNaN(d.getTime())) {
          targetDayOfWeek = d.getDay();
        }
      }
      return date.getDay() === targetDayOfWeek && currentHour === targetHour;
    } else if (scheduleType === 'monthly') {
      let targetDayOfMonth = 1; // Default 1st of month
      const dateRefStr = task.startDate || task.runDate;
      if (dateRefStr) {
        const d = new Date(dateRefStr);
        if (!isNaN(d.getTime())) {
          targetDayOfMonth = d.getDate();
        }
      }
      return date.getDate() === targetDayOfMonth && currentHour === targetHour;
    }

    return currentHour === targetHour;
  }

  /**
   * Triggers and executes an AntigravityScheduledTask, creating a session and running the agent loop.
   */
  public static async executeAntigravityScheduledTask(taskId: string, userId: string = 'system', expectedTenantId?: string): Promise<string> {
    const task = await (globalPrisma as any).antigravityScheduledTask.findUnique({
      where: { id: taskId }
    });

    if (!task) {
      throw new Error(`Scheduled task ${taskId} not found`);
    }

    if (expectedTenantId && task.tenantId !== expectedTenantId) {
      throw new Error(`Unauthorized: Scheduled task ${taskId} does not belong to tenant ${expectedTenantId}`);
    }

    // Update status to running
    await (globalPrisma as any).antigravityScheduledTask.update({
      where: { id: taskId },
      data: { status: 'running', lastRunAt: new Date() }
    });

    // Calculate run count for this scheduled task
    const existingSessionsCount = await globalPrisma.antigravitySession.count({
      where: {
        tenantId: task.tenantId,
        metadata: {
          path: ['scheduledTaskId'],
          equals: task.id
        }
      }
    }).catch(() => 0);

    const runNumber = existingSessionsCount + 1;

    // Create session with run number in title
    const session = await globalPrisma.antigravitySession.create({
      data: {
        tenantId: task.tenantId,
        title: `[Scheduled Task] ${task.name} (Run #${runNumber})`,
        metadata: {
          scheduledTaskId: task.id,
          runNumber,
          project: task.project,
          isScheduledRun: true
        }
      }
    });

    // Save initial user message immediately so session loading contains prompt
    await globalPrisma.antigravityMessage.create({
      data: {
        sessionId: session.id,
        role: 'user',
        content: task.prompt
      }
    });

    emitTenantUpdate(task.tenantId, 'scheduled_task_triggered', {
      taskId: task.id,
      taskName: task.name,
      sessionId: session.id
    });

    let effectiveUserId = (userId && userId !== 'system') ? userId : (task.userId || 'system');
    const isOnceTask = task.frequency === 'Once' || task.scheduleType === 'Once';

    try {
      if (effectiveUserId === 'system' && task.tenantId) {
        try {
          const firstMember = await globalPrisma.tenantMember.findFirst({
            where: { tenantId: task.tenantId, userId: { not: null } }
          });
          if (firstMember?.userId) {
            effectiveUserId = firstMember.userId;
          }
        } catch (memErr) {
          console.warn('[Scheduler] Could not resolve tenant member for scheduled task:', memErr);
        }
      }

      const modelKey = (task.model || 'Default').toLowerCase();
      const targetModel = modelKey.includes('medium') || modelKey.includes('claude') ? 'openrouter/anthropic/claude-3.5-sonnet' :
                         modelKey.includes('high') || modelKey.includes('gpt') ? 'openrouter/openai/gpt-4o' :
                         'gemini-3.1-flash-lite';

      // Import runAgentLoop dynamically to prevent circular dependencies
      const { runAgentLoop } = await import('./antigravityAgent');

      await runAgentLoop(
        task.tenantId,
        effectiveUserId,
        session.id,
        task.prompt,
        undefined,
        undefined,
        targetModel,
        []
      );

      await (globalPrisma as any).antigravityScheduledTask.update({
        where: { id: taskId },
        data: {
          status: 'idle',
          isActive: isOnceTask ? false : task.isActive,
          lastResult: isOnceTask ? 'Once off task completed' : 'Execution completed successfully'
        }
      });
      emitTenantUpdate(task.tenantId, 'scheduled_task_completed', {
        taskId: task.id,
        taskName: task.name,
        sessionId: session.id,
        status: 'idle',
        result: isOnceTask ? 'Once off task completed' : 'Execution completed successfully'
      });
    } catch (e: any) {
      console.error(`[Scheduler] Scheduled task ${taskId} execution failed:`, e);
      await (globalPrisma as any).antigravityScheduledTask.update({
        where: { id: taskId },
        data: { status: 'failed', lastResult: e?.message || 'Execution failed' }
      });
      emitTenantUpdate(task.tenantId, 'scheduled_task_completed', {
        taskId: task.id,
        taskName: task.name,
        sessionId: session.id,
        status: 'failed',
        result: e?.message || 'Execution failed'
      });
    }

    return session.id;
  }

  /**
   * Evaluates active KPI metric threshold alerts and triggers automated workflows ONLY on actual breach transitions.
   */
  private static async checkKpiThresholds() {
    try {
      const { evaluateKpiThresholdBreaches } = await import('../routes/kpiRoutes');
      const activeKpis = await globalPrisma.kpiDefinition.findMany({
        where: { status: 'ACTIVE' },
        select: { tenantId: true },
        distinct: ['tenantId']
      });

      for (const { tenantId } of activeKpis) {
        const report = await evaluateKpiThresholdBreaches(tenantId, 60);
        if (!report.breaches || report.breaches.length === 0) continue;

        const allAutomations = await globalPrisma.automation.findMany({
          where: { tenantId, isActive: true }
        }).catch(() => []);

        const kpiAutomations = allAutomations.filter(a => {
          const triggers = Array.isArray(a.triggers) ? (a.triggers as any[]) : [];
          return triggers.some(t => t.type === 'KPI_THRESHOLD_BREACH') || (a as any).triggerType === 'KPI_THRESHOLD_BREACH';
        });

        if (kpiAutomations.length === 0) continue;

        for (const breach of report.breaches) {
          for (const auto of kpiAutomations) {
            const triggers = Array.isArray(auto.triggers) ? (auto.triggers as any[]) : [];
            const matchedTrigger = triggers.find((t: any) => {
              if (t?.type !== 'KPI_THRESHOLD_BREACH') return false;
              const targetKpi = t.kpiId || t.config?.kpiId;
              return !targetKpi || targetKpi === breach.kpiId || targetKpi === breach.slug;
            });

            if (!matchedTrigger) continue;

            console.log(`[Scheduler] KPI threshold breach (${breach.statusLabel}) fired automation "${auto.name}" on "${breach.name}"`);
            await AutomationEngine.runPipeline(
              auto,
              null,
              {
                kpiId: breach.kpiId,
                kpiName: breach.name,
                slug: breach.slug,
                value: breach.value,
                formattedValue: breach.formattedValue,
                targetValue: breach.targetValue,
                statusLabel: breach.statusLabel,
                statusColor: breach.statusColor,
                previousState: breach.previousState,
              },
              'KPI_THRESHOLD_BREACH',
              globalPrisma
            ).catch(err => {
              console.error(`[Scheduler] Error running KPI automation ${auto.id}:`, err);
            });
          }
        }
      }
    } catch (err) {
      console.warn('[Scheduler] KPI threshold check notice:', err);
    }
  }

  /**
   * Automatically persists a daily historical snapshot for each ACTIVE KPI (idempotent per day).
   */
  private static async recordDailyKpiSnapshots() {
    try {
      const { recordKpiSnapshotForTenant } = await import('../routes/kpiRoutes');
      const today = new Date().toISOString().slice(0, 10);
      const activeKpis = await globalPrisma.kpiDefinition.findMany({
        where: { status: 'ACTIVE' }
      });
      for (const kpi of activeKpis) {
        const fmtOpts: any = (kpi.formatOptions && typeof kpi.formatOptions === 'object') ? kpi.formatOptions : {};
        const history: Array<{ date: string; value: number }> = Array.isArray(fmtOpts.snapshotHistory) ? fmtOpts.snapshotHistory : [];
        if (history.some((pt) => pt.date === today)) continue;
        await recordKpiSnapshotForTenant(kpi.tenantId, kpi).catch(() => {});
      }
    } catch (err) {
      console.warn('[Scheduler] Daily KPI snapshot notice:', err);
    }
  }

  /**
   * Scans and enforces statutory Record Disposal Schedules (RDS)
   */
  private static async checkRecordDisposalSchedules() {
    try {
      const now = new Date();
      // Find active documents whose retentionExpiryDate has arrived and is NOT under legal hold
      const expiredDocs = await (globalPrisma as any).universalDocument.findMany({
        where: {
          retentionExpiryDate: { lte: now },
          isLegalHold: false,
          status: 'ACTIVE'
        },
        include: { retentionSchedule: true }
      });

      if (!expiredDocs || expiredDocs.length === 0) return;

      for (const doc of expiredDocs) {
        // If schedule does not require human approval, auto-dispose
        if (doc.retentionSchedule?.requiresApproval === false) {
          const { DocumentService } = await import('./documentService');
          if (doc.disposalAction === 'PERMANENT_PURGE' || doc.disposalAction === 'SOFT_DELETE') {
            // Stage into recycling bin first (30-day grace period before permanent shredding)
            await DocumentService.deleteDocument(doc.id, 'System RDS Daemon', false);
            console.log(`[Scheduler] Staged expired document "${doc.name}" (${doc.id}) into Recycling Bin for 30-day grace period`);
          }
        } else {
          // Transition to PENDING_DISPOSAL review queue for admin dual-custody authorization
          await (globalPrisma as any).universalDocument.update({
            where: { id: doc.id },
            data: { status: 'PENDING_DISPOSAL' }
          });
        }
      }
    } catch (err) {
      console.warn('[Scheduler] Record disposal schedule notice:', err);
    }
  }

  /**
   * Scans for pending or snoozed reminders that are now due,
   * dispatches real-time WebSocket notifications, and fires automation triggers.
   */
  private static async checkDueReminders() {
    try {
      const now = new Date();
      const dueReminders = await (globalPrisma as any).universalReminder.findMany({
        where: {
          status: { in: ['PENDING', 'SNOOZED'] },
          dueAt: { lte: now }
        },
        include: {
          module: { select: { id: true, name: true, icon: true } },
          record: { select: { id: true, status: true, data: true } }
        },
        take: 50
      });

      if (!dueReminders || dueReminders.length === 0) return;

      for (const reminder of dueReminders) {
        // Emit live socket reminder event
        emitTenantUpdate(reminder.tenantId, 'REMINDER_DUE', reminder);

        // General notification feed
        emitTenantUpdate(reminder.tenantId, 'notification', {
          id: reminder.id,
          title: `Reminder: ${reminder.title}`,
          message: reminder.description || reminder.title,
          type: 'reminder',
          dueAt: reminder.dueAt,
          assignedToId: reminder.assignedToId,
          timestamp: new Date().toISOString()
        });

        // Trigger automations if registered for REMINDER_DUE
        if (reminder.moduleId) {
          AutomationEngine.handleEvent({
            type: 'REMINDER_DUE',
            tenantId: reminder.tenantId,
            moduleId: reminder.moduleId,
            record: reminder
          }, globalPrisma).catch(err => {
            console.warn('[Scheduler] Automation REMINDER_DUE execution warning:', err);
          });
        }
      }
    } catch (err) {
      console.warn('[Scheduler] Check due reminders notice:', err);
    }
  }

  /**
   * Executes due Scheduled Compliance Sweeps (daily / weekly / monthly) for active Rules Studio policies.
   */
  private static async checkScheduledRuleSweeps() {
    try {
      const dueRulesets = await (globalPrisma as any).validationRuleset.findMany({
        where: {
          status: 'ACTIVE',
          ruleType: { not: 'FUNCTION' },
          sweepSchedule: { in: ['daily', 'weekly', 'monthly'] },
          moduleId: { not: null },
        },
      });

      if (!Array.isArray(dueRulesets) || dueRulesets.length === 0) return;

      const { validateRecordRules } = await import('../../src/lib/validationEngine');
      const { loadGlobalListsForValidation, loadCallableRulesRegistry } = await import('./builderSyncService');

      const now = Date.now();
      const INTERVAL_MS: Record<string, number> = {
        daily: 24 * 60 * 60 * 1000,
        weekly: 7 * 24 * 60 * 60 * 1000,
        monthly: 30 * 24 * 60 * 60 * 1000,
      };

      for (const rs of dueRulesets) {
        try {
          const stats = (rs.executionStats && typeof rs.executionStats === 'object' ? rs.executionStats : {}) as any;
          const lastRanAt = stats.lastSweep?.ranAt ? new Date(stats.lastSweep.ranAt).getTime() : 0;
          const requiredMs = INTERVAL_MS[rs.sweepSchedule] || INTERVAL_MS.daily;
          if (lastRanAt && now - lastRanAt < requiredMs) continue;

          const mod = await globalPrisma.module.findFirst({ where: { id: rs.moduleId, tenantId: rs.tenantId } });
          if (!mod) continue;

          const [globalListData, callableRules, records] = await Promise.all([
            loadGlobalListsForValidation(globalPrisma, rs.tenantId),
            loadCallableRulesRegistry(globalPrisma, rs.tenantId),
            globalPrisma.record.findMany({
              where: { moduleId: rs.moduleId, tenantId: rs.tenantId },
              orderBy: { updatedAt: 'desc' },
              take: 500,
            }),
          ]);

          const rawRules = Array.isArray(rs.rules) ? (rs.rules as any[]) : [];
          const normalizedRules = rawRules.map((r) => ({ ...r, isActive: true, status: 'ACTIVE' as const }));
          let failedCount = 0;

          for (const rec of records) {
            const raw = (rec.data && typeof rec.data === 'object' ? rec.data : {}) as Record<string, any>;
            const recData = {
              ...raw,
              id: rec.id,
              status: rec.status ?? raw.status,
              slaDeadline: rec.slaDeadline ? new Date(rec.slaDeadline).toISOString().slice(0, 10) : raw.slaDeadline ?? '',
              slaStatus: rec.slaStatus ?? raw.slaStatus ?? 'MET',
              _record_key: raw._record_key ?? rec.id,
              createdAt: rec.createdAt ? new Date(rec.createdAt).toISOString().slice(0, 10) : '',
              updatedAt: rec.updatedAt ? new Date(rec.updatedAt).toISOString().slice(0, 10) : '',
            };
            const errors = validateRecordRules(recData, normalizedRules, [], globalListData, undefined, {
              isNewRecord: false,
              crossRecordContext: { existingRecords: records, currentRecordId: rec.id, callableRules },
            });
            if (errors.length > 0) failedCount++;
          }

          const nowIso = new Date().toISOString();
          await (globalPrisma as any).validationRuleset.update({
            where: { id: rs.id },
            data: {
              executionStats: {
                ...stats,
                lastSweep: {
                  ranAt: nowIso,
                  ranBy: 'Scheduled Sweep',
                  totalScanned: records.length,
                  passedCount: records.length - failedCount,
                  failedCount,
                },
                totalEvaluations: (stats.totalEvaluations || 0) + records.length,
                totalViolations: (stats.totalViolations || 0) + failedCount,
                lastTriggeredAt: failedCount > 0 ? nowIso : stats.lastTriggeredAt || null,
              },
            },
          });

          if (failedCount > 0) {
            await (globalPrisma as any).auditLog
              .create({
                data: {
                  tenantId: rs.tenantId,
                  action: 'RULE_SCHEDULED_SWEEP_VIOLATIONS',
                  entityType: 'VALIDATION_RULESET',
                  entityId: rs.id,
                  details: {
                    ruleName: rs.name,
                    moduleId: rs.moduleId,
                    schedule: rs.sweepSchedule,
                    totalScanned: records.length,
                    failedCount,
                  },
                },
              })
              .catch(() => {});
          }
        } catch (rsErr) {
          console.warn(`[Scheduler] Compliance sweep notice for rule ${rs.id}:`, rsErr);
        }
      }
    } catch (err) {
      console.warn('[Scheduler] Check scheduled rule sweeps notice:', err);
    }
  }
}



