import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, X, LucideIcon, Pencil } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { BuilderSaveButton } from './BuilderSaveButton';
import {
  StudioArtifactDetailsModal,
  StudioArtifactDetailsValues,
  isPlaceholderArtifactName,
} from './StudioArtifactDetailsModal';
import { StudioLifecycleController } from '../../../hooks/useStudioLifecycle';
import { StudioArtifactVersionRecord } from '../../../types/studioLifecycle';
import {
  StudioLifecycleStatusPill,
  StudioLifecycleActions,
} from './StudioLifecycleControls';

export interface BuilderTopBarArtifactDetails {
  /** Human-readable artifact noun, e.g. "Workflow", "Agent", "Metric", "Query" */
  artifactType: string;
  /** Current artifact name */
  name: string;
  /** Current artifact description */
  description?: string;
  /** Fallback text displayed in the top bar when name is blank */
  placeholder?: string;
  /** Called when the user saves details in the modal */
  onUpdate: (values: StudioArtifactDetailsValues) => void;
  /** Optional custom click handler instead of opening the built-in details modal */
  onEditClick?: () => void;
  /** Auto-open the details modal in 'create' mode on launch when artifact is new & unnamed */
  promptOnLaunch?: boolean;
  /** Called when user cancels out of the initial 'create' modal (defaults to onClose || onBack) */
  onCancelCreate?: () => void;
  /** Custom placeholder for Name input inside the modal */
  namePlaceholder?: string;
  /** Custom placeholder for Description textarea inside the modal */
  descriptionPlaceholder?: string;
  /** Optional studio-specific identity fields rendered inside the modal */
  extraFields?: React.ReactNode;
  /** Externally controlled open flag (e.g. triggered by Save/Publish safety net) */
  externalOpen?: boolean;
  /** Prompt banner shown when opened externally */
  externalPromptMessage?: string | null;
  /** Called when externally triggered modal confirms */
  onExternalConfirm?: (values: StudioArtifactDetailsValues) => void;
  /** Called when externally triggered modal is cancelled/closed */
  onExternalClose?: () => void;
  /** Disable editing (e.g. read-only preview mode) */
  readOnly?: boolean;
}

export interface BuilderTopBarProps {
  /** Canonical name of the builder shown in the header, e.g. "Module Builder", "Form Builder" */
  builderName: string;
  /** Lucide icon component for the builder badge */
  builderIcon?: LucideIcon;
  /** Optional custom icon element (e.g. ModuleEditor's interactive icon picker) */
  builderIconNode?: React.ReactNode;
  /** Accent classes for the 28x28 icon chip (defaults to Aurora indigo) */
  iconClassName?: string;
  /** Static title of the asset being edited (ignored if titleNode or artifactDetails is provided) */
  title?: string;
  /** Custom title element (e.g. Sibling Switcher dropdown) */
  titleNode?: React.ReactNode;
  /** Unified clickable title + StudioArtifactDetailsModal integration */
  artifactDetails?: BuilderTopBarArtifactDetails;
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
  /** Unified Draft -> Version -> Deploy lifecycle controller */
  lifecycle?: StudioLifecycleController<any>;
  /** Optional studio-specific diff renderer for the Version History drawer */
  renderLifecycleDiff?: (version: StudioArtifactVersionRecord) => React.ReactNode;
  /** Optional primary Save button handler */
  onSave?: () => void;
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
  artifactDetails,
  leftExtra,
  isDirty = false,
  onBack,
  backLabel,
  backTitle,
  center,
  right,
  lifecycle,
  renderLifecycleDiff,
  onSave,
  isSaving = false,
  saveDisabled = false,
  saveTitle,
  onClose,
  closeTitle = 'Close (Esc)',
  className,
  compact = false,
}) => {
  const [internalModalMode, setInternalModalMode] = useState<'create' | 'edit' | null>(null);
  const hasPromptedCreateRef = useRef(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isDeployOpen, setIsDeployOpen] = useState(false);
  const [deployTargetVersionId, setDeployTargetVersionId] = useState<string | null>(null);

  // Auto-open Details modal in 'create' mode when launching a brand-new unnamed artifact
  useEffect(() => {
    if (!artifactDetails?.promptOnLaunch) {
      hasPromptedCreateRef.current = false;
      return;
    }
    if (artifactDetails.readOnly || hasPromptedCreateRef.current) return;
    if (isPlaceholderArtifactName(artifactDetails.name, artifactDetails.artifactType)) {
      hasPromptedCreateRef.current = true;
      setInternalModalMode('create');
    }
  }, [
    artifactDetails?.promptOnLaunch,
    artifactDetails?.name,
    artifactDetails?.artifactType,
    artifactDetails?.readOnly,
  ]);

  const isExternalOpen = Boolean(artifactDetails?.externalOpen);
  const isModalOpen = Boolean(
    artifactDetails &&
      !artifactDetails.onEditClick &&
      (internalModalMode !== null || isExternalOpen)
  );
  const activeModalMode: 'create' | 'edit' =
    internalModalMode === 'create' && !isExternalOpen ? 'create' : 'edit';

  const handleTitleChipClick = () => {
    if (!artifactDetails || artifactDetails.readOnly) return;
    if (artifactDetails.onEditClick) {
      artifactDetails.onEditClick();
    } else {
      setInternalModalMode('edit');
    }
  };

  const handleModalConfirm = (values: StudioArtifactDetailsValues) => {
    if (!artifactDetails) return;
    const wasExternal = isExternalOpen;
    setInternalModalMode(null);
    artifactDetails.onUpdate(values);
    if (wasExternal) {
      artifactDetails.onExternalConfirm?.(values);
    }
  };

  const handleModalCancel = () => {
    if (!artifactDetails) return;
    if (isExternalOpen) {
      artifactDetails.onExternalClose?.();
      return;
    }
    const wasCreate = internalModalMode === 'create';
    setInternalModalMode(null);
    if (wasCreate) {
      const cancelCreateHandler = artifactDetails.onCancelCreate || onClose || onBack;
      cancelCreateHandler?.();
    }
  };

  const hasTitleSlot = Boolean(titleNode || artifactDetails || title);
  const displayTitle = artifactDetails
    ? artifactDetails.name?.trim() ||
      artifactDetails.placeholder ||
      `Untitled ${artifactDetails.artifactType}`
    : title;
  const isDisplayPlaceholder = Boolean(
    artifactDetails && isPlaceholderArtifactName(artifactDetails.name, artifactDetails.artifactType)
  );
  const titleChipTooltip = artifactDetails
    ? artifactDetails.readOnly
      ? artifactDetails.description || displayTitle
      : artifactDetails.description?.trim()
        ? `${displayTitle} — ${artifactDetails.description.trim()} (Click to edit details)`
        : `Click to edit ${artifactDetails.artifactType.toLowerCase()} name & description`
    : undefined;

  return (
    <>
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

          {hasTitleSlot && builderName && (
            <span className="hidden md:inline text-zinc-300 dark:text-zinc-700 text-sm shrink-0">
              /
            </span>
          )}

          {/* Asset / Component Title */}
          <div className="flex items-center gap-1.5 min-w-0">
            {titleNode ? (
              titleNode
            ) : artifactDetails ? (
              artifactDetails.readOnly ? (
                <h1
                  className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-[220px] xl:max-w-[280px]"
                  title={titleChipTooltip}
                >
                  {displayTitle}
                </h1>
              ) : (
                <button
                  type="button"
                  onClick={handleTitleChipClick}
                  title={titleChipTooltip}
                  className={cn(
                    'group inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700/80 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer min-w-0 max-w-[240px] xl:max-w-[300px]',
                    isDisplayPlaceholder
                      ? 'text-zinc-400 dark:text-zinc-500 italic'
                      : 'text-zinc-900 dark:text-zinc-100'
                  )}
                >
                  <span className="text-sm font-semibold truncate">{displayTitle}</span>
                  <Pencil
                    size={12}
                    className="shrink-0 text-zinc-400 dark:text-zinc-500 opacity-50 group-hover:opacity-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all"
                  />
                </button>
              )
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

            {lifecycle && (
              <StudioLifecycleStatusPill
                lifecycle={lifecycle}
                onOpenHistory={() => setIsHistoryOpen(true)}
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

        {/* Right: Utility Cluster + Lifecycle + Primary Save + Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          {right}

          {onSave && (
            <BuilderSaveButton
              onClick={onSave}
              hasChanges={isDirty}
              isSaving={isSaving}
              disabled={saveDisabled}
              title={saveTitle}
            />
          )}

          {lifecycle && (
            <StudioLifecycleActions
              lifecycle={lifecycle}
              isHistoryOpen={isHistoryOpen}
              setIsHistoryOpen={setIsHistoryOpen}
              isDeployOpen={isDeployOpen}
              setIsDeployOpen={setIsDeployOpen}
              deployTargetVersionId={deployTargetVersionId}
              setDeployTargetVersionId={setDeployTargetVersionId}
              renderCustomDiff={renderLifecycleDiff}
            />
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

      {artifactDetails && !artifactDetails.onEditClick && (
        <StudioArtifactDetailsModal
          isOpen={isModalOpen}
          mode={activeModalMode}
          artifactType={artifactDetails.artifactType}
          icon={BuilderIcon}
          name={artifactDetails.name}
          description={artifactDetails.description}
          namePlaceholder={artifactDetails.namePlaceholder}
          descriptionPlaceholder={artifactDetails.descriptionPlaceholder}
          promptMessage={isExternalOpen ? artifactDetails.externalPromptMessage : null}
          extraFields={artifactDetails.extraFields}
          onConfirm={handleModalConfirm}
          onCancel={handleModalCancel}
        />
      )}
    </>
  );
};
