import React from 'react';
import { ArrowLeft, Save, X, LucideIcon } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface BuilderTopBarProps {
  /** Canonical name of the builder shown in the header, e.g. "Module Builder", "Form Builder" */
  builderName: string;
  /** Lucide icon component for the builder badge */
  builderIcon?: LucideIcon;
  /** Optional custom icon element (e.g. ModuleEditor's interactive icon picker) */
  builderIconNode?: React.ReactNode;
  /** Accent classes for the 28x28 icon chip (defaults to Aurora indigo) */
  iconClassName?: string;
  /** Static title of the asset being edited (ignored if titleNode is provided) */
  title?: string;
  /** Custom title element (e.g. inline editable <input> or Sibling Switcher dropdown) */
  titleNode?: React.ReactNode;
  /** Optional subtle pill/badge displayed after the title (e.g. version, status, mode) */
  leftExtra?: React.ReactNode;
  /** Shows the subtle amber unsaved changes indicator dot */
  isDirty?: boolean;
  /** Back button click handler (if omitted, back button is hidden) */
  onBack?: () => void;
  /** Optional label next to the back arrow (e.g. "Back to Solution") */
  backLabel?: string;
  /** Tooltip for back button */
  backTitle?: string;
  /** Center navigation slot (e.g. segmented switcher or studio tabs) */
  center?: React.ReactNode;
  /** Right action cluster before primary Save / Close */
  right?: React.ReactNode;
  /** Optional primary Save button handler */
  onSave?: () => void;
  /** Label for the primary Save button */
  saveLabel?: string;
  /** Disable / loading state for Save button */
  isSaving?: boolean;
  saveDisabled?: boolean;
  saveTitle?: string;
  /** Optional close (X) button handler (e.g. in modal host) */
  onClose?: () => void;
  closeTitle?: string;
  /** Extra classes for the header container */
  className?: string;
  /** Compact mode (44px) for secondary toolbars inside an already-hosted modal */
  compact?: boolean;
}

/**
 * Unified Google-style 48px (h-12) Studio Top Bar shared across all Aurora builders.
 * Matches Module Builder's clean light/dark surface, crisp 1px zinc borders,
 * builder identity badge, inline asset title, center tabs, and minimal right action cluster.
 */
export const BuilderTopBar: React.FC<BuilderTopBarProps> = ({
  builderName,
  builderIcon: BuilderIcon,
  builderIconNode,
  iconClassName,
  title,
  titleNode,
  leftExtra,
  isDirty = false,
  onBack,
  backLabel,
  backTitle,
  center,
  right,
  onSave,
  saveLabel = 'Save',
  isSaving = false,
  saveDisabled = false,
  saveTitle,
  onClose,
  closeTitle = 'Close (Esc)',
  className,
  compact = false,
}) => {
  return (
    <header
      className={cn(
        compact ? 'h-11 px-3' : 'h-12 px-3.5',
        'bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2.5 shrink-0 z-30 relative select-none',
        className
      )}
    >
      {/* Left: Back + Builder Identity + Asset Title + Dirty Dot */}
      <div className="flex items-center gap-2 min-w-0 shrink">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0',
              backLabel ? 'px-2.5 py-1.5 text-xs font-medium' : 'p-1.5'
            )}
            title={backTitle || backLabel || 'Back'}
          >
            <ArrowLeft size={backLabel ? 14 : 16} />
            {backLabel && <span>{backLabel}</span>}
          </button>
        )}

        {onBack && backLabel && (
          <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 shrink-0" />
        )}

        {/* Builder Icon + Builder Name */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {builderIconNode ? (
            builderIconNode
          ) : BuilderIcon ? (
            <div
              className={cn(
                'w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0',
                iconClassName
              )}
            >
              <BuilderIcon size={15} />
            </div>
          ) : null}

          {builderName && (
            <span className="hidden md:inline-flex items-center text-sm font-medium text-zinc-500 dark:text-zinc-400 tracking-tight whitespace-nowrap shrink-0">
              {builderName}
            </span>
          )}
        </div>

        {(titleNode || title) && builderName && (
          <span className="hidden md:inline text-zinc-300 dark:text-zinc-700 text-sm shrink-0">
            /
          </span>
        )}

        {/* Asset / Component Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          {titleNode ? (
            titleNode
          ) : title ? (
            <h1
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-[220px] xl:max-w-[280px]"
              title={title}
            >
              {title}
            </h1>
          ) : null}

          {isDirty && (
            <span
              className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
              title="Unsaved changes"
            />
          )}

          {leftExtra}
        </div>
      </div>

      {/* Center: Studio Tabs / Segmented Switcher */}
      {center && (
        <div className="flex items-center justify-center min-w-0 shrink">
          {center}
        </div>
      )}

      {/* Right: Utility Cluster + Primary Save + Close */}
      <div className="flex items-center gap-1.5 shrink-0">
        {right}

        {onSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving || saveDisabled}
            title={saveTitle}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:pointer-events-none text-white text-xs font-medium shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Save size={13} />
            <span>{isSaving ? 'Saving...' : saveLabel}</span>
          </button>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title={closeTitle}
          >
            <X size={16} />
          </button>
        )}
      </div>
    </header>
  );
};
