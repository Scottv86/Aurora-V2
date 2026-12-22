import {
  Zap,
  FilePlus2,
  RefreshCw,
  ArrowRightLeft,
  UserCheck,
  Users,
  Link2,
  AtSign,
  ClipboardList,
  Clock,
  Timer,
  MousePointerClick,
  PhoneCall,
  Headphones,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  ListPlus,
  ListChecks,
  Archive,
  CalendarClock,
  CalendarCheck2,
  CloudDownload,
  Gauge,
  FlaskConical,
  Webhook,
  Filter,
  GitBranch,
  Repeat,
  Hourglass,
} from 'lucide-react';
import { flattenFields } from '../../../lib/utils';
import { resolveActionDefinition, ActionColor } from '../../../lib/actionLibrary';

export interface VisualConditionRow {
  id: string;
  fieldId: string;
  operator: string;
  value: string;
}

export interface TriggerDefinition {
  id: string;
  label: string;
  category: string;
  desc: string;
  icon: any;
  color: ActionColor;
}

export const TRIGGER_CATEGORIES = [
  'All',
  'Record Events',
  'Intake & Schedules',
  'Collaboration',
  'Manual & API',
  'Lists & Reference Data',
  'Service Desk',
  'Metrics & Governance',
] as const;

export const TRIGGER_CATALOG: TriggerDefinition[] = [
  { id: 'RECORD_CREATED', label: 'Record Created', category: 'Record Events', desc: 'When a new record is added to this module', icon: FilePlus2, color: 'indigo' },
  { id: 'RECORD_UPDATED', label: 'Record Updated', category: 'Record Events', desc: 'When any field on a record changes', icon: RefreshCw, color: 'blue' },
  { id: 'STATUS_CHANGED', label: 'Status Changed', category: 'Record Events', desc: 'When a record transitions between statuses', icon: ArrowRightLeft, color: 'violet' },
  { id: 'ASSIGNEE_CHANGED', label: 'Assignee Changed', category: 'Record Events', desc: 'When record ownership is reassigned', icon: UserCheck, color: 'indigo' },
  { id: 'PARTICIPANTS_CHANGED', label: 'Participants Changed', category: 'Record Events', desc: 'When record participants are updated', icon: Users, color: 'blue' },
  { id: 'RELATION_LINKED', label: 'Relation Linked', category: 'Record Events', desc: 'When a related record is linked', icon: Link2, color: 'emerald' },
  { id: 'USER_MENTIONED', label: 'User Mentioned', category: 'Collaboration', desc: 'When a user is @mentioned in comments', icon: AtSign, color: 'amber' },
  { id: 'FORM_SUBMITTED', label: 'Form Submitted', category: 'Intake & Schedules', desc: 'When a public or internal form is submitted', icon: ClipboardList, color: 'emerald' },
  { id: 'CRON', label: 'Scheduled (Cron)', category: 'Intake & Schedules', desc: 'Run automatically on a recurring time schedule', icon: Clock, color: 'amber' },
  { id: 'SLA_AGE', label: 'SLA Age Limit', category: 'Intake & Schedules', desc: 'When an open record exceeds an age threshold', icon: Timer, color: 'rose' },
  { id: 'QUICK_ACTION', label: 'Quick Action Button', category: 'Manual & API', desc: 'Triggered manually from a record detail button', icon: MousePointerClick, color: 'indigo' },
  { id: 'CALL_ONLY', label: 'Callable / Workflow Only', category: 'Manual & API', desc: 'Invoked from another workflow or API call', icon: PhoneCall, color: 'zinc' },
  { id: 'INBOUND_WEBHOOK', label: 'Inbound Webhook', category: 'Manual & API', desc: 'Triggered by an external HTTP POST with HMAC-SHA256 signature', icon: Webhook, color: 'violet' },
  { id: 'SERVICE_DESK_SESSION_STARTED', label: 'Service Desk Started', category: 'Service Desk', desc: 'When a new chat or call session begins', icon: Headphones, color: 'blue' },
  { id: 'SERVICE_DESK_ALLOCATED', label: 'Service Desk Allocated', category: 'Service Desk', desc: 'When a session is assigned to AI or Human', icon: UserPlus, color: 'indigo' },
  { id: 'SERVICE_DESK_ESCALATED', label: 'Service Desk Escalated', category: 'Service Desk', desc: 'When a session is handed off to a human queue', icon: AlertTriangle, color: 'amber' },
  { id: 'SERVICE_DESK_RESOLVED', label: 'Service Desk Resolved', category: 'Service Desk', desc: 'When a chat or call session is closed', icon: CheckCircle2, color: 'emerald' },
  { id: 'LIST_ROW_CREATED', label: 'List Row Added', category: 'Lists & Reference Data', desc: 'When a new row is added to a Global List', icon: ListPlus, color: 'emerald' },
  { id: 'LIST_ROW_UPDATED', label: 'List Row Updated', category: 'Lists & Reference Data', desc: 'When an existing row in a Global List is modified', icon: ListChecks, color: 'blue' },
  { id: 'LIST_ROW_RETIRED', label: 'List Row Retired / Hidden', category: 'Lists & Reference Data', desc: 'When a row is retired or hidden from active selections', icon: Archive, color: 'zinc' },
  { id: 'LIST_REPLACEMENT_SCHEDULED', label: 'List Replacement Scheduled', category: 'Lists & Reference Data', desc: 'When a future effective-dated replacement is scheduled for a list row', icon: CalendarClock, color: 'amber' },
  { id: 'LIST_REPLACEMENT_ACTIVATED', label: 'List Replacement Went Live', category: 'Lists & Reference Data', desc: 'When a scheduled effective-dated replacement cuts over and becomes active', icon: CalendarCheck2, color: 'emerald' },
  { id: 'LIST_CONNECTOR_SYNCED', label: 'List Synced from Connector', category: 'Lists & Reference Data', desc: 'When a connector-bound list completes syncing external data', icon: CloudDownload, color: 'indigo' },
  { id: 'KPI_THRESHOLD_BREACH', label: 'Metric Threshold Breached', category: 'Metrics & Governance', desc: 'When a KPI crosses its warning or critical threshold', icon: Gauge, color: 'rose' },
  { id: 'TEST_RUN_FAILED', label: 'Test Suite Run Failed', category: 'Metrics & Governance', desc: 'When an automated Test Studio run fails (ideal for alerts & defect routing)', icon: FlaskConical, color: 'rose' },
  { id: 'TEST_RUN_PASSED', label: 'Test Suite Run Passed', category: 'Metrics & Governance', desc: 'When an automated Test Studio run passes all checks', icon: FlaskConical, color: 'emerald' },
];

export const getFieldOperators = (field: any) => {
  if (!field) {
    return [
      { value: 'equals', label: 'equals' },
      { value: 'not_equals', label: 'does not equal' },
    ];
  }
  const type = field.type;
  if (type === 'number' || type === 'currency') {
    return [
      { value: 'equals', label: 'equals' },
      { value: 'not_equals', label: 'does not equal' },
      { value: 'greater_than', label: 'is greater than' },
      { value: 'less_than', label: 'is less than' },
      { value: 'is_empty', label: 'is empty' },
      { value: 'is_not_empty', label: 'is not empty' },
    ];
  }
  if (type === 'checkbox' || type === 'boolean') {
    return [
      { value: 'equals', label: 'is' },
      { value: 'not_equals', label: 'is not' },
    ];
  }
  return [
    { value: 'equals', label: 'equals' },
    { value: 'not_equals', label: 'does not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'is_empty', label: 'is empty' },
    { value: 'is_not_empty', label: 'is not empty' },
  ];
};

export const compileVisualConditions = (
  rows: VisualConditionRow[],
  matchType: 'AND' | 'OR',
  fields: any[]
): string => {
  if (!rows || rows.length === 0) return '';

  const compiledRows = rows
    .map((row) => {
      if (!row.fieldId) return null;

      const fieldDef = fields.find((f) => f.id === row.fieldId || f.name === row.fieldId);
      if (!fieldDef) return null;

      const variableName = fieldDef.name || fieldDef.id;
      const val = row.value ?? '';

      const isNumber = !isNaN(Number(val)) && val.trim() !== '';
      const formattedValue =
        val === 'true' || val === 'false'
          ? val
          : isNumber
          ? val
          : `'${val.replace(/'/g, "\\'")}'`;

      switch (row.operator) {
        case 'equals':
          return `${variableName} === ${formattedValue}`;
        case 'not_equals':
          return `${variableName} !== ${formattedValue}`;
        case 'greater_than':
          return `${variableName} > ${isNumber ? val : formattedValue}`;
        case 'less_than':
          return `${variableName} < ${isNumber ? val : formattedValue}`;
        case 'contains':
          return `String(${variableName}).includes(${formattedValue})`;
        case 'is_empty':
          return `(!${variableName} || ${variableName} === '')`;
        case 'is_not_empty':
          return `(!!${variableName} && ${variableName} !== '')`;
        default:
          return `${variableName} === ${formattedValue}`;
      }
    })
    .filter(Boolean);

  if (compiledRows.length === 0) return '';
  const delimiter = matchType === 'OR' ? ' || ' : ' && ';
  return compiledRows.join(delimiter);
};

export interface StepSummaryInfo {
  title: string;
  summary: string;
  icon: any;
  color: ActionColor;
  status: 'ready' | 'incomplete';
  missingHint?: string;
}

const CRON_LABELS: Record<string, string> = {
  '*/5 * * * *': 'Every 5 minutes',
  '*/15 * * * *': 'Every 15 minutes',
  '0 * * * *': 'Every hour',
  '0 0 * * *': 'Daily at midnight',
  GLOBAL: 'Global queue schedule',
};

export const getTriggerSummary = (
  triggerConfig: any,
  triggerType: string,
  selectedModuleId: string | null | undefined,
  modules: any[],
  globalLists: any[],
  actionPickerData: any,
  ruleModuleName?: string | null
): StepSummaryInfo => {
  const safeTriggerType = String(triggerType || 'RECORD_CREATED');
  const def = TRIGGER_CATALOG.find((t) => t.id === safeTriggerType) || {
    id: safeTriggerType,
    label: safeTriggerType.replace(/_/g, ' '),
    category: 'Event',
    desc: 'Starts this automation',
    icon: Zap,
    color: 'indigo' as ActionColor,
  };

  const allModules = [
    ...(modules || []),
    ...((actionPickerData?.modules as any[]) || []),
  ];
  const matchedMod = selectedModuleId
    ? allModules.find(
        (m) => m.id === selectedModuleId || m.slug === selectedModuleId || m.key === selectedModuleId
      )
    : null;
  const modName = matchedMod?.name || ruleModuleName || (selectedModuleId ? 'this module' : null);

  let summary = def.desc;
  let status: 'ready' | 'incomplete' = 'ready';
  let missingHint: string | undefined;

  if (triggerType === 'RECORD_CREATED') {
    summary = modName ? `When a new record is created in ${modName}` : 'When a new record is created (any module)';
  } else if (triggerType === 'RECORD_UPDATED') {
    summary = modName ? `When a record is updated in ${modName}` : 'When any record is updated (workspace-wide)';
  } else if (triggerType === 'STATUS_CHANGED') {
    const from = triggerConfig?.fromStatus || 'Any';
    const to = triggerConfig?.toStatus;
    if (to) {
      summary = `${modName ? `${modName} · ` : ''}Status changes from ${from} → ${to}`;
    } else {
      summary = `${modName ? `${modName} · ` : ''}When status changes to any stage`;
    }
  } else if (triggerType === 'CRON') {
    const expr = triggerConfig?.cronExpression || '*/5 * * * *';
    summary = `Runs ${CRON_LABELS[expr] || `on schedule (${expr})`}`;
  } else if (triggerType === 'SLA_AGE') {
    const hrs = triggerConfig?.ageLimitHours ?? 24;
    summary = `${modName ? `${modName} · ` : ''}When an open record exceeds ${hrs}h`;
  } else if (triggerType === 'FORM_SUBMITTED') {
    const form = (actionPickerData?.forms || []).find((f: any) => f.id === triggerConfig?.formId);
    summary = form ? `When "${form.name || form.title}" is submitted` : 'When any form is submitted';
  } else if (triggerType === 'KPI_THRESHOLD_BREACH') {
    const kpi = (actionPickerData?.kpis || []).find((k: any) => k.id === triggerConfig?.kpiId);
    if (kpi) {
      summary = `When metric "${kpi.name}" breaches its threshold`;
    } else {
      summary = 'Select a metric (KPI) to monitor';
      status = 'incomplete';
      missingHint = 'Select KPI';
    }
  } else if (triggerType === 'RELATION_LINKED') {
    const relMod = modules.find((m) => m.id === triggerConfig?.linkedModuleId);
    summary = relMod ? `When a ${relMod.name} record is linked` : 'When any related record is linked';
  } else if (triggerType.startsWith('LIST_')) {
    const lst = globalLists.find((l) => l.id === triggerConfig?.listId);
    summary = lst ? `Global List "${lst.name}" · ${def.label}` : `Any Global List · ${def.label}`;
  } else if (triggerType === 'INBOUND_WEBHOOK') {
    summary = triggerConfig?.secret
      ? 'Signed HTTP POST webhook (HMAC verified)'
      : 'HTTP POST webhook (add HMAC secret for verification)';
  } else if (triggerType === 'TEST_RUN_FAILED' || triggerType === 'TEST_RUN_PASSED') {
    const suite = triggerConfig?.suiteId && triggerConfig.suiteId !== 'ANY' ? `Suite ${triggerConfig.suiteId}` : 'Any Test Suite';
    summary = `${suite} · ${triggerType === 'TEST_RUN_FAILED' ? 'on failure' : 'on pass'}`;
  } else if (modName) {
    summary = `${modName} · ${def.desc}`;
  }

  return {
    title: def.label,
    summary,
    icon: def.icon,
    color: def.color,
    status,
    missingHint,
  };
};

const OPERATOR_LABELS: Record<string, string> = {
  equals: '=',
  not_equals: '≠',
  greater_than: '>',
  less_than: '<',
  contains: 'contains',
  is_empty: 'is empty',
  is_not_empty: 'is not empty',
};

export const getFilterSummary = (
  visualConditions: VisualConditionRow[],
  conditionMatchType: 'AND' | 'OR',
  isAdvancedCondition: boolean,
  conditions: string,
  fields: any[],
  validationRulesetId?: string
): StepSummaryInfo => {
  if (isAdvancedCondition) {
    const trimmed = (conditions || '').trim();
    return {
      title: 'Filter (Expression)',
      summary: trimmed ? `Only continue if: ${trimmed}` : 'Write a condition expression',
      icon: Filter,
      color: 'amber',
      status: trimmed ? 'ready' : 'incomplete',
      missingHint: trimmed ? undefined : 'Add expression',
    };
  }

  const validRows = (visualConditions || []).filter((r) => r.fieldId);
  if (validRows.length === 0 && !validationRulesetId) {
    return {
      title: 'Only continue if…',
      summary: 'Add at least one condition to filter matching records',
      icon: Filter,
      color: 'amber',
      status: 'incomplete',
      missingHint: 'Add condition',
    };
  }

  const joiner = conditionMatchType === 'OR' ? ' OR ' : ' AND ';
  const parts = validRows.slice(0, 2).map((row) => {
    const f = fields.find((x) => x.id === row.fieldId || x.name === row.fieldId);
    const label = f?.label || f?.name || row.fieldId;
    const op = OPERATOR_LABELS[row.operator] || row.operator;
    if (row.operator === 'is_empty' || row.operator === 'is_not_empty') {
      return `${label} ${op}`;
    }
    return `${label} ${op} ${row.value || '""'}`;
  });

  if (validRows.length > 2) {
    parts.push(`+${validRows.length - 2} more`);
  }
  if (validationRulesetId) {
    parts.push('Rules Studio guard');
  }

  return {
    title: 'Only continue if…',
    summary: parts.join(joiner),
    icon: Filter,
    color: 'amber',
    status: 'ready',
  };
};

export const getActionSummary = (
  action: any,
  modules: any[],
  actionPickerData: any
): StepSummaryInfo => {
  const type = String(action?.type || '');
  const cfg = action?.config || {};
  const def = resolveActionDefinition(type);

  let icon = def?.icon || Zap;
  let color: ActionColor = def?.color || 'indigo';
  if (type === 'IF_CONDITION' || type === 'SWITCH_CASE') {
    icon = GitBranch;
    color = 'amber';
  } else if (type === 'LOOP_FOREACH') {
    icon = Repeat;
    color = 'violet';
  } else if (type === 'DELAY') {
    icon = Hourglass;
    color = 'zinc';
  }

  const title = cfg.stepName || def?.label || (type ? type.replace(/_/g, ' ') : 'Choose an action');
  let summary = def?.desc || 'Run automated step';
  let status: 'ready' | 'incomplete' = 'ready';
  let missingHint: string | undefined;

  if (!type) {
    return {
      title,
      summary: 'Select what this step should do',
      icon,
      color,
      status: 'incomplete',
      missingHint: 'Select action',
    };
  }

  const findModName = (id?: string) => modules.find((m) => m.id === id)?.name;
  const fieldCount = cfg.fields && typeof cfg.fields === 'object' ? Object.keys(cfg.fields).length : 0;

  switch (type) {
    case 'CREATE_RECORD': {
      const mName = findModName(cfg.targetModuleId);
      if (!mName) {
        summary = 'Choose a target module and fields to populate';
        status = 'incomplete';
        missingHint = 'Select module';
      } else {
        summary = `Create in ${mName} · ${fieldCount} ${fieldCount === 1 ? 'field' : 'fields'} mapped`;
      }
      break;
    }
    case 'UPDATE_RECORD':
    case 'UPDATE': {
      const target = cfg.targetType === 'SPECIFIC' ? findModName(cfg.targetModuleId) || 'specific record' : 'triggering record';
      if (fieldCount === 0) {
        summary = `Update ${target} · select fields to change`;
        status = 'incomplete';
        missingHint = 'Map fields';
      } else {
        summary = `Update ${target} · ${fieldCount} ${fieldCount === 1 ? 'field' : 'fields'} updated`;
      }
      break;
    }
    case 'ROUTE_TO_MODULE': {
      const mName = findModName(cfg.targetModuleId);
      if (!mName) {
        summary = 'Choose a destination module';
        status = 'incomplete';
        missingHint = 'Select module';
      } else {
        summary = `Move record into "${mName}"${cfg.archiveSource ? ' · archive source' : ''}`;
      }
      break;
    }
    case 'GET_RECORD': {
      const mName = findModName(cfg.targetModuleId);
      if (!mName) {
        summary = 'Choose a module to look up a record in';
        status = 'incomplete';
        missingHint = 'Select module';
      } else {
        summary = `Look up in ${mName}${cfg.queryField ? ` where ${cfg.queryField} = ${cfg.queryValue || '…'}` : ''}`;
      }
      break;
    }
    case 'SEND_EMAIL':
    case 'EMAIL': {
      const to = cfg.to || cfg.recipient || cfg.toEmail;
      const subj = cfg.subject;
      if (!to) {
        summary = 'Set recipient email and subject';
        status = 'incomplete';
        missingHint = 'Add recipient';
      } else {
        summary = `To ${to}${subj ? ` · "${subj}"` : ''}`;
      }
      break;
    }
    case 'SEND_NOTIFICATION':
    case 'NOTIFY': {
      const msg = cfg.message || cfg.title;
      summary = msg ? `Notify: "${String(msg).slice(0, 60)}"` : 'Configure notification recipient and message';
      if (!msg) {
        status = 'incomplete';
        missingHint = 'Add message';
      }
      break;
    }
    case 'ADD_COMMENT': {
      const body = cfg.body || cfg.comment || cfg.message;
      summary = body ? `Post comment: "${String(body).slice(0, 60)}"` : 'Write comment body';
      if (!body) {
        status = 'incomplete';
        missingHint = 'Add text';
      }
      break;
    }
    case 'WEBHOOK':
    case 'HTTP_REQUEST': {
      const url = cfg.url || cfg.endpoint;
      const method = (cfg.method || 'POST').toUpperCase();
      if (!url) {
        summary = 'Enter target HTTP endpoint URL';
        status = 'incomplete';
        missingHint = 'Add URL';
      } else {
        summary = `${method} ${url}`;
      }
      break;
    }
    case 'SET_ASSIGNEE': {
      const member = (actionPickerData?.members || []).find((m: any) => m.id === cfg.assigneeId || m.id === cfg.userId);
      const team = (actionPickerData?.teams || []).find((t: any) => t.id === cfg.teamId);
      if (member) {
        summary = `Assign to ${member.name || member.email}`;
      } else if (team) {
        summary = `Assign to team ${team.name}`;
      } else if (cfg.assigneeId || cfg.userId) {
        summary = `Assign to ${cfg.assigneeId || cfg.userId}`;
      } else {
        summary = 'Choose a user or team to assign';
        status = 'incomplete';
        missingHint = 'Select assignee';
      }
      break;
    }
    case 'INVOKE_AGENT':
    case 'AI_AGENT': {
      const agent = (actionPickerData?.agents || []).find((a: any) => a.id === cfg.agentId);
      if (agent) {
        summary = `Run AI Agent "${agent.name}"`;
      } else {
        summary = 'Select an AI Agent to invoke';
        status = 'incomplete';
        missingHint = 'Select agent';
      }
      break;
    }
    case 'CALL_AUTOMATION': {
      const targetAuto = (actionPickerData?.automations || []).find((a: any) => a.id === cfg.automationId);
      if (targetAuto) {
        summary = `Trigger automation "${targetAuto.name}"`;
      } else {
        summary = 'Choose an automation to call';
        status = 'incomplete';
        missingHint = 'Select automation';
      }
      break;
    }
    case 'START_WORKFLOW': {
      const targetWf = (actionPickerData?.workflows || []).find((w: any) => w.id === cfg.workflowId);
      if (targetWf) {
        summary = `Start workflow "${targetWf.name}"`;
      } else {
        summary = 'Choose a workflow to start';
        status = 'incomplete';
        missingHint = 'Select workflow';
      }
      break;
    }
    case 'IF_CONDITION': {
      const vRows = Array.isArray(cfg.visualConditions) ? cfg.visualConditions.filter((r: any) => r.fieldId) : [];
      if (vRows.length > 0) {
        const joiner = cfg.conditionMatchType === 'OR' ? ' OR ' : ' AND ';
        const preview = vRows
          .slice(0, 2)
          .map((r: any) => `${r.fieldId} ${OPERATOR_LABELS[r.operator] || r.operator} ${r.value ?? ''}`.trim())
          .join(joiner);
        summary = `If ${preview}${vRows.length > 2 ? ` +${vRows.length - 2} more` : ''}`;
      } else if (cfg.condition?.trim()) {
        summary = `Continue branch if: ${cfg.condition}`;
      } else {
        summary = 'Enter a condition to branch on';
        status = 'incomplete';
        missingHint = 'Add condition';
      }
      break;
    }
    case 'SWITCH_CASE': {
      if (cfg.switchValue?.trim()) {
        summary = `Branch on ${cfg.switchValue}`;
      } else {
        summary = 'Specify value to match';
        status = 'incomplete';
        missingHint = 'Add match value';
      }
      break;
    }
    case 'LOOP_FOREACH': {
      if (cfg.arrayPath?.trim()) {
        summary = `Repeat for each item in ${cfg.arrayPath}`;
      } else {
        summary = 'Specify array / list path to iterate';
        status = 'incomplete';
        missingHint = 'Add array path';
      }
      break;
    }
    case 'DELAY': {
      const secs = cfg.delaySeconds ?? 5;
      summary = `Pause for ${secs} ${secs === 1 ? 'second' : 'seconds'}`;
      break;
    }
    default: {
      if (cfg.targetModuleId && findModName(cfg.targetModuleId)) {
        summary = `${def?.label || type.replace(/_/g, ' ')} · ${findModName(cfg.targetModuleId)}`;
      }
      break;
    }
  }

  return {
    title,
    summary,
    icon,
    color,
    status,
    missingHint,
  };
};

export interface VariableGroup {
  label: string;
  items: { label: string; token: string }[];
}

export const buildVariableSuggestions = (
  triggerModuleId: string | null | undefined,
  triggerFields: any[],
  modules: any[],
  actions: any[],
  upToActionIdx?: number
): VariableGroup[] => {
  const groups: VariableGroup[] = [
    {
      label: 'Trigger Event',
      items: [
        { label: 'Triggering Record ID', token: '{{ trigger.record.id }}' },
        { label: 'Triggering User Email', token: '{{ trigger.user.email }}' },
        { label: 'Triggering User ID', token: '{{ trigger.user.id }}' },
      ],
    },
  ];

  const triggerModName = triggerModuleId
    ? modules.find((m) => m.id === triggerModuleId)?.name || 'Trigger Record'
    : 'Trigger Record';

  if (triggerFields && triggerFields.length > 0) {
    groups.push({
      label: `${triggerModName} Fields`,
      items: triggerFields
        .filter((f) => f.id)
        .slice(0, 20)
        .map((f) => ({
          label: f.label || f.name || f.id,
          token: `{{ trigger.record.${f.id} }}`,
        })),
    });
  }

  const limit = typeof upToActionIdx === 'number' ? upToActionIdx : actions.length;
  (actions || []).slice(0, limit).forEach((prevAction, prevIdx) => {
    const prevType = String(prevAction?.type || '');
    const def = prevType ? resolveActionDefinition(prevType) : undefined;
    const stepTitle =
      prevAction?.config?.stepName ||
      def?.label ||
      (prevType ? prevType.replace(/_/g, ' ') : `Step ${prevIdx + 1}`);
    const items: { label: string; token: string }[] = [
      { label: 'Output Record ID', token: `{{ steps.${prevIdx}.output.id }}` },
    ];

    if (prevAction?.config?.targetModuleId) {
      const prevMod = modules.find((m) => m.id === prevAction.config.targetModuleId);
      const prevFields = prevMod ? flattenFields(prevMod.layout || []) : [];
      prevFields
        .filter((f) => f.id)
        .slice(0, 10)
        .forEach((f) => {
          items.push({
            label: f.label || f.name || f.id,
            token: `{{ steps.${prevIdx}.output.${f.id} }}`,
          });
        });
    }

    groups.push({
      label: `Step ${prevIdx + 1}: ${stepTitle}`,
      items,
    });
  });

  return groups;
};

export interface StarterRecipe {
  id: string;
  title: string;
  desc: string;
  actionTypes: string[];
  buildActions: () => any[];
}

export const STARTER_RECIPES: StarterRecipe[] = [
  {
    id: 'email_notify',
    title: 'Send email alert',
    desc: 'Email a recipient with record details when triggered',
    actionTypes: ['SEND_EMAIL'],
    buildActions: () => [
      {
        type: 'SEND_EMAIL',
        config: {
          to: '{{ trigger.user.email }}',
          subject: 'Update on record {{ trigger.record.id }}',
          body: 'A record was updated and triggered this automation.',
        },
      },
    ],
  },
  {
    id: 'route_assign',
    title: 'Route & assign',
    desc: 'Move the record to a destination module and assign an owner',
    actionTypes: ['ROUTE_TO_MODULE', 'SET_ASSIGNEE'],
    buildActions: () => [
      { type: 'ROUTE_TO_MODULE', config: { targetModuleId: '', archiveSource: false } },
      { type: 'SET_ASSIGNEE', config: { assignmentType: 'USER', assigneeId: '' } },
    ],
  },
  {
    id: 'ai_agent',
    title: 'Run an AI Agent',
    desc: 'Hand off the record to an Aurora AI Agent to triage or enrich',
    actionTypes: ['INVOKE_AGENT'],
    buildActions: () => [
      { type: 'INVOKE_AGENT', config: { agentId: '', prompt: 'Review record {{ trigger.record.id }} and summarize next steps.' } },
    ],
  },
  {
    id: 'outbound_webhook',
    title: 'Call external webhook',
    desc: 'POST the triggering record payload to Slack, Make, or an API',
    actionTypes: ['WEBHOOK'],
    buildActions: () => [
      { type: 'WEBHOOK', config: { method: 'POST', url: '', headers: {}, body: '' } },
    ],
  },
];

export const generateSampleJsonFromFields = (fields: any[]): string => {
  const sample: Record<string, any> = {};
  (fields || []).slice(0, 12).forEach((f) => {
    const key = f.name || f.id;
    if (!key) return;
    const t = String(f.type || 'text').toLowerCase();
    if (t === 'number' || t === 'currency') {
      sample[key] = 2500;
    } else if (t === 'checkbox' || t === 'boolean') {
      sample[key] = true;
    } else if (t === 'email') {
      sample[key] = 'alex@example.com';
    } else if (t === 'date' || t === 'datetime') {
      sample[key] = new Date().toISOString().slice(0, 10);
    } else if (t === 'select' || t === 'status') {
      const firstOpt = Array.isArray(f.options) && f.options.length > 0
        ? typeof f.options[0] === 'string'
          ? f.options[0]
          : f.options[0]?.value || f.options[0]?.label || 'Open'
        : 'Open';
      sample[key] = firstOpt;
    } else {
      sample[key] = `Sample ${f.label || key}`;
    }
  });
  if (Object.keys(sample).length === 0) {
    return JSON.stringify({ status: 'New', priority: 'High', amount: 5000 }, null, 2);
  }
  return JSON.stringify(sample, null, 2);
};
