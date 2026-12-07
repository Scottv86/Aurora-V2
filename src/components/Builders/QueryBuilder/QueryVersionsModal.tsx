import React from 'react';
import { History, RotateCcw, Code, Clock } from 'lucide-react';
import { QueryVersionSnapshot } from '../../../types/queryBuilder';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../../UI/AuroraModal';

interface QueryVersionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  queryName: string;
  versions: QueryVersionSnapshot[];
  currentSql: string;
  onRestore: (version: QueryVersionSnapshot) => void;
  isRestoring?: boolean;
}

export const QueryVersionsModal: React.FC<QueryVersionsModalProps> = ({
  isOpen,
  onClose,
  queryName,
  versions,
  currentSql,
  onRestore,
  isRestoring = false,
}) => {
  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-3xl max-h-[82vh]">
      <AuroraModalHeader
        title="Version History"
        subtitle={`Published snapshots for ${queryName}`}
        badge={`${versions.length} ${versions.length === 1 ? 'version' : 'versions'}`}
        icon={<History size={16} />}
        tone="indigo"
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-3">
        {versions.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 space-y-2">
            <History size={22} className="mx-auto text-zinc-400" />
            <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">No published versions yet</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              Publish this query to automatically create a version snapshot you can compare or restore at any time.
            </p>
          </div>
        ) : (
          versions.map((v, idx) => {
            const isSameAsCurrent = (v.sql || '').trim() === (currentSql || '').trim();
            return (
              <div
                key={v.id}
                className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                      {v.tag || `v${v.versionNumber}`}
                    </span>
                    {idx === 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                        Latest
                      </span>
                    )}
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                      <Clock size={11} />
                      {new Date(v.createdAt).toLocaleString()}
                    </span>
                    {v.createdBy && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500">· {v.createdBy}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isRestoring || isSameAsCurrent}
                    onClick={() => onRestore(v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>{isSameAsCurrent ? 'Current' : 'Restore'}</span>
                  </button>
                </div>

                <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-2.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300 overflow-x-auto max-h-36">
                  <pre className="whitespace-pre-wrap">{v.sql}</pre>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <Code size={11} />
                    Mode: {v.queryMode === 'visual' ? 'Visual Builder' : 'SQL'}
                  </span>
                  <span>·</span>
                  <span>{Array.isArray(v.parameters) ? v.parameters.length : 0} parameters</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <AuroraModalFooter>
        <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
          Close
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
