import React, { useState, useEffect, useRef } from 'react';
import { Target, Plus, Check, X } from 'lucide-react';
import { KpiDefinition } from '../../../types/kpi';
import { KpiService } from '../../../services/kpiService';
import { usePlatform } from '../../../hooks/usePlatform';
import { GlobalMetricEmbed } from '../../UI/GlobalMetricEmbed';
import { cn } from '../../../lib/utils';

const STORAGE_KEY = 'aurora_pinned_header_metrics';

export const GlobalMetricsWidget: React.FC<{ onOpenCustomize?: () => void }> = () => {
  const { tenant } = usePlatform();
  const tenantId = tenant?.id || 't1';

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isOpen, setIsOpen] = useState(false);
  const [availableKpis, setAvailableKpis] = useState<KpiDefinition[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pinnedIds));
    } catch { /* ignore */ }
  }, [pinnedIds]);

  useEffect(() => {
    if (!isOpen) return;
    KpiService.getKpis(tenantId, { status: 'ACTIVE' }).then((list) => {
      setAvailableKpis(Array.isArray(list) ? list : []);
    });
  }, [isOpen, tenantId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="relative flex items-center gap-1.5" ref={popoverRef}>
      {pinnedIds.map((id) => (
        <GlobalMetricEmbed
          key={id}
          config={{ kpiId: id, variant: 'pill', showRefresh: false }}
        />
      ))}

      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        title="Pin Global Metrics to header"
        className={cn(
          'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer',
          pinnedIds.length === 0
            ? 'bg-white/80 dark:bg-zinc-900/80 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-500/40'
            : 'bg-zinc-100/80 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-indigo-500 px-1.5'
        )}
      >
        {pinnedIds.length === 0 ? (
          <>
            <Target size={13} className="text-indigo-500" />
            <span>Pin Metrics</span>
          </>
        ) : (
          <Plus size={12} />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-3 z-[70] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
              Pin Live Metrics (Max 3)
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-0.5 text-zinc-400 hover:text-zinc-600 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          {availableKpis.length === 0 ? (
            <p className="text-xs text-zinc-400 py-3 text-center">
              No active Global Metrics found. Create one in Metric Studio.
            </p>
          ) : (
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {availableKpis.map((k) => {
                const pinned = pinnedIds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => togglePin(k.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left',
                      pinned
                        ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                        : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    )}
                  >
                    <span className="truncate">{k.name}</span>
                    {pinned && <Check size={13} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
