import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Check, ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/utils';

interface SearchableEntityPickerProps {
  items: any[];
  modules: any[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  placeholder: string;
  globalGroupLabel: string;
  moduleGroupFallback: string;
  countSingular: string;
  countPlural: string;
  getCount?: (item: any) => number;
  getIsActive?: (item: any) => boolean;
}

const SearchableGroupedPicker: React.FC<SearchableEntityPickerProps> = ({
  items,
  modules,
  value,
  onChange,
  label,
  placeholder,
  globalGroupLabel,
  moduleGroupFallback,
  countSingular,
  countPlural,
  getCount,
  getIsActive,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'global' | 'module'>('all');
  const [activeOnly, setActiveOnly] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const moduleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of modules || []) {
      if (m?.id) map.set(m.id, m.name || m.id);
    }
    return map;
  }, [modules]);

  const selected = useMemo(
    () => (items || []).find((a: any) => a.id === value) || null,
    [items, value]
  );

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = (items || []).filter((item: any) => {
      const isAct = getIsActive ? getIsActive(item) : item.isActive !== false;
      if (activeOnly && !isAct) return false;
      const isGlobal = !item.moduleId;
      if (scopeFilter === 'global' && !isGlobal) return false;
      if (scopeFilter === 'module' && isGlobal) return false;
      if (!q) return true;
      const modName = (item.moduleName || (item.moduleId ? moduleNameMap.get(item.moduleId) : '') || 'Global').toLowerCase();
      return (
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.description || '').toLowerCase().includes(q) ||
        modName.includes(q)
      );
    });

    const groups = new Map<string, any[]>();
    for (const item of filtered) {
      const groupName = item.moduleId
        ? item.moduleName || moduleNameMap.get(item.moduleId) || moduleGroupFallback
        : globalGroupLabel;
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName)!.push(item);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => {
      if (a === globalGroupLabel) return -1;
      if (b === globalGroupLabel) return 1;
      return a.localeCompare(b);
    });
  }, [items, query, scopeFilter, activeOnly, moduleNameMap, globalGroupLabel, moduleGroupFallback, getIsActive]);

  const totalMatches = grouped.reduce((sum, [, list]) => sum + list.length, 0);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">{label}</label>
        <span className="text-[10px] text-zinc-400">{(items || []).length} available</span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'w-full min-h-[38px] px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer',
          open
            ? 'border-indigo-500 ring-2 ring-indigo-500/15 bg-white dark:bg-zinc-950'
            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700'
        )}
      >
        {selected ? (
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  (getIsActive ? getIsActive(selected) : selected.isActive !== false)
                    ? 'bg-emerald-500'
                    : 'bg-zinc-400'
                )}
              />
              <span className="text-xs font-medium text-zinc-900 dark:text-white truncate">{selected.name}</span>
            </div>
            <div className="text-[10px] text-zinc-500 truncate pl-3 mt-0.5">
              {selected.moduleId
                ? selected.moduleName || moduleNameMap.get(selected.moduleId) || 'Module'
                : 'Global'}
              {getCount
                ? ` · ${getCount(selected)} ${getCount(selected) === 1 ? countSingular : countPlural}`
                : ''}
            </div>
          </div>
        ) : (
          <span className="text-xs text-zinc-400">{placeholder}</span>
        )}
        <div className="flex items-center gap-1 shrink-0">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              title="Clear selection"
            >
              <X size={12} />
            </span>
          )}
          <ChevronDown size={14} className={cn('text-zinc-400 transition-transform', open && 'rotate-180')} />
        </div>
      </button>

      {open && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden z-40">
          <div className="p-2 border-b border-zinc-100 dark:border-zinc-800 space-y-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
              <input
                type="text"
                autoFocus
                placeholder="Search by name, module, or description..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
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

            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {(['all', 'global', 'module'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setScopeFilter(tab)}
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer',
                      scopeFilter === tab
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    )}
                  >
                    {tab === 'all' ? 'All' : tab === 'global' ? 'Global' : 'Module'}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1 text-[10px] text-zinc-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                  className="w-3 h-3 rounded text-indigo-600"
                />
                <span>Active only</span>
              </label>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {totalMatches === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-zinc-500">
                No matches for "{query || scopeFilter}".
              </div>
            ) : (
              grouped.map(([groupName, list]) => (
                <div key={groupName} className="py-1.5">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center justify-between">
                    <span className="truncate">{groupName}</span>
                    <span>{list.length}</span>
                  </div>
                  <div className="px-1.5 space-y-0.5">
                    {list.map((item: any) => {
                      const isSelected = item.id === value;
                      const cnt = getCount ? getCount(item) : 0;
                      const isAct = getIsActive ? getIsActive(item) : item.isActive !== false;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onChange(item.id);
                            setOpen(false);
                          }}
                          className={cn(
                            'w-full px-2.5 py-2 rounded-lg text-left flex items-start justify-between gap-2 transition-colors cursor-pointer',
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-500/15'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'w-1.5 h-1.5 rounded-full shrink-0',
                                  isAct ? 'bg-emerald-500' : 'bg-zinc-400'
                                )}
                              />
                              <span
                                className={cn(
                                  'text-xs font-medium truncate',
                                  isSelected
                                    ? 'text-indigo-700 dark:text-indigo-300'
                                    : 'text-zinc-900 dark:text-zinc-100'
                                )}
                              >
                                {item.name}
                              </span>
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate pl-3 mt-0.5">
                                {item.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                            {cnt > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-500 dark:text-zinc-400">
                                {cnt} {cnt === 1 ? countSingular : countPlural}
                              </span>
                            )}
                            {isSelected && <Check size={13} className="text-indigo-600 dark:text-indigo-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const SearchableAutomationPicker: React.FC<{
  automations: any[];
  modules: any[];
  value: string;
  onChange: (automationId: string) => void;
}> = ({ automations, modules, value, onChange }) => (
  <SearchableGroupedPicker
    items={automations}
    modules={modules}
    value={value}
    onChange={onChange}
    label="Select Automation"
    placeholder="Search and choose an automation..."
    globalGroupLabel="Global Automations"
    moduleGroupFallback="Module Automations"
    countSingular="action"
    countPlural="actions"
    getCount={(a) => (Array.isArray(a.actions) ? a.actions.length : 0)}
    getIsActive={(a) => a.isActive !== false}
  />
);

export const SearchableWorkflowPicker: React.FC<{
  workflows: any[];
  modules: any[];
  value: string;
  onChange: (workflowId: string) => void;
}> = ({ workflows, modules, value, onChange }) => (
  <SearchableGroupedPicker
    items={workflows}
    modules={modules}
    value={value}
    onChange={onChange}
    label="Select Workflow"
    placeholder="Search and choose a workflow..."
    globalGroupLabel="Global Workflows"
    moduleGroupFallback="Module Workflows"
    countSingular="step"
    countPlural="steps"
    getCount={(w) => (Array.isArray(w.nodes) ? w.nodes.length : 0)}
    getIsActive={(w) => w.status !== 'ARCHIVED'}
  />
);

export const VariablePillBar: React.FC<{
  fields: any[];
  onInsert: (variableName: string) => void;
  label?: string;
}> = ({ fields, onInsert, label = 'Insert record field' }) => {
  if (!fields || fields.length === 0) return null;
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium text-zinc-500 block">{label}</label>
      <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg">
        {fields.map((f) => (
          <button
            key={f.id || f.name}
            type="button"
            onClick={() => onInsert(f.name || f.id)}
            className="px-2 py-0.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-md text-[11px] font-medium hover:border-indigo-500 hover:text-indigo-600 transition-colors cursor-pointer"
          >
            {f.label || f.name}
          </button>
        ))}
      </div>
    </div>
  );
};
