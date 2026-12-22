import {
  SystemMapCategory,
  SystemMapEdgeData,
  SystemMapEntityNode,
  SystemMapPresetId,
} from './types';

export interface SystemMapPreset {
  id: SystemMapPresetId;
  label: string;
  description: string;
  categories: SystemMapCategory[] | 'ALL';
}

export const SYSTEM_MAP_PRESETS: SystemMapPreset[] = [
  {
    id: 'full',
    label: 'Full Ecosystem',
    description: 'Everything inside Aurora and all external connections',
    categories: 'ALL',
  },
  {
    id: 'external_flow',
    label: 'External & Customer Flow',
    description: 'Public portals, forms, email, core modules, integrations, payments & webhooks',
    categories: [
      'site',
      'form',
      'mailbox',
      'api_inbound',
      'module',
      'connector',
      'webhook',
      'payment',
      'external_manual',
    ],
  },
  {
    id: 'automations_ai',
    label: 'Automations & AI',
    description: 'Automations, workflows, schedules, AI agents, AI providers & connected modules',
    categories: [
      'module',
      'automation',
      'workflow',
      'agent',
      'scheduled_job',
      'ai_provider',
      'mailbox',
      'connector',
      'webhook',
    ],
  },
  {
    id: 'data_governance',
    label: 'Data & Reporting',
    description: 'Modules, global lists, validation rules, queues, reports, KPIs & templates',
    categories: [
      'module',
      'global_list',
      'validation_rule',
      'queue',
      'page',
      'report',
      'kpi',
      'document_template',
    ],
  },
];

export const CATEGORY_LABELS: Record<SystemMapCategory, { label: string; plural: string }> = {
  site: { label: 'Portal / Site', plural: 'Portals & Sites' },
  form: { label: 'Form', plural: 'Forms' },
  mailbox: { label: 'Mailbox', plural: 'Mailboxes' },
  api_inbound: { label: 'Inbound API', plural: 'Inbound API' },
  module: { label: 'Module', plural: 'Data Modules' },
  global_list: { label: 'Global List', plural: 'Global Lists' },
  validation_rule: { label: 'Validation Rule', plural: 'Validation Rules' },
  page: { label: 'Workspace Page', plural: 'Workspace Pages' },
  queue: { label: 'Work Queue', plural: 'Work Queues' },
  report: { label: 'Report', plural: 'Reports' },
  kpi: { label: 'Metric / KPI', plural: 'Metrics & KPIs' },
  document_template: { label: 'Document Template', plural: 'Document Templates' },
  automation: { label: 'Automation', plural: 'Automations' },
  workflow: { label: 'Workflow', plural: 'Workflows' },
  agent: { label: 'AI Agent', plural: 'AI Agents' },
  scheduled_job: { label: 'Scheduled Job', plural: 'Scheduled Jobs' },
  connector: { label: 'Integration', plural: '3rd-Party Integrations' },
  webhook: { label: 'Webhook', plural: 'Outbound Webhooks' },
  payment: { label: 'Payment Gateway', plural: 'Payment Gateways' },
  ai_provider: { label: 'AI Provider', plural: 'AI Providers' },
  external_manual: { label: 'Pinned External System', plural: 'Pinned External Systems' },
};

/** Secondary categories eligible for automatic stacking when a tenancy grows large */
export const STACKABLE_CATEGORIES = new Set<SystemMapCategory>([
  'global_list',
  'validation_rule',
  'page',
  'report',
  'kpi',
  'document_template',
  'scheduled_job',
]);

export const STACK_THRESHOLD = 5;

/**
 * Collapses large secondary categories into a single clean summary card and aggregates their edges,
 * unless the user has explicitly expanded that category.
 */
export function applyCategoryStacking(
  nodes: SystemMapEntityNode[],
  edges: SystemMapEdgeData[],
  enabled: boolean,
  expandedCategories: Set<SystemMapCategory>
): { nodes: SystemMapEntityNode[]; edges: SystemMapEdgeData[] } {
  if (!enabled) return { nodes, edges };

  const byCategory = new Map<SystemMapCategory, SystemMapEntityNode[]>();
  for (const n of nodes) {
    const list = byCategory.get(n.category) || [];
    list.push(n);
    byCategory.set(n.category, list);
  }

  const replacedIdToStackId = new Map<string, string>();
  const stackedNodes: SystemMapEntityNode[] = [];
  const emittedStacks = new Set<SystemMapCategory>();

  for (const n of nodes) {
    const group = byCategory.get(n.category) || [];
    const shouldStack =
      STACKABLE_CATEGORIES.has(n.category) &&
      group.length > STACK_THRESHOLD &&
      !expandedCategories.has(n.category);

    if (!shouldStack) {
      stackedNodes.push(n);
      continue;
    }

    const stackId = `stack:${n.category}`;
    replacedIdToStackId.set(n.id, stackId);

    if (!emittedStacks.has(n.category)) {
      emittedStacks.add(n.category);
      const activeCount = group.filter((g) => g.status === 'active').length;
      const catInfo = CATEGORY_LABELS[n.category];
      stackedNodes.push({
        id: stackId,
        entityId: stackId,
        zone: n.zone,
        band: n.band,
        category: n.category,
        label: `${catInfo.plural} (${group.length})`,
        subtitle: `${activeCount} active · Click to expand all`,
        description: `Grouped summary of ${group.length} ${catInfo.plural.toLowerCase()}. Click to expand individual cards.`,
        status: 'active',
        badge: 'Grouped',
        editorRoute: n.editorRoute,
        isStack: true,
        stackedCount: group.length,
        stackedCategory: n.category,
      });
    }
  }

  if (replacedIdToStackId.size === 0) {
    return { nodes, edges };
  }

  const dedupedEdges: SystemMapEdgeData[] = [];
  const seen = new Set<string>();
  for (const e of edges) {
    const src = replacedIdToStackId.get(e.source) || e.source;
    const tgt = replacedIdToStackId.get(e.target) || e.target;
    if (src === tgt) continue;
    const key = `${src}->${tgt}:${e.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dedupedEdges.push({
      ...e,
      id: `stacked_${key}`,
      source: src,
      target: tgt,
    });
  }

  return { nodes: stackedNodes, edges: dedupedEdges };
}
