import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Sliders,
  Type,
  Zap,
} from 'lucide-react';
import { ContentBlock } from '../../types/platform';
import { CONTENT_BLOCK_REGISTRY } from './contentCompiler';
import { BLOCK_TYPE_ICONS } from './BlockInserter';
import { cn } from '../../lib/utils';
import { BlockRenderer } from './BlockRenderer';

interface BlockItemProps {
  block: ContentBlock;
  index: number;
  totalBlocks: number;
  isSelected: boolean;
  isDarkCanvas: boolean;
  globalFont: string;
  brandLogoUrl?: string;
  onSelect: () => void;
  onUpdateData: (newData: Record<string, any>) => void;
  onUpdateStyles: (newStyles: Record<string, any>) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onOpenSettings: () => void;
  onInsertTag?: (tag: string) => void;
}

export const BlockItem: React.FC<BlockItemProps> = ({
  block,
  index,
  totalBlocks,
  isSelected,
  isDarkCanvas,
  globalFont,
  brandLogoUrl,
  onSelect,
  onUpdateData,
  onUpdateStyles,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onDelete,
  onOpenSettings,
  onInsertTag,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.45 : 1,
  };

  const Icon = BLOCK_TYPE_ICONS[block.type] || Type;
  const blockMeta = CONTENT_BLOCK_REGISTRY.find((b) => b.type === block.type);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={cn(
        'group relative rounded-xl transition-all duration-150 mb-2',
        isSelected
          ? 'ring-2 ring-indigo-500/80 bg-indigo-500/[0.02]'
          : 'hover:ring-1 hover:ring-zinc-300 dark:hover:ring-zinc-700',
        isDragging && 'shadow-xl ring-2 ring-indigo-600'
      )}
    >
      {/* Block Chrome Toolbar (Light/Dark Aware) */}
      <div
        className={cn(
          'flex items-center justify-between px-2.5 py-1 rounded-t-xl transition-opacity border-b',
          isSelected
            ? 'opacity-100 bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/25'
            : isDarkCanvas
              ? 'opacity-0 group-hover:opacity-100 bg-zinc-800/80 border-zinc-700/60'
              : 'opacity-0 group-hover:opacity-100 bg-zinc-100/90 border-zinc-200/80'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            {...attributes}
            {...listeners}
            className={cn(
              'cursor-grab active:cursor-grabbing p-1 rounded transition-colors',
              isDarkCanvas
                ? 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700/60'
                : 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/70'
            )}
            title="Drag to reorder"
          >
            <GripVertical size={13} />
          </div>

          <div
            className={cn(
              'flex items-center gap-1.5 text-[11px] font-medium truncate',
              isDarkCanvas ? 'text-zinc-300' : 'text-zinc-600'
            )}
          >
            <Icon size={12} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{blockMeta?.label || block.type.replace('_', ' ')}</span>

            {block.conditions?.enabled && (
              <span
                className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/30 text-[10px] font-medium cursor-pointer"
                title={`Visibility rule active (${block.conditions.rules?.length || 1} rule)`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSettings();
                }}
              >
                <Zap size={9} className="text-amber-500 fill-amber-500" />
                <span>Conditional</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            className={cn(
              'p-1 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer',
              isDarkCanvas
                ? 'text-zinc-400 hover:text-white hover:bg-zinc-700/60'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70'
            )}
            title="Move up"
          >
            <ArrowUp size={12} />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === totalBlocks - 1}
            className={cn(
              'p-1 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer',
              isDarkCanvas
                ? 'text-zinc-400 hover:text-white hover:bg-zinc-700/60'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70'
            )}
            title="Move down"
          >
            <ArrowDown size={12} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className={cn(
              'p-1 rounded transition-colors cursor-pointer',
              isDarkCanvas
                ? 'text-zinc-400 hover:text-indigo-300 hover:bg-zinc-700/60'
                : 'text-zinc-500 hover:text-indigo-600 hover:bg-indigo-50'
            )}
            title="Appearance & visibility rules"
          >
            <Sliders size={12} />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className={cn(
              'p-1 rounded transition-colors cursor-pointer',
              isDarkCanvas
                ? 'text-zinc-400 hover:text-white hover:bg-zinc-700/60'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70'
            )}
            title="Duplicate block"
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 rounded text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Delete block"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Block Body */}
      <div className="p-3">
        <BlockRenderer
          block={block}
          isDarkCanvas={isDarkCanvas}
          globalFont={globalFont}
          brandLogoUrl={brandLogoUrl}
          onUpdateData={onUpdateData}
          onUpdateStyles={onUpdateStyles}
          onInsertTag={onInsertTag}
        />
      </div>
    </div>
  );
};
