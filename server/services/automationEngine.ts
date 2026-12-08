import { WorkflowEngine } from './workflowEngine';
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
      type: 'LIST_ROW_CREATED' | 'LIST_ROW_UPDATED' | 'LIST_ROW_RETIRED' | 'LIST_REPLACEMENT_SCHEDULED' | 'LIST_CONNECTOR_SYNCED';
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
          await this.executeAutomation(automation, syntheticRecord, event.type, db);
        }
      }
    } catch (err) {
      console.error('[AutomationEngine] handleListEvent error:', err);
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
    db: any
  ) {
    for (let i = 0; i < steps.length; i++) {
      const action = steps[i];
      console.log(`[AutomationEngine] Executing action ${action.type}`);
      let output: any = null;

      try {
      switch (action.type) {
        case 'RUN_SAVED_QUERY': {
          const queryIdOrSlug = action.config?.savedQueryId || action.config?.querySlug || action.config?.queryId;
          if (!queryIdOrSlug) {
            throw new Error('RUN_SAVED_QUERY requires a savedQueryId or querySlug.');
          }
          const { executeSavedQuery } = await import('./queryExecutionService');
          const runtimeParams = action.config?.parameters || {};
          const queryRes = await executeSavedQuery({
            db,
            tenantId,
            user: { uid: 'automation-engine', roleId: 'admin', isSuperAdmin: true },
            queryIdOrSlug: String(queryIdOrSlug),
            runtimeParams,
            maxRows: Number(action.config?.maxRows || 250),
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

        // Pipeline control-flow primitives (unique to sequential Automation pipelines;
        // Workflows model branching and waits as graph nodes).
        case 'EVALUATE_RULE': {
          const rulesetId = action.config?.validationRulesetId || action.config?.ruleId;
          if (!rulesetId || !db) {
            result = { status: 'SKIPPED', reason: 'No rule ID configured' };
            break;
          }
          const ruleset = await db.validationRuleset.findFirst({
            where: { id: String(rulesetId), tenantId: context.tenantId || context.trigger?.tenantId },
          });
          if (!ruleset || !Array.isArray(ruleset.rules)) {
            result = { status: 'SKIPPED', reason: 'Rule not found' };
            break;
          }
          const recData =
            context.trigger?.record?.data && typeof context.trigger.record.data === 'object'
              ? { ...context.trigger.record.data, status: context.trigger.record.status }
              : context.trigger?.record || {};
          const globalListData = await loadGlobalListsForValidation(
            db,
            context.tenantId || context.trigger?.tenantId || ''
          );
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
          result = { status: 'SUCCESS', valid: allValid, outputs: mergedOutputs, errors };
          break;
        }

        case 'IF_CONDITION': {
          const condition = action.config.condition;
          const thenSteps = action.config.thenSteps || [];
          const elseSteps = action.config.elseSteps || [];

          const isMatched = WorkflowEngine.evaluateCondition(
            context.trigger.record,
            condition,
            null
          );

          console.log(`[AutomationEngine] IF_CONDITION evaluated to: ${isMatched}`);
          const nestedLogs: any[] = [];
          if (isMatched) {
            await this.executeSteps(thenSteps, context, nestedLogs, tenantId, db);
          } else {
            await this.executeSteps(elseSteps, context, nestedLogs, tenantId, db);
          }

          output = { conditionMatched: isMatched, nestedLogs };
          break;
        }

        case 'SWITCH_CASE': {
          const switchValueRaw = action.config.switchValue;
          const cases = action.config.cases || {};
          const defaultSteps = action.config.defaultSteps || [];

          const switchValue = this.interpolateString(switchValueRaw || '', context);
          console.log(`[AutomationEngine] SWITCH_CASE switchValue: "${switchValue}"`);

          const targetSteps = cases[switchValue] || defaultSteps;
          const nestedLogs: any[] = [];
          await this.executeSteps(targetSteps, context, nestedLogs, tenantId, db);

          output = { switchValue, matchedCase: cases[switchValue] ? switchValue : 'default', nestedLogs };
          break;
        }

        case 'LOOP_FOREACH': {
          const arrayPath = action.config.arrayPath;
          const loopSteps = action.config.loopSteps || [];

          const parts = (arrayPath || '').split('.');
          let listVal: any = context;
          for (const part of parts) {
            if (listVal === null || listVal === undefined) break;
            listVal = listVal[part];
          }

          console.log(`[AutomationEngine] LOOP_FOREACH resolved size: ${Array.isArray(listVal) ? listVal.length : 0}`);
          const loopResults: any[] = [];

          if (Array.isArray(listVal)) {
            for (let index = 0; index < listVal.length; index++) {
              const item = listVal[index];
              const loopContext: AutomationContext = {
                ...context,
                loop: { item, index }
              };
              const nestedLogs: any[] = [];
              await this.executeSteps(loopSteps, loopContext, nestedLogs, tenantId, db);
              loopResults.push({ index, item, nestedLogs });
            }
          }

          output = { loopResults };
          break;
        }

        case 'DELAY': {
          const delaySeconds = parseInt(this.interpolateString(action.config.delaySeconds || '0', context), 10);
          console.log(`[AutomationEngine] DELAY: Sleeping for ${delaySeconds} seconds...`);
          if (delaySeconds > 0) {
            await new Promise(resolve => setTimeout(resolve, delaySeconds * 1000));
          }
          output = { sleptSeconds: delaySeconds };
          break;
        }

        default: {
          // Execute via the shared ActionRegistry used by both Workflows and Automations
          const sharedAction = resolveAction(action.type);
          if (sharedAction) {
            const interpolatedConfig = this.interpolateObject(action.config || {}, context);
            output = await sharedAction.execute(context.trigger.record, interpolatedConfig, {
              tenantId,
              db,
              getMappedRecord: this.getMappedRecord.bind(this),
              generateKeysAndAutonumbers: this.generateKeysAndAutonumbers.bind(this),
            });
            break;
          }
          throw new Error(`Unsupported action type: ${action.type}`);
        }
      }

      const stepKey = action.id || String(stepLogs.length);
      context.steps[stepKey] = { output };
      
      stepLogs.push({
        step: stepLogs.length,
        actionType: action.type,
        status: 'SUCCESS',
        output
      });
      } catch (stepErr: any) {
        if (action.onError === 'continue') {
          const stepKey = action.id || String(stepLogs.length);
          context.steps[stepKey] = { error: stepErr?.message || 'Step failed' };
          stepLogs.push({
            step: stepLogs.length,
            actionType: action.type,
            status: 'FAILED',
            error: stepErr?.message || 'Step failed'
          });
          continue;
        }
        throw stepErr;
      }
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
        if (currentVal === null || currentVal === undefined) {
          break;
        }
        currentVal = currentVal[part];
      }
      
      return currentVal !== undefined && currentVal !== null ? String(currentVal) : '';
    });
  }
}
