import React from 'react';
import { History, Plus, Rocket } from 'lucide-react';
import { VersionsSetupTab } from './VersionsSetupTab';
import { ModuleVersionSnapshot, ModuleVersionSnapshotState } from '../../types/versionControl';
import {
  AuroraModal,
  AuroraModalHeader,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../UI/AuroraModal';

interface VersionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  moduleId: string;
  moduleName: string;
  isDirty: boolean;
  onSaveNewVersion: () => void;
  onOpenDeployModal: (targetVersionId?: string) => void;
  onRestoreToDraft: (snapshot: ModuleVersionSnapshotState, version: ModuleVersionSnapshot) => Promise<void> | void;
}

export const VersionsModal: React.FC<VersionsModalProps> = ({
  isOpen,
  onClose,
  moduleId,
  moduleName,
  isDirty,
  onSaveNewVersion,
  onOpenDeployModal,
  onRestoreToDraft
}) => {
  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      containerClassName="p-3 sm:p-6"
      className="w-[95vw] max-w-[1440px] h-[92vh] bg-zinc-50 dark:bg-zinc-950"
    >
      <AuroraModalHeader
        title="Versions & Releases"
        subtitle={`${moduleName} · Browse AI-written commit history, restore drafts, or promote to production`}
        icon={<History size={18} />}
        tone="indigo"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveNewVersion}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              <Plus size={13} />
              <span>Save Version</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDeployModal();
              }}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              <Rocket size={13} />
              <span>Deploy</span>
            </button>
          </div>
        }
        onClose={onClose}
      />

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <VersionsSetupTab
          moduleId={moduleId}
          moduleName={moduleName}
          isDirty={isDirty}
          hidePageHeader={true}
          onSaveNewVersion={onSaveNewVersion}
          onOpenDeployModal={(targetVersionId) => {
            onClose();
            onOpenDeployModal(targetVersionId);
          }}
          onRestoreToDraft={onRestoreToDraft}
        />
      </div>
    </AuroraModal>
  );
};
