import React from 'react';
import * as LucideIcons from 'lucide-react';
import { Target } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  KpiRibbonItem,
  GlobalMetricEmbedConfig,
  KpiDefinition,
  KpiEvaluationResult
} from '../../types/kpi';
import { GlobalMetricEmbed, GlobalMetricRuntimeContext } from './GlobalMetricEmbed';

export interface KpiRibbonProps {
  /** Legacy static or KPI-linked ribbon items */
  items?: KpiRibbonItem[];
  /** Simple list of Global Metric IDs (automatically batched into one API request) */
  kpiIds?: string[];
  /** Full GlobalMetricEmbedConfig list (preferred for Module ribbons, Queue headers, Record headers) */
  metrics?: GlobalMetricEmbedConfig[];
  runtimeContext?: GlobalMetricRuntimeContext;
  variant?: 'strip' | 'pill';
  activeItemId?: string;
  onSelectItem?: (item: KpiRibbonItem) => void;
  onDrillDown?: (kpi: KpiDefinition, result: KpiEvaluationResult) => void;
  className?: string;
}

export const KpiRibbon: React.FC<KpiRibbonProps> = ({
  items = [],
  kpiIds = [],
  metrics = [],
  runtimeContext,
  variant = 'strip',
  activeItemId,
  onSelectItem,
  onDrillDown,
  className
}) => {
  // Normalize into a unified render list
  const hasRichMetrics = metrics.length > 0;
  const hasKpiIds = !hasRichMetrics && items.length === 0 && kpiIds.length > 0;

  if (!hasRichMetrics && !hasKpiIds && items.length === 0) return null;

  return (
    <div
      className={cn(
        'flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-1',
        className
      )}
    >
      {hasRichMetrics &&
        metrics.map((cfg, idx) => (
          <GlobalMetricEmbed
            key={`${cfg.kpiId}_${idx}`}
            config={{ ...cfg, variant: cfg.variant || variant }}
            runtimeContext={runtimeContext}
            active={activeItemId === cfg.kpiId}
            onClick={
              onSelectItem
                ? () =>
                    onSelectItem({
                      id: cfg.kpiId,
                      kpiId: cfg.kpiId,
                      label: cfg.titleOverride || 'Metric'
                    })
                : undefined
            }
            onDrillDown={onDrillDown}
          />
        ))}

      {hasKpiIds &&
        kpiIds.map((id) => (
          <GlobalMetricEmbed
            key={id}
            config={{ kpiId: id, variant }}
            runtimeContext={runtimeContext}
            active={activeItemId === id}
            onClick={
              onSelectItem
                ? () => onSelectItem({ id, kpiId: id, label: 'Metric' })
                : undefined
            }
            onDrillDown={onDrillDown}
          />
        ))}

      {!hasRichMetrics &&
        !hasKpiIds &&
        items.map((item) => {
          if (item.kpiId) {
            return (
              <GlobalMetricEmbed
                key={item.id}
                config={{
                  kpiId: item.kpiId,
                  variant,
                  titleOverride: item.label
                }}
                runtimeContext={runtimeContext}
                active={activeItemId === item.id}
                onClick={onSelectItem ? () => onSelectItem(item) : undefined}
                onDrillDown={onDrillDown}
              />
            );
          }

          const isActive = activeItemId === item.id;
          const IconComponent =
            item.iconName && (LucideIcons as any)[item.iconName]
              ? (LucideIcons as any)[item.iconName]
              : Target;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem && onSelectItem(item)}
              className={cn(
                'flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-150 border',
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
                  : 'bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40'
              )}
            >
              <div
                className={cn(
                  'p-1 rounded-md transition-colors',
                  isActive
                    ? 'bg-white/20 text-white'
                    : item.color || 'text-zinc-400 bg-zinc-100 dark:bg-zinc-800'
                )}
              >
                <IconComponent size={14} />
              </div>
              <span>{item.label}</span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide transition-colors',
                  isActive
                    ? 'bg-white/25 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700/60'
                )}
              >
                {item.filterValue ?? '--'}
              </span>
            </button>
          );
        })}
    </div>
  );
};
