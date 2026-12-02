import React, { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { LucideIcon } from 'lucide-react';
import { BuilderLoader } from './BuilderLoader';
import { cn } from '../../../lib/utils';

export interface BuilderOverlayShellProps {
  /** Controls visibility for AnimatePresence enter/exit transitions */
  isOpen: boolean;
  /** Called when the user clicks the dimmed backdrop */
  onBackdropClick?: () => void;
  /** Called when Escape is pressed (if provided) */
  onEscape?: () => void;
  /** Called after the exit animation finishes */
  onExitComplete?: () => void;
  /** Stacking layer (default 10020; nested modals like InContextBuilderModal use 10040) */
  zIndex?: number;
  /** Optional extra classes for the inner floating modal sheet */
  sheetClassName?: string;
  /** Optional label for the unified BuilderLoader overlay, e.g. "Loading Form Builder..." */
  loaderLabel?: string;
  /** Optional icon for the unified BuilderLoader overlay */
  loaderIcon?: LucideIcon;
  /** Keep showing the unified BuilderLoader while data is still loading */
  isLoading?: boolean;
  /** Minimum cohesive loader display time in ms when opening (default 380ms; pass 0 to disable) */
  minLoadMs?: number;
  children: React.ReactNode;
}

/**
 * Helper hook for route-based or unmounted-on-close builders so they can play
 * the smooth BuilderOverlayShell exit animation before navigating/unmounting.
 */
export function useBuilderExit(onAfterExit: () => void) {
  const [isVisible, setIsVisible] = useState(true);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const runPendingAction = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) action();
  }, []);

  const triggerExit = useCallback(
    (overrideAction?: () => void) => {
      pendingActionRef.current = overrideAction || onAfterExit;
      setIsVisible(false);
      // Safety fallback in case AnimatePresence's onExitComplete doesn't fire
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
      fallbackTimerRef.current = window.setTimeout(() => {
        runPendingAction();
      }, 260);
    },
    [onAfterExit, runPendingAction]
  );

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const handleExitComplete = useCallback(() => {
    runPendingAction();
  }, [runPendingAction]);

  return { isVisible, triggerExit, handleExitComplete };
}

/**
 * Unified full-screen floating overlay/modal shell for every Aurora builder.
 * Gives every builder — whether opened via route or modal — the exact same
 * Google-style floating sheet feel with smooth enter/exit animations and a
 * cohesive minimum-duration BuilderLoader cross-fade.
 */
export const BuilderOverlayShell: React.FC<BuilderOverlayShellProps> = ({
  isOpen,
  onBackdropClick,
  onEscape,
  onExitComplete,
  zIndex = 10020,
  sheetClassName,
  loaderLabel,
  loaderIcon,
  isLoading = false,
  minLoadMs = 380,
  children,
}) => {
  const [minElapsed, setMinElapsed] = useState(minLoadMs <= 0);

  useEffect(() => {
    if (!isOpen) {
      setMinElapsed(minLoadMs <= 0);
      return;
    }
    if (minLoadMs <= 0) {
      setMinElapsed(true);
      return;
    }
    setMinElapsed(false);
    const timer = window.setTimeout(() => {
      setMinElapsed(true);
    }, minLoadMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, minLoadMs]);

  useEffect(() => {
    if (!isOpen || !onEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEscape();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onEscape]);

  if (typeof document === 'undefined') return null;

  const showUnifiedLoader = Boolean(isLoading || (loaderLabel && !minElapsed));

  return createPortal(
    <AnimatePresence onExitComplete={onExitComplete}>
      {isOpen && (
        <motion.div
          key="builder-overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{ zIndex }}
          className="fixed inset-0 flex items-center justify-center bg-zinc-950/40 dark:bg-black/60 backdrop-blur-[3px] p-2 sm:p-3"
          onClick={onBackdropClick}
        >
          <motion.div
            key="builder-overlay-sheet"
            initial={{ opacity: 0, scale: 0.985, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.985, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'relative w-full h-full flex flex-col bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden',
              sheetClassName
            )}
            onClick={(e) => e.stopPropagation()}
          >
            {children}

            <AnimatePresence>
              {showUnifiedLoader && (
                <motion.div
                  key="builder-unified-loader-cover"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="absolute inset-0 z-50"
                >
                  <BuilderLoader
                    label={loaderLabel || 'Loading Studio...'}
                    icon={loaderIcon}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
