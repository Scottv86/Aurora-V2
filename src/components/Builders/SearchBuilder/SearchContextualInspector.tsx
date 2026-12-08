import React, { useState } from 'react';
import {
  Sliders,
  Columns,
  Database,
  Settings2,
  Trash2,
  Globe,
  Shield,
  ExternalLink,
  Code,
  ChevronDown,
  ChevronRight,
  Plus,
  X,
  Link2,
  ArrowUpDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn, flattenFields } from '../../../lib/utils';
import { QueryColumnConfig, ColumnDisplayType } from '../../../types/queryBuilder';
import {
  SearchParameterExposed,
  SearchFieldAlias,
  SearchSynonymGroup,
  SearchRankingRule,
  SearchScopeType,
} from '../../../types/searchBuilder';
import { CanvasSelection } from './SearchDesignCanvas';
import { PaletteFieldItem, SavedQueryOption } from './SearchCanvasPalette';

const ToggleRow: React.FC<{
  title: string;
  subtitle?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, subtitle, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <div className="min-w-0">
      <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{title}</div>
      {subtitle && <div className="text-[11px] text-zinc-400 leading-snug">{subtitle}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer',
        checked ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
      )}
    >
      <span
        className={cn(
          'inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform',
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        )}
      />
    </button>
  </div>
);

export interface SearchContextualInspectorProps {
  selection: CanvasSelection;
  onSelect: (sel: CanvasSelection) => void;

  // Overview & Settings
  category: string;
  onCategoryChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  pageSize: number;
  onPageSizeChange: (v: number) => void;
  allowExport: boolean;
  onAllowExportChange: (v: boolean) => void;
  allowPersonalPresets: boolean;
  onAllowPersonalPresetsChange: (v: boolean) => void;
  enableInstantSearch: boolean;
  onEnableInstantSearchChange: (v: boolean) => void;
  stickyFooter: boolean;
  onStickyFooterChange: (v: boolean) => void;
  density: 'compact' | 'default' | 'spacious';
  onDensityChange: (v: 'compact' | 'default' | 'spacious') => void;
  recordOpenMode: 'modal' | 'page' | 'split';
  onRecordOpenModeChange: (v: 'modal' | 'page' | 'split') => void;
  defaultSort: { key: string; direction: 'asc' | 'desc' };
  onDefaultSortChange: (next: { key: string; direction: 'asc' | 'desc' }) => void;

  // Access & Roles
  allowedRoleIds: string[];
  onAllowedRoleIdsChange: (next: string[]) => void;
  availableRoles: Array<{ id: string; name: string }>;

  // Data Source & Query Bridge
  scopeType: SearchScopeType;
  onScopeTypeChange: (next: SearchScopeType) => void;
  sourceQueryId: string;
  sourceQueryName: string;
  savedQueries: SavedQueryOption[];
  onSelectSourceQuery: (sq: SavedQueryOption | null) => void;
  entityTarget: 'records' | 'files';
  onEntityTargetChange: (next: 'records' | 'files') => void;
  scopedModuleObjects: Array<{ id: string; name: string; layout?: any[]; config?: any }>;
  fieldAliases: SearchFieldAlias[];
  onAddFieldAlias: (label: string) => void;
  onUpdateAliasMapping: (aliasId: string, moduleId: string, fieldKey: string) => void;
  onRemoveAlias: (aliasId: string) => void;
  onOpenInQueryBuilder?: () => void;

  // Filters
  exposedControls: SearchParameterExposed[];
  onUpdateControl: (id: string, patch: Partial<SearchParameterExposed>) => void;
  onRemoveControl: (id: string) => void;

  // Columns
  columnsConfig: QueryColumnConfig[];
  onUpdateColumn: (index: number, patch: Partial<QueryColumnConfig>) => void;
  onRemoveColumn: (index: number) => void;

  // Synonyms & Ranking
  synonyms: SearchSynonymGroup[];
  onAddSynonymGroup: (terms: string[]) => void;
  onRemoveSynonymGroup: (id: string) => void;
  rankingRules: SearchRankingRule[];
  onAddRankingRule: (fieldKey: string, label: string, weight: number) => void;
  onRemoveRankingRule: (id: string) => void;
  availableCustomFields: PaletteFieldItem[];

  // Advanced SQL
  generatedSql: string;
}

export const SearchContextualInspector: React.FC<SearchContextualInspectorProps> = ({
  selection,
  onSelect,
  category,
  onCategoryChange,
  description,
  onDescriptionChange,
  pageSize,
  onPageSizeChange,
  allowExport,
  onAllowExportChange,
  allowPersonalPresets,
  onAllowPersonalPresetsChange,
  enableInstantSearch,
  onEnableInstantSearchChange,
  stickyFooter,
  onStickyFooterChange,
  density,
  onDensityChange,
  recordOpenMode,
  onRecordOpenModeChange,
  defaultSort,
  onDefaultSortChange,
  allowedRoleIds,
  onAllowedRoleIdsChange,
  availableRoles,
  scopeType,
  onScopeTypeChange,
  sourceQueryId,
  sourceQueryName: _sourceQueryName,
  savedQueries,
  onSelectSourceQuery,
  entityTarget,
  onEntityTargetChange,
  scopedModuleObjects,
  fieldAliases,
  onAddFieldAlias,
  onUpdateAliasMapping,
  onRemoveAlias,
  onOpenInQueryBuilder,
  exposedControls,
  onUpdateControl,
  onRemoveControl,
  columnsConfig,
  onUpdateColumn,
  onRemoveColumn,
  synonyms,
  onAddSynonymGroup,
  onRemoveSynonymGroup,
  rankingRules,
  onAddRankingRule,
  onRemoveRankingRule,
  availableCustomFields,
  generatedSql,
}) => {
  const [newAliasLabel, setNewAliasLabel] = useState('');
  const [newSynonymInput, setNewSynonymInput] = useState('');
  const [newRankField, setNewRankField] = useState('title');
  const [newRankWeight, setNewRankWeight] = useState(3);
  const [showSql, setShowSql] = useState(false);

  const selectedFilter =
    selection.type === 'filter'
      ? exposedControls.find((c) => c.id === selection.id) || null
      : null;

  const selectedColumn =
    selection.type === 'column' ? columnsConfig[selection.index] || null : null;

  return (
    <aside className="relative z-20 w-[320px] shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col h-full overflow-hidden">
      {/* Contextual Header */}
      <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-white">
          {selectedFilter ? (
            <>
              <Sliders size={14} className="text-indigo-500" />
              <span>Filter Settings</span>
            </>
          ) : selectedColumn ? (
            <>
              <Columns size={14} className="text-indigo-500" />
              <span>Column Settings</span>
            </>
          ) : selection.type === 'source' ? (
            <>
              <Database size={14} className="text-indigo-500" />
              <span>Data Source & Query Studio</span>
            </>
          ) : (
            <>
              <Settings2 size={14} className="text-indigo-500" />
              <span>Search Settings</span>
            </>
          )}
        </div>

        {selection.type !== 'settings' && (
          <button
            type="button"
            onClick={() => onSelect({ type: 'settings' })}
            className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            All Settings
          </button>
        )}
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
        {/* 1. SELECTED FILTER INSPECTOR */}
        {selectedFilter && (
          <div className="space-y-4">
            <div>
              <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                Filter Label
              </label>
              <input
                type="text"
                value={selectedFilter.label}
                onChange={(e) => onUpdateControl(selectedFilter.id, { label: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            {(selectedFilter.controlType === 'select' || selectedFilter.controlType === 'status') && (
              <ToggleRow
                title="Allow multiple selections"
                subtitle="Let users pick more than one option at once"
                checked={selectedFilter.isMultiSelect !== false}
                onChange={(next) => onUpdateControl(selectedFilter.id, { isMultiSelect: next })}
              />
            )}

            {(selectedFilter.controlType === 'date_preset' ||
              selectedFilter.controlType === 'date_range') && (
              <div className="space-y-2">
                <label className="text-[11px] font-medium text-zinc-500 block">
                  Default Date Range
                </label>
                <select
                  value={
                    typeof selectedFilter.defaultValue === 'string' &&
                    selectedFilter.defaultValue.startsWith('custom:')
                      ? 'custom'
                      : selectedFilter.defaultValue || 'all_time'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      const today = new Date().toISOString().split('T')[0];
                      const past30 = new Date(Date.now() - 30 * 86400000)
                        .toISOString()
                        .split('T')[0];
                      onUpdateControl(selectedFilter.id, {
                        defaultValue: `custom:${past30},${today}`,
                      });
                    } else {
                      onUpdateControl(selectedFilter.id, { defaultValue: val });
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                >
                  <option value="all_time">All Time</option>
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="this_week">This Week</option>
                  <option value="this_month">This Month</option>
                  <option value="past_7_days">Past 7 Days</option>
                  <option value="past_30_days">Past 30 Days</option>
                  <option value="past_90_days">Past 90 Days</option>
                  <option value="custom">Custom Fixed Range...</option>
                </select>

                {typeof selectedFilter.defaultValue === 'string' &&
                  selectedFilter.defaultValue.startsWith('custom:') && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={selectedFilter.defaultValue.replace('custom:', '').split(',')[0] || ''}
                        onChange={(e) => {
                          const to =
                            selectedFilter.defaultValue.replace('custom:', '').split(',')[1] || '';
                          onUpdateControl(selectedFilter.id, {
                            defaultValue: `custom:${e.target.value},${to}`,
                          });
                        }}
                        className="px-2 py-1 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg"
                      />
                      <input
                        type="date"
                        value={selectedFilter.defaultValue.replace('custom:', '').split(',')[1] || ''}
                        onChange={(e) => {
                          const from =
                            selectedFilter.defaultValue.replace('custom:', '').split(',')[0] || '';
                          onUpdateControl(selectedFilter.id, {
                            defaultValue: `custom:${from},${e.target.value}`,
                          });
                        }}
                        className="px-2 py-1 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg"
                      />
                    </div>
                  )}
              </div>
            )}

            {selectedFilter.controlType === 'text' && (
              <div>
                <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                  Default Value
                </label>
                <input
                  type="text"
                  value={selectedFilter.defaultValue || ''}
                  onChange={(e) =>
                    onUpdateControl(selectedFilter.id, { defaultValue: e.target.value })
                  }
                  placeholder="Optional default..."
                  className="w-full px-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            {selectedFilter.controlType === 'boolean' && (
              <div>
                <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                  Default Value
                </label>
                <select
                  value={selectedFilter.defaultValue ?? ''}
                  onChange={(e) =>
                    onUpdateControl(selectedFilter.id, { defaultValue: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                >
                  <option value="">Any</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </div>
            )}

            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <ToggleRow
                title="Lock filter to default"
                subtitle="Users see this filter applied but cannot change it"
                checked={Boolean(selectedFilter.isLocked)}
                onChange={(next) => onUpdateControl(selectedFilter.id, { isLocked: next })}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onRemoveControl(selectedFilter.id);
                onSelect({ type: 'settings' });
              }}
              className="w-full py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Remove Filter</span>
            </button>
          </div>
        )}

        {/* 2. SELECTED COLUMN INSPECTOR */}
        {selectedColumn && selection.type === 'column' && (
          <div className="space-y-4">
            <div>
              <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                Column Header
              </label>
              <input
                type="text"
                value={selectedColumn.label}
                onChange={(e) => onUpdateColumn(selection.index, { label: e.target.value })}
                className="w-full px-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                Display Format
              </label>
              <select
                value={selectedColumn.type || 'text'}
                onChange={(e) =>
                  onUpdateColumn(selection.index, { type: e.target.value as ColumnDisplayType })
                }
                className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
              >
                <option value="text">Plain Text</option>
                <option value="badge">Badge / Pill</option>
                <option value="date">Date</option>
                <option value="currency">Currency ($)</option>
                <option value="number">Number</option>
                <option value="boolean">Yes / No</option>
                <option value="avatar">Person</option>
                <option value="link">Record Link</option>
              </select>
            </div>

            <ToggleRow
              title="Visible in results"
              checked={selectedColumn.visible !== false}
              onChange={(next) => onUpdateColumn(selection.index, { visible: next })}
            />

            <button
              type="button"
              onClick={() => {
                onDefaultSortChange({
                  key: selectedColumn.name,
                  direction:
                    defaultSort.key === selectedColumn.name && defaultSort.direction === 'desc'
                      ? 'asc'
                      : 'desc',
                });
                toast.success(`Default sort set to ${selectedColumn.label}`);
              }}
              className="w-full py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown size={13} />
              <span>
                {defaultSort.key === selectedColumn.name
                  ? `Default Sort (${defaultSort.direction === 'asc' ? 'Asc' : 'Desc'})`
                  : 'Set as Default Sort'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onRemoveColumn(selection.index);
                onSelect({ type: 'settings' });
              }}
              className="w-full py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Remove Column</span>
            </button>
          </div>
        )}

        {/* 3. DATA SOURCE & QUERY STUDIO BRIDGE INSPECTOR */}
        {selection.type === 'source' && (
          <div className="space-y-4">
            {/* Explicit Search Studio <-> Query Studio Explainer */}
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 space-y-1.5">
              <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                <Database size={13} />
                <span>How Search & Query Studios Work Together</span>
              </div>
              <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 leading-relaxed">
                <strong>Search Studio</strong> designs the visual search page for users. Pick{' '}
                <strong>Modules</strong> directly, or connect a <strong>Saved Query</strong> from
                Query Studio when you need custom SQL, joins, or external Connectors.
              </p>
              {onOpenInQueryBuilder && (
                <button
                  type="button"
                  onClick={onOpenInQueryBuilder}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  <span>Open underlying query in Query Studio</span>
                  <ExternalLink size={11} />
                </button>
              )}
            </div>

            {/* Saved Query Picker */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 block">
                Data Source Mode
              </label>
              <select
                value={sourceQueryId ? `query:${sourceQueryId}` : `modules:${scopeType}`}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('query:')) {
                    const qId = val.replace('query:', '');
                    const found = savedQueries.find((s) => s.id === qId) || null;
                    onSelectSourceQuery(found);
                  } else {
                    onSelectSourceQuery(null);
                    onScopeTypeChange(val.replace('modules:', '') as SearchScopeType);
                  }
                }}
                className="w-full px-2.5 py-2 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
              >
                <option value="modules:MULTI_MODULE">Aurora Modules (Selected)</option>
                <option value="modules:PLATFORM">Aurora Modules (All Workspace Modules)</option>
                {savedQueries.length > 0 && (
                  <optgroup label="Saved Queries (Query Studio)">
                    {savedQueries.map((sq) => (
                      <option key={sq.id} value={`query:${sq.id}`}>
                        Query: {sq.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {!sourceQueryId && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-zinc-500 block">
                  What to Return
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onEntityTargetChange('records')}
                    className={cn(
                      'py-1.5 rounded-md cursor-pointer',
                      entityTarget === 'records'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-2xs'
                        : 'text-zinc-500'
                    )}
                  >
                    All Records
                  </button>
                  <button
                    type="button"
                    onClick={() => onEntityTargetChange('files')}
                    className={cn(
                      'py-1.5 rounded-md cursor-pointer',
                      entityTarget === 'files'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-2xs'
                        : 'text-zinc-500'
                    )}
                  >
                    With Files
                  </button>
                </div>
              </div>
            )}

            {/* Shared Cross-Module Fields */}
            {!sourceQueryId && scopedModuleObjects.length > 1 && (
              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <Link2 size={13} className="text-indigo-500" />
                  <span>Shared Cross-Module Fields</span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Combine equivalent fields across Modules into one unified filter.
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newAliasLabel}
                    onChange={(e) => setNewAliasLabel(e.target.value)}
                    placeholder="e.g. Reference #"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAliasLabel.trim()) return;
                      onAddFieldAlias(newAliasLabel.trim());
                      setNewAliasLabel('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                  >
                    <Plus size={13} />
                  </button>
                </div>

                {fieldAliases.map((alias) => (
                  <div
                    key={alias.id}
                    className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{alias.label}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveAlias(alias.id)}
                        className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {scopedModuleObjects.map((mod) => {
                      const modFields = flattenFields(mod.layout || mod.config?.layout || []).filter(
                        (f: any) => f.id
                      );
                      const current = alias.mappings.find((m) => m.moduleId === mod.id);
                      return (
                        <div key={mod.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-zinc-500 truncate">{mod.name}</span>
                          <select
                            value={current?.fieldKey || ''}
                            onChange={(e) => onUpdateAliasMapping(alias.id, mod.id, e.target.value)}
                            className="px-1.5 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded max-w-[130px]"
                          >
                            <option value="">None</option>
                            {modFields.map((f: any) => (
                              <option key={f.id} value={f.id}>
                                {f.label || f.name || f.id}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. GENERAL SEARCH SETTINGS INSPECTOR */}
        {selection.type === 'settings' && (
          <div className="space-y-5">
            {/* Overview */}
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 block mb-1">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => onCategoryChange(e.target.value)}
                  placeholder="e.g. Operations, Support, Finance"
                  className="w-full px-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 block mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => onDescriptionChange(e.target.value)}
                  placeholder="Describe what team members can find with this search..."
                  className="w-full px-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </div>

            {/* Data Source & Query Studio Bridge (always accessible right from Search Settings) */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Database size={13} className="text-indigo-500" />
                  <span>Data Source & Query Studio</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelect({ type: 'source' })}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Configure
                </button>
              </div>
              {!sourceQueryId && (
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => onEntityTargetChange('records')}
                    className={cn(
                      'py-1 rounded-md cursor-pointer',
                      entityTarget === 'records'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-2xs'
                        : 'text-zinc-500'
                    )}
                  >
                    All Records
                  </button>
                  <button
                    type="button"
                    onClick={() => onEntityTargetChange('files')}
                    className={cn(
                      'py-1 rounded-md cursor-pointer',
                      entityTarget === 'files'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-2xs'
                        : 'text-zinc-500'
                    )}
                  >
                    With Files
                  </button>
                </div>
              )}
              {onOpenInQueryBuilder && (
                <button
                  type="button"
                  onClick={onOpenInQueryBuilder}
                  className="w-full py-1.5 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Database size={12} />
                  <span>Edit Underlying Query in Query Studio</span>
                  <ExternalLink size={11} />
                </button>
              )}
            </div>

            {/* Access & Roles */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Shield size={13} className="text-indigo-500" />
                  <span>Access & Roles</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onAllowedRoleIdsChange(
                      allowedRoleIds.length === 0 ? [availableRoles[0]?.id || 'Admin'] : []
                    )
                  }
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {allowedRoleIds.length === 0 ? 'Restrict by Role' : 'Allow Everyone'}
                </button>
              </div>
              {allowedRoleIds.length === 0 ? (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <Globe size={12} />
                  <span>Visible to all workspace members</span>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {availableRoles.map((role) => {
                    const active = allowedRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() =>
                          onAllowedRoleIdsChange(
                            active
                              ? allowedRoleIds.filter((r) => r !== role.id)
                              : [...allowedRoleIds, role.id]
                          )
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors',
                          active
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-300'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                        )}
                      >
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Behavior & Display */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Behavior & Features
              </div>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-zinc-600 dark:text-zinc-400">Open record as</span>
                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg text-[11px] font-medium">
                  {(
                    [
                      { id: 'modal', label: 'Modal' },
                      { id: 'page', label: 'Full Page' },
                      { id: 'split', label: 'Split' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onRecordOpenModeChange(opt.id)}
                      className={cn(
                        'px-2 py-1 rounded-md transition-colors cursor-pointer',
                        recordOpenMode === opt.id
                          ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-zinc-600 dark:text-zinc-400">Row spacing</span>
                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg text-[11px] font-medium">
                  {(
                    [
                      { id: 'compact', label: 'Compact' },
                      { id: 'default', label: 'Standard' },
                      { id: 'spacious', label: 'Spacious' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onDensityChange(opt.id)}
                      className={cn(
                        'px-2 py-1 rounded-md transition-colors cursor-pointer',
                        density === opt.id
                          ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-zinc-600 dark:text-zinc-400">Results per page</span>
                <select
                  value={pageSize}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  className="px-2 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <ToggleRow
                title="Allow CSV Export"
                checked={allowExport}
                onChange={onAllowExportChange}
              />
              <ToggleRow
                title="Personal & Team Presets"
                checked={allowPersonalPresets}
                onChange={onAllowPersonalPresetsChange}
              />
              <ToggleRow
                title="Instant Search"
                checked={enableInstantSearch}
                onChange={onEnableInstantSearchChange}
              />
              <ToggleRow
                title="Sticky Footer (Scroll Inside Table)"
                subtitle="Pin pagination to the bottom and scroll records inside the table"
                checked={stickyFooter}
                onChange={onStickyFooterChange}
              />
            </div>

            {/* Synonyms & Ranking */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Synonyms & Relevance
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newSynonymInput}
                  onChange={(e) => setNewSynonymInput(e.target.value)}
                  placeholder="PO, Purchase Order"
                  className="flex-1 px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const terms = newSynonymInput
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean);
                    if (terms.length < 2) {
                      toast.info('Enter at least 2 comma-separated terms');
                      return;
                    }
                    onAddSynonymGroup(terms);
                    setNewSynonymInput('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-xs font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
              {synonyms.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {synonyms.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-[11px] text-indigo-700 dark:text-indigo-300"
                    >
                      {s.terms.join(' = ')}
                      <button
                        type="button"
                        onClick={() => onRemoveSynonymGroup(s.id)}
                        className="hover:text-rose-500 cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-1.5">
                <select
                  value={newRankField}
                  onChange={(e) => setNewRankField(e.target.value)}
                  className="flex-1 px-2 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                >
                  <option value="title">Record Title</option>
                  <option value="name">Name</option>
                  {availableCustomFields.map((f, i) => (
                    <option key={`rk_${f.id}_${i}`} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newRankWeight}
                  onChange={(e) => setNewRankWeight(Number(e.target.value))}
                  className="px-2 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none"
                >
                  <option value={2}>2×</option>
                  <option value={3}>3×</option>
                  <option value={5}>5×</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const matched = availableCustomFields.find((f) => f.id === newRankField);
                    onAddRankingRule(
                      newRankField,
                      matched?.label || (newRankField === 'title' ? 'Record Title' : newRankField),
                      newRankWeight
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-xs font-medium cursor-pointer"
                >
                  Boost
                </button>
              </div>
              {rankingRules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  <span>
                    {r.label || r.fieldKey}{' '}
                    <strong className="text-amber-600">{r.weight}×</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveRankingRule(r.id)}
                    className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>

            {/* Collapsible Advanced SQL */}
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowSql((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Code size={13} />
                  <span>Advanced: Generated SQL</span>
                </span>
                {showSql ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              {showSql && (
                <pre className="mt-2 p-3 bg-zinc-950 text-emerald-400 font-mono text-[10px] rounded-xl overflow-x-auto leading-relaxed border border-zinc-800">
                  {generatedSql || '-- Compiling query...'}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
