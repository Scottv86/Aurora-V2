import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronRight,
  Search,
  Plus,
  SlidersHorizontal,
  X,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';
import { SolutionArtifact, SolutionComponentColumn } from '../../../types/solutions';
import {
  SOLUTION_COMPONENT_CATALOG,
  getComponentMeta,
  normalizeArtifactType,
} from './solutionComponentCatalog';
import { SolutionAuditFindingUI } from './SolutionComponentsGrid';
import { cn } from '../../../lib/utils';

export const PREVIEWABLE_ARTIFACT_TYPES = new Set([
  'MODULE',
  'FORM',
  'PAGE',
  'QUEUE',
  'REPORT',
  'SITE',
]);

export function isArtifactPreviewable(artifact: SolutionArtifact): boolean {
  if (artifact.id.startsWith('art_spec_') || artifact.name.toLowerCase() === 'solution design') {
    return false;
  }
  return PREVIEWABLE_ARTIFACT_TYPES.has(normalizeArtifactType(artifact.type));
}

const COLUMN_ACCENT: Record<SolutionComponentColumn, string> = {
  INTERFACES_OUTPUTS: 'text-sky-600 dark:text-sky-400',
  DATA_LOGIC: 'text-indigo-600 dark:text-indigo-400',
  PROCESS_AI: 'text-violet-600 dark:text-violet-400',
};

export interface SolutionExplorerTreeProps {
  artifacts: SolutionArtifact[];
  activeCanvasTab: 'preview' | 'map';
  selectedId: string | null;
  onSelectArtifact: (artifact: SolutionArtifact) => void;
  onEditInBuilder: (artifact: SolutionArtifact) => void;
  onOpenAddModal: () => void;
  onClose: () => void;
  auditFindings?: SolutionAuditFindingUI[];
}

export const SolutionExplorerTree: React.FC<SolutionExplorerTreeProps> = ({
  artifacts,
  activeCanvasTab,
  selectedId,
  onSelectArtifact,
  onEditInBuilder,
  onOpenAddModal,
  onClose,
  auditFindings = [],
}) => {
  const [query, setQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const findingsByArtifactId = useMemo(() => {
    const map = new Map<string, 'CRITICAL' | 'WARNING' | 'SUGGESTION'>();
    for (const f of auditFindings) {
      if (!f.artifactId) continue;
      const prev = map.get(f.artifactId);
      if (
        !prev ||
        f.severity === 'CRITICAL' ||
        (f.severity === 'WARNING' && prev === 'SUGGESTION')
      ) {
        map.set(f.artifactId, f.severity);
      }
    }
    return map;
  }, [auditFindings]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = artifacts.filter((art) => {
      if (art.id.startsWith('art_spec_') || art.name.toLowerCase() === 'solution design') {
        return false;
      }
      if (!q) return true;
      const meta = getComponentMeta(art.type);
      return (
        art.name.toLowerCase().includes(q) ||
        meta.singularLabel.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q)
      );
    });

    const buckets = new Map<
      string,
      { id: string; title: string; items: SolutionArtifact[] }
    >();

    // Preserve canonical builder order from SOLUTION_COMPONENT_CATALOG
    for (const entry of SOLUTION_COMPONENT_CATALOG) {
      buckets.set(entry.type, {
        id: entry.type,
        title: entry.label,
        items: [],
      });
    }

    for (const art of filtered) {
      const normalized = normalizeArtifactType(art.type);
      const meta = getComponentMeta(normalized);
      let bucket = buckets.get(meta.type);
      if (!bucket) {
        bucket = { id: meta.type, title: meta.label, items: [] };
        buckets.set(meta.type, bucket);
      }
      bucket.items.push(art);
    }

    return Array.from(buckets.values()).filter((g) => g.items.length > 0);
  }, [artifacts, query]);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className="w-full h-full bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 select-none">
      {/* Aligned 48px Header Row */}
      <div className="h-12 px-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tree..."
            className="w-full h-8 pl-8 pr-7 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenAddModal}
          className="h-8 w-8 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:text-indigo-600 dark:hover:text-indigo-400 text-zinc-500 dark:text-zinc-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="Add Component"
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-7 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="Hide Solution Explorer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-3 custom-scrollbar">
        {artifacts.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              No components yet.
            </p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <Plus size={12} />
              <span>Add first component</span>
            </button>
          </div>
        ) : grouped.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              No matching components.
            </p>
          </div>
        ) : (
          grouped.map((group) => {
            const isCollapsed = !!collapsedGroups[group.id];
            return (
              <div key={group.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-1.5 py-1 rounded-md text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight size={12} className="shrink-0" />
                    ) : (
                      <ChevronDown size={12} className="shrink-0" />
                    )}
                    <span className="truncate">{group.title}</span>
                  </span>
                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 shrink-0">
                    {group.items.length}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pl-2 space-y-0.5 pt-0.5">
                        {group.items.map((art) => {
                          const meta = getComponentMeta(art.type);
                          const Icon = meta.icon;
                          const isSelected = selectedId === art.id;
                          const severity = findingsByArtifactId.get(art.id);
                          const previewable = isArtifactPreviewable(art);

                          return (
                            <div
                              key={art.id}
                              className={cn(
                                'group flex items-center gap-1 rounded-lg pr-1 transition-colors',
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectArtifact(art)}
                                className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left cursor-pointer"
                                title={
                                  activeCanvasTab === 'preview'
                                    ? previewable
                                      ? `Preview ${art.name}`
                                      : `Edit ${art.name} in ${meta.singularLabel} Builder`
                                    : `Focus ${art.name} on Map`
                                }
                              >
                                <Icon
                                  size={13}
                                  className={cn(
                                    'shrink-0',
                                    isSelected
                                      ? 'text-indigo-600 dark:text-indigo-400'
                                      : COLUMN_ACCENT[meta.column]
                                  )}
                                />
                                <span className="text-xs font-medium truncate flex-1">
                                  {art.name}
                                </span>
                                {severity === 'CRITICAL' && (
                                  <AlertCircle size={12} className="text-rose-500 shrink-0" />
                                )}
                                {severity === 'WARNING' && (
                                  <AlertTriangle size={12} className="text-amber-500 shrink-0" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditInBuilder(art);
                                }}
                                className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-zinc-900 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                                title={`Edit in ${meta.singularLabel} Builder`}
                              >
                                <SlidersHorizontal size={11} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
