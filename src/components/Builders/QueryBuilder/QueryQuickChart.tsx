import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { BarChart3, TrendingUp, Hash } from 'lucide-react';
import { cn } from '../../../lib/utils';

interface QueryQuickChartProps {
  rows: any[];
}

export const QueryQuickChart: React.FC<QueryQuickChartProps> = ({ rows }) => {
  const { labelCols, numericCols } = useMemo(() => {
    if (!rows || rows.length === 0) return { labelCols: [] as string[], numericCols: [] as string[] };
    const keys = Object.keys(rows[0]);
    const numeric: string[] = [];
    const labels: string[] = [];
    for (const k of keys) {
      const sample = rows.find((r) => r[k] !== null && r[k] !== undefined)?.[k];
      if (typeof sample === 'number' || (typeof sample === 'string' && sample.trim() !== '' && !Number.isNaN(Number(sample)))) {
        numeric.push(k);
      } else if (typeof sample !== 'object') {
        labels.push(k);
      }
    }
    return { labelCols: labels, numericCols: numeric };
  }, [rows]);

  const [chartType, setChartType] = useState<'bar' | 'line' | 'kpi'>('bar');
  const [xKey, setXKey] = useState<string>(() => labelCols[0] || Object.keys(rows[0] || {})[0] || '');
  const [yKey, setYKey] = useState<string>(() => numericCols[0] || '');

  const activeX = xKey && rows[0] && xKey in rows[0] ? xKey : labelCols[0] || Object.keys(rows[0] || {})[0] || '';
  const activeY = yKey && numericCols.includes(yKey) ? yKey : numericCols[0] || '';

  const chartData = useMemo(() => {
    if (!activeX || !activeY) return [];
    return rows.slice(0, 40).map((r) => ({
      name: String(r[activeX] ?? '—').slice(0, 28),
      value: Number(r[activeY]) || 0,
    }));
  }, [rows, activeX, activeY]);

  if (!rows || rows.length === 0 || numericCols.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 text-xs gap-2 p-6 text-center">
        <BarChart3 size={22} className="opacity-40" />
        <p className="font-medium text-zinc-700 dark:text-zinc-300">No numeric columns available to chart</p>
        <p className="text-[11px] max-w-sm">
          Include a numeric metric (such as <code className="font-mono">COUNT(*)</code> or <code className="font-mono">SUM(...)</code>) to preview charts here.
        </p>
      </div>
    );
  }

  const totalSum = chartData.reduce((acc, d) => acc + d.value, 0);
  const avgVal = chartData.length > 0 ? totalSum / chartData.length : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg text-xs">
          {[
            { id: 'bar', label: 'Bar', icon: BarChart3 },
            { id: 'line', label: 'Line', icon: TrendingUp },
            { id: 'kpi', label: 'Summary', icon: Hash },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setChartType(t.id as any)}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                  chartType === t.id
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Icon size={12} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <label className="text-zinc-500 dark:text-zinc-400">Label:</label>
          <select
            value={activeX}
            onChange={(e) => setXKey(e.target.value)}
            className="h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-800 dark:text-zinc-200"
          >
            {Object.keys(rows[0]).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <label className="text-zinc-500 dark:text-zinc-400 ml-1">Metric:</label>
          <select
            value={activeY}
            onChange={(e) => setYKey(e.target.value)}
            className="h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-800 dark:text-zinc-200"
          >
            {numericCols.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
      </div>

      {chartType === 'kpi' ? (
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Total ({activeY})</span>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
              {totalSum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Average ({activeY})</span>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
              {avgVal.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Data Points</span>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
              {rows.length.toLocaleString()}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-[140px]">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
            {chartType === 'bar' ? (
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" name={activeY} fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="value" name={activeY} stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
