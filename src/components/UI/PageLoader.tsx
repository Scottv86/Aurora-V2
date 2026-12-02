import React from 'react';
import { Layers, LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export type PageLoaderVariant = 'fullscreen' | 'panel' | 'compact';

export interface PageLoaderProps {
  /** Label shown beneath the icon, e.g. "Loading Workspace..." */
  label?: string;
  /** Optional icon rendered inside the centered badge (defaults to Layers) */
  icon?: LucideIcon;
  /**
   * Layout variant:
   * - 'fullscreen': fixed full-viewport overlay with top indeterminate progress bar
   * - 'panel': fills its container (pages, modals, studios) with top progress bar
   * - 'compact': smaller badge without top progress bar for drawers, cards, and table sections
   */
  variant?: PageLoaderVariant;
  /** Shorthand when `variant` is omitted: true -> 'fullscreen', false -> 'panel' */
  fullscreen?: boolean;
  /** Override whether the slim indeterminate top progress bar is rendered */
  showProgressBar?: boolean;
  /** Extra container classes */
  className?: string;
}

/**
 * Slim Google-style indeterminate progress bar anchored to the top edge of its container.
 * Shared by PageLoader, BuilderLoader, and Table refetch states.
 */
export const TopProgressBar: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('absolute top-0 inset-x-0 h-px bg-indigo-500/15 overflow-hidden pointer-events-none', className)}>
    <motion.div
      className="h-full w-1/3 bg-indigo-600 dark:bg-indigo-400 rounded-full"
      initial={{ x: '-100%' }}
      animate={{ x: '400%' }}
      transition={{
        repeat: Infinity,
        duration: 1.25,
        ease: [0.4, 0, 0.2, 1],
      }}
    />
  </div>
);

/**
 * Unified Aurora studio-style loader used across pages, studios, modals, drawers, and sections.
 * Features a slim indeterminate progress bar across the top edge (fullscreen/panel variants)
 * and a centered icon badge ringed by a crisp rotating SVG arc.
 */
export const PageLoader: React.FC<PageLoaderProps> = ({
  label = 'Loading...',
  icon: Icon = Layers,
  variant,
  fullscreen = true,
  showProgressBar,
  className,
}) => {
  const resolvedVariant: PageLoaderVariant = variant ?? (fullscreen ? 'fullscreen' : 'panel');
  const isCompact = resolvedVariant === 'compact';
  const renderProgressBar = showProgressBar ?? !isCompact;

  const containerClasses =
    resolvedVariant === 'fullscreen'
      ? 'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-zinc-50/90 dark:bg-zinc-950/90 backdrop-blur-md text-zinc-900 dark:text-zinc-100 select-none overflow-hidden'
      : resolvedVariant === 'panel'
        ? 'relative flex flex-col items-center justify-center w-full h-full min-h-[320px] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 select-none overflow-hidden'
        : 'relative flex flex-col items-center justify-center w-full py-10 text-zinc-900 dark:text-zinc-100 select-none';

  return (
    <div className={cn(containerClasses, className)}>
      {renderProgressBar && <TopProgressBar />}

      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={cn('flex flex-col items-center', isCompact ? 'gap-2.5' : 'gap-3.5')}
      >
        <div className="relative flex items-center justify-center">
          <div
            className={cn(
              'rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center justify-center text-indigo-600 dark:text-indigo-400',
              isCompact ? 'w-9 h-9' : 'w-12 h-12'
            )}
          >
            <Icon size={isCompact ? 16 : 20} />
          </div>
          {isCompact ? (
            <svg
              className="absolute -inset-1 w-[44px] h-[44px] animate-spin text-indigo-600/70 dark:text-indigo-400/70"
              viewBox="0 0 44 44"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="22"
                cy="22"
                r="20"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="30 96"
              />
            </svg>
          ) : (
            <svg
              className="absolute -inset-1.5 w-[60px] h-[60px] animate-spin text-indigo-600/70 dark:text-indigo-400/70"
              viewBox="0 0 60 60"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="30"
                cy="30"
                r="27"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="42 130"
              />
            </svg>
          )}
        </div>

        {label && (
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tracking-tight">
            {label}
          </p>
        )}
      </motion.div>
    </div>
  );
};
