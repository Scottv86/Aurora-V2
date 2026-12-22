import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Check, ChevronDown, Braces, Zap } from 'lucide-react';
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

export interface VariableTokenInputProps {
  value: string;
  onChange: (nextVal: string) => void;
  fields: any[];
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  className?: string;
}

/**
 * Zapier-style input / textarea with an inline `{ }` variable picker popover
 * that inserts tokens at the cursor and renders human-readable chips below.
 */
export const VariableTokenInput: React.FC<VariableTokenInputProps> = ({
  value,
  onChange,
  fields,
  placeholder,
  multiline = false,
  rows = 4,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const tokenGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const triggerItems = [
      { label: 'Record ID', token: '{{ trigger.record.id }}' },
      { label: 'Triggering User Email', token: '{{ trigger.user.email }}' },
      { label: 'Triggering User ID', token: '{{ trigger.user.id }}' },
    ].filter((i) => !q || i.label.toLowerCase().includes(q) || i.token.toLowerCase().includes(q));

    const fieldItems = (fields || [])
      .filter((f) => f?.id || f?.name)
      .map((f) => ({
        label: f.label || f.name || f.id,
        token: `{{ trigger.record.${f.name || f.id} }}`,
      }))
      .filter((i) => !q || i.label.toLowerCase().includes(q) || i.token.toLowerCase().includes(q));

    const groups: { label: string; items: { label: string; token: string }[] }[] = [];
    if (fieldItems.length > 0) groups.push({ label: 'Record Fields', items: fieldItems });
    if (triggerItems.length > 0) groups.push({ label: 'Trigger Details', items: triggerItems });
    return groups;
  }, [fields, query]);

  const insertAtCursor = (token: string) => {
    const el = inputRef.current;
    const current = value || '';
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const next = current.slice(0, start) + token + current.slice(end);
      onChange(next);
      setOpen(false);
      setQuery('');
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      onChange(current + token);
      setOpen(false);
      setQuery('');
    }
  };

  // Render human-readable preview chips whenever {{ ... }} tokens are present
  const chipParts = useMemo(() => {
    if (!value || !value.includes('{{')) return null;
    const regex = /\{\{\s*([^}]+)\s*\}\}/g;
    const parts: { type: 'text' | 'var'; content: string; label?: string }[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(value)) !== null) {
      if (m.index > last) parts.push({ type: 'text', content: value.slice(last, m.index) });
      const rawKey = m[1].trim();
      let friendly = rawKey;
      if (rawKey.startsWith('trigger.record.')) {
        const fk = rawKey.replace('trigger.record.', '');
        if (fk === 'id') friendly = 'Record ID';
        else {
          const fd = (fields || []).find((f) => f.id === fk || f.name === fk);
          friendly = fd ? fd.label || fd.name || fk : fk;
        }
      } else if (rawKey.startsWith('trigger.user.')) {
        const sub = rawKey.replace('trigger.user.', '');
        friendly = sub === 'email' ? 'User Email' : sub === 'id' ? 'User ID' : sub;
      } else if (rawKey.startsWith('steps.')) {
        const sm = rawKey.match(/^steps\.(\d+)\.output\.(.*)$/);
        if (sm) friendly = `Step ${Number(sm[1]) + 1} · ${sm[2]}`;
      } else {
        const fd = (fields || []).find((f) => f.id === rawKey || f.name === rawKey);
        if (fd) friendly = fd.label || fd.name || rawKey;
      }
      parts.push({ type: 'var', content: m[0], label: friendly });
      last = regex.lastIndex;
    }
    if (last < value.length) parts.push({ type: 'text', content: value.slice(last) });
    return parts;
  }, [value, fields]);

  const baseCls = multiline
    ? 'w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-2.5 pr-8 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-y'
    : 'w-full h-8 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-2.5 pr-8 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500';

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="relative">
        {multiline ? (
          <textarea
            ref={inputRef as React.RefObject<HTMLTextAreaElement>}
            rows={rows}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={cn(baseCls, className)}
          />
        ) : (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="text"
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={cn(baseCls, className)}
          />
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={cn(
            'absolute right-1.5 p-1 rounded-md transition-colors cursor-pointer',
            multiline ? 'top-1.5' : 'top-1/2 -translate-y-1/2',
            open
              ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
              : 'text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10'
          )}
          title="Insert dynamic data variable"
        >
          <Braces size={12} />
        </button>
      </div>

      {/* Readable Chip Preview */}
      {chipParts && (
        <div className="flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/70 text-[11px]">
          {chipParts.map((p, idx) =>
            p.type === 'text' ? (
              <span key={idx} className="text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap break-all">
                {p.content}
              </span>
            ) : (
              <span
                key={idx}
                title={p.content}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-medium text-[10px]"
              >
                <Zap size={9} />
                <span>{p.label}</span>
              </span>
            )
          )}
        </div>
      )}

      {/* Inline Variable Picker Popover */}
      {open && (
        <div className="absolute right-0 top-full mt-1 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg p-2 z-50 space-y-2">
          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fields..."
              className="w-full h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-7 pr-2 text-[11px] text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-2 custom-scrollbar">
            {tokenGroups.length === 0 ? (
              <p className="text-[11px] text-zinc-400 text-center py-3">No matching variables</p>
            ) : (
              tokenGroups.map((group) => (
                <div key={group.label} className="space-y-0.5">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                    {group.label}
                  </div>
                  {group.items.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() => insertAtCursor(item.token)}
                      className="w-full px-2 py-1 rounded-lg text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="truncate font-medium">{item.label}</span>
                      <Zap size={10} className="text-indigo-400 shrink-0" />
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
