import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { AuroraSpinner } from '../UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

export interface UnsavedChangesModalProps {
  isOpen?: boolean;
  title?: string;
  description?: string;
  entityName?: string;
  isSaving?: boolean;
  onSaveAndExit: () => void | Promise<void>;
  onDiscardAndExit: () => void | Promise<void>;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  isOpen = true,
  title = 'Unsaved Changes',
  description,
  entityName = 'builder',
  isSaving = false,
  onSaveAndExit,
  onDiscardAndExit,
  onCancel
}) => {
  const defaultDescription = `You have unsaved changes in this ${entityName}. What would you like to do before leaving?`;

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onCancel}
      closeOnBackdropClick={!isSaving}
      className="max-w-md"
    >
      <AuroraModalHeader
        title={title}
        icon={<AlertTriangle size={18} />}
        tone="amber"
        onClose={onCancel}
        closeDisabled={isSaving}
      />

      <div className="p-6">
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {description || defaultDescription}
        </p>
      </div>

      <AuroraModalFooter
        left={
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            Keep Editing
          </button>
        }
      >
        <button
          type="button"
          onClick={onDiscardAndExit}
          disabled={isSaving}
          className={AURORA_MODAL_CANCEL_BTN}
        >
          Discard Changes
        </button>
        <button
          type="button"
          onClick={onSaveAndExit}
          disabled={isSaving}
          className={AURORA_MODAL_PRIMARY_BTN}
        >
          {isSaving ? (
            <>
              <AuroraSpinner size={14} />
              <span>Saving...</span>
            </>
          ) : (
            <span>Save & Exit</span>
          )}
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
