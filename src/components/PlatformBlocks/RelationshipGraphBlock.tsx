import React, { useMemo } from 'react';
import { Network } from 'lucide-react';
import { RelationshipGraph } from '../Platform/RelationshipGraph';
import type { PlatformBlockRuntimeProps, RelationshipGraphBlockConfig } from './types';

export const RelationshipGraphBlock: React.FC<PlatformBlockRuntimeProps> = ({
  field,
  recordId,
  recordData,
  editMode,
}) => {
  const cfg: RelationshipGraphBlockConfig =
    (field.relationshipGraphConfig as RelationshipGraphBlockConfig) || {};
  const heightPx = cfg.heightPx ?? 340;

  const { rootId, rootName } = useMemo(() => {
    const rawParty = cfg.partyFieldId ? recordData?.[cfg.partyFieldId] : undefined;
    if (rawParty && typeof rawParty === 'object') {
      return {
        rootId: rawParty.id || rawParty.value || recordId,
        rootName: rawParty.name || rawParty.label || recordData?.name || recordData?.title || 'Entity',
      };
    }
    if (typeof rawParty === 'string' && rawParty) {
      return {
        rootId: rawParty,
        rootName: recordData?.client_name || recordData?.name || 'Entity',
      };
    }
    return {
      rootId: recordId,
      rootName: recordData?.name || recordData?.title || recordData?._record_key || 'Record',
    };
  }, [cfg.partyFieldId, recordData, recordId]);

  if (editMode) {
    return (
      <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Network size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {field.label || 'Relationship Graph'}
              </div>
              <div className="text-[10px] text-zinc-500">
                Directory Network • Interactive Force-Directed Entity Map ({heightPx}px)
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-sky-500/15 text-sky-700 dark:text-sky-300">
            Directory
          </span>
        </div>
        <div className="h-16 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-center gap-6">
          <div className="w-3 h-3 rounded-full bg-indigo-500" />
          <div className="w-8 h-px bg-zinc-300 dark:bg-zinc-700" />
          <div className="w-4 h-4 rounded-full bg-sky-500 ring-4 ring-sky-500/20" />
          <div className="w-8 h-px bg-zinc-300 dark:bg-zinc-700" />
          <div className="w-3 h-3 rounded-full bg-emerald-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Network size={15} />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white">
              {field.label || 'Relationship Graph'}
            </div>
            <div className="text-[10px] text-zinc-500">
              Connected People, Organisations & Linked Entities
            </div>
          </div>
        </div>
      </div>
      <div style={{ height: `${heightPx}px` }} className="w-full relative">
        <RelationshipGraph rootId={rootId} rootName={rootName} />
      </div>
    </div>
  );
};
