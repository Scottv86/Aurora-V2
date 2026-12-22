import { WorkflowEngine } from './workflowEngine';
import { getScopedPrisma } from '../lib/prisma';
import { redactSensitivePayload } from '../lib/workflowSecurity';
import { validateRecordRules, evaluateRuleWithTrace } from '../../src/lib/validationEngine';
import { loadGlobalListsForValidation } from './builderSyncService';
import { resolveAction } from '../workflow/actions/core';
import { executeKpiEvaluation } from '../routes/kpiRoutes';

export interface AutomationAction {
  id?: string;
  type: 
    | 'CREATE_RECORD' 
    | 'UPDATE_RECORD' 
    | 'GET_RECORD' 
    | 'SEND_EMAIL' 
    | 'SEND_INTERNAL_PING' 
    | 'SLACK'
    | 'SET_ASSIGNEE'
    | 'ADD_PARTICIPANT'
    | 'REMOVE_PARTICIPANT'
    | 'IF_CONDITION'
    | 'SWITCH_CASE'
    | 'LOOP_FOREACH'
    | 'DELAY'
    | 'AI_SUMMARIZE'
    | 'GEMINI_PROMPT'
    | 'AI_AGENT'
    | 'INVOKE_AGENT'
    | 'GENERATE_PDF'
    | 'GOOGLE_SHEETS_SYNC'
    | 'STRIPE_PAYMENT_LINK'
    | 'CREATE_REMINDER'
    | 'COMPLETE_REMINDER'
    | 'CREATE_NOTE'
    | 'PIN_RECORD_NOTE'
    | 'ROUTE_TO_MODULE'
    | 'WEBHOOK'
    | 'ALLOCATE_SERVICE_DESK_SESSION'
    | 'SEND_SERVICE_DESK_MESSAGE'
    | string;
  config: any;
}

export interface AutomationContext {
  trigger: {
    type: string;
    record: any;
  };
  inputs: Record<string, any>;
  steps: Record<string, { output: any }>;
  kpi?: Record<string, {
    value: number;
    formatted: string;
    target?: number;
    status: string;
    statusColor: string;
    name: string;
  }>;
  loop?: {
    item: any;
    index: number;
  };
}

export class AutomationEngine {
  /**
   * Entrypoint for Global List lifecycle events (row created/updated/retired, scheduled replacement, connector sync).
   */
  static async handleListEvent(
    event: {
      type: 'LIST_ROW_CREATED' | 'LIST_ROW_UPDATED' | 'LIST_ROW_RETIRED' | 'LIST_REPLACEMENT_SCHEDULED' | 'LIST_REPLACEMENT_ACTIVATED' | 'LIST_CONNECTOR_SYNCED';
      tenantId: string;
      listId: string;
      listName: string;
      row?: any;
      metadata?: any;
    },
    db: any
  ) {
    try {
      const automations = await db.automation.findMany({
        where: {
          tenantId: event.tenantId,
          isActive: true,
        },
      });

      for (const automation of automations) {
        const triggersConfig = Array.isArray(automation.triggers) ? automation.triggers : [];
        const matchingTrigger = triggersConfig.find((t: any) => {
          if (t.type !== event.type && !(t.type === 'LIST_EVENT' && t.on === event.type)) return false;
          if (t.listId && t.listId !== event.listId && t.listId !== 'ANY') return false;
          return true;
        });

        if (matchingTrigger) {
          console.log(`[AutomationEngine] Firing list automation "${automation.name}" on ${event.type} (${event.listName})`);
          const syntheticRecord = {
            id: event.row?.id || event.listId,
            listId: event.listId,
            listName: event.listName,
            data: event.row?.data || {},
            validFrom: event.row?.validFrom || event.row?.valid_from || null,
            validTo: event.row?.validTo || event.row?.valid_to || null,
            ...(event.metadata || {}),
          };
          await this.runPipeline(automation, syntheticRecord, event.metadata || {}, event.type, db);
        }
      }
    } catch (err) {
      console.error('[AutomationEngine] handleListEvent error:', err);
    }
  }

  /**
   * Entrypoint for Test Studio run lifecycle events (TEST_RUN_FAILED | TEST_RUN_PASSED).
   */
  static async handleTestEvent(
    event: {
      type: 'TEST_RUN_FAILED' | 'TEST_RUN_PASSED';
      tenantId: string;
      suiteId: string;
      suiteName: string;
      runId: string;
      environment: string;
      passedCases: number;
      failedCases: number;
      totalCases: number;
    },
    db: any
  ) {
    try {
      const automations = await db.automation.findMany({
        where: {
          tenantId: event.tenantId,
          isActive: true,
        },
      });

      for (const automation of automations) {
        const triggersConfig = Array.isArray(automation.triggers) ? automation.triggers : [];
        const matchingTrigger = triggersConfig.find((t: any) => {
          if (t.type !== event.type) return false;
          if (t.suiteId && t.suiteId !== event.suiteId && t.suiteId !== 'ANY') return false;
          return true;
        });

        if (matchingTrigger) {
          console.log(`[AutomationEngine] Firing test automation "${automation.name}" on ${event.type} (${event.suiteName})`);
          const syntheticRecord = {
            id: event.runId,
            suiteId: event.suiteId,
            suiteName: event.suiteName,
            runId: event.runId,
            environment: event.environment,
            status: event.type === 'TEST_RUN_FAILED' ? 'FAILED' : 'PASSED',
            passedCases: event.passedCases,
            failedCases: event.failedCases,
            totalCases: event.totalCases,
            data: {
              suiteName: event.suiteName,
              environment: event.environment,
              passedCases: event.passedCases,
              failedCases: event.failedCases,
              totalCases: event.totalCases,
              runId: event.runId,
            },
          };
          await this.runPipeline(automation, syntheticRecord, { testEvent: event }, event.type, db);
        }
      }
    } catch (err) {
      console.error('[AutomationEngine] handleTestEvent error:', err);
    }
  }

  /**
   * Main entrypoint for database event triggers.
   */
  static async handleEvent(
    event: { type: string; tenantId: string; moduleId: string; record: any; metadata?: any },
    db: any
  ) {
    try {
      console.log(`[AutomationEngine] Handling event ${event.type} for module ${event.moduleId}`);
      
      const automations = await db.automation.findMany({
        where: {
          tenantId: event.tenantId,
          isActive: true,
          moduleId: event.moduleId
        }
      });

      console.log(`[AutomationEngine] Found ${automations.length} active automations for module ${event.moduleId}`);

      for (const automation of automations) {
        const triggersConfig = Array.isArray(automation.triggers) ? automation.triggers : [];
        const matchingTrigger = triggersConfig.find((t: any) => {
          if (t.type === 'MODULE_EVENT' && t.on === event.type) return true;
          if (t.type === 'STATUS_CHANGED' && event.type === 'STATUS_CHANGED') {
            const fromMatch = !t.fromStatus || t.fromStatus === event.metadata?.fromStatus;
            const toMatch = !t.toStatus || t.toStatus === event.metadata?.toStatus;
            return fromMatch && toMatch;
          }
          if (t.type === 'ASSIGNEE_CHANGED' && event.type === 'ASSIGNEE_CHANGED') return true;
          if (t.type === 'PARTICIPANTS_CHANGED' && event.type === 'PARTICIPANTS_CHANGED') return true;
          if (t.type === 'RELATION_LINKED' && event.type === 'RELATION_LINKED') {
            return !t.linkedModuleId || t.linkedModuleId === event.metadata?.linkedModuleId;
          }
          if (t.type === 'USER_MENTIONED' && event.type === 'USER_MENTIONED') return true;
          if (t.type === 'FORM_SUBMITTED' && event.type === 'FORM_SUBMITTED') {
            return !t.formId || t.formId === 'public_form' || t.formId === event.metadata?.formId;
          }
          if (
            [
              'SERVICE_DESK_SESSION_STARTED',
              'SERVICE_DESK_ALLOCATED',
              'SERVICE_DESK_ESCALATED',
              'SERVICE_DESK_RESOLVED'
            ].includes(t.type) &&
            t.type === event.type
          ) {
            return true;
          }
          return false;
        });
        
        if (!matchingTrigger) continue;

        console.log(`[AutomationEngine] Trigger matched for automation "${automation.name}" (${automation.id})`);

        const isMatched = WorkflowEngine.evaluateCondition(
          event.record,
          automation.conditions,
          null
        );

        if (!isMatched) {
          console.log(`[AutomationEngine] Conditions did not match for automation "${automation.name}". Skipping.`);
          continue;
        }

        // Enforce optional Rules Studio Precondition Guard (inputs.validationRulesetId)
        const guardRulesetId = (automation as any)?.inputs?.validationRulesetId;
        if (guardRulesetId && db) {
          try {
            const guardRuleset = await db.validationRuleset.findFirst({
              where: { id: String(guardRulesetId), tenantId: event.tenantId },
            });
            if (guardRuleset && guardRuleset.status !== 'DRAFT' && guardRuleset.status !== 'ARCHIVED' && Array.isArray(guardRuleset.rules)) {
              const globalListData = await loadGlobalListsForValidation(db, event.tenantId);
              const recData = event.record?.data && typeof event.record.data === 'object' ? event.record.data : event.record || {};
              const guardErrors = validateRecordRules(recData, guardRuleset.rules as any[], [], globalListData);
              if (guardErrors.some((e) => e.enforcement === 'block' || e.severity === 'error')) {
                console.log(`[AutomationEngine] Rule guard "${guardRuleset.name}" blocked automation "${automation.name}". Skipping.`);
                continue;
              }
            }
          } catch (guardErr) {
            console.warn('[AutomationEngine] Rule guard check warning:', guardErr);
          }
        }

        this.runPipeline(automation, event.record, {}, 'MODULE_EVENT', db).catch((err) => {
          console.error(`[AutomationEngine] Pipeline failed for automation "${automation.name}":`, err);
        });
      }
    } catch (error) {
      console.error('[AutomationEngine] Error in handleEvent:', error);
    }
  }

  /**
   * Runs the automation pipeline step-by-step.
   */
  static async runPipeline(
    automation: any,
    triggerRecord: any,
    inputs: Record<string, any>,
    triggerSource: string,
    db: any
  ) {
    console.log(`[AutomationEngine] Starting run for automation "${automation.name}" (${automation.id})`);
    
    const actions = (automation.actions as AutomationAction[]) || [];
    const stepLogs: any[] = [];
    
    const mappedTriggerRecord = await this.getMappedRecord(triggerRecord, automation.moduleId, db);

    const context: AutomationContext = {
      trigger: {
        type: triggerSource,
        record: mappedTriggerRecord || triggerRecord
      },
      inputs: inputs || {},
      steps: {},
      kpi: {}
    };

    // Hydrate {{kpi.<slug>.<prop>}} tokens referenced anywhere in this automation's actions
    try {
      if (inputs?.slug && inputs?.value !== undefined) {
        context.kpi![String(inputs.slug)] = {
          value: Number(inputs.value),
          formatted: String(inputs.formattedValue ?? inputs.value),
          target: inputs.targetValue !== undefined ? Number(inputs.targetValue) : undefined,
          status: String(inputs.statusLabel || 'Active'),
          statusColor: String(inputs.statusColor || 'zinc'),
          name: String(inputs.kpiName || inputs.slug),
        };
      }
      const serializedActions = JSON.stringify(actions || []);
      const kpiTokenMatches = Array.from(serializedActions.matchAll(/\{\{\s*kpi\.([a-zA-Z0-9_-]+)\./g)).map((m) => m[1]);
      const uniqueSlugs = Array.from(new Set(kpiTokenMatches)).filter((s) => !context.kpi![s]);
      if (uniqueSlugs.length > 0 && automation.tenantId) {
        const kpis = await db.kpiDefinition.findMany({
          where: {
            tenantId: automation.tenantId,
            OR: [{ slug: { in: uniqueSlugs } }, { id: { in: uniqueSlugs } }]
          }
        }).catch(() => []);
        await Promise.all(
          kpis.map(async (k: any) => {
            const evalRes = await executeKpiEvaluation(automation.tenantId, k);
            const entry = {
              value: evalRes.value,
              formatted: evalRes.formattedValue,
              target: evalRes.targetValue,
              status: evalRes.statusLabel || 'Active',
              statusColor: evalRes.statusColor || 'zinc',
              name: k.name,
            };
            context.kpi![k.slug] = entry;
            context.kpi![k.id] = entry;
          })
        );
      }
    } catch (kpiErr) {
      console.warn('[AutomationEngine] KPI token hydration notice:', kpiErr);
    }

    const run = await db.automationRun.create({
      data: {
        automationId: automation.id,
        tenantId: automation.tenantId,
        status: 'RUNNING',
        triggerSource,
        inputData: {
          ...(inputs || {}),
          triggerRecordId: triggerRecord?.id
        },
        stepLogs: []
      }
    });

    try {
      // Execute the step chain recursively
      await this.executeSteps(actions, context, stepLogs, automation.tenantId, db);

      // Extract targetRecordId if present in any of the route actions
      const routeStep = stepLogs.find((s: any) => s.actionType === 'ROUTE_TO_MODULE' && s.status === 'SUCCESS');
      const targetRecordId = routeStep?.output?.createdRecordId;

      await db.automationRun.update({
        where: { id: run.id },
        data: {
          status: 'SUCCESS',
          completedAt: new Date(),
          stepLogs,
          ...(targetRecordId ? { targetRecordId } : {})
        }
      });
      console.log(`[AutomationEngine] Successfully executed automation "${automation.name}"`);
    } catch (error: any) {
      console.error(`[AutomationEngine] Run failed for automation "${automation.name}":`, error);
      stepLogs.push({
        step: stepLogs.length,
        status: 'FAILED',
        error: error.message || 'Unknown execution error'
      });
      await db.automationRun.update({
        where: { id: run.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: error.message || 'Unknown execution error',
          stepLogs
        }
      });
    }
  }

  /**
   * Executes steps recursively, supporting logical branching and loops.
   */
  private static async executeSteps(
    steps: any[],
    context: AutomationContext,
    stepLogs: any[],
    tenantId: string,
    db: any,
    depth = 0
  ) {
    if (depth > 8) {
      throw new Error('Maximum nested automation control-flow depth (8) exceeded.');
    }
    const scopedDb = tenantId ? getScopedPrisma(tenantId, 'system', true) : db;

    for (let i = 0; i < steps.length; i++) {
      const action = steps[i];
      if (action?.disabled) {
        stepLogs.push({
          step: i,
          actionType: action.type,
          status: 'SKIPPED',
          output: { skipped: true, reason: 'Step is muted/disabled' },
        });
        continue;
      }
      console.log(`[AutomationEngine] Executing action ${action.type}`);
      let output: any = null;
      const maxRetries = Math.min(5, Math.max(0, Number(action.config?.maxRetries || 0)));
      const baseBackoffMs = Math.min(10000, Math.max(250, Number(action.config?.backoffMs || 1000)));
      const onErrorMode = action.onError || action.config?.onError || 'stop';

      let attempt = 0;
      let succeeded = false;
      let lastErr: any = null;

      while (attempt <= maxRetries && !succeeded) {
        attempt++;
        try {
      switch (action.type) {
        case 'AI_AGENT':
        case 'INVOKE_AGENT': {
          const agentId = action.config?.agentId;
          if (!agentId) {
            throw new Error(`${action.type} requires an agentId.`);
          }
          const { runAgentExecution } = await import('./agentRunnerService');
          const triggerRec = context.trigger?.record || {};
          const recFields = triggerRec?.data && typeof triggerRec.data === 'object'
            ? { ...triggerRec.data, id: triggerRec.id, status: triggerRec.status }
            : triggerRec;
          const rawPrompt = String(
            action.config?.promptTemplate ||
            action.config?.prompt ||
            `Review record ${triggerRec?.id || ''} and provide next actions.`
          );
          const resolvedPrompt = rawPrompt.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, path) => {
            const clean = path.trim().replace(/^(trigger\.record\.|record\.)/, '');
            const parts = clean.split('.');
            let val: any = recFields;
            for (const part of parts) {
              if (val == null || part === '__proto__' || part === 'constructor' || part === 'prototype') {
                val = undefined;
                break;
              }
              val = val[part];
            }
            return val !== undefined && val !== null ? String(val) : '';
          });
          const agentRes = await runAgentExecution({
            db: scopedDb,
            tenantId,
            agentId: String(agentId),
            prompt: resolvedPrompt,
            trigger: 'WORKFLOW',
          });
          output = {
            agentId: agentRes.agentId,
            runId: agentRes.id,
            status: agentRes.status,
            content: agentRes.content,
            confidenceScore: agentRes.confidenceScore,
            requiresApproval: agentRes.requiresApproval,
            tokensUsed: agentRes.tokensUsed,
            latencyMs: agentRes.latencyMs,
          };
          if (action.config?.outputVariable) {
            (context as any)[action.config.outputVariable] = agentRes.content;
          }
          break;
        }
        case 'CALL_CONNECTOR': {
          const connectorId = action.config?.connectorId;
          if (!connectorId) {
            throw new Error('CALL_CONNECTOR requires a connectorId.');
          }
          const { executeConnectorRequest } = await import('./connectorExecutionService');
          const rawPayload = action.config?.payload && typeof action.config.payload === 'object'
            ? action.config.payload
            : {};
          const triggerRec = context.trigger?.record || {};
          const recFields = triggerRec?.data && typeof triggerRec.data === 'object' ? { ...triggerRec.data, id: triggerRec.id, status: triggerRec.status } : triggerRec;
          const resolvedPayload: Record<string, any> = {};
          for (const [k, v] of Object.entries(rawPayload)) {
            resolvedPayload[k] = typeof v === 'string'
              ? v.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, path) => {
                  const clean = path.trim().replace(/^(trigger\.record\.|record\.)/, '');
                  const parts = clean.split('.');
                  let val: any = recFields;
                  for (const part of parts) {
                    if (val == null || part === '__proto__' || part === 'constructor' || part === 'prototype') {
                      val = undefined;
                      break;
                    }
                    val = val[part];
                  }
                  return val !== undefined && val !== null ? String(val) : '';
                })
              : v;
          }
          const connRes = await executeConnectorRequest({
            db: scopedDb,
            tenantId,
            connectorId: String(connectorId),
            actionId: action.config?.actionId,
            moduleId: action.config?.moduleId || triggerRec?.moduleId,
            payload: resolvedPayload,
            source: 'automation',
          });
          output = {
            connectorId: connRes.connectorId,
            connectorName: connRes.connectorName,
            httpStatus: connRes.httpStatus,
            durationMs: connRes.durationMs,
            data: connRes.data,
          };
          if (action.config?.outputVariable) {
            (context as any)[action.config.outputVariable] = connRes.data;
          }
          const recId = triggerRec?.id;
          const outMappings = action.config?.outputMappings;
          if (recId && outMappings && typeof outMappings === 'object' && connRes.data && typeof connRes.data === 'object') {
            const existingRec = await scopedDb.record.findFirst({ where: { id: recId, tenantId } });
            if (existingRec) {
              const mergedData = { ...((existingRec.data as any) || {}) };
              let changed = false;
              for (const [srcKey, targetField] of Object.entries(outMappings)) {
                if (targetField && connRes.data[srcKey] !== undefined) {
                  mergedData[String(targetField)] = connRes.data[srcKey];
                  changed = true;
                }
              }
              if (changed) {
                await scopedDb.record.updateMany({ where: { id: existingRec.id, tenantId }, data: { data: mergedData } });
              }
            }
          }
          break;
        }
        case 'RUN_SAVED_QUERY': {
          const queryIdOrSlug = action.config?.savedQueryId || action.config?.querySlug || action.config?.queryId;
          if (!queryIdOrSlug) {
            throw new Error('RUN_SAVED_QUERY requires a savedQueryId or querySlug.');
          }
          const { executeSavedQuery } = await import('./queryExecutionService');
          const rawParams = action.config?.parameters && typeof action.config.parameters === 'object' ? action.config.parameters : {};
          const runtimeParams = this.interpolateObject(rawParams, context);
          const queryRes = await executeSavedQuery({
            db: scopedDb,
            tenantId,
            user: { uid: 'automation-engine', roleId: 'automation', isSuperAdmin: false },
            queryIdOrSlug: String(queryIdOrSlug),
            runtimeParams,
            maxRows: Math.min(500, Number(action.config?.maxRows || 250)),
          });
          output = {
            queryId: queryRes.query.id,
            queryName: queryRes.query.name,
            rowCount: queryRes.rowCount,
            rows: queryRes.rows,
            durationMs: queryRes.durationMs,
          };
          if (action.config?.outputVariable) {
            (context as any)[action.config.outputVariable] = queryRes.rows;
          }
          break;
        }

        case 'EVALUATE_RULE': {
          const rulesetId = action.config?.validationRulesetId || action.config?.ruleId;
          if (!rulesetId || !scopedDb || !tenantId) {
            output = { status: 'SKIPPED', reason: 'No rule ID configured' };
            break;
          }
          const ruleset = await scopedDb.validationRuleset.findFirst({
            where: { id: String(rulesetId), tenantId },
          });
          if (!ruleset || !Array.isArray(ruleset.rules)) {
            output = { status: 'SKIPPED', reason: 'Rule not found in workspace' };
            break;
          }
          const recData =
            context.trigger?.record?.data && typeof context.trigger.record.data === 'object'
              ? { ...context.trigger.record.data, status: context.trigger.record.status }
              : context.trigger?.record || {};
          const globalListData = await loadGlobalListsForValidation(scopedDb, tenantId);
          const mergedOutputs: Record<string, any> = {};
          let allValid = true;
          const errors: string[] = [];
          for (const r of ruleset.rules as any[]) {
            const tr = evaluateRuleWithTrace(r, recData, [], globalListData);
            if (!tr.valid) {
              allValid = false;
              errors.push(tr.overrideMessage || r.errorMessage || 'Rule failed');
            }
            if (tr.outputs) Object.assign(mergedOutputs, tr.outputs);
          }
          (context as any).rule = {
            id: ruleset.id,
            name: ruleset.name,
            valid: allValid,
            blocked: !allValid,
            outputs: mergedOutputs,
            errors,
          };
          output = { status: 'SUCCESS', valid: allValid, outputs: mergedOutputs, errors };
          break;
        }

        case 'IF_CONDITION': {
          const condition = action.config?.condition;
          const thenSteps = Array.isArray(action.config?.thenSteps) ? action.config.thenSteps : [];
          const elseSteps = Array.isArray(action.config?.elseSteps) ? action.config.elseSteps : [];

          const evalCtx = {
            ...(context.trigger?.record || {}),
            steps: context.steps,
            inputs: context.inputs,
            kpi: (context as any).kpi,
            rule: (context as any).rule,
          };
          const isMatched = WorkflowEngine.evaluateCondition(evalCtx, condition, undefined);

          console.log(`[AutomationEngine] IF_CONDITION evaluated to: ${isMatched}`);
          const nestedLogs: any[] = [];
          if (isMatched) {
            await this.executeSteps(thenSteps, context, nestedLogs, tenantId, scopedDb, depth + 1);
          } else {
            await this.executeSteps(elseSteps, context, nestedLogs, tenantId, scopedDb, depth + 1);
          }

          output = { conditionMatched: isMatched, nestedLogs };
          break;
        }

        case 'SWITCH_CASE': {
          const switchValueRaw = action.config?.switchValue;
          const cases = action.config?.cases || {};
          const defaultSteps = Array.isArray(action.config?.defaultSteps) ? action.config.defaultSteps : [];

          const switchValue = this.interpolateString(switchValueRaw || '', context);
          console.log(`[AutomationEngine] SWITCH_CASE switchValue: "${switchValue}"`);

          const targetSteps = Array.isArray(cases[switchValue]) ? cases[switchValue] : defaultSteps;
          const nestedLogs: any[] = [];
          await this.executeSteps(targetSteps, context, nestedLogs, tenantId, scopedDb, depth + 1);

          output = { switchValue, matchedCase: cases[switchValue] ? switchValue : 'default', nestedLogs };
          break;
        }

        case 'LOOP_FOREACH': {
          const arrayPath = action.config?.arrayPath;
          const loopSteps = Array.isArray(action.config?.loopSteps) ? action.config.loopSteps : [];
          const MAX_LOOP_ITEMS = 100;

          const parts = (arrayPath || '').split('.');
          let listVal: any = context;
          for (const part of parts) {
            if (listVal === null || listVal === undefined || part === '__proto__' || part === 'constructor' || part === 'prototype') {
              listVal = undefined;
              break;
            }
            listVal = listVal[part];
          }

          console.log(`[AutomationEngine] LOOP_FOREACH resolved size: ${Array.isArray(listVal) ? listVal.length : 0}`);
          const loopResults: any[] = [];

          if (Array.isArray(listVal)) {
            const capped = listVal.slice(0, MAX_LOOP_ITEMS);
            for (let index = 0; index < capped.length; index++) {
              const item = capped[index];
              const loopContext: AutomationContext = {
                ...context,
                loop: { item, index }
              };
              const nestedLogs: any[] = [];
              await this.executeSteps(loopSteps, loopContext, nestedLogs, tenantId, scopedDb, depth + 1);
              loopResults.push({ index, nestedLogs });
            }
          }

          output = { processedCount: loopResults.length, cappedAt: MAX_LOOP_ITEMS, loopResults };
          break;
        }

        case 'DELAY': {
          const rawSeconds = parseInt(this.interpolateString(String(action.config?.delaySeconds || '0'), context), 10) || 0;
          const safeSeconds = Math.min(30, Math.max(0, rawSeconds));
          if (safeSeconds > 0) {
            await new Promise(resolve => setTimeout(resolve, safeSeconds * 1000));
          }
          output = { requestedSeconds: rawSeconds, sleptSeconds: safeSeconds, capped: rawSeconds > 30 };
          break;
        }

        default: {
          const sharedAction = resolveAction(action.type);
          if (sharedAction) {
            const interpolatedConfig = this.interpolateObject(action.config || {}, context);
            output = await sharedAction.execute(context.trigger.record, interpolatedConfig, {
              tenantId,
              db: scopedDb,
              getMappedRecord: this.getMappedRecord.bind(this),
              generateKeysAndAutonumbers: this.generateKeysAndAutonumbers.bind(this),
            });
            break;
          }
          throw new Error(`Unsupported action type: ${action.type}`);
        }
      }
          succeeded = true;
        } catch (stepErr: any) {
          lastErr = stepErr;
          if (attempt <= maxRetries) {
            const waitMs = Math.min(15000, baseBackoffMs * Math.pow(2, attempt - 1));
            await new Promise((r) => setTimeout(r, waitMs));
          }
        }
      }

      if (!succeeded) {
        const errMsg = lastErr?.message || 'Unknown step error';
        stepLogs.push({
          stepIndex: i,
          actionType: action.type,
          status: 'ERROR',
          attempts: attempt,
          error: errMsg
        });
        if (onErrorMode === 'dead_letter' && tenantId) {
          const { DurableJobQueue } = await import('./durableJobQueue');
          await DurableJobQueue.enqueue({
            tenantId,
            name: `Failed Step: ${action.type}`,
            actionType: action.type,
            payload: redactSensitivePayload({ action, recordId: context.trigger?.record?.id, error: errMsg }),
            maxRetries: 3,
          }).catch(() => {});
          continue;
        }
        if (onErrorMode === 'continue') {
          continue;
        }
        throw lastErr;
      }

      const stepKey = action.id || `step_${i}`;
      context.steps[stepKey] = { output };
      context.steps[String(i)] = { output };
      stepLogs.push({
        stepIndex: i,
        actionType: action.type,
        status: 'SUCCESS',
        attempts: attempt,
        output: redactSensitivePayload(output)
      });
    }
  }

  private static async getMappedRecord(recordObj: any, moduleId: string, db: any) {
    if (!recordObj) return null;
    
    let flatRecord = recordObj;
    if (recordObj.data && typeof recordObj.data === 'object' && !recordObj.hasOwnProperty('__is_flat__')) {
      flatRecord = {
        id: recordObj.id,
        status: recordObj.status,
        ...((recordObj.data as any) || {}),
        __is_flat__: true
      };
    }

    let targetModuleId = moduleId;
    if (!targetModuleId && recordObj && recordObj.id) {
      const dbRecord = await db.record.findUnique({
        where: { id: recordObj.id }
      });
      if (dbRecord) {
        targetModuleId = dbRecord.moduleId;
      }
    }

    if (!targetModuleId) {
      return flatRecord;
    }

    const module = await db.module.findFirst({
      where: { id: targetModuleId }
    });

    if (module && module.config) {
      const config = module.config as any;
      const layout = config.layout || [];
      const flatten = (fields: any[]): any[] => {
        const res: any[] = [];
        (fields || []).forEach(f => {
          res.push(f);
          if (f.fields && Array.isArray(f.fields)) {
            res.push(...flatten(f.fields));
          }
        });
        return res;
      };
      const allFields = flatten(layout);
      const mapped = { ...flatRecord };
      allFields.forEach(f => {
        if (f.id) {
          const val = flatRecord[f.id] !== undefined ? flatRecord[f.id] : (f.name ? flatRecord[f.name] : undefined);
          if (val !== undefined) {
            mapped[f.id] = val;
            if (f.name) {
              mapped[f.name] = val;
            }
          }
        }
      });
      return mapped;
    }

    return flatRecord;
  }

  private static async generateKeysAndAutonumbers(targetModuleId: string, dataObject: Record<string, any>, db: any): Promise<Record<string, any>> {
    const module = await db.module.findFirst({
      where: { id: targetModuleId }
    });

    if (!module || !module.config) return dataObject;

    const config = module.config as any;
    let configChanged = false;
    const updatedConfig = { ...config };
    const finalData = { ...dataObject };

    if (config.recordKeyPrefix) {
      if (!finalData._record_key) {
        const nextNum = config.nextKeyNumber || 1;
        const prefix = config.recordKeyPrefix || '';
        const suffix = config.recordKeySuffix || '';
        const recordKey = `${prefix}-${nextNum}${suffix}`;
        
        finalData._record_key = recordKey;
        updatedConfig.nextKeyNumber = nextNum + 1;
        configChanged = true;
      }
    }

    const processAutonumbersInternal = (obj: any, fields: any[]): boolean => {
      if (!obj || typeof obj !== 'object' || !fields || !Array.isArray(fields)) return false;
      let changed = false;

      const getNextAutonumber = (field: any) => {
        const fieldKey = `_autonumber_${field.id}`;
        const currentNum = updatedConfig[fieldKey] !== undefined ? updatedConfig[fieldKey] : (field.autonumberStart || 1);
        const prefix = field.autonumberPrefix || '';
        const suffix = field.autonumberSuffix || '';
        const digits = field.autonumberDigits || 0;
        const formattedNum = currentNum.toString().padStart(digits, '0');
        
        updatedConfig[fieldKey] = currentNum + 1;
        return `${prefix}${formattedNum}${suffix}`;
      };

      fields.forEach((field: any) => {
        if (field.type === 'autonumber') {
          if (!obj[field.id]) {
            obj[field.id] = getNextAutonumber(field);
            changed = true;
          }
        } else if (field.type === 'repeatableGroup') {
          const arrayVal = obj[field.id];
          if (Array.isArray(arrayVal)) {
            arrayVal.forEach((item: any) => {
              if (item && typeof item === 'object') {
                const itemChanged = processAutonumbersInternal(item, field.fields || []);
                if (itemChanged) changed = true;
              }
            });
          }
        } else if (field.fields && Array.isArray(field.fields)) {
          const nestedObj = obj[field.id];
          if (nestedObj && typeof nestedObj === 'object' && !Array.isArray(nestedObj)) {
            const nestedChanged = processAutonumbersInternal(nestedObj, field.fields);
            if (nestedChanged) changed = true;
          } else {
            const flatChanged = processAutonumbersInternal(obj, field.fields);
            if (flatChanged) changed = true;
          }
        }
      });

      return changed;
    };

    const autonumbersChanged = processAutonumbersInternal(finalData, config.layout || []);
    if (autonumbersChanged) {
      configChanged = true;
    }

    if (configChanged) {
      await db.module.update({
        where: { id: targetModuleId },
        data: { config: updatedConfig }
      });
    }

    return finalData;
  }

  private static interpolateObject(obj: Record<string, any>, context: AutomationContext): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        result[key] = this.interpolateString(value, context);
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        result[key] = this.interpolateObject(value, context);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  private static interpolateString(str: string, context: AutomationContext): string {
    if (!str || typeof str !== 'string') return str;
    
    return str.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, path) => {
      const parts = path.trim().split('.');
      let currentVal: any = context;
      
      for (const part of parts) {
        if (currentVal === null || currentVal === undefined || part === '__proto__' || part === 'constructor' || part === 'prototype') {
          currentVal = undefined;
          break;
        }
        currentVal = currentVal[part];
      }
      
      return currentVal !== undefined && currentVal !== null ? String(currentVal) : '';
    });
  }

  /**
   * Safe server-side dry-run simulator for any Automation pipeline.
   * Evaluates precondition rules & control flow without executing external writes.
   */
  static async simulate(
    automation: any,
    mockInput: Record<string, any>,
    db: any,
    tenantId: string
  ) {
    const WRITE_ACTIONS = new Set([
      'CREATE_RECORD', 'UPDATE_RECORD', 'SEND_EMAIL', 'WEBHOOK', 'SLACK',
      'GOOGLE_SHEETS_SYNC', 'STRIPE_PAYMENT_LINK', 'CALL_CONNECTOR', 'EXECUTE_CONNECTOR',
      'ROUTE_TO_MODULE', 'ROUTE_TO_QUEUE', 'SET_ASSIGNEE', 'CREATE_REMINDER',
      'RUN_AUTOMATION', 'SEND_INTERNAL_PING', 'GENERATE_PDF', 'START_WORKFLOW', 'TRANSITION_WORKFLOW'
    ]);

    const steps: any[] = [];
    const warnings: string[] = [];

    if (automation.conditions && String(automation.conditions).trim()) {
      const condPassed = WorkflowEngine.evaluateCondition(mockInput, automation.conditions, undefined);
      steps.push({
        stepIndex: -1,
        actionType: 'PRECONDITION',
        status: condPassed ? 'PASSED' : 'SKIPPED',
        durationMs: 1,
        output: { condition: automation.conditions, matched: condPassed }
      });
      if (!condPassed) {
        return { success: true, dryRun: true, status: 'SKIPPED', reason: 'Precondition did not match sample input.', preconditionMatched: false, steps, stepLogs: steps, warnings };
      }
    }

    const actions = Array.isArray(automation.actions) ? automation.actions : [];
    const simContext: AutomationContext = {
      trigger: { type: 'DRY_RUN', record: mockInput },
      inputs: mockInput,
      steps: {}
    };

    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      if (action?.disabled) {
        steps.push({
          stepIndex: i,
          actionType: action.type,
          status: 'SKIPPED',
          durationMs: 0,
          output: { skipped: true, reason: 'Step is muted/disabled' },
        });
        continue;
      }
      const t0 = Date.now();
      const interpolated = this.interpolateObject(action.config || {}, simContext);
      if (action.type === 'IF_CONDITION') {
        const matched = WorkflowEngine.evaluateCondition(mockInput, action.config?.condition, undefined);
        steps.push({
          stepIndex: i,
          actionType: action.type,
          status: 'PASSED',
          durationMs: Math.max(1, Date.now() - t0),
          output: { condition: action.config?.condition, matched, branch: matched ? 'then' : 'else' }
        });
      } else if (action.type === 'DELAY') {
        steps.push({
          stepIndex: i,
          actionType: action.type,
          status: 'WAITING',
          durationMs: 1,
          output: { simulatedDelaySeconds: action.config?.delaySeconds || 0 }
        });
      } else {
        const isWrite = WRITE_ACTIONS.has(action.type);
        const simOutput = {
          simulated: true,
          dryRun: true,
          actionType: action.type,
          resolvedConfig: redactSensitivePayload(interpolated),
          message: isWrite ? '[DRY RUN - SIMULATED WRITE] External write intercepted safely.' : 'Action evaluated in dry-run mode.'
        };
        simContext.steps[action.id || `step_${i}`] = { output: simOutput };
        steps.push({
          stepIndex: i,
          actionType: action.type,
          status: isWrite ? 'SIMULATED_WRITE' : 'PASSED',
          durationMs: Math.max(1, Date.now() - t0),
          output: simOutput
        });
      }
    }

    return {
      success: true,
      dryRun: true,
      status: 'SUCCESS',
      preconditionMatched: true,
      steps,
      stepLogs: steps,
      warnings
    };
  }
}
