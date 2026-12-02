import { X, AlertTriangle, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { AuroraModal } from '../UI/AuroraModal';
import { AuroraSpinner } from '../UI/Primitives';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  itemName?: string;
  moduleName?: string;
  moduleId?: string;
  isDeleting?: boolean;
}

export const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  itemName,
  moduleName,
  moduleId,
  isDeleting = false,
}: DeleteConfirmationModalProps) => {
  const hasModuleContext = Boolean(moduleName || moduleId);

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={() => {
        if (!isDeleting) onClose();
      }}
      closeOnBackdropClick={!isDeleting}
      className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl"
    >
      {/* Header */}
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={17} />
                </div>
                <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-white tracking-tight truncate">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isDeleting}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 py-4 space-y-3.5">
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {description}
              </p>

              {itemName && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 p-3.5 space-y-3">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 block">
                      Item to delete
                    </span>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white break-words">
                      {itemName}
                    </p>
                  </div>

                  {hasModuleContext && (
                    <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 block">
                          Module
                        </span>
                        <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                          {moduleName || moduleId}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0',
                          moduleName
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                            : 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/20'
                        )}
                      >
                        {moduleName ? 'Active' : 'Orphaned'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-950/40 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isDeleting}
                className="h-9 px-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isDeleting}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <AuroraSpinner size={13} />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </>
                )}
              </button>
      </div>
    </AuroraModal>
  );
};
