import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Copy,
  Trash2,
  GripVertical,
  Plus,
  Filter,
  ArrowRightLeft,
  ChevronRight,
  Clock,
  XCircle,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { ACTION_COLOR_CLASSES } from '../../../lib/actionLibrary';
import { StepSummaryInfo } from './automationHelpers';

export interface AutomationStepCardProps {
  roleLabel: string;
  roleTone: 'trigger' | 'filter' | 'action';
  summaryInfo: StepSummaryInfo;
  isSelected: boolean;
  onSelect: () => void;
  /** Optional simulation result badge for this step */
  simStatus?: string | null;
  /** Optional secondary tag (e.g. "3 retries" or "Continue on error") */
  metaBadge?: string | null;
  /** When true, step is muted/skipped during execution */
  disabled?: boolean;
  /** Action-specific handlers */
  onChangeTrigger?: () => void;
  onToggleDisabled?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  /** Drag-and-drop support for action cards */
  draggable?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}

const ROLE_BADGE_STYLES: Record<'trigger' | 'filter' | 'action', string> = {
  trigger: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/30',
  filter: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
  action: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700',
};

export const AutomationStepCard: React.FC<AutomationStepCardProps> = ({
  roleLabel,
  roleTone,
  summaryInfo,
  isSelected,
  onSelect,
  simStatus,
  metaBadge,
  disabled = false,
  onChangeTrigger,
  onToggleDisabled,
  onDuplicate,
  onDelete,
  draggable,
  isDragging,
  isDragOver,
  onDragStart,
  onDragOver,
  onDragEnd,
}) => {
  const Icon = summaryInfo.icon;
  const iconTone = ACTION_COLOR_CLASSES[summaryInfo.color] || ACTION_COLOR_CLASSES.indigo;

  const normalizedSim = simStatus ? String(simStatus).toUpperCase() : null;
  const simIsSuccess =
    normalizedSim && ['SUCCESS', 'SIMULATED', 'PASSED', 'SIMULATED_WRITE'].includes(normalizedSim);
  const simIsSkipped = normalizedSim && ['SKIPPED', 'WAITING'].includes(normalizedSim);

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'group relative w-full bg-white dark:bg-zinc-900 rounded-2xl border transition-all duration-150 cursor-pointer select-none',
        isSelected
          ? 'border-indigo-500 dark:border-indigo-400 ring-4 ring-indigo-500/10 shadow-sm'
          : 'border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-2xs hover:shadow-xs',
        disabled && 'opacity-60 border-dashed bg-zinc-50/70 dark:bg-zinc-900/50',
        isDragging && 'opacity-35 border-dashed border-indigo-400',
        isDragOver && !isDragging && 'border-t-2 border-t-indigo-500 translate-y-0.5'
      )}
    >
      <div className="px-4 py-3.5 flex items-center gap-3.5">
        {/* Optional Drag Handle for Actions */}
        {draggable && (
          <div
            className="text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-400 dark:group-hover:text-zinc-500 cursor-grab active:cursor-grabbing -ml-1.5 transition-colors shrink-0"
            title="Drag to reorder"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical size={15} />
          </div>
        )}

        {/* Step Icon Tile */}
        <div
          className={cn(
            'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-[1.02]',
            iconTone
          )}
        >
          <Icon size={18} />
        </div>

        {/* Main Content: Role Pill + Status + Title + Plain-English Summary */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                'inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold tracking-wide',
                ROLE_BADGE_STYLES[roleTone]
              )}
            >
              {roleLabel}
            </span>

            {disabled ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-[10px] font-medium">
                <PauseCircle size={10} />
                <span>Muted</span>
              </span>
            ) : normalizedSim ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium',
                  simIsSuccess
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : simIsSkipped
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                    : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400'
                )}
              >
                {simIsSuccess ? (
                  <CheckCircle2 size={10} />
                ) : simIsSkipped ? (
                  <Clock size={10} />
                ) : (
                  <XCircle size={10} />
                )}
                <span>{normalizedSim.replace(/_/g, ' ')}</span>
              </span>
            ) : summaryInfo.status === 'incomplete' ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                <AlertCircle size={10} />
                <span>{summaryInfo.missingHint || 'Needs setup'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={11} />
                <span className="hidden sm:inline">Ready</span>
              </span>
            )}

            {metaBadge && (
              <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 truncate">
                · {metaBadge}
              </span>
            )}
          </div>

          <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 mt-1 truncate">
            {summaryInfo.title}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
            {summaryInfo.summary}
          </p>
        </div>

        {/* Right Quick Actions (quiet at rest, crisp on hover/selected) */}
        <div className="flex items-center gap-1 shrink-0">
          {onChangeTrigger && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeTrigger();
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 transition-all cursor-pointer"
              title="Change trigger event"
            >
              <ArrowRightLeft size={11} />
              <span className="hidden sm:inline">Change</span>
            </button>
          )}

          {onToggleDisabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleDisabled();
              }}
              className={cn(
                'p-1.5 rounded-lg transition-all cursor-pointer',
                disabled
                  ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10'
              )}
              title={disabled ? 'Unmute step (enable)' : 'Mute step (skip without deleting)'}
            >
              {disabled ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
            </button>
          )}

          {onDuplicate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDuplicate();
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-all cursor-pointer"
              title="Duplicate step"
            >
              <Copy size={13} />
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all cursor-pointer"
              title="Remove step"
            >
              <Trash2 size={13} />
            </button>
          )}

          <ChevronRight
            size={15}
            className={cn(
              'ml-0.5 transition-all',
              isSelected
                ? 'text-indigo-500 translate-x-0.5'
                : 'text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-400 dark:group-hover:text-zinc-500'
            )}
          />
        </div>
      </div>
    </div>
  );
};

interface FlowConnectorProps {
  onInsertAction?: () => void;
  /** When true (right below Trigger and no Filter exists yet), offers a subtle "+ Add filter" pill anchored right of the centered + button */
  showAddFilter?: boolean;
  onAddFilter?: () => void;
  insertTitle?: string;
  /** Highlights the + button when the user is currently picking a step for this slot */
  isPickingHere?: boolean;
  /** Shows a subtle downward directional arrowhead at the bottom of the connector */
  showArrow?: boolean;
  /** For the final connector before "+ Add step", omit the redundant + circle */
  hidePlusButton?: boolean;
}

export const FlowConnector: React.FC<FlowConnectorProps> = ({
  onInsertAction,
  showAddFilter = false,
  onAddFilter,
  insertTitle = 'Insert step here',
  isPickingHere = false,
  showArrow = true,
  hidePlusButton = false,
}) => {
  return (
    <div className="relative flex flex-col items-center">
      <div className="w-px h-4 bg-zinc-300 dark:bg-zinc-700" />

      {!hidePlusButton && onInsertAction && (
        <div className="relative flex items-center justify-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInsertAction();
            }}
            title={insertTitle}
            className={cn(
              'w-6 h-6 rounded-full border flex items-center justify-center shadow-2xs transition-all cursor-pointer',
              isPickingHere
                ? 'bg-indigo-600 border-indigo-600 text-white ring-4 ring-indigo-500/20 scale-110'
                : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 dark:hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400'
            )}
          >
            <Plus size={13} />
          </button>

          {showAddFilter && onAddFilter && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddFilter();
              }}
              className="absolute left-full ml-2.5 whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/60 text-[11px] font-medium text-zinc-500 hover:text-amber-700 dark:hover:text-amber-400 shadow-2xs transition-all cursor-pointer"
              title="Only continue if conditions match"
            >
              <Filter size={10} />
              <span>Add filter</span>
            </button>
          )}
        </div>
      )}

      {!hidePlusButton && <div className="w-px h-3.5 bg-zinc-300 dark:bg-zinc-700" />}

      {showArrow && (
        <svg
          width="10"
          height="6"
          viewBox="0 0 10 6"
          className="text-zinc-300 dark:text-zinc-700 -mt-0.5 shrink-0"
          aria-hidden="true"
        >
          <path d="M5 6L0 0H10L5 6Z" fill="currentColor" />
        </svg>
      )}
    </div>
  );
};
