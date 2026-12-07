import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Database,
  Layers,
  Filter,
  Plus,
  Trash2,
  BarChart3,
  ArrowUpDown,
  Columns as ColumnsIcon,
  Code,
  Check,
  Search,
  ChevronDown,
  Users,
  X,
  Link2,
} from 'lucide-react';
import {
  VisualQueryConfig,
  VisualQueryFilter,
  VisualQueryAggregation,
  VisualQueryJoin,
} from '../../../types/queryBuilder';
import { compileVisualQueryToSql } from '../../../utils/visualQueryCompiler';
import { cn } from '../../../lib/utils';

const PEOPLE_ORG_TABLES = new Set(['parties', 'persons', 'organizations', 'party_relationships']);

interface SchemaTable {
  name: string;
  displayName?: string;
  columns: Array<{
    name: string;
    type: string;
    label?: string;
    foreignKey?: { targetTable: string; targetColumn: string };
  }>;
  foreignKeys?: Record<string, { targetTable: string; targetColumn: string }>;
}

interface VisualQueryBuilderProps {
  config: VisualQueryConfig;
  onChange: (next: VisualQueryConfig, compiledSql: string) => void;
  customModules: SchemaTable[];
  physicalTables: SchemaTable[];
  onSwitchToSql: () => void;
}

const OPERATORS: Array<{ value: VisualQueryFilter['operator']; label: string }> = [
  { value: '=', label: 'equals' },
  { value: '!=', label: 'does not equal' },
  { value: 'ILIKE', label: 'contains' },
  { value: '>', label: 'greater than' },
  { value: '>=', label: 'at least' },
  { value: '<', label: 'less than' },
  { value: '<=', label: 'at most' },
  { value: 'IN', label: 'is one of (comma list)' },
  { value: 'IS NULL', label: 'is empty' },
  { value: 'IS NOT NULL', label: 'is not empty' },
];

/** Reusable Searchable Source Combobox (Modules, People & Organisations, Platform Tables) */
const SearchableSourcePicker: React.FC<{
  sourceType: 'module' | 'table';
  sourceName: string;
  customModules: SchemaTable[];
  physicalTables: SchemaTable[];
  onSelect: (sourceType: 'module' | 'table', sourceName: string) => void;
  compact?: boolean;
}> = ({ sourceType, sourceName, customModules, physicalTables, onSelect, compact = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isOpen]);

  const activeSource = useMemo(() => {
    if (sourceType === 'module') {
      return customModules.find((m) => m.name === sourceName || m.displayName === sourceName);
    }
    return physicalTables.find((t) => t.name === sourceName);
  }, [sourceType, sourceName, customModules, physicalTables]);

  const { filteredModules, filteredPeople, filteredPlatform } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (item: SchemaTable) =>
      !q || item.name.toLowerCase().includes(q) || (item.displayName && item.displayName.toLowerCase().includes(q));
    return {
      filteredModules: customModules.filter(match),
      filteredPeople: physicalTables.filter((t) => PEOPLE_ORG_TABLES.has(t.name) && match(t)),
      filteredPlatform: physicalTables.filter((t) => !PEOPLE_ORG_TABLES.has(t.name) && match(t)),
    };
  }, [customModules, physicalTables, query]);

  const totalMatches = filteredModules.length + filteredPeople.length + filteredPlatform.length;

  return (
    <div className="relative flex-1 min-w-[200px]" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setIsOpen((v) => !v);
          setQuery('');
        }}
        className={cn(
          'w-full px-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 flex items-center justify-between gap-2 text-xs text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer',
          compact ? 'h-8 rounded-lg bg-white dark:bg-zinc-900' : 'h-10'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {sourceType === 'module' ? (
            <Layers size={13} className="text-purple-600 dark:text-purple-400 shrink-0" />
          ) : PEOPLE_ORG_TABLES.has(sourceName) ? (
            <Users size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Database size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
          )}
          <span className="font-medium truncate">
            {activeSource?.displayName || sourceName || 'Select data source...'}
          </span>
          {!compact && (
            <span className="px-1.5 py-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-400 shrink-0">
              {sourceType === 'module' ? 'Module' : 'Table'}
            </span>
          )}
          {activeSource && !compact && (
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0">
              · {activeSource.columns.length} fields
            </span>
          )}
        </div>
        <ChevronDown
          size={13}
          className={cn('text-zinc-400 transition-transform shrink-0', isOpen && 'rotate-180')}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 min-w-[260px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl z-40 overflow-hidden">
          <div className="p-2 border-b border-zinc-200 dark:border-zinc-800">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search modules or tables..."
                autoFocus
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-2">
            {totalMatches === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">No data sources match &ldquo;{query}&rdquo;</p>
            ) : (
              <>
                {filteredModules.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Modules ({filteredModules.length})
                    </div>
                    {filteredModules.map((m) => {
                      const isSelected = sourceType === 'module' && sourceName === m.name;
                      return (
                        <button
                          key={`mod-${m.name}`}
                          type="button"
                          onClick={() => {
                            onSelect('module', m.name);
                            setIsOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium'
                              : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          )}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Layers size={13} className="text-purple-500 shrink-0" />
                            <span className="truncate">{m.displayName || m.name}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 shrink-0 text-[10px] text-zinc-400">
                            <span>{m.columns.length} fields</span>
                            {isSelected && <Check size={12} className="text-indigo-600 dark:text-indigo-400" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredPeople.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      People &amp; Organisations ({filteredPeople.length})
                    </div>
                    {filteredPeople.map((t) => {
                      const isSelected = sourceType === 'table' && sourceName === t.name;
                      return (
                        <button
                          key={`ppl-${t.name}`}
                          type="button"
                          onClick={() => {
                            onSelect('table', t.name);
                            setIsOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium'
                              : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          )}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0 font-mono">
                            <Users size={13} className="text-emerald-500 shrink-0" />
                            <span className="truncate">{t.name}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 shrink-0 text-[10px] text-zinc-400">
                            <span>{t.columns.length} cols</span>
                            {isSelected && <Check size={12} className="text-indigo-600 dark:text-indigo-400" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredPlatform.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Platform Tables ({filteredPlatform.length})
                    </div>
                    {filteredPlatform.map((t) => {
                      const isSelected = sourceType === 'table' && sourceName === t.name;
                      return (
                        <button
                          key={`tbl-${t.name}`}
                          type="button"
                          onClick={() => {
                            onSelect('table', t.name);
                            setIsOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium'
                              : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          )}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0 font-mono">
                            <Database size={13} className="text-indigo-500 shrink-0" />
                            <span className="truncate">{t.name}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 shrink-0 text-[10px] text-zinc-400">
                            <span>{t.columns.length} cols</span>
                            {isSelected && <Check size={12} className="text-indigo-600 dark:text-indigo-400" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const VisualQueryBuilder: React.FC<VisualQueryBuilderProps> = ({
  config,
  onChange,
  customModules,
  physicalTables,
  onSwitchToSql,
}) => {
  const findSource = (sourceType: 'module' | 'table', sourceName: string) =>
    sourceType === 'module'
      ? customModules.find((m) => m.name === sourceName || m.displayName === sourceName)
      : physicalTables.find((t) => t.name === sourceName);

  const activeSource = useMemo(
    () => findSource(config.sourceType, config.sourceName),
    [config.sourceType, config.sourceName, customModules, physicalTables]
  );

  const joins = config.joins || [];
  const availableColumns = activeSource?.columns || [];
  const compiledSql = useMemo(() => compileVisualQueryToSql(config), [config]);

  // Combined field list (primary + joined) for Filters, Group By, Aggregations, and Sort
  const allSelectableFields = useMemo(() => {
    const list: Array<{ value: string; label: string; group: string }> = availableColumns.map((c) => ({
      value: c.name,
      label: c.label || c.name,
      group: activeSource?.displayName || config.sourceName,
    }));
    joins.forEach((j, idx) => {
      const target = findSource(j.sourceType, j.sourceName);
      const alias = `t${idx + 1}`;
      (target?.columns || []).forEach((c) => {
        list.push({
          value: `${alias}.${c.name}`,
          label: `${target?.displayName || j.sourceName} · ${c.label || c.name}`,
          group: target?.displayName || j.sourceName,
        });
      });
    });
    return list;
  }, [availableColumns, activeSource, config.sourceName, joins, customModules, physicalTables]);

  const update = (patch: Partial<VisualQueryConfig>) => {
    const next: VisualQueryConfig = { ...config, ...patch };
    onChange(next, compileVisualQueryToSql(next));
  };

  // Auto-detect likely join keys between primary source and target source
  const guessJoinKeys = (target: SchemaTable | undefined): { leftField: string; rightField: string } => {
    if (!target) return { leftField: availableColumns[0]?.name || 'id', rightField: 'id' };
    // 1. Check explicit foreign keys on primary source
    const fkCol = availableColumns.find(
      (c) => c.foreignKey && c.foreignKey.targetTable.toLowerCase() === target.name.toLowerCase()
    );
    if (fkCol?.foreignKey) {
      return { leftField: fkCol.name, rightField: fkCol.foreignKey.targetColumn || 'id' };
    }
    // 2. Check reverse foreign keys on target source
    const revFk = target.columns.find(
      (c) => c.foreignKey && c.foreignKey.targetTable.toLowerCase() === config.sourceName.toLowerCase()
    );
    if (revFk?.foreignKey) {
      return { leftField: revFk.foreignKey.targetColumn || 'id', rightField: revFk.name };
    }
    // 3. Heuristic: singular target name + _id on primary (e.g. modules -> module_id)
    const singular = target.name.toLowerCase().replace(/s$/, '');
    const guessLeft = availableColumns.find((c) => c.name.toLowerCase() === `${singular}_id`);
    if (guessLeft) return { leftField: guessLeft.name, rightField: 'id' };

    // 4. Heuristic: singular primary name + _id on target (e.g. parties -> party_id)
    const primSingular = config.sourceName.toLowerCase().replace(/ies$/, 'y').replace(/s$/, '');
    const guessRight = target.columns.find((c) => c.name.toLowerCase() === `${primSingular}_id`);
    if (guessRight) return { leftField: 'id', rightField: guessRight.name };

    return {
      leftField: availableColumns[0]?.name || 'id',
      rightField: target.columns[0]?.name || 'id',
    };
  };

  const handlePrimarySourceSelect = (sourceType: 'module' | 'table', sourceName: string) => {
    const nextSource = findSource(sourceType, sourceName);
    const defaultCols = (nextSource?.columns || []).slice(0, 6).map((c) => c.name);
    update({
      sourceType,
      sourceName,
      joins: [],
      selectedFields: defaultCols,
      filters: [],
      groupBy: [],
      aggregations: [],
      orderByField: defaultCols.includes('created_at') ? 'created_at' : defaultCols[0] || '',
      orderByDirection: 'DESC',
    });
  };

  const handleAddJoin = () => {
    const defaultTarget =
      physicalTables.find((t) => t.name === 'modules' && t.name !== config.sourceName) ||
      physicalTables.find((t) => t.name !== config.sourceName) ||
      customModules[0];
    if (!defaultTarget) return;
    const targetType: 'module' | 'table' = customModules.some((m) => m.name === defaultTarget.name)
      ? 'module'
      : 'table';
    const { leftField, rightField } = guessJoinKeys(defaultTarget);
    const defaultSelected = defaultTarget.columns
      .filter((c) => c.name !== 'id' && c.name !== 'tenant_id')
      .slice(0, 2)
      .map((c) => c.name);

    const newJoin: VisualQueryJoin = {
      id: `join_${Date.now()}`,
      joinType: 'LEFT JOIN',
      sourceType: targetType,
      sourceName: defaultTarget.name,
      leftField,
      rightField,
      selectedFields: defaultSelected,
    };
    update({ joins: [...joins, newJoin] });
  };

  const updateJoin = (id: string, patch: Partial<VisualQueryJoin>) => {
    update({
      joins: joins.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    });
  };

  const handleJoinSourceSelect = (joinId: string, sourceType: 'module' | 'table', sourceName: string) => {
    const target = findSource(sourceType, sourceName);
    const { leftField, rightField } = guessJoinKeys(target);
    const defaultSelected = (target?.columns || [])
      .filter((c) => c.name !== 'id' && c.name !== 'tenant_id')
      .slice(0, 2)
      .map((c) => c.name);
    updateJoin(joinId, { sourceType, sourceName, leftField, rightField, selectedFields: defaultSelected });
  };

  const toggleJoinField = (joinId: string, colName: string) => {
    const targetJoin = joins.find((j) => j.id === joinId);
    if (!targetJoin) return;
    const current = targetJoin.selectedFields || [];
    const next = current.includes(colName) ? current.filter((c) => c !== colName) : [...current, colName];
    updateJoin(joinId, { selectedFields: next });
  };

  const removeJoin = (id: string) => {
    update({ joins: joins.filter((j) => j.id !== id) });
  };

  const toggleField = (colName: string) => {
    const exists = config.selectedFields.includes(colName);
    const nextFields = exists
      ? config.selectedFields.filter((f) => f !== colName)
      : [...config.selectedFields, colName];
    update({ selectedFields: nextFields });
  };

  const addFilter = () => {
    const firstCol = availableColumns[0]?.name || 'status';
    const nextFilter: VisualQueryFilter = {
      id: `flt_${Date.now()}`,
      field: firstCol,
      operator: '=',
      value: '',
      useParameter: false,
      parameterName: firstCol,
    };
    update({ filters: [...config.filters, nextFilter] });
  };

  const updateFilter = (id: string, patch: Partial<VisualQueryFilter>) => {
    update({ filters: config.filters.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  };

  const removeFilter = (id: string) => {
    update({ filters: config.filters.filter((f) => f.id !== id) });
  };

  const addAggregation = () => {
    const nextAgg: VisualQueryAggregation = {
      id: `agg_${Date.now()}`,
      func: 'COUNT',
      field: '*',
      alias: 'total_count',
    };
    update({ aggregations: [...config.aggregations, nextAgg] });
  };

  const updateAggregation = (id: string, patch: Partial<VisualQueryAggregation>) => {
    update({ aggregations: config.aggregations.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  };

  const removeAggregation = (id: string) => {
    update({ aggregations: config.aggregations.filter((a) => a.id !== id) });
  };

  const toggleGroupBy = (colName: string) => {
    const exists = config.groupBy.includes(colName);
    update({
      groupBy: exists ? config.groupBy.filter((g) => g !== colName) : [...config.groupBy, colName],
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-zinc-50/70 dark:bg-zinc-950">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* 1. Data Sources & Joins Card */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Database size={14} />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">1. Data Sources</h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Start with a primary Module or Table, and optionally join additional sources
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddJoin}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-xs font-medium transition-colors cursor-pointer"
              >
                <Link2 size={12} />
                <span>Join Source</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToSql}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Code size={12} />
                <span>Edit as SQL</span>
              </button>
            </div>
          </div>

          {/* Primary Source */}
          <SearchableSourcePicker
            sourceType={config.sourceType}
            sourceName={config.sourceName}
            customModules={customModules}
            physicalTables={physicalTables}
            onSelect={handlePrimarySourceSelect}
          />

          {/* Joined Sources */}
          {joins.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {joins.map((j, idx) => {
                const targetSource = findSource(j.sourceType, j.sourceName);
                const targetCols = targetSource?.columns || [];
                const selectedJoinCols = j.selectedFields || [];

                return (
                  <div
                    key={j.id}
                    className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        <Link2 size={12} />
                        <span>Join #{idx + 1}</span>
                      </span>

                      <select
                        value={j.joinType}
                        onChange={(e) => updateJoin(j.id, { joinType: e.target.value as VisualQueryJoin['joinType'] })}
                        className="h-8 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="LEFT JOIN">Left Join (keep all primary)</option>
                        <option value="INNER JOIN">Inner Join (matching only)</option>
                        <option value="RIGHT JOIN">Right Join</option>
                      </select>

                      <SearchableSourcePicker
                        compact
                        sourceType={j.sourceType}
                        sourceName={j.sourceName}
                        customModules={customModules}
                        physicalTables={physicalTables}
                        onSelect={(st, sn) => handleJoinSourceSelect(j.id, st, sn)}
                      />

                      <button
                        type="button"
                        onClick={() => removeJoin(j.id)}
                        className="p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer ml-auto"
                        title="Remove join"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    {/* Match On Condition */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[11px] font-medium text-zinc-500">Match where</span>
                      <select
                        value={j.leftField}
                        onChange={(e) => updateJoin(j.id, { leftField: e.target.value })}
                        className="h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono"
                      >
                        {availableColumns.map((c) => (
                          <option key={c.name} value={c.name}>
                            {config.sourceName}.{c.name}
                          </option>
                        ))}
                      </select>
                      <span className="font-mono font-bold text-zinc-400">=</span>
                      <select
                        value={j.rightField}
                        onChange={(e) => updateJoin(j.id, { rightField: e.target.value })}
                        className="h-7 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono"
                      >
                        {targetCols.map((c) => (
                          <option key={c.name} value={c.name}>
                            {j.sourceName}.{c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Joined Columns to Include */}
                    {config.aggregations.length === 0 && targetCols.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Include fields from {targetSource?.displayName || j.sourceName} ({selectedJoinCols.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {targetCols.map((col) => {
                            const isSel = selectedJoinCols.includes(col.name);
                            return (
                              <button
                                key={col.name}
                                type="button"
                                onClick={() => toggleJoinField(j.id, col.name)}
                                className={cn(
                                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer',
                                  isSel
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-medium'
                                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300'
                                )}
                              >
                                {isSel && <Check size={10} />}
                                <span>{col.label || col.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Primary Fields Selection Card */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <ColumnsIcon size={14} />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  2. {config.aggregations.length > 0 ? 'Group By Fields' : `Fields from ${activeSource?.displayName || config.sourceName}`}
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {config.aggregations.length > 0
                    ? 'Choose fields to group your summary metrics by'
                    : `Select the columns to return (${config.selectedFields.length} selected)`}
                </p>
              </div>
            </div>
            {config.aggregations.length === 0 && availableColumns.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  update({
                    selectedFields:
                      config.selectedFields.length === availableColumns.length
                        ? []
                        : availableColumns.map((c) => c.name),
                  })
                }
                className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {config.selectedFields.length === availableColumns.length ? 'Clear all' : 'Select all'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(config.aggregations.length > 0 ? allSelectableFields : availableColumns.map((c) => ({ value: c.name, label: c.label || c.name, type: c.type }))).map(
              (col: any) => {
                const isSelected =
                  config.aggregations.length > 0
                    ? config.groupBy.includes(col.value)
                    : config.selectedFields.includes(col.value);
                return (
                  <button
                    key={col.value}
                    type="button"
                    onClick={() =>
                      config.aggregations.length > 0 ? toggleGroupBy(col.value) : toggleField(col.value)
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all cursor-pointer',
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 font-medium'
                        : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                    )}
                  >
                    {isSelected && <Check size={11} />}
                    <span>{col.label}</span>
                    {col.type && <span className="text-[10px] opacity-60 font-mono">{col.type}</span>}
                  </button>
                );
              }
            )}
          </div>
        </section>

        {/* 3. Filters Card */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Filter size={14} />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">3. Filters</h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Narrow down records with static values or dynamic parameters
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {config.filters.length > 1 && (
                <select
                  value={config.filterConjunction}
                  onChange={(e) => update({ filterConjunction: e.target.value as 'AND' | 'OR' })}
                  className="h-7 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300"
                >
                  <option value="AND">Match ALL (AND)</option>
                  <option value="OR">Match ANY (OR)</option>
                </select>
              )}
              <button
                type="button"
                onClick={addFilter}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-xs font-medium cursor-pointer"
              >
                <Plus size={12} />
                <span>Add Filter</span>
              </button>
            </div>
          </div>

          {config.filters.length === 0 ? (
            <p className="text-xs text-zinc-400 dark:text-zinc-500 py-2">
              No filters applied — returning all records up to the row limit.
            </p>
          ) : (
            <div className="space-y-2">
              {config.filters.map((flt) => (
                <div
                  key={flt.id}
                  className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  <select
                    value={flt.field}
                    onChange={(e) => updateFilter(flt.id, { field: e.target.value })}
                    className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {allSelectableFields.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={flt.operator}
                    onChange={(e) => updateFilter(flt.id, { operator: e.target.value as any })}
                    className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {flt.operator !== 'IS NULL' && flt.operator !== 'IS NOT NULL' && (
                    <>
                      <label className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(flt.useParameter)}
                          onChange={(e) =>
                            updateFilter(flt.id, {
                              useParameter: e.target.checked,
                              parameterName: flt.parameterName || flt.field.replace(/\./g, '_'),
                            })
                          }
                          className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600"
                        />
                        <span>Param</span>
                      </label>

                      {flt.useParameter ? (
                        <div className="flex items-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 h-8">
                          <span className="text-indigo-600 dark:text-indigo-400 font-mono text-xs font-bold">:</span>
                          <input
                            type="text"
                            value={flt.parameterName || ''}
                            onChange={(e) =>
                              updateFilter(flt.id, {
                                parameterName: e.target.value.replace(/[^a-zA-Z0-9_]/g, ''),
                              })
                            }
                            placeholder="param_name"
                            className="bg-transparent text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none w-28"
                          />
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={flt.value || ''}
                          onChange={(e) => updateFilter(flt.id, { value: e.target.value })}
                          placeholder="Value..."
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 flex-1 min-w-[140px]"
                        />
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFilter(flt.id)}
                    className="ml-auto p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                    title="Remove filter"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Summarize & Sort Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <BarChart3 size={14} />
                </div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">4. Summarize (Optional)</h3>
              </div>
              <button
                type="button"
                onClick={addAggregation}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-[11px] font-medium cursor-pointer"
              >
                <Plus size={11} />
                <span>Add Metric</span>
              </button>
            </div>

            {config.aggregations.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                Add COUNT, SUM, or AVG metrics to group and summarize results.
              </p>
            ) : (
              <div className="space-y-2">
                {config.aggregations.map((agg) => (
                  <div key={agg.id} className="flex items-center gap-1.5">
                    <select
                      value={agg.func}
                      onChange={(e) => updateAggregation(agg.id, { func: e.target.value as any })}
                      className="h-8 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                    >
                      <option value="COUNT">COUNT</option>
                      <option value="SUM">SUM</option>
                      <option value="AVG">AVG</option>
                      <option value="MIN">MIN</option>
                      <option value="MAX">MAX</option>
                    </select>
                    <select
                      value={agg.field}
                      onChange={(e) => updateAggregation(agg.id, { field: e.target.value })}
                      className="h-8 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs flex-1 min-w-0"
                    >
                      <option value="*">All rows (*)</option>
                      {allSelectableFields.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={agg.alias || ''}
                      onChange={(e) => updateAggregation(agg.id, { alias: e.target.value })}
                      placeholder="alias"
                      className="h-8 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs font-mono w-24"
                    />
                    <button
                      type="button"
                      onClick={() => removeAggregation(agg.id)}
                      className="p-1.5 text-zinc-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <ArrowUpDown size={14} />
              </div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">5. Sort &amp; Row Limit</h3>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={config.orderByField || ''}
                onChange={(e) => update({ orderByField: e.target.value })}
                className="h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="">No sorting</option>
                {allSelectableFields.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                value={config.orderByDirection || 'DESC'}
                onChange={(e) => update({ orderByDirection: e.target.value as 'ASC' | 'DESC' })}
                className="h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs"
              >
                <option value="DESC">Newest / Highest first</option>
                <option value="ASC">Oldest / Lowest first</option>
              </select>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Maximum rows to return</span>
              <input
                type="number"
                min={1}
                max={1000}
                value={config.limit || 100}
                onChange={(e) => update({ limit: Number(e.target.value) || 100 })}
                className="w-24 h-8 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs font-mono text-right"
              />
            </div>
          </section>
        </div>

        {/* Live Compiled SQL Preview */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Layers size={12} className="text-indigo-500" />
              Generated SQL Preview (Read-Only)
            </span>
            <button
              type="button"
              onClick={onSwitchToSql}
              className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Customize in SQL Editor →
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto leading-relaxed">
            {compiledSql}
          </pre>
        </section>
      </div>
    </div>
  );
};

export default VisualQueryBuilder;
