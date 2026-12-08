import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SearchableFieldOption {
  id: string;
  name?: string;
  label?: string;
  type?: string;
  isSystem?: boolean;
}

interface SearchableFieldSelectProps {
  fields: SearchableFieldOption[];
  value: string;
  onChange: (fieldId: string) => void;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  /** Optional custom group label for non-system fields (e.g. "Function Parameters") */
  primaryGroupLabel?: string;
}

function getTypeBadge(field: SearchableFieldOption): string {
  if (field.isSystem) return 'SYS';
  const t = (field.type || '').toLowerCase();
  if (t.includes('curr') || t === 'money') return 'CUR';
  if (t.includes('num') || t === 'int' || t === 'float' || t === 'percent') return 'NUM';
  if (t.includes('date') || t.includes('time')) return 'DATE';
  if (t === 'boolean' || t === 'checkbox' || t === 'switch') return 'BOOL';
  if (t === 'select' || t === 'radio' || t === 'dropdown' || t === 'multiselect') return 'LIST';
  if (t === 'email') return 'EMAIL';
  if (t === 'user' || t === 'member') return 'USER';
  return 'TXT';
}

export const SearchableFieldSelect: React.FC<SearchableFieldSelectProps> = ({
  fields,
  value,
  onChange,
  placeholder = 'Select field...',
  className,
  compact = false,
  primaryGroupLabel = 'Module Fields',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; openUp: boolean }>({
    top: 0,
    left: 0,
    width: 260,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedField = useMemo(
    () => fields.find((f) => f.id === value || f.name === value),
    [fields, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fields;
    return fields.filter((f) => {
      const label = (f.label || '').toLowerCase();
      const name = (f.name || '').toLowerCase();
      const id = (f.id || '').toLowerCase();
      const type = (f.type || '').toLowerCase();
      const badge = getTypeBadge(f).toLowerCase();
      return label.includes(q) || name.includes(q) || id.includes(q) || type.includes(q) || badge.includes(q);
    });
  }, [fields, query]);

  const moduleFields = useMemo(() => filtered.filter((f) => !f.isSystem), [filtered]);
  const systemFields = useMemo(() => filtered.filter((f) => f.isSystem), [filtered]);
  const flatFiltered = useMemo(() => [...moduleFields, ...systemFields], [moduleFields, systemFields]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownWidth = Math.max(rect.width, 250);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 280 && rect.top > 280;
    const left = Math.min(rect.left, window.innerWidth - dropdownWidth - 12);
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, left),
      width: dropdownWidth,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const t = setTimeout(() => inputRef.current?.focus(), 10);

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const handleSelect = (fieldId: string) => {
    onChange(fieldId);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(flatFiltered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatFiltered[highlightIndex];
      if (target) handleSelect(target.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const renderOption = (f: SearchableFieldOption, flatIdx: number) => {
    const isSelected = f.id === value || f.name === value;
    const isHighlighted = flatIdx === highlightIndex;
    const badge = getTypeBadge(f);

    return (
      <button
        key={f.id}
        type="button"
        onMouseEnter={() => setHighlightIndex(flatIdx)}
        onClick={() => handleSelect(f.id)}
        className={cn(
          'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer rounded-md',
          isHighlighted
            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200'
            : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70',
          isSelected && 'font-semibold'
        )}
      >
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          <Check
            size={12}
            className={cn(
              'shrink-0',
              isSelected ? 'text-indigo-600 dark:text-indigo-400 opacity-100' : 'opacity-0'
            )}
          />
          <span className="truncate">{f.label || f.name || f.id}</span>
        </div>
        <span
          className={cn(
            'shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider',
            f.isSystem
              ? 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300'
              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
          )}
        >
          {badge}
        </span>
      </button>
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) setQuery('');
          setOpen((prev) => !prev);
        }}
        className={cn(
          'flex items-center justify-between gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-left transition-colors focus:outline-none focus:border-indigo-500 cursor-pointer',
          compact ? 'h-7 text-[11px] bg-white dark:bg-zinc-900' : 'h-8 text-xs',
          open && 'border-indigo-500 ring-2 ring-indigo-500/15',
          className
        )}
      >
        <span
          className={cn(
            'truncate',
            selectedField
              ? 'font-medium text-zinc-900 dark:text-zinc-100'
              : 'text-zinc-400 dark:text-zinc-500'
          )}
        >
          {selectedField ? selectedField.label || selectedField.name || selectedField.id : placeholder}
        </span>
        <ChevronDown
          size={13}
          className={cn('shrink-0 text-zinc-400 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.openUp ? undefined : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              width: coords.width,
              zIndex: 10100,
            }}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl overflow-hidden flex flex-col"
          >
            {/* Search Input */}
            <div className="p-1.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-1.5 bg-zinc-50/70 dark:bg-zinc-950/60">
              <Search size={13} className="text-zinc-400 shrink-0 ml-1" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search fields..."
                className="w-full h-7 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Options List */}
            <div className="max-h-64 overflow-y-auto p-1 space-y-1">
              {flatFiltered.length === 0 ? (
                <div className="py-5 px-3 text-center text-xs text-zinc-400">
                  No fields matching &ldquo;{query}&rdquo;
                </div>
              ) : (
                <>
                  {moduleFields.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        {primaryGroupLabel}
                      </div>
                      <div className="space-y-0.5">
                        {moduleFields.map((f, idx) => renderOption(f, idx))}
                      </div>
                    </div>
                  )}
                  {systemFields.length > 0 && (
                    <div className={cn(moduleFields.length > 0 && 'pt-1 border-t border-zinc-100 dark:border-zinc-800')}>
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        System Metadata
                      </div>
                      <div className="space-y-0.5">
                        {systemFields.map((f, idx) => renderOption(f, moduleFields.length + idx))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
