import React, { useState } from 'react';
import {
  Search,
  Lock,
  Sliders,
  SlidersHorizontal,
  Table as TableIcon,
  LayoutGrid,
  Columns,
  Download,
  Bell,
  Bookmark,
  Star,
  BarChart2,
  GripVertical,
  X,
  User,
  Building2,
  Calendar,
  Hash,
  Filter,
  Sparkles,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { PageLoader } from '../../UI/PageLoader';
import { UserAvatarWithPresence } from '../../Common/UserPresenceBadge';
import { QueryColumnConfig } from '../../../types/queryBuilder';
import {
  SearchParameterExposed,
  SearchScopeType,
  SearchFieldAlias,
  SearchExecutionAggregates,
} from '../../../types/searchBuilder';

export type CanvasSelection =
  | { type: 'settings' }
  | { type: 'source' }
  | { type: 'filter'; id: string }
  | { type: 'column'; index: number };

export interface SearchDesignCanvasProps {
  name: string;
  description: string;
  zoom: number;
  viewport: 'desktop' | 'tablet' | 'mobile';
  selection: CanvasSelection;
  onSelect: (sel: CanvasSelection) => void;

  // Data Source
  scopeType: SearchScopeType;
  sourceQueryId: string;
  sourceQueryName: string;
  selectedModules: Array<{ id: string; name: string }>;
  entityTarget: 'records' | 'files';
  allowedRoleIds: string[];
  onOpenInQueryBuilder?: () => void;

  // Live Data
  liveRows: any[];
  liveTotalCount: number;
  livePage: number;
  pageSize: number;
  onLivePageChange: (nextPage: number) => void;
  liveAggregates: SearchExecutionAggregates | null;
  liveLoading: boolean;
  liveError: string | null;
  liveKeyword: string;
  onLiveKeywordChange: (kw: string) => void;
  onRefreshLive: () => void;
  isDraftMode?: boolean;

  // Filters
  exposedControls: SearchParameterExposed[];
  fieldAliases: SearchFieldAlias[];
  onDropFilterFromPalette: (payload: any, insertIndex?: number) => void;
  onReorderFilter: (fromIndex: number, toIndex: number) => void;
  onRemoveFilter: (id: string) => void;

  // Columns & Display
  columnsConfig: QueryColumnConfig[];
  defaultLayout: 'table' | 'cards' | 'split';
  onDefaultLayoutChange: (next: 'table' | 'cards' | 'split') => void;
  allowExport: boolean;
  allowPersonalPresets: boolean;
  stickyFooter?: boolean;
  density?: 'compact' | 'default' | 'spacious';
  onDropColumnFromPalette: (payload: any, insertIndex?: number) => void;
  onReorderColumn: (fromIndex: number, toIndex: number) => void;
  onRemoveColumn: (index: number) => void;
}

const DRAFT_SAMPLE_ROWS = [
  {
    id: 'REC-1042',
    title: 'Enterprise Onboarding Request',
    module_name: 'Support Cases',
    status: 'In Progress',
    assignee_name: 'Alex Morgan',
    files: [1, 2, 3],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    data: {},
  },
  {
    id: 'REC-1041',
    title: 'Q4 Annual Renewal Invoice',
    module_name: 'Invoices',
    status: 'Pending Approval',
    assignee_name: 'Jordan Lee',
    files: [1],
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
    data: {},
  },
];

const getControlIcon = (type: SearchParameterExposed['controlType']) => {
  switch (type) {
    case 'user':
      return <User size={12} className="text-indigo-500" />;
    case 'party':
      return <Building2 size={12} className="text-sky-500" />;
    case 'date_preset':
    case 'date_range':
      return <Calendar size={12} className="text-emerald-500" />;
    case 'number_range':
      return <Hash size={12} className="text-purple-500" />;
    case 'status':
      return <span className="w-2 h-2 rounded-full bg-amber-500" />;
    default:
      return <Filter size={12} className="text-zinc-400" />;
  }
};

const resolveRowTitle = (row: any): { primary: string; subtitle?: string } => {
  const cuidLike = /^c[a-z0-9]{20,}$/i;
  const rawTitle = typeof row.title === 'string' ? row.title.trim() : '';
  const recordKey = row.data?._record_key ? String(row.data._record_key) : undefined;
  if (rawTitle && rawTitle !== row.id && !cuidLike.test(rawTitle)) {
    return { primary: rawTitle, subtitle: recordKey && recordKey !== rawTitle ? recordKey : undefined };
  }
  if (row.data && typeof row.data === 'object') {
    const ignored = new Set([
      'id', 'status', 'assigneeId', 'assigneeName', 'assignedTo',
      'createdAt', 'updatedAt', 'created_at', 'updated_at', 'tenantId', 'tenant_id',
    ]);
    for (const [k, v] of Object.entries(row.data)) {
      if (ignored.has(k) || k.startsWith('_')) continue;
      if (typeof v === 'string') {
        const t = v.trim();
        if (t.length > 0 && t.length <= 120 && !cuidLike.test(t)) {
          return { primary: t, subtitle: recordKey && recordKey !== t ? recordKey : undefined };
        }
      }
    }
  }
  const shortRef = String(row.id || '').slice(-6).toUpperCase();
  return {
    primary: recordKey || `${row.module_name || 'Record'} #${shortRef}`,
    subtitle: undefined,
  };
};

export const SearchDesignCanvas: React.FC<SearchDesignCanvasProps> = ({
  name: _name,
  description: _description,
  zoom,
  viewport,
  selection,
  onSelect,
  scopeType,
  sourceQueryId,
  sourceQueryName,
  selectedModules,
  entityTarget: _entityTarget,
  allowedRoleIds: _allowedRoleIds,
  onOpenInQueryBuilder: _onOpenInQueryBuilder,
  liveRows,
  liveTotalCount,
  livePage,
  pageSize,
  onLivePageChange,
  liveAggregates: _liveAggregates,
  liveLoading,
  liveError,
  liveKeyword,
  onLiveKeywordChange,
  onRefreshLive,
  isDraftMode = false,
  exposedControls,
  fieldAliases,
  onDropFilterFromPalette,
  onReorderFilter,
  onRemoveFilter,
  columnsConfig,
  defaultLayout,
  onDefaultLayoutChange,
  allowExport,
  allowPersonalPresets,
  stickyFooter = false,
  density = 'default',
  onDropColumnFromPalette,
  onReorderColumn,
  onRemoveColumn,
}) => {
  const [filterDropActive, setFilterDropActive] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [columnDropActive, setColumnDropActive] = useState(false);
  const [dragFilterIdx, setDragFilterIdx] = useState<number | null>(null);
  const [dragColIdx, setDragColIdx] = useState<number | null>(null);
  const [splitPreviewRowIdx, setSplitPreviewRowIdx] = useState<number>(0);

  // Density styles aligned 1:1 with Table.tsx (Module List View)
  const paddingClass =
    density === 'compact' ? 'px-3 py-1' : density === 'spacious' ? 'px-4 py-3.5' : 'px-3.5 py-2';
  const headerPaddingClass =
    density === 'compact' ? 'px-3 py-1.5' : density === 'spacious' ? 'px-4 py-2.5' : 'px-3.5 py-2';
  const bodyTextSize =
    density === 'compact' ? 'text-xs' : density === 'spacious' ? 'text-sm' : 'text-[13px]';

  const visibleColumns = columnsConfig
    .map((col, originalIndex) => ({ col, originalIndex }))
    .filter(({ col }) => col.visible !== false);

  const hasDataSource =
    Boolean(sourceQueryId) || scopeType === 'PLATFORM' || selectedModules.length > 0;

  // Use real live rows; only fall back to sample rows in Solution Studio draftMode when modules aren't deployed yet
  const displayRows = isDraftMode && liveRows.length === 0 ? DRAFT_SAMPLE_ROWS : liveRows;

  const viewportWidthClass =
    viewport === 'mobile'
      ? 'w-full max-w-[420px]'
      : viewport === 'tablet'
        ? 'w-full max-w-[780px]'
        : 'w-full max-w-[1440px]';

  const handleFilterZoneDrop = (e: React.DragEvent, targetIdx?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setFilterDropActive(false);

    if (dragFilterIdx !== null) {
      if (targetIdx !== undefined && dragFilterIdx !== targetIdx) {
        onReorderFilter(dragFilterIdx, targetIdx);
      }
      setDragFilterIdx(null);
      return;
    }

    const raw = e.dataTransfer.getData('application/aurora-search-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.kind === 'standard-filter' || parsed.kind === 'custom-filter') {
        onDropFilterFromPalette(parsed, targetIdx);
      }
    } catch {}
  };

  const handleColumnZoneDrop = (e: React.DragEvent, targetOriginalIdx?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setColumnDropActive(false);

    if (dragColIdx !== null) {
      if (targetOriginalIdx !== undefined && dragColIdx !== targetOriginalIdx) {
        onReorderColumn(dragColIdx, targetOriginalIdx);
      }
      setDragColIdx(null);
      return;
    }

    const raw = e.dataTransfer.getData('application/aurora-search-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.kind === 'system-column' || parsed.kind === 'custom-column') {
        onDropColumnFromPalette(parsed, targetOriginalIdx);
      }
    } catch {}
  };

  const renderLiveCell = (col: QueryColumnConfig, row: any) => {
    const val = row[col.name] !== undefined ? row[col.name] : row.data?.[col.name];

    if (col.name === 'title' || col.type === 'link') {
      const { primary, subtitle } = resolveRowTitle(row);
      return (
        <div className="min-w-0">
          <span className="font-normal text-zinc-800 dark:text-zinc-100 truncate block max-w-[260px]">
            {primary}
          </span>
          {subtitle && (
            <span className="text-[11px] text-zinc-400 font-mono truncate block">{subtitle}</span>
          )}
        </div>
      );
    }

    if (col.name === 'status') {
      if (val === undefined || val === null || val === '') {
        return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      }
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/40">
          {String(val)}
        </span>
      );
    }

    if (col.type === 'avatar' || col.name === 'assignee_name') {
      const displayName = typeof val === 'string' ? val.trim() : '';
      if (!displayName || displayName === 'Unassigned') {
        return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      }
      return (
        <div className="flex items-center gap-2 min-w-0">
          <UserAvatarWithPresence
            avatarUrl={row.assignee_avatar}
            name={displayName}
            size="xs"
            showPresence={false}
          />
          <span className="font-normal text-zinc-700 dark:text-zinc-200 truncate max-w-[160px]">
            {displayName}
          </span>
        </div>
      );
    }

    if (col.type === 'date' || col.name === 'created_at' || col.name === 'updated_at') {
      if (!val) return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      return (
        <span className="font-normal text-zinc-600 dark:text-zinc-400 whitespace-nowrap tabular-nums">
          {new Date(val).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      );
    }

    if (col.type === 'currency') {
      if (val === undefined || val === null || val === '') {
        return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      }
      const num = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
      return (
        <span className="font-normal text-zinc-700 dark:text-zinc-200 whitespace-nowrap tabular-nums">
          {!isNaN(num)
            ? `$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : String(val)}
        </span>
      );
    }

    if (col.name === 'files') {
      const count = Array.isArray(val) ? val.length : typeof val === 'number' ? val : 0;
      if (count <= 0) return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      return (
        <span className="font-normal text-zinc-600 dark:text-zinc-400 tabular-nums">
          {count.toLocaleString()}
        </span>
      );
    }

    if (col.type === 'number') {
      if (val === undefined || val === null || val === '') {
        return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      }
      const num = parseFloat(String(val));
      return (
        <span className="font-normal text-zinc-700 dark:text-zinc-300 tabular-nums">
          {!isNaN(num) ? num.toLocaleString() : String(val)}
        </span>
      );
    }

    if (col.type === 'boolean') {
      const isTrue = val === true || val === 'true' || val === 1 || val === '1';
      return (
        <span
          className={cn(
            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
            isTrue
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
          )}
        >
          {isTrue ? 'Yes' : 'No'}
        </span>
      );
    }

    if (val === undefined || val === null || val === '') {
      return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
    }

    return (
      <span className="font-normal text-zinc-700 dark:text-zinc-300 truncate max-w-[200px] block">
        {String(val)}
      </span>
    );
  };

  const splitRow = displayRows[splitPreviewRowIdx] || displayRows[0] || null;

  return (
    <div
      onClick={() => onSelect({ type: 'settings' })}
      className={cn(
        'flex-1 relative bg-zinc-100/70 dark:bg-zinc-950 bg-[radial-gradient(#d4d4d8_1.25px,transparent_1.25px)] dark:bg-[radial-gradient(#27272a_1.25px,transparent_1.25px)] [background-size:20px_20px] custom-scrollbar',
        stickyFooter && zoom === 1 ? 'overflow-hidden flex flex-col' : 'overflow-auto'
      )}
    >
      {/* Centered Zoomable Canvas Wrapper */}
      <div
        className={cn(
          'relative z-10 p-5 lg:p-6 flex flex-col items-center',
          stickyFooter && zoom === 1 ? 'flex-1 min-h-0 h-full' : 'min-h-full'
        )}
      >
        <div
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top center',
            width: zoom < 1 ? `${100 / zoom}%` : '100%',
          }}
          className={cn(
            'transition-transform duration-150 space-y-4',
            stickyFooter && zoom === 1 && 'flex-1 min-h-0 flex flex-col',
            viewportWidthClass
          )}
        >
          {/* Guided 1-2-3 Starter Banner (shown only when no Data Source is chosen yet) */}
          {!hasDataSource && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onSelect({ type: 'source' });
              }}
              className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border-2 border-dashed border-indigo-300 dark:border-indigo-700/70 shadow-xs space-y-3 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Sparkles size={16} />
                <span className="text-xs font-semibold">
                  Quick Start: Build your Search in 3 Steps
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50">
                  <div className="font-semibold text-zinc-900 dark:text-white">
                    1. Choose Data Source
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Pick Modules on the left—or choose a Saved Query from Query Studio.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                  <div className="font-semibold text-zinc-900 dark:text-white">2. Drag Filters</div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Drop filters onto the Search Bar below and click any chip to customize it.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                  <div className="font-semibold text-zinc-900 dark:text-white">
                    3. Arrange Columns
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Drop columns onto the live table and see real workspace records immediately.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* MAIN LIVE WYSIWYG SEARCH PAGE FRAME (1:1 visual parity with workspace SearchRenderer) */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect({ type: 'settings' });
            }}
            className={cn(
              'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xs overflow-hidden flex flex-col',
              stickyFooter && 'flex-1 min-h-0'
            )}
          >
            {/* Single Compact Module-Table-Style Toolbar + Droppable Filter Tray (exact 1:1 match with SearchRenderer) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setFilterDropActive(true);
                if (!filtersExpanded) setFiltersExpanded(true);
              }}
              onDragLeave={() => setFilterDropActive(false)}
              onDrop={(e) => handleFilterZoneDrop(e)}
              className={cn(
                'border-b border-zinc-200/80 dark:border-zinc-800 transition-all shrink-0',
                filterDropActive
                  ? 'bg-indigo-50/50 dark:bg-indigo-950/20 ring-2 ring-inset ring-indigo-500/30'
                  : 'bg-white dark:bg-zinc-900'
              )}
            >
              {/* Row 1: Tonal Search Pill + All Records Dropdown + Filter Toggle | Right Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 min-h-[44px] py-1.5">
                {/* Left: Google-style Tonal Search Pill + Presets + Filter Toggle */}
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1" onClick={(e) => e.stopPropagation()}>
                  <div className="relative w-56 sm:w-72 focus-within:sm:w-80 h-8 flex items-center transition-all duration-200">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={liveKeyword}
                      onChange={(e) => onLiveKeywordChange(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && onRefreshLive()}
                      placeholder={`Search ${
                        sourceQueryId
                          ? sourceQueryName || 'Saved Query'
                          : scopeType === 'PLATFORM'
                            ? 'all workspace modules'
                            : selectedModules.length > 0
                              ? selectedModules.map((m) => m.name.toLowerCase()).join(', ')
                              : 'records'
                      }...`}
                      className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
                    />
                    {liveKeyword && (
                      <button
                        type="button"
                        onClick={() => onLiveKeywordChange('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                        title="Clear search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {allowPersonalPresets && (
                    <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-transparent text-xs font-medium text-zinc-600 dark:text-zinc-300 select-none">
                      <Bookmark size={13} className="text-zinc-400" />
                      <span>All Records</span>
                      <Star size={10} className="text-amber-500 fill-amber-500 shrink-0" />
                      <ChevronDown size={12} className="text-zinc-400 opacity-80 shrink-0" />
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setFiltersExpanded((prev) => !prev)}
                    className={cn(
                      'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer select-none',
                      filtersExpanded
                        ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'bg-transparent border-transparent text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    <SlidersHorizontal
                      size={13}
                      className={filtersExpanded ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'}
                    />
                    <span>Filter</span>
                    {exposedControls.length + fieldAliases.length > 0 && (
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[9px] flex items-center justify-center font-bold ml-0.5">
                        {exposedControls.length + fieldAliases.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Right: Alerts + Refresh + Layout Switcher + Export */}
                <div className="flex items-center gap-1.5 shrink-0 ml-auto" onClick={(e) => e.stopPropagation()}>
                  <span className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 rounded-lg select-none">
                    <Bell size={13} className="text-zinc-400" />
                    <span>Alerts</span>
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshLive}
                    disabled={liveLoading}
                    className="inline-flex items-center justify-center h-8 w-8 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    title="Refresh results"
                  >
                    <RefreshCw size={13} className={liveLoading ? 'animate-spin text-indigo-600' : ''} />
                  </button>

                  <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg h-8">
                    {[
                      { id: 'table' as const, icon: TableIcon, label: 'Table View' },
                      { id: 'cards' as const, icon: LayoutGrid, label: 'Card View' },
                      { id: 'split' as const, icon: Columns, label: 'Split Preview' },
                    ].map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => onDefaultLayoutChange(l.id)}
                        className={cn(
                          'p-1.5 rounded-md transition-all cursor-pointer',
                          defaultLayout === l.id
                            ? 'bg-white dark:bg-zinc-900 text-indigo-600 shadow-2xs'
                            : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                        )}
                        title={l.label}
                      >
                        <l.icon size={13} />
                      </button>
                    ))}

                    {allowExport && (
                      <>
                        <div className="w-[1px] h-3.5 bg-zinc-200 dark:bg-zinc-700 mx-0.5" />
                        <span className="p-1.5 text-zinc-400 rounded-md" title="Export to CSV enabled">
                          <Download size={13} />
                        </span>
                        <span
                          className="px-2 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 rounded-md flex items-center gap-1"
                          title="Export to Report enabled"
                        >
                          <BarChart2 size={12} />
                          <span className="hidden sm:inline">Report</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 2: Draggable / Clickable Filter Chips (matches expanded filter tray in SearchFilterBar) */}
              {filtersExpanded && (
              <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/40">
                {exposedControls.length === 0 && fieldAliases.length === 0 ? (
                  <div className="w-full py-2.5 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                    <Sliders size={13} className="inline mr-1.5 -mt-0.5" />
                    Drag filters here from the left palette
                  </div>
                ) : (
                  <>
                    {exposedControls.map((ctrl, idx) => {
                      const isSelected =
                        selection.type === 'filter' && selection.id === ctrl.id;
                      return (
                        <div
                          key={ctrl.id}
                          draggable
                          onDragStart={(e) => {
                            setDragFilterIdx(idx);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => handleFilterZoneDrop(e, idx)}
                          onDragEnd={() => setDragFilterIdx(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect({ type: 'filter', id: ctrl.id });
                          }}
                          className={cn(
                            'group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer select-none',
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300 ring-2 ring-indigo-500/20'
                              : 'bg-zinc-50/80 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-indigo-300'
                          )}
                        >
                          <GripVertical
                            size={11}
                            className="text-zinc-300 dark:text-zinc-600 cursor-grab"
                          />
                          {ctrl.isLocked ? (
                            <Lock size={11} className="text-amber-500" />
                          ) : (
                            getControlIcon(ctrl.controlType)
                          )}
                          <span>{ctrl.label}</span>
                          {ctrl.defaultValue && ctrl.defaultValue !== 'all_time' && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                              {String(ctrl.defaultValue).replace(/_/g, ' ')}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveFilter(ctrl.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-400 hover:text-rose-500 transition-opacity cursor-pointer"
                            title="Remove filter"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      );
                    })}

                    {fieldAliases
                      .filter((a) => a.mappings.length > 0)
                      .map((alias) => (
                        <div
                          key={alias.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect({ type: 'source' });
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 text-xs font-medium text-indigo-700 dark:text-indigo-300 cursor-pointer"
                          title="Shared Cross-Module Field"
                        >
                          <span>{alias.label}</span>
                        </div>
                      ))}
                  </>
                )}
              </div>
              )}
            </div>

            {/* ZONE 3: DROPPABLE LIVE RESULTS (Flush inside unified card) */}
            <div className={cn('flex flex-col', stickyFooter && 'flex-1 min-h-0')}>
              {liveError && (
                <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400">
                  {liveError}
                </div>
              )}

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setColumnDropActive(true);
                }}
                onDragLeave={() => setColumnDropActive(false)}
                onDrop={(e) => handleColumnZoneDrop(e)}
                className={cn(
                  'overflow-hidden transition-all flex flex-col',
                  stickyFooter && 'flex-1 min-h-0',
                  columnDropActive && 'ring-2 ring-inset ring-indigo-500/30 bg-indigo-50/20'
                )}
              >
                {visibleColumns.length === 0 ? (
                  <div className="p-10 text-center text-xs text-zinc-400">
                    Drag columns from the left palette to design the results view.
                  </div>
                ) : liveLoading ? (
                  <PageLoader variant="compact" label="Loading records..." className="py-14" />
                ) : displayRows.length === 0 ? (
                  <div className="p-10 text-center space-y-1">
                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      No matching records found
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {hasDataSource
                        ? 'Try clearing your test keyword or checking a different Module.'
                        : 'Select a Module or Saved Query on the left to see live records.'}
                    </p>
                  </div>
                ) : defaultLayout === 'cards' ? (
                  <div
                    className={cn(
                      'p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-zinc-50/40 dark:bg-zinc-950/40',
                      stickyFooter && 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'
                    )}
                  >
                    {displayRows.slice(0, 9).map((row) => (
                      <div
                        key={row.id}
                        className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                      >
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                          {resolveRowTitle(row).primary}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {visibleColumns.slice(0, 4).map(({ col, originalIndex }) => {
                            const isSelected =
                              selection.type === 'column' && selection.index === originalIndex;
                            return (
                              <div
                                key={`${col.name}_${originalIndex}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelect({ type: 'column', index: originalIndex });
                                }}
                                className={cn(
                                  'p-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors',
                                  isSelected
                                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40'
                                    : 'border-transparent hover:border-zinc-200 dark:hover:border-zinc-700'
                                )}
                              >
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {col.label}
                                </div>
                                <div className="truncate mt-0.5">{renderLiveCell(col, row)}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={cn(
                      defaultLayout === 'split' ? 'grid grid-cols-12' : '',
                      stickyFooter && 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'
                    )}
                  >
                    <div
                      className={cn(
                        'overflow-x-auto',
                        defaultLayout === 'split'
                          ? 'col-span-7 border-r border-zinc-200 dark:border-zinc-800'
                          : 'w-full'
                      )}
                    >
                      <table className="w-full text-left border-collapse">
                        <thead className={cn(stickyFooter && 'sticky top-0 z-10')}>
                          <tr className="bg-zinc-50/90 dark:bg-zinc-900/95 border-b border-zinc-200 dark:border-zinc-800">
                            {visibleColumns.map(({ col, originalIndex }) => {
                              const isSelected =
                                selection.type === 'column' && selection.index === originalIndex;
                              return (
                                <th
                                  key={`${col.name}_${originalIndex}`}
                                  draggable
                                  onDragStart={(e) => {
                                    setDragColIdx(originalIndex);
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onDrop={(e) => handleColumnZoneDrop(e, originalIndex)}
                                  onDragEnd={() => setDragColIdx(null)}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelect({ type: 'column', index: originalIndex });
                                  }}
                                  className={cn(
                                    headerPaddingClass,
                                    'text-xs font-normal whitespace-nowrap cursor-pointer select-none group transition-colors',
                                    isSelected
                                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ring-2 ring-inset ring-indigo-500/40'
                                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                                  )}
                                >
                                  <div className="flex items-center gap-1.5">
                                    <GripVertical
                                      size={11}
                                      className="text-zinc-300 dark:text-zinc-600 cursor-grab"
                                    />
                                    <span>{col.label}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRemoveColumn(originalIndex);
                                      }}
                                      className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-400 hover:text-rose-500 transition-opacity cursor-pointer"
                                      title="Remove column"
                                    >
                                      <X size={11} />
                                    </button>
                                  </div>
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody className={cn('divide-y divide-zinc-100 dark:divide-zinc-800/70 leading-5 bg-white dark:bg-[#101010]', bodyTextSize)}>
                          {displayRows.map((row, rIdx) => (
                            <tr
                              key={row.id}
                              onClick={(e) => {
                                if (defaultLayout === 'split') {
                                  e.stopPropagation();
                                  setSplitPreviewRowIdx(rIdx);
                                }
                              }}
                              className={cn(
                                'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30',
                                defaultLayout === 'split' &&
                                  splitPreviewRowIdx === rIdx &&
                                  'bg-indigo-50/40 dark:bg-indigo-950/20'
                              )}
                            >
                              {visibleColumns.map(({ col, originalIndex }) => (
                                <td
                                  key={`${row.id}_${col.name}_${originalIndex}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (defaultLayout === 'split') setSplitPreviewRowIdx(rIdx);
                                    onSelect({ type: 'column', index: originalIndex });
                                  }}
                                  className={cn(paddingClass, 'align-middle whitespace-nowrap cursor-pointer')}
                                >
                                  {renderLiveCell(col, row)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {defaultLayout === 'split' && splitRow && (
                      <div className="col-span-5 p-4 bg-zinc-50/40 dark:bg-zinc-950/40 space-y-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500">
                          {splitRow.module_name || 'Record'} Details
                        </div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                          {resolveRowTitle(splitRow).primary}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                            <span className="text-zinc-400 block">Status</span>
                            <span className="font-medium">{splitRow.status || '—'}</span>
                          </div>
                          <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                            <span className="text-zinc-400 block">Assigned To</span>
                            <span className="font-medium">
                              {splitRow.assignee_name || 'Unassigned'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Standardized Table Pagination Footer (matches SearchRenderer & Aurora Tables) */}
                {hasDataSource && (
                  <div className="px-4 py-2.5 bg-zinc-50 dark:bg-zinc-950/80 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
                    <span className="text-[11px]">
                      Showing{' '}
                      <span className="font-semibold text-zinc-900 dark:text-white">
                        {displayRows.length}
                      </span>{' '}
                      of{' '}
                      <span className="font-semibold text-zinc-900 dark:text-white">
                        {liveTotalCount.toLocaleString()}
                      </span>{' '}
                      {liveTotalCount === 1 ? 'record' : 'records'}
                    </span>

                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onLivePageChange(Math.max(1, livePage - 1))}
                        disabled={livePage <= 1 || liveLoading}
                        className="p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        title="Previous page"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span className="text-[11px] font-medium px-1.5">
                        Page {livePage} of {Math.max(1, Math.ceil(liveTotalCount / Math.max(pageSize, 1)))}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onLivePageChange(
                            Math.min(
                              Math.max(1, Math.ceil(liveTotalCount / Math.max(pageSize, 1))),
                              livePage + 1
                            )
                          )
                        }
                        disabled={
                          livePage >= Math.max(1, Math.ceil(liveTotalCount / Math.max(pageSize, 1))) ||
                          liveLoading
                        }
                        className="p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        title="Next page"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
