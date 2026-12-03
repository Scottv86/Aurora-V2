import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Shared Google-style UI utility classes and lightweight layout primitives
 * for Settings > Configure and Settings > Developer surfaces.
 */

export const CONFIGURE_CARD =
  'bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl';

/**
 * Canonical full-width main-panel spacing matching the redesigned Settings Overview.
 */
export const CONFIGURE_PAGE_PADDING = 'px-6 lg:px-8 pt-6 pb-14';

export const CONFIGURE_PAGE_BODY = 'flex-1 w-full px-6 lg:px-8 pt-6 pb-14 space-y-5';

export const CONFIGURE_INPUT =
  'w-full h-9 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors';

export const CONFIGURE_SELECT =
  'w-full h-9 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors cursor-pointer';

export const CONFIGURE_PRIMARY_BTN =
  'h-8 px-3.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50';

export const CONFIGURE_SECONDARY_BTN =
  'h-8 px-3.5 rounded-full bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50';

export const CONFIGURE_TABLE_WRAP =
  'bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden';

export const CONFIGURE_THEAD =
  'bg-zinc-50 dark:bg-zinc-900/95 border-b border-zinc-200/80 dark:border-zinc-800 text-[11px] font-semibold uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-400';

export type ConfigureTone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'blue' | 'violet' | 'zinc';

const ICON_TONE_MAP: Record<ConfigureTone, string> = {
  indigo: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400',
  blue: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400',
  violet: 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400',
  zinc: 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300',
};

interface ConfigureCardHeaderProps {
  icon?: React.ReactNode;
  tone?: ConfigureTone;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const ConfigureCardHeader: React.FC<ConfigureCardHeaderProps> = ({
  icon,
  tone = 'indigo',
  title,
  description,
  actions,
  className,
}) => (
  <div className={cn('flex items-start justify-between gap-3', className)}>
    <div className="flex items-start gap-3 min-w-0">
      {icon && (
        <div
          className={cn(
            'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
            ICON_TONE_MAP[tone]
          )}
        >
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
          {title}
        </h3>
        {description && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
            {description}
          </p>
        )}
      </div>
    </div>
    {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
  </div>
);
