import React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import { useSettingsHeaderSlot } from '../../context/SettingsHeaderSlotContext';

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ElementType;
  iconClassName?: string;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
  /** Keep the header rendered inline even when inside Settings mode. */
  inline?: boolean;
  className?: string;
}

/**
 * Standard PageHeader component for consistent layout across the platform.
 * Replaces ad-hoc headers and standardizes typography and spacing.
 * In Settings mode, collapses into PlatformShell's unified breadcrumb bar
 * and portals its actions there to avoid redundant stacked headers.
 */
export const PageHeader = ({ 
  title, 
  description, 
  actions, 
  tabs,
  inline = false,
  className 
}: PageHeaderProps) => {
  const { actionsSlot, isSettingsHeaderMerged } = useSettingsHeaderSlot();

  if (isSettingsHeaderMerged && !inline && !tabs) {
    if (!actions || !actionsSlot) return null;
    return createPortal(actions, actionsSlot);
  }

  return (
    <div className={cn(
      "w-full px-6 lg:px-12 py-5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-4 z-20",
      className
    )}>
      {title && (
        <div className="flex flex-col min-w-0">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2">
            {title}
          </h1>
          {description && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-3xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
      )}
      {actions && (
        <div className={cn("flex items-center gap-3 shrink-0", !title && "ml-auto")}>
          {actions}
        </div>
      )}
      {tabs && (
        <div className="w-full border-b border-zinc-200 dark:border-zinc-800 mt-2">
          {tabs}
        </div>
      )}
    </div>
  );
};
