import { NodeResizer } from '@xyflow/react';
import { cn } from '../../../lib/utils';
import { Layout } from 'lucide-react';

export const CustomWorkflowZone = ({ data, selected, id: _id }: any) => {
  const colorMap: Record<string, { border: string; bg: string; solidBg: string; line: string; corner: string }> = {
    indigo: { border: 'border-indigo-500/50', bg: 'bg-indigo-500/5', solidBg: 'bg-indigo-500', line: 'border-indigo-500', corner: 'border-indigo-500/20' },
    emerald: { border: 'border-emerald-500/50', bg: 'bg-emerald-500/5', solidBg: 'bg-emerald-500', line: 'border-emerald-500', corner: 'border-emerald-500/20' },
    amber: { border: 'border-amber-500/50', bg: 'bg-amber-500/5', solidBg: 'bg-amber-500', line: 'border-amber-500', corner: 'border-amber-500/20' },
    rose: { border: 'border-rose-500/50', bg: 'bg-rose-500/5', solidBg: 'bg-rose-500', line: 'border-rose-500', corner: 'border-rose-500/20' },
    violet: { border: 'border-violet-500/50', bg: 'bg-violet-500/5', solidBg: 'bg-violet-500', line: 'border-violet-500', corner: 'border-violet-500/20' },
    zinc: { border: 'border-zinc-500/50', bg: 'bg-zinc-500/5', solidBg: 'bg-zinc-500', line: 'border-zinc-500', corner: 'border-zinc-500/20' },
  };

  const accentColor = data.color || 'indigo';
  const palette = colorMap[accentColor] || colorMap.indigo;

  return (
    <div className={cn(
      "h-full w-full rounded-[40px] transition-all duration-500",
      "border-2 border-dashed",
      palette.border,
      palette.bg,
      selected && "ring-4 ring-indigo-500/10"
    )}>
      <NodeResizer 
        minWidth={300} 
        minHeight={200} 
        isVisible={selected} 
        lineClassName={palette.line} 
        handleClassName="h-3 w-3 bg-white border-2 border-indigo-500 rounded-full"
      />
      
      {/* Zone Header */}
      <div className="absolute -top-10 left-0 flex items-center gap-2 px-4 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl">
        <div className={cn(
          "p-1.5 rounded-lg text-white",
          palette.solidBg
        )}>
          <Layout size={12} />
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
          {data.label || 'Stage Group'}
        </span>
      </div>

      {/* Decorative Corner Accents */}
      <div className={cn("absolute top-6 left-6 w-12 h-12 border-t-4 border-l-4 opacity-40 rounded-tl-2xl", palette.corner)} />
      <div className={cn("absolute bottom-6 right-6 w-12 h-12 border-b-4 border-r-4 opacity-40 rounded-br-2xl", palette.corner)} />
    </div>
  );
};


