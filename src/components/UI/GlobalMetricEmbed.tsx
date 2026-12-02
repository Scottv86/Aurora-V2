import React, { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import {
  GlobalMetricEmbedConfig,
  KpiDefinition,
  KpiEvaluationResult,
  KpiEvaluationContext
} from '../../types/kpi';
import { usePlatform } from '../../hooks/usePlatform';
import { useGlobalMetric } from '../../hooks/useGlobalMetric';
import { KpiCardView } from './KpiCardView';
import { MetricDrillDownDrawer } from './MetricDrillDownDrawer';
import { cn } from '../../lib/utils';

export interface GlobalMetricRuntimeContext {
  recordId?: string;
  moduleId?: string;
  userId?: string;
  portalAccountId?: string;
}

export interface GlobalMetricEmbedProps {
  config?: GlobalMetricEmbedConfig | null;
  runtimeContext?: GlobalMetricRuntimeContext;
  /** Optional tenantId override (required for publicMode/external portals where usePlatform isn't mounted) */
  tenantIdOverride?: string;
  publicMode?: boolean;
  /** Builder/Studio edit mode: disables interactive drill-down and surfaces quick "Edit in Studio" badge */
  editMode?: boolean;
  active?: boolean;
  className?: string;
  onClick?: () => void;
  onDrillDown?: (kpi: KpiDefinition, result: KpiEvaluationResult) => void;
  onEditMetric?: (kpiId: string, kpi?: KpiDefinition | null) => void;
}

export const GlobalMetricEmbed: React.FC<GlobalMetricEmbedProps> = ({
  config,
  runtimeContext,
  tenantIdOverride,
  publicMode = false,
  editMode = false,
  active = false,
  className,
  onClick,
  onDrillDown,
  onEditMetric
}) => {
  const platform = usePlatform();
  const tenantId = tenantIdOverride || platform?.tenant?.id || 't1';

  const kpiId = config?.kpiId;

  const evaluationContext = useMemo<KpiEvaluationContext | undefined>(() => {
    const binding = config?.contextBinding;
    if (!binding && !runtimeContext?.portalAccountId) return undefined;

    const ctx: KpiEvaluationContext = {};
    if (binding?.timeHorizonOverride) ctx.timeHorizonOverride = binding.timeHorizonOverride;
    if (binding?.extraFilters?.length) ctx.extraFilters = binding.extraFilters;

    if (binding?.mode === 'current_record' && runtimeContext?.recordId) {
      ctx.recordId = runtimeContext.recordId;
      ctx.moduleId = runtimeContext.moduleId;
      if (binding.linkFieldId) ctx.linkFieldId = binding.linkFieldId;
    } else if (binding?.mode === 'current_user' && runtimeContext?.userId) {
      ctx.userId = runtimeContext.userId;
      if (binding.linkFieldId) ctx.linkFieldId = binding.linkFieldId;
    } else if (
      (binding?.mode === 'portal_account' || publicMode) &&
      runtimeContext?.portalAccountId
    ) {
      ctx.portalAccountId = runtimeContext.portalAccountId;
      if (binding?.linkFieldId) ctx.linkFieldId = binding.linkFieldId;
    }

    return Object.keys(ctx).length > 0 ? ctx : undefined;
  }, [config?.contextBinding, runtimeContext, publicMode]);

  const { kpi, result, loading, evaluating, error, errorCode, refresh } = useGlobalMetric({
    tenantId,
    kpiId,
    context: evaluationContext,
    disabled: !kpiId,
    publicMode
  });

  const [drillDownOpen, setDrillDownOpen] = useState(false);

  const resolvedVariant = config?.variant || kpi?.defaultVariant || 'standard';

  const handleRefresh = (e: React.MouseEvent) => {
    e.stopPropagation();
    refresh();
  };

  const handleDefaultClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (!onDrillDown && !publicMode && !editMode && kpi) {
      setDrillDownOpen(true);
    }
  };

  const view = (
    <KpiCardView
      kpi={kpi}
      result={result}
      variant={resolvedVariant}
      titleOverride={config?.titleOverride}
      showSparkline={config?.showSparkline ?? true}
      showTargetBar={config?.showTargetBar ?? true}
      showTrend={config?.showTrend ?? true}
      showRefresh={config?.showRefresh ?? !editMode}
      interactive={editMode ? false : (config?.interactive ?? true)}
      loading={loading}
      evaluating={evaluating}
      error={error}
      errorCode={errorCode}
      unconfigured={!kpiId}
      active={active}
      className={className}
      onClick={editMode ? undefined : handleDefaultClick}
      onRefresh={editMode ? undefined : handleRefresh}
      onDrillDown={editMode ? undefined : onDrillDown}
    />
  );

  const drawer = drillDownOpen ? (
    <MetricDrillDownDrawer
      isOpen={drillDownOpen}
      onClose={() => setDrillDownOpen(false)}
      tenantId={tenantId}
      kpi={kpi}
      result={result}
      onNavigateToModule={(modId) => {
        window.location.assign(`/module/${modId}`);
      }}
    />
  ) : null;

  if (!onEditMetric || !kpiId || resolvedVariant === 'pill' || resolvedVariant === 'strip') {
    return (
      <>
        {view}
        {drawer}
      </>
    );
  }

  return (
    <div className={cn('relative group/metric-embed h-full w-full')}>
      <div className="absolute top-2.5 right-2.5 opacity-0 group-hover/metric-embed:opacity-100 transition-opacity z-20 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-md text-white p-1 rounded-xl shadow-lg border border-zinc-700 text-[10px] font-bold">
        <span className="px-2 py-0.5 text-indigo-300 bg-indigo-950/70 rounded-md">
          Global Metric
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEditMetric(kpiId, kpi);
          }}
          className="px-2 py-0.5 hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
        >
          <Pencil size={10} />
          Edit in Studio
        </button>
      </div>
      {view}
      {drawer}
    </div>
  );
};
