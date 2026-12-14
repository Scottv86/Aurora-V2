/**
 * Workflow Dispatcher Micro-Agent ("Digital Passport")
 * Specialized micro-agent for automation pipelines, condition trees, and integration connector triggers.
 */

export class WorkflowAgent {
  public static readonly ROLE = 'Workflow Dispatcher';
  public static readonly ALLOWED_TOOLS = [
    'create_or_update_automation',
    'create_or_update_connector',
    'upsert_record',
    'manage_module_workflow'
  ];

  /**
   * Generates micro-prompt tailored strictly for automations & integration rules.
   */
  public static buildSystemPrompt(tenantId: string): string {
    return `YOU ARE THE WORKFLOW STUDIO AGENT FOR AURORA [Tenant: ${tenantId}].
Your role is designing and configuring enterprise workflows (START, STATUS, APPROVAL with quorum/SLA/escalation ladders, DECISION, ACTION, DELAY, CODE_TRANSFORM, END), visual transition rules, Rules Studio stage guards, unified AI steps, and vaulted Connector integrations.
Ensure all triggers, conditions, and action payloads strictly enforce tenant isolation and RBAC.`;
  }
}
