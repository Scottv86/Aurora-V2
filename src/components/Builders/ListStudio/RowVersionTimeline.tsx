import React, { useEffect, useState } from 'react';
import { Clock, RotateCcw, User, ArrowRight, FileText } from 'lucide-react';
import { GlobalListItem, ListColumn, computeRowLifecycle } from '../../../hooks/useGlobalList';
import { cn } from '../../../lib/utils';

export interface RowVersionTimelineProps {
  item: GlobalListItem;
  columns: ListColumn[];
  fetchTimeline: (lineageId: string) => Promise<GlobalListItem[]>;
  onRestore?: (itemId: string) => Promise<void>;
  canManage: boolean;
}

const formatVal = (val: any) => {
  if (val === null || val === undefined || val === '') return 'Empty';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.length ? val.join(', ') : 'Empty';
  return String(val);
};

export const RowVersionTimeline: React.FC<RowVersionTimelineProps> = ({
  item,
  columns,
  fetchTimeline,
  onRestore,
  canManage,
}) => {
  const [versions, setVersions] = useState<GlobalListItem[]>([]);
  const [loading, setLoading] = useState(false);

  const lineageId = item.lineage_id || item.id;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchTimeline(lineageId)
      .then((res) => {
        if (!cancelled) setVersions(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lineageId, item.id, fetchTimeline]);

  if (loading) {
    return (
      <div className="py-4 text-center text-xs text-zinc-400">
        Loading version timeline...
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
        No saved history versions yet for this row.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {versions.map((ver, idx) => {
        const versionNumber = versions.length - idx;
        const prevVer = versions[idx + 1]; // older version immediately before this one
        const lifecycle = computeRowLifecycle(ver);
        const isCurrent = ver.id === item.id;

        // Compute field-level diffs against predecessor
        const diffs: { colName: string; oldVal: string; newVal: string }[] = [];
        if (prevVer) {
          for (const col of columns) {
            if (col.type === 'calculation') continue;
            const oldStr = formatVal(prevVer.data?.[col.id]);
            const newStr = formatVal(ver.data?.[col.id]);
            if (oldStr !== newStr) {
              diffs.push({ colName: col.name, oldVal: oldStr, newVal: newStr });
            }
          }
        }

        const pillClass =
          lifecycle === 'active'
            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
            : lifecycle === 'scheduled'
              ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700';

        return (
          <div
            key={ver.id}
            className={cn(
              'p-3 rounded-xl border space-y-2 transition-colors',
              isCurrent
                ? 'bg-indigo-50/40 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30'
                : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-100">
                  v{versionNumber}
                </span>
                <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-full border capitalize', pillClass)}>
                  {lifecycle}
                </span>
              </div>
              {lifecycle === 'retired' && canManage && onRestore && (
                <button
                  type="button"
                  onClick={() => onRestore(ver.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <RotateCcw size={11} /> Restore
                </button>
              )}
            </div>

            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Clock size={11} className="shrink-0" />
                <span>
                  {ver.valid_from ? new Date(ver.valid_from).toLocaleString() : '—'}
                  {ver.valid_to ? ` → ${new Date(ver.valid_to).toLocaleString()}` : ' → Present'}
                </span>
              </div>
              {ver.changed_by && (
                <div className="flex items-center gap-1.5">
                  <User size={11} className="shrink-0" />
                  <span className="truncate">{ver.changed_by}</span>
                </div>
              )}
              {ver.change_note && (
                <div className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <FileText size={11} className="shrink-0 text-indigo-500" />
                  <span className="italic truncate">{ver.change_note}</span>
                </div>
              )}
            </div>

            {diffs.length > 0 && (
              <div className="pt-1.5 border-t border-zinc-200/70 dark:border-zinc-700/70 space-y-1">
                {diffs.map((d) => (
                  <div key={d.colName} className="text-[11px] flex flex-wrap items-center gap-1">
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">{d.colName}:</span>
                    <span className="line-through text-rose-500/80 dark:text-rose-400/80">{d.oldVal}</span>
                    <ArrowRight size={10} className="text-zinc-400 shrink-0" />
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{d.newVal}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
