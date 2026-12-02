import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { cn, Button } from './Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from './AuroraModal';
import { 
  ChevronLeft, ChevronRight, ArrowUpDown, ChevronUp, ChevronDown, 
  Check, Minus, Download, Trash2, UserCheck, Tag, X, Inbox, Search, Filter,
  Table as TableIcon, Edit3, MoreHorizontal,
  FolderInput, Star, GripVertical
} from 'lucide-react';
import { PageLoader, TopProgressBar } from './PageLoader';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { 
  TableFilterBar, 
  TableFilterState, 
  FilterFieldOption, 
  filterRecordsByTableFilterState 
} from './TableFilterBar';

// New Sub-components
import { 
  PersonCell, 
  StatusCell, 
  DateCell, 
  CurrencyCell, 
  CalculatedCell, 
  LineageInfo 
} from './table/TableSemanticCells';
import { SpreadsheetGrid } from './table/SpreadsheetGrid';
import { GroupConfig, GroupHeaderRow, groupDataRecords, getRecordValue } from './table/TableGrouping';
import { GroupBySelector } from './table/GroupBySelector';
import { TableChartVisualizer } from './table/TableChartVisualizer';
import { DataLineageModal } from './table/DataLineageModal';

export interface Column<T> {
  id?: string;
  removable?: boolean;
  header: string;
  accessor: keyof T | ((item: T) => React.ReactNode);
  sortable?: boolean;
  sortKey?: keyof T;
  filterable?: boolean;
  filterKey?: string;
  className?: string;
  style?: React.CSSProperties;
  align?: 'left' | 'center' | 'right';
  width?: string | number;
  minWidth?: string | number;
  maxWidth?: string | number;
  sticky?: 'left' | 'right';
  
  // Semantic Intelligence
  type?: 'text' | 'person' | 'status' | 'date' | 'currency' | 'number' | 'calculated';
  currency?: string;
  statusOptions?: (string | { label: string; value: string; color?: string })[];
  lineage?: LineageInfo | ((item: T) => LineageInfo | undefined);
}

export interface BulkActionOption {
  label: string;
  value: string;
  color?: string;
}

export interface TableRowAction<T> {
  label: string;
  icon?: React.ReactNode;
  onClick: (item: T) => void;
  variant?: 'default' | 'danger';
  disabled?: boolean;
}

export interface TableProps<T> {
  data: T[];
  columns: Column<T>[];
  loading?: boolean;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  pagination?: boolean;
  page?: number;
  onPageChange?: (page: number) => void;
  totalCount?: number;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  className?: string;
  headerActions?: React.ReactNode;
  noContainer?: boolean;
  density?: 'compact' | 'standard' | 'spacious';
  
  // Multi-row Selection & Bulk Actions
  enableSelection?: boolean; // Default is true for enterprise utility
  selectedRowIds?: (string | number)[];
  onSelectionChange?: (selectedIds: (string | number)[], selectedItems: T[]) => void;
  hideInternalBulkBar?: boolean;
  bulkActions?: React.ReactNode | ((selectedIds: (string | number)[], selectedItems: T[], clearSelection: () => void) => React.ReactNode);
  onBulkDelete?: (selectedIds: (string | number)[], selectedItems: T[], clearSelection: () => void) => void;
  onBulkMove?: (selectedIds: (string | number)[], selectedItems: T[], clearSelection: () => void) => void;
  onBulkStar?: (selectedIds: (string | number)[], selectedItems: T[], star: boolean, clearSelection: () => void) => void;
  onBulkAssign?: (selectedIds: (string | number)[], selectedItems: T[], assigneeId: string, clearSelection: () => void) => void;
  onBulkStatusChange?: (selectedIds: (string | number)[], selectedItems: T[], status: string, clearSelection: () => void) => void;
  onExportSelected?: (selectedIds: (string | number)[], selectedItems: T[]) => void;
  assigneeOptions?: { id: string; name: string; avatarUrl?: string; status?: string }[];
  statusOptions?: (string | BulkActionOption)[];
  
  // Toolbar features
  title?: string;
  subtitle?: string;
  searchable?: boolean;
  searchValue?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  stickyHeader?: boolean;

  // Filter Bar Features
  enableFilters?: boolean;
  filterFields?: FilterFieldOption[];
  filterState?: TableFilterState;
  onFilterChange?: (state: TableFilterState) => void;
  filterScopeId?: string;
  enableSavedViews?: boolean;
  scopeType?: 'MODULE' | 'QUEUE' | 'WORKSPACE';
  scopeId?: string;
  tenantId?: string;
  token?: string;
  currentUserId?: string;
  currentUserName?: string;

  // NEW: Opt-in Spreadsheet Edit Mode (Mode, not default)
  enableSpreadsheetMode?: boolean;
  isEditMode?: boolean;
  onEditModeChange?: (isEdit: boolean) => void;
  onSaveBatch?: (records: Partial<T>[]) => Promise<void> | void;

  // NEW: Grouping & Aggregations
  enableGrouping?: boolean;
  groupConfig?: GroupConfig | null;
  onGroupChange?: (group: GroupConfig | null) => void;

  // NEW: Multi-Modal Layouts & View Modes
  enableChartToggle?: boolean;
  viewMode?: 'table' | 'chart';
  onViewModeChange?: (mode: 'table' | 'chart') => void;

  // NEW: Row Actions & Command Palette
  rowActions?: (item: T) => TableRowAction<T>[];
  renderRowActions?: (item: T) => React.ReactNode;

  // NEW: Data Lineage & Calculation Explanation
  enableLineage?: boolean;
  onExplainLineage?: (lineage: LineageInfo, item: T, col: Column<T>) => void;

  // NEW: Conditional Formatting & Row Styles
  rowClassName?: (item: T) => string | undefined;
  rowStyle?: (item: T) => React.CSSProperties | undefined;

  // Design Mode (Module Studio interactive column editing)
  designMode?: {
    selectedColumnId?: string | null;
    onSelectColumn?: (colId: string) => void;
    onReorderColumn?: (sourceColId: string, targetColId: string, position: 'before' | 'after') => void;
    onResizeColumn?: (colId: string, widthPx: number) => void;
    onRemoveColumn?: (colId: string) => void;
    onDropField?: (fieldId: string, isSystem: boolean, targetColId: string | null, position: 'before' | 'after') => void;
  };
}

// Custom Glass Checkbox
const GlassCheckbox: React.FC<{
  checked: boolean;
  indeterminate?: boolean;
  onChange: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}> = ({ checked, indeterminate, onChange, ariaLabel }) => {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel || 'Select row'}
      onClick={(e) => {
        e.stopPropagation();
        onChange(e);
      }}
      className={cn(
        "w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center transition-all duration-150 cursor-pointer focus:outline-none select-none",
        checked || indeterminate
          ? "bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-indigo-500/30 dark:bg-indigo-500 dark:border-indigo-500"
          : "border-zinc-300 dark:border-zinc-700 bg-white/50 dark:bg-zinc-800/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-white dark:hover:bg-zinc-800"
      )}
    >
      {checked ? (
        <Check size={10} strokeWidth={3} className="animate-in fade-in zoom-in duration-100" />
      ) : indeterminate ? (
        <Minus size={10} strokeWidth={3} className="animate-in fade-in zoom-in duration-100" />
      ) : null}
    </button>
  );
};

export function Table<T extends { id: string | number }>({
  data = [],
  columns = [],
  loading = false,
  onRowClick,
  emptyMessage = 'No data found',
  emptyIcon,
  pagination = true,
  page: controlledPage,
  onPageChange,
  totalCount,
  pageSize: initialPageSize = 10,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  className,
  headerActions,
  noContainer = false,
  density = 'standard',
  
  // Selection
  enableSelection = true,
  selectedRowIds: controlledSelectedIds,
  onSelectionChange,
  hideInternalBulkBar = false,
  bulkActions,
  onBulkDelete,
  onBulkMove,
  onBulkStar,
  onBulkAssign,
  onBulkStatusChange,
  onExportSelected,
  assigneeOptions = [],
  statusOptions = [],
  
  // Filter Bar
  enableFilters: _enableFilters = false,
  filterFields,
  filterState: controlledFilterState,
  onFilterChange,
  filterScopeId,
  enableSavedViews = false,
  scopeType,
  scopeId,
  tenantId,
  token,
  currentUserId,
  currentUserName,

  // Toolbar
  title,
  subtitle,
  searchable = false,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  stickyHeader = true,

  // New Features
  enableSpreadsheetMode = false,
  isEditMode: controlledEditMode,
  onEditModeChange,
  onSaveBatch,

  enableGrouping = true,
  groupConfig: controlledGroupConfig,
  onGroupChange,

  enableChartToggle: _enableChartToggle = false,
  viewMode: controlledViewMode,
  onViewModeChange: _onViewModeChange,

  rowActions,
  renderRowActions,
  enableLineage: _enableLineage = true,
  onExplainLineage,
  rowClassName,
  rowStyle,
  designMode
}: TableProps<T>) {
  const [designDraggingColId, setDesignDraggingColId] = useState<string | null>(null);
  const [designDropTarget, setDesignDropTarget] = useState<{ colId: string; side: 'before' | 'after' } | null>(null);
  const [designResizingCol, setDesignResizingCol] = useState<{ colId: string; width: number } | null>(null);
  const designResizeStateRef = useRef<{ colId: string; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    if (!designResizingCol) return;
    const handleMouseMove = (e: MouseEvent) => {
      const state = designResizeStateRef.current;
      if (!state) return;
      const nextWidth = Math.max(72, Math.min(600, Math.round(state.startWidth + (e.clientX - state.startX))));
      setDesignResizingCol({ colId: state.colId, width: nextWidth });
    };
    const handleMouseUp = (e: MouseEvent) => {
      const state = designResizeStateRef.current;
      if (state) {
        const finalWidth = Math.max(72, Math.min(600, Math.round(state.startWidth + (e.clientX - state.startX))));
        designMode?.onResizeColumn?.(state.colId, finalWidth);
      }
      designResizeStateRef.current = null;
      setDesignResizingCol(null);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [designResizingCol !== null, designMode]);
  const [internalPage, setInternalPage] = useState(1);
  const [internalPageSize, setInternalPageSize] = useState(initialPageSize);
  const [sortConfig, setSortConfig] = useState<{ key: keyof T; direction: 'asc' | 'desc' } | null>(null);
  const [internalSearch, setInternalSearch] = useState('');
  
  // View Modes & Modes
  const [internalEditMode, setInternalEditMode] = useState(false);
  const isEditMode = controlledEditMode !== undefined ? controlledEditMode : internalEditMode;
  const setEditMode = (mode: boolean) => {
    if (onEditModeChange) onEditModeChange(mode);
    else setInternalEditMode(mode);
  };

  const [internalViewMode] = useState<'table' | 'chart'>('table');
  const activeViewMode = controlledViewMode !== undefined ? controlledViewMode : internalViewMode;

  // Grouping State
  const [internalGroupConfig, setInternalGroupConfig] = useState<GroupConfig | null>(null);
  const activeGroupConfig = controlledGroupConfig !== undefined ? controlledGroupConfig : internalGroupConfig;
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Lineage Modal State
  const [lineageModalState, setLineageModalState] = useState<{
    isOpen: boolean;
    lineage: LineageInfo | null;
    recordId?: string | number;
    fieldName?: string;
  }>({ isOpen: false, lineage: null });

  // Row Action Open State
  const [activeRowActionMenuId, setActiveRowActionMenuId] = useState<string | number | null>(null);

  // Filter Bar State
  const [internalFilterState, setInternalFilterState] = useState<TableFilterState>({ matchType: 'and', clauses: [] });
  const [targetFieldToOpen, setTargetFieldToOpen] = useState<string | null>(null);

  // Reset internal filter state when filterScopeId changes
  const prevScopeRef = useRef(filterScopeId);
  useEffect(() => {
    if (filterScopeId !== prevScopeRef.current) {
      prevScopeRef.current = filterScopeId;
      if (!onFilterChange) {
        setInternalFilterState({ matchType: 'and', clauses: [] });
      }
    }
  }, [filterScopeId, onFilterChange]);

  const activeFilterState = controlledFilterState !== undefined ? controlledFilterState : internalFilterState;
  const handleFilterChange = (next: TableFilterState) => {
    if (onFilterChange) {
      onFilterChange(next);
    } else {
      setInternalFilterState(next);
    }
  };

  const computedFilterFields: FilterFieldOption[] = useMemo(() => {
    if (filterFields && filterFields.length > 0) return filterFields;
    return columns
      .filter(col => col.filterable !== false && (col.filterKey || typeof col.accessor === 'string'))
      .map(col => {
        const id = col.filterKey || (typeof col.accessor === 'string' ? col.accessor : col.header);
        return {
          id: String(id),
          label: col.header,
          type: (col.type === 'person' ? 'user' : col.type === 'status' ? 'select' : col.type || 'text') as any
        };
      });
  }, [filterFields, columns]);

  // Prune any clauses that don't belong to the current fields schema
  useEffect(() => {
    if (controlledFilterState !== undefined || computedFilterFields.length === 0) return;
    setInternalFilterState(prev => {
      const validFieldIds = new Set(computedFilterFields.map(f => f.id));
      const validClauses = prev.clauses.filter(c => validFieldIds.has(c.fieldId));
      if (validClauses.length !== prev.clauses.length) {
        return {
          ...prev,
          clauses: validClauses
        };
      }
      return prev;
    });
  }, [computedFilterFields, controlledFilterState]);

  const isControlledPage = controlledPage !== undefined;
  const currentPage = isControlledPage ? controlledPage : internalPage;
  const setCurrentPage = (p: number | ((prev: number) => number)) => {
    const nextPage = typeof p === 'function' ? p(currentPage) : p;
    if (isControlledPage && onPageChange) {
      onPageChange(nextPage);
    } else {
      setInternalPage(nextPage);
    }
  };

  const isControlledPageSize = onPageSizeChange !== undefined;
  const currentPageSize = isControlledPageSize && initialPageSize ? initialPageSize : internalPageSize;
  const handlePageSizeChange = (newPageSize: number) => {
    if (isControlledPageSize && onPageSizeChange) {
      onPageSizeChange(newPageSize);
    } else {
      setInternalPageSize(newPageSize);
      setInternalPage(1);
    }
  };

  const isControlledSearch = searchValue !== undefined;
  const activeSearch = isControlledSearch ? searchValue : internalSearch;
  const handleSearchChange = (query: string) => {
    if (isControlledSearch && onSearchChange) {
      onSearchChange(query);
    } else {
      setInternalSearch(query);
      setCurrentPage(1);
    }
  };

  // Multi-selection state
  const isControlledSelection = controlledSelectedIds !== undefined;
  const [internalSelectedIds, setInternalSelectedIds] = useState<(string | number)[]>([]);
  const selectedIds = isControlledSelection ? controlledSelectedIds : internalSelectedIds;

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [lastSelectedIdx, setLastSelectedIdx] = useState<number | null>(null);

  // Bulk Action Menus
  const [showAssignMenu, setShowAssignMenu] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

  // Client-side search & filter
  const filteredData = useMemo(() => {
    let result = [...data];

    if (activeSearch && !isControlledSearch) {
      const q = activeSearch.toLowerCase();
      result = result.filter(item => {
        return Object.entries(item).some(([_key, val]) => {
          if (val === null || val === undefined) return false;
          if (typeof val === 'object') {
            return JSON.stringify(val).toLowerCase().includes(q);
          }
          return String(val).toLowerCase().includes(q);
        });
      });
    }

    if (activeFilterState && activeFilterState.clauses.length > 0 && !onFilterChange) {
      result = filterRecordsByTableFilterState(result, activeFilterState);
    }

    return result;
  }, [data, activeSearch, isControlledSearch, activeFilterState, onFilterChange]);

  // Client-side Sort
  const sortedData = useMemo(() => {
    if (!sortConfig) return filteredData;
    return [...filteredData].sort((a, b) => {
      const aVal = getRecordValue(a, String(sortConfig.key));
      const bVal = getRecordValue(b, String(sortConfig.key));
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined || aVal === '') return 1;
      if (bVal === null || bVal === undefined || bVal === '') return -1;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      return sortConfig.direction === 'asc' ? aStr.localeCompare(bStr) : bStr.localeCompare(aStr);
    });
  }, [filteredData, sortConfig]);

  // Grouping computation
  const groupedData = useMemo(() => {
    if (!activeGroupConfig) return null;
    return groupDataRecords(sortedData, activeGroupConfig, columns, assigneeOptions, computedFilterFields);
  }, [sortedData, activeGroupConfig, columns, assigneeOptions, computedFilterFields]);

  // Client-side pagination
  const totalItems = totalCount !== undefined ? totalCount : sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / currentPageSize));

  const paginatedData = useMemo(() => {
    if (!pagination || totalCount !== undefined) {
      return sortedData;
    }
    const start = (currentPage - 1) * currentPageSize;
    return sortedData.slice(start, start + currentPageSize);
  }, [sortedData, pagination, totalCount, currentPage, currentPageSize]);

  // Power-user keyboard navigation (J/K or ArrowDown/ArrowUp + Enter to open)
  const [focusedRowIdx, setFocusedRowIdx] = useState<number | null>(null);

  useEffect(() => {
    setFocusedRowIdx(null);
  }, [currentPage, activeSearch, activeGroupConfig]);

  useEffect(() => {
    if (!onRowClick || isEditMode || paginatedData.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'j' || e.key === 'ArrowDown') {
        if (e.key === 'j') e.preventDefault();
        setFocusedRowIdx((prev) => {
          if (prev === null) return 0;
          return Math.min(paginatedData.length - 1, prev + 1);
        });
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        if (e.key === 'k') e.preventDefault();
        setFocusedRowIdx((prev) => {
          if (prev === null) return 0;
          return Math.max(0, prev - 1);
        });
      } else if (e.key === 'Enter' && focusedRowIdx !== null && paginatedData[focusedRowIdx]) {
        e.preventDefault();
        onRowClick(paginatedData[focusedRowIdx]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onRowClick, isEditMode, paginatedData, focusedRowIdx]);

  // Selection helpers
  const selectedItems = useMemo(() => {
    return data.filter(d => selectedSet.has(d.id));
  }, [data, selectedSet]);

  const updateSelection = useCallback((nextIds: (string | number)[]) => {
    if (isControlledSelection && onSelectionChange) {
      const nextItems = data.filter(d => nextIds.includes(d.id));
      onSelectionChange(nextIds, nextItems);
    } else {
      setInternalSelectedIds(nextIds);
      if (onSelectionChange) {
        const nextItems = data.filter(d => nextIds.includes(d.id));
        onSelectionChange(nextIds, nextItems);
      }
    }
  }, [isControlledSelection, onSelectionChange, data]);

  const clearSelection = useCallback(() => {
    updateSelection([]);
  }, [updateSelection]);

  const toggleRow = useCallback((item: T, index: number, isShiftKey: boolean) => {
    const id = item.id;
    let next: (string | number)[];

    if (isShiftKey && lastSelectedIdx !== null && lastSelectedIdx !== index) {
      const start = Math.min(lastSelectedIdx, index);
      const end = Math.max(lastSelectedIdx, index);
      const rangeIds = paginatedData.slice(start, end + 1).map(r => r.id);
      const newSet = new Set(selectedIds);
      rangeIds.forEach(rId => newSet.add(rId));
      next = Array.from(newSet);
    } else {
      if (selectedSet.has(id)) {
        next = selectedIds.filter(x => x !== id);
      } else {
        next = [...selectedIds, id];
      }
      setLastSelectedIdx(index);
    }

    updateSelection(next);
  }, [lastSelectedIdx, paginatedData, selectedIds, selectedSet, updateSelection]);

  const isPageFullySelected = useMemo(() => {
    if (paginatedData.length === 0) return false;
    return paginatedData.every(r => selectedSet.has(r.id));
  }, [paginatedData, selectedSet]);

  const isPagePartiallySelected = useMemo(() => {
    if (isPageFullySelected) return false;
    return paginatedData.some(r => selectedSet.has(r.id));
  }, [paginatedData, selectedSet, isPageFullySelected]);

  const toggleSelectAllPage = useCallback(() => {
    if (isPageFullySelected) {
      const pageIds = new Set(paginatedData.map(r => r.id));
      const next = selectedIds.filter(id => !pageIds.has(id));
      updateSelection(next);
    } else {
      const newSet = new Set(selectedIds);
      paginatedData.forEach(r => newSet.add(r.id));
      updateSelection(Array.from(newSet));
    }
  }, [isPageFullySelected, paginatedData, selectedIds, updateSelection]);

  const handleSort = (col: Column<T>) => {
    const sortKey = col.sortKey || (typeof col.accessor === 'string' ? col.accessor as keyof T : null);
    if (!sortKey) return;

    setSortConfig(prev => {
      if (prev?.key === sortKey) {
        if (prev.direction === 'asc') return { key: sortKey, direction: 'desc' };
        return null;
      }
      return { key: sortKey, direction: 'asc' };
    });
  };

  const handleDefaultExport = () => {
    if (onExportSelected) {
      onExportSelected(Array.from(selectedSet), selectedItems);
      return;
    }
    const itemsToExport = selectedItems.length > 0 ? selectedItems : paginatedData;
    if (itemsToExport.length === 0) {
      toast.error('No records available to export');
      return;
    }

    const headers = columns.map(c => c.header).join(',');
    const rows = itemsToExport.map(item => {
      return columns.map(col => {
        let val = typeof col.accessor === 'string' ? (item as any)[col.accessor] : '';
        if (typeof val === 'string') val = `"${val.replace(/"/g, '""')}"`;
        return val ?? '';
      }).join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `aurora_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${itemsToExport.length} record(s) to CSV`);
  };

  // Density styles
  const paddingClass = density === 'compact' ? 'px-3 py-1' : density === 'spacious' ? 'px-4 py-3.5' : 'px-3.5 py-2';
  const headerPaddingClass = density === 'compact' ? 'px-3 py-1.5' : density === 'spacious' ? 'px-4 py-2.5' : 'px-3.5 py-2';
  const checkboxPaddingClass = density === 'compact' ? 'py-1' : density === 'spacious' ? 'py-3.5' : 'py-2';
  const headerTextSize = 'text-xs';
  const bodyTextSize = density === 'compact' ? 'text-xs' : density === 'spacious' ? 'text-sm' : 'text-[13px]';

  // Pagination bounds
  const startIndex = (currentPage - 1) * currentPageSize;
  const endIndex = Math.min(startIndex + currentPageSize, totalItems);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const pageNumbers = getPageNumbers();
  const normalizedPageSizeOptions = pageSizeOptions && pageSizeOptions.length > 0 ? pageSizeOptions : [10, 25, 50, 100];
  const selectedCount = selectedSet.size;

  // Render Cell Content with Semantic Intelligence
  const renderCellContent = (item: T, col: Column<T>) => {
    // If accessor is a function, execute it
    if (typeof col.accessor === 'function') {
      return col.accessor(item);
    }

    const rawVal = (item as any)[col.accessor];

    // Check semantic column type
    const colType = col.type || (() => {
      const key = String(col.accessor).toLowerCase();
      if (key.includes('status') || key.includes('state')) return 'status';
      if (key.includes('assignee') || key.includes('user') || key.includes('owner') || key.includes('member')) return 'person';
      if (key.includes('date') || key.includes('due') || key.includes('createdat') || key.includes('updatedat')) return 'date';
      if (key.includes('price') || key.includes('amount') || key.includes('cost') || key.includes('revenue') || key.includes('salary') || key.includes('fee')) return 'currency';
      return 'text';
    })();

    if (colType === 'person') {
      const memberObj = assigneeOptions.find(m => m.id === rawVal || m.name === rawVal);
      const personData = memberObj || (typeof rawVal === 'object' ? rawVal : { name: String(rawVal || '') });
      return <PersonCell person={personData} />;
    }

    if (colType === 'status') {
      const opts = col.statusOptions || statusOptions;
      return (
        <StatusCell 
          value={String(rawVal ?? '')} 
          options={opts}
          canTransition={true}
          onStatusChange={(newStatus) => {
            if (onBulkStatusChange) {
              onBulkStatusChange([item.id], [item], newStatus, () => {});
            }
          }}
        />
      );
    }

    if (colType === 'date') {
      return <DateCell value={rawVal} includeTime={String(col.accessor).toLowerCase().includes('at')} />;
    }

    if (colType === 'currency') {
      return <CurrencyCell amount={rawVal} currency={col.currency || 'USD'} />;
    }

    if (colType === 'number') {
      if (rawVal === null || rawVal === undefined || rawVal === '') {
        return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
      }
      const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
      return (
        <span className="tabular-nums font-normal text-zinc-700 dark:text-zinc-200">
          {Number.isFinite(num) ? num.toLocaleString() : String(rawVal)}
        </span>
      );
    }

    if (colType === 'calculated' || col.lineage) {
      const lin = typeof col.lineage === 'function' ? col.lineage(item) : col.lineage;
      return (
        <CalculatedCell 
          value={rawVal} 
          lineage={lin}
          onExplain={(l) => {
            if (onExplainLineage) onExplainLineage(l, item, col);
            setLineageModalState({
              isOpen: true,
              lineage: l,
              recordId: item.id,
              fieldName: col.header
            });
          }}
        />
      );
    }

    return rawVal === null || rawVal === undefined ? '' : String(rawVal);
  };

  const content = (
    <div className="flex flex-col h-full w-full min-h-0 relative">
      
      {/* Unified Single-Row Workbench Toolbar & Filter Bar */}
      <TableFilterBar
        className="px-5"
        fields={computedFilterFields}
        filterState={activeFilterState}
        onChange={handleFilterChange}
        enableSavedViews={enableSavedViews}
        scopeType={scopeType}
        scopeId={scopeId || filterScopeId}
        tenantId={tenantId}
        token={token}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        targetFieldToOpen={targetFieldToOpen}
        onClearTargetFieldToOpen={() => setTargetFieldToOpen(null)}
        totalFilteredRecords={sortedData.length}
        totalRecords={data.length}
        leftSlot={
          <div className="flex items-center gap-2 flex-wrap">
            {title && (
              <div className="flex items-center gap-2 mr-1">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-1.5 truncate">
                  <span>{title}</span>
                  {totalCount !== undefined && (
                    <span className="text-[11px] font-normal text-zinc-400 font-mono">({totalCount})</span>
                  )}
                </h3>
                {subtitle && <p className="text-[10px] text-zinc-400 hidden lg:inline truncate">· {subtitle}</p>}
              </div>
            )}

            {/* Prominent Google-style Tonal Search Pill */}
            {searchable && (
              <div className="relative w-56 sm:w-72 focus-within:sm:w-80 h-8 flex items-center transition-all duration-200">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none" size={14} />
                <input
                  type="text"
                  placeholder={searchPlaceholder}
                  value={activeSearch}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
                />
                {activeSearch && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                    title="Clear search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            {/* Group By Selector */}
            {enableGrouping && (
              <GroupBySelector
                columns={columns}
                activeGroupConfig={activeGroupConfig}
                onChange={(newConfig) => {
                  if (onGroupChange) onGroupChange(newConfig);
                  else setInternalGroupConfig(newConfig);
                }}
              />
            )}
          </div>
        }
        rightSlot={
          (enableSpreadsheetMode || onSaveBatch || headerActions) ? (
            <div className="flex items-center gap-2 flex-wrap">
              {/* Opt-In Spreadsheet Edit Mode Toggle */}
              {(enableSpreadsheetMode || onSaveBatch) && activeViewMode === 'table' && (
                <Button
                  variant={isEditMode ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setEditMode(!isEditMode)}
                  className={cn(
                    "h-8 text-xs font-medium gap-1.5 transition-all px-2.5 rounded-lg",
                    isEditMode ? "bg-amber-600 hover:bg-amber-700 text-white border-amber-600" : "text-zinc-700 dark:text-zinc-300"
                  )}
                  title="Toggle Excel-style keyboard navigation and multi-cell edit mode"
                >
                  <Edit3 size={13} />
                  <span>{isEditMode ? 'Exit Edit' : 'Edit Mode'}</span>
                </Button>
              )}

              {headerActions}
            </div>
          ) : undefined
        }
      />

      {/* VIEW MODE 1: SPREADSHEET EDIT MODE (OPT-IN ONLY) */}
      {isEditMode && activeViewMode === 'table' ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <SpreadsheetGrid
            data={sortedData}
            columns={columns}
            onSaveBatch={async (records) => {
              if (onSaveBatch) await onSaveBatch(records);
            }}
            onExitEditMode={() => setEditMode(false)}
          />
        </div>
      ) : activeViewMode === 'chart' ? (
        /* VIEW MODE 2: INSTANT CHART VISUALIZER */
        <div className="flex-1 min-h-0 overflow-hidden">
          <TableChartVisualizer
            data={sortedData}
            columns={columns}
            groupByField={activeGroupConfig?.fieldKey}
            assigneeOptions={assigneeOptions}
            filterFields={computedFilterFields}
          />
        </div>
      ) : (
        /* VIEW MODE 3: STANDARD HIGH-SPEED READ & TRIAGE GRID (DEFAULT) */
        <div
          className="overflow-auto custom-scrollbar flex-1 min-h-0 relative bg-white dark:bg-[#101010]"
          onDragOver={designMode ? (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          } : undefined}
          onDragLeave={designMode ? (e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDesignDropTarget(null);
            }
          } : undefined}
          onDrop={designMode ? (e) => {
            e.preventDefault();
            setDesignDropTarget(null);
            setDesignDraggingColId(null);
            const jsonStr = e.dataTransfer.getData('application/json');
            if (jsonStr) {
              try {
                const data = JSON.parse(jsonStr);
                if (data?.type === 'master-column-add' && data.fieldId) {
                  e.stopPropagation();
                  designMode.onDropField?.(data.fieldId, Boolean(data.isSystem), null, 'after');
                }
              } catch { /* ignore malformed drag payload */ }
            }
          } : undefined}
        >
          {loading && (
            <div className="sticky top-0 left-0 right-0 z-30 h-0 overflow-visible pointer-events-none">
              <TopProgressBar />
            </div>
          )}
          <table className={cn("w-full text-left border-separate border-spacing-0", bodyTextSize)}>
            <thead className={cn(
              "bg-zinc-50/90 dark:bg-zinc-900/95 font-medium text-zinc-500 dark:text-zinc-400",
              stickyHeader && "sticky top-0 z-20",
              headerTextSize
            )}>
              <tr>
                {/* Selection Checkbox */}
                {enableSelection && (
                  <th className={cn("w-10 py-2 text-center transition-colors relative after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1px] after:bg-zinc-200 dark:after:bg-zinc-800 after:pointer-events-none", noContainer ? "pl-4 pr-2" : "px-2.5", stickyHeader && "sticky top-0 bg-zinc-50/90 dark:bg-zinc-900/95")}>
                    <div className="flex items-center justify-center">
                      <GlassCheckbox
                        checked={isPageFullySelected}
                        indeterminate={isPagePartiallySelected}
                        onChange={toggleSelectAllPage}
                        ariaLabel="Select all visible rows"
                      />
                    </div>
                  </th>
                )}

                {columns.map((col, idx) => {
                  const isSortable = !designMode && col.sortable && (col.sortKey || typeof col.accessor === 'string');
                  const sortKey = col.sortKey || (typeof col.accessor === 'string' ? col.accessor as keyof T : null);
                  const isSorted = sortConfig?.key === sortKey;
                  const isFirstCol = idx === 0 && !enableSelection;
                  const isLastCol = idx === columns.length - 1 && !headerActions && !rowActions;

                  const colFilterKey = col.filterKey || (typeof col.accessor === 'string' ? String(col.accessor) : null);
                  const matchingFilterField = !designMode && colFilterKey ? computedFilterFields.find(f => f.id === colFilterKey || f.label.toLowerCase() === col.header.toLowerCase()) : null;
                  const isFilterActiveOnCol = matchingFilterField ? activeFilterState.clauses.some(c => c.fieldId === matchingFilterField.id) : false;

                  const isStickyRight = col.sticky === 'right';
                  const isStickyLeft = col.sticky === 'left';

                  const isDesignEditable = Boolean(designMode && col.id);
                  const isDesignDraggable = Boolean(isDesignEditable && col.id !== '_record_key');
                  const isDesignRemovable = Boolean(isDesignEditable && col.id !== '_record_key' && col.removable !== false);
                  const isDesignSelected = Boolean(isDesignEditable && designMode?.selectedColumnId === col.id);
                  const isDropBefore = Boolean(isDesignEditable && designDropTarget?.colId === col.id && designDropTarget.side === 'before');
                  const isDropAfter = Boolean(isDesignEditable && designDropTarget?.colId === col.id && designDropTarget.side === 'after');
                  const liveResizeWidth = designResizingCol && designResizingCol.colId === col.id ? designResizingCol.width : undefined;

                  return (
                    <th 
                      key={col.id || idx}
                      draggable={isDesignDraggable}
                      onDragStart={isDesignDraggable ? (e) => {
                        e.dataTransfer.setData('application/x-aurora-col', col.id!);
                        e.dataTransfer.effectAllowed = 'move';
                        setDesignDraggingColId(col.id!);
                      } : undefined}
                      onDragEnd={isDesignEditable ? () => {
                        setDesignDraggingColId(null);
                        setDesignDropTarget(null);
                      } : undefined}
                      onDragOver={isDesignEditable ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'move';
                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        const side: 'before' | 'after' = col.id === '_record_key'
                          ? 'after'
                          : (e.clientX - rect.left < rect.width / 2 ? 'before' : 'after');
                        if (designDropTarget?.colId !== col.id || designDropTarget?.side !== side) {
                          setDesignDropTarget({ colId: col.id!, side });
                        }
                      } : undefined}
                      onDragLeave={isDesignEditable ? (e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDesignDropTarget(prev => prev?.colId === col.id ? null : prev);
                        }
                      } : undefined}
                      onDrop={isDesignEditable ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const side: 'before' | 'after' = designDropTarget?.colId === col.id
                          ? designDropTarget.side
                          : (col.id === '_record_key' ? 'after' : 'before');
                        setDesignDropTarget(null);
                        setDesignDraggingColId(null);

                        const draggedColId = e.dataTransfer.getData('application/x-aurora-col');
                        if (draggedColId) {
                          if (draggedColId !== col.id) {
                            designMode?.onReorderColumn?.(draggedColId, col.id!, side);
                          }
                          return;
                        }

                        const jsonStr = e.dataTransfer.getData('application/json');
                        if (jsonStr) {
                          try {
                            const data = JSON.parse(jsonStr);
                            if (data?.type === 'master-column-add' && data.fieldId) {
                              designMode?.onDropField?.(data.fieldId, Boolean(data.isSystem), col.id!, side);
                            }
                          } catch { /* ignore malformed drag payload */ }
                        }
                      } : undefined}
                      className={cn(
                        headerPaddingClass,
                        isFirstCol && noContainer && "pl-4",
                        isLastCol && noContainer && "pr-4",
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                        'transition-colors text-xs font-medium text-zinc-500 dark:text-zinc-400 select-none whitespace-nowrap group relative after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1px] after:bg-zinc-200 dark:after:bg-zinc-800 after:pointer-events-none',
                        isSortable && 'cursor-pointer hover:text-zinc-900 dark:hover:text-zinc-200',
                        isDesignEditable && (isDesignDraggable ? 'cursor-grab active:cursor-grabbing hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 hover:text-zinc-900 dark:hover:text-white' : 'cursor-pointer hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10'),
                        isDesignSelected && 'bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
                        designDraggingColId === col.id && 'opacity-40',
                        isStickyRight && "sticky right-0 bg-zinc-50/90 dark:bg-zinc-900/95 z-20",
                        isStickyLeft && "sticky left-0 bg-zinc-50/90 dark:bg-zinc-900/95 z-20 shadow-[4px_0_8px_rgba(0,0,0,0.03)] dark:shadow-[4px_0_8px_rgba(0,0,0,0.2)]"
                      )}
                      style={{ 
                        width: liveResizeWidth ? `${liveResizeWidth}px` : col.width, 
                        minWidth: liveResizeWidth ? `${liveResizeWidth}px` : (col.minWidth || col.width), 
                        maxWidth: col.maxWidth,
                        ...col.style,
                        ...(liveResizeWidth ? { width: `${liveResizeWidth}px`, minWidth: `${liveResizeWidth}px` } : {})
                      }}
                      onClick={(e) => {
                        if (isDesignEditable) {
                          e.stopPropagation();
                          designMode?.onSelectColumn?.(col.id!);
                        } else if (isSortable) {
                          handleSort(col);
                        }
                      }}
                      title={isDesignEditable ? (isDesignDraggable ? 'Click to configure · Drag to reorder · Drag right edge to resize' : 'Click to configure · Drag right edge to resize') : undefined}
                    >
                      {/* Drop insertion indicator bars */}
                      {isDropBefore && (
                        <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-indigo-500 z-30 pointer-events-none shadow-[0_0_6px_rgba(99,102,241,0.8)]" />
                      )}
                      {isDropAfter && (
                        <div className="absolute right-0 top-0 bottom-0 w-0.5 bg-indigo-500 z-30 pointer-events-none shadow-[0_0_6px_rgba(99,102,241,0.8)]" />
                      )}

                      <div className={cn(
                        "flex items-center gap-1",
                        col.align === 'right' ? 'justify-end' : col.align === 'center' ? 'justify-center' : 'justify-start'
                      )}>
                        {isDesignDraggable && (
                          <GripVertical size={11} className="text-zinc-300 dark:text-zinc-600 group-hover:text-indigo-500 shrink-0 -ml-0.5 transition-colors" />
                        )}
                        <span>{col.header}</span>
                        {isDesignRemovable && (
                          <button
                            type="button"
                            draggable={false}
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              designMode?.onRemoveColumn?.(col.id!);
                            }}
                            className="ml-0.5 p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-500/20 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Remove column"
                          >
                            <X size={11} />
                          </button>
                        )}
                        {isSortable && (
                          <div className={cn(
                            "flex items-center transition-opacity",
                            isSorted ? "opacity-100" : "opacity-0 group-hover:opacity-70"
                          )}>
                            {isSorted ? (
                              sortConfig.direction === 'asc' ? <ChevronUp size={12} className="text-indigo-500" /> : <ChevronDown size={12} className="text-indigo-500" />
                            ) : (
                              <ArrowUpDown size={11} className="text-zinc-400" />
                            )}
                          </div>
                        )}
                        {matchingFilterField && col.filterable !== false && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTargetFieldToOpen(matchingFilterField.id);
                            }}
                            className={cn(
                              "p-0.5 rounded transition-all",
                              isFilterActiveOnCol ? "text-indigo-600 opacity-100" : "text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                            )}
                          >
                            <Filter size={10} className={isFilterActiveOnCol ? "fill-indigo-600" : ""} />
                          </button>
                        )}
                      </div>

                      {/* Right-edge column resize handle in design mode */}
                      {isDesignEditable && (
                        <div
                          draggable={false}
                          onClick={(e) => e.stopPropagation()}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            const th = e.currentTarget.parentElement;
                            const startWidth = th ? th.getBoundingClientRect().width : 160;
                            designResizeStateRef.current = {
                              colId: col.id!,
                              startX: e.clientX,
                              startWidth
                            };
                            setDesignResizingCol({ colId: col.id!, width: Math.round(startWidth) });
                          }}
                          className={cn(
                            "absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-20 transition-colors",
                            designResizingCol?.colId === col.id
                              ? "bg-indigo-500"
                              : "hover:bg-indigo-400/60"
                          )}
                          title="Drag to resize column"
                        />
                      )}
                    </th>
                  );
                })}

                {/* Contextual Row Action Column */}
                {(rowActions || renderRowActions) && (
                  <th className={cn("w-10 text-center py-2 relative after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1px] after:bg-zinc-200 dark:after:bg-zinc-800 after:pointer-events-none", noContainer ? "pr-4" : "px-2.5")}>
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-[#101010]">
              {loading && paginatedData.length === 0 ? (
                <tr className="bg-white dark:bg-[#101010]">
                  <td
                    colSpan={columns.length + (enableSelection ? 1 : 0) + (rowActions || renderRowActions ? 1 : 0)}
                    className="py-16 text-center"
                  >
                    <PageLoader
                      variant="compact"
                      icon={TableIcon}
                      label="Loading records..."
                      className="py-8"
                    />
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr className="bg-white dark:bg-[#101010]">
                  <td 
                    colSpan={columns.length + (enableSelection ? 1 : 0) + (rowActions || renderRowActions ? 1 : 0)} 
                    className="py-16 text-center"
                  >
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                        {emptyIcon || <Inbox size={24} />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">{emptyMessage}</p>
                        {activeSearch && <p className="text-xs text-zinc-400 mt-0.5">Try adjusting your search</p>}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : groupedData ? (
                /* GROUPED RENDERING */
                groupedData.map((group, gIdx) => {
                  const isCollapsed = collapsedGroups.has(group.groupValue);
                  const colSpanTotal = columns.length + (enableSelection ? 1 : 0) + (rowActions || renderRowActions ? 1 : 0);

                  return (
                    <React.Fragment key={`group_${gIdx}`}>
                      <GroupHeaderRow
                        groupValue={group.groupValue}
                        count={group.count}
                        isCollapsed={isCollapsed}
                        onToggle={() => {
                          setCollapsedGroups(prev => {
                            const next = new Set(prev);
                            if (next.has(group.groupValue)) next.delete(group.groupValue);
                            else next.add(group.groupValue);
                            return next;
                          });
                        }}
                        colSpan={colSpanTotal}
                        groupConfig={activeGroupConfig!}
                        aggregates={group.aggregates}
                      />
                      {!isCollapsed && group.items.map((item, rowIdx) => {
                        const rowId = item.id;
                        const isSelected = selectedSet.has(rowId);

                        return (
                          <tr 
                            key={String(rowId)} 
                            onClick={() => onRowClick?.(item)}
                            className={cn(
                              'group transition-colors duration-100 bg-white dark:bg-[#101010]',
                              isSelected ? 'bg-indigo-50/70 dark:bg-indigo-950/30' : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60',
                              onRowClick && 'cursor-pointer',
                              rowClassName?.(item)
                            )}
                            style={rowStyle?.(item)}
                          >
                            {enableSelection && (
                              <td 
                                className={cn("w-10 text-center align-middle border-b border-zinc-100 dark:border-zinc-800/70", checkboxPaddingClass, noContainer ? "pl-4 pr-2" : "px-2.5")}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-center">
                                  <GlassCheckbox
                                    checked={isSelected}
                                    onChange={(e) => toggleRow(item, rowIdx, e.shiftKey)}
                                  />
                                </div>
                              </td>
                            )}

                            {columns.map((col, idx) => {
                              const isStickyRight = col.sticky === 'right';
                              const isStickyLeft = col.sticky === 'left';
                              return (
                                <td 
                                  key={idx} 
                                  className={cn(
                                    paddingClass,
                                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                                    'text-zinc-700 dark:text-zinc-300 align-middle leading-5 border-b border-zinc-100 dark:border-zinc-800/70', 
                                    col.className,
                                    isStickyRight && "sticky right-0 bg-white dark:bg-[#101010] z-10 group-hover:z-20 group-hover:bg-zinc-50/95 dark:group-hover:bg-zinc-900/95",
                                    isStickyLeft && "sticky left-0 bg-white dark:bg-[#101010] z-10 group-hover:bg-zinc-50/90 dark:group-hover:bg-zinc-900/90 shadow-[4px_0_8px_rgba(0,0,0,0.03)] dark:shadow-[4px_0_8px_rgba(0,0,0,0.2)]"
                                  )} 
                                  style={{ 
                                    width: col.width, 
                                    minWidth: col.minWidth || col.width, 
                                    maxWidth: col.maxWidth,
                                    ...col.style 
                                  }}
                                >
                                  {renderCellContent(item, col)}
                                </td>
                              );
                            })}

                            {(rowActions || renderRowActions) && (
                              <td 
                                className={cn("w-12 text-center align-middle border-b border-zinc-200/50 dark:border-zinc-800/50", noContainer ? "pr-6" : "px-3")}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {renderRowActions ? (
                                  renderRowActions(item)
                                ) : rowActions ? (
                                  <div className="relative inline-block text-left">
                                    <button
                                      type="button"
                                      onClick={() => setActiveRowActionMenuId(activeRowActionMenuId === item.id ? null : item.id)}
                                      className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                    >
                                      <MoreHorizontal size={14} />
                                    </button>
                                    {activeRowActionMenuId === item.id && (
                                      <>
                                        <div className="fixed inset-0 z-40" onClick={() => setActiveRowActionMenuId(null)} />
                                        <div className="absolute right-0 top-full mt-1 z-50 w-44 p-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl animate-in fade-in zoom-in-95 duration-100 text-xs">
                                          {rowActions(item).map((act, aIdx) => (
                                            <button
                                              key={aIdx}
                                              disabled={act.disabled}
                                              onClick={() => {
                                                setActiveRowActionMenuId(null);
                                                act.onClick(item);
                                              }}
                                              className="w-full text-left px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
                                            >
                                              {act.icon}
                                              {act.label}
                                            </button>
                                          ))}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                ) : null}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              ) : (
                /* STANDARD FLAT RENDERING */
                paginatedData.map((item, rowIdx) => {
                  const rowId = item.id;
                  const isSelected = selectedSet.has(rowId);
                  const isFocused = focusedRowIdx === rowIdx;

                  return (
                    <tr 
                      key={String(rowId)} 
                      onClick={() => onRowClick?.(item)}
                      className={cn(
                        'group transition-colors duration-100 bg-white dark:bg-[#101010]',
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : isFocused
                          ? 'bg-indigo-50/40 dark:bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/40'
                          : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60',
                        onRowClick && 'cursor-pointer',
                        rowClassName?.(item)
                      )}
                      style={rowStyle?.(item)}
                    >
                      {enableSelection && (
                        <td 
                          className={cn("w-10 text-center align-middle border-b border-zinc-100 dark:border-zinc-800/70", checkboxPaddingClass, noContainer ? "pl-4 pr-2" : "px-2.5")}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center">
                            <GlassCheckbox
                              checked={isSelected}
                              onChange={(e) => toggleRow(item, rowIdx, e.shiftKey)}
                            />
                          </div>
                        </td>
                      )}

                      {columns.map((col, idx) => {
                        const isStickyRight = col.sticky === 'right';
                        const isStickyLeft = col.sticky === 'left';
                        return (
                          <td 
                            key={idx} 
                            className={cn(
                              paddingClass,
                              col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                              'text-zinc-700 dark:text-zinc-300 align-middle leading-5 border-b border-zinc-100 dark:border-zinc-800/70', 
                              col.className,
                              isStickyRight && "sticky right-0 bg-white dark:bg-[#101010] z-10 group-hover:z-20 group-hover:bg-zinc-50/95 dark:group-hover:bg-zinc-900/95",
                              isStickyLeft && "sticky left-0 bg-white dark:bg-[#101010] z-10 group-hover:bg-zinc-50/90 dark:group-hover:bg-zinc-900/90 shadow-[4px_0_8px_rgba(0,0,0,0.03)] dark:shadow-[4px_0_8px_rgba(0,0,0,0.2)]"
                            )} 
                            style={{ 
                              width: col.width, 
                              minWidth: col.minWidth || col.width, 
                              maxWidth: col.maxWidth,
                              ...col.style 
                            }}
                          >
                            {renderCellContent(item, col)}
                          </td>
                        );
                      })}

                      {(rowActions || renderRowActions) && (
                        <td 
                          className={cn("w-12 text-center align-middle border-b border-zinc-200/50 dark:border-zinc-800/50", noContainer ? "pr-6" : "px-3")}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderRowActions ? (
                            renderRowActions(item)
                          ) : rowActions ? (
                            <div className="relative inline-block text-left">
                              <button
                                type="button"
                                onClick={() => setActiveRowActionMenuId(activeRowActionMenuId === item.id ? null : item.id)}
                                className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <MoreHorizontal size={14} />
                              </button>
                              {activeRowActionMenuId === item.id && (
                                <>
                                  <div className="fixed inset-0 z-40" onClick={() => setActiveRowActionMenuId(null)} />
                                  <div className="absolute right-0 top-full mt-1 z-50 w-44 p-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl animate-in fade-in zoom-in-95 duration-100 text-xs">
                                    {rowActions(item).map((act, aIdx) => (
                                      <button
                                        key={aIdx}
                                        disabled={act.disabled}
                                        onClick={() => {
                                          setActiveRowActionMenuId(null);
                                          act.onClick(item);
                                        }}
                                        className={cn(
                                          "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors",
                                          act.variant === 'danger' 
                                            ? "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40" 
                                            : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                        )}
                                      >
                                        {act.icon}
                                        <span className="truncate">{act.label}</span>
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          ) : null}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Floating Glass Bulk Action Bar */}
      <AnimatePresence>
        {!hideInternalBulkBar && enableSelection && selectedCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="sticky bottom-4 left-0 right-0 z-30 mx-auto w-fit max-w-[95%] sm:max-w-xl"
          >
            <div className="flex items-center gap-2 p-1.5 px-3 rounded-xl bg-white/95 dark:bg-zinc-900/95 text-zinc-700 dark:text-zinc-200 backdrop-blur-xl border border-zinc-200/90 dark:border-zinc-800 shadow-[0_12px_36px_-8px_rgba(0,0,0,0.14),0_4px_12px_-2px_rgba(0,0,0,0.06)] dark:shadow-2xl dark:shadow-black/60">
              <div className="flex items-center gap-1.5 pr-2.5 border-r border-zinc-200 dark:border-zinc-800">
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md bg-indigo-600 text-white text-[11px] font-semibold tabular-nums">
                  {selectedCount}
                </span>
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hidden sm:inline">Selected</span>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Deselect all"
                >
                  <X size={13} />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {onBulkAssign && assigneeOptions.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAssignMenu(!showAssignMenu);
                        setShowStatusMenu(false);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                    >
                      <UserCheck size={13} className="text-zinc-500 dark:text-zinc-400" />
                      <span>Assign</span>
                    </button>
                    {showAssignMenu && (
                      <div className="absolute bottom-full mb-2 left-0 w-48 p-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl dark:shadow-2xl z-50">
                        {assigneeOptions.map((user) => (
                          <button
                            key={user.id}
                            type="button"
                            onClick={() => {
                              onBulkAssign(Array.from(selectedSet), selectedItems, user.id, clearSelection);
                              setShowAssignMenu(false);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-left rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                            <span className="truncate">{user.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {onBulkStatusChange && statusOptions.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setShowStatusMenu(!showStatusMenu);
                        setShowAssignMenu(false);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                    >
                      <Tag size={13} className="text-zinc-500 dark:text-zinc-400" />
                      <span>Status</span>
                    </button>
                    {showStatusMenu && (
                      <div className="absolute bottom-full mb-2 left-0 w-44 p-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl dark:shadow-2xl z-50">
                        {statusOptions.map((opt, i) => {
                          const label = typeof opt === 'string' ? opt : opt.label;
                          const value = typeof opt === 'string' ? opt : opt.value;
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                onBulkStatusChange(Array.from(selectedSet), selectedItems, value, clearSelection);
                                setShowStatusMenu(false);
                              }}
                              className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-left rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {onBulkMove && (
                  <button
                    type="button"
                    onClick={() => onBulkMove(Array.from(selectedSet), selectedItems, clearSelection)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                    title="Move selected to another module"
                  >
                    <FolderInput size={13} className="text-zinc-500 dark:text-zinc-400" />
                    <span>Move</span>
                  </button>
                )}

                {onBulkStar && (
                  <button
                    type="button"
                    onClick={() => onBulkStar(Array.from(selectedSet), selectedItems, true, clearSelection)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors cursor-pointer"
                    title="Star selected records"
                  >
                    <Star size={13} className="fill-amber-400 text-amber-500 dark:text-amber-400" />
                    <span className="hidden sm:inline">Star</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDefaultExport}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                  title="Export selected as CSV"
                >
                  <Download size={13} className="text-zinc-500 dark:text-zinc-400" />
                  <span className="hidden sm:inline">Export</span>
                </button>

                {typeof bulkActions === 'function' 
                  ? bulkActions(Array.from(selectedSet), selectedItems, clearSelection)
                  : bulkActions}

                {onBulkDelete && (
                  <button
                    type="button"
                    onClick={() => setShowBulkDeleteModal(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors ml-0.5 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span className="hidden sm:inline">Delete</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination & Footer Bar */}
      {pagination && activeViewMode === 'table' && (
        totalItems > 0 ? (
          <div className="flex flex-row items-center justify-between border-t border-zinc-200 dark:border-zinc-800 gap-2 bg-zinc-50/70 dark:bg-zinc-900/90 shrink-0 select-none h-12 px-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums truncate">
                Showing <span className="font-semibold text-zinc-800 dark:text-zinc-200">{startIndex + 1}–{endIndex}</span> of <span className="font-semibold text-zinc-800 dark:text-zinc-200">{totalItems}</span>
              </div>

              {normalizedPageSizeOptions.length > 1 && (
                <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                  <span className="hidden sm:inline">Per page</span>
                  <select
                    value={currentPageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="bg-white dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-md px-2 py-0.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 tabular-nums outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {normalizedPageSizeOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button 
                variant="secondary" 
                size="sm" 
                className="h-7 w-7 p-0 rounded-lg bg-white dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100"
                disabled={currentPage === 1}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentPage(prev => Math.max(1, prev - 1));
                }}
              >
                <ChevronLeft size={13} />
              </Button>
              
              <div className="flex items-center gap-0.5 mx-0.5 sm:mx-1">
                {pageNumbers.map((p, idx) => {
                  if (typeof p === 'string') {
                    return <span key={`ellipsis-${idx}`} className="text-zinc-400 px-0.5 text-xs select-none">...</span>;
                  }
                  const pageNum = p as number;
                  return (
                    <button
                      key={pageNum}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentPage(pageNum);
                      }}
                      className={cn(
                        'h-7 min-w-[28px] px-1.5 rounded-md text-xs font-medium transition-all cursor-pointer select-none tabular-nums',
                        currentPage === pageNum 
                          ? 'bg-indigo-600 text-white shadow-2xs' 
                          : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5'
                      )}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <Button 
                variant="secondary" 
                size="sm" 
                className="h-7 w-7 p-0 rounded-lg bg-white dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100"
                disabled={currentPage === totalPages}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentPage(prev => Math.min(totalPages, prev + 1));
                }}
              >
                <ChevronRight size={13} />
              </Button>
            </div>
          </div>
        ) : null
      )}

      {/* Data Lineage Modal */}
      <DataLineageModal
        isOpen={lineageModalState.isOpen}
        onClose={() => setLineageModalState(prev => ({ ...prev, isOpen: false }))}
        lineage={lineageModalState.lineage}
        recordId={lineageModalState.recordId}
        fieldName={lineageModalState.fieldName}
      />

      {/* Bulk Delete Modal */}
      <AuroraModal
        isOpen={!hideInternalBulkBar && showBulkDeleteModal}
        onClose={() => setShowBulkDeleteModal(false)}
        className="max-w-md"
      >
        <AuroraModalHeader
          title={`Move ${selectedSet.size} ${selectedSet.size === 1 ? 'record' : 'records'} to Recycling Bin?`}
          icon={<Trash2 size={18} />}
          tone="rose"
          onClose={() => setShowBulkDeleteModal(false)}
        />
        <div className="p-6">
          <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
            Are you sure you want to delete {selectedSet.size} selected {selectedSet.size === 1 ? 'entry' : 'entries'}? These will be moved to the Recycling Bin and can be restored at any time.
          </p>
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setShowBulkDeleteModal(false)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (onBulkDelete) {
                onBulkDelete(Array.from(selectedSet), selectedItems, clearSelection);
              }
              setShowBulkDeleteModal(false);
            }}
            className={AURORA_MODAL_DANGER_BTN}
          >
            Move to Recycling Bin
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </div>
  );

  if (noContainer) return content;

  return (
    <div className={cn(
      "relative w-full h-full flex flex-col min-h-0 overflow-hidden rounded-2xl border border-zinc-200/60 bg-white/60 backdrop-blur-xl shadow-sm dark:border-white/5 dark:bg-zinc-900/35 dark:backdrop-blur-xl",
      className
    )}>
      {content}
    </div>
  );
}
