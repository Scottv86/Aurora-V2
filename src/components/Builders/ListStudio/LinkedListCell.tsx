import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link2, Search, Check, X, ChevronDown } from 'lucide-react';
import { useGlobalList, ListColumn, computeRowLifecycle } from '../../../hooks/useGlobalList';
import { cn } from '../../../lib/utils';

export interface LinkedListCellProps {
  column: ListColumn;
  value: any;
  onChange: (val: any) => void;
  disabled?: boolean;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
}

export const LinkedListCell: React.FC<LinkedListCellProps> = ({
  column,
  value,
  onChange,
  disabled = false,
  isEditing,
  setIsEditing,
}) => {
  const { list: targetList, items: targetItems } = useGlobalList(column.linked_list_id || null);
  const [search, setSearch] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const activeOptions = useMemo(
    () => (targetItems || []).filter((item) => computeRowLifecycle(item) === 'active'),
    [targetItems]
  );

  const displayColId = useMemo(() => {
    if (column.linked_display_column_id) return column.linked_display_column_id;
    if (targetList?.config?.displayColumnId) return targetList.config.displayColumnId;
    return targetList?.columns?.[0]?.id || '';
  }, [column.linked_display_column_id, targetList]);

  const subtitleColId = targetList?.config?.subtitleColumnId;

  const selectedItem = useMemo(() => {
    if (!value) return null;
    return (
      (targetItems || []).find((it) => it.id === value) ||
      (targetItems || []).find((it) => displayColId && String(it.data?.[displayColId] || '') === String(value)) ||
      null
    );
  }, [value, targetItems, displayColId]);

  const displayLabel = selectedItem && displayColId
    ? String(selectedItem.data?.[displayColId] || selectedItem.id)
    : value
      ? String(value)
      : '';

  const updatePos = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const w = Math.max(rect.width, 240);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - w - 12));
    const top = Math.min(rect.bottom + 4, window.innerHeight - 240);
    setPos({ top, left, width: w });
  };

  useEffect(() => {
    if (!isEditing && !isHovered) return;
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [isEditing, isHovered]);

  useEffect(() => {
    if (!isEditing) return;
    const handleOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!containerRef.current?.contains(t) && !dropdownRef.current?.contains(t)) {
        setIsEditing(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isEditing, setIsEditing]);

  if (!column.linked_list_id) {
    return (
      <div className="px-3 py-1.5 text-[11px] text-zinc-400 italic h-full flex items-center">
        Configure target list...
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onClick={() => !disabled && !isEditing && setIsEditing(true)}
      onMouseEnter={() => { if (selectedItem && !isEditing) setIsHovered(true); }}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        'w-full h-full min-h-[36px] px-2.5 py-1.5 flex items-center justify-between gap-1.5 relative group/linked',
        disabled ? 'cursor-default' : 'cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40'
      )}
    >
      {displayLabel ? (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold truncate max-w-full">
          <Link2 size={10} className="shrink-0 text-indigo-500" />
          <span className="truncate">{displayLabel}</span>
        </span>
      ) : (
        <span className="text-xs text-zinc-400">—</span>
      )}

      {!disabled && (
        <ChevronDown size={11} className="text-zinc-400 opacity-0 group-hover/linked:opacity-100 transition-opacity shrink-0" />
      )}

      {/* Hover Preview Card (Portaled) */}
      {typeof document !== 'undefined' && isHovered && !isEditing && selectedItem && pos && createPortal(
        <div
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-[10060] w-64 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-3 space-y-2 pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
              <Link2 size={10} /> {targetList?.name || 'Linked List'}
            </span>
          </div>
          <div className="space-y-1">
            {(targetList?.columns || []).slice(0, 5).map((col) => {
              const raw = selectedItem.data?.[col.id];
              const str = raw === null || raw === undefined || raw === '' ? '—' : Array.isArray(raw) ? raw.join(', ') : String(raw);
              return (
                <div key={col.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-500 dark:text-zinc-400 truncate">{col.name}</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{str}</span>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* Searchable Picker Dropdown (Portaled) */}
      {typeof document !== 'undefined' && isEditing && !disabled && pos && createPortal(
        <div
          ref={dropdownRef}
          style={{ top: pos.top, left: pos.left, minWidth: pos.width }}
          className="fixed z-[10060] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl p-2 space-y-1.5"
        >
          <div className="relative">
            <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${targetList?.name || 'rows'}...`}
              className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg pl-6 pr-6 py-1 text-xs text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
            />
            {value && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                  setIsEditing(false);
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-rose-500 cursor-pointer"
                title="Clear selection"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto custom-scrollbar space-y-0.5">
            {activeOptions
              .filter((it) => {
                if (!search.trim()) return true;
                const q = search.toLowerCase();
                return Object.values(it.data || {}).some((v) => String(v ?? '').toLowerCase().includes(q));
              })
              .map((it) => {
                const label = displayColId ? String(it.data?.[displayColId] || it.id) : it.id;
                const sub = subtitleColId ? String(it.data?.[subtitleColId] || '') : '';
                const isSel = value === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(it.id);
                      setIsEditing(false);
                      setSearch('');
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                      isSel
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{label}</div>
                      {sub && <div className="text-[10px] text-zinc-400 truncate">{sub}</div>}
                    </div>
                    {isSel && <Check size={12} className="text-indigo-600 shrink-0" />}
                  </button>
                );
              })}
            {activeOptions.length === 0 && (
              <div className="px-3 py-3 text-center text-[11px] text-zinc-400 italic">
                No active rows in {targetList?.name || 'target list'}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
