import {
  ValidationRule,
  RuleOutcomeAction,
  evaluateRuleWithTrace,
  CrossRecordValidationContext,
} from '../../src/lib/validationEngine';

export interface RuleOutcomeExecutionSummary {
  mutatedData: Record<string, any>;
  outputs: Record<string, any>;
  triggeredActions: Array<{
    ruleId: string;
    ruleName: string;
    branch: 'pass' | 'fail';
    action: RuleOutcomeAction;
  }>;
  approvalRequired?: {
    approverRole?: string;
    approvalNote?: string;
    ruleName: string;
  };
  routedQueueId?: string;
  complianceFlags: Array<{
    tag: string;
    severity: string;
    ruleName: string;
  }>;
}

/**
 * Evaluates rules and executes non-blocking On Pass / On Fail outcome actions:
 * - set_field_values (mutates record payload before save)
 * - flag_compliance_audit (writes AuditLog entry)
 * - require_approval / route_to_queue (attaches governance metadata)
 * - trigger_automation (dispatches automation pipeline asynchronously)
 */
export async function executeRuleOutcomeActions(params: {
  db: any;
  tenantId: string;
  moduleId?: string;
  recordId?: string;
  data: Record<string, any>;
  rules: ValidationRule[];
  fields: any[];
  globalListData?: Record<string, any[]>;
  crossRecordContext?: CrossRecordValidationContext;
  actorId?: string;
}): Promise<RuleOutcomeExecutionSummary> {
  const {
    db,
    tenantId,
    recordId,
    data,
    rules,
    fields,
    globalListData = {},
    crossRecordContext,
    actorId,
  } = params;

  const mutatedData: Record<string, any> = { ...data };
  const outputs: Record<string, any> = {};
  const triggeredActions: RuleOutcomeExecutionSummary['triggeredActions'] = [];
  const complianceFlags: RuleOutcomeExecutionSummary['complianceFlags'] = [];
  let approvalRequired: RuleOutcomeExecutionSummary['approvalRequired'];
  let routedQueueId: string | undefined;

  for (const rule of rules || []) {
    if (!rule || !rule.isActive || rule.status === 'DRAFT' || rule.status === 'PAUSED' || rule.status === 'ARCHIVED') continue;
    const hasActions =
      (Array.isArray(rule.onPassActions) && rule.onPassActions.length > 0) ||
      (Array.isArray(rule.onFailActions) && rule.onFailActions.length > 0) ||
      Boolean(rule.passOutputs) ||
      Boolean(rule.failOutputs) ||
      rule.mode === 'decision_table';

    if (!hasActions) continue;

    const trace = evaluateRuleWithTrace(rule, mutatedData, fields, globalListData, crossRecordContext);
    if (trace.outputs) {
      Object.assign(outputs, trace.outputs);
    }

    const branch: 'pass' | 'fail' = trace.valid ? 'pass' : 'fail';
    const actions = trace.triggeredActions || [];

    for (const action of actions) {
      triggeredActions.push({ ruleId: rule.id, ruleName: rule.name, branch, action });

      if (action.type === 'set_field_values' && Array.isArray(action.fieldUpdates)) {
        for (const upd of action.fieldUpdates) {
          if (upd?.fieldId) {
            mutatedData[upd.fieldId] = upd.value;
          }
        }
      } else if (action.type === 'require_approval') {
        approvalRequired = {
          approverRole: action.approverRole || 'Manager',
          approvalNote: action.approvalNote || `Approval required by rule "${rule.name}"`,
          ruleName: rule.name,
        };
        mutatedData._approvalRequired = true;
        mutatedData._approvalRole = approvalRequired.approverRole;
      } else if (action.type === 'route_to_queue' && action.queueId) {
        routedQueueId = action.queueId;
        mutatedData._routedQueueId = action.queueId;
      } else if (action.type === 'flag_compliance_audit') {
        const tag = action.auditTag || 'RULE_COMPLIANCE_FLAG';
        const sev = action.auditSeverity || 'medium';
        complianceFlags.push({ tag, severity: sev, ruleName: rule.name });
        if (db?.auditLog) {
          db.auditLog
            .create({
              data: {
                tenantId,
                action: `RULE_AUDIT_FLAG:${tag}`,
                entityType: 'RECORD',
                entityId: recordId || 'pending',
                actorId: actorId || null,
                details: {
                  ruleId: rule.id,
                  ruleName: rule.name,
                  branch,
                  severity: sev,
                  tag,
                },
              },
            })
            .catch(() => {});
        }
      } else if (action.type === 'trigger_automation' && action.automationId && db?.automation) {
        (async () => {
          try {
            const auto = await db.automation.findFirst({
              where: { id: String(action.automationId), tenantId },
            });
            if (auto) {
              const { AutomationEngine } = await import('./automationEngine');
              await AutomationEngine.runPipeline(
                auto,
                { id: recordId, data: mutatedData },
                { ruleOutputs: outputs, triggeredByRule: rule.name },
                'RULE_OUTCOME',
                db
              );
            }
          } catch {
            // Non-blocking
          }
        })();
      } else if ((action.type === 'start_workflow' || action.type === 'transition_workflow') && db?.workflow) {
        (async () => {
          try {
            const { resolveAction } = await import('../workflow/actions/core');
            const actKey = action.type === 'start_workflow' ? 'START_WORKFLOW' : 'TRANSITION_WORKFLOW';
            const handler = resolveAction(actKey);
            if (handler) {
              await handler.execute(
                { id: recordId, tenantId, data: mutatedData },
                { workflowId: action.workflowId, targetStage: action.targetStage, targetNodeId: action.targetNodeId },
                { tenantId, db }
              );
            }
          } catch {
            // Non-blocking
          }
        })();
      }
    }
  }

  return {
    mutatedData,
    outputs,
    triggeredActions,
    approvalRequired,
    routedQueueId,
    complianceFlags,
  };
}
