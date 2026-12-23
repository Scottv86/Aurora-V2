import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  RefreshCw,
  Download,
  Search,
  Loader2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch, interpolateRecordTokens } from './api';
import type { PlatformBlockRuntimeProps, SavedQueryBlockConfig } from './types';

export const SavedQueryBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  editMode,
  tenantId: tenantOverride,
}) => {
  const platform = usePlatform();
  const tenantId = tenantOverride || platform?.tenant?.id || 'default-tenant';
  const cfg: SavedQueryBlockConfig = (field.savedQueryConfig as SavedQueryBlockConfig) || {};
  const queryId = cfg.queryId || '';

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [queryName, setQueryName] = useState<string>(cfg.queryName || '');
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const resolvedParams = useMemo(() => {
    const out: Record<string, any> = {};
    const bindings = cfg.paramBindings || {};
    for (const [paramKey, bindingVal] of Object.entries(bindings)) {
      if (!bindingVal) continue;
      if (bindingVal.includes('{{')) {
        out[paramKey] = interpolateRecordTokens(bindingVal, recordData, recordId);
      } else if (bindingVal === '_record_id' || bindingVal === 'id') {
        out[paramKey] = recordId || '';
      } else if (recordData && bindingVal in recordData) {
        out[paramKey] = recordData[bindingVal];
      } else {
        out[paramKey] = bindingVal;
      }
    }
    return out;
  }, [cfg.paramBindings, recordData, recordId]);

  const paramsKey = useMemo(() => JSON.stringify(resolvedParams), [resolvedParams]);

  const runQuery = useCallback(
    async (skipCache = false) => {
      if (editMode || !queryId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await platformApiFetch<any>(tenantId, `/api/saved-queries/${queryId}/execute`, {
          method: 'POST',
          body: JSON.stringify({
            parameters: resolvedParams,
            skipCache,
            maxRows: cfg.maxRows || 50,
          }),
        });
        setRows(Array.isArray(res?.rows) ? res.rows : []);
        if (res?.queryName) setQueryName(res.queryName);
        if (typeof res?.durationMs === 'number') setDurationMs(res.durationMs);
      } catch (e: any) {
        setError(e.message || 'Failed to execute saved query');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tenantId, queryId, paramsKey, cfg.maxRows, editMode]
  );

  useEffect(() => {
    if (!editMode && queryId && cfg.autoLoad !== false) {
      runQuery(false);
    }
  }, [runQuery, editMode, queryId, cfg.autoLoad]);

  const columns = useMemo(() => {
    if (rows.length === 0) return [];
    return Object.keys(rows[0]);
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [rows, search]);

  const exportCsv = () => {
    if (filteredRows.length === 0 || columns.length === 0) return;
    const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      columns.map(escape).join(','),
      ...filteredRows.map((r) => columns.map((c) => escape(r[c])).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(queryName || field.label || 'query_results').replace(/[^a-z0-9_-]/gi, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Database size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Saved Query Table'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {cfg.queryName || (queryId ? 'Query bound' : 'Queries Studio • Select Saved Query in Inspector')}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            SQL / Dataset
          </span>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2 grid grid-cols-3 gap-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-2 rounded bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Database size={15} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
              {field.label || queryName || 'Saved Query Table'}
            </div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-2">
              <span>{filteredRows.length} rows</span>
              {durationMs !== null && (
                <span className="inline-flex items-center gap-0.5">
                  <Clock size={10} /> {durationMs}ms
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {cfg.showSearch !== false && rows.length > 0 && (
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rows..."
                className="pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 w-36"
              />
            </div>
          )}
          {cfg.allowExportCsv !== false && filteredRows.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-indigo-600 hover:bg-indigo-500/10"
              title="Export CSV"
            >
              <Download size={13} />
            </button>
          )}
          <button
            type="button"
            disabled={!queryId || loading}
            onClick={() => runQuery(true)}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-indigo-600 hover:bg-indigo-500/10 disabled:opacity-40"
            title="Refresh query"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {!queryId ? (
        <div className="p-6 text-center text-xs text-zinc-400">
          No Saved Query selected for this block.
        </div>
      ) : error ? (
        <div className="p-3.5">
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] flex items-center gap-2">
            <AlertCircle size={13} /> <span>{error}</span>
          </div>
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
          <Loader2 size={14} className="animate-spin text-indigo-500" /> Running query...
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400">No rows returned.</div>
      ) : (
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col}
                    className="text-left px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap"
                  >
                    {col.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {filteredRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                  {columns.map((col) => {
                    const cell = row[col];
                    const formatted =
                      cell === null || cell === undefined
                        ? '—'
                        : typeof cell === 'object'
                        ? JSON.stringify(cell)
                        : String(cell);
                    return (
                      <td
                        key={col}
                        className="px-3 py-2 text-zinc-700 dark:text-zinc-300 whitespace-nowrap max-w-[240px] truncate"
                        title={formatted}
                      >
                        {formatted}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
