import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { RefreshCw, Maximize2, Minimize2, ArrowLeft, Clock, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { KpiService } from '../../services/kpiService';
import { KpiDefinition, KpiEvaluationResult, KpiScorecard } from '../../types/kpi';
import { KpiCardView } from '../../components/UI/KpiCardView';
import { cn } from '../../lib/utils';

export const ScorecardWallboardPage: React.FC = () => {
  const { scorecardId } = useParams<{ scorecardId: string }>();
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const tenantId = tenant?.id || '';

  const [scorecard, setScorecard] = useState<KpiScorecard | null>(null);
  const [kpis, setKpis] = useState<Record<string, KpiDefinition>>({});
  const [results, setResults] = useState<Record<string, KpiEvaluationResult>>({});
  const [refreshSeconds, setRefreshSeconds] = useState<number>(60);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadWallboard = useCallback(async (forceRefresh = false) => {
    if (!tenantId || !scorecardId) return;
    setRefreshing(true);
    try {
      const [cards, allKpis] = await Promise.all([
        KpiService.getScorecards(tenantId),
        KpiService.getKpis(tenantId)
      ]);
      const match = cards.find((c) => c.id === scorecardId) || null;
      setScorecard(match);
      const map: Record<string, KpiDefinition> = {};
      for (const k of allKpis) map[k.id] = k;
      setKpis(map);

      if (match && match.items.length > 0) {
        const batch = await KpiService.evaluateBatch(
          tenantId,
          match.items.map((i) => ({ key: i.kpiId, kpiId: i.kpiId, forceRefresh }))
        );
        setResults(batch.results || {});
      }
      setLastUpdated(new Date());
    } finally {
      setRefreshing(false);
    }
  }, [tenantId, scorecardId]);

  useEffect(() => {
    loadWallboard(false);
  }, [loadWallboard]);

  useEffect(() => {
    if (!refreshSeconds) return;
    const timer = setInterval(() => loadWallboard(true), refreshSeconds * 1000);
    return () => clearInterval(timer);
  }, [refreshSeconds, loadWallboard]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Subtle Wallboard Top Bar */}
      <header className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-4 bg-zinc-950/90 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/kpi-management')}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Back to Metrics Studio"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-white truncate">
              {scorecard?.name || 'Executive Wallboard'}
            </h1>
            {scorecard?.description && (
              <p className="text-xs text-zinc-400 truncate">{scorecard.description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {lastUpdated && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
              <Clock size={12} /> Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}

          <select
            value={refreshSeconds}
            onChange={(e) => setRefreshSeconds(Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200"
            title="Auto-refresh interval"
          >
            <option value={30}>Refresh: 30s</option>
            <option value={60}>Refresh: 1m</option>
            <option value={300}>Refresh: 5m</option>
          </select>

          <button
            type="button"
            onClick={() => loadWallboard(true)}
            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Refresh now"
          >
            <RefreshCw size={15} className={cn(refreshing && 'animate-spin text-indigo-400')} />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </header>

      {/* Wallboard Grid */}
      <main className="flex-1 p-6 lg:p-8">
        {!scorecard ? (
          <div className="h-full flex items-center justify-center text-sm text-zinc-500">
            {refreshing ? 'Loading wallboard...' : 'Scorecard not found.'}
          </div>
        ) : scorecard.items.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-zinc-500">
            No metrics configured in this scorecard yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {scorecard.items.map((item) => {
              const metric = kpis[item.kpiId];
              const res = results[item.kpiId];
              const latestCheckIn = item.checkIns?.[0];
              if (!metric) return null;

              return (
                <div key={item.id} className="dark flex flex-col gap-2">
                  <KpiCardView
                    kpi={metric}
                    result={res}
                    variant={item.parentItemId ? 'standard' : 'hero'}
                    interactive={false}
                    showRefresh={false}
                    evaluating={refreshing}
                  />
                  {latestCheckIn && (
                    <div className="px-4 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-300 flex items-center justify-between gap-2">
                      <span className="truncate">
                        <strong className="capitalize text-indigo-400">{latestCheckIn.status.replace('_', ' ')}:</strong>{' '}
                        {latestCheckIn.note}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0 flex items-center gap-1">
                        {metric.certified && <ShieldCheck size={11} className="text-emerald-400" />}
                        {latestCheckIn.authorName}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default ScorecardWallboardPage;
