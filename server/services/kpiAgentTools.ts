import { globalPrisma } from '../lib/prisma';
import { executeKpiEvaluation, normalizeKpiOut } from '../routes/kpiRoutes';

/**
 * Governed Global Metric tools for AI Agents, Digital Twin, and Workflow Assistants.
 * Calls the exact same evaluation engine as Workspace Pages, Module Blocks, and REST APIs.
 */
export const KPI_AGENT_TOOL_DECLARATIONS = [
  {
    name: 'list_global_metrics',
    description: 'List all active governed Global Metrics (KPIs) defined in Metric Studio for the current tenant, including their slugs, categories, targets, and certified status.',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Optional category filter (e.g. Sales, Operations, Finance)' }
      }
    }
  },
  {
    name: 'evaluate_global_metric',
    description: 'Evaluate a governed Global Metric by ID or slug using the canonical Metric Studio definition, with optional record or time-window scoping.',
    parameters: {
      type: 'object',
      properties: {
        idOrSlug: { type: 'string', description: 'The KPI ID or slug (e.g. monthly-revenue)' },
        recordId: { type: 'string', description: 'Optional record ID to scope the metric to a specific record' },
        linkFieldId: { type: 'string', description: 'Optional linking field ID on the metric source module' },
        timeHorizonOverride: { type: 'string', description: 'Optional time window override (today, this_week, mtd, qtd, ytd, trailing_30d, all_time)' }
      },
      required: ['idOrSlug']
    }
  }
];

export async function listGlobalMetricsTool(tenantId: string, category?: string) {
  const kpis = await globalPrisma.kpiDefinition.findMany({
    where: {
      tenantId,
      status: 'ACTIVE',
      ...(category ? { category } : {})
    },
    orderBy: { updatedAt: 'desc' }
  });
  return kpis.map((k) => {
    const n = normalizeKpiOut(k);
    return {
      id: n.id,
      slug: n.slug,
      name: n.name,
      category: n.category,
      description: n.description,
      format: n.format,
      targetValue: n.targetValue,
      timeHorizon: n.timeHorizon,
      certified: n.certified,
      ownerName: n.ownerName
    };
  });
}

export async function evaluateGlobalMetricTool(
  tenantId: string,
  idOrSlug: string,
  context?: { recordId?: string; linkFieldId?: string; timeHorizonOverride?: string }
) {
  const kpi = await globalPrisma.kpiDefinition.findFirst({
    where: {
      tenantId,
      OR: [{ id: idOrSlug }, { slug: idOrSlug }]
    }
  });
  if (!kpi) {
    return { error: `Global Metric "${idOrSlug}" not found.` };
  }
  const normalized = normalizeKpiOut(kpi);
  const result = await executeKpiEvaluation(tenantId, kpi, context);
  return {
    metric: {
      id: normalized.id,
      slug: normalized.slug,
      name: normalized.name,
      certified: normalized.certified,
      ownerName: normalized.ownerName
    },
    result,
    embedToken: `[[metric:${normalized.slug || normalized.id}]]`
  };
}
