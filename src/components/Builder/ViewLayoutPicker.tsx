import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ViewLayoutOption {
  id: string;
  label: string;
  description: string;
}

const MASTER_LAYOUT_OPTIONS: ViewLayoutOption[] = [
  { id: 'table', label: 'Table View', description: 'Classic spreadsheet rows & columns' },
  { id: 'split', label: 'Split View', description: 'Record list beside live detail pane' },
  { id: 'kanban', label: 'Kanban Board', description: 'Drag cards across status columns' },
  { id: 'calendar', label: 'Calendar View', description: 'Plot records by date on a calendar' },
  { id: 'cards', label: 'Cards Grid', description: 'Visual gallery of record cards' },
  { id: 'timeline', label: 'Timeline View', description: 'Chronological stream of milestones' },
  { id: 'gantt', label: 'Gantt Chart', description: 'Schedule bars across a timeline' },
  { id: 'pipeline', label: 'Sales Pipeline', description: 'Funnel stages with deal totals' },
  { id: 'map', label: 'Map View', description: 'Plot address fields on a live map' },
  { id: 'portfolio', label: 'Portfolio Grid', description: 'Executive cards with key metrics' },
  { id: 'analytics', label: 'Analytics View', description: 'Charts, KPIs, and summary trends' },
];

const DETAIL_LAYOUT_OPTIONS: ViewLayoutOption[] = [
  { id: 'tabs', label: 'Tabbed Layout', description: 'Organize sections into clean tabs' },
  { id: 'split', label: 'Split View', description: 'Two-column side-by-side detail layout' },
  { id: 'sidebar', label: 'Single Page', description: 'Vertical flow with section anchors' },
  { id: 'process', label: 'Process Wizard', description: 'Guided step-by-step progression' },
  { id: 'accordion', label: 'Accordion Stack', description: 'Collapsible vertical field panels' },
];

/** Crisp miniature wireframe preview for each List & Detail layout */
const LayoutWireframe: React.FC<{ mode: 'master' | 'detail'; layoutId: string; active?: boolean }> = ({
  mode,
  layoutId,
  active,
}) => {
  const accent = active ? 'bg-indigo-500' : 'bg-indigo-400/70 dark:bg-indigo-400/60';
  const accentSoft = active ? 'bg-indigo-100 dark:bg-indigo-500/25' : 'bg-zinc-200/80 dark:bg-zinc-700/70';
  const bar = 'bg-zinc-200 dark:bg-zinc-700';
  const barLight = 'bg-zinc-100 dark:bg-zinc-800';

  if (mode === 'detail') {
    switch (layoutId) {
      case 'tabs':
        return (
          <div className="w-full h-full p-2 flex flex-col gap-1.5">
            <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-700 pb-1">
              <div className={cn('h-1.5 w-6 rounded-full', accent)} />
              <div className={cn('h-1.5 w-5 rounded-full', bar)} />
              <div className={cn('h-1.5 w-5 rounded-full', bar)} />
            </div>
            <div className="grid grid-cols-2 gap-1.5 flex-1">
              <div className={cn('rounded', barLight)} />
              <div className={cn('rounded', barLight)} />
              <div className={cn('rounded col-span-2', barLight)} />
            </div>
          </div>
        );
      case 'split':
        return (
          <div className="w-full h-full p-2 grid grid-cols-2 gap-1.5">
            <div className="flex flex-col gap-1">
              <div className={cn('h-2 w-8 rounded-full', accent)} />
              <div className={cn('flex-1 rounded', barLight)} />
            </div>
            <div className="flex flex-col gap-1">
              <div className={cn('h-2 w-7 rounded-full', bar)} />
              <div className={cn('flex-1 rounded', accentSoft)} />
            </div>
          </div>
        );
      case 'sidebar':
        return (
          <div className="w-full h-full p-2 flex gap-1.5">
            <div className="w-6 flex flex-col gap-1 pt-0.5">
              <div className={cn('h-1.5 w-full rounded-full', accent)} />
              <div className={cn('h-1.5 w-4/5 rounded-full', bar)} />
              <div className={cn('h-1.5 w-4/5 rounded-full', bar)} />
            </div>
            <div className="flex-1 flex flex-col gap-1">
              <div className={cn('h-3.5 rounded', barLight)} />
              <div className={cn('h-3.5 rounded', barLight)} />
              <div className={cn('flex-1 rounded', barLight)} />
            </div>
          </div>
        );
      case 'process':
        return (
          <div className="w-full h-full p-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-1">
              <div className={cn('w-2.5 h-2.5 rounded-full', accent)} />
              <div className={cn('h-0.5 flex-1 mx-1', accentSoft)} />
              <div className={cn('w-2.5 h-2.5 rounded-full', accentSoft)} />
              <div className={cn('h-0.5 flex-1 mx-1', bar)} />
              <div className={cn('w-2.5 h-2.5 rounded-full', bar)} />
            </div>
            <div className={cn('flex-1 rounded', barLight)} />
          </div>
        );
      case 'accordion':
      default:
        return (
          <div className="w-full h-full p-2 flex flex-col gap-1">
            <div className={cn('h-3 rounded px-1.5 flex items-center', accentSoft)}>
              <div className={cn('h-1 w-8 rounded-full', accent)} />
            </div>
            <div className={cn('flex-1 rounded', barLight)} />
            <div className={cn('h-2.5 rounded', bar)} />
          </div>
        );
    }
  }

  // Master / List Layouts
  switch (layoutId) {
    case 'table':
      return (
        <div className="w-full h-full p-2 flex flex-col gap-1">
          <div className={cn('h-2 rounded-sm', accentSoft)} />
          {[0, 1, 2].map((r) => (
            <div key={r} className="grid grid-cols-4 gap-1 flex-1">
              <div className={cn('rounded-xs', r === 0 ? accent : bar)} />
              <div className={cn('rounded-xs col-span-2', barLight)} />
              <div className={cn('rounded-xs', barLight)} />
            </div>
          ))}
        </div>
      );
    case 'split':
      return (
        <div className="w-full h-full p-2 flex gap-1.5">
          <div className="w-8 flex flex-col gap-1">
            <div className={cn('h-3 rounded-xs', accentSoft)} />
            <div className={cn('h-3 rounded-xs', barLight)} />
            <div className={cn('h-3 rounded-xs', barLight)} />
          </div>
          <div className="flex-1 rounded border border-zinc-200/80 dark:border-zinc-700 p-1.5 flex flex-col gap-1">
            <div className={cn('h-1.5 w-8 rounded-full', accent)} />
            <div className={cn('flex-1 rounded-xs', barLight)} />
          </div>
        </div>
      );
    case 'kanban':
      return (
        <div className="w-full h-full p-2 grid grid-cols-3 gap-1">
          {[0, 1, 2].map((c) => (
            <div key={c} className={cn('rounded p-1 flex flex-col gap-1', barLight)}>
              <div className={cn('h-1 w-4 rounded-full', c === 0 ? accent : bar)} />
              <div className="h-2.5 rounded-xs bg-white dark:bg-zinc-900 shadow-2xs" />
              {c < 2 && <div className="h-2.5 rounded-xs bg-white dark:bg-zinc-900 shadow-2xs" />}
            </div>
          ))}
        </div>
      );
    case 'calendar':
      return (
        <div className="w-full h-full p-2 flex flex-col gap-1">
          <div className="flex justify-between">
            <div className={cn('h-1.5 w-6 rounded-full', accent)} />
            <div className={cn('h-1.5 w-3 rounded-full', bar)} />
          </div>
          <div className="grid grid-cols-5 gap-0.5 flex-1">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className={cn('rounded-xs', i === 2 || i === 6 ? accentSoft : barLight)} />
            ))}
          </div>
        </div>
      );
    case 'cards':
      return (
        <div className="w-full h-full p-2 grid grid-cols-3 gap-1">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className={cn(
                'rounded-xs border border-zinc-200/70 dark:border-zinc-700 p-0.5 flex flex-col gap-0.5',
                i === 0 ? accentSoft : 'bg-white dark:bg-zinc-900'
              )}
            >
              <div className={cn('h-1 w-3 rounded-full', i === 0 ? accent : bar)} />
              <div className={cn('flex-1 rounded-xs', barLight)} />
            </div>
          ))}
        </div>
      );
    case 'timeline':
      return (
        <div className="w-full h-full p-2 flex flex-col justify-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className={cn('w-2 h-2 rounded-full shrink-0', i === 0 ? accent : bar)} />
              <div className={cn('h-2 rounded-full flex-1', i === 0 ? accentSoft : barLight)} />
            </div>
          ))}
        </div>
      );
    case 'gantt':
      return (
        <div className="w-full h-full p-2 flex flex-col justify-center gap-1.5">
          <div className={cn('h-2 w-10 rounded-full', accent)} />
          <div className={cn('h-2 w-12 rounded-full ml-4', accentSoft)} />
          <div className={cn('h-2 w-9 rounded-full ml-8', bar)} />
        </div>
      );
    case 'pipeline':
      return (
        <div className="w-full h-full p-2 grid grid-cols-4 gap-1 items-end">
          <div className={cn('h-full rounded-t-xs', accent)} />
          <div className={cn('h-4/5 rounded-t-xs', accentSoft)} />
          <div className={cn('h-3/5 rounded-t-xs', bar)} />
          <div className={cn('h-2/5 rounded-t-xs', barLight)} />
        </div>
      );
    case 'map':
      return (
        <div className="w-full h-full p-2 relative rounded bg-emerald-50/70 dark:bg-emerald-950/30 overflow-hidden">
          <div className="absolute inset-0 opacity-30 bg-[linear-gradient(45deg,transparent_46%,#94a3b8_49%,#94a3b8_51%,transparent_54%)]" />
          <div className={cn('w-2.5 h-2.5 rounded-full absolute top-2.5 left-4 ring-2 ring-white dark:ring-zinc-900', accent)} />
          <div className={cn('w-2 h-2 rounded-full absolute bottom-3 right-5 ring-2 ring-white dark:ring-zinc-900', accent)} />
          <div className={cn('w-2 h-2 rounded-full absolute top-5 right-3 ring-2 ring-white dark:ring-zinc-900', bar)} />
        </div>
      );
    case 'portfolio':
      return (
        <div className="w-full h-full p-2 grid grid-cols-2 gap-1.5">
          {[0, 1].map((i) => (
            <div key={i} className="rounded border border-zinc-200/80 dark:border-zinc-700 p-1 flex flex-col justify-between">
              <div className={cn('h-1.5 w-6 rounded-full', i === 0 ? accent : bar)} />
              <div className={cn('h-3 rounded-xs', i === 0 ? accentSoft : barLight)} />
            </div>
          ))}
        </div>
      );
    case 'analytics':
    default:
      return (
        <div className="w-full h-full p-2 flex flex-col gap-1">
          <div className="grid grid-cols-3 gap-1 h-2.5">
            <div className={cn('rounded-xs', accentSoft)} />
            <div className={cn('rounded-xs', barLight)} />
            <div className={cn('rounded-xs', barLight)} />
          </div>
          <div className="flex-1 flex items-end gap-1 pt-0.5">
            <div className={cn('flex-1 h-2/5 rounded-t-xs', bar)} />
            <div className={cn('flex-1 h-4/5 rounded-t-xs', accent)} />
            <div className={cn('flex-1 h-3/5 rounded-t-xs', accentSoft)} />
            <div className={cn('flex-1 h-full rounded-t-xs', accent)} />
          </div>
        </div>
      );
  }
};

interface ViewLayoutPickerProps {
  mode: 'master' | 'detail';
  value: string;
  onChange: (nextLayout: string) => void;
}

export const ViewLayoutPicker: React.FC<ViewLayoutPickerProps> = ({ mode, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const options = mode === 'master' ? MASTER_LAYOUT_OPTIONS : DETAIL_LAYOUT_OPTIONS;
  const activeOption = options.find((o) => o.id === value) || options[0];

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const popoverWidth = mode === 'master' ? 520 : 380;
    const maxLeft = Math.max(12, window.innerWidth - popoverWidth - 12);
    setCoords({
      top: rect.bottom + 6,
      left: Math.min(rect.left, maxLeft),
    });
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePosition]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          updatePosition();
          setOpen((v) => !v);
        }}
        className={cn(
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
          open
            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300'
            : 'border-transparent text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
        )}
        title="Choose view layout"
      >
        <span>{activeOption.label}</span>
        <ChevronDown size={13} className={cn('text-zinc-400 transition-transform', open && 'rotate-180')} />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: coords.top, left: coords.left, zIndex: 10060 }}
            className={cn(
              'fixed rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-3',
              mode === 'master' ? 'w-[520px] max-w-[92vw]' : 'w-[380px] max-w-[92vw]'
            )}
          >
            <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  {mode === 'master' ? 'List View Layout' : 'Detail View Layout'}
                </h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Choose how records are displayed to workspace users
                </p>
              </div>
            </div>

            <div
              className={cn(
                'grid gap-2 max-h-[65vh] overflow-y-auto custom-scrollbar pr-0.5',
                mode === 'master' ? 'grid-cols-3' : 'grid-cols-2'
              )}
            >
              {options.map((opt) => {
                const isSelected = opt.id === activeOption.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                    className={cn(
                      'group text-left rounded-xl border p-2 transition-all cursor-pointer flex flex-col gap-2',
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10 ring-1 ring-indigo-500/20'
                        : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40'
                    )}
                  >
                    {/* Visual Thumbnail */}
                    <div
                      className={cn(
                        'w-full h-14 rounded-lg border overflow-hidden transition-colors',
                        isSelected
                          ? 'border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-zinc-950'
                          : 'border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/60 group-hover:bg-white dark:group-hover:bg-zinc-950'
                      )}
                    >
                      <LayoutWireframe mode={mode} layoutId={opt.id} active={isSelected} />
                    </div>

                    {/* Label & Description */}
                    <div className="px-0.5 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={cn(
                            'text-xs font-semibold truncate',
                            isSelected ? 'text-indigo-700 dark:text-indigo-300' : 'text-zinc-800 dark:text-zinc-100'
                          )}
                        >
                          {opt.label}
                        </span>
                        {isSelected && <Check size={12} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                      </div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug line-clamp-2 mt-0.5">
                        {opt.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
