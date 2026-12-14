import React, { useState, useEffect, useRef, useCallback } from 'react';
import { LucideIcon, AlertCircle, Sparkles } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';
import { cn } from '../../../lib/utils';

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'new',
  'untitled',
  'new workflow',
  'untitled workflow',
  'new form',
  'untitled form',
  'new agent',
  'untitled agent',
  'new digital coworker',
  'untitled digital coworker',
  'new metric',
  'untitled metric',
  'new business metric',
  'new kpi',
  'untitled kpi',
  'new query',
  'untitled query',
  'new search',
  'untitled search',
  'new rule',
  'untitled rule',
  'new validation',
  'untitled validation',
  'new validation rule',
  'untitled validation rule',
  'new role',
  'untitled role',
  'new page',
  'untitled page',
  'new report',
  'untitled report',
  'new connector',
  'untitled connector',
  'new queue',
  'untitled queue',
  'new work queue',
  'untitled work queue',
  'new automation',
  'untitled automation',
  'new list',
  'untitled list',
  'new solution',
  'untitled solution',
  'new test suite',
  'untitled test suite',
  'new module',
  'untitled module',
  'new custom module',
  'new content',
  'untitled content',
  'new template',
  'untitled template',
  'new document',
  'untitled document',
  'new brand',
  'untitled brand',
  'new site',
  'untitled site',
]);

/**
 * Returns true if the given artifact name is empty or a generic default placeholder
 * (e.g. "New Workflow", "Untitled Query"). Allows real names like "New Employee Onboarding".
 */
export function isPlaceholderArtifactName(name?: string | null, artifactType?: string): boolean {
  const normalized = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return true;
  if (GENERIC_PLACEHOLDER_NAMES.has(normalized)) return true;
  if (artifactType) {
    const typeLower = artifactType.trim().toLowerCase();
    if (
      normalized === `new ${typeLower}` ||
      normalized === `untitled ${typeLower}` ||
      normalized === typeLower
    ) {
      return true;
    }
  }
  return false;
}

export interface StudioArtifactDetailsValues {
  name: string;
  description: string;
}

export interface StudioArtifactDetailsModalProps {
  isOpen: boolean;
  /** 'create' when launching a brand-new unnamed artifact; 'edit' when updating details from the header */
  mode: 'create' | 'edit';
  /** Human-readable artifact noun, e.g. "Workflow", "Agent", "Metric", "Query", "Form" */
  artifactType: string;
  /** Optional Lucide icon shown in the modal header */
  icon?: LucideIcon;
  /** Current artifact name */
  name: string;
  /** Current artifact description */
  description?: string;
  /** Optional custom placeholder for the Name input */
  namePlaceholder?: string;
  /** Optional custom placeholder for the Description textarea */
  descriptionPlaceholder?: string;
  /** Optional banner message (e.g. when triggered by the Save/Publish safety net) */
  promptMessage?: string | null;
  /** Optional studio-specific identity fields rendered below Description */
  extraFields?: React.ReactNode;
  /** Called with trimmed { name, description } when user confirms */
  onConfirm: (values: StudioArtifactDetailsValues) => void;
  /** Called when user cancels or presses Esc */
  onCancel: () => void;
  /** Whether clicking outside the modal closes it (defaults to true in 'edit', false in 'create') */
  closeOnBackdropClick?: boolean;
}

export const StudioArtifactDetailsModal: React.FC<StudioArtifactDetailsModalProps> = ({
  isOpen,
  mode,
  artifactType,
  icon: Icon,
  name,
  description = '',
  namePlaceholder,
  descriptionPlaceholder,
  promptMessage,
  extraFields,
  onConfirm,
  onCancel,
  closeOnBackdropClick,
}) => {
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const lowerType = artifactType.toLowerCase();

  // Sync draft values whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    const initialName =
      mode === 'create' && isPlaceholderArtifactName(name, artifactType)
        ? ''
        : (name || '');
    setDraftName(initialName);
    setDraftDescription(description || '');
    setError(null);

    // Focus name input once modal animates in
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
      if (mode === 'edit' && initialName) {
        nameInputRef.current?.select();
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, mode, name, description, artifactType]);

  const validateName = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return `Please enter a name for this ${lowerType}.`;
    }
    if (isPlaceholderArtifactName(trimmed, artifactType)) {
      return `Please use a more specific name than "${trimmed}".`;
    }
    return null;
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const validationError = validateName(draftName);
    if (validationError) {
      setError(validationError);
      nameInputRef.current?.focus();
      return;
    }
    onConfirm({
      name: draftName.trim(),
      description: draftDescription.trim(),
    });
  };

  const resolvedCloseOnBackdrop =
    closeOnBackdropClick !== undefined ? closeOnBackdropClick : mode === 'edit';

  const modalTitle =
    mode === 'create' ? `New ${artifactType}` : `${artifactType} Details`;
  const modalSubtitle =
    mode === 'create'
      ? `Give your ${lowerType} a clear name and description before you start building.`
      : `Update the name and description for this ${lowerType}.`;

  const submitLabel =
    mode === 'create'
      ? 'Continue to Studio'
      : promptMessage
        ? 'Save & Continue'
        : 'Update Details';

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onCancel}
      closeOnBackdropClick={resolvedCloseOnBackdrop}
      className="max-w-lg"
    >
      <AuroraModalHeader
        title={modalTitle}
        subtitle={modalSubtitle}
        icon={Icon ? <Icon size={18} /> : <Sparkles size={18} />}
        tone="indigo"
        onClose={onCancel}
      />

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="p-6 space-y-4 overflow-y-auto max-h-[70vh] custom-scrollbar">
          {promptMessage && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{promptMessage}</span>
            </div>
          )}

          {/* Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="studio-artifact-name-input"
              className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              <span>
                {artifactType} Name <span className="text-rose-500">*</span>
              </span>
              <span className="text-[11px] font-normal text-zinc-400">Required</span>
            </label>
            <input
              ref={nameInputRef}
              id="studio-artifact-name-input"
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={namePlaceholder || `e.g. Customer Onboarding ${artifactType}`}
              maxLength={120}
              className={cn(
                'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white border transition-all focus:outline-none focus:ring-2',
                error
                  ? 'border-rose-400 dark:border-rose-500/70 focus:ring-rose-500/20'
                  : 'border-zinc-200 dark:border-zinc-700/80 focus:border-indigo-500 focus:ring-indigo-500/20'
              )}
            />
            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5 pt-0.5">
                <AlertCircle size={12} className="shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label
              htmlFor="studio-artifact-description-input"
              className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              <span>Description</span>
              <span className="text-[11px] font-normal text-zinc-400">Optional · Recommended</span>
            </label>
            <textarea
              id="studio-artifact-description-input"
              rows={3}
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              placeholder={
                descriptionPlaceholder ||
                `Describe what this ${lowerType} does, who uses it, or when it runs...`
              }
              maxLength={600}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-700/80 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all resize-none leading-relaxed"
            />
          </div>

          {/* Optional studio-specific identity fields */}
          {extraFields && (
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
              {extraFields}
            </div>
          )}
        </div>

        <AuroraModalFooter showEscHint={true}>
          <button
            type="button"
            onClick={onCancel}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            {submitLabel}
          </button>
        </AuroraModalFooter>
      </form>
    </AuroraModal>
  );
};

/**
 * Reusable guard hook for studios to intercept Save / Publish when the artifact
 * still has a blank or generic placeholder name, prompting the Details modal
 * and seamlessly resuming the action once named.
 */
export function useArtifactDetailsGuard(artifactType: string, currentName: string) {
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [promptMessage, setPromptMessage] = useState<string | null>(null);
  const pendingActionRef = useRef<((values: StudioArtifactDetailsValues) => void) | null>(null);

  const ensureNamed = useCallback(
    (
      actionVerb: string,
      proceed: (override?: StudioArtifactDetailsValues) => void
    ): boolean => {
      if (isPlaceholderArtifactName(currentName, artifactType)) {
        setPromptMessage(`Give this ${artifactType.toLowerCase()} a name before ${actionVerb}.`);
        pendingActionRef.current = (values) => proceed(values);
        setIsPromptOpen(true);
        return false;
      }
      proceed();
      return true;
    },
    [artifactType, currentName]
  );

  const handleGuardConfirm = useCallback((values: StudioArtifactDetailsValues) => {
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    setIsPromptOpen(false);
    setPromptMessage(null);
    if (pending) {
      pending(values);
    }
  }, []);

  const handleGuardClose = useCallback(() => {
    pendingActionRef.current = null;
    setIsPromptOpen(false);
    setPromptMessage(null);
  }, []);

  return {
    isGuardOpen: isPromptOpen,
    guardPromptMessage: promptMessage,
    ensureNamed,
    handleGuardConfirm,
    handleGuardClose,
  };
}
