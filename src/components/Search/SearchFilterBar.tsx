import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Search, X, Plus, User, Building2,
  ChevronDown, Check, Clock,
  Sparkles, Filter, Lock, Calendar, SlidersHorizontal
} from 'lucide-react';
import { Button } from '../UI/Primitives';
import { SavedSearchEntity, SearchParameterExposed } from '../../types/searchBuilder';
import { flattenFields } from '../../lib/utils';
import { extractWorkflowStatusesFromModules } from '../../utils/workflowStatusExtractor';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';

export interface SearchFilterBarProps {
  searchDef: SavedSearchEntity;
  activeParameters: Record<string, any>;
  keyword: string;
  onKeywordChange: (kw: string) => void;
  onParameterChange: (key: string, value: any) => void;
  onResetFilters: () => void;
  onExecuteSearch?: () => void;
  isSearching?: boolean;
  className?: string;
  compact?: boolean;
  borderless?: boolean;
  lockedParameters?: string[];
  presetsSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  searchDef,
  activeParameters,
  keyword,
  onKeywordChange,
  onParameterChange,
  onResetFilters,
  onExecuteSearch,
  isSearching = false,
  className,
  borderless = false,
  lockedParameters = [],
  presetsSlot,
  rightSlot
}) => {
  const { tenant, modules, members, user } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token') || '';
  const tenantId = tenant?.id || '';
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [showAddFilterMenu, setShowAddFilterMenu] = useState(false);
  const [openDropdownKey, setOpenDropdownKey] = useState<string | null>(null);
  const [userSearchText, setUserSearchText] = useState('');
  const [partySearchText, setPartySearchText] = useState('');
  const [partyResults, setPartyResults] = useState<Array<{ id: string; name: string; partyType?: string }>>([]);
  const [loadingParties, setLoadingParties] = useState(false);
  const [selectSearchText, setSelectSearchText] = useState('');
  const [dynamicControls, setDynamicControls] = useState<SearchParameterExposed[]>([]);
  const [customRangeFrom, setCustomRangeFrom] = useState('');
  const [customRangeTo, setCustomRangeTo] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [numRangeMin, setNumRangeMin] = useState('');
  const [numRangeMax, setNumRangeMax] = useState('');
  const addFilterRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut: '/' focuses the search input when not already typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (addFilterRef.current && !addFilterRef.current.contains(e.target as Node)) {
        setShowAddFilterMenu(false);
      }
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdownKey(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scoped data modules only (excludes Workspace Pages, Reports, System/Platform items)
  const scopedModules = useMemo(() => {
    const dataModules = (modules || []).filter((m: any) => {
      if (m.type === 'PAGE' || m.type === 'REPORT' || m.type === 'PLATFORM' || m.type === 'SYSTEM') return false;
      if (m.enabled === false || m.status === 'INACTIVE') return false;
      return true;
    });
    const targetIds = searchDef.targetModuleIds || [];
    if (!targetIds.length || searchDef.scopeType === 'PLATFORM') return dataModules;
    return dataModules.filter(m => targetIds.includes(m.id));
  }, [modules, searchDef.targetModuleIds, searchDef.scopeType]);

  // Exposed controls from search configuration
  const configuredControls: SearchParameterExposed[] = useMemo(() => {
    const fromConfig = searchDef.searchConfig?.exposedControls || [];
    if (fromConfig.length > 0) return fromConfig;

    // Default standard controls if none configured
    return [
      {
        id: 'assigneeId',
        parameterName: 'assigneeId',
        fieldKey: 'assigneeId',
        label: 'Allocated To',
        controlType: 'user'
      },
      {
        id: 'status',
        parameterName: 'status',
        fieldKey: 'status',
        label: 'Status',
        controlType: 'status',
        isMultiSelect: true,
        options: []
      },
      {
        id: 'datePreset',
        parameterName: 'datePreset',
        fieldKey: 'datePreset',
        label: 'Date Range',
        controlType: 'date_preset',
        defaultValue: 'past_7_days'
      }
    ];
  }, [searchDef]);

  // Merge configured controls, shared cross-module field aliases, and dynamically added filters
  const allControls: SearchParameterExposed[] = useMemo(() => {
    const aliasControls: SearchParameterExposed[] = (searchDef.searchConfig?.fieldAliases || [])
      .filter((a) => a?.aliasName && a?.mappings?.length > 0)
      .map((a) => ({
        id: `alias_${a.id}`,
        parameterName: a.aliasName,
        fieldKey: a.aliasName,
        label: a.label || a.aliasName,
        controlType: 'text' as const,
        placeholder: `Filter by ${a.label || a.aliasName}...`,
      }));
    const existingKeys = new Set([
      ...configuredControls.map((c) => c.parameterName || c.fieldKey),
      ...aliasControls.map((c) => c.parameterName),
    ]);
    const uniqueDynamics = dynamicControls.filter(
      (c) => !existingKeys.has(c.parameterName || c.fieldKey)
    );
    return [...configuredControls, ...aliasControls, ...uniqueDynamics];
  }, [configuredControls, searchDef.searchConfig?.fieldAliases, dynamicControls]);

  // Fetch People & Organisations when a party dropdown is open
  useEffect(() => {
    const isPartyOpen = allControls.some(
      (c) => c.controlType === 'party' && openDropdownKey === c.parameterName
    );
    if (!isPartyOpen || !tenantId) return;
    let cancelled = false;
    setLoadingParties(true);
    const timer = setTimeout(() => {
      const qs = new URLSearchParams({ limit: '20' });
      if (partySearchText.trim()) qs.set('search', partySearchText.trim());
      fetch(`${API_BASE_URL}/api/people-organisations?${qs.toString()}`, {
        headers: {
          'x-tenant-id': tenantId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled || !data) return;
          const items = Array.isArray(data) ? data : data.parties || data.items || data.data || [];
          setPartyResults(
            items.map((p: any) => ({
              id: p.id,
              name:
                p.displayName ||
                p.legalName ||
                p.tradingName ||
                [p.firstName, p.lastName].filter(Boolean).join(' ') ||
                p.name ||
                p.id,
              partyType: p.partyType || p.type,
            }))
          );
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingParties(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [openDropdownKey, partySearchText, tenantId, token, allControls]);

  // All custom fields across scoped modules for "+ Add Filter"
  const availableCustomFields = useMemo(() => {
    const fieldsByModule: Array<{ moduleId: string; moduleName: string; fields: any[] }> = [];

    scopedModules.forEach(mod => {
      const flat = flattenFields(mod.layout || mod.config?.layout || []);
      const customOnes = flat.filter(f => f.id && !['id', 'status', 'assigneeId', 'createdAt', 'updatedAt', 'created_at', 'updated_at'].includes(f.id));
      if (customOnes.length > 0) {
        fieldsByModule.push({
          moduleId: mod.id,
          moduleName: mod.name,
          fields: customOnes
        });
      }
    });

    return fieldsByModule;
  }, [scopedModules]);

  // Count active non-empty filter parameters (excluding 'all_time')
  const activeParamCount = useMemo(() => {
    return Object.entries(activeParameters).filter(([, v]) => {
      if (v === undefined || v === null || v === '' || v === 'all_time') return false;
      if (Array.isArray(v) && v.length === 0) return false;
      return true;
    }).length;
  }, [activeParameters]);

  // Check if any filter is active
  const hasActiveFilters = useMemo(() => {
    return !!keyword || activeParamCount > 0;
  }, [keyword, activeParamCount]);

  const DATE_PRESETS = [
    { label: 'Today', value: 'today' },
    { label: 'Yesterday', value: 'yesterday' },
    { label: 'This Week', value: 'this_week' },
    { label: 'This Month', value: 'this_month' },
    { label: 'Past 7 Days', value: 'past_7_days' },
    { label: 'Past 30 Days', value: 'past_30_days' },
    { label: 'Past 90 Days', value: 'past_90_days' },
    { label: 'All Time', value: 'all_time' }
  ];

  const handleOpenDateDropdown = (paramName: string, currentVal: any) => {
    if (openDropdownKey === paramName) {
      setOpenDropdownKey(null);
      return;
    }
    if (typeof currentVal === 'string' && currentVal.startsWith('custom:')) {
      const parts = currentVal.replace('custom:', '').split(',');
      setCustomRangeFrom(parts[0] || '');
      setCustomRangeTo(parts[1] || '');
      setIsCustomMode(true);
    } else {
      setCustomRangeFrom('');
      setCustomRangeTo('');
      setIsCustomMode(false);
    }
    setOpenDropdownKey(paramName);
  };

  const searchPlaceholder = `Search ${
    searchDef.searchConfig?.sourceQueryName
      ? searchDef.searchConfig.sourceQueryName
      : scopedModules.length
        ? scopedModules.map(m => m.name.toLowerCase()).join(', ')
        : 'records'
  }...`;

  const isManualSearchOnly = searchDef.searchConfig?.enableInstantSearch === false;

  return (
    <div
      className={cn(
        borderless
          ? 'bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0'
          : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xs overflow-visible',
        className
      )}
    >
      {/* Single Compact Module-Table-Style Toolbar Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 min-h-[44px] py-1.5">
        {/* Left: Google-style Tonal Search Pill + Presets Dropdown + Filter Toggle */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <div className="relative w-56 sm:w-72 focus-within:sm:w-80 h-8 flex items-center transition-all duration-200">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={keyword}
              onChange={(e) => onKeywordChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && onExecuteSearch) onExecuteSearch();
              }}
              placeholder={searchPlaceholder}
              className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => onKeywordChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {isManualSearchOnly && onExecuteSearch && (
            <Button
              size="sm"
              variant="secondary"
              onClick={onExecuteSearch}
              disabled={isSearching}
              className="h-8 px-2.5 text-xs font-medium gap-1.5 rounded-lg"
            >
              {isSearching ? <Sparkles size={13} className="animate-spin" /> : <Search size={13} />}
              <span>Search</span>
            </Button>
          )}

          {/* Presets / Saved Views Dropdown Slot (aligned with Module Table SavedViewsSelector) */}
          {presetsSlot}

          {/* Filter Toggle Button (exact match with TableFilterBar.tsx) */}
          <button
            type="button"
            onClick={() => setFiltersExpanded(prev => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer select-none",
              (activeParamCount > 0 || filtersExpanded)
                ? "bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold"
                : "bg-transparent border-transparent text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white"
            )}
          >
            <SlidersHorizontal
              size={13}
              className={(activeParamCount > 0 || filtersExpanded) ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-400"}
            />
            <span>Filter</span>
            {activeParamCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[9px] flex items-center justify-center font-bold ml-0.5">
                {activeParamCount}
              </span>
            )}
          </button>

          {/* Clear All Link (matching TableFilterBar.tsx) */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-[11px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors px-1 cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {/* Right Slot: Alerts + Refresh + Layout Switcher + Export */}
        {rightSlot && (
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {rightSlot}
          </div>
        )}
      </div>

      {/* Expandable Compact Filter Chips Row (shown when Filter is toggled open) */}
      {filtersExpanded && (
      <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/40">
        {/* Render Curated & Dynamic Controls */}
        {allControls.map(ctrl => {
          const currentVal = activeParameters[ctrl.parameterName] !== undefined 
            ? activeParameters[ctrl.parameterName] 
            : (ctrl.defaultValue ?? '');
          const isOpen = openDropdownKey === ctrl.parameterName;
          const isDynamic = ctrl.id.startsWith('dyn_');

          // People & Organisations Lookup Filter
          if (ctrl.controlType === 'party') {
            const isLocked = ctrl.isLocked || lockedParameters.includes(ctrl.parameterName);
            const matchedParty = partyResults.find((p) => p.id === currentVal);
            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => !isLocked && setOpenDropdownKey(isOpen ? null : ctrl.parameterName)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    isLocked && "cursor-not-allowed opacity-85",
                    currentVal
                      ? "bg-sky-50/80 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 text-sky-700 dark:text-sky-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                >
                  {isLocked ? <Lock size={12} className="text-amber-500" /> : <Building2 size={13} className={currentVal ? "text-sky-500" : "text-zinc-400"} />}
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 max-w-[120px] truncate">
                    {matchedParty ? matchedParty.name : currentVal ? String(currentVal) : 'Any'}
                  </span>
                  {!isLocked && <ChevronDown size={12} className="opacity-60" />}
                </button>

                {isDynamic && !isLocked && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && !isLocked && (
                  <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 z-50">
                    <div className="relative mb-2">
                      <input
                        type="text"
                        placeholder="Find person or organisation..."
                        value={partySearchText}
                        onChange={(e) => setPartySearchText(e.target.value)}
                        className="w-full pl-2.5 pr-7 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
                      />
                      {partySearchText && (
                        <button
                          type="button"
                          onClick={() => setPartySearchText('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                      <button
                        type="button"
                        onClick={() => {
                          onParameterChange(ctrl.parameterName, '');
                          setOpenDropdownKey(null);
                        }}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer",
                          !currentVal
                            ? "bg-sky-50 dark:bg-sky-950/40 text-sky-600 font-semibold"
                            : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        <span>Any Person / Organisation</span>
                        {!currentVal && <Check size={13} />}
                      </button>

                      {loadingParties ? (
                        <p className="text-xs text-zinc-400 p-2 text-center">Searching directory...</p>
                      ) : partyResults.length === 0 ? (
                        <p className="text-xs text-zinc-400 p-2 text-center italic">No matching contacts found</p>
                      ) : (
                        partyResults.map((p) => {
                          const isSelected = currentVal === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                onParameterChange(ctrl.parameterName, p.id);
                                setOpenDropdownKey(null);
                              }}
                              className={cn(
                                "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer",
                                isSelected
                                  ? "bg-sky-50 dark:bg-sky-950/40 text-sky-600 font-semibold"
                                  : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Building2 size={12} className="text-zinc-400 shrink-0" />
                                <span className="truncate">{p.name}</span>
                              </div>
                              {isSelected && <Check size={13} />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // User Picker Filter
          if (ctrl.controlType === 'user') {
            const selectedMember = (members || []).find(m => m.id === currentVal);
            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  onClick={() => setOpenDropdownKey(isOpen ? null : ctrl.parameterName)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    currentVal 
                      ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                >
                  <User size={13} className={currentVal ? "text-indigo-500" : "text-zinc-400"} />
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {selectedMember ? (selectedMember.name || `${(selectedMember as any).firstName || (selectedMember as any).first_name || ''} ${(selectedMember as any).familyName || (selectedMember as any).family_name || ''}`.trim()) : (currentVal === '@me' ? 'Me' : 'Anyone')}
                  </span>
                  <ChevronDown size={12} className="opacity-60" />
                </button>

                {isDynamic && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="relative mb-2">
                      <input
                        type="text"
                        placeholder="Find team member..."
                        value={userSearchText}
                        onChange={(e) => setUserSearchText(e.target.value)}
                        className="w-full pl-2.5 pr-7 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
                      />
                      {userSearchText && (
                        <button
                          type="button"
                          onClick={() => setUserSearchText('')}
                          aria-label="Clear search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                      <button
                        onClick={() => {
                          onParameterChange(ctrl.parameterName, '');
                          setOpenDropdownKey(null);
                        }}
                        className={cn("w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between", !currentVal ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 font-semibold" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300")}
                      >
                        <span>Anyone</span>
                        {!currentVal && <Check size={13} />}
                      </button>

                      {user && (
                        <button
                          onClick={() => {
                            const uId = (user as any).id || (user as any).uid;
                            onParameterChange(ctrl.parameterName, uId);
                            setOpenDropdownKey(null);
                          }}
                          className={cn("w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between", (currentVal === (user as any).id || currentVal === (user as any).uid) ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 font-semibold" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300")}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold flex items-center justify-center">Me</span>
                            <span>Assigned to Me</span>
                          </div>
                          {(currentVal === (user as any).id || currentVal === (user as any).uid) && <Check size={13} />}
                        </button>
                      )}

                      {(members || [])
                        .filter(m => {
                          const fullName = m.name || `${(m as any).firstName || (m as any).first_name || ''} ${(m as any).familyName || (m as any).family_name || ''}`.trim();
                          return !userSearchText || fullName.toLowerCase().includes(userSearchText.toLowerCase());
                        })
                        .map(member => {
                          const mName = member.name || `${(member as any).firstName || (member as any).first_name || ''} ${(member as any).familyName || (member as any).family_name || ''}`.trim();
                          const isSelected = currentVal === member.id;
                          return (
                            <button
                              key={member.id}
                              onClick={() => {
                                onParameterChange(ctrl.parameterName, member.id);
                                setOpenDropdownKey(null);
                              }}
                              className={cn("w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between", isSelected ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 font-semibold" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300")}
                            >
                              <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] font-bold flex items-center justify-center uppercase">
                                  {mName.charAt(0)}
                                </div>
                                <span className="truncate">{mName}</span>
                              </div>
                              {isSelected && <Check size={13} />}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // Status Filter (Dynamic Workflow Statuses & Multi-Select)
          if (ctrl.controlType === 'status') {
            const rawOptions = (ctrl.options && ctrl.options.length > 0)
              ? ctrl.options
              : extractWorkflowStatusesFromModules(scopedModules);

            const isMulti = ctrl.isMultiSelect !== false;
            const selectedList = currentVal 
              ? (Array.isArray(currentVal) 
                  ? currentVal.map(String) 
                  : String(currentVal).split(',').map(s => s.trim()).filter(Boolean))
              : [];

            const labelDisplay = selectedList.length === 0
              ? 'All'
              : (selectedList.length === 1
                  ? (rawOptions.find(o => o.value === selectedList[0])?.label || selectedList[0])
                  : `${selectedList.length} Selected`);

            const handleToggleStatus = (val: string) => {
              if (!isMulti) {
                onParameterChange(ctrl.parameterName, val);
                setOpenDropdownKey(null);
                return;
              }
              const next = selectedList.includes(val)
                ? selectedList.filter(s => s !== val)
                : [...selectedList, val];
              onParameterChange(ctrl.parameterName, next.join(','));
            };

            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  onClick={() => setOpenDropdownKey(isOpen ? null : ctrl.parameterName)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    selectedList.length > 0 
                      ? "bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{labelDisplay}</span>
                  <ChevronDown size={12} className="opacity-60" />
                </button>

                {isDynamic && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                      <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                        {isMulti ? 'Select Statuses' : 'Select Status'}
                      </span>
                      {selectedList.length > 0 && (
                        <button
                          onClick={() => onParameterChange(ctrl.parameterName, '')}
                          className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline font-medium"
                        >
                          Clear all
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        onParameterChange(ctrl.parameterName, '');
                        if (!isMulti) setOpenDropdownKey(null);
                      }}
                      className={cn(
                        "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between mb-1",
                        selectedList.length === 0 
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold" 
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      )}
                    >
                      <span>All Statuses</span>
                      {selectedList.length === 0 && <Check size={13} />}
                    </button>

                    <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                      {rawOptions.map(opt => {
                        const isChecked = selectedList.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            onClick={() => handleToggleStatus(opt.value)}
                            className={cn(
                              "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors",
                              isChecked 
                                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold" 
                                : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                            )}
                          >
                            <div className="flex items-center gap-2">
                              {isMulti && (
                                <div className={cn(
                                  "w-3.5 h-3.5 rounded border flex items-center justify-center transition-colors",
                                  isChecked ? "bg-amber-600 border-amber-600 text-white" : "border-zinc-300 dark:border-zinc-600"
                                )}>
                                  {isChecked && <Check size={10} strokeWidth={3} />}
                                </div>
                              )}
                              <span>{opt.label}</span>
                            </div>
                            {!isMulti && isChecked && <Check size={13} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // Custom Select / Dropdown Field Filter (Single or Multi-select)
          if (ctrl.controlType === 'select') {
            const rawOptions = ctrl.options || [];
            const isMulti = ctrl.isMultiSelect !== false;
            const selectedList = currentVal 
              ? (Array.isArray(currentVal) 
                  ? currentVal.map(String) 
                  : String(currentVal).split(',').map(s => s.trim()).filter(Boolean))
              : [];

            const labelDisplay = selectedList.length === 0
              ? 'All'
              : (selectedList.length === 1
                  ? (rawOptions.find(o => o.value === selectedList[0])?.label || selectedList[0])
                  : `${selectedList.length} Selected`);

            const filteredOpts = rawOptions.filter(opt => 
              !selectSearchText || opt.label.toLowerCase().includes(selectSearchText.toLowerCase())
            );

            const handleToggleOption = (val: string) => {
              if (!isMulti) {
                onParameterChange(ctrl.parameterName, val);
                setOpenDropdownKey(null);
                return;
              }
              const next = selectedList.includes(val)
                ? selectedList.filter(s => s !== val)
                : [...selectedList, val];
              onParameterChange(ctrl.parameterName, next.join(','));
            };

            const handleSelectAll = () => {
              const allValues = rawOptions.map(o => o.value);
              onParameterChange(ctrl.parameterName, allValues.join(','));
            };

            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  onClick={() => {
                    setOpenDropdownKey(isOpen ? null : ctrl.parameterName);
                    setSelectSearchText('');
                  }}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    selectedList.length > 0 
                      ? "bg-purple-50/80 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                >
                  <Filter size={13} className={selectedList.length > 0 ? "text-purple-500" : "text-zinc-400"} />
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{labelDisplay}</span>
                  <ChevronDown size={12} className="opacity-60" />
                </button>

                {isDynamic && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                    {rawOptions.length > 5 && (
                      <div className="relative mb-2">
                        <input
                          type="text"
                          placeholder="Search options..."
                          value={selectSearchText}
                          onChange={(e) => setSelectSearchText(e.target.value)}
                          className="w-full pl-2.5 pr-7 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
                        />
                        {selectSearchText && (
                          <button
                            type="button"
                            onClick={() => setSelectSearchText('')}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-zinc-100 dark:border-zinc-800 text-[10px]">
                      {isMulti ? (
                        <>
                          <button
                            onClick={handleSelectAll}
                            className="text-purple-600 dark:text-purple-400 hover:underline font-medium"
                          >
                            Select all ({rawOptions.length})
                          </button>
                          {selectedList.length > 0 && (
                            <button
                              onClick={() => onParameterChange(ctrl.parameterName, '')}
                              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                            >
                              Clear
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          onClick={() => {
                            onParameterChange(ctrl.parameterName, '');
                            setOpenDropdownKey(null);
                          }}
                          className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                        >
                          Clear Selection
                        </button>
                      )}
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                      {filteredOpts.map(opt => {
                        const isChecked = selectedList.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            onClick={() => handleToggleOption(opt.value)}
                            className={cn(
                              "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors",
                              isChecked 
                                ? "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-semibold" 
                                : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                            )}
                          >
                            <div className="flex items-center gap-2 truncate">
                              {isMulti && (
                                <div className={cn(
                                  "w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors",
                                  isChecked ? "bg-purple-600 border-purple-600 text-white" : "border-zinc-300 dark:border-zinc-600"
                                )}>
                                  {isChecked && <Check size={10} strokeWidth={3} />}
                                </div>
                              )}
                              <span className="truncate">{opt.label}</span>
                            </div>
                            {!isMulti && isChecked && <Check size={13} />}
                          </button>
                        );
                      })}
                      {filteredOpts.length === 0 && (
                        <p className="text-xs text-zinc-400 p-2 text-center italic">No matching options</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // Boolean Filter (All / Yes / No segmented pill)
          if (ctrl.controlType === 'boolean') {
            const isTrue = currentVal === true || currentVal === 'true';
            const isFalse = currentVal === false || currentVal === 'false';
            return (
              <div key={ctrl.id} className="flex items-center bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-xl p-0.5 text-xs font-medium">
                <span className="px-2 text-zinc-500 text-[11px]">{ctrl.label}:</span>
                <button
                  type="button"
                  onClick={() => onParameterChange(ctrl.parameterName, '')}
                  className={cn(
                    "px-2 py-0.5 rounded-lg text-xs transition-colors",
                    !isTrue && !isFalse 
                      ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white font-semibold shadow-2xs" 
                      : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  )}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => onParameterChange(ctrl.parameterName, 'true')}
                  className={cn(
                    "px-2 py-0.5 rounded-lg text-xs transition-colors",
                    isTrue 
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-bold shadow-2xs" 
                      : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  )}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => onParameterChange(ctrl.parameterName, 'false')}
                  className={cn(
                    "px-2 py-0.5 rounded-lg text-xs transition-colors",
                    isFalse 
                      ? "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold shadow-2xs" 
                      : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  )}
                >
                  No
                </button>
                {isDynamic && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-0.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          }

          // Date Range Presets & Custom Ranges
          if (ctrl.controlType === 'date_preset' || ctrl.controlType === 'date_range') {
            const isLocked = ctrl.isLocked || lockedParameters.includes(ctrl.parameterName);
            const activePreset = DATE_PRESETS.find(p => p.value === currentVal);
            
            const getDisplayLabel = () => {
              if (!currentVal || currentVal === 'all_time' || currentVal === '') return 'All Time';
              if (typeof currentVal === 'string' && currentVal.startsWith('custom:')) {
                const [f, t] = currentVal.replace('custom:', '').split(',');
                if (f && t) return `${f} – ${t}`;
                if (f) return `From ${f}`;
                if (t) return `Until ${t}`;
                return 'Custom Range';
              }
              if (activePreset) return activePreset.label;
              return String(currentVal);
            };

            const isFiltered = Boolean(currentVal && currentVal !== 'all_time' && currentVal !== '');

            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => !isLocked && handleOpenDateDropdown(ctrl.parameterName, currentVal)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    isLocked && "cursor-not-allowed opacity-85",
                    isFiltered
                      ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                  title={isLocked ? "Date range is fixed by administrator" : "Click to select or customize date range"}
                >
                  {isLocked ? (
                    <Lock size={12} className="text-amber-500 shrink-0" />
                  ) : (
                    <Clock size={13} className={isFiltered ? "text-emerald-500 shrink-0" : "text-zinc-400 shrink-0"} />
                  )}
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{getDisplayLabel()}</span>
                  {!isLocked && <ChevronDown size={12} className="opacity-60" />}
                </button>

                {isDynamic && !isLocked && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && !isLocked && (
                  <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2.5 z-50 space-y-2 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between px-1 pb-1 border-b border-zinc-100 dark:border-zinc-800">
                      <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Date Period</span>
                      <button 
                        type="button" 
                        onClick={() => setIsCustomMode(!isCustomMode)}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {isCustomMode ? 'Show Presets' : 'Custom Dates'}
                      </button>
                    </div>

                    {!isCustomMode ? (
                      <div className="space-y-0.5 max-h-56 overflow-y-auto custom-scrollbar">
                        {DATE_PRESETS.map(preset => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => {
                              onParameterChange(ctrl.parameterName, preset.value);
                              setOpenDropdownKey(null);
                            }}
                            className={cn(
                              "w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer",
                              currentVal === preset.value
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-semibold"
                                : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                            )}
                          >
                            <span>{preset.label}</span>
                            {currentVal === preset.value && <Check size={13} />}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setIsCustomMode(true)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-1.5 mt-1 border-t border-zinc-100 dark:border-zinc-800 pt-1.5 cursor-pointer"
                        >
                          <Calendar size={13} />
                          <span>Custom Date Range...</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5 pt-1">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-zinc-400 block">From Date</label>
                          <input
                            type="date"
                            value={customRangeFrom}
                            onChange={(e) => setCustomRangeFrom(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-zinc-400 block">To Date</label>
                          <input
                            type="date"
                            value={customRangeTo}
                            onChange={(e) => setCustomRangeTo(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100"
                          />
                        </div>
                        <div className="flex items-center gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => {
                              if (!customRangeFrom && !customRangeTo) {
                                onParameterChange(ctrl.parameterName, '');
                              } else {
                                onParameterChange(ctrl.parameterName, `custom:${customRangeFrom},${customRangeTo}`);
                              }
                              setOpenDropdownKey(null);
                            }}
                            className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                          >
                            Apply Range
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onParameterChange(ctrl.parameterName, '');
                              setOpenDropdownKey(null);
                            }}
                            className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl text-xs text-zinc-500 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          }

          // Number Range Filter (Min - Max)
          if (ctrl.controlType === 'number_range') {
            const isLocked = ctrl.isLocked || lockedParameters.includes(ctrl.parameterName);
            let displayRange = 'Any';
            let isFiltered = false;
            if (typeof currentVal === 'string' && currentVal.startsWith('range:')) {
              const [mn, mx] = currentVal.replace('range:', '').split(',');
              if (mn && mx) {
                displayRange = `${mn} – ${mx}`;
                isFiltered = true;
              } else if (mn) {
                displayRange = `≥ ${mn}`;
                isFiltered = true;
              } else if (mx) {
                displayRange = `≤ ${mx}`;
                isFiltered = true;
              }
            }

            return (
              <div key={ctrl.id} className="relative flex items-center" ref={isOpen ? dropdownRef : undefined}>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) return;
                    if (isOpen) {
                      setOpenDropdownKey(null);
                      return;
                    }
                    if (typeof currentVal === 'string' && currentVal.startsWith('range:')) {
                      const [mn, mx] = currentVal.replace('range:', '').split(',');
                      setNumRangeMin(mn || '');
                      setNumRangeMax(mx || '');
                    } else {
                      setNumRangeMin('');
                      setNumRangeMax('');
                    }
                    setOpenDropdownKey(ctrl.parameterName);
                  }}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all",
                    isLocked && "cursor-not-allowed opacity-85",
                    isFiltered
                      ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300"
                      : "bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
                  )}
                >
                  {isLocked ? <Lock size={12} className="text-amber-500" /> : <Filter size={12} className="opacity-70" />}
                  <span>{ctrl.label}:</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{displayRange}</span>
                  {!isLocked && <ChevronDown size={12} className="opacity-60" />}
                </button>

                {isDynamic && !isLocked && (
                  <button
                    onClick={() => {
                      onParameterChange(ctrl.parameterName, '');
                      setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                    }}
                    className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    title="Remove filter"
                  >
                    <X size={12} />
                  </button>
                )}

                {isOpen && !isLocked && (
                  <div className="absolute left-0 top-full mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-3 z-50 space-y-2.5">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                      {ctrl.label} Range
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">Min</label>
                        <input
                          type="number"
                          value={numRangeMin}
                          onChange={(e) => setNumRangeMin(e.target.value)}
                          placeholder="Any"
                          className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">Max</label>
                        <input
                          type="number"
                          value={numRangeMax}
                          onChange={(e) => setNumRangeMax(e.target.value)}
                          placeholder="Any"
                          className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          if (!numRangeMin && !numRangeMax) {
                            onParameterChange(ctrl.parameterName, '');
                          } else {
                            onParameterChange(ctrl.parameterName, `range:${numRangeMin},${numRangeMax}`);
                          }
                          setOpenDropdownKey(null);
                        }}
                        className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onParameterChange(ctrl.parameterName, '');
                          setOpenDropdownKey(null);
                        }}
                        className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-xs text-zinc-500 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // Generic custom text / input filter
          const isTextLocked = ctrl.isLocked || lockedParameters.includes(ctrl.parameterName);
          return (
            <div key={ctrl.id} className="relative flex items-center">
              <input
                type="text"
                disabled={isTextLocked}
                placeholder={ctrl.placeholder || ctrl.label}
                value={currentVal || ''}
                onChange={(e) => !isTextLocked && onParameterChange(ctrl.parameterName, e.target.value)}
                className={cn(
                  "px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[160px]",
                  isTextLocked && "opacity-75 cursor-not-allowed"
                )}
                title={isTextLocked ? `${ctrl.label} is locked by administrator` : ctrl.label}
              />
              {isDynamic && !isTextLocked && (
                <button
                  onClick={() => {
                    onParameterChange(ctrl.parameterName, '');
                    setDynamicControls(prev => prev.filter(c => c.id !== ctrl.id));
                  }}
                  className="ml-1 p-1 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  title="Remove filter"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          );
        })}

        {/* Dynamic "+ Add Filter" for any custom module field */}
        <div className="relative" ref={addFilterRef}>
          <button
            type="button"
            onClick={() => setShowAddFilterMenu(!showAddFilterMenu)}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Plus size={12} />
            <span>Add Filter</span>
          </button>

          {showAddFilterMenu && (
            <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2 z-50 max-h-64 overflow-y-auto custom-scrollbar">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider px-2 py-1">Custom Module Fields</p>
              {availableCustomFields.length === 0 ? (
                <p className="text-xs text-zinc-400 px-2 py-2 italic">No custom fields found in scoped modules.</p>
              ) : (
                availableCustomFields.map(group => (
                  <div key={group.moduleId} className="mb-2">
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 px-2 py-1 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-lg">
                      {group.moduleName}
                    </p>
                    <div className="mt-1 space-y-0.5">
                      {group.fields.map((f: any) => {
                        const hasOptions = Array.isArray(f.options) && f.options.length > 0;
                        const lowerType = (f.type || '').toLowerCase();
                        const isSelect = ['select', 'radio', 'tag', 'duallist', 'checkboxgroup', 'multiselect', 'dropdown', 'choice'].includes(lowerType) || hasOptions;
                        const isBool = ['boolean', 'checkbox', 'toggle', 'switch'].includes(lowerType);

                        const handleSelectField = () => {
                          const safeParamName = f.id.replace(/[^a-zA-Z0-9_]/g, '_');
                          let controlType: SearchParameterExposed['controlType'] = 'text';
                          let isMultiSelect = false;
                          let options: any[] | undefined = undefined;

                          if (isSelect) {
                            controlType = 'select';
                            isMultiSelect = true;
                            options = (f.options || []).map((o: any) => 
                              typeof o === 'string' ? { label: o, value: o } : { label: o.label || o.name || String(o.value), value: String(o.value ?? o.label) }
                            );
                          } else if (isBool) {
                            controlType = 'boolean';
                          } else if (['date', 'datetime'].includes(lowerType)) {
                            controlType = 'date_range';
                          } else if (['number', 'currency', 'integer'].includes(lowerType)) {
                            controlType = 'number_range';
                          }

                          const newCtrl: SearchParameterExposed = {
                            id: `dyn_${safeParamName}`,
                            parameterName: safeParamName,
                            fieldKey: f.id,
                            label: `${f.label || f.name || f.id}`,
                            controlType,
                            isMultiSelect,
                            options
                          };

                          setDynamicControls(prev => [...prev.filter(c => c.fieldKey !== f.id), newCtrl]);
                          setShowAddFilterMenu(false);
                        };

                        return (
                          <button
                            key={f.id}
                            onClick={handleSelectField}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                          >
                            <span className="truncate">{f.label || f.name || f.id}</span>
                            <span className="text-[9px] text-zinc-400 uppercase">
                              {isSelect ? `choice (${f.options?.length || 0})` : (f.type || 'text')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
