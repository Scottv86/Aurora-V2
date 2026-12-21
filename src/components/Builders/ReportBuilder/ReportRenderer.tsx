import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart as ReBarChart,
  Bar,
  LineChart as ReLineChart,
  Line,
  AreaChart as ReAreaChart,
  Area,
  PieChart as RePieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
} from 'recharts';
import ReactGridLayout, { useContainerWidth } from 'react-grid-layout';
import {
  GripVertical,
  Copy,
  Trash2,
  Download,
  X,
  Calendar,
  Filter,
  BarChart3,
  ExternalLink,
  Search,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { GlobalMetricEmbed } from '../../UI/GlobalMetricEmbed';
import { AuroraModal } from '../../UI/AuroraModal';
import type {
  ReportConfig,
  ReportDateRangeConfig,
  ReportDateRangePreset,
  ReportExecutionResult,
  ReportNumberFormat,
  ReportWidget,
  ReportWidgetResult,
} from '../../../types/report';

export const DEFAULT_CHART_PALETTE = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
];

export const DATE_RANGE_PRESETS: Array<{ value: ReportDateRangePreset; label: string }> = [
  { value: 'all', label: 'All Time' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'ytd', label: 'Year to Date' },
];

export function formatReportValue(
  value: number,
  format: ReportNumberFormat = 'number',
  currencySymbol = '$'
): string {
  const num = Number(value);
  if (Number.isNaN(num)) return '0';
  if (format === 'currency') {
    return `${currencySymbol}${num.toLocaleString(undefined, {
      minimumFractionDigits: Math.abs(num) >= 1000 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (format === 'percent') {
    return `${num.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
  }
  if (format === 'compact') {
    return new Intl.NumberFormat(undefined, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return num.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function humanizeFieldName(key: string): string {
  return String(key || '')
    .replace(/^.*\./, (prefix) => `${prefix.replace('.', '')} · `)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export interface ReportRendererProps {
  config: ReportConfig;
  executionResult: ReportExecutionResult | null;
  loading?: boolean;
  editable?: boolean;
  selectedWidgetId?: string | null;
  onSelectWidget?: (widgetId: string) => void;
  onDuplicateWidget?: (widgetId: string) => void;
  onDeleteWidget?: (widgetId: string) => void;
  onLayoutChange?: (layout: readonly any[]) => void;
  activeFilters: Record<string, string>;
  onFilterChange: (field: string, value: string) => void;
  onClearFilters: () => void;
  activeDateRange?: ReportDateRangeConfig;
  onDateRangeChange?: (next: ReportDateRangeConfig) => void;
  chartPalette?: string[];
  onExportWidgetCsv?: (widget: ReportWidget, data: Array<{ name: string; value: number; count: number }>) => void;
  onOpenRecord?: (recordId: string, moduleId?: string) => void;
}

export const ReportRenderer: React.FC<ReportRendererProps> = ({
  config,
  executionResult,
  loading = false,
  editable = false,
  selectedWidgetId = null,
  onSelectWidget,
  onDuplicateWidget,
  onDeleteWidget,
  onLayoutChange,
  activeFilters,
  onFilterChange,
  onClearFilters,
  activeDateRange,
  onDateRangeChange,
  chartPalette,
  onExportWidgetCsv,
  onOpenRecord,
}) => {
  const { width, containerRef, mounted } = useContainerWidth({ initialWidth: 960 });
  const palette = chartPalette && chartPalette.length > 0 ? chartPalette : DEFAULT_CHART_PALETTE;

  // Drill-down drawer state
  const [drillDown, setDrillDown] = useState<{
    title: string;
    field: string;
    value: string;
    rows: Record<string, any>[];
  } | null>(null);
  const [drillSearch, setDrillSearch] = useState('');

  const widgets = config?.widgets || [];
  const slicers = config?.slicers || [];
  const slicerOptions = executionResult?.slicerOptions || {};
  const allRows = executionResult?.rows || [];

  const activeFilterCount = useMemo(
    () => Object.values(activeFilters).filter((v) => v && v !== 'ALL').length,
    [activeFilters]
  );

  const handleElementClick = (widget: ReportWidget, clickedName: string) => {
    const field = widget.properties?.xAxisKey;
    if (!field || !clickedName) return;

    if (editable) {
      // In Studio mode: toggle cross-filter
      const current = activeFilters[field];
      onFilterChange(field, current === clickedName ? 'ALL' : clickedName);
    } else {
      // In Preview / Live Workspace mode: open drill-down drawer for matching records
      const matching = allRows.filter((r) => {
        const raw = r[field];
        const normalized = raw === null || raw === undefined || raw === '' ? 'Unspecified' : String(raw);
        return normalized === clickedName;
      });
      setDrillSearch('');
      setDrillDown({
        title: `${widget.title} — ${clickedName}`,
        field,
        value: clickedName,
        rows: matching,
      });
    }
  };

  const handleExportCsvLocal = (
    widget: ReportWidget,
    data: Array<{ name: string; value: number; count: number }>
  ) => {
    if (onExportWidgetCsv) {
      onExportWidgetCsv(widget, data);
      return;
    }
    const header = `${humanizeFieldName(widget.properties?.xAxisKey || 'Category')},Value,Row Count`;
    const lines = [
      header,
      ...data.map((d) => `"${String(d.name).replace(/"/g, '""')}",${d.value},${d.count}`),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(widget.title || 'visual').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dateFields = useMemo(() => {
    const fields = executionResult?.fields || [];
    const dates = fields.filter((f) => f.type === 'date' || /date|_at$|timestamp/i.test(f.name));
    if (dates.length === 0) return [{ name: 'created_at', label: 'Created Date', type: 'date' }];
    return dates;
  }, [executionResult?.fields]);

  const effectiveDateRange: ReportDateRangeConfig = activeDateRange ||
    config.dateRange || { field: dateFields[0]?.name || 'created_at', preset: 'all' };

  const layout = useMemo(() => {
    let curX = 0;
    let curY = 0;
    return widgets.map((w) => {
      const wCols = Math.max(3, Math.min(12, w.w || 6));
      const hRows = w.h || (w.type === 'kpi' ? 4 : w.type === 'table' ? 7 : 6);
      const x = w.x !== undefined ? w.x : curX;
      const y = w.y !== undefined ? w.y : curY;
      if (w.x === undefined) {
        if (curX + wCols > 12) {
          curX = wCols;
          curY += hRows;
        } else {
          curX += wCols;
          if (curX >= 12) {
            curX = 0;
            curY += hRows;
          }
        }
      }
      return {
        i: w.id,
        x,
        y,
        w: wCols,
        h: hRows,
        minW: 3,
        minH: 3,
      };
    });
  }, [widgets]);

  const renderWidgetBody = (widget: ReportWidget) => {
    if (widget.type === 'global_metric') {
      return (
        <div className="h-full w-full flex items-center justify-center p-2">
          <GlobalMetricEmbed config={widget.properties?.metricConfig} />
        </div>
      );
    }

    const result: ReportWidgetResult | undefined = executionResult?.widgets?.[widget.id];
    const data = result?.data || [];
    const kpiValue = result?.kpiValue ?? 0;
    const primaryColor = widget.properties?.color || palette[0];
    const numFormat = widget.properties?.numberFormat || 'number';
    const currencySym = widget.properties?.currencySymbol || '$';
    const showGrid = widget.properties?.showGridlines !== false;
    const showLegend = widget.properties?.showLegend !== false;
    const showTooltip = widget.properties?.showTooltip !== false;
    const showDataLabels = Boolean(widget.properties?.showDataLabels);

    const tooltipStyle = {
      backgroundColor: '#18181b',
      borderColor: '#3f3f46',
      borderRadius: '10px',
      fontSize: '12px',
      color: '#fafafa',
      boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.25)',
    };

    if (loading && !executionResult) {
      return (
        <div className="h-full flex items-center justify-center">
          <div className="w-full h-full rounded-xl bg-zinc-100/70 dark:bg-zinc-800/40 animate-pulse" />
        </div>
      );
    }

    if (widget.type === 'kpi') {
      return (
        <div className="h-full flex flex-col items-center justify-center text-center px-4 py-2">
          <div
            className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums"
            style={{ color: primaryColor }}
          >
            {formatReportValue(kpiValue, numFormat, currencySym)}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {widget.properties?.aggregate === 'count'
              ? `Across ${(result?.rowCount ?? 0).toLocaleString()} records`
              : `${widget.properties?.aggregate?.toUpperCase()} of ${humanizeFieldName(
                  widget.properties?.yAxisKey || 'value'
                )}`}
          </div>
        </div>
      );
    }

    if (data.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center text-center p-4 text-zinc-400 dark:text-zinc-500">
          <BarChart3 size={22} className="mb-1.5 opacity-60" />
          <p className="text-xs font-medium">No matching data</p>
          <p className="text-[11px] opacity-80 mt-0.5">Adjust your data source or filters to see results.</p>
        </div>
      );
    }

    if (widget.type === 'table') {
      return (
        <div className="h-full overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="py-2 px-3 font-medium text-zinc-600 dark:text-zinc-300">
                  {humanizeFieldName(widget.properties?.xAxisKey || 'Category')}
                </th>
                <th className="py-2 px-3 font-medium text-zinc-600 dark:text-zinc-300 text-right">
                  {widget.properties?.aggregate === 'count'
                    ? 'Count'
                    : humanizeFieldName(widget.properties?.yAxisKey || 'Value')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {data.map((row, idx) => (
                <tr
                  key={`${row.name}-${idx}`}
                  onClick={() => handleElementClick(widget, row.name)}
                  className="hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 cursor-pointer transition-colors"
                >
                  <td className="py-2 px-3 text-zinc-800 dark:text-zinc-200 font-medium truncate max-w-[220px]">
                    {row.name}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300 font-semibold">
                    {formatReportValue(row.value, numFormat, currencySym)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (widget.type === 'bar') {
      return (
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
          <ReBarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />}
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: '#71717a' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatReportValue(v, numFormat === 'number' ? 'compact' : numFormat, currencySym)}
            />
            {showTooltip && (
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: any) => [formatReportValue(Number(val), numFormat, currencySym), widget.title]}
              />
            )}
            {showLegend && <Legend wrapperStyle={{ fontSize: 11 }} />}
            <Bar
              dataKey="value"
              name={humanizeFieldName(widget.properties?.yAxisKey || 'Value')}
              fill={primaryColor}
              radius={[6, 6, 0, 0]}
              className="cursor-pointer"
              onClick={(entry: any) => entry?.name && handleElementClick(widget, String(entry.name))}
            >
              {showDataLabels && (
                <LabelList
                  dataKey="value"
                  position="top"
                  style={{ fontSize: 10, fill: '#71717a' }}
                  formatter={(v: any) => formatReportValue(Number(v), numFormat, currencySym)}
                />
              )}
            </Bar>
          </ReBarChart>
        </ResponsiveContainer>
      );
    }

    if (widget.type === 'line') {
      return (
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
          <ReLineChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
            {showGrid && <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />}
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: '#71717a' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatReportValue(v, numFormat === 'number' ? 'compact' : numFormat, currencySym)}
            />
            {showTooltip && (
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: any) => [formatReportValue(Number(val), numFormat, currencySym), widget.title]}
              />
            )}
            {showLegend && <Legend wrapperStyle={{ fontSize: 11 }} />}
            <Line
              type="monotone"
              dataKey="value"
              name={humanizeFieldName(widget.properties?.yAxisKey || 'Value')}
              stroke={primaryColor}
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: primaryColor }}
              activeDot={{
                r: 5.5,
                onClick: (_e: any, payload: any) =>
                  payload?.payload?.name && handleElementClick(widget, String(payload.payload.name)),
              }}
            />
          </ReLineChart>
        </ResponsiveContainer>
      );
    }

    if (widget.type === 'area') {
      const gradId = `area-grad-${widget.id.replace(/[^a-zA-Z0-9]/g, '')}`;
      return (
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
          <ReAreaChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={primaryColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={primaryColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {showGrid && <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />}
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717a' }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: '#71717a' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatReportValue(v, numFormat === 'number' ? 'compact' : numFormat, currencySym)}
            />
            {showTooltip && (
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: any) => [formatReportValue(Number(val), numFormat, currencySym), widget.title]}
              />
            )}
            {showLegend && <Legend wrapperStyle={{ fontSize: 11 }} />}
            <Area
              type="monotone"
              dataKey="value"
              name={humanizeFieldName(widget.properties?.yAxisKey || 'Value')}
              stroke={primaryColor}
              strokeWidth={2.2}
              fill={`url(#${gradId})`}
            />
          </ReAreaChart>
        </ResponsiveContainer>
      );
    }

    // Pie
    return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
        <RePieChart>
          {showTooltip && (
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(val: any) => [formatReportValue(Number(val), numFormat, currencySym), 'Value']}
            />
          )}
          {showLegend && <Legend wrapperStyle={{ fontSize: 11 }} />}
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="46%"
            outerRadius="76%"
            paddingAngle={2}
            className="cursor-pointer"
            onClick={(entry: any) => entry?.name && handleElementClick(widget, String(entry.name))}
          >
            {data.map((_, idx) => (
              <Cell key={`cell-${idx}`} fill={palette[idx % palette.length]} />
            ))}
          </Pie>
        </RePieChart>
      </ResponsiveContainer>
    );
  };

  const renderWidgetCard = (widget: ReportWidget) => {
    const isSelected = editable && selectedWidgetId === widget.id;
    const widgetRes = executionResult?.widgets?.[widget.id];

    return (
      <div
        onClick={() => editable && onSelectWidget?.(widget.id)}
        className={cn(
          'h-full w-full rounded-xl bg-white dark:bg-zinc-900 border transition-all flex flex-col overflow-hidden group',
          isSelected
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
            : 'border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-2xs'
        )}
      >
        {/* Card Header */}
        <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {editable && (
              <span className="report-drag-handle cursor-grab active:cursor-grabbing text-zinc-300 dark:text-zinc-600 hover:text-zinc-500 dark:hover:text-zinc-400 shrink-0">
                <GripVertical size={14} />
              </span>
            )}
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
              {widget.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            {widget.type !== 'global_metric' && widgetRes && widgetRes.data.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleExportCsvLocal(widget, widgetRes.data);
                }}
                title="Export CSV"
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Download size={13} />
              </button>
            )}
            {editable && onDuplicateWidget && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicateWidget(widget.id);
                }}
                title="Duplicate visual"
                className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Copy size={13} />
              </button>
            )}
            {editable && onDeleteWidget && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteWidget(widget.id);
                }}
                title="Remove visual"
                className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Card Body */}
        <div className="flex-1 min-h-0 p-3">{renderWidgetBody(widget)}</div>
      </div>
    );
  };

  // Filtered drill-down rows
  const visibleDrillRows = useMemo(() => {
    if (!drillDown) return [];
    if (!drillSearch.trim()) return drillDown.rows.slice(0, 100);
    const q = drillSearch.toLowerCase();
    return drillDown.rows
      .filter((r) => JSON.stringify(r).toLowerCase().includes(q))
      .slice(0, 100);
  }, [drillDown, drillSearch]);

  const drillColumns = useMemo(() => {
    if (!visibleDrillRows.length) return [];
    const keys = Object.keys(visibleDrillRows[0]).filter((k) => k !== 'data' && k !== 'module_id');
    return keys.slice(0, 6);
  }, [visibleDrillRows]);

  const showFilterBar =
    slicers.length > 0 ||
    activeFilterCount > 0 ||
    Boolean(onDateRangeChange) ||
    Boolean(config.dateRange && config.dateRange.preset !== 'all');

  return (
    <div className="space-y-4">
      {/* Interactive Filter & Date Range Bar */}
      {showFilterBar && (
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-1">
            <Filter size={13} />
            <span>Filters</span>
          </div>

          {/* Relative Date Range Slicer */}
          {onDateRangeChange && (
            <div className="flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
              <Calendar size={12} className="text-zinc-400 shrink-0" />
              <select
                value={effectiveDateRange.preset}
                onChange={(e) =>
                  onDateRangeChange({
                    ...effectiveDateRange,
                    preset: e.target.value as ReportDateRangePreset,
                  })
                }
                aria-label="Date range"
                className="bg-transparent text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none cursor-pointer"
              >
                {DATE_RANGE_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dropdown Slicers */}
          {slicers.map((field) => (
            <div
              key={field}
              className="flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1"
            >
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {humanizeFieldName(field)}:
              </span>
              <select
                value={activeFilters[field] || 'ALL'}
                onChange={(e) => onFilterChange(field, e.target.value)}
                className="bg-transparent text-xs font-medium text-zinc-800 dark:text-zinc-100 outline-none cursor-pointer max-w-[140px]"
              >
                <option value="ALL">All</option>
                {(slicerOptions[field] || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          ))}

          {/* Active Cross-Filter Chips */}
          {Object.entries(activeFilters)
            .filter(([f, v]) => v && v !== 'ALL' && !slicers.includes(f))
            .map(([f, v]) => (
              <span
                key={f}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 text-xs font-medium"
              >
                {humanizeFieldName(f)}: {v}
                <button
                  type="button"
                  onClick={() => onFilterChange(f, 'ALL')}
                  className="hover:text-indigo-900 dark:hover:text-white cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onClearFilters}
              className="ml-auto text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Grid Canvas */}
      <div ref={containerRef} className="w-full min-h-[240px]">
        {widgets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-zinc-900/40 py-16 px-6 text-center">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
              <BarChart3 size={20} />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Your report canvas is empty
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
              Add a KPI card, chart, or table from the Visuals panel on the left, or ask Aurora AI to build a layout for you.
            </p>
          </div>
        ) : editable && mounted ? (
          <ReactGridLayout
            className="layout"
            layout={layout}
            width={Math.max(320, width)}
            gridConfig={{ cols: 12, rowHeight: 48, margin: [16, 16], containerPadding: [0, 0] }}
            dragConfig={{ enabled: true, handle: '.report-drag-handle' }}
            resizeConfig={{ enabled: true }}
            onLayoutChange={(next) => onLayoutChange?.(next)}
          >
            {widgets.map((widget) => (
              <div key={widget.id}>{renderWidgetCard(widget)}</div>
            ))}
          </ReactGridLayout>
        ) : (
          <div className="grid grid-cols-12 gap-4">
            {widgets.map((widget) => {
              const colSpan =
                widget.w <= 4
                  ? 'col-span-12 md:col-span-4'
                  : widget.w <= 6
                    ? 'col-span-12 md:col-span-6'
                    : widget.w <= 8
                      ? 'col-span-12 md:col-span-8'
                      : 'col-span-12';
              const minH = widget.type === 'kpi' ? 'h-44' : widget.type === 'table' ? 'h-80' : 'h-72';
              return (
                <div key={widget.id} className={cn(colSpan, minH)}>
                  {renderWidgetCard(widget)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Click-to-Drill-Down Modal */}
      <AuroraModal
        isOpen={Boolean(drillDown)}
        onClose={() => setDrillDown(null)}
        className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[84vh]"
      >
        {drillDown && (
          <>
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                  {drillDown.title}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Showing {visibleDrillRows.length} of {drillDown.rows.length} matching records
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="relative w-52">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={drillSearch}
                    onChange={(e) => setDrillSearch(e.target.value)}
                    placeholder="Filter records..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDrillDown(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {visibleDrillRows.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  No records match your search.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      {drillColumns.map((col) => (
                        <th key={col} className="py-2 px-3 font-medium">
                          {humanizeFieldName(col)}
                        </th>
                      ))}
                      {onOpenRecord && <th className="py-2 px-3 text-right font-medium">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {visibleDrillRows.map((row, idx) => (
                      <tr
                        key={row.id || idx}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                      >
                        {drillColumns.map((col) => (
                          <td
                            key={col}
                            className="py-2 px-3 text-zinc-800 dark:text-zinc-200 max-w-[200px] truncate"
                          >
                            {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                          </td>
                        ))}
                        {onOpenRecord && (
                          <td className="py-2 px-3 text-right">
                            {row.id && (
                              <button
                                type="button"
                                onClick={() => onOpenRecord(String(row.id), row.module_id)}
                                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                              >
                                Open <ExternalLink size={11} />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </AuroraModal>
    </div>
  );
};
