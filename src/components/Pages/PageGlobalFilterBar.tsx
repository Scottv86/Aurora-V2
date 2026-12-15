import React from 'react';
import { Search, Calendar, X } from 'lucide-react';
import { PageGlobalFilterState } from './widgetCatalog';
import { cn } from '../../lib/utils';

interface PageGlobalFilterBarProps {
  enabledFilters: string[];
  value: PageGlobalFilterState;
  onChange: React.Dispatch<React.SetStateAction<PageGlobalFilterState>>;
  className?: string;
}

export const PageGlobalFilterBar: React.FC<PageGlobalFilterBarProps> = ({
  enabledFilters,
  value,
  onChange,
  className,
}) => {
  if (!enabledFilters || enabledFilters.length === 0) return null;

  const hasActiveFilter =
    Boolean(value.search.trim()) || value.dateRange !== 'all' || value.status !== 'all';

  return (
    <div
      className={cn(
        'px-6 py-2.5 bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center gap-2.5 shrink-0',
        className
      )}
    >
      {enabledFilters.includes('search') && (
        <div className="relative w-56">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={value.search}
            onChange={(e) => onChange((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Filter widgets..."
            className="w-full h-8 pl-8 pr-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>
      )}

      {enabledFilters.includes('dateRange') && (
        <div className="inline-flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 h-8">
          <Calendar size={13} className="text-zinc-400" />
          <select
            value={value.dateRange}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                dateRange: e.target.value as PageGlobalFilterState['dateRange'],
              }))
            }
            className="bg-transparent text-xs text-zinc-700 dark:text-zinc-200 outline-none cursor-pointer"
          >
            <option value="all">All dates</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        </div>
      )}

      {hasActiveFilter && (
        <button
          type="button"
          onClick={() => onChange({ search: '', dateRange: 'all', status: 'all' })}
          className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white px-2 py-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X size={12} />
          <span>Reset filters</span>
        </button>
      )}
    </div>
  );
};
