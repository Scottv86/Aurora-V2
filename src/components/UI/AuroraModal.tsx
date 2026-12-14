import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

// Track open modal stack so Escape only dismisses the top-most modal and body scroll locks cleanly
const openModalStack: string[] = [];
let savedBodyOverflow: string | null = null;

/** Returns true when at least one AuroraModal is currently mounted and open */
export const hasOpenAuroraModal = (): boolean => openModalStack.length > 0;

export const AURORA_MODAL_CANCEL_BTN =
  'px-4 h-9 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 border border-zinc-200 dark:border-zinc-700 rounded-xl font-semibold text-xs text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-2xs disabled:opacity-50 inline-flex items-center justify-center gap-1.5';

export const AURORA_MODAL_PRIMARY_BTN =
  'px-5 h-9 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-indigo-500/25 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer';

export const AURORA_MODAL_DANGER_BTN =
  'px-5 h-9 bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-rose-500/25 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer';

export type AuroraModalTone = 'indigo' | 'blue' | 'emerald' | 'rose' | 'amber' | 'violet' | 'zinc';

const ICON_TONE_CLASSES: Record<AuroraModalTone, string> = {
  indigo: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400',
  blue: 'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400',
  emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400',
  rose: 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400',
  amber: 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400',
  violet: 'bg-violet-500/10 border-violet-500/20 text-violet-600 dark:text-violet-400',
  zinc: 'bg-zinc-500/10 border-zinc-500/20 text-zinc-600 dark:text-zinc-300',
};

export interface AuroraModalHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: AuroraModalTone;
  actions?: React.ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  className?: string;
}

export const AuroraModalHeader: React.FC<AuroraModalHeaderProps> = ({
  title,
  subtitle,
  badge,
  icon,
  tone = 'indigo',
  actions,
  onClose,
  closeDisabled = false,
  className,
}) => (
  <div
    className={cn(
      'px-6 py-4.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3 bg-zinc-50/70 dark:bg-zinc-900/40 shrink-0',
      className
    )}
  >
    <div className="flex items-center gap-3 min-w-0">
      {icon && (
        <div
          className={cn(
            'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs',
            ICON_TONE_CLASSES[tone]
          )}
        >
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white tracking-tight truncate">
            {title}
          </h2>
          {badge && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200/50 dark:border-zinc-700/50 shrink-0">
              {badge}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>

    <div className="flex items-center gap-2 shrink-0 ml-3">
      {actions}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={closeDisabled}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer disabled:opacity-50"
          title="Close"
          aria-label="Close"
        >
          <X size={16} />
        </button>
      )}
    </div>
  </div>
);

export interface AuroraModalFooterProps {
  children: React.ReactNode;
  left?: React.ReactNode;
  showEscHint?: boolean;
  className?: string;
}

export const AuroraModalFooter: React.FC<AuroraModalFooterProps> = ({
  children,
  left,
  showEscHint = true,
  className,
}) => (
  <div
    className={cn(
      'px-6 py-4 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between gap-3 shrink-0',
      className
    )}
  >
    {left !== undefined ? (
      left
    ) : showEscHint ? (
      <div className="text-[11px] text-zinc-400 dark:text-zinc-500 font-medium hidden sm:flex items-center gap-1.5">
        <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shadow-2xs">
          Esc
        </span>
        <span>to cancel</span>
      </div>
    ) : (
      <div />
    )}
    <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">{children}</div>
  </div>
);

export interface AuroraModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  drawer?: boolean;
  closeOnBackdropClick?: boolean;
}

/**
 * AuroraModal provides a centralized, portal-backed modal and drawer dialog
 * ensuring that modals always pop over the entire viewport (including headers,
 * sidebars, and nested navigation shells) with the signature Aurora spring animation.
 */
export const AuroraModal: React.FC<AuroraModalProps> = ({
  isOpen,
  onClose,
  children,
  className,
  containerClassName,
  drawer = false,
  closeOnBackdropClick = true,
}) => {
  const modalId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Prevent body scrolling & close top-most modal on Escape while modal is open
  useEffect(() => {
    if (!isOpen) return;

    if (openModalStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalStack.push(modalId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === modalId) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) {
        openModalStack.splice(idx, 1);
      }
      if (openModalStack.length === 0) {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
    };
  }, [isOpen, modalId]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className={cn(
            "fixed inset-0 z-[10060]",
            drawer
              ? "flex justify-end overflow-hidden"
              : "flex items-center justify-center p-4 sm:p-6 overflow-y-auto",
            containerClassName
          )}
        >
          {/* Aurora Blur Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={closeOnBackdropClick ? onClose : undefined}
            className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-sm cursor-pointer"
          />

          {/* Modal / Drawer Animated Card */}
          <motion.div
            initial={
              drawer
                ? { opacity: 0, x: '100%' }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              drawer
                ? { opacity: 1, x: 0 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              drawer
                ? { opacity: 0, x: '100%' }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            transition={
              drawer
                ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
            }
            className={cn(
              "relative z-10",
              drawer
                ? "h-full w-full max-w-md bg-white dark:bg-[#151518] border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col"
                : "w-full overflow-hidden rounded-2xl bg-white dark:bg-[#151518] border border-zinc-200 dark:border-zinc-800 shadow-2xl ring-1 ring-black/5 dark:ring-white/5 flex flex-col",
              className
            )}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default AuroraModal;
