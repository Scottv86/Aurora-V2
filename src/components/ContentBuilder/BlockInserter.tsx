import React, { useState } from 'react';
import {
  Plus,
  Heading,
  Type,
  Layout,
  PenTool,
  Table,
  AlertCircle,
  Columns,
  MousePointerClick,
  Minus,
  Quote,
  Code,
  Target,
  Image as ImageIcon,
  Scissors,
  ArrowUpDown,
} from 'lucide-react';
import { ContentBlockType } from '../../types/platform';
import { CONTENT_BLOCK_REGISTRY } from './contentCompiler';
import { cn } from '../../lib/utils';

interface BlockInserterProps {
  index: number;
  onInsertBlock: (type: ContentBlockType, atIndex: number) => void;
  isDarkCanvas: boolean;
}

export const BLOCK_TYPE_ICONS: Record<ContentBlockType, React.ElementType> = {
  heading: Heading,
  text: Type,
  image: ImageIcon,
  letterhead: Layout,
  hero_banner: Layout,
  grid_2col: Columns,
  table_repeater: Table,
  global_metric: Target,
  callout: AlertCircle,
  button: MousePointerClick,
  signature_block: PenTool,
  quote: Quote,
  code: Code,
  divider: Minus,
  spacer: ArrowUpDown,
  page_break: Scissors,
};

export const BlockInserter: React.FC<BlockInserterProps> = ({
  index,
  onInsertBlock,
  isDarkCanvas,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="relative py-1 group/inserter z-20">
      <div className="flex items-center justify-center">
        <div
          className={cn(
            'h-px flex-1 transition-opacity duration-150',
            isOpen ? 'bg-indigo-500 opacity-100' : 'opacity-0 group-hover/inserter:opacity-100',
            isDarkCanvas ? 'bg-zinc-700' : 'bg-zinc-300'
          )}
        />

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            'px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all duration-150 flex items-center gap-1 cursor-pointer mx-2 shadow-xs',
            isOpen
              ? 'bg-indigo-600 text-white'
              : isDarkCanvas
                ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-indigo-600 opacity-0 group-hover/inserter:opacity-100'
                : 'bg-white text-zinc-600 hover:text-white hover:bg-indigo-600 border border-zinc-200 opacity-0 group-hover/inserter:opacity-100'
          )}
          title="Insert block here"
        >
          <Plus size={12} className={isOpen ? 'rotate-45 transition-transform' : ''} />
          <span>Add Block</span>
        </button>

        <div
          className={cn(
            'h-px flex-1 transition-opacity duration-150',
            isOpen ? 'bg-indigo-500 opacity-100' : 'opacity-0 group-hover/inserter:opacity-100',
            isDarkCanvas ? 'bg-zinc-700' : 'bg-zinc-300'
          )}
        />
      </div>

      {isOpen && (
        <div className="absolute left-1/2 -translate-x-1/2 top-8 z-50 w-80 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 shadow-xl space-y-2">
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 px-1">
            Insert a block
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-0.5">
            {CONTENT_BLOCK_REGISTRY.map((item) => {
              const Icon = BLOCK_TYPE_ICONS[item.type] || Type;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    onInsertBlock(item.type, index);
                    setIsOpen(false);
                  }}
                  className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-700 dark:hover:text-indigo-300 border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-left transition-colors text-zinc-700 dark:text-zinc-200 text-xs font-medium cursor-pointer group"
                >
                  <Icon
                    size={13}
                    className="text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0"
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
