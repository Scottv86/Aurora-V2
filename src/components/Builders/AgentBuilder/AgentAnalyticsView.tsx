import React, { useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Zap,
  Search,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';
import { AgentBlueprint, AgentRunLog, AgentAnalyticsMetrics } from '../../../types/agent';
import { getAgentRuns } from '../../../services/agentBuilderService';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';

export interface AgentAnalyticsViewProps {
  blueprint: AgentBlueprint;
}

export const AgentAnalyticsView: React.FC<AgentAnalyticsViewProps> = ({ blueprint }) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [searchLog, setSearchLog] = useState('');
  const [selectedLog, setSelectedLog] = useState<AgentRunLog | null>(null);
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<AgentAnalyticsMetrics>(
    blueprint.analytics || {
      totalExecutions: 0,
      successRate: 0,
      avgLatencyMs: 0,
      totalTokens: 0,
      hitlEscalationsCount: 0,
      recentRunLogs: [],
    }
  );

  const loadRuns = async () => {
    if (!blueprint.id || blueprint.id.startsWith('agent_draft_')) return;
    setLoading(true);
    try {
      const data = await getAgentRuns(blueprint.id, session?.access_token, tenant?.id);
      setMetrics(data);
    } catch {
      // keep existing metrics
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns();
  }, [blueprint.id, blueprint.sandboxMessages?.length]);

  const logs: AgentRunLog[] = Array.isArray(metrics.recentRunLogs) ? metrics.recentRunLogs : [];
  const totalRuns = metrics.totalExecutions || logs.length;
  const successRate = totalRuns > 0 ? metrics.successRate : 0;
  const avgLatency = totalRuns > 0 ? metrics.avgLatencyMs : 0;
  const totalTokens = metrics.totalTokens || 0;
  const escalations = metrics.hitlEscalationsCount || 0;

  const filteredLogs = logs.filter((l) => {
    const q = searchLog.trim().toLowerCase();
    if (!q) return true;
    return (
      (l.query || '').toLowerCase().includes(q) ||
      (l.response || '').toLowerCase().includes(q) ||
      (l.status || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4 text-xs bg-zinc-50/60 dark:bg-zinc-950">
      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-medium text-[11px]">Total Runs</span>
            <Activity size={14} className="text-indigo-500" />
          </div>
          <p className="text-lg font-semibold text-zinc-900 dark:text-white">{totalRuns}</p>
          <span className="text-[10px] text-zinc-400">
            {totalRuns > 0 ? 'Recorded in workspace' : 'No runs yet'}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-medium text-[11px]">Completed</span>
            <CheckCircle2 size={14} className="text-emerald-500" />
          </div>
          <p className="text-lg font-semibold text-zinc-900 dark:text-white">
            {totalRuns > 0 ? `${successRate}%` : '—'}
          </p>
          <span className="text-[10px] text-zinc-400">
            {escalations} flagged for approval
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-medium text-[11px]">Avg Speed</span>
            <Clock size={14} className="text-amber-500" />
          </div>
          <p className="text-lg font-semibold text-zinc-900 dark:text-white">
            {totalRuns > 0 ? `${avgLatency}ms` : '—'}
          </p>
          <span className="text-[10px] text-zinc-400">Model &amp; tools combined</span>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="font-medium text-[11px]">Tokens Used</span>
            <Zap size={14} className="text-purple-500" />
          </div>
          <p className="text-lg font-semibold text-zinc-900 dark:text-white">
            {totalTokens.toLocaleString()}
          </p>
          <span className="text-[10px] text-zinc-400 font-mono">
            ~${((totalTokens / 1000) * 0.00015).toFixed(4)} est.
          </span>
        </div>
      </div>

      {/* Run History List */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
            <Activity size={14} className="text-indigo-500" />
            <span>Run History</span>
          </h4>

          <div className="flex items-center gap-1.5">
            <div className="relative w-36">
              <Search size={11} className="absolute left-2.5 top-2 text-zinc-400" />
              <input
                type="text"
                placeholder="Filter runs..."
                value={searchLog}
                onChange={(e) => setSearchLog(e.target.value)}
                className="w-full pl-7 pr-6 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px]"
              />
              {searchLog && (
                <button
                  type="button"
                  onClick={() => setSearchLog('')}
                  aria-label="Clear filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={loadRuns}
              disabled={loading}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Refresh run history"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-6 text-center text-zinc-400 text-xs">
            No runs recorded yet. Save this agent and send a test message in Test Chat to see live audit logs here.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                onClick={() => setSelectedLog(log)}
                className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      log.status === 'SUCCESS'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {log.status === 'SUCCESS' ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <AlertTriangle size={13} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-zinc-900 dark:text-white truncate">
                        {log.query}
                      </span>
                      <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                        {log.trigger}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-500 truncate mt-0.5">{log.response}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-[10px] text-zinc-400">
                  <span>{log.latencyMs}ms</span>
                  <ChevronRight size={13} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Run Inspector */}
      {selectedLog && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <span className="font-semibold text-zinc-900 dark:text-white">Run Details</span>
            <button
              type="button"
              onClick={() => setSelectedLog(null)}
              className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div>
            <span className="text-[10px] font-medium text-zinc-400 uppercase">Prompt</span>
            <p className="text-zinc-900 dark:text-zinc-100 mt-0.5">{selectedLog.query}</p>
          </div>
          <div>
            <span className="text-[10px] font-medium text-zinc-400 uppercase">Response</span>
            <p className="text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap mt-0.5">
              {selectedLog.response}
            </p>
          </div>
          {selectedLog.traces && selectedLog.traces.length > 0 && (
            <div>
              <span className="text-[10px] font-medium text-zinc-400 uppercase">
                Steps ({selectedLog.traces.length})
              </span>
              <div className="space-y-1.5 mt-1">
                {selectedLog.traces.map((t) => (
                  <div
                    key={t.id}
                    className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px]"
                  >
                    <div className="flex justify-between font-medium text-zinc-800 dark:text-zinc-200">
                      <span>{t.title}</span>
                      <span className="text-zinc-400">{t.latencyMs ?? 0}ms</span>
                    </div>
                    <p className="text-zinc-500 mt-0.5 whitespace-pre-wrap">{t.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
