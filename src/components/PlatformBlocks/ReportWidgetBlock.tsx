import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  RefreshCw,
  Loader2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type { PlatformBlockRuntimeProps, ReportWidgetBlockConfig } from './types';

export const ReportWidgetBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: ReportWidgetBlockConfig = (field.reportWidgetConfig as ReportWidgetBlockConfig) || {};
  const reportId = cfg.reportId || '';

  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (editMode || !reportId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiFetch<any>(tenantId, `/api/reports/${reportId}`);
      setReport(res?.report || res);
    } catch (e: any) {
      setError(e.message || 'Unable to load report');
    } finally {
      setLoading(false);
    }
  }, [tenantId, reportId, editMode]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <BarChart3 size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || cfg.reportName || 'Report / Chart Embed'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {cfg.reportName || (reportId ? 'Report linked' : 'Report Studio • Select Report in Inspector')}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
            Analytics
          </span>
        </div>
        <div className="h-14 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-4 flex items-end gap-2 pb-2">
          {[40, 65, 50, 85, 70, 95].map((h, i) => (
            <div key={i} className="flex-1 bg-indigo-500/30 rounded-t" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    );
  }

  const widgets: any[] = Array.isArray(report?.config?.widgets)
    ? report.config.widgets
    : Array.isArray(report?.widgets)
    ? report.widgets
    : [];

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      {cfg.showHeader !== false && (
        <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <BarChart3 size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                {field.label || report?.name || cfg.reportName || 'Embedded Report'}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">
                {report?.description || `${widgets.length} visual widget${widgets.length === 1 ? '' : 's'}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {reportId && (
              <a
                href={`/workspace/platform/reports?reportId=${encodeURIComponent(reportId)}`}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 hover:bg-indigo-500/10"
                title="Open in Report Studio"
              >
                <ExternalLink size={13} />
              </a>
            )}
            <button
              type="button"
              onClick={loadReport}
              disabled={!reportId || loading}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      )}

      <div className="p-4">
        {!reportId ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            No Report Studio asset selected for this block.
          </div>
        ) : error ? (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        ) : loading && !report ? (
          <div className="py-6 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin text-indigo-500" /> Loading report...
          </div>
        ) : widgets.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-400">
            Report &ldquo;{report?.name}&rdquo; has no configured chart widgets yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {widgets.slice(0, 6).map((w: any, idx: number) => (
              <div
                key={w.id || idx}
                className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200 truncate">
                    {w.title || w.name || `Widget ${idx + 1}`}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[9px] font-bold uppercase">
                    {w.type || 'chart'}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-500 truncate">
                  {w.dataSource?.moduleName || w.dataSource?.type || w.metric || 'Live tenant dataset'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
