import vm from 'vm';
import { Workflow, WorkflowNode, WorkflowEdge } from '../../src/types/platform';
import { resolveAction } from '../workflow/actions/core';
import { globalPrisma, getScopedPrisma } from '../lib/prisma';
import { validateRecordRules } from '../../src/lib/validationEngine';
import { loadGlobalListsForValidation } from './builderSyncService';
import { emitTenantUpdate } from '../socket';
import { SlaService } from './slaService';

export interface WorkflowState {
  currentNodeId: string;
  activeNodeIds?: string[];
  status?: 'RUNNING' | 'WAITING' | 'WAITING_APPROVAL' | 'PENDING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'FAILED';
  currentNodeName?: string;
  quorumRequired?: number;
  approvals?: Array<{ userId: string; userName?: string; decision: 'APPROVED' | 'REJECTED'; comment?: string; timestamp: string }>;
  stepOutputs?: Record<string, any>;
  substeps?: Record<string, Record<string, any>>;
  history: {
    nodeId: string;
    timestamp: string;
    action?: string;
    result?: any;
    triggerCondition?: string;
    triggeredBy?: string;
    overrideReason?: string;
    bypassedSubsteps?: string[];
  }[];
}

export interface SimulationStepLog {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: 'PASSED' | 'SIMULATED_WRITE' | 'WAITING' | 'WAITING_APPROVAL' | 'FAILED' | 'SKIPPED';
  durationMs: number;
  conditionEvaluated?: string;
  inputSnapshot?: Record<string, any>;
  output?: any;
  error?: string;
}

export interface SimulationResult {
  success: boolean;
  dryRun: true;
  traversedNodeIds: string[];
  traversedEdgeIds: string[];
  finalNodeIds: string[];
  steps: SimulationStepLog[];
  finalContext: Record<string, any>;
  warnings: string[];
}

export class WorkflowEngine {
  /**
   * Evaluates a record against a workflow definition and transitions to the next state if possible.
   */
  static async evaluate(
    record: any,
    workflow: Workflow,
    currentState?: WorkflowState,
    layout?: any[]
  ): Promise<WorkflowState> {
    const state: WorkflowState = currentState
      ? {
          ...currentState,
          currentNodeId: currentState.currentNodeId,
          activeNodeIds: currentState.activeNodeIds || [currentState.currentNodeId],
          history: [...(currentState.history || [])],
          stepOutputs: { ...(currentState.stepOutputs || {}) },
          substeps: currentState.substeps || {}
        }
      : {
          currentNodeId: this.findStartNode(workflow).id,
          activeNodeIds: [this.findStartNode(workflow).id],
          stepOutputs: {},
          history: [{ nodeId: this.findStartNode(workflow).id, timestamp: new Date().toISOString() }]
        };

    const tenantId = record?.tenantId || '';
    const scopedDb = tenantId ? getScopedPrisma(tenantId, 'system', true) : globalPrisma;
    const activeNodes = [...(state.activeNodeIds || [state.currentNodeId])];
    const currentActive = new Set<string>(activeNodes);
    
    // Collect actions to execute after evaluation completes
    const actionsToRun: { node: WorkflowNode; historyIndex: number }[] = [];

    let changed = true;
    let guardIterations = 0;
    while (changed && guardIterations < 40) {
      guardIterations++;
      changed = false;
      const nextNodesToProcess: string[] = [];

      for (const currentId of activeNodes) {
        const currentNode = workflow.nodes.find(n => n.id === currentId);
        if (!currentNode) continue;

        const evalContext = { ...record, steps: state.stepOutputs || {} };
        const nextTransitions = await this.findNextTransitionsAsync(evalContext, currentId, workflow, layout, scopedDb, tenantId);

        if (nextTransitions.length > 0) {
          currentActive.delete(currentId);
          changed = true;
        }

        for (const transition of nextTransitions) {
          const nextNode = transition.node;
          if (state.history.some(h => h.nodeId === nextNode.id && h.timestamp === new Date().toISOString())) continue;

          if (nextNode.type === 'DECISION') {
            state.history.push({
              nodeId: nextNode.id,
              timestamp: new Date().toISOString(),
              action: 'Decision Evaluated',
              triggerCondition: transition.condition || undefined
            });
            nextNodesToProcess.push(nextNode.id);
          } else if (nextNode.type === 'CODE_TRANSFORM') {
            const transformStart = Date.now();
            try {
              const code = String(nextNode.config?.code || 'return input;');
              const output = this.executeSandboxedTransform(code, { ...record, steps: state.stepOutputs || {} });
              state.stepOutputs = { ...(state.stepOutputs || {}), [nextNode.id]: { output } };
              state.history.push({
                nodeId: nextNode.id,
                timestamp: new Date().toISOString(),
                action: 'Code Transform Executed',
                triggerCondition: transition.condition || undefined,
                result: { status: 'SUCCESS', durationMs: Date.now() - transformStart, output }
              });
              nextNodesToProcess.push(nextNode.id);
            } catch (codeErr: any) {
              currentActive.add(nextNode.id);
              state.status = 'FAILED';
              state.history.push({
                nodeId: nextNode.id,
                timestamp: new Date().toISOString(),
                action: 'Code Transform Failed',
                triggerCondition: transition.condition || undefined,
                result: { status: 'FAILED', durationMs: Date.now() - transformStart, error: codeErr?.message || 'Transform error' }
              });
            }
          } else if (nextNode.type === 'APPROVAL') {
            currentActive.add(nextNode.id);
            const appCfg = nextNode.config || {};
            const slaHours = Number(appCfg.slaHours) || 24;
            const slaDeadline = appCfg.businessHoursOnly
              ? SlaService.calculateBusinessDeadline(new Date(), slaHours).toISOString()
              : new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();
            state.status = 'WAITING_APPROVAL';
            state.currentNodeName = nextNode.name;
            state.quorumRequired = Math.max(1, Number(appCfg.quorumRequired) || 1);
            state.approvals = [];
            state.history.push({
              nodeId: nextNode.id,
              timestamp: new Date().toISOString(),
              action: 'Approval Requested',
              triggerCondition: transition.condition || undefined,
              result: {
                status: 'WAITING_APPROVAL',
                approverRole: appCfg.approverRole || null,
                approverUserId: appCfg.approverUserId || null,
                quorumRequired: state.quorumRequired,
                slaHours,
                waitUntil: slaDeadline,
                escalationTiers: Array.isArray(appCfg.escalationTiers) ? appCfg.escalationTiers : []
              }
            });
          } else if (nextNode.type === 'ACTION') {
            currentActive.add(nextNode.id);
            const historyIndex = state.history.push({
              nodeId: nextNode.id,
              timestamp: new Date().toISOString(),
              action: 'Auto-transitioned',
              triggerCondition: transition.condition || undefined,
              result: { status: 'RUNNING', retries: 0 }
            }) - 1;

            actionsToRun.push({ node: nextNode, historyIndex });
          } else if (nextNode.type === 'DELAY') {
            currentActive.add(nextNode.id);
            const delayCfg = nextNode.config || {};
            let waitUntil: string | undefined;
            if (delayCfg.waitMode === 'field' && delayCfg.targetDateField && record[delayCfg.targetDateField]) {
              const parsed = new Date(record[delayCfg.targetDateField]);
              if (!isNaN(parsed.getTime())) waitUntil = parsed.toISOString();
            } else {
              const duration = Math.max(1, Number(delayCfg.duration) || 24);
              const unit = String(delayCfg.unit || 'hours');
              if (delayCfg.businessHoursOnly) {
                const hoursNeeded =
                  unit === 'minutes' ? duration / 60 :
                  unit === 'hours' ? duration :
                  unit === 'days' ? duration * 8 :
                  unit === 'weeks' ? duration * 40 : duration;
                waitUntil = SlaService.calculateBusinessDeadline(new Date(), hoursNeeded).toISOString();
              } else {
                const mult =
                  unit === 'minutes' ? 60 * 1000 :
                  unit === 'hours' ? 60 * 60 * 1000 :
                  unit === 'days' ? 24 * 60 * 60 * 1000 :
                  unit === 'weeks' ? 7 * 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
                waitUntil = new Date(Date.now() + duration * mult).toISOString();
              }
            }
            state.status = 'WAITING';
            state.history.push({
              nodeId: nextNode.id,
              timestamp: new Date().toISOString(),
              action: delayCfg.isSla ? 'SLA Timer Started' : 'Wait / Delay Started',
              triggerCondition: transition.condition || undefined,
              result: {
                status: 'WAITING',
                waitUntil,
                isSla: Boolean(delayCfg.isSla),
                breachAction: delayCfg.breachAction || 'notify',
                slaTarget: delayCfg.slaTarget || null,
                escalationTiers: Array.isArray(delayCfg.escalationTiers) ? delayCfg.escalationTiers : []
              }
            });
          } else if (nextNode.type === 'STATUS' || nextNode.type === 'START' || nextNode.type === 'END') {
            if (nextNode.type === 'END') {
              state.status = 'COMPLETED';
            }
            state.history.push({
              nodeId: nextNode.id,
              timestamp: new Date().toISOString(),
              action: 'Auto-transitioned',
              triggerCondition: transition.condition || undefined
            });

            const outgoingActionTransitions = (await this.findNextTransitionsAsync(evalContext, nextNode.id, workflow, layout, scopedDb, tenantId))
              .filter(t => t.node.type === 'ACTION' || t.node.type === 'CODE_TRANSFORM' || t.node.type === 'APPROVAL');
            
            if (outgoingActionTransitions.length > 0) {
              for (const actTrans of outgoingActionTransitions) {
                if (actTrans.node.type === 'ACTION') {
                  currentActive.add(actTrans.node.id);
                  const historyIndex = state.history.push({
                    nodeId: actTrans.node.id,
                    timestamp: new Date().toISOString(),
                    action: 'Auto-transitioned (Action Hook)',
                    triggerCondition: actTrans.condition || undefined,
                    result: { status: 'RUNNING', retries: 0 }
                  }) - 1;
                  actionsToRun.push({ node: actTrans.node, historyIndex });
                } else {
                  nextNodesToProcess.push(actTrans.node.id);
                }
              }
            } else {
              currentActive.add(nextNode.id);
            }
          }
        }
      }

      if (nextNodesToProcess.length > 0) {
        activeNodes.splice(0, activeNodes.length, ...nextNodesToProcess);
      } else {
        activeNodes.splice(0, activeNodes.length);
      }
    }

    state.activeNodeIds = Array.from(currentActive);
    if (state.activeNodeIds.length > 0) {
      state.currentNodeId = state.activeNodeIds[state.activeNodeIds.length - 1];
      const activeNodeObj = workflow.nodes.find(n => n.id === state.currentNodeId);
      if (activeNodeObj?.name) state.currentNodeName = activeNodeObj.name;
    }

    // Save state to DB atomically BEFORE executing actions in the background (awaited to prevent race conditions)
    if (record.id && actionsToRun.length > 0) {
      try {
        await this.updateStateInDb(record.id, state, tenantId);
        for (const act of actionsToRun) {
          this.runAsyncAction(record.id, act.node, act.historyIndex, workflow, layout, tenantId).catch(err => {
            console.error(`[WorkflowEngine] Background action failed to launch:`, err);
          });
        }
      } catch (err) {
        console.error(`[WorkflowEngine] Failed to save intermediate state:`, err);
      }
    }

    return state;
  }

  private static async updateStateInDb(recordId: string, state: WorkflowState, tenantId?: string) {
    const db = tenantId ? getScopedPrisma(tenantId, 'system', true) : globalPrisma;
    await db.record.updateMany({
      where: tenantId ? { id: recordId, tenantId } : { id: recordId },
      data: {
        workflowState: state as any
      }
    });
  }

  private static async runAsyncAction(
    recordId: string,
    node: WorkflowNode,
    historyIndex: number,
    workflow: Workflow,
    layout?: any[],
    knownTenantId?: string
  ) {
    const actionType = node.config?.actionType;
    const action = resolveAction(actionType);
    
    let tenantId = knownTenantId || '';
    if (!tenantId) {
      try {
        const dbRecord = await globalPrisma.record.findUnique({
          where: { id: recordId },
          select: { tenantId: true }
        });
        if (dbRecord) tenantId = dbRecord.tenantId;
      } catch (err) {
        console.error(`[WorkflowEngine] Error resolving tenantId for action:`, err);
      }
    }

    if (!tenantId) {
      await this.updateActionHistory(recordId, historyIndex, {
        status: 'FAILED',
        error: 'Tenant context could not be resolved for workflow action'
      });
      return;
    }

    const scopedDb = getScopedPrisma(tenantId, 'system', true);

    if (!action) {
      console.warn(`[ACTION] No action handler found for type: ${actionType}`);
      await this.updateActionHistory(recordId, historyIndex, {
        status: 'FAILED',
        error: `No action handler found for type: ${actionType}`
      }, tenantId);
      return;
    }

    const maxRetries = 3;
    let attempt = 0;
    let success = false;
    let resultOutput: any = null;
    let errorMessage: string | null = null;
    const startTime = Date.now();

    while (attempt < maxRetries && !success) {
      attempt++;
      try {
        console.log(`[ACTION] Executing ${actionType} for node ${node.name} (Attempt ${attempt}/${maxRetries})`);
        
        const dbRecord = await scopedDb.record.findFirst({
          where: { id: recordId, tenantId }
        });
        
        if (!dbRecord) {
          throw new Error(`Record ${recordId} not found during action execution`);
        }

        const wfState = (dbRecord.workflowState as any) || {};
        const recordContext = {
          id: dbRecord.id,
          tenantId: dbRecord.tenantId,
          moduleId: dbRecord.moduleId,
          status: dbRecord.status,
          steps: wfState.stepOutputs || {},
          ...(dbRecord.data as Record<string, any> || {})
        };

        resultOutput = await action.execute(recordContext, node.config, {
          tenantId: dbRecord.tenantId,
          moduleId: dbRecord.moduleId,
          db: scopedDb
        });
        success = true;
      } catch (error: any) {
        errorMessage = error.message || 'Unknown action error';
        console.error(`[ACTION ERROR] Attempt ${attempt} failed for ${actionType}:`, errorMessage);
        
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }

    const duration = Date.now() - startTime;

    if (success) {
      const updatedState = await this.updateActionHistory(recordId, historyIndex, {
        status: 'SUCCESS',
        durationMs: duration,
        retries: attempt - 1,
        output: resultOutput
      }, tenantId, node.id);

      if (updatedState) {
        try {
          const dbRecord = await scopedDb.record.findFirst({
            where: { id: recordId, tenantId }
          });
          
          if (dbRecord) {
            const recordContext = {
              id: dbRecord.id,
              tenantId: dbRecord.tenantId,
              moduleId: dbRecord.moduleId,
              status: dbRecord.status,
              steps: updatedState.stepOutputs || {},
              ...(dbRecord.data as Record<string, any> || {})
            };

            const evaluatedState = await WorkflowEngine.evaluate(
              recordContext,
              workflow,
              updatedState,
              layout
            );

            const activeNodeIds = evaluatedState.activeNodeIds || [evaluatedState.currentNodeId];
            const fallbackStatus = dbRecord.status;
            
            const statusNames: string[] = [];
            for (const nodeId of activeNodeIds) {
              let tNode = workflow.nodes.find(n => n.id === nodeId);
              if (tNode && (tNode.type === 'ACTION' || tNode.type === 'DECISION' || tNode.type === 'CODE_TRANSFORM')) {
                const history = evaluatedState.history || [];
                for (let i = history.length - 1; i >= 0; i--) {
                  const histNode = workflow.nodes.find(n => n.id === history[i].nodeId);
                  if (histNode && (histNode.type === 'STATUS' || histNode.type === 'START' || histNode.type === 'END' || histNode.type === 'APPROVAL')) {
                    tNode = histNode;
                    break;
                  }
                }
              }
              if (tNode && tNode.name && !statusNames.includes(tNode.name)) {
                statusNames.push(tNode.name);
              }
            }
            const finalStatus = statusNames.length > 0 ? statusNames.join(' / ') : fallbackStatus;

            await scopedDb.record.updateMany({
              where: { id: recordId, tenantId },
              data: {
                status: finalStatus,
                workflowState: evaluatedState as any
              }
            });

            if (tenantId) {
              emitTenantUpdate(tenantId, 'record_updated', {
                id: recordId,
                moduleId: dbRecord.moduleId
              });
            }
          }
        } catch (evalErr) {
          console.error('[WorkflowEngine] Error in post-action evaluation:', evalErr);
        }
      }
    } else {
      await this.updateActionHistory(recordId, historyIndex, {
        status: 'FAILED',
        durationMs: duration,
        retries: attempt,
        error: errorMessage
      }, tenantId);
      
      const dbRecord = await scopedDb.record.findFirst({
        where: { id: recordId, tenantId }
      });
      if (dbRecord && tenantId) {
        emitTenantUpdate(tenantId, 'record_updated', {
          id: recordId,
          moduleId: dbRecord.moduleId
        });
      }
    }
  }

  private static async updateActionHistory(
    recordId: string,
    historyIndex: number,
    result: any,
    tenantId?: string,
    outputNodeId?: string
  ): Promise<WorkflowState | null> {
    try {
      const db = tenantId ? getScopedPrisma(tenantId, 'system', true) : globalPrisma;
      const record = await db.record.findFirst({
        where: tenantId ? { id: recordId, tenantId } : { id: recordId },
        select: { workflowState: true }
      });

      if (!record || !record.workflowState) return null;

      const state = { ...(record.workflowState as any) } as WorkflowState;
      if (state.history && state.history[historyIndex]) {
        state.history[historyIndex].result = result;
        if (outputNodeId && result?.output !== undefined) {
          state.stepOutputs = { ...(state.stepOutputs || {}), [outputNodeId]: { output: result.output } };
        }
        
        await db.record.updateMany({
          where: tenantId ? { id: recordId, tenantId } : { id: recordId },
          data: {
            workflowState: state as any
          }
        });
        
        return state;
      }
      return null;
    } catch (error) {
      console.error('[WorkflowEngine] Error in updateActionHistory:', error);
      return null;
    }
  }

  private static findStartNode(workflow: Workflow): WorkflowNode {
    const startNode = workflow.nodes.find(n => n.type === 'START');
    if (startNode) return startNode;
    const firstStatus = workflow.nodes.find(n => n.type === 'STATUS');
    if (firstStatus) return firstStatus;
    throw new Error('No start node or status node found in workflow');
  }

  private static compileVisualCondition(edge: WorkflowEdge): string | undefined {
    if (edge.conditionMode === 'visual' && Array.isArray(edge.conditionRules) && edge.conditionRules.length > 0) {
      const comb = edge.conditionCombinator === 'OR' ? ' || ' : ' && ';
      const parts = edge.conditionRules
        .filter((r) => r.field)
        .map((r) => {
          const f = r.field;
          const val = r.value ?? '';
          const numVal = val !== '' && !isNaN(Number(val)) ? val : `'${String(val).replace(/'/g, "\\'")}'`;
          switch (r.operator) {
            case '==': return `${f} == ${numVal}`;
            case '!=': return `${f} != ${numVal}`;
            case '>': return `${f} > ${Number(val)}`;
            case '>=': return `${f} >= ${Number(val)}`;
            case '<': return `${f} < ${Number(val)}`;
            case '<=': return `${f} <= ${Number(val)}`;
            case 'contains': return `String(${f}).includes('${String(val).replace(/'/g, "\\'")}')`;
            case 'startsWith': return `String(${f}).startsWith('${String(val).replace(/'/g, "\\'")}')`;
            case 'isEmpty': return `!${f}`;
            case 'isNotEmpty': return `!!${f}`;
            default: return `${f} == ${numVal}`;
          }
        });
      if (parts.length > 0) return parts.join(comb);
    }
    return edge.condition;
  }

  private static async findNextTransitionsAsync(
    record: any,
    currentNodeId: string,
    workflow: Workflow,
    layout?: any[],
    db?: any,
    tenantId?: string
  ): Promise<{ node: WorkflowNode; edge: WorkflowEdge; condition?: string }[]> {
    const currentNode = workflow.nodes.find(n => n.id === currentNodeId);
    const edges = workflow.edges.filter(e => e.source === currentNodeId);
    const nextTransitions: { node: WorkflowNode; edge: WorkflowEdge; condition?: string }[] = [];

    for (const edge of edges) {
      const targetNode = workflow.nodes.find(n => n.id === edge.target);
      if (!targetNode) continue;

      const effectiveCondition = this.compileVisualCondition(edge);

      // Unconditional edges between STATUS stages require explicit user transition
      if (currentNode?.type === 'STATUS' && targetNode.type === 'STATUS') {
        if (!effectiveCondition || effectiveCondition.trim() === '') {
          continue;
        }
      }

      // APPROVAL nodes pause until explicitly approved/rejected
      if (currentNode?.type === 'APPROVAL') {
        if (!effectiveCondition || effectiveCondition.trim() === '') {
          continue;
        }
      }

      if (!this.evaluateCondition(record, effectiveCondition, layout)) {
        continue;
      }

      // Enforce Rules Studio guard if configured on the edge
      if (edge.validationRulesetId && tenantId) {
        const guard = await this.evaluateRuleGuard(db, tenantId, edge.validationRulesetId, record, layout || []);
        if (!guard.passed) {
          continue;
        }
      }

      nextTransitions.push({ node: targetNode, edge, condition: effectiveCondition });
    }

    return nextTransitions;
  }

  /**
   * Executes a sandboxed JavaScript transform snippet with a strict timeout.
   */
  public static executeSandboxedTransform(code: string, input: Record<string, any>): any {
    const sandbox = {
      input: JSON.parse(JSON.stringify(input || {})),
      Math,
      Date,
      JSON,
      String,
      Number,
      Boolean,
      Array,
      Object,
      result: undefined as any
    };
    const wrapped = `result = (function(input) { ${code} })(input);`;
    const context = vm.createContext(sandbox);
    vm.runInContext(wrapped, context, { timeout: 1000 });
    return sandbox.result !== undefined ? sandbox.result : sandbox.input;
  }

  /**
   * Safe, side-effect-free server-side dry-run simulator.
   * Replaces unsafe client-side `new Function` evaluation.
   */
  public static async simulate(
    workflow: Workflow,
    mockInput: Record<string, any>,
    layout?: any[],
    options?: { tenantId?: string; db?: any; targetNodeId?: string }
  ): Promise<SimulationResult> {
    const traversedNodeIds: string[] = [];
    const traversedEdgeIds: string[] = [];
    const steps: SimulationStepLog[] = [];
    const warnings: string[] = [];
    const stepOutputs: Record<string, any> = {};
    const WRITE_ACTIONS = new Set([
      'CREATE_RECORD', 'UPDATE_RECORD', 'SEND_EMAIL', 'WEBHOOK', 'SLACK',
      'GOOGLE_SHEETS_SYNC', 'STRIPE_PAYMENT_LINK', 'EXECUTE_CONNECTOR',
      'ROUTE_TO_MODULE', 'ROUTE_TO_QUEUE', 'SET_ASSIGNEE', 'CREATE_REMINDER',
      'RUN_AUTOMATION', 'SEND_INTERNAL_PING', 'GENERATE_PDF', 'GENERATE_DOC'
    ]);

    // Isolated step-level unit test mode
    if (options?.targetNodeId) {
      const target = workflow.nodes.find((n) => n.id === options.targetNodeId);
      if (!target) {
        return {
          success: false, dryRun: true, traversedNodeIds: [], traversedEdgeIds: [],
          finalNodeIds: [], steps: [], finalContext: mockInput, warnings: ['Target step not found']
        };
      }
      const t0 = Date.now();
      if (target.type === 'CODE_TRANSFORM') {
        try {
          const out = this.executeSandboxedTransform(String(target.config?.code || 'return input;'), mockInput);
          steps.push({
            nodeId: target.id, nodeName: target.name, nodeType: target.type,
            status: 'PASSED', durationMs: Date.now() - t0, inputSnapshot: mockInput, output: out
          });
          return {
            success: true, dryRun: true, traversedNodeIds: [target.id], traversedEdgeIds: [],
            finalNodeIds: [target.id], steps, finalContext: { ...mockInput, steps: { [target.id]: { output: out } } }, warnings
          };
        } catch (err: any) {
          steps.push({
            nodeId: target.id, nodeName: target.name, nodeType: target.type,
            status: 'FAILED', durationMs: Date.now() - t0, inputSnapshot: mockInput, error: err?.message
          });
          return {
            success: false, dryRun: true, traversedNodeIds: [target.id], traversedEdgeIds: [],
            finalNodeIds: [target.id], steps, finalContext: mockInput, warnings
          };
        }
      }
      const actionType = target.config?.actionType;
      steps.push({
        nodeId: target.id, nodeName: target.name, nodeType: target.type,
        status: target.type === 'ACTION' && WRITE_ACTIONS.has(actionType) ? 'SIMULATED_WRITE' : 'PASSED',
        durationMs: Date.now() - t0,
        inputSnapshot: mockInput,
        output: target.type === 'ACTION'
          ? { simulated: true, dryRun: true, actionType: actionType || 'UNCONFIGURED', config: target.config || {} }
          : { stage: target.name, evaluated: true }
      });
      return {
        success: target.type !== 'ACTION' || Boolean(actionType),
        dryRun: true, traversedNodeIds: [target.id], traversedEdgeIds: [],
        finalNodeIds: [target.id], steps, finalContext: mockInput, warnings
      };
    }

    let startNode: WorkflowNode;
    try {
      startNode = this.findStartNode(workflow);
    } catch {
      return {
        success: false, dryRun: true, traversedNodeIds: [], traversedEdgeIds: [],
        finalNodeIds: [], steps: [], finalContext: mockInput,
        warnings: ['Workflow has no Start or Stage step. Add a Trigger step to run a simulation.']
      };
    }

    const queue: string[] = [startNode.id];
    const visited = new Set<string>();
    const finalNodes = new Set<string>();
    let overallSuccess = true;
    let safetyCounter = 0;

    traversedNodeIds.push(startNode.id);
    steps.push({
      nodeId: startNode.id,
      nodeName: startNode.name || 'Start',
      nodeType: startNode.type,
      status: 'PASSED',
      durationMs: 1,
      inputSnapshot: mockInput,
      output: { triggered: true }
    });

    while (queue.length > 0 && safetyCounter < 50) {
      safetyCounter++;
      const currentId = queue.shift()!;
      if (visited.has(currentId)) continue;
      visited.add(currentId);

      const evalContext = { ...mockInput, steps: stepOutputs };
      const outgoing = workflow.edges.filter((e) => e.source === currentId);
      const matched: { node: WorkflowNode; edge: WorkflowEdge; condition?: string }[] = [];

      for (const edge of outgoing) {
        const targetNode = workflow.nodes.find((n) => n.id === edge.target);
        if (!targetNode) continue;
        const effectiveCondition = this.compileVisualCondition(edge);
        const condPassed = this.evaluateCondition(evalContext, effectiveCondition, layout);
        if (!condPassed) continue;
        if (edge.validationRulesetId && options?.tenantId) {
          const guard = await this.evaluateRuleGuard(options.db, options.tenantId, edge.validationRulesetId, evalContext, layout || []);
          if (!guard.passed) {
            warnings.push(`Transition to "${targetNode.name}" blocked by Rules Studio guard: ${guard.errorMessage}`);
            continue;
          }
        }
        matched.push({ node: targetNode, edge, condition: effectiveCondition });
      }

      if (matched.length === 0) {
        finalNodes.add(currentId);
        continue;
      }

      for (const { node: nextNode, edge, condition } of matched) {
        traversedEdgeIds.push(edge.id);
        if (!traversedNodeIds.includes(nextNode.id)) traversedNodeIds.push(nextNode.id);
        const t0 = Date.now();

        if (nextNode.type === 'ACTION') {
          const actionType = nextNode.config?.actionType;
          if (!actionType) {
            overallSuccess = false;
            steps.push({
              nodeId: nextNode.id, nodeName: nextNode.name || 'Action', nodeType: nextNode.type,
              status: 'FAILED', durationMs: Date.now() - t0, conditionEvaluated: condition,
              error: 'No action type configured on this step.'
            });
            finalNodes.add(nextNode.id);
            continue;
          }
          const isWrite = WRITE_ACTIONS.has(actionType);
          const simOutput = { simulated: true, dryRun: true, actionType, message: isWrite ? '[DRY RUN - SIMULATED WRITE] External write intercepted safely.' : 'Action evaluated in dry-run mode.' };
          stepOutputs[nextNode.id] = { output: simOutput };
          steps.push({
            nodeId: nextNode.id, nodeName: nextNode.name || actionType, nodeType: nextNode.type,
            status: isWrite ? 'SIMULATED_WRITE' : 'PASSED',
            durationMs: Math.max(1, Date.now() - t0),
            conditionEvaluated: condition,
            inputSnapshot: evalContext,
            output: simOutput
          });
          queue.push(nextNode.id);
        } else if (nextNode.type === 'CODE_TRANSFORM') {
          try {
            const out = this.executeSandboxedTransform(String(nextNode.config?.code || 'return input;'), evalContext);
            stepOutputs[nextNode.id] = { output: out };
            steps.push({
              nodeId: nextNode.id, nodeName: nextNode.name || 'Transform', nodeType: nextNode.type,
              status: 'PASSED', durationMs: Math.max(1, Date.now() - t0),
              conditionEvaluated: condition, inputSnapshot: evalContext, output: out
            });
            queue.push(nextNode.id);
          } catch (err: any) {
            overallSuccess = false;
            steps.push({
              nodeId: nextNode.id, nodeName: nextNode.name || 'Transform', nodeType: nextNode.type,
              status: 'FAILED', durationMs: Math.max(1, Date.now() - t0),
              conditionEvaluated: condition, error: err?.message || 'Code transform error'
            });
            finalNodes.add(nextNode.id);
          }
        } else if (nextNode.type === 'APPROVAL') {
          steps.push({
            nodeId: nextNode.id, nodeName: nextNode.name || 'Approval', nodeType: nextNode.type,
            status: 'WAITING_APPROVAL', durationMs: 1, conditionEvaluated: condition,
            output: {
              pausedForApproval: true,
              approverRole: nextNode.config?.approverRole || 'Any Approver',
              slaHours: nextNode.config?.slaHours || 24,
              quorumRequired: nextNode.config?.quorumRequired || 1
            }
          });
          finalNodes.add(nextNode.id);
        } else if (nextNode.type === 'DELAY') {
          steps.push({
            nodeId: nextNode.id, nodeName: nextNode.name || 'Wait / SLA', nodeType: nextNode.type,
            status: 'WAITING', durationMs: 1, conditionEvaluated: condition,
            output: { pausedForDelay: true, duration: nextNode.config?.duration || 24, unit: nextNode.config?.unit || 'hours' }
          });
          finalNodes.add(nextNode.id);
        } else {
          steps.push({
            nodeId: nextNode.id, nodeName: nextNode.name || nextNode.type, nodeType: nextNode.type,
            status: 'PASSED', durationMs: 1, conditionEvaluated: condition,
            output: { reachedStage: nextNode.name }
          });
          if (nextNode.type === 'END') {
            finalNodes.add(nextNode.id);
          } else {
            queue.push(nextNode.id);
          }
        }
      }
    }

    return {
      success: overallSuccess,
      dryRun: true,
      traversedNodeIds,
      traversedEdgeIds,
      finalNodeIds: Array.from(finalNodes),
      steps,
      finalContext: { ...mockInput, steps: stepOutputs },
      warnings
    };
  }

  public static async evaluateRuleGuard(
    db: any,
    tenantId: string,
    validationRulesetId: string | undefined,
    record: any,
    fields: any[] = []
  ): Promise<{ passed: boolean; errorMessage?: string }> {
    if (!validationRulesetId) return { passed: true };
    try {
      const client = db || globalPrisma;
      const ruleset = await client.validationRuleset.findFirst({
        where: { id: String(validationRulesetId), tenantId },
      });
      if (!ruleset || ruleset.status === 'DRAFT' || ruleset.status === 'ARCHIVED' || !Array.isArray(ruleset.rules)) {
        return { passed: true };
      }
      const globalListData = await loadGlobalListsForValidation(client, tenantId);
      const recData = record?.data && typeof record.data === 'object' ? { ...record.data, status: record.status } : record || {};
      const errs = validateRecordRules(recData, ruleset.rules as any[], fields, globalListData);
      const blocking = errs.filter((e) => e.enforcement === 'block' || e.severity === 'error');
      if (blocking.length > 0) {
        return { passed: false, errorMessage: blocking.map((e) => e.message).join(' | ') };
      }
      return { passed: true };
    } catch {
      return { passed: true };
    }
  }

  public static evaluateCondition(record: any, condition?: string, layout?: any[]): boolean {
    if (!condition || condition.trim() === '') return true;

    try {
      const context: Record<string, any> = {};
      
      if (record && typeof record === 'object') {
        Object.entries(record).forEach(([key, val]) => {
          context[key] = val;
        });
      }
      
      const mappedRecord = { ...record };
      
      if (layout && Array.isArray(layout)) {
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
        
        const getVal = (obj: any, fieldId: string): any => {
          if (!obj) return undefined;
          if (obj[fieldId] !== undefined) return obj[fieldId];
          for (const key in obj) {
            if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
              const nestedVal = getVal(obj[key], fieldId);
              if (nestedVal !== undefined) return nestedVal;
            }
          }
          return undefined;
        };

        allFields.forEach(f => {
          if (f.name) {
            const val = getVal(record, f.id);
            if (val !== undefined) {
              context[f.name] = val;
              mappedRecord[f.name] = val;
            }
          }
        });
      }

      context.record = mappedRecord;

      return this.safeEvaluateExpression(condition.trim(), context);
    } catch (e) {
      console.error('Error evaluating condition:', condition, e);
      return false;
    }
  }

  private static safeEvaluateExpression(expr: string, context: Record<string, any>): boolean {
    const clean = expr.trim();
    if (!clean || clean === 'true') return true;
    if (clean === 'false') return false;

    // Strip outer balanced parentheses
    if (clean.startsWith('(') && clean.endsWith(')')) {
      let depth = 0;
      let balanced = true;
      for (let i = 0; i < clean.length - 1; i++) {
        if (clean[i] === '(') depth++;
        else if (clean[i] === ')') depth--;
        if (depth === 0) {
          balanced = false;
          break;
        }
      }
      if (balanced) {
        return this.safeEvaluateExpression(clean.slice(1, -1), context);
      }
    }

    // Split top-level || then &&
    const orParts = this.splitTopLevel(clean, '||');
    if (orParts.length > 1) {
      return orParts.some(p => this.safeEvaluateExpression(p, context));
    }

    const andParts = this.splitTopLevel(clean, '&&');
    if (andParts.length > 1) {
      return andParts.every(p => this.safeEvaluateExpression(p, context));
    }

    // Unary negation
    if (clean.startsWith('!!')) {
      return Boolean(this.resolveOperand(clean.slice(2).trim(), context));
    }
    if (clean.startsWith('!')) {
      return !this.safeEvaluateExpression(clean.slice(1).trim(), context);
    }

    // String method calls: String(x).includes('y') or x.includes('y')
    const includesMatch = clean.match(/^(?:String\(([^)]+)\)|([a-zA-Z0-9_$.]+))\.(includes|startsWith|endsWith)\((.+)\)$/);
    if (includesMatch) {
      const targetKey = (includesMatch[1] || includesMatch[2]).trim();
      const method = includesMatch[3];
      const argVal = String(this.resolveOperand(includesMatch[4].trim(), context) ?? '');
      const targetVal = String(this.resolveOperand(targetKey, context) ?? '');
      if (method === 'includes') return targetVal.includes(argVal);
      if (method === 'startsWith') return targetVal.startsWith(argVal);
      if (method === 'endsWith') return targetVal.endsWith(argVal);
    }

    // Comparison operators
    const operators = ['===', '!==', '==', '!=', '>=', '<=', '>', '<'];
    for (const op of operators) {
      const parts = this.splitTopLevel(clean, op);
      if (parts.length === 2) {
        const left = this.resolveOperand(parts[0].trim(), context);
        const right = this.resolveOperand(parts[1].trim(), context);
        switch (op) {
          case '===': return left === right;
          case '!==': return left !== right;
          case '==': return left == right;
          case '!=': return left != right;
          case '>=': return Number(left) >= Number(right);
          case '<=': return Number(left) <= Number(right);
          case '>': return Number(left) > Number(right);
          case '<': return Number(left) < Number(right);
        }
      }
    }

    return Boolean(this.resolveOperand(clean, context));
  }

  private static splitTopLevel(expr: string, delimiter: string): string[] {
    const result: string[] = [];
    let depth = 0;
    let quote: string | null = null;
    let lastIdx = 0;

    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (quote) {
        if (ch === quote && expr[i - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && expr.slice(i, i + delimiter.length) === delimiter) {
        // Avoid matching '==' inside '===' or '!=' inside '!=='
        if ((delimiter === '==' || delimiter === '!=') && expr[i + 2] === '=') {
          continue;
        }
        result.push(expr.slice(lastIdx, i));
        i += delimiter.length - 1;
        lastIdx = i + 1;
      }
    }
    if (result.length > 0) {
      result.push(expr.slice(lastIdx));
      return result;
    }
    return [expr];
  }

  private static resolveOperand(token: string, context: Record<string, any>): any {
    const t = token.trim();
    if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
      return t.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
    }
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (t === 'null') return null;
    if (t === 'undefined') return undefined;
    if (t !== '' && !isNaN(Number(t))) return Number(t);

    // Support bracket notation e.g. record['case-amount'] or record["case-amount"] along with dot notation
    const normalized = t.replace(/\[['"]([^'"]+)['"]\]/g, '.$1');
    const parts = normalized.split('.').filter(Boolean);
    let current: any = context;
    for (const part of parts) {
      if (current == null || typeof current !== 'object') return undefined;
      if (part === '__proto__' || part === 'constructor' || part === 'prototype') return undefined;
      current = current[part];
    }
    return current;
  }

}
