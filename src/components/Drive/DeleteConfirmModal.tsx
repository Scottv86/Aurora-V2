import { AlertTriangle, Trash2, Lock, FileText, Folder, File } from 'lucide-react';
import { DriveItem } from '../../types/drive';
import { DriveService } from '../../services/driveService';
import { cn } from '../../lib/utils';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../UI/AuroraModal';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  item: DriveItem | null;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting?: boolean;
}

export const DeleteConfirmModal = ({
  isOpen,
  item,
  onClose,
  onConfirm,
  isDeleting = false
}: DeleteConfirmModalProps) => {
  const latestItem = item ? DriveService.getItemById(item.id) || item : null;
  const isFolder = latestItem?.type === 'FOLDER';
  const isDoc = latestItem?.type === 'DOCUMENT';
  const isLegalHold = Boolean(latestItem?.recordsMetadata?.isLegalHold);

  return (
    <AuroraModal isOpen={Boolean(isOpen && latestItem)} onClose={onClose} className="max-w-md">
      {latestItem && (
        <>
          <AuroraModalHeader
            title={
              isLegalHold
                ? 'Item Protected by Legal Hold'
                : `Delete ${isFolder ? 'Folder' : 'File'}?`
            }
            icon={isLegalHold ? <Lock size={18} /> : <AlertTriangle size={18} />}
            tone="rose"
            onClose={onClose}
          />

          <div className="p-6 space-y-5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {isLegalHold
                ? `"${latestItem.name}" is currently under active legal hold compliance (${latestItem.recordsMetadata?.legalHoldReason || 'Regulatory compliance hold'}). Legal holds freeze items against deletion.`
                : `Are you sure you want to delete this ${isFolder ? 'folder' : 'file'}? It will be moved to the global Recycling Bin, where it can be restored within 30 days.`}
            </p>

            {/* Item Preview Card */}
            <div className="p-4 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-3 truncate">
                <div className={cn(
                  "p-2.5 rounded-xl shrink-0",
                  isFolder ? "bg-amber-500/10 text-amber-500" : isDoc ? "bg-indigo-500/10 text-indigo-500" : "bg-teal-500/10 text-teal-500"
                )}>
                  {isFolder ? <Folder size={20} /> : isDoc ? <FileText size={20} /> : <File size={20} />}
                </div>
                <div className="truncate">
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-white truncate">{latestItem.name}</h4>
                  <p className="text-[10px] text-zinc-400 font-mono mt-0.5">
                    {latestItem.recordsMetadata?.recordNumber} • {latestItem.recordsMetadata?.classification}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={onClose}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            
            {!isLegalHold && (
              <button
                type="button"
                onClick={() => {
                  onConfirm();
                  onClose();
                }}
                disabled={isDeleting}
                className={AURORA_MODAL_DANGER_BTN}
              >
                <Trash2 size={14} />
                Confirm Delete
              </button>
            )}
          </AuroraModalFooter>
        </>
      )}
    </AuroraModal>
  );
};
