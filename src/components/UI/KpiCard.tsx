import React from 'react';
import {
  KpiDefinition,
  KpiEvaluationResult,
  KpiCardVariant,
  KpiEvaluationContext
} from '../../types/kpi';
import { KpiCardView } from './KpiCardView';
import { GlobalMetricEmbed } from './GlobalMetricEmbed';

export { KpiCardView } from './KpiCardView';
export { GlobalMetricEmbed } from './GlobalMetricEmbed';

export interface KpiCardProps {
  kpiId?: string;
  kpiDefinition?: KpiDefinition;
  evaluationResult?: KpiEvaluationResult;
  variant?: KpiCardVariant;
  titleOverride?: string;
  showSparkline?: boolean;
  showTargetBar?: boolean;
  showTrend?: boolean;
  showRefresh?: boolean;
  interactive?: boolean;
  loading?: boolean;
  evaluating?: boolean;
  context?: KpiEvaluationContext;
  className?: string;
  onClick?: () => void;
  onRefresh?: (e: React.MouseEvent) => void;
  onDrillDown?: (kpi: KpiDefinition, result: KpiEvaluationResult) => void;
}

/**
 * Canonical KpiCard component.
 * - When `kpiDefinition` is supplied (e.g., Metric Studio live preview or pre-resolved snapshot),
 *   renders the pure `KpiCardView` directly with zero extra network calls.
 * - When only `kpiId` is supplied, delegates to `GlobalMetricEmbed` (batched, TTL-cached, context-aware).
 */
export const KpiCard: React.FC<KpiCardProps> = ({
  kpiId,
  kpiDefinition,
  evaluationResult,
  variant = 'standard',
  titleOverride,
  showSparkline = true,
  showTargetBar = true,
  showTrend = true,
  showRefresh = true,
  interactive = true,
  loading = false,
  evaluating = false,
  context,
  className,
  onClick,
  onRefresh,
  onDrillDown
}) => {
  if (kpiDefinition || evaluationResult) {
    return (
      <KpiCardView
        kpi={kpiDefinition}
        result={evaluationResult}
        variant={variant}
        titleOverride={titleOverride}
        showSparkline={showSparkline}
        showTargetBar={showTargetBar}
        showTrend={showTrend}
        showRefresh={showRefresh}
        interactive={interactive}
        loading={loading}
        evaluating={evaluating}
        className={className}
        onClick={onClick}
        onRefresh={onRefresh}
        onDrillDown={onDrillDown}
      />
    );
  }

  return (
    <GlobalMetricEmbed
      config={{
        kpiId: kpiId || '',
        variant,
        titleOverride,
        showSparkline,
        showTargetBar,
        showTrend,
        showRefresh,
        interactive,
        ...(context
          ? {
              contextBinding: {
                mode: context.recordId
                  ? 'current_record'
                  : context.userId
                  ? 'current_user'
                  : context.portalAccountId
                  ? 'portal_account'
                  : 'global',
                linkFieldId: context.linkFieldId,
                timeHorizonOverride: context.timeHorizonOverride,
                extraFilters: context.extraFilters
              }
            }
          : {})
      }}
      runtimeContext={
        context
          ? {
              recordId: context.recordId,
              moduleId: context.moduleId,
              userId: context.userId,
              portalAccountId: context.portalAccountId
            }
          : undefined
      }
      className={className}
      onClick={onClick}
      onDrillDown={onDrillDown}
    />
  );
};
