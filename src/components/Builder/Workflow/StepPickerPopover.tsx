import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { WorkflowNodeType } from '../../../types/platform';
import { cn } from '../../../lib/utils';
import {
  ACTION_COLOR_CLASSES,
  ACTION_LIBRARY,
  STEP_NODE_ITEMS,
} from './workflowConstants';

export interface StepPickerSelection {
  type: WorkflowNodeType;
  actionType?: string;
  label?: string;
}

interface StepPickerPopoverProps {
  title?: string;
  position: { x: number; y: number };
  onSelect: (selection: StepPickerSelection) => void;
  onClose: () => void;
}

const NODE_BADGE_CLASSES: Record<string, string> = {
  indigo: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
  amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  zinc: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
  rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400',
};

export const StepPickerPopover: React.FC<StepPickerPopoverProps> = ({
  title = 'Insert step',
  position,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [onClose]);

  // Clamp popover inside viewport so it never overflows off-screen
  const POPOVER_W = 320;
  const POPOVER_H = 420;
  const left = Math.max(12, Math.min(position.x - POPOVER_W / 2, window.innerWidth - POPOVER_W - 12));
  const top = Math.max(12, Math.min(position.y + 12, window.innerHeight - POPOVER_H - 12));

  const q = query.trim().toLowerCase();
  const coreNodes = STEP_NODE_ITEMS.filter(
    (item) =>
      item.type !== 'ACTION' &&
      (!q || item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q))
  );
  const filteredActions = ACTION_LIBRARY.filter(
    (a) =>
      !q ||
      a.label.toLowerCase().includes(q) ||
      a.desc.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q)
  );

  return (
    <div
      ref={containerRef}
      style={{ left, top, width: POPOVER_W }}
      className="fixed z-[120] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[420px] animate-in fade-in zoom-in-95 duration-150"
    >
      {/* Header + Search */}
      <div className="px-3 pt-3 pb-2.5 border-b border-zinc-100 dark:border-zinc-800 space-y-2 shrink-0">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search steps or actions..."
            className="w-full h-8 bg-zinc-100/80 dark:bg-zinc-800/80 border border-transparent rounded-lg pl-8 pr-8 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 custom-scrollbar">
        {coreNodes.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1.5">
              Flow Control
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {coreNodes.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => onSelect({ type: item.type, label: item.label })}
                  className="flex items-center gap-2 p-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/60 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 text-left transition-all cursor-pointer"
                >
                  <div
                    className={cn(
                      'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                      NODE_BADGE_CLASSES[item.color]
                    )}
                  >
                    <item.icon size={14} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {item.shortLabel}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">{item.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredActions.length > 0 && (
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1.5">
              Automated Actions
            </p>
            <div className="space-y-0.5">
              {filteredActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() =>
                    onSelect({
                      type: 'ACTION',
                      actionType: action.id,
                      label: action.label,
                    })
                  }
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 text-left transition-colors cursor-pointer group"
                >
                  <div
                    className={cn(
                      'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                      ACTION_COLOR_CLASSES[action.color] || ACTION_COLOR_CLASSES.indigo
                    )}
                  >
                    <action.icon size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {action.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">{action.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {coreNodes.length === 0 && filteredActions.length === 0 && (
          <div className="py-8 text-center text-xs text-zinc-400">
            No matching steps found.
          </div>
        )}
      </div>
    </div>
  );
};
