import React, { useState, useMemo } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { PageHeader } from '../UI/PageHeader';
import { useSettingsHeaderSlot } from '../../context/SettingsHeaderSlotContext';
import { cn } from '../../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export interface SettingsSubNavItem {
  id: string;
  label: string;
  icon?: React.ElementType;
  description?: string;
  badge?: string | number;
  searchKeywords?: string;
}

export interface SettingsSubNavGroup {
  id: string;
  title: string;
  items: SettingsSubNavItem[];
}

interface SettingsSubNavLayoutProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ElementType;
  actions?: React.ReactNode;
  sectionTitle?: string;
  items?: SettingsSubNavItem[];
  groups?: SettingsSubNavGroup[];
  searchable?: boolean;
  searchPlaceholder?: string;
  sidebarWidthClass?: string;
  backAction?: {
    label: string;
    onClick: () => void;
  };
  sidebarHeader?: React.ReactNode;
  activeId: string;
  onTabChange: (id: string) => void;
  children: React.ReactNode;
  className?: string;
  fullBleed?: boolean;
}

/**
 * Reusable Left Navigation Sidebar Layout matching the full-height Drive App layout styling.
 */
export const SettingsSubNavLayout: React.FC<SettingsSubNavLayoutProps> = ({
  title,
  description,
  actions,
  sectionTitle,
  items = [],
  groups,
  searchable = false,
  searchPlaceholder = 'Filter...',
  sidebarWidthClass = 'w-60',
  backAction,
  sidebarHeader,
  activeId,
  onTabChange,
  children,
  className,
  fullBleed = false
}) => {
  const [sidebarQuery, setSidebarQuery] = useState('');
  const { isSettingsHeaderMerged } = useSettingsHeaderSlot();

  const normalizedQuery = sidebarQuery.trim().toLowerCase();

  const matchesItem = (item: SettingsSubNavItem) => {
    if (!normalizedQuery) return true;
    return (
      item.label.toLowerCase().includes(normalizedQuery) ||
      (item.description?.toLowerCase().includes(normalizedQuery) ?? false) ||
      (item.searchKeywords?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  };

  const filteredGroups = useMemo(() => {
    if (!groups) return null;
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter(matchesItem),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, normalizedQuery]);

  const filteredItems = useMemo(() => {
    if (groups) return [];
    return items.filter(matchesItem);
  }, [items, groups, normalizedQuery]);

  const renderNavButton = (item: SettingsSubNavItem) => {
    const ItemIcon = item.icon;
    const isActive = item.id === activeId;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onTabChange(item.id)}
        className={cn(
          "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-all duration-200 group text-left cursor-pointer relative",
          isActive
            ? "bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-white shadow-xs"
            : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/5"
        )}
      >
        {ItemIcon && (
          <div className="relative shrink-0 flex items-center justify-center">
            <ItemIcon
              size={15}
              className={cn(
                "transition-colors",
                isActive
                  ? "text-indigo-600 dark:text-white"
                  : "text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300"
              )}
            />
          </div>
        )}
        <span className="text-xs font-medium flex-1 text-left truncate">{item.label}</span>

        {item.badge !== undefined && (
          <span className={cn(
            "text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums shrink-0",
            isActive
              ? "bg-zinc-200/80 dark:bg-white/15 text-zinc-700 dark:text-white"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
          )}>
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={cn(
      "flex flex-col w-full bg-zinc-50/40 dark:bg-zinc-950 overflow-hidden relative",
      isSettingsHeaderMerged ? "h-[calc(100vh-88px)]" : "h-[calc(100vh-4rem)]",
      className
    )}>
      {/* Standardized Full-Width Page Header */}
      <PageHeader 
        title={title}
        description={description}
        actions={actions}
      />

      {/* Main Body Layout */}
      <div className="flex flex-1 overflow-hidden relative z-10">

        {/* Left Navigation Sidebar */}
        <aside className={cn(sidebarWidthClass, "border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col shrink-0 overflow-hidden")}>
          {backAction && (
            <div className="mb-3 pb-3 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={backAction.onClick}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/5 transition-colors cursor-pointer group"
              >
                <ArrowLeft size={14} className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 group-hover:-translate-x-0.5 transition-all shrink-0" />
                <span className="truncate">{backAction.label}</span>
              </button>
            </div>
          )}

          {sidebarHeader && (
            <div className="mb-4 pb-4 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
              {sidebarHeader}
            </div>
          )}

          {searchable && (
            <div className="relative mb-3 shrink-0">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                type="text"
                value={sidebarQuery}
                onChange={(e) => setSidebarQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && sidebarQuery) {
                    setSidebarQuery('');
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full h-8 pl-8 pr-8 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 dark:focus:border-indigo-500 transition-colors"
              />
              {sidebarQuery && (
                <button
                  type="button"
                  onClick={() => setSidebarQuery('')}
                  title="Clear search"
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-0.5">
            {filteredGroups ? (
              filteredGroups.length > 0 ? (
                filteredGroups.map((group) => (
                  <div key={group.id}>
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500 px-2.5 mb-1.5">
                      {group.title}
                    </p>
                    <nav className="space-y-0.5" aria-label={group.title}>
                      {group.items.map(renderNavButton)}
                    </nav>
                  </div>
                ))
              ) : (
                <p className="text-xs text-zinc-400 dark:text-zinc-500 px-2.5 py-4 text-center">
                  No matching items.
                </p>
              )
            ) : (
              <div>
                {sectionTitle && (
                  <p className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 px-2.5 mb-2">
                    {sectionTitle}
                  </p>
                )}
                <nav className="space-y-0.5" aria-label="Settings navigation">
                  {filteredItems.map(renderNavButton)}
                </nav>
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Content Area */}
        <main
          className={cn(
            "flex-1 min-w-0",
            fullBleed
              ? "p-0 overflow-hidden flex flex-col"
              : "overflow-y-auto px-6 lg:px-8 pt-6 pb-14 custom-scrollbar"
          )}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeId}
              initial={{ opacity: 0, y: fullBleed ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: fullBleed ? 0 : -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }}
              className={cn("w-full", fullBleed && "h-full flex-1 flex flex-col min-h-0")}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};
