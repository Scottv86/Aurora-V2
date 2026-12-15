import React, { useState, useEffect, useMemo } from 'react';
import {
  Settings2,
  SlidersHorizontal,
  Trash2,
  Shield,
  Filter,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { GlobalMetricConfigPanel } from '../UI/GlobalMetricConfigPanel';
import { GlobalMetricEmbedConfig, KpiDefinition } from '../../types/kpi';
import { RichTextEditor } from '../UI/RichTextEditor';
import { InContextBuilderModal } from '../Builders/Common/InContextBuilderModal';
import { FormBuilder } from '../Builders/FormBuilder/FormBuilder';
import { SavedSearchEntity } from '../../types/searchBuilder';
import { getWidgetLabel } from './widgetCatalog';

interface PagePropertiesInspectorProps {
  selectedWidget: any | null;
  setWidgets: React.Dispatch<React.SetStateAction<any[]>>;
  onUpdateWidgetTitle: (id: string, title: string) => void;
  onOpenMetricStudio: (payload: { widgetId: string; stripIndex?: number; kpi: KpiDefinition | null }) => void;
  availableSearches: SavedSearchEntity[];
  modules: any[];
  menuConfig: any;
  tenant: any;
  session: any;
  teams: any[];
  roles: any[];
  // Page-level settings
  accessControl: { mode: 'all' | 'restricted'; allowedRoles: string[]; allowedTeams: string[] };
  onChangeAccessControl: (next: { mode: 'all' | 'restricted'; allowedRoles: string[]; allowedTeams: string[] }) => void;
  globalFilters: string[];
  onChangeGlobalFilters: (next: string[]) => void;
  onCollapse?: () => void;
}

const getAuthHeaders = (tenant: any, session: any): Record<string, string> => {
  const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(tenant?.id ? { 'x-tenant-id': tenant.id } : {}),
  };
};

const INPUT_CLS =
  'w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all';

const LABEL_CLS = 'text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block';

export const PagePropertiesInspector: React.FC<PagePropertiesInspectorProps> = ({
  selectedWidget,
  setWidgets,
  onUpdateWidgetTitle,
  onOpenMetricStudio,
  availableSearches,
  modules,
  menuConfig,
  tenant,
  session,
  teams,
  roles,
  accessControl,
  onChangeAccessControl,
  globalFilters,
  onChangeGlobalFilters,
  onCollapse,
}) => {
  const openSubStudioSafe = (path: string) => {
    window.open(path, '_blank', 'noopener,noreferrer');
  };
  const [automations, setAutomations] = useState<any[]>([]);
  const [savedQueries, setSavedQueries] = useState<any[]>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    const headers = getAuthHeaders(tenant, session);
    fetch(`${API_BASE_URL}/api/automations`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => setAutomations(Array.isArray(d) ? d : []))
      .catch(() => {});
    fetch(`${API_BASE_URL}/api/saved-queries`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => setSavedQueries(Array.isArray(d) ? d : d?.queries || []))
      .catch(() => {});
  }, [tenant?.id, session?.access_token]);

  const customModules = useMemo(
    () =>
      (modules || []).filter((m: any) => {
        if (m.type === 'PAGE') return false;
        const isPlatform = PLATFORM_MODULES.some(
          (pm) => pm.id === m.id || pm.id === m.templateId || pm.name === m.name || pm.slug === m.templateId
        );
        if (isPlatform) return false;
        if (m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
        return true;
      }),
    [modules]
  );

  const patchProps = (patch: Record<string, any>) => {
    if (!selectedWidget) return;
    setWidgets((prev) =>
      prev.map((w) =>
        w.id === selectedWidget.id
          ? { ...w, properties: { ...(w.properties || {}), ...patch } }
          : w
      )
    );
  };

  const patchSize = (patch: { w?: number; h?: number }) => {
    if (!selectedWidget) return;
    setWidgets((prev) =>
      prev.map((w) => (w.id === selectedWidget.id ? { ...w, ...patch } : w))
    );
  };

  const selectedModuleObj = useMemo(() => {
    const mId = selectedWidget?.properties?.moduleId;
    if (!mId) return null;
    return modules.find((m: any) => m.id === mId) || null;
  }, [modules, selectedWidget?.properties?.moduleId]);

  const selectedModuleFields = useMemo(() => {
    if (!selectedModuleObj) return [];
    return (
      selectedModuleObj.fields ||
      selectedModuleObj.config?.fields ||
      selectedModuleObj.config?.layout?.filter(
        (f: any) => f?.id && !['heading', 'divider', 'spacer'].includes(f.type)
      ) ||
      []
    );
  }, [selectedModuleObj]);

  const toggleGlobalFilter = (key: string) => {
    const next = globalFilters.includes(key)
      ? globalFilters.filter((k) => k !== key)
      : [...globalFilters, key];
    onChangeGlobalFilters(next);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900">
      {/* h-11 Header matching Module Studio */}
      <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {selectedWidget ? (
            <SlidersHorizontal size={14} className="text-indigo-500 shrink-0" />
          ) : (
            <Settings2 size={14} className="text-zinc-500 shrink-0" />
          )}
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {selectedWidget ? `${getWidgetLabel(selectedWidget.type)} Properties` : 'Page Settings'}
          </span>
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse properties panel"
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
        {selectedWidget ? (
          <>
            {/* Widget Title */}
            <div className="space-y-1.5">
              <label className={LABEL_CLS}>Title</label>
              <input
                type="text"
                value={selectedWidget.title || ''}
                onChange={(e) => onUpdateWidgetTitle(selectedWidget.id, e.target.value)}
                className={INPUT_CLS}
                placeholder="Widget title"
              />
            </div>

            {/* Module Selector (module-table, module-creator, chart) */}
            {['module-table', 'module-creator', 'chart'].includes(selectedWidget.type) && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Module</label>
                  <select
                    value={selectedWidget.properties?.moduleId || ''}
                    onChange={(e) => patchProps({ moduleId: e.target.value, visibleColumns: [] })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select a module...</option>
                    {customModules.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedWidget.type === 'module-table' && selectedModuleFields.length > 0 && (
                  <>
                    <div className="space-y-1.5">
                      <label className={LABEL_CLS}>Visible Columns (up to 4)</label>
                      <div className="max-h-36 overflow-y-auto space-y-1 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 custom-scrollbar">
                        {selectedModuleFields.map((f: any) => {
                          const key = f.name || f.id;
                          const cols: string[] = selectedWidget.properties?.visibleColumns || [];
                          const checked = cols.includes(key);
                          return (
                            <label
                              key={key}
                              className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 py-0.5 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...cols, key].slice(0, 4)
                                    : cols.filter((c) => c !== key);
                                  patchProps({ visibleColumns: next });
                                }}
                                className="rounded border-zinc-300 text-indigo-600"
                              />
                              <span className="truncate">{f.label || key}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className={LABEL_CLS}>Rows per page</label>
                      <select
                        value={Number(selectedWidget.properties?.pageSize) || 8}
                        onChange={(e) => patchProps({ pageSize: Number(e.target.value) })}
                        className={INPUT_CLS}
                      >
                        {[5, 8, 10, 15, 25].map((n) => (
                          <option key={n} value={n}>
                            {n} rows
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {selectedWidget.type === 'chart' && (
                  <>
                    <div className="space-y-1.5">
                      <label className={LABEL_CLS}>Chart Style</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['bar', 'line', 'area'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => patchProps({ chartType: t })}
                            className={cn(
                              'py-1.5 rounded-lg border text-xs font-medium capitalize transition-colors cursor-pointer',
                              (selectedWidget.properties?.chartType || 'bar') === t
                                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            )}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className={LABEL_CLS}>Group By</label>
                      <select
                        value={selectedWidget.properties?.groupBy || 'createdAt'}
                        onChange={(e) => patchProps({ groupBy: e.target.value })}
                        className={INPUT_CLS}
                      >
                        <option value="createdAt">Created Date</option>
                        <option value="status">Record Status</option>
                        {selectedModuleFields.map((f: any) => (
                          <option key={f.id || f.name} value={f.name || f.id}>
                            {f.label || f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Global Metric single */}
            {selectedWidget.type === 'global-metric' && (
              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <GlobalMetricConfigPanel
                  config={
                    selectedWidget.properties?.metricConfig || {
                      kpiId: selectedWidget.properties?.kpiId || '',
                      variant: 'standard',
                    }
                  }
                  onChange={(next) => patchProps({ metricConfig: next })}
                  onOpenMetricStudio={(kpi) =>
                    onOpenMetricStudio({ widgetId: selectedWidget.id, kpi: kpi || null })
                  }
                />
              </div>
            )}

            {/* Global Metric Strip */}
            {selectedWidget.type === 'global-metric-strip' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Layout</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['grid', 'ribbon'] as const).map((lm) => (
                      <button
                        key={lm}
                        type="button"
                        onClick={() => patchProps({ layoutMode: lm })}
                        className={cn(
                          'py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.layoutMode || 'grid') === lm
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {lm === 'grid' ? 'Card Grid' : 'Compact Strip'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className={LABEL_CLS}>
                      Metrics ({(selectedWidget.properties?.metrics || []).length})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const cur: GlobalMetricEmbedConfig[] = selectedWidget.properties?.metrics || [];
                        patchProps({ metrics: [...cur, { kpiId: '', variant: 'compact' }] });
                      }}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      + Add Metric
                    </button>
                  </div>
                  {(selectedWidget.properties?.metrics || []).map((mCfg: GlobalMetricEmbedConfig, idx: number) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-500">Metric {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const cur: GlobalMetricEmbedConfig[] = selectedWidget.properties?.metrics || [];
                            patchProps({ metrics: cur.filter((_, i) => i !== idx) });
                          }}
                          className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <GlobalMetricConfigPanel
                        config={mCfg}
                        allowedVariants={['compact', 'minimal', 'strip', 'standard']}
                        onChange={(updated) => {
                          const cur: GlobalMetricEmbedConfig[] = selectedWidget.properties?.metrics || [];
                          patchProps({ metrics: cur.map((item, i) => (i === idx ? updated : item)) });
                        }}
                        onOpenMetricStudio={(kpi) =>
                          onOpenMetricStudio({ widgetId: selectedWidget.id, stripIndex: idx, kpi: kpi || null })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Report Picker (NO silent auto-publish!) */}
            {selectedWidget.type === 'report' && (
              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <SafeReportSelector
                  selectedWidget={selectedWidget}
                  setWidgets={setWidgets}
                  tenant={tenant}
                  session={session}
                />
              </div>
            )}

            {/* Queue / My Work */}
            {(selectedWidget.type === 'work-queue' || selectedWidget.type === 'queue') && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className={LABEL_CLS}>Work Queue</label>
                    <button
                      type="button"
                      onClick={() => openSubStudioSafe('/workspace/settings/platform-modules/queues-management')}
                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Open Queue Studio
                    </button>
                  </div>
                  <QueueDropdown
                    selectedWidget={selectedWidget}
                    setWidgets={setWidgets}
                    tenant={tenant}
                    modules={modules}
                    menuConfig={menuConfig}
                    session={session}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Default View</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'split', label: 'Split' },
                      { id: 'list', label: 'List' },
                      { id: 'kanban', label: 'Board' },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => patchProps({ viewMode: mode.id })}
                        className={cn(
                          'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.viewMode || 'split') === mode.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedWidget.properties?.showKpiRibbon !== false}
                    onChange={(e) => patchProps({ showKpiRibbon: e.target.checked })}
                    className="rounded border-zinc-300 text-indigo-600"
                  />
                  <span>Show summary ribbon</span>
                </label>
              </div>
            )}

            {/* Accessible Modules */}
            {(selectedWidget.type === 'accessible-modules' || selectedWidget.type === 'module-directory') && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Subtitle</label>
                  <input
                    type="text"
                    value={selectedWidget.properties?.subtitle || ''}
                    onChange={(e) => patchProps({ subtitle: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Display Style</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'cards', label: 'Cards' },
                      { id: 'tiles', label: 'App Tiles' },
                      { id: 'list', label: 'Detailed List' },
                      { id: 'compact-list', label: 'Compact List' },
                      { id: 'grouped', label: 'By Category' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchProps({ displayStyle: m.id })}
                        className={cn(
                          'py-1.5 px-2.5 rounded-lg border text-xs font-medium text-left cursor-pointer',
                          (selectedWidget.properties?.displayStyle || 'cards') === m.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Scope</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'all', label: 'All Accessible' },
                      { id: 'curated', label: 'Selected Only' },
                    ].map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => patchProps({ scope: sc.id })}
                        className={cn(
                          'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.scope || 'all') === sc.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>
                {selectedWidget.properties?.scope === 'curated' && (
                  <div className="max-h-40 overflow-y-auto p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                    {modules
                      .filter((m: any) => m.type !== 'PAGE' && !m.isGlobal && !m.isIntakeTriage)
                      .map((m: any) => {
                        const ids: string[] = selectedWidget.properties?.selectedModuleIds || [];
                        const checked = ids.includes(m.id);
                        return (
                          <label key={m.id} className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked ? [...ids, m.id] : ids.filter((id) => id !== m.id);
                                patchProps({ selectedModuleIds: next });
                              }}
                              className="rounded border-zinc-300 text-indigo-600"
                            />
                            <span className="truncate">{m.name}</span>
                          </label>
                        );
                      })}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedWidget.properties?.showDescription !== false}
                      onChange={(e) => patchProps({ showDescription: e.target.checked })}
                      className="rounded border-zinc-300 text-indigo-600"
                    />
                    <span>Show descriptions</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedWidget.properties?.showSearch !== false}
                      onChange={(e) => patchProps({ showSearch: e.target.checked })}
                      className="rounded border-zinc-300 text-indigo-600"
                    />
                    <span>Show search & category filter</span>
                  </label>
                </div>
              </div>
            )}

            {/* Noticeboard / Rich Text */}
            {selectedWidget.type === 'rich-text' && (
              <div className="space-y-1.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <label className={LABEL_CLS}>Content</label>
                <RichTextEditor
                  value={selectedWidget.properties?.content || ''}
                  onChange={(html) => patchProps({ content: html })}
                  placeholder="Write an announcement or workspace note..."
                  className="rounded-xl"
                />
              </div>
            )}

            {/* Standalone Form */}
            {selectedWidget.type === 'standalone-form' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <FormSelectorAndInContextBuilder
                  selectedWidget={selectedWidget}
                  setWidgets={setWidgets}
                  tenant={tenant}
                  session={session}
                />
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Subtitle</label>
                  <input
                    type="text"
                    value={selectedWidget.properties?.subtitle || ''}
                    onChange={(e) => patchProps({ subtitle: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}

            {/* Saved Search */}
            {['search-widget', 'search-view', 'advanced-search'].includes(selectedWidget.type) && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className={LABEL_CLS}>Saved Search</label>
                    <button
                      type="button"
                      onClick={() => openSubStudioSafe('/workspace/settings/searches')}
                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Open Search Studio
                    </button>
                  </div>
                  <select
                    value={selectedWidget.properties?.searchId || ''}
                    onChange={(e) => patchProps({ searchId: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select a saved search...</option>
                    {availableSearches.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Results Layout</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'table', label: 'Table' },
                      { id: 'cards', label: 'Cards' },
                    ].map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => patchProps({ layout: l.id })}
                        className={cn(
                          'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.layout || 'table') === l.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Welcome Banner (Hero) */}
            {selectedWidget.type === 'hero' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Subtitle</label>
                  <textarea
                    value={selectedWidget.properties?.subtitle || ''}
                    onChange={(e) => patchProps({ subtitle: e.target.value })}
                    className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500 h-20 resize-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Style</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'indigo', label: 'Indigo' },
                      { id: 'emerald', label: 'Emerald' },
                      { id: 'slate', label: 'Clean Light' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => patchProps({ tone: t.id })}
                        className={cn(
                          'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.tone || 'indigo') === t.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Button Label (optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Open Requests"
                    value={selectedWidget.properties?.buttonLabel || ''}
                    onChange={(e) => patchProps({ buttonLabel: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Button Destination</label>
                  <input
                    type="text"
                    placeholder="/workspace/modules/... or https://..."
                    value={selectedWidget.properties?.buttonTarget || ''}
                    onChange={(e) => patchProps({ buttonTarget: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}

            {/* FAQ Accordion */}
            {selectedWidget.type === 'faq' && (
              <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <label className={LABEL_CLS}>Questions</label>
                  <button
                    type="button"
                    onClick={() => {
                      const items = selectedWidget.properties?.items || [];
                      patchProps({
                        items: [...items, { id: `faq-${Date.now()}`, question: 'New question?', answer: 'Answer here.' }],
                      });
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    + Add Question
                  </button>
                </div>
                {(selectedWidget.properties?.items || []).map((item: any, idx: number) => (
                  <div key={item.id || idx} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={item.question}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.items || []).map((it: any, i: number) =>
                            i === idx ? { ...it, question: e.target.value } : it
                          );
                          patchProps({ items: next });
                        }}
                        className={INPUT_CLS}
                        placeholder="Question"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (selectedWidget.properties?.items || []).filter((_: any, i: number) => i !== idx);
                          patchProps({ items: next });
                        }}
                        className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <textarea
                      value={item.answer}
                      onChange={(e) => {
                        const next = (selectedWidget.properties?.items || []).map((it: any, i: number) =>
                          i === idx ? { ...it, answer: e.target.value } : it
                        );
                        patchProps({ items: next });
                      }}
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 text-xs text-zinc-800 dark:text-zinc-200 h-16 resize-none outline-none focus:border-indigo-500"
                      placeholder="Answer"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Quick Actions */}
            {selectedWidget.type === 'quick-actions' && (
              <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <label className={LABEL_CLS}>Action Buttons</label>
                  <button
                    type="button"
                    onClick={() => {
                      const actions = selectedWidget.properties?.actions || [];
                      patchProps({
                        actions: [
                          ...actions,
                          { id: `qa-${Date.now()}`, label: 'New Action', actionType: 'route', target: '/workspace', tone: 'neutral' },
                        ],
                      });
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    + Add Action
                  </button>
                </div>
                {(selectedWidget.properties?.actions || []).map((act: any, idx: number) => (
                  <div key={act.id || idx} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={act.label}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, label: e.target.value } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                        placeholder="Button label"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (selectedWidget.properties?.actions || []).filter((_: any, i: number) => i !== idx);
                          patchProps({ actions: next });
                        }}
                        className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={act.actionType || 'route'}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, actionType: e.target.value, target: '' } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="route">Workspace Link</option>
                        <option value="module">Open Module</option>
                        <option value="automation">Run Automation</option>
                        <option value="url">External URL</option>
                      </select>
                      <select
                        value={act.tone || 'neutral'}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, tone: e.target.value } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="primary">Primary</option>
                        <option value="neutral">Secondary</option>
                      </select>
                    </div>
                    {act.actionType === 'module' ? (
                      <select
                        value={act.target || ''}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, target: e.target.value } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="">Select module...</option>
                        {customModules.map((m: any) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    ) : act.actionType === 'automation' ? (
                      <select
                        value={act.target || ''}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, target: e.target.value } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="">Select automation...</option>
                        {automations.map((auto: any) => (
                          <option key={auto.id} value={auto.id}>
                            {auto.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={act.target || ''}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.actions || []).map((a: any, i: number) =>
                            i === idx ? { ...a, target: e.target.value } : a
                          );
                          patchProps({ actions: next });
                        }}
                        className={INPUT_CLS}
                        placeholder={act.actionType === 'url' ? 'https://...' : '/workspace/...'}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Tabbed Section */}
            {selectedWidget.type === 'tabs-container' && (
              <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <label className={LABEL_CLS}>Tabs</label>
                  <button
                    type="button"
                    onClick={() => {
                      const tabs = selectedWidget.properties?.tabs || [];
                      patchProps({
                        tabs: [...tabs, { id: `tab-${Date.now()}`, label: `Tab ${tabs.length + 1}`, content: '<p>Tab content...</p>' }],
                      });
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    + Add Tab
                  </button>
                </div>
                {(selectedWidget.properties?.tabs || []).map((tab: any, idx: number) => (
                  <div key={tab.id || idx} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tab.label}
                        onChange={(e) => {
                          const next = (selectedWidget.properties?.tabs || []).map((t: any, i: number) =>
                            i === idx ? { ...t, label: e.target.value } : t
                          );
                          patchProps({ tabs: next });
                        }}
                        className={INPUT_CLS}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (selectedWidget.properties?.tabs || []).filter((_: any, i: number) => i !== idx);
                          patchProps({ tabs: next });
                        }}
                        className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <textarea
                      value={tab.content || ''}
                      onChange={(e) => {
                        const next = (selectedWidget.properties?.tabs || []).map((t: any, i: number) =>
                          i === idx ? { ...t, content: e.target.value } : t
                        );
                        patchProps({ tabs: next });
                      }}
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 text-xs text-zinc-800 dark:text-zinc-200 h-16 resize-none outline-none focus:border-indigo-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* People & Teams */}
            {selectedWidget.type === 'people-directory' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Show</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'members', label: 'People' },
                      { id: 'teams', label: 'Teams' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchProps({ mode: m.id })}
                        className={cn(
                          'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                          (selectedWidget.properties?.mode || 'members') === m.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedWidget.properties?.showSearch !== false}
                    onChange={(e) => patchProps({ showSearch: e.target.checked })}
                    className="rounded border-zinc-300 text-indigo-600"
                  />
                  <span>Show search bar</span>
                </label>
              </div>
            )}

            {/* Saved Query / Connector Data */}
            {selectedWidget.type === 'connector-data' && (
              <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className={LABEL_CLS}>Saved Query</label>
                    <button
                      type="button"
                      onClick={() => openSubStudioSafe('/workspace/settings/queries')}
                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Open Query Studio
                    </button>
                  </div>
                  <select
                    value={selectedWidget.properties?.savedQueryId || ''}
                    onChange={(e) => patchProps({ savedQueryId: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select a saved query...</option>
                    {savedQueries.map((q: any) => (
                      <option key={q.id} value={q.id}>
                        {q.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLS}>Maximum Rows</label>
                  <select
                    value={Number(selectedWidget.properties?.maxRows) || 10}
                    onChange={(e) => patchProps({ maxRows: Number(e.target.value) })}
                    className={INPUT_CLS}
                  >
                    {[5, 10, 20, 50].map((n) => (
                      <option key={n} value={n}>
                        {n} rows
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Clean Size Controls (replaces raw X/Y/W/H debug coords) */}
            <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
              <label className={LABEL_CLS}>Width</label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { w: 3, label: '1/4' },
                  { w: 4, label: '1/3' },
                  { w: 6, label: '1/2' },
                  { w: 12, label: 'Full' },
                ].map((opt) => (
                  <button
                    key={opt.w}
                    type="button"
                    onClick={() => patchSize({ w: opt.w })}
                    className={cn(
                      'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                      selectedWidget.w === opt.w
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Per-Widget Visibility Rules (RBAC) */}
            <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-1.5">
                <Shield size={13} className="text-zinc-400" />
                <label className={LABEL_CLS}>Widget Visibility</label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'all', label: 'Everyone' },
                  { id: 'restricted', label: 'Specific Roles' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      patchProps({
                        visibility: {
                          ...(selectedWidget.properties?.visibility || {}),
                          mode: m.id,
                        },
                      })
                    }
                    className={cn(
                      'py-1.5 rounded-lg border text-xs font-medium cursor-pointer',
                      (selectedWidget.properties?.visibility?.mode || 'all') === m.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {selectedWidget.properties?.visibility?.mode === 'restricted' && (
                <div className="space-y-1.5 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50">
                  <p className="text-[11px] font-medium text-zinc-500">Allowed Roles / Groups</p>
                  {roles.length === 0 ? (
                    <p className="text-[11px] text-zinc-400">No custom roles defined yet.</p>
                  ) : (
                    roles.map((r: any) => {
                      const allowed: string[] = selectedWidget.properties?.visibility?.allowedRoles || [];
                      const checked = allowed.includes(r.id) || allowed.includes(r.name);
                      return (
                        <label key={r.id} className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...allowed, r.id]
                                : allowed.filter((x) => x !== r.id && x !== r.name);
                              patchProps({
                                visibility: {
                                  ...(selectedWidget.properties?.visibility || { mode: 'restricted' }),
                                  allowedRoles: next,
                                },
                              });
                            }}
                            className="rounded border-zinc-300 text-indigo-600"
                          />
                          <span className="truncate">{r.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          /* PAGE-LEVEL SETTINGS WHEN NO WIDGET IS SELECTED */
          <div className="space-y-5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Click any widget on the canvas to configure its properties, or adjust page-wide settings below.
            </p>

            {/* Page-Level Global Filters */}
            <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-1.5">
                <Filter size={13} className="text-indigo-500" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Page Filter Bar
                </span>
              </div>
              <p className="text-[11px] text-zinc-500">
                Add top-level filters that dynamically filter tables and charts on this page.
              </p>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalFilters.includes('search')}
                  onChange={() => toggleGlobalFilter('search')}
                  className="rounded border-zinc-300 text-indigo-600"
                />
                <span>Keyword search filter</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalFilters.includes('dateRange')}
                  onChange={() => toggleGlobalFilter('dateRange')}
                  className="rounded border-zinc-300 text-indigo-600"
                />
                <span>Date range filter (7d / 30d / 90d)</span>
              </label>
            </div>

            {/* Page-Level Access Control */}
            <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-1.5">
                <Shield size={13} className="text-indigo-500" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Page Access Control
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'all', label: 'All Workspace Users' },
                  { id: 'restricted', label: 'Restricted' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeAccessControl({ ...accessControl, mode: m.id as any })}
                    className={cn(
                      'py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer',
                      accessControl.mode === m.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {accessControl.mode === 'restricted' && (
                <div className="space-y-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50">
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-zinc-500">Allowed Roles</p>
                    {roles.length === 0 ? (
                      <p className="text-[11px] text-zinc-400">No roles configured.</p>
                    ) : (
                      roles.map((r: any) => {
                        const checked = accessControl.allowedRoles.includes(r.id);
                        return (
                          <label key={r.id} className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...accessControl.allowedRoles, r.id]
                                  : accessControl.allowedRoles.filter((id) => id !== r.id);
                                onChangeAccessControl({ ...accessControl, allowedRoles: next });
                              }}
                              className="rounded border-zinc-300 text-indigo-600"
                            />
                            <span className="truncate">{r.name}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <div className="space-y-1 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                    <p className="text-[11px] font-medium text-zinc-500">Allowed Teams</p>
                    {teams.length === 0 ? (
                      <p className="text-[11px] text-zinc-400">No teams configured.</p>
                    ) : (
                      teams.map((t: any) => {
                        const checked = accessControl.allowedTeams.includes(t.id);
                        return (
                          <label key={t.id} className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...accessControl.allowedTeams, t.id]
                                  : accessControl.allowedTeams.filter((id) => id !== t.id);
                                onChangeAccessControl({ ...accessControl, allowedTeams: next });
                              }}
                              className="rounded border-zinc-300 text-indigo-600"
                            />
                            <span className="truncate">{t.name}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// --- SAFE REPORT SELECTOR (NO SILENT AUTO-PUBLISH) ---
const SafeReportSelector: React.FC<{ selectedWidget: any; setWidgets: any; tenant: any; session: any }> = ({
  selectedWidget,
  setWidgets,
  tenant,
  session,
}) => {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!tenant?.id) return;
    fetch(`${API_BASE_URL}/api/reports`, { headers: getAuthHeaders(tenant, session) })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => setReports(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tenant?.id, session?.access_token]);

  const currentId = selectedWidget.properties?.reportId || '';
  const selectedReport = reports.find((r) => r.id === currentId);

  const handlePublishReport = async () => {
    if (!selectedReport || !tenant?.id) return;
    setPublishing(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reports/${selectedReport.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(tenant, session) },
        body: JSON.stringify({ status: 'Published' }),
      });
      if (!res.ok) throw new Error('Failed to publish report');
      setReports((prev) => prev.map((r) => (r.id === selectedReport.id ? { ...r, status: 'Published' } : r)));
      toast.success(`"${selectedReport.name}" is now published.`);
    } catch (err: any) {
      toast.error(err.message || 'Could not publish report');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className={LABEL_CLS}>Report</label>
        <button
          type="button"
          onClick={() => window.open('/workspace/settings/reports', '_blank', 'noopener,noreferrer')}
          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          Open Report Studio
        </button>
      </div>
      <select
        value={currentId}
        disabled={loading}
        onChange={(e) => {
          const rId = e.target.value;
          const target = reports.find((r) => r.id === rId);
          setWidgets((prev: any[]) =>
            prev.map((w) =>
              w.id === selectedWidget.id
                ? {
                    ...w,
                    title: w.title === 'Report' || !w.title ? target?.name || 'Report' : w.title,
                    properties: { ...(w.properties || {}), reportId: rId },
                  }
                : w
            )
          );
        }}
        className={INPUT_CLS}
      >
        <option value="">{loading ? 'Loading reports...' : 'Select a report...'}</option>
        {reports.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name} {r.status === 'Draft' ? '(Draft)' : ''}
          </option>
        ))}
      </select>
      {selectedReport?.status === 'Draft' && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 space-y-2">
          <div className="flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>This report is still in Draft. Publish it so workspace users can view it.</span>
          </div>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublishReport}
            className="w-full h-7 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            {publishing ? 'Publishing...' : 'Publish Report Now'}
          </button>
        </div>
      )}
    </div>
  );
};

// --- QUEUE DROPDOWN ---
const QueueDropdown: React.FC<{
  selectedWidget: any;
  setWidgets: any;
  tenant: any;
  modules: any[];
  menuConfig: any;
  session: any;
}> = ({ selectedWidget, setWidgets, tenant, modules, menuConfig, session }) => {
  const [apiQueues, setApiQueues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tenant?.id) return;
    fetch(`${API_BASE_URL}/api/queues`, { headers: getAuthHeaders(tenant, session) })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((d) => setApiQueues(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tenant?.id, session?.access_token]);

  const allQueues = useMemo(() => {
    const list: any[] = [];
    const seen = new Set<string>();
    apiQueues.forEach((q: any) => {
      if (q?.id && !seen.has(q.id)) {
        seen.add(q.id);
        list.push(q);
      }
    });
    (modules || []).forEach((m: any) => {
      (m.config?.queues || []).forEach((q: any) => {
        const id = q.id || `mod_queue_${m.id}`;
        if (!seen.has(id)) {
          seen.add(id);
          list.push({ id, name: q.name || `${m.name} Queue`, moduleId: m.id, queueConfig: q.queueConfig });
        }
      });
    });
    return list;
  }, [apiQueues, modules, menuConfig]);

  return (
    <select
      value={selectedWidget.properties?.queueId || ''}
      disabled={loading}
      onChange={(e) => {
        const qId = e.target.value;
        const found = allQueues.find((q) => q.id === qId);
        setWidgets((prev: any[]) =>
          prev.map((w) =>
            w.id === selectedWidget.id
              ? {
                  ...w,
                  title: found ? found.name : w.title || 'Work Queue',
                  properties: {
                    ...(w.properties || {}),
                    queueId: qId || undefined,
                    queueConfig: found?.queueConfig,
                    moduleId: found?.moduleId,
                    moduleIds: found?.moduleIds,
                  },
                }
              : w
          )
        );
      }}
      className={INPUT_CLS}
    >
      <option value="">Personal Inbox (My Work)</option>
      {allQueues.map((q) => (
        <option key={q.id} value={q.id}>
          {q.name}
        </option>
      ))}
    </select>
  );
};

// --- FORM SELECTOR & IN-CONTEXT BUILDER ---
const FormSelectorAndInContextBuilder: React.FC<{
  selectedWidget: any;
  setWidgets: any;
  tenant: any;
  session: any;
}> = ({ selectedWidget, setWidgets, tenant, session }) => {
  const [forms, setForms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  const loadForms = React.useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/forms`, { headers: getAuthHeaders(tenant, session) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setForms(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, session?.access_token]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  const currentFormId = selectedWidget.properties?.formId || '';
  const selectedFormObj = forms.find((f) => f.id === currentFormId);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className={LABEL_CLS}>Form</label>
        <button
          type="button"
          onClick={() => setIsBuilderOpen(true)}
          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          {selectedFormObj ? 'Edit in Form Studio' : '+ Create Form'}
        </button>
      </div>
      <select
        value={currentFormId}
        disabled={loading}
        onChange={(e) => {
          const fId = e.target.value;
          const found = forms.find((f) => f.id === fId);
          setWidgets((prev: any[]) =>
            prev.map((w) =>
              w.id === selectedWidget.id
                ? {
                    ...w,
                    title: found ? found.name : w.title,
                    properties: {
                      ...(w.properties || {}),
                      formId: fId || undefined,
                      form: found || undefined,
                      subtitle: found?.description || w.properties?.subtitle,
                    },
                  }
                : w
            )
          );
        }}
        className={INPUT_CLS}
      >
        <option value="">Select a form...</option>
        {forms.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <InContextBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => setIsBuilderOpen(false)}
        title={selectedFormObj ? selectedFormObj.name : 'New Form'}
        builderName="Form Studio"
        backLabel="Back to Page"
        builderContext={{ mode: 'in_context', hostType: 'workspace' }}
      >
        <FormBuilder
          initialForm={selectedFormObj || { name: selectedWidget.title || 'Workspace Form', usage: 'portal_site' }}
          builderContext={{
            mode: 'in_context',
            hostType: 'workspace',
            onSaveSuccess: (savedId, savedForm) => {
              loadForms();
              setWidgets((prev: any[]) =>
                prev.map((w) =>
                  w.id === selectedWidget.id
                    ? {
                        ...w,
                        title: savedForm.name || w.title,
                        properties: {
                          ...(w.properties || {}),
                          formId: savedId,
                          form: savedForm,
                          subtitle: savedForm.description || w.properties?.subtitle,
                        },
                      }
                    : w
                )
              );
              setIsBuilderOpen(false);
            },
          }}
        />
      </InContextBuilderModal>
    </div>
  );
};
