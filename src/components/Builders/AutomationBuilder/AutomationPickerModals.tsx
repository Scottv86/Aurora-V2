import React, { useState } from 'react';
import { Zap, Plus, Search, X, Filter, ArrowLeft, Check } from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  ACTION_COLOR_CLASSES,
  getActionCategoriesForScope,
  getActionsForScope,
} from '../../../lib/actionLibrary';
import { TRIGGER_CATALOG, TRIGGER_CATEGORIES } from './automationHelpers';

const ACTION_CATALOG = getActionsForScope('automation');
const AUTOMATION_ACTION_CATEGORIES = getActionCategoriesForScope('automation');

export interface TriggerPickerPanelProps {
  currentTriggerType: string;
  onSelect: (triggerId: string) => void;
  onBack: () => void;
}

/**
 * In-panel Trigger Browser rendered inside the Right Inspector.
 * Keeps the canvas 100% visible with zero full-screen modal dimming.
 */
export const TriggerPickerPanel: React.FC<TriggerPickerPanelProps> = ({
  currentTriggerType,
  onSelect,
  onBack,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');

  const filtered = TRIGGER_CATALOG.filter((t) => {
    const matchesCat = category === 'All' || t.category === category;
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      t.label.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  return (
    <div className="flex flex-col gap-3.5 h-full">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Back to trigger setup"
          >
            <ArrowLeft size={14} />
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
              1. Trigger
            </div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Choose Trigger Event
            </h3>
          </div>
        </div>
        <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
          <Zap size={14} />
        </div>
      </div>

      {/* Search + Category Pills */}
      <div className="space-y-2.5 shrink-0">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search triggers..."
            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-zinc-900 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {TRIGGER_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                'px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                category === cat
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40'
                  : 'bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Trigger List */}
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
        {filtered.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-8">No matching triggers.</p>
        ) : (
          filtered.map((trig) => {
            const Icon = trig.icon;
            const tone = ACTION_COLOR_CLASSES[trig.color] || ACTION_COLOR_CLASSES.indigo;
            const active = currentTriggerType === trig.id;
            return (
              <button
                key={trig.id}
                type="button"
                onClick={() => onSelect(trig.id)}
                className={cn(
                  'w-full p-2.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer',
                  active
                    ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-500/50'
                    : 'bg-white dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50'
                )}
              >
                <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5', tone)}>
                  <Icon size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {trig.label}
                    </span>
                    {active && <Check size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug line-clamp-2">
                    {trig.desc}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export interface ActionPickerPanelProps {
  insertIndex: number;
  totalActions: number;
  /** When true, replaces the action at insertIndex instead of inserting a new one */
  isReplaceMode?: boolean;
  currentActionType?: string;
  canAddFilter?: boolean;
  onSelectAction: (actionId: string) => void;
  onSelectFilter?: () => void;
  onBack: () => void;
}

/**
 * In-panel Add / Change Step Browser rendered inside the Right Inspector.
 * Keeps the canvas 100% visible while picking where and what to insert.
 */
export const ActionPickerPanel: React.FC<ActionPickerPanelProps> = ({
  insertIndex,
  totalActions,
  isReplaceMode = false,
  currentActionType,
  canAddFilter = false,
  onSelectAction,
  onSelectFilter,
  onBack,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const filtered = ACTION_CATALOG.filter((a) => {
    const matchesCat = category === 'All' || a.category === category;
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      a.label.toLowerCase().includes(q) ||
      a.desc.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const slotLabel = isReplaceMode
    ? `Step ${insertIndex + 2} · Change Action`
    : totalActions === 0
    ? 'Step 2 · First Action'
    : insertIndex >= totalActions
    ? `Step ${totalActions + 2} · Append Action`
    : `Insert at Step ${insertIndex + 2}`;

  return (
    <div className="flex flex-col gap-3.5 h-full">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Cancel"
          >
            <ArrowLeft size={14} />
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
              {slotLabel}
            </div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {isReplaceMode ? 'Choose Action Type' : 'Add a Step'}
            </h3>
          </div>
        </div>
        <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
          <Plus size={14} />
        </div>
      </div>

      {/* Search + Category Pills */}
      <div className="space-y-2.5 shrink-0">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actions (Email, Record, AI...)"
            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-zinc-900 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {AUTOMATION_ACTION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                'px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                category === cat
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40'
                  : 'bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Action List */}
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
        {canAddFilter && onSelectFilter && category === 'All' && !search.trim() && (
          <button
            type="button"
            onClick={onSelectFilter}
            className="w-full p-2.5 rounded-xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/10 hover:bg-amber-50 dark:hover:bg-amber-500/15 text-left transition-all flex items-start gap-2.5 cursor-pointer mb-2"
          >
            <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Filter size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Filter — Only continue if…
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                Continue only when specific field conditions or a Rules Studio guard match.
              </p>
            </div>
          </button>
        )}

        {filtered.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-8">No matching actions.</p>
        ) : (
          filtered.map((act) => {
            const Icon = act.icon;
            const badgeClasses = ACTION_COLOR_CLASSES[act.color] || ACTION_COLOR_CLASSES.indigo;
            const isCurrent = isReplaceMode && currentActionType === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onSelectAction(act.id)}
                className={cn(
                  'group w-full p-2.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer',
                  isCurrent
                    ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-500/50'
                    : 'bg-white dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50'
                )}
              >
                <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5', badgeClasses)}>
                  <Icon size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                      {act.label}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">{act.category}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug line-clamp-2">
                    {act.desc}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
