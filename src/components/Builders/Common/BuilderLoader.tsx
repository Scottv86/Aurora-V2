import React from 'react';
import { Layers, LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../../lib/utils';

export interface BuilderLoaderProps {
  /** Label shown beneath the icon, e.g. "Loading Role Builder..." */
  label?: string;
  /** Optional builder icon */
  icon?: LucideIcon;
  /** Extra container classes */
  className?: string;
}

/**
 * Unified Google-style loader for all Aurora builders.
 * Features a slim indeterminate progress bar across the top edge and a centered
 * crisp builder badge — consistent across light and dark modes.
 */
export const BuilderLoader: React.FC<BuilderLoaderProps> = ({
  label = 'Loading Builder...',
  icon: Icon = Layers,
  className,
}) => {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center w-full h-full min-h-[320px] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 select-none overflow-hidden',
        className
      )}
    >
      {/* Google-style slim indeterminate top progress bar */}
      <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500/15 overflow-hidden">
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

      {/* Centered minimal icon + spinner ring + label */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="flex flex-col items-center gap-3.5"
      >
        <div className="relative flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Icon size={20} />
          </div>
          <svg
            className="absolute -inset-1.5 w-[60px] h-[60px] animate-spin text-indigo-600/70 dark:text-indigo-400/70"
            viewBox="0 0 60 60"
            fill="none"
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
        </div>

        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tracking-tight">
          {label}
        </p>
      </motion.div>
    </div>
  );
};
