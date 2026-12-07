import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { PageLoader } from '../../UI/PageLoader';

export interface BuilderLibraryLoaderProps {
  /** Label shown beneath the spinner, e.g. "Loading brands..." */
  label?: string;
  /** Optional studio icon rendered inside the centered badge */
  icon?: LucideIcon;
  /** Extra container classes */
  className?: string;
}

/**
 * Canonical universal Aurora loader for all studio landing pages.
 * Delegates to PageLoader so every studio library shares the exact same loading experience.
 */
export const BuilderLibraryLoader: React.FC<BuilderLibraryLoaderProps> = ({
  label = 'Loading...',
  icon,
  className,
}) => (
  <PageLoader
    variant="panel"
    icon={icon}
    label={label}
    showProgressBar={false}
    className={cn('h-auto min-h-[260px] py-16 bg-transparent dark:bg-transparent', className)}
  />
);

export interface BuilderLibraryGridProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Compact, Google-style responsive grid for specialist builder landing pages.
 */
export const BuilderLibraryGrid: React.FC<BuilderLibraryGridProps> = ({
  children,
  className,
}) => (
  <div
    className={cn(
      'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5',
      className
    )}
  >
    {children}
  </div>
);

export interface BuilderLibraryCardProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  description?: string;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/**
 * Stripped-back, compact Google-style card used across all Build & Customize
 * specialist builder landing pages.
 */
export const BuilderLibraryCard: React.FC<BuilderLibraryCardProps> = ({
  icon,
  title,
  subtitle,
  description,
  badge,
  meta,
  footerLeft,
  footerRight,
  actions,
  onClick,
  className,
}) => {
  return (
    <div
      onClick={onClick}
      className={cn(
        'group relative p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400/70 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all flex flex-col justify-between min-h-[136px]',
        onClick && 'cursor-pointer',
        className
      )}
    >
      <div className="space-y-2.5 min-w-0">
        {/* Top Row: Compact Icon · Title · Badge / Hover Actions */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {icon && (
              <div className="w-8 h-8 rounded-lg bg-zinc-100/80 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700/70 text-zinc-600 dark:text-zinc-300 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/15 group-hover:border-indigo-200/70 dark:group-hover:border-indigo-500/30 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-center shrink-0 overflow-hidden transition-colors">
                {icon}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3
                className="text-sm font-semibold text-zinc-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                title={title}
              >
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {badge}
            {actions && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                {actions}
              </div>
            )}
          </div>
        </div>

        {/* Concise Description */}
        {description && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
            {description}
          </p>
        )}

        {/* Optional compact inline metadata (swatches, tags, slug, etc.) */}
        {meta && <div className="flex items-center flex-wrap gap-1.5">{meta}</div>}
      </div>

      {/* Subtle Footer */}
      {(footerLeft || footerRight) && (
        <div className="pt-2.5 mt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
          <div className="truncate">{footerLeft}</div>
          <div className="shrink-0">{footerRight}</div>
        </div>
      )}
    </div>
  );
};
