import React, { useEffect, useState, useMemo } from 'react';
import {
  Plus,
  Pencil,
  Search,
  Sparkles,
  ExternalLink,
  Layers,
  X
} from 'lucide-react';
import {
  GlobalMetricEmbedConfig,
  KpiCardVariant,
  KpiDefinition,
  KpiTimeHorizon
} from '../../types/kpi';
import { KpiService } from '../../services/kpiService';
import { usePlatform } from '../../hooks/usePlatform';
import { cn } from '../../lib/utils';

const VARIANT_OPTIONS: { id: KpiCardVariant; label: string; desc: string }[] = [
  { id: 'standard', label: 'Standard Card', desc: 'Full card with sparkline & target bar' },
  { id: 'hero', label: 'Hero Card', desc: 'Large executive headline KPI' },
  { id: 'compact', label: 'Compact Card', desc: 'Dense card for grids & sidebars' },
  { id: 'minimal', label: 'Minimal Row', desc: 'Single-row summary with trend' },
  { id: 'strip', label: 'Ribbon Strip', desc: 'Horizontal bar item for list/queue headers' },
  { id: 'pill', label: 'Live Pill', desc: 'Compact badge for nav & record headers' }
];

const TIME_HORIZON_OVERRIDES: { id: '' | KpiTimeHorizon; label: string }[] = [
  { id: '', label: 'Use Metric Default' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'mtd', label: 'Month to Date' },
  { id: 'qtd', label: 'Quarter to Date' },
  { id: 'ytd', label: 'Year to Date' },
  { id: 'trailing_30d', label: 'Trailing 30 Days' },
  { id: 'all_time', label: 'All Time' }
];

export interface GlobalMetricConfigPanelProps {
  config: GlobalMetricEmbedConfig;
  onChange: (next: GlobalMetricEmbedConfig) => void;
  /** Restrict available variants for a specific surface (e.g. nav pill or ribbon) */
  allowedVariants?: KpiCardVariant[];
  /** Show Record Scope binding controls (Module Studio / Record Header) */
  allowRecordScope?: boolean;
  /** Show only external/portal-safe metrics (Sites & External Portals) */
  externalOnly?: boolean;
  /** Optional callback to open KpiBuilder in-context for creating or editing a metric */
  onOpenMetricStudio?: (kpi?: KpiDefinition | null) => void;
  className?: string;
}

export const GlobalMetricConfigPanel: React.FC<GlobalMetricConfigPanelProps> = ({
  config,
  onChange,
  allowedVariants,
  allowRecordScope = false,
  externalOnly = false,
  onOpenMetricStudio,
  className
}) => {
  const { tenant } = usePlatform();
  const tenantId = tenant?.id || 't1';

  const [kpis, setKpis] = useState<KpiDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    KpiService.getKpis(tenantId, { status: 'ACTIVE' })
      .then((list) => {
        if (active) setKpis(Array.isArray(list) ? list : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  const filteredKpis = useMemo(() => {
    return kpis.filter((k) => {
      if (externalOnly && !k.allowExternalEmbed) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        k.name.toLowerCase().includes(q) ||
        k.category?.toLowerCase().includes(q) ||
        k.slug?.toLowerCase().includes(q)
      );
    });
  }, [kpis, externalOnly, search]);

  const selectedKpi = useMemo(
    () => kpis.find((k) => k.id === config.kpiId || k.slug === config.kpiId) || null,
    [kpis, config.kpiId]
  );

  const visibleVariants = allowedVariants
    ? VARIANT_OPTIONS.filter((v) => allowedVariants.includes(v.id))
    : VARIANT_OPTIONS;

  const update = (patch: Partial<GlobalMetricEmbedConfig>) => {
    onChange({ ...config, ...patch });
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Metric Picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Global Metric
          </label>
          {onOpenMetricStudio && (
            <button
              type="button"
              onClick={() => onOpenMetricStudio(null)}
              className="text-[10px] font-bold text-indigo-500 hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
            >
              <Plus size={11} /> New Metric
            </button>
          )}
        </div>

        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-2.5 text-zinc-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={externalOnly ? 'Search portal-safe metrics...' : 'Search Global Metrics...'}
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <select
          value={config.kpiId || ''}
          onChange={(e) => {
            const picked = kpis.find((k) => k.id === e.target.value);
            update({
              kpiId: e.target.value,
              variant: config.variant || picked?.defaultVariant || 'standard'
            });
          }}
          className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          <option value="">
            {loading ? 'Loading metrics...' : '— Choose a Global Metric —'}
          </option>
          {filteredKpis.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name} ({k.category || 'General'})
            </option>
          ))}
        </select>

        {selectedKpi && onOpenMetricStudio && (
          <button
            type="button"
            onClick={() => onOpenMetricStudio(selectedKpi)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 hover:bg-indigo-500/15 transition-colors cursor-pointer"
          >
            <Pencil size={12} />
            Edit "{selectedKpi.name}" in Metric Studio
            <ExternalLink size={11} className="ml-0.5 opacity-70" />
          </button>
        )}
      </div>

      {/* Display Variant */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Display Variant
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {visibleVariants.map((v) => {
            const active = (config.variant || selectedKpi?.defaultVariant || 'standard') === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => update({ variant: v.id })}
                className={cn(
                  'px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer',
                  active
                    ? 'bg-indigo-600/10 border-indigo-500 text-indigo-600 dark:text-indigo-300'
                    : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                )}
              >
                <div className="text-[11px] font-bold">{v.label}</div>
                <div className="text-[9px] opacity-75 line-clamp-1">{v.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Title Override */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Label Override (Optional)
        </label>
        <input
          type="text"
          value={config.titleOverride || ''}
          onChange={(e) => update({ titleOverride: e.target.value || undefined })}
          placeholder={selectedKpi?.name || 'Use Global Metric name'}
          className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      {/* Display Toggles */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Visual Elements
        </label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: 'showSparkline', label: 'Sparkline' },
            { key: 'showTargetBar', label: 'Target Bar' },
            { key: 'showTrend', label: 'Trend Delta' },
            { key: 'showRefresh', label: 'Refresh Button' }
          ].map(({ key, label }) => {
            const val = (config as any)[key] ?? true;
            return (
              <label
                key={key}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => update({ [key]: e.target.checked })}
                  className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-[11px] font-medium">{label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Time Horizon Override */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Time Window Override
        </label>
        <select
          value={config.contextBinding?.timeHorizonOverride || ''}
          onChange={(e) => {
            const val = e.target.value as '' | KpiTimeHorizon;
            update({
              contextBinding: {
                mode: config.contextBinding?.mode || 'global',
                ...config.contextBinding,
                timeHorizonOverride: val || undefined
              }
            });
          }}
          className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
        >
          {TIME_HORIZON_OVERRIDES.map((opt) => (
            <option key={opt.id || 'default'} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Record / Context Scope Binding */}
      {allowRecordScope && (
        <div className="p-3 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
            <Layers size={13} />
            <span>Context Scope Binding</span>
          </div>
          <select
            value={config.contextBinding?.mode || 'global'}
            onChange={(e) =>
              update({
                contextBinding: {
                  ...config.contextBinding,
                  mode: e.target.value as any
                }
              })
            }
            className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
          >
            <option value="global">Global (All matching records)</option>
            <option value="current_record">Scope to Current Record</option>
            <option value="current_user">Scope to Current User</option>
          </select>

          {config.contextBinding?.mode === 'current_record' && (
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                Link Field ID on Metric Source Module
              </label>
              <input
                type="text"
                value={config.contextBinding?.linkFieldId || ''}
                onChange={(e) =>
                  update({
                    contextBinding: {
                      ...config.contextBinding,
                      mode: 'current_record',
                      linkFieldId: e.target.value
                    }
                  })
                }
                placeholder="e.g. accountId, parentId, customerId"
                className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              />
              <p className="text-[10px] text-zinc-400">
                Automatically filters this metric to records linked to the currently open record.
              </p>
            </div>
          )}
        </div>
      )}

      {!selectedKpi && !loading && filteredKpis.length === 0 && (
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-center space-y-1">
          <Sparkles size={14} className="mx-auto text-indigo-500" />
          <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            {externalOnly ? 'No portal-safe Global Metrics yet' : 'No Global Metrics found'}
          </p>
          <p className="text-[10px] text-zinc-400">
            {externalOnly
              ? 'Enable "Allow External / Portal Embed" in Metric Studio first.'
              : 'Create a metric in Metric Studio to embed it here.'}
          </p>
        </div>
      )}
    </div>
  );
};

export interface GlobalMetricMultiPickerProps {
  label?: string;
  description?: string;
  metrics: GlobalMetricEmbedConfig[];
  onChange: (next: GlobalMetricEmbedConfig[]) => void;
  defaultVariant?: KpiCardVariant;
  maxItems?: number;
  allowRecordScope?: boolean;
  externalOnly?: boolean;
  className?: string;
}

export const GlobalMetricMultiPicker: React.FC<GlobalMetricMultiPickerProps> = ({
  label = 'Pinned Global Metrics',
  description,
  metrics = [],
  onChange,
  defaultVariant = 'strip',
  maxItems = 6,
  allowRecordScope = false,
  externalOnly = false,
  className
}) => {
  const { tenant } = usePlatform();
  const tenantId = tenant?.id || 't1';
  const [kpis, setKpis] = useState<KpiDefinition[]>([]);

  useEffect(() => {
    let active = true;
    KpiService.getKpis(tenantId, { status: 'ACTIVE' }).then((list) => {
      if (active) {
        const filtered = (Array.isArray(list) ? list : []).filter((k) =>
          externalOnly ? Boolean(k.allowExternalEmbed) : true
        );
        setKpis(filtered);
      }
    });
    return () => { active = false; };
  }, [tenantId, externalOnly]);

  const addMetric = (kpiId: string) => {
    if (!kpiId || metrics.length >= maxItems) return;
    if (metrics.some((m) => m.kpiId === kpiId)) return;
    onChange([
      ...metrics,
      {
        kpiId,
        variant: defaultVariant,
        ...(allowRecordScope ? { contextBinding: { mode: 'global' } } : {})
      }
    ]);
  };

  const removeMetric = (idx: number) => {
    onChange(metrics.filter((_, i) => i !== idx));
  };

  const updateMetric = (idx: number, patch: Partial<GlobalMetricEmbedConfig>) => {
    onChange(metrics.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  return (
    <div className={cn('space-y-2.5', className)}>
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{label}</span>
          <span className="text-[10px] font-bold text-zinc-400">
            {metrics.length}/{maxItems}
          </span>
        </div>
        {description && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{description}</p>
        )}
      </div>

      {metrics.length > 0 && (
        <div className="space-y-1.5">
          {metrics.map((m, idx) => {
            const def = kpis.find((k) => k.id === m.kpiId);
            return (
              <div
                key={`${m.kpiId}_${idx}`}
                className="flex flex-col gap-1.5 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                    {def?.name || m.titleOverride || m.kpiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeMetric(idx)}
                    className="text-[10px] font-bold text-rose-500 hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
                {allowRecordScope && (
                  <div className="flex items-center gap-2">
                    <select
                      value={m.contextBinding?.mode || 'global'}
                      onChange={(e) =>
                        updateMetric(idx, {
                          contextBinding: { ...m.contextBinding, mode: e.target.value as any }
                        })
                      }
                      className="flex-1 px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    >
                      <option value="global">Global</option>
                      <option value="current_record">Scope to Current Record</option>
                      <option value="current_user">Scope to Current User</option>
                    </select>
                    {m.contextBinding?.mode === 'current_record' && (
                      <input
                        type="text"
                        value={m.contextBinding?.linkFieldId || ''}
                        onChange={(e) =>
                          updateMetric(idx, {
                            contextBinding: {
                              ...m.contextBinding,
                              mode: 'current_record',
                              linkFieldId: e.target.value
                            }
                          })
                        }
                        placeholder="linkFieldId"
                        className="w-28 px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {metrics.length < maxItems && (
        <select
          value=""
          onChange={(e) => addMetric(e.target.value)}
          className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200"
        >
          <option value="">+ Add Global Metric...</option>
          {kpis
            .filter((k) => !metrics.some((m) => m.kpiId === k.id))
            .map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.category || 'General'})
              </option>
            ))}
        </select>
      )}
    </div>
  );
};
