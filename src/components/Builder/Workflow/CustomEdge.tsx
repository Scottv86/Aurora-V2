import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
} from '@xyflow/react';
import { Plus, RotateCcw } from 'lucide-react';
import { cn } from '../../../lib/utils';

export const CustomWorkflowEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  label,
  selected,
  data,
}: any) => {
  const isBackEdge = Boolean(data?.isBackEdge);
  const isDropTarget = Boolean(data?.isDropTarget);
  const readOnly = Boolean(data?.readOnly);

  let edgePath = '';
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (isBackEdge) {
    // Route loop-back edges (e.g., Rejected -> Draft) cleanly around the right margin
    const offsetX = Math.max(sourceX, targetX) + 190;
    edgePath = `M ${sourceX} ${sourceY} C ${offsetX} ${sourceY + 40}, ${offsetX} ${targetY - 40}, ${targetX} ${targetY}`;
    labelX = offsetX - 30;
    labelY = (sourceY + targetY) / 2;
  } else {
    const [path, lx, ly] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetPosition,
      targetX,
      targetY,
      borderRadius: 16,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  }

  const displayLabel =
    (typeof label === 'string' && label.trim()) ||
    (data?.actionButtonLabel && String(data.actionButtonLabel).trim()) ||
    '';

  const variantClasses =
    data?.buttonVariant === 'success'
      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : data?.buttonVariant === 'destructive'
        ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
        : selected
          ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-400'
          : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700';

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          strokeWidth: selected || isDropTarget ? 2.5 : 1.75,
          stroke: isDropTarget
            ? '#6366f1'
            : selected
              ? '#6366f1'
              : isBackEdge
                ? '#a1a1aa'
                : undefined,
          strokeDasharray: isBackEdge ? '6 4' : undefined,
        }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan flex items-center gap-1.5"
        >
          {/* Condition / Transition Label Pill */}
          {displayLabel && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                data?.onSelectEdge?.(id);
              }}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border shadow-2xs transition-colors max-w-[160px] truncate cursor-pointer',
                variantClasses
              )}
              title={displayLabel}
            >
              {isBackEdge && <RotateCcw size={9} className="shrink-0 opacity-70" />}
              <span className="truncate">{displayLabel}</span>
            </button>
          )}

          {/* Always-accessible "+" Insertion Button (or glowing Drop Target) */}
          {!readOnly && !isBackEdge && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                data?.onOpenInsertPicker?.(id, rect.left + rect.width / 2, rect.bottom);
              }}
              className={cn(
                'flex items-center justify-center rounded-full border transition-all cursor-pointer shadow-xs',
                isDropTarget
                  ? 'px-2.5 h-6 gap-1 bg-indigo-600 border-indigo-500 text-white text-[10px] font-semibold scale-110 shadow-md ring-4 ring-indigo-500/20'
                  : 'w-5 h-5 bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:w-6 hover:h-6 hover:bg-indigo-600 hover:border-indigo-600 hover:text-white'
              )}
              title="Insert step here"
            >
              <Plus size={11} />
              {isDropTarget && <span>Drop here</span>}
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
