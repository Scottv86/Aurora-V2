import React from 'react';
import { Save } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface BuilderSaveButtonProps {
  /** Save click handler */
  onClick: () => void;
  /** Whether there are unsaved changes. When false, the button is disabled and greyed out. */
  hasChanges?: boolean;
  /** Whether a save operation is currently in progress */
  isSaving?: boolean;
  /** Additional disabled condition (e.g. loading state) */
  disabled?: boolean;
  /** Tooltip text when enabled */
  title?: string;
  /** Visual variant: 'primary' (default indigo) or 'secondary' (subtle zinc, e.g. beside Deploy/Publish) */
  variant?: 'primary' | 'secondary';
  /** Extra classes */
  className?: string;
}

/**
 * Canonical Save button shared across all Aurora builders.
 * Always displays "Save" (or "Saving..." while in-flight) and greys out when there are no unsaved changes.
 */
export const BuilderSaveButton: React.FC<BuilderSaveButtonProps> = ({
  onClick,
  hasChanges = false,
  isSaving = false,
  disabled = false,
  title,
  variant = 'primary',
  className,
}) => {
  const isDisabled = isSaving || disabled || !hasChanges;
  const resolvedTitle =
    !isSaving && !hasChanges && !disabled
      ? 'No changes to save'
      : title || 'Save';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      title={resolvedTitle}
      className={cn(
        'h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-medium transition-colors shrink-0',
        isDisabled
          ? 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-400 dark:text-zinc-500 border border-zinc-200/80 dark:border-zinc-700/60 cursor-not-allowed shadow-none'
          : variant === 'secondary'
            ? 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 cursor-pointer'
            : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer',
        className
      )}
    >
      <Save size={13} className="shrink-0" />
      <span>{isSaving ? 'Saving...' : 'Save'}</span>
    </button>
  );
};
