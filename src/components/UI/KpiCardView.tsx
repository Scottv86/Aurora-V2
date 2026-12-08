import React from 'react';
import {
  Minus,
  Target,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  Archive,
  Lock,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  KpiDefinition,
  KpiEvaluationResult,
  KpiCardVariant,
  KpiEmbedErrorCode
} from '../../types/kpi';

export interface KpiCardViewProps {
  kpi?: KpiDefinition | null;
  result?: KpiEvaluationResult | null;
  variant?: KpiCardVariant;
  titleOverride?: string;
  showSparkline?: boolean;
  showTargetBar?: boolean;
  showTrend?: boolean;
  showRefresh?: boolean;
  interactive?: boolean;
  loading?: boolean;
  evaluating?: boolean;
  error?: string | null;
  errorCode?: KpiEmbedErrorCode | null;
  /** True when rendered inside a builder without a kpiId selected yet */
  unconfigured?: boolean;
  /** Active state for strip/pill filter items */
  active?: boolean;
  className?: string;
  onClick?: () => void;
  onRefresh?: (e: React.MouseEvent) => void;
  onDrillDown?: (kpi: KpiDefinition, result: KpiEvaluationResult) => void;
}

const STATUS_ICON_STYLES = {
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  rose: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  blue: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
  zinc: 'text-zinc-600 dark:text-zinc-400 bg-zinc-500/10 border-zinc-500/20'
} as const;

const STATUS_BADGE_STYLES = {
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30',
  zinc: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
} as const;

const STATUS_STROKE_HEX = {
  emerald: '#10b981',
  rose: '#f43f5e',
  amber: '#f59e0b',
  blue: '#3b82f6',
  zinc: '#71717a'
} as const;

export const KpiCardView: React.FC<KpiCardViewProps> = ({
  kpi,
  result,
  variant = 'standard',
  titleOverride,
  showSparkline = true,
  showTargetBar = true,
  showTrend = true,
  showRefresh = true,
  interactive = true,
  loading = false,
  evaluating = false,
  error = null,
  errorCode = null,
  unconfigured = false,
  active = false,
  className,
  onClick,
  onRefresh,
  onDrillDown
}) => {
  // 1. Unconfigured placeholder (for Studio canvases before a metric is picked)
  if (unconfigured) {
    if (variant === 'pill' || variant === 'strip') {
      return (
        <div
          className={cn(
            'inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-dashed border-indigo-400/50 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 text-xs font-semibold',
            className
          )}
        >
          <Sparkles size={13} />
          <span>Select Global Metric</span>
        </div>
      );
    }

    return (
      <div
        className={cn(
          'p-5 rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col items-center justify-center text-center gap-2 min-h-[120px] h-full',
          className
        )}
      >
        <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500">
          <Target size={18} />
        </div>
        <div>
          <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">Global Metric</p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Select a metric in properties to display live KPI data.
          </p>
        </div>
      </div>
    );
  }

  // 2. Loading skeleton (matched to variant)
  if (loading) {
    if (variant === 'pill') {
      return (
        <div
          className={cn(
            'inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/60 animate-pulse',
            className
          )}
        >
          <div className="w-3.5 h-3.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-3 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-8 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>
      );
    }
    if (variant === 'strip') {
      return (
        <div
          className={cn(
            'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/60 animate-pulse',
            className
          )}
        >
          <div className="w-5 h-5 rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>
      );
    }
    if (variant === 'minimal' || variant === 'compact') {
      return (
        <div
          className={cn(
            'p-4 rounded-2xl border border-zinc-200/60 dark:border-white/5 bg-white/40 dark:bg-white/[0.02] animate-pulse flex items-center justify-between gap-3',
            className
          )}
        >
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="space-y-1.5">
              <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-5 w-16 rounded bg-zinc-300 dark:bg-zinc-700" />
            </div>
          </div>
          <div className="h-5 w-12 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        </div>
      );
    }
    return (
      <div
        className={cn(
          'p-6 rounded-3xl border border-zinc-200/60 dark:border-white/5 bg-white/40 dark:bg-white/[0.02] animate-pulse flex flex-col justify-between min-h-[200px] h-full',
          className
        )}
      >
        <div className="flex justify-between items-center">
          <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
          <div className="h-8 w-8 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
        </div>
        <div className="h-8 w-24 bg-zinc-300 dark:bg-zinc-700 rounded my-2" />
        <div className="h-3 w-36 bg-zinc-200 dark:bg-zinc-800 rounded" />
      </div>
    );
  }

  // 3. Error / Archived / Missing / Forbidden degraded state
  if (error || errorCode) {
    const ErrorIcon =
      errorCode === 'ARCHIVED' ? Archive : errorCode === 'FORBIDDEN' ? Lock : AlertTriangle;
    const label =
      errorCode === 'ARCHIVED'
        ? 'Archived Metric'
        : errorCode === 'FORBIDDEN'
        ? 'Restricted Metric'
        : errorCode === 'NOT_FOUND'
        ? 'Unlinked Metric'
        : 'Metric Unavailable';

    if (variant === 'pill' || variant === 'strip') {
      return (
        <div
          title={error || label}
          className={cn(
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold',
            className
          )}
        >
          <ErrorIcon size={13} />
          <span className="truncate max-w-[140px]">{kpi?.name || label}</span>
        </div>
      );
    }

    return (
      <div
        className={cn(
          'p-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-500/10 flex items-center gap-3 h-full',
          className
        )}
      >
        <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
          <ErrorIcon size={16} />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
            {titleOverride || kpi?.name || label}
          </div>
          <div className="text-[11px] text-amber-700 dark:text-amber-400 truncate">
            {error || label}
          </div>
        </div>
      </div>
    );
  }

  // Resolve Icon & Derived Visual State
  const IconComponent =
    kpi?.iconName && (LucideIcons as any)[kpi.iconName]
      ? (LucideIcons as any)[kpi.iconName]
      : Target;

  const title = titleOverride || kpi?.name || 'Metric KPI';
  const formattedVal = result?.formattedValue || (result ? String(result.value) : '0');
  const changePct = result?.changePercent;
  const isUp = (changePct ?? 0) > 0;
  const isDown = (changePct ?? 0) < 0;
  const statusColor = (result?.statusColor || 'zinc') as keyof typeof STATUS_ICON_STYLES;

  const sparkPoints = result?.sparklineData || [];
  const minVal = sparkPoints.length > 0 ? Math.min(...sparkPoints.map((p) => p.value)) : 0;
  const maxVal = sparkPoints.length > 0 ? Math.max(...sparkPoints.map((p) => p.value)) : 100;
  const range = maxVal - minVal || 1;
  const svgWidth = variant === 'hero' ? 160 : variant === 'compact' ? 84 : 120;
  const svgHeight = variant === 'hero' ? 40 : variant === 'compact' ? 22 : 28;

  const pathData =
    sparkPoints.length > 1
      ? sparkPoints
          .map((p, i) => {
            const x = (i / (sparkPoints.length - 1)) * svgWidth;
            const y = svgHeight - ((p.value - minVal) / range) * (svgHeight - 4) - 2;
            return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const handleCardClick = () => {
    if (onClick) onClick();
    if (onDrillDown && kpi && result) onDrillDown(kpi, result);
  };

  // --- VARIANT: PILL (Top Nav Bar, Record Header Chips, Inline Badges) ---
  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={handleCardClick}
        className={cn(
          'inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all whitespace-nowrap',
          active
            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/25'
            : 'bg-white/80 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40',
          interactive && 'cursor-pointer',
          className
        )}
      >
        <IconComponent
          size={13}
          className={cn(
            active
              ? 'text-white'
              : statusColor === 'emerald'
              ? 'text-emerald-500'
              : statusColor === 'rose'
              ? 'text-rose-500'
              : statusColor === 'amber'
              ? 'text-amber-500'
              : statusColor === 'blue'
              ? 'text-blue-500'
              : 'text-zinc-400'
          )}
        />
        <span className="truncate max-w-[130px]">{title}</span>
        <span
          className={cn(
            'px-2 py-0.5 rounded-full text-[11px] font-bold border',
            active ? 'bg-white/20 text-white border-white/20' : STATUS_BADGE_STYLES[statusColor]
          )}
        >
          {formattedVal}
        </span>
      </button>
    );
  }

  // --- VARIANT: STRIP (Module List Ribbon, Queue Header Strip) ---
  if (variant === 'strip') {
    return (
      <button
        type="button"
        onClick={handleCardClick}
        className={cn(
          'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-150 border',
          active
            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/30'
            : 'bg-white/90 dark:bg-zinc-900/90 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40',
          interactive && 'cursor-pointer',
          className
        )}
      >
        <div
          className={cn(
            'p-1 rounded-lg border transition-colors',
            active ? 'bg-white/20 text-white border-white/20' : STATUS_ICON_STYLES[statusColor]
          )}
        >
          <IconComponent size={14} />
        </div>
        <span className="truncate max-w-[160px]">{title}</span>
        <span
          className={cn(
            'px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide border',
            active ? 'bg-white/25 text-white border-white/20' : STATUS_BADGE_STYLES[statusColor]
          )}
        >
          {formattedVal}
        </span>
        {showTrend && changePct !== undefined && !active && (
          <span
            className={cn(
              'text-[10px] font-bold flex items-center',
              isUp ? 'text-emerald-500' : isDown ? 'text-rose-500' : 'text-zinc-400'
            )}
          >
            {isUp ? <ArrowUpRight size={11} /> : isDown ? <ArrowDownRight size={11} /> : null}
            {changePct > 0 ? `+${changePct}%` : `${changePct}%`}
          </span>
        )}
      </button>
    );
  }

  // --- VARIANT: MINIMAL ---
  if (variant === 'minimal') {
    return (
      <div
        onClick={handleCardClick}
        className={cn(
          'flex items-center justify-between p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/80 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all',
          interactive && 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/80',
          className
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={cn('p-1.5 rounded-xl border shrink-0', STATUS_ICON_STYLES[statusColor])}>
            <IconComponent size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[160px]">
              {title}
            </div>
            <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">{formattedVal}</div>
          </div>
        </div>
        {changePct !== undefined && showTrend && (
          <div
            className={cn(
              'flex items-center text-xs font-semibold px-2 py-0.5 rounded-full shrink-0',
              isUp
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                : isDown
                ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
                : 'text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800'
            )}
          >
            {isUp ? <ArrowUpRight size={12} className="mr-0.5" /> : isDown ? <ArrowDownRight size={12} className="mr-0.5" /> : null}
            {changePct > 0 ? `+${changePct}%` : `${changePct}%`}
          </div>
        )}
      </div>
    );
  }

  // --- VARIANT: COMPACT (Dense Module Blocks, Page Strip Grids, Report KPI Rows) ---
  if (variant === 'compact') {
    return (
      <div
        onClick={handleCardClick}
        className={cn(
          'relative group p-4 bg-white/70 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-500/40 rounded-2xl transition-all flex flex-col justify-between gap-2.5 h-full overflow-hidden',
          interactive && 'cursor-pointer',
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={cn('p-1.5 rounded-xl border shrink-0', STATUS_ICON_STYLES[statusColor])}>
              <IconComponent size={15} />
            </div>
            <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
              {title}
            </h4>
          </div>
          {result?.statusLabel && (
            <span
              className={cn(
                'text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0',
                STATUS_BADGE_STYLES[statusColor]
              )}
            >
              {result.statusLabel}
            </span>
          )}
        </div>

        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-xl font-black text-zinc-900 dark:text-white tracking-tight">
              {formattedVal}
            </div>
            {showTrend && changePct !== undefined && (
              <div
                className={cn(
                  'flex items-center font-semibold text-[11px] mt-0.5',
                  isUp ? 'text-emerald-600 dark:text-emerald-400' : isDown ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-500 dark:text-zinc-400'
                )}
              >
                {isUp ? <ArrowUpRight size={12} className="mr-0.5" /> : isDown ? <ArrowDownRight size={12} className="mr-0.5" /> : <Minus size={12} className="mr-0.5" />}
                {changePct > 0 ? `+${changePct}%` : `${changePct}%`}
              </div>
            )}
          </div>

          {showSparkline && pathData && (
            <svg width={svgWidth} height={svgHeight} className="overflow-visible shrink-0">
              <path
                d={pathData}
                fill="none"
                stroke={STATUS_STROKE_HEX[statusColor]}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        {kpi?.targetValue && showTargetBar && result?.targetProgressPercent !== undefined && (
          <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1 rounded-full overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                statusColor === 'emerald'
                  ? 'bg-emerald-500'
                  : statusColor === 'rose'
                  ? 'bg-rose-500'
                  : statusColor === 'amber'
                  ? 'bg-amber-500'
                  : statusColor === 'blue'
                  ? 'bg-blue-500'
                  : 'bg-indigo-500'
              )}
              style={{ width: `${Math.min(100, Math.max(0, result.targetProgressPercent))}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  // --- VARIANT: STANDARD & HERO ---
  const isHero = variant === 'hero';
  return (
    <div
      onClick={handleCardClick}
      className={cn(
        'relative group bg-white/40 dark:bg-white/[0.03] backdrop-blur-xl border border-white/20 dark:border-white/5 hover:border-indigo-500/50 dark:hover:border-indigo-500/50 rounded-3xl transition-[border-color,box-shadow,background-color] duration-200 shadow-xl shadow-black/5 dark:shadow-none hover:shadow-indigo-500/10 flex flex-col justify-between h-full overflow-hidden',
        isHero ? 'p-7 min-h-[250px]' : 'p-6 min-h-[210px]',
        interactive && 'cursor-pointer',
        className
      )}
    >
      {/* Background subtle glow */}
      <div
        className={cn(
          'absolute -right-10 -top-10 w-28 h-28 rounded-full blur-3xl opacity-10 dark:opacity-20 pointer-events-none transition-all',
          statusColor === 'emerald'
            ? 'bg-emerald-500'
            : statusColor === 'rose'
            ? 'bg-rose-500'
            : statusColor === 'amber'
            ? 'bg-amber-500'
            : statusColor === 'blue'
            ? 'bg-blue-500'
            : 'bg-zinc-500'
        )}
      />

      {/* Header Row */}
      <div className="flex items-start justify-between gap-2 z-10 mb-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              'rounded-2xl border flex items-center justify-center transition-colors duration-200 shrink-0',
              isHero ? 'p-3.5' : 'p-3',
              STATUS_ICON_STYLES[statusColor]
            )}
          >
            <IconComponent size={isHero ? 24 : 20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h4
                className={cn(
                  'font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1',
                  isHero ? 'text-base' : 'text-sm'
                )}
              >
                {title}
              </h4>
              {kpi?.certified && (
                <span
                  title={kpi.ownerName ? `Certified by ${kpi.ownerName}` : 'Certified Global Metric'}
                  className="inline-flex items-center text-emerald-500 shrink-0"
                >
                  <ShieldCheck size={14} />
                </span>
              )}
            </div>
            {kpi?.category && (
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-medium">
                {kpi.category}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity shrink-0">
          {result?.statusLabel && (
            <span
              className={cn(
                'text-[10px] font-semibold px-2.5 py-0.5 rounded-full border',
                STATUS_BADGE_STYLES[statusColor]
              )}
            >
              {result.statusLabel}
            </span>
          )}
          {showRefresh && onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh metric"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors"
            >
              <RefreshCw
                size={13}
                className={cn(evaluating && 'animate-spin text-indigo-500 dark:text-indigo-400')}
              />
            </button>
          )}
        </div>
      </div>

      {/* Description if available */}
      {kpi?.description && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 my-1 z-10">
          {kpi.description}
        </p>
      )}

      {/* Main Metric Value & Sparkline Row */}
      <div className="my-3 z-10 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <span
            className={cn(
              'font-black text-zinc-900 dark:text-white tracking-tight truncate',
              isHero ? 'text-4xl lg:text-5xl' : 'text-2xl lg:text-3xl'
            )}
          >
            {formattedVal}
          </span>
          {kpi?.timeHorizon && kpi.timeHorizon !== 'all_time' && (
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-medium capitalize shrink-0">
              ({kpi.timeHorizon.replace('_', ' ')})
            </span>
          )}
        </div>

        {showSparkline && pathData && (
          <div className="hidden sm:block shrink-0">
            <svg width={svgWidth} height={svgHeight} className="overflow-visible">
              <path
                d={pathData}
                fill="none"
                stroke={STATUS_STROKE_HEX[statusColor]}
                strokeWidth={isHero ? '2.5' : '2'}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Footer / Target Progress Bar */}
      <div className="z-10 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs">
          {showTrend && changePct !== undefined ? (
            <div
              className={cn(
                'flex items-center font-semibold text-[11px]',
                isUp
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isDown
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            >
              {isUp ? (
                <ArrowUpRight size={13} className="mr-0.5" />
              ) : isDown ? (
                <ArrowDownRight size={13} className="mr-0.5" />
              ) : (
                <Minus size={13} className="mr-0.5" />
              )}
              <span>{changePct > 0 ? `+${changePct}%` : `${changePct}%`} vs prior</span>
            </div>
          ) : (
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
              {result?.matchedRecordCount !== undefined
                ? `${result.matchedRecordCount} records evaluated`
                : 'Active metric'}
            </div>
          )}

          {(result?.targetValue ?? kpi?.targetValue) && showTargetBar && result?.targetProgressPercent !== undefined && (
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {result.targetProgressPercent}% of goal
            </div>
          )}
        </div>

        {(result?.targetValue ?? kpi?.targetValue) && showTargetBar && result?.targetProgressPercent !== undefined && (
          <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                statusColor === 'emerald'
                  ? 'bg-emerald-500'
                  : statusColor === 'rose'
                  ? 'bg-rose-500'
                  : statusColor === 'amber'
                  ? 'bg-amber-500'
                  : statusColor === 'blue'
                  ? 'bg-blue-500'
                  : 'bg-indigo-500'
              )}
              style={{ width: `${Math.min(100, Math.max(0, result.targetProgressPercent))}%` }}
            />
          </div>
        )}

        {(result?.paceProjection || result?.anomaly) && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
            {result?.paceProjection && (
              <span
                className={cn(
                  'text-[10px] font-medium',
                  result.paceProjection.paceStatus === 'on_pace'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : result.paceProjection.paceStatus === 'slightly_behind'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {result.paceProjection.label}
              </span>
            )}
            {result?.anomaly && (
              <span
                className={cn(
                  'text-[10px] font-semibold px-1.5 py-0.5 rounded-full',
                  result.anomaly.direction === 'spike'
                    ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                )}
              >
                {result.anomaly.label}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
