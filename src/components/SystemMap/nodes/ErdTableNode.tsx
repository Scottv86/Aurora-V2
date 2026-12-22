import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Layers, Key, Link2 } from 'lucide-react';

export const ErdTableNode: React.FC<{ data: any }> = ({ data }) => {
  const { module } = data;
  const fields =
    Array.isArray((module as any)?.layout) && (module as any).layout.length > 0
      ? (module as any).layout
      : (module as any)?.schema?.fields || [];

  return (
    <div className="bg-white dark:bg-zinc-900 border-2 border-zinc-200 dark:border-zinc-800 hover:border-indigo-500 dark:hover:border-indigo-500 rounded-2xl shadow-xl min-w-[260px] overflow-hidden transition-all text-xs font-sans">
      <Handle
        type="target"
        position={Position.Left}
        className="w-2.5 h-2.5 bg-indigo-500 border-2 border-white dark:border-zinc-900 !rounded-full"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="w-2.5 h-2.5 bg-indigo-500 border-2 border-white dark:border-zinc-900 !rounded-full"
      />

      {/* Table Header */}
      <div className="p-3 bg-gradient-to-r from-zinc-100 to-zinc-50 dark:from-zinc-800/80 dark:to-zinc-800/40 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Layers size={14} />
          </div>
          <div>
            <h4 className="font-black text-zinc-900 dark:text-white leading-tight">{module.name}</h4>
            <span className="text-[10px] text-zinc-400 font-mono">{String(module.id).slice(-6)}</span>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
          {fields.length + 1} cols
        </span>
      </div>

      {/* Field List */}
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60 max-h-64 overflow-y-auto">
        <div className="px-3 py-1.5 flex items-center justify-between bg-amber-500/5">
          <div className="flex items-center gap-1.5">
            <Key size={11} className="text-amber-500" />
            <span className="font-bold text-zinc-900 dark:text-zinc-100">id</span>
          </div>
          <span className="font-mono text-[10px] text-zinc-400 font-semibold">CUID (PK)</span>
        </div>

        {fields.map((f: any, idx: number) => {
          const isLookup =
            f.type === 'lookup' ||
            f.type === 'relationship' ||
            f.type === 'sub_module' ||
            f.type === 'relationship_m2m';
          return (
            <div
              key={idx}
              className="px-3 py-1.5 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {isLookup ? (
                  <Link2 size={11} className="text-indigo-500 shrink-0" />
                ) : (
                  <div className="w-1.5 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700 shrink-0" />
                )}
                <span
                  className={`truncate font-medium ${
                    isLookup
                      ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {f.name || f.label}
                </span>
              </div>
              <span className="font-mono text-[10px] text-zinc-400 ml-2 shrink-0">
                {f.type || 'text'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
