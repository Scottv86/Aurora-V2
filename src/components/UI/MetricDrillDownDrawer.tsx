import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Database,
  ExternalLink,
  Camera,
  Clock,
  Sliders,
  TrendingUp
} from 'lucide-react';
import { KpiDefinition, KpiEvaluationResult, KpiSparklinePoint, KpiBreakdownResponse } from '../../types/kpi';
import { KpiService } from '../../services/kpiService';
import { KpiCardView } from './KpiCardView';
import { toast } from 'sonner';

export interface MetricDrillDownDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  kpi: KpiDefinition | null;
  result: KpiEvaluationResult | null;
  onNavigateToModule?: (moduleId: string) => void;
}

export const MetricDrillDownDrawer: React.FC<MetricDrillDownDrawerProps> = ({
  isOpen,
  onClose,
  tenantId,
  kpi,
  result,
  onNavigateToModule
}) => {
  const [history, setHistory] = useState<KpiSparklinePoint[]>([]);
  const [snapshotting, setSnapshotting] = useState(false);
  const [selectedDimension, setSelectedDimension] = useState<string>('');
  const [breakdown, setBreakdown] = useState<KpiBreakdownResponse | null>(null);

  useEffect(() => {
    if (!isOpen || !kpi?.id) return;
    let active = true;
    KpiService.getHistory(tenantId, kpi.id).then((pts) => {
      if (active) setHistory(pts);
    });
    const dims = kpi.breakdownDimensions || kpi.formatOptions?.breakdownDimensions || [];
    const dim = selectedDimension && dims.includes(selectedDimension) ? selectedDimension : dims[0] || '';
    if (dim) {
      setSelectedDimension(dim);
      KpiService.getBreakdown(tenantId, kpi.id, dim).then((res) => {
        if (active) setBreakdown(res);
      });
    } else {
      setBreakdown(null);
    }
    return () => { active = false; };
  }, [isOpen, kpi?.id, tenantId, selectedDimension]);

  if (!isOpen || !kpi) return null;

  const series = history.length > 1 ? history : result?.sparklineData || [];
  const maxVal = series.length > 0 ? Math.max(...series.map((p) => p.value), 1) : 1;

  const handleRecordSnapshot = async () => {
    setSnapshotting(true);
    try {
      const ok = await KpiService.recordSnapshot(tenantId, kpi.id);
      if (ok) {
        toast.success('Historical snapshot recorded.');
        const updated = await KpiService.getHistory(tenantId, kpi.id);
        setHistory(updated);
      } else {
        toast.error('Failed to record snapshot.');
      }
    } finally {
      setSnapshotting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-zinc-950/50 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-zinc-950 h-full shadow-2xl border-l border-zinc-200 dark:border-zinc-800 flex flex-col animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                {kpi.name}
              </h2>
              {kpi.certified && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck size={11} /> Certified
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {kpi.category || 'General'} · <code className="text-[10px]">{kpi.slug}</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Canonical Live Card */}
          <KpiCardView
            kpi={kpi}
            result={result}
            variant="standard"
            interactive={false}
            showRefresh={false}
          />

          {/* Historical Trend Bars */}
          <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-indigo-500" />
                Historical Trend ({series.length} pts)
              </span>
              <button
                type="button"
                disabled={snapshotting}
                onClick={handleRecordSnapshot}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Camera size={12} />
                {snapshotting ? 'Saving...' : 'Snapshot Now'}
              </button>
            </div>
            {series.length > 0 ? (
              <div className="flex items-end gap-1.5 h-24 pt-2">
                {series.slice(-14).map((pt, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <div
                      title={`${pt.date}: ${pt.value}`}
                      className="w-full rounded-t-md bg-indigo-500/80 dark:bg-indigo-400/80 transition-all"
                      style={{ height: `${Math.max(8, Math.round((pt.value / maxVal) * 72))}px` }}
                    />
                    <span className="text-[8px] text-zinc-400 truncate w-full text-center">
                      {pt.date.slice(-5)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400 py-4 text-center">
                No historical snapshots recorded yet. Click "Snapshot Now" to start tracking.
              </p>
            )}
          </div>

          {/* Dimension Breakdown Slices */}
          {((kpi.breakdownDimensions || kpi.formatOptions?.breakdownDimensions || []).length > 0) && (
            <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">Breakdown by Dimension</span>
                <select
                  value={selectedDimension}
                  onChange={(e) => setSelectedDimension(e.target.value)}
                  className="px-2 py-1 text-[11px] rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
                >
                  {(kpi.breakdownDimensions || kpi.formatOptions?.breakdownDimensions || []).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              {breakdown && breakdown.slices.length > 0 ? (
                <div className="space-y-2">
                  {breakdown.slices.slice(0, 8).map((s) => {
                    const targetModId = kpi.sourceType === 'module_record' ? kpi.sourceConfig?.moduleId : undefined;
                    const handleSliceClick = () => {
                      if (!targetModId) return;
                      window.location.href = `/module/${encodeURIComponent(targetModId)}?filterField=${encodeURIComponent(selectedDimension)}&filterValue=${encodeURIComponent(s.key)}`;
                    };
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={handleSliceClick}
                        disabled={!targetModId}
                        title={targetModId ? `View records where ${selectedDimension} = ${s.label}` : undefined}
                        className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors disabled:hover:bg-transparent cursor-pointer disabled:cursor-default group"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate flex items-center gap-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                            {s.label}
                            {targetModId && <ExternalLink size={10} className="opacity-0 group-hover:opacity-100 transition-opacity" />}
                          </span>
                          <span className="font-semibold tabular-nums">{s.formattedValue} ({s.sharePercent}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, s.sharePercent)}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400">No slice data available for this dimension.</p>
              )}
            </div>
          )}

          {/* Definition & Governance Metadata */}
          <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 space-y-2.5 text-xs">
            <div className="font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5 pb-1 border-b border-zinc-100 dark:border-zinc-800">
              <Database size={13} className="text-indigo-500" />
              Definition &amp; Governance
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Source Type</span>
              <span className="font-semibold capitalize">{kpi.sourceType.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Time Horizon</span>
              <span className="font-semibold capitalize">{kpi.timeHorizon.replace('_', ' ')}</span>
            </div>
            {kpi.ownerName && (
              <div className="flex justify-between">
                <span className="text-zinc-500">Steward / Owner</span>
                <span className="font-semibold">{kpi.ownerName}</span>
              </div>
            )}
            {kpi.sourceType === 'formula' && (kpi.sourceConfig?.formulaExpression || kpi.formula) && (
              <div className="pt-1">
                <span className="text-zinc-500 block mb-1">Formula Expression</span>
                <code className="block p-2 rounded-lg bg-zinc-100 dark:bg-zinc-950 text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                  {kpi.sourceConfig?.formulaExpression || kpi.formula}
                </code>
              </div>
            )}
            {result?.evaluatedAt && (
              <div className="flex justify-between text-[11px] text-zinc-400 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <span className="flex items-center gap-1"><Clock size={11} /> Evaluated</span>
                <span>{new Date(result.evaluatedAt).toLocaleTimeString()}</span>
              </div>
            )}
          </div>

          {/* Threshold Bands */}
          {Array.isArray(kpi.thresholds) && kpi.thresholds.length > 0 && (
            <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 space-y-2 text-xs">
              <div className="font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Sliders size={13} className="text-indigo-500" />
                Threshold Bands
              </div>
              <div className="space-y-1.5">
                {kpi.thresholds.map((t, i) => (
                  <div key={i} className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{t.label}</span>
                    <span className="font-mono text-zinc-500">
                      {t.condition.toUpperCase()} {t.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action */}
        {kpi.sourceConfig?.moduleId && onNavigateToModule && (
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToModule(kpi.sourceConfig.moduleId!);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Open Source Module</span>
              <ExternalLink size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
