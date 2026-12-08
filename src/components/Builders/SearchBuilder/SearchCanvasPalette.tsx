import React, { useState } from 'react';
import {
  Search,
  Layers,
  Sliders,
  Columns,
  Database,
  Plus,
  Check,
  GripVertical,
  ChevronDown,
  ChevronRight,
  X,
  Globe,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { QueryColumnConfig } from '../../../types/queryBuilder';
import { SearchParameterExposed, SearchScopeType } from '../../../types/searchBuilder';

export interface PaletteFieldItem {
  id: string;
  label: string;
  moduleId: string;
  moduleName: string;
  type?: string;
  options?: Array<{ label: string; value: string }>;
}

export interface SavedQueryOption {
  id: string;
  name: string;
  description?: string;
  category?: string;
  columnsConfig?: any[];
  parameters?: any[];
}

export interface SearchCanvasPaletteProps {
  // Data Sources
  scopeType: SearchScopeType;
  onScopeTypeChange: (next: SearchScopeType) => void;
  sourceQueryId: string;
  onSelectSourceQuery: (query: SavedQueryOption | null) => void;
  savedQueries: SavedQueryOption[];
  customModules: Array<{ id: string; name: string; category?: string }>;
  targetModuleIds: string[];
  onToggleModule: (moduleId: string) => void;

  // Filters
  exposedControls: SearchParameterExposed[];
  availableCustomFields: PaletteFieldItem[];
  onAddStandardControl: (type: 'assignee' | 'party' | 'status' | 'date_preset' | 'query') => void;
  onAddCustomControl: (field: PaletteFieldItem) => void;

  // Columns
  systemColumns: QueryColumnConfig[];
  columnsConfig: QueryColumnConfig[];
  onAddSystemColumn: (col: QueryColumnConfig) => void;
  onAddCustomColumn: (field: PaletteFieldItem) => void;
}

export const SearchCanvasPalette: React.FC<SearchCanvasPaletteProps> = ({
  scopeType,
  onScopeTypeChange,
  sourceQueryId,
  onSelectSourceQuery,
  savedQueries,
  customModules,
  targetModuleIds,
  onToggleModule,
  exposedControls,
  availableCustomFields,
  onAddStandardControl,
  onAddCustomControl,
  systemColumns,
  columnsConfig,
  onAddSystemColumn,
  onAddCustomColumn,
}) => {
  const [query, setQuery] = useState('');
  const [openSections, setOpenSections] = useState({
    sources: true,
    filters: true,
    columns: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const q = query.trim().toLowerCase();

  const filteredModules = q
    ? customModules.filter((m) => m.name.toLowerCase().includes(q))
    : customModules;

  const filteredSavedQueries = q
    ? savedQueries.filter((sq) => sq.name.toLowerCase().includes(q))
    : savedQueries;

  const standardFilters = [
    {
      type: 'assignee' as const,
      label: 'Assigned To',
      isAdded: exposedControls.some((c) => c.parameterName === 'assigneeId' || c.controlType === 'user'),
    },
    {
      type: 'party' as const,
      label: 'People & Organisations',
      isAdded: exposedControls.some((c) => c.parameterName === 'partyId' || c.controlType === 'party'),
    },
    {
      type: 'status' as const,
      label: 'Status',
      isAdded: exposedControls.some((c) => c.parameterName === 'status' || c.controlType === 'status'),
    },
    {
      type: 'date_preset' as const,
      label: 'Date Range',
      isAdded: exposedControls.some(
        (c) => c.parameterName === 'datePreset' || c.controlType === 'date_preset'
      ),
    },
    {
      type: 'query' as const,
      label: 'Keyword',
      isAdded: exposedControls.some((c) => c.parameterName === 'query'),
    },
  ].filter((f) => !q || f.label.toLowerCase().includes(q));

  const filteredFields = q
    ? availableCustomFields.filter(
        (f) =>
          f.label.toLowerCase().includes(q) ||
          f.moduleName.toLowerCase().includes(q) ||
          (f.type || '').toLowerCase().includes(q)
      )
    : availableCustomFields;

  const filteredSysCols = q
    ? systemColumns.filter((c) => c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    : systemColumns;

  return (
    <aside className="relative z-20 w-[272px] shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col h-full overflow-hidden select-none">
      {/* Unified Palette Search */}
      <div className="p-3 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find modules, filters, columns..."
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-zinc-100 dark:divide-zinc-800/80">
        {/* SECTION 1: DATA SOURCES */}
        <div className="p-3 space-y-2.5">
          <button
            type="button"
            onClick={() => toggleSection('sources')}
            className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Layers size={12} className="text-indigo-500" />
              <span>1. Data Sources</span>
            </span>
            {openSections.sources ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {openSections.sources && (
            <div className="space-y-2 pt-0.5">
              {/* Mode Toggle: Modules vs Saved Query */}
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => onSelectSourceQuery(null)}
                  className={cn(
                    'py-1 rounded-md transition-colors cursor-pointer',
                    !sourceQueryId
                      ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  )}
                >
                  Modules
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!sourceQueryId && savedQueries.length > 0) {
                      onSelectSourceQuery(savedQueries[0]);
                    }
                  }}
                  disabled={savedQueries.length === 0}
                  title={
                    savedQueries.length === 0
                      ? 'Create a Saved Query in Query Studio first'
                      : 'Use a Saved Query from Query Studio'
                  }
                  className={cn(
                    'py-1 rounded-md transition-colors cursor-pointer disabled:opacity-40',
                    sourceQueryId
                      ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  )}
                >
                  Saved Query
                </button>
              </div>

              {!sourceQueryId ? (
                <div className="space-y-1">
                  {/* All Modules shortcut */}
                  <button
                    type="button"
                    onClick={() =>
                      onScopeTypeChange(scopeType === 'PLATFORM' ? 'MULTI_MODULE' : 'PLATFORM')
                    }
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer',
                      scopeType === 'PLATFORM'
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-medium'
                        : 'bg-zinc-50/70 dark:bg-zinc-950/40 border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300'
                    )}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Globe size={12} className="shrink-0" />
                      <span>All Workspace Modules</span>
                    </span>
                    {scopeType === 'PLATFORM' && <Check size={12} className="shrink-0" />}
                  </button>

                  {/* Individual Modules */}
                  {scopeType !== 'PLATFORM' && (
                    <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar pr-0.5">
                      {filteredModules.map((mod) => {
                        const isSelected = targetModuleIds.includes(mod.id);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => onToggleModule(mod.id)}
                            className={cn(
                              'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-medium'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            )}
                          >
                            <span className="truncate">{mod.name}</span>
                            {isSelected && <Check size={12} className="shrink-0 text-indigo-600" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                  <p className="text-[11px] text-zinc-400 px-1">
                    Powered by Query Studio datasets:
                  </p>
                  {filteredSavedQueries.map((sq) => {
                    const isSelected = sourceQueryId === sq.id;
                    return (
                      <button
                        key={sq.id}
                        type="button"
                        onClick={() => onSelectSourceQuery(sq)}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs text-left transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-medium'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                        )}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Database size={12} className="shrink-0 text-indigo-500" />
                          <span className="truncate">{sq.name}</span>
                        </span>
                        {isSelected && <Check size={12} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 2: DRAGGABLE FILTERS */}
        <div className="p-3 space-y-2">
          <button
            type="button"
            onClick={() => toggleSection('filters')}
            className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Sliders size={12} className="text-indigo-500" />
              <span>2. Filters</span>
            </span>
            {openSections.filters ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {openSections.filters && (
            <div className="space-y-1.5 pt-0.5">
              <p className="text-[11px] text-zinc-400">
                Drag onto the Filter Bar or click +
              </p>

              {/* Standard Filters */}
              {standardFilters.map((sf) => (
                <div
                  key={sf.type}
                  draggable={!sf.isAdded}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'application/aurora-search-item',
                      JSON.stringify({ kind: 'standard-filter', type: sf.type })
                    );
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className={cn(
                    'flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs transition-colors',
                    sf.isAdded
                      ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/60 dark:border-zinc-800/60 text-zinc-400'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 cursor-grab active:cursor-grabbing'
                  )}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <GripVertical size={12} className="text-zinc-300 dark:text-zinc-600 shrink-0" />
                    <span className="truncate font-medium text-zinc-700 dark:text-zinc-200">
                      {sf.label}
                    </span>
                  </span>
                  {sf.isAdded ? (
                    <Check size={12} className="text-emerald-500 shrink-0" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddStandardControl(sf.type)}
                      className="p-0.5 rounded text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                      title={`Add ${sf.label} filter`}
                    >
                      <Plus size={13} />
                    </button>
                  )}
                </div>
              ))}

              {/* Module Field Filters */}
              {filteredFields.length > 0 && (
                <div className="pt-1 space-y-1 max-h-44 overflow-y-auto custom-scrollbar pr-0.5">
                  <div className="text-[10px] font-medium text-zinc-400 uppercase px-1">
                    Module Fields
                  </div>
                  {filteredFields.map((field, i) => {
                    const isAdded = exposedControls.some(
                      (c) =>
                        c.fieldKey === field.id ||
                        c.parameterName === field.id.replace(/[^a-zA-Z0-9_]/g, '_')
                    );
                    return (
                      <div
                        key={`flt_${field.moduleId}_${field.id}_${i}`}
                        draggable={!isAdded}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/aurora-search-item',
                            JSON.stringify({ kind: 'custom-filter', field })
                          );
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className={cn(
                          'flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs transition-colors',
                          isAdded
                            ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/60 dark:border-zinc-800/60 text-zinc-400'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 cursor-grab active:cursor-grabbing'
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GripVertical size={12} className="text-zinc-300 dark:text-zinc-600 shrink-0" />
                          <div className="truncate">
                            <div className="font-medium text-zinc-700 dark:text-zinc-200 truncate">
                              {field.label}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {field.moduleName}
                            </div>
                          </div>
                        </div>
                        {isAdded ? (
                          <Check size={12} className="text-emerald-500 shrink-0" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddCustomControl(field)}
                            className="p-0.5 rounded text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer shrink-0"
                            title={`Add ${field.label} filter`}
                          >
                            <Plus size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 3: DRAGGABLE RESULT COLUMNS */}
        <div className="p-3 space-y-2">
          <button
            type="button"
            onClick={() => toggleSection('columns')}
            className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Columns size={12} className="text-indigo-500" />
              <span>3. Result Columns</span>
            </span>
            {openSections.columns ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {openSections.columns && (
            <div className="space-y-1.5 pt-0.5">
              <p className="text-[11px] text-zinc-400">
                Drag onto the Table Header or click +
              </p>

              {/* Standard Columns */}
              {filteredSysCols.map((col) => {
                const isAdded = columnsConfig.some((c) => c.name === col.name && c.visible !== false);
                return (
                  <div
                    key={`col_sys_${col.name}`}
                    draggable={!isAdded}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/aurora-search-item',
                        JSON.stringify({ kind: 'system-column', col })
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs transition-colors',
                      isAdded
                        ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/60 dark:border-zinc-800/60 text-zinc-400'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 cursor-grab active:cursor-grabbing'
                    )}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <GripVertical size={12} className="text-zinc-300 dark:text-zinc-600 shrink-0" />
                      <span className="truncate font-medium text-zinc-700 dark:text-zinc-200">
                        {col.label}
                      </span>
                    </span>
                    {isAdded ? (
                      <Check size={12} className="text-emerald-500 shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddSystemColumn(col)}
                        className="p-0.5 rounded text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer"
                        title={`Add ${col.label} column`}
                      >
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Module Field Columns */}
              {filteredFields.length > 0 && (
                <div className="pt-1 space-y-1 max-h-44 overflow-y-auto custom-scrollbar pr-0.5">
                  <div className="text-[10px] font-medium text-zinc-400 uppercase px-1">
                    Module Fields
                  </div>
                  {filteredFields.map((field, i) => {
                    const isAdded = columnsConfig.some(
                      (c) => c.name === field.id && c.visible !== false
                    );
                    return (
                      <div
                        key={`col_${field.moduleId}_${field.id}_${i}`}
                        draggable={!isAdded}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/aurora-search-item',
                            JSON.stringify({ kind: 'custom-column', field })
                          );
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className={cn(
                          'flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs transition-colors',
                          isAdded
                            ? 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200/60 dark:border-zinc-800/60 text-zinc-400'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 cursor-grab active:cursor-grabbing'
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GripVertical size={12} className="text-zinc-300 dark:text-zinc-600 shrink-0" />
                          <div className="truncate">
                            <div className="font-medium text-zinc-700 dark:text-zinc-200 truncate">
                              {field.label}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {field.moduleName}
                            </div>
                          </div>
                        </div>
                        {isAdded ? (
                          <Check size={12} className="text-emerald-500 shrink-0" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddCustomColumn(field)}
                            className="p-0.5 rounded text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 cursor-pointer shrink-0"
                            title={`Add ${field.label} column`}
                          >
                            <Plus size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
