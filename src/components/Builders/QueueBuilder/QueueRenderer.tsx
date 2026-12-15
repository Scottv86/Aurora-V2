import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { DATA_API_URL, API_BASE_URL } from '../../../config';
import { fetchRecords } from '../../../services/dataService';
import { checkCondition, getFieldValue, cn, flattenFields, slugify, evaluateFormattingRules } from '../../../lib/utils';
import { UserAvatarWithPresence } from '../../Common/UserPresenceBadge';
import { QueueEntity } from '../../../types/platform';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { KpiRibbon } from '../../UI/KpiRibbon';
import { Table, Column } from '../../UI/Table';
import { FloatingBulkActionBar } from '../../UI/FloatingBulkActionBar';
import { useRecordSelection } from '../../../hooks/useRecordSelection';
import { ShareRecordModal } from '../../Platform/ShareRecordModal';
import { MoveRecordModal } from '../../Platform/MoveRecordModal';
import { BulkPasteRecordModal } from '../../Platform/BulkPasteRecordModal';
import { RecordDetailView } from '../../../pages/Record/RecordDetailView';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../../UI/AuroraModal';

const InlineAssigneeCell = ({
  record,
  members = [],
  platformUser,
  updateMutation
}: {
  record: any;
  members?: any[];
  platformUser: any;
  updateMutation: any;
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<{ buttonTop: number; buttonBottom: number; left: number; width: number; openUpward: boolean; maxHeight: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showMenu) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const clickedInsideButton = menuRef.current && menuRef.current.contains(target);
      const clickedInsideDropdown = dropdownRef.current && dropdownRef.current.contains(target);
      if (!clickedInsideButton && !clickedInsideDropdown) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showMenu]);

  useEffect(() => {
    if (!showMenu || !buttonRef.current) return;

    const updateCoords = () => {
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      const headerHeight = 110;
      const spaceBelow = window.innerHeight - rect.bottom - 16;
      const spaceAbove = rect.top - headerHeight;
      const dropdownHeight = 240;
      
      let openUp = false;
      let maxHeight = dropdownHeight;

      if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow && spaceAbove >= 120) {
        openUp = true;
        maxHeight = Math.min(dropdownHeight, spaceAbove - 10);
      } else {
        openUp = false;
        maxHeight = Math.max(120, Math.min(dropdownHeight, spaceBelow - 10));
      }
      
      setCoords({
        buttonTop: rect.top,
        buttonBottom: rect.bottom,
        left: rect.left,
        width: Math.max(rect.width, 224),
        openUpward: openUp,
        maxHeight
      });
    };

    updateCoords();
    window.addEventListener('scroll', updateCoords, true);
    window.addEventListener('resize', updateCoords);
    return () => {
      window.removeEventListener('scroll', updateCoords, true);
      window.removeEventListener('resize', updateCoords);
    };
  }, [showMenu]);

  const val = record.assigneeId;
  const resolvedUser = members?.find((m: any) => m.id === val || m.cuid === val || m.memberId === val);

  const handleUpdate = (newId: string | null) => {
    updateMutation.mutate({
      recordId: record.id,
      moduleId: record.moduleId,
      assigneeId: newId
    });
  };

  const filteredMembers = (members || []).filter((m: any) => 
    !search.trim() || m.name?.toLowerCase().includes(search.toLowerCase().trim())
  );

  return (
    <div className="relative inline-block text-left" ref={menuRef} onClick={(e) => e.stopPropagation()}>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowMenu(!showMenu);
        }}
        className={cn(
          "flex items-center gap-1.5 px-2 py-1 rounded-xl transition-all border text-left group",
          showMenu 
            ? "bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500/50 text-indigo-900 dark:text-indigo-100" 
            : "bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-900/50 dark:hover:bg-zinc-800 border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700 text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
        )}
      >
        {resolvedUser ? (
          <>
            <UserAvatarWithPresence
              memberId={resolvedUser.id}
              avatarUrl={resolvedUser.avatarUrl}
              name={resolvedUser.name}
              status={(resolvedUser as any).status || (resolvedUser as any).presenceStatus}
              size="xs"
            />
            <span className="text-[11px] font-bold truncate max-w-[140px]">
              {resolvedUser.name}
            </span>
          </>
        ) : (
          <>
            <div className="w-5 h-5 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-zinc-400 dark:text-zinc-500 group-hover:text-indigo-500 group-hover:border-indigo-500 transition-colors">
              <LucideIcons.User size={10} />
            </div>
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-bold group-hover:text-zinc-900 dark:group-hover:text-zinc-300 transition-colors">
              Unassigned
            </span>
          </>
        )}
        <LucideIcons.ChevronDown size={12} className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors shrink-0" />
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showMenu && coords && (
            <motion.div
              ref={dropdownRef}
              initial={{ opacity: 0, y: coords.openUpward ? -4 : 4, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: coords.openUpward ? -4 : 4, scale: 0.95 }}
              transition={{ duration: 0.1 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                left: `${Math.max(16, Math.min(coords.left, window.innerWidth - coords.width - 16))}px`,
                width: `${coords.width}px`,
                zIndex: 99999,
                maxHeight: `${coords.maxHeight}px`,
                ...(coords.openUpward 
                  ? { bottom: `${window.innerHeight - coords.buttonTop + 4}px` } 
                  : { top: `${coords.buttonBottom + 4}px` })
              }}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden flex flex-col"
            >
              {/* Quick Actions */}
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/20 flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const me = members.find(m => m.id === platformUser?.memberId || m.id === platformUser?.cuid || m.id === platformUser?.id);
                    if (me) handleUpdate(me.id);
                    setShowMenu(false);
                  }}
                  className="w-full text-left px-2 py-1 rounded-lg text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <LucideIcons.UserCheck size={10} />
                  <span>Assign to me</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleUpdate(null);
                    setShowMenu(false);
                  }}
                  className="w-full text-left px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <LucideIcons.UserMinus size={10} />
                  <span>Clear Assignee</span>
                </button>
              </div>

              {/* Search Input */}
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800 relative">
                <LucideIcons.Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={10} />
                <input
                  type="text"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-7 pr-6 py-1 text-[10px] text-zinc-900 dark:text-zinc-300 focus:outline-none focus:border-indigo-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <LucideIcons.X size={11} />
                  </button>
                )}
              </div>

              {/* Members List */}
              <div className="overflow-y-auto max-h-40 p-1 divide-y divide-zinc-100/50 dark:divide-zinc-800/50">
                {filteredMembers.map((m: any) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      handleUpdate(m.id);
                      setShowMenu(false);
                    }}
                    className={cn(
                      "w-full text-left px-2 py-1.5 rounded-lg text-[10px] flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer",
                      m.id === val ? "bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 font-bold" : "text-zinc-700 dark:text-zinc-300"
                    )}
                  >
                    <UserAvatarWithPresence
                      memberId={m.id}
                      avatarUrl={m.avatarUrl}
                      name={m.name}
                      status={(m as any).status || (m as any).presenceStatus}
                      size="xs"
                    />
                    <span className="truncate flex-1">{m.name}</span>
                    {m.id === val && <LucideIcons.Check size={10} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export interface QueueRendererProps {
  queue?: QueueEntity | null;
  queueId?: string;
  queueConfig?: any;
  moduleId?: string;
  moduleIds?: string[];
  isUnifiedQueue?: boolean;
  showHeader?: boolean;
  pageSize?: number;
  className?: string;
  onRowClick?: (record: any) => void;
  readOnly?: boolean;
  name?: string;
  noContainer?: boolean;
  searchable?: boolean;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  density?: 'compact' | 'standard' | 'spacious';
  showKpis?: boolean;
}

export const QueueRenderer: React.FC<QueueRendererProps> = ({
  queue: initialQueue,
  queueId,
  queueConfig: overrideConfig,
  moduleId: propModuleId,
  moduleIds: propModuleIds,
  isUnifiedQueue: propIsUnified,
  showHeader = true,
  pageSize: customPageSize = 10,
  className,
  onRowClick,
  readOnly = false,
  name: propName,
  noContainer = false,
  searchable = true,
  searchValue: controlledSearchValue,
  onSearchChange: controlledOnSearchChange,
  density = 'standard',
  showKpis: propShowKpis
}) => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const { tenant, modules, menuConfig, members, user: platformUser, isLoading: platformLoading } = usePlatform();
  const { pageId: routePageId, queueId: routeQueueId } = useParams<{ pageId?: string; queueId?: string }>();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const searchQuery = controlledSearchValue !== undefined ? controlledSearchValue : internalSearchQuery;
  const setSearchQuery = controlledOnSearchChange || setInternalSearchQuery;
  const [recordToDelete, setRecordToDelete] = useState<any | null>(null);
  const [recordToShare, setRecordToShare] = useState<any | null>(null);
  const [recordsToMove, setRecordsToMove] = useState<any[] | null>(null);
  const [showBulkPasteModal, setShowBulkPasteModal] = useState(false);
  const [pageSize, setPageSize] = useState<number>(customPageSize || 10);

  const hasInlineConfig = Boolean(overrideConfig || propModuleId || (propModuleIds && propModuleIds.length > 0));

  // 1. Search menuConfig / modules synchronously first for navigation queue definition
  const navExtractedQueue = useMemo<QueueEntity | null>(() => {
    if (!queueId || initialQueue) return null;

    let foundItem: any = null;
    const walk = (items: any[]) => {
      for (const it of items || []) {
        if (it.id === queueId || it.queueId === queueId || it.to?.includes(queueId) || (it.label && slugify(it.label) === queueId)) {
          foundItem = it;
          return;
        }
        if (it.children) walk(it.children);
      }
    };
    if (menuConfig?.sections) {
      for (const sec of menuConfig.sections) {
        walk(sec.items);
        if (foundItem) break;
      }
    }
    const tenantSections = (tenant?.menuConfig as any)?.sections || (tenant?.menuConfig as any)?.default?.sections;
    if (tenantSections && !foundItem) {
      for (const sec of tenantSections) {
        walk(sec.items);
        if (foundItem) break;
      }
    }

    if (foundItem) {
      return {
        id: foundItem.id,
        tenantId: tenant?.id || 't1',
        name: foundItem.label || 'Work Queue',
        isUnifiedQueue: Boolean(foundItem.isUnifiedQueue),
        moduleId: foundItem.moduleId,
        moduleIds: foundItem.moduleIds || (foundItem.moduleId ? [foundItem.moduleId] : []),
        queueConfig: foundItem.queueConfig || {
          conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
          columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt']
        },
        status: 'PUBLISHED'
      };
    }
    return null;
  }, [queueId, initialQueue, menuConfig, tenant?.menuConfig, tenant?.id]);

  // 2. Fetch queue entity by queueId only if not passed directly, not in menuConfig, and not configured inline
  const { data: fetchedQueue } = useQuery<QueueEntity | null>({
    queryKey: ['queue-renderer-entity', tenant?.id, queueId, session?.access_token],
    queryFn: async () => {
      if (!queueId || !tenant?.id) return null;
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const authHeader = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`${API_BASE_URL}/api/queues/${queueId}`, {
          headers: { 'x-tenant-id': tenant.id, ...authHeader }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.id) return data;
        }
        // Fallback: list all queues
        const allRes = await fetch(`${API_BASE_URL}/api/queues`, {
          headers: { 'x-tenant-id': tenant.id, ...authHeader }
        });
        if (allRes.ok) {
          const allData = await allRes.json();
          const match = (allData || []).find((q: any) => q.id === queueId || q.slug === queueId);
          if (match) return match;
        }
      } catch (err) {
        console.error('Failed to fetch queue in QueueRenderer:', err);
      }
      return null;
    },
    enabled: !!queueId && !initialQueue && !hasInlineConfig && !navExtractedQueue && !!tenant?.id,
    staleTime: 60000,
    gcTime: 300000
  });

  // Helper to dynamically resolve module metadata (by id, slug, table name, or platform module)
  const getRecordModule = (recOrId: any) => {
    if (!recOrId) return null;
    const mId = typeof recOrId === 'string' ? recOrId : (recOrId.moduleId || recOrId._moduleId || recOrId.module_id);
    if (!mId) return null;

    // 1. Match from tenant modules (from usePlatform)
    const match = (modules || []).find((m: any) => 
      m.id === mId || 
      m.slug === mId || 
      slugify(m.name || '') === slugify(mId) || 
      m.tableName === mId || 
      m.name?.toLowerCase() === mId.toLowerCase()
    );
    if (match) return match;

    // 2. Match from PLATFORM_MODULES
    const platMatch = (PLATFORM_MODULES as any[] || []).find((m: any) => 
      m.id === mId || 
      m.slug === mId || 
      slugify(m.name || '') === slugify(mId) || 
      m.name?.toLowerCase() === mId.toLowerCase()
    );
    if (platMatch) return platMatch;

    return null;
  };

  const getRecordModuleName = (rec: any) => {
    if (!rec) return 'Module';
    const mod = getRecordModule(rec);
    if (mod?.name) return mod.name;
    if (rec.moduleName && rec.moduleName !== 'Unknown Module') return rec.moduleName;
    if (rec._moduleName && rec._moduleName !== 'Unknown Module') return rec._moduleName;
    if (targetModuleIds.length === 1) {
      const singleMod = getRecordModule(targetModuleIds[0]);
      if (singleMod?.name) return singleMod.name;
    }
    const mId = typeof rec === 'string' ? rec : (rec.moduleId || rec._moduleId);
    if (mId && typeof mId === 'string' && !mId.startsWith('cm_') && !mId.startsWith('mod_')) {
      return mId.charAt(0).toUpperCase() + mId.slice(1).replace(/[-_]/g, ' ');
    }
    return 'Module';
  };

  const getRecordModuleIcon = (rec: any) => {
    if (!rec) return 'Box';
    const mod = getRecordModule(rec);
    return mod?.icon || mod?.iconName || rec.moduleIcon || rec._moduleIcon || 'Box';
  };

  // 3. Active queue resolution
  const activeQueue = useMemo<QueueEntity | null>(() => {
    if (initialQueue) return initialQueue;
    if (fetchedQueue) return fetchedQueue;
    if (navExtractedQueue) return navExtractedQueue;
    if (overrideConfig || propModuleId || propModuleIds) {
      const explicitModuleIds = propModuleIds || overrideConfig?.moduleIds || (propModuleId || overrideConfig?.moduleId ? [propModuleId || overrideConfig?.moduleId] : []);
      const fallbackModId = (modules || []).find((m: any) => m.type !== 'PAGE')?.id || (modules || [])[0]?.id;
      const queueName = propName || overrideConfig?.name || 'Work Queue';
      return {
        id: queueId || 'custom-queue',
        tenantId: tenant?.id || 't1',
        name: queueName,
        isUnifiedQueue: propIsUnified ?? Boolean(overrideConfig?.isUnifiedQueue),
        moduleId: propModuleId || overrideConfig?.moduleId || (explicitModuleIds.length === 1 ? explicitModuleIds[0] : fallbackModId),
        moduleIds: explicitModuleIds.length > 0 ? explicitModuleIds : (fallbackModId ? [fallbackModId] : []),
        queueConfig: overrideConfig || {
          conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
          columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt']
        },
        status: 'PUBLISHED'
      };
    }
    return null;
  }, [initialQueue, fetchedQueue, navExtractedQueue, overrideConfig, propModuleId, propModuleIds, propIsUnified, propName, queueId, tenant?.id, modules]);

  // Target module IDs
  const targetModuleIds = useMemo(() => {
    if (!activeQueue) return [];
    if (activeQueue.isUnifiedQueue) {
      return (activeQueue.moduleIds && activeQueue.moduleIds.length > 0)
        ? activeQueue.moduleIds
        : (modules || []).filter((m: any) => m.type !== 'PAGE').map((m: any) => m.id);
    }
    if (activeQueue.moduleId) return [activeQueue.moduleId];
    if (activeQueue.moduleIds && activeQueue.moduleIds.length > 0) return activeQueue.moduleIds;
    return [];
  }, [activeQueue, modules]);

  const targetBulkModule = useMemo(() => {
    if (!activeQueue) return null;
    const targetModuleId = activeQueue.moduleId || (activeQueue.moduleIds && activeQueue.moduleIds[0]) || (targetModuleIds.length > 0 ? targetModuleIds[0] : null);
    if (!targetModuleId) return null;
    return modules?.find((m: any) => m.id === targetModuleId) || null;
  }, [activeQueue, targetModuleIds, modules]);

  // Fetch records: use server-side GET /api/queues/:id/items for live persisted queues (scales past 100 records/module),
  // with automatic fallback to multi-module fetchRecords for draft/unsaved studio previews.
  const isPersistedLiveQueue = Boolean(
    !readOnly &&
      activeQueue?.id &&
      activeQueue.id !== 'temp-preview-queue' &&
      activeQueue.id !== 'custom-queue'
  );

  const { data: rawRecords = [], isLoading: recordsQueryLoading } = useQuery<any[]>({
    queryKey: [
      'queue-renderer-records',
      tenant?.id,
      isPersistedLiveQueue ? `server:${activeQueue?.id}` : targetModuleIds.slice().sort().join(','),
      session?.access_token,
    ],
    queryFn: async () => {
      if (!tenant?.id || targetModuleIds.length === 0) return [];
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;

      if (isPersistedLiveQueue && activeQueue?.id) {
        try {
          const res = await fetch(
            `${API_BASE_URL}/api/queues/${encodeURIComponent(activeQueue.id)}/items?limit=200`,
            {
              headers: {
                'x-tenant-id': tenant.id,
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
            }
          );
          if (res.ok) {
            const payload = await res.json();
            if (Array.isArray(payload?.items)) {
              return payload.items.map((r: any) => ({
                ...r,
                moduleId: r.moduleId || targetModuleIds[0],
                moduleName: getRecordModuleName(r.moduleId || targetModuleIds[0]),
                moduleIcon: getRecordModuleIcon(r.moduleId || targetModuleIds[0]),
              }));
            }
          }
        } catch {
          // Fall back to client-side module fetch if server endpoint unavailable
        }
      }

      const promises = targetModuleIds.map(async (mId) => {
        try {
          const res = await fetchRecords(mId, tenant.id, token, 1, 100);
          const records = res?.records || [];
          return records.map((r: any) => ({
            ...r,
            moduleId: r.moduleId || mId,
            moduleName: getRecordModuleName(mId),
            moduleIcon: getRecordModuleIcon(mId)
          }));
        } catch (err) {
          console.error(`Failed to fetch records for module ${mId} in QueueRenderer:`, err);
          return [];
        }
      });

      const results = await Promise.all(promises);
      return results.flat();
    },
    enabled: targetModuleIds.length > 0 && !!tenant?.id,
    staleTime: 30000,
    gcTime: 120000
  });

  // Evaluate queue condition groups
  const visibilityContext = useMemo(() => ({
    user: platformUser,
    currentUser: platformUser,
    tenant
  }), [platformUser, tenant]);

  const filteredRecords = useMemo(() => {
    if (!Array.isArray(rawRecords)) return [];

    const includeRouted = activeQueue?.includeRoutedRecords !== false;
    const slaMinutes = Number(activeQueue?.queueConfig?.slaMinutes) || 0;
    const slaWarnPct = Number(activeQueue?.queueConfig?.slaWarningPercent) || 75;

    let result = rawRecords.filter((record: any) => {
      const isExplicitlyRouted =
        includeRouted &&
        activeQueue &&
        (record.data?.queueId === activeQueue.id ||
          (activeQueue.slug && record.data?.queueId === activeQueue.slug));

      // 1. Evaluate queue conditions (unless explicitly routed via ROUTE_TO_QUEUE)
      if (!isExplicitlyRouted && activeQueue?.queueConfig?.conditions) {
        const cond = activeQueue.queueConfig.conditions;
        const hasRules = Array.isArray(cond) ? cond.length > 0 : Array.isArray(cond.rules) && cond.rules.length > 0;
        if (hasRules) {
          const matches = checkCondition(cond, record, visibilityContext);
          if (!matches) return false;
        }
      }

      // 2. Client-side search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const title = record.title || record.data?.title || record.name || record.data?.name || record.id || '';
        const status = record.status || record.data?.status || '';
        const priority = record.priority || record.data?.priority || '';
        const modName = getRecordModuleName(record);

        const matchesSearch =
          String(title).toLowerCase().includes(query) ||
          String(status).toLowerCase().includes(query) ||
          String(priority).toLowerCase().includes(query) ||
          String(modName).toLowerCase().includes(query) ||
          String(record.id).toLowerCase().includes(query);

        if (!matchesSearch) return false;
      }

      return true;
    }).map((record: any) => {
      if (slaMinutes <= 0) return record;
      const st = String(record.status || record.data?.status || '').toLowerCase();
      const isTerminal = ['completed', 'closed', 'resolved', 'done', 'cancelled'].includes(st);
      const startIso = record.data?.routedToQueueAt || record.createdAt;
      const elapsed = Math.max(0, Math.round((Date.now() - (startIso ? new Date(startIso).getTime() : Date.now())) / 60000));
      const remaining = slaMinutes - elapsed;
      const slaStatus = isTerminal
        ? 'completed'
        : remaining <= 0
          ? 'breached'
          : elapsed >= slaMinutes * (slaWarnPct / 100)
            ? 'at_risk'
            : 'on_track';
      return { ...record, _sla: { slaStatus, slaElapsedMinutes: elapsed, slaRemainingMinutes: remaining } };
    });

    // 3. Apply configured defaultSort
    const sortKey = activeQueue?.queueConfig?.defaultSort?.key || 'createdAt';
    const sortDir = activeQueue?.queueConfig?.defaultSort?.direction === 'asc' ? 1 : -1;
    const priorityRank: Record<string, number> = { critical: 5, urgent: 4, high: 3, medium: 2, normal: 2, low: 1 };

    result = [...result].sort((a: any, b: any) => {
      const vA = getFieldValue(a, sortKey) ?? a[sortKey] ?? a.data?.[sortKey];
      const vB = getFieldValue(b, sortKey) ?? b[sortKey] ?? b.data?.[sortKey];
      if (sortKey === 'priority') {
        const pA = priorityRank[String(vA || '').toLowerCase()] || 0;
        const pB = priorityRank[String(vB || '').toLowerCase()] || 0;
        if (pA !== pB) return (pA - pB) * sortDir;
      }
      if (sortKey === 'createdAt' || sortKey === 'updatedAt') {
        const tA = vA ? new Date(vA).getTime() : 0;
        const tB = vB ? new Date(vB).getTime() : 0;
        return (tA - tB) * sortDir;
      }
      return String(vA || '').localeCompare(String(vB || '')) * sortDir;
    });

    return result;
  }, [rawRecords, activeQueue, searchQuery, visibilityContext, members, modules]);

  // Multi-record selection across all queue layouts
  const selection = useRecordSelection(filteredRecords);
  const lastSelectionAnchorRef = useRef<string | number | null>(null);

  // Clear multi-selection on Escape key
  useEffect(() => {
    if (selection.selectedCount === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      selection.clearSelection();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selection.selectedCount, selection.clearSelection]);

  // Inline Assignee Claim/Update mutation (blocked in readOnly preview mode)
  const updateMutation = useMutation({
    mutationFn: async ({ recordId, moduleId, assigneeId }: { recordId: string; moduleId: string; assigneeId: string | null }) => {
      if (readOnly) {
        toast.info('Preview mode — live records are not modified');
        return null;
      }
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/records/${recordId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({ moduleId, assigneeId })
      });
      if (!res.ok) throw new Error('Failed to update assignee');
      return res.json();
    },
    onSuccess: (data) => {
      if (readOnly || !data) return;
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      toast.success('Assignee updated');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update assignee');
    }
  });

  // Bulk records mutation (blocked in readOnly preview mode)
  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ records, patchData }: { records: any[]; patchData: any }) => {
      if (readOnly) {
        toast.info('Preview mode — live records are not modified');
        return;
      }
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      await Promise.all(records.map(async (r) => {
        const mId = r.moduleId || activeQueue?.moduleId || (activeQueue?.moduleIds && activeQueue.moduleIds[0]);
        return fetch(`${DATA_API_URL}/records/${r.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant?.id || ''
          },
          body: JSON.stringify({ moduleId: mId, ...patchData })
        });
      }));
    },
    onSuccess: () => {
      if (readOnly) return;
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      toast.success('Updated selected records');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update selected records');
    }
  });

  // Optimistic helper for starring records in cache
  const updateCachedRecordsStarred = (targetIds: (string | number)[], star: boolean) => {
    const targetIdSet = new Set(targetIds.map(String));
    const effectiveUserId = (platformUser as any)?.memberId || (platformUser as any)?.cuid || (platformUser as any)?.id || (session?.user as any)?.id || 'anonymous';

    // 1. Update queue-renderer-records queries
    queryClient.setQueriesData({ queryKey: ['queue-renderer-records'] }, (old: any) => {
      if (!Array.isArray(old)) return old;
      return old.map((r: any) => {
        if (!targetIdSet.has(String(r.id))) return r;
        const currentList = Array.isArray(r._starredUserIds) ? r._starredUserIds : [];
        const updatedList = star
          ? Array.from(new Set([...currentList, effectiveUserId]))
          : currentList.filter((uid: string) => uid !== effectiveUserId);
        return {
          ...r,
          _starredUserIds: updatedList,
          is_starred: star,
          _is_starred: star,
          data: r.data ? { ...r.data, _starredUserIds: updatedList } : r.data
        };
      });
    });

    // 2. Update standard records queries
    queryClient.setQueriesData({ queryKey: ['records'] }, (old: any) => {
      if (!old) return old;
      if (Array.isArray(old)) {
        return old.map((r: any) => {
          if (!targetIdSet.has(String(r.id))) return r;
          const currentList = Array.isArray(r._starredUserIds) ? r._starredUserIds : [];
          const updatedList = star
            ? Array.from(new Set([...currentList, effectiveUserId]))
            : currentList.filter((uid: string) => uid !== effectiveUserId);
          return {
            ...r,
            _starredUserIds: updatedList,
            is_starred: star,
            _is_starred: star,
            data: r.data ? { ...r.data, _starredUserIds: updatedList } : r.data
          };
        });
      }
      if (Array.isArray(old.records)) {
        return {
          ...old,
          records: old.records.map((r: any) => {
            if (!targetIdSet.has(String(r.id))) return r;
            const currentList = Array.isArray(r._starredUserIds) ? r._starredUserIds : [];
            const updatedList = star
              ? Array.from(new Set([...currentList, effectiveUserId]))
              : currentList.filter((uid: string) => uid !== effectiveUserId);
            return {
              ...r,
              _starredUserIds: updatedList,
              is_starred: star,
              _is_starred: star,
              data: r.data ? { ...r.data, _starredUserIds: updatedList } : r.data
            };
          })
        };
      }
      return old;
    });
  };

  // Single delete mutation (blocked in readOnly preview mode)
  const singleDeleteMutation = useMutation({
    mutationFn: async (record: any) => {
      if (readOnly) {
        toast.info('Preview mode — live records cannot be deleted');
        return null;
      }
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const mId = record.moduleId || activeQueue?.moduleId || (activeQueue?.moduleIds && activeQueue.moduleIds[0]);
      const res = await fetch(`${DATA_API_URL}/records/${record.id}?moduleId=${mId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete record');
      }
      return record;
    },
    onSuccess: (data) => {
      if (readOnly || !data) return;
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      toast.success('Record moved to Recycling Bin');
      setRecordToDelete(null);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to delete record');
    }
  });

  // Bulk delete mutation (blocked in readOnly preview mode)
  const bulkDeleteMutation = useMutation({
    mutationFn: async ({ records }: { records: any[] }) => {
      if (readOnly) {
        toast.info('Preview mode — live records cannot be deleted');
        return;
      }
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      await Promise.all(records.map(async (r) => {
        const mId = r.moduleId || activeQueue?.moduleId || (activeQueue?.moduleIds && activeQueue.moduleIds[0]);
        return fetch(`${DATA_API_URL}/records/${r.id}?moduleId=${mId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant?.id || ''
          }
        });
      }));
    },
    onSuccess: () => {
      if (readOnly) return;
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      toast.success('Moved selected records to Recycling Bin');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to delete selected records');
    }
  });

  // Columns definition
  const columnsToRender = useMemo(() => {
    const configCols = activeQueue?.queueConfig?.columns;
    if (configCols && configCols.length > 0) return configCols;
    return ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'];
  }, [activeQueue]);

  const columnLabel = (colId: string) => {
    switch (colId) {
      case 'id': return 'Record ID';
      case 'moduleId': return 'Module';
      case 'title': return 'Title/Key';
      case 'status': return 'Status';
      case 'priority': return 'Priority';
      case 'assigneeId': return 'Assignee';
      case 'createdAt': return 'Created';
      case 'updatedAt': return 'Updated';
      default: {
        for (const mId of targetModuleIds) {
          const mod = getRecordModule(mId);
          if (mod?.layout) {
            const flat = flattenFields(mod.layout);
            const field = flat.find((f: any) => f.id === colId);
            if (field) return field.label || field.name;
          }
        }
        return colId.charAt(0).toUpperCase() + colId.slice(1);
      }
    }
  };

  const renderCell = (record: any, colId: string) => {
    let value = getFieldValue(record, colId) ?? record[colId];
    if (colId === 'title' && (value === undefined || value === null || value === '')) {
      value = record.title || record.data?.title || record.name || record.data?.name || record._record_key || record.id;
    }

    if (value === undefined || value === null || value === '') {
      return <span className="text-zinc-400 dark:text-zinc-600">-</span>;
    }

    let baseContent: React.ReactNode;

    switch (colId) {
      case 'id':
      case '_record_key':
      case 'key': {
        const rowFmt = evaluateFormattingRules(activeQueue?.queueConfig?.formattingRules, record, visibilityContext, { targetType: 'row' });
        const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;
        baseContent = (
          <span className="inline-flex items-center gap-1.5 text-xs font-normal text-zinc-600 dark:text-zinc-400 font-mono">
            {RowIcon && <RowIcon size={13} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
            <span>{record._record_key || record.key || record.id || '-'}</span>
            {rowFmt.hasMatch && rowFmt.badgeLabel && (
              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 ml-0.5">
                {rowFmt.badgeLabel}
              </span>
            )}
          </span>
        );
        break;
      }
      case 'moduleId':
        baseContent = (
          <span className="text-xs text-zinc-700 dark:text-zinc-300 truncate">
            {getRecordModuleName(record)}
          </span>
        );
        break;
      case 'title':
        baseContent = <span className="text-xs text-zinc-800 dark:text-zinc-200 line-clamp-1">{String(value)}</span>;
        break;
      case 'status':
        baseContent = (
          <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[10px] font-bold border border-indigo-500/20 inline-block">
            {String(value)}
          </span>
        );
        break;
      case 'priority':
        baseContent = (
          <span className={cn(
            "px-2 py-0.5 rounded-full text-[10px] font-bold border inline-block",
            String(value).toLowerCase().includes('high') || String(value).toLowerCase().includes('critical')
              ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
              : String(value).toLowerCase().includes('med')
              ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
              : "bg-blue-500/10 text-blue-400 border-blue-500/20"
          )}>
            {String(value)}
          </span>
        );
        break;
      case 'assigneeId': {
        baseContent = (
          <InlineAssigneeCell
            record={record}
            members={members}
            platformUser={platformUser}
            updateMutation={updateMutation}
          />
        );
        break;
      }
      case 'createdAt':
        baseContent = (
          <span className="text-xs text-zinc-400 dark:text-zinc-500">
            {value ? new Date(value).toLocaleDateString() : 'Just now'}
          </span>
        );
        break;
      case 'updatedAt':
        baseContent = (
          <span className="text-xs text-zinc-400 dark:text-zinc-500">
            {value ? new Date(value).toLocaleDateString() : 'Just now'}
          </span>
        );
        break;
      default:
        baseContent = <span className="text-xs text-zinc-700 dark:text-zinc-300">{valOrDash(value)}</span>;
        break;
    }

    // Evaluate column-level conditional formatting rules
    const fmtResult = evaluateFormattingRules(
      activeQueue?.queueConfig?.formattingRules,
      record,
      visibilityContext,
      { targetType: 'column', targetId: colId }
    );

    if (fmtResult.hasMatch) {
      const IconComp = fmtResult.iconName ? (LucideIcons as any)[fmtResult.iconName] : null;
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            fmtResult.textClassName,
            fmtResult.cellBadgeClassName && cn("px-2 py-0.5 rounded-full text-[10px] font-bold border", fmtResult.cellBadgeClassName)
          )}
          style={fmtResult.customStyle}
        >
          {IconComp && <IconComp size={12} className={cn("shrink-0", fmtResult.iconColor)} />}
          <span>{baseContent}</span>
          {fmtResult.badgeLabel && (
            <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 ml-0.5">
              {fmtResult.badgeLabel}
            </span>
          )}
        </span>
      );
    }

    return baseContent;
  };

  const valOrDash = (v: any) => {
    if (v === undefined || v === null || v === '') return '-';
    return String(v);
  };

  const effectiveDensity = activeQueue?.queueConfig?.listSettings?.density || density || 'standard';
  const densityClass = useMemo(() => {
    if (effectiveDensity === 'compact') return 'px-3.5 py-1.5 text-[11px] leading-normal font-medium';
    if (effectiveDensity === 'spacious') return 'px-6 py-4 text-sm leading-relaxed';
    return 'px-4 py-2 text-xs';
  }, [effectiveDensity]);

  // Dynamic filter fields schema for Queues
  const queueFilterFields = useMemo(() => {
    const systemFields = [
      { id: 'id', label: 'Record ID / Key', type: 'text' as const },
      ...(targetModuleIds.length > 1 || activeQueue?.isUnifiedQueue ? [{
        id: 'moduleId',
        label: 'Module',
        type: 'select' as const,
        options: targetModuleIds.map(mId => {
          const mod = getRecordModule(mId);
          return {
            label: mod?.name || mod?.label || mId,
            value: mId
          };
        })
      }] : []),
      { id: '_starred', label: 'Starred', type: 'boolean' as const },
      { id: 'title', label: 'Title / Summary', type: 'text' as const },
      { 
        id: 'status', 
        label: 'Status', 
        type: 'status' as const, 
        options: ['Open', 'In Progress', 'Under Review', 'Completed', 'Closed'] 
      },
      { 
        id: 'priority', 
        label: 'Priority', 
        type: 'select' as const, 
        options: ['Low', 'Medium', 'High', 'Critical'] 
      },
      { 
        id: 'assigneeId', 
        label: 'Assignee', 
        type: 'user' as const, 
        userOptions: members 
      },
      { id: 'createdAt', label: 'Created At', type: 'date' as const },
      { id: 'updatedAt', label: 'Updated At', type: 'date' as const }
    ];

    // Extract custom fields from target modules
    const customFieldsMap = new Map<string, any>();
    targetModuleIds.forEach(mId => {
      const mod = getRecordModule(mId);
      if (mod) {
        const rawFields = mod.fields || mod.config?.fields || (mod.layout ? flattenFields(mod.layout) : []) || mod.tabs?.flatMap((t: any) => t.fields || []) || [];
        rawFields.forEach((f: any) => {
          if (f.id && !customFieldsMap.has(f.id) && !systemFields.some(sf => sf.id === f.id)) {
            customFieldsMap.set(f.id, {
              id: f.id,
              label: f.label || f.name || f.id,
              type: f.type || 'text',
              options: f.options,
              userOptions: ['user', 'member', 'assignee'].includes(f.type) || f.id === 'assigneeId' || f.id === 'assignee' ? members : undefined
            });
          }
        });
      }
    });

    return [...systemFields, ...Array.from(customFieldsMap.values())];
  }, [targetModuleIds, activeQueue, modules, members]);

  const renderSlaBadge = (record: any) => {
    const sla = record?._sla;
    if (!sla || sla.slaStatus === 'none') return null;
    const rem = Number(sla.slaRemainingMinutes ?? 0);
    const fmtMins = (m: number) => {
      const abs = Math.abs(m);
      if (abs >= 60) return `${Math.round(abs / 60)}h`;
      return `${abs}m`;
    };
    if (sla.slaStatus === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
          <LucideIcons.CheckCircle2 size={10} /> Met
        </span>
      );
    }
    if (sla.slaStatus === 'breached') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
          <LucideIcons.AlertTriangle size={10} /> Overdue {fmtMins(rem)}
        </span>
      );
    }
    if (sla.slaStatus === 'at_risk') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
          <LucideIcons.Clock size={10} /> {fmtMins(rem)} left
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20">
        <LucideIcons.Clock size={10} /> {fmtMins(rem)} left
      </span>
    );
  };

  const configuredCardFields: string[] = useMemo(() => {
    const cf = activeQueue?.queueConfig?.listSettings?.cardFields;
    return Array.isArray(cf) ? cf : [];
  }, [activeQueue?.queueConfig?.listSettings?.cardFields]);

  const renderExtraCardFields = (rec: any) => {
    const extras = configuredCardFields.filter(
      (f) => !['id', 'title', 'status', 'priority', 'assigneeId', 'createdAt'].includes(f)
    );
    if (extras.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1.5 pt-1">
        {extras.slice(0, 4).map((fieldId) => {
          const rawVal = getFieldValue(rec, fieldId) ?? rec[fieldId] ?? rec.data?.[fieldId];
          if (rawVal === undefined || rawVal === null || rawVal === '') return null;
          const displayVal =
            fieldId === 'moduleId'
              ? getRecordModuleName(rec)
              : fieldId === 'updatedAt'
                ? new Date(rawVal).toLocaleDateString()
                : String(rawVal);
          return (
            <span
              key={fieldId}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/70 text-[10px] text-zinc-600 dark:text-zinc-300 max-w-[160px] truncate"
              title={`${columnLabel(fieldId)}: ${displayVal}`}
            >
              <span className="text-zinc-400">{columnLabel(fieldId)}:</span>
              <span className="font-medium truncate">{displayVal}</span>
            </span>
          );
        })}
      </div>
    );
  };

  const tableColumns: Column<any>[] = useMemo(() => {
    const cols: Column<any>[] = columnsToRender.map((colId: string) => ({
      header: columnLabel(colId),
      accessor: (record: any) => renderCell(record, colId),
      sortable: true,
      sortKey: colId,
      filterKey: colId,
      className: densityClass
    }));

    if (Number(activeQueue?.queueConfig?.slaMinutes) > 0) {
      cols.push({
        header: 'SLA',
        accessor: (record: any) => renderSlaBadge(record) || <span className="text-zinc-400 text-xs">—</span>,
        sortable: false,
        className: densityClass,
      });
    }

    if (!readOnly) {
      cols.push({
        header: 'Actions',
        align: 'center',
        width: 165,
        minWidth: 165,
        maxWidth: 190,
        sticky: 'right',
        filterable: false,
        className: cn('text-center', densityClass),
        accessor: (record: any) => {
          const currentUserId = (platformUser as any)?.memberId || (platformUser as any)?.cuid || (platformUser as any)?.id || (session?.user as any)?.id;
          const isStarred = (record._starredUserIds || []).includes(currentUserId) || record.is_starred || record._is_starred || false;

          return (
            <div className="flex items-center justify-center gap-1 select-none" onClick={e => e.stopPropagation()}>
              <button
                onClick={() => {
                  if (onRowClick) {
                    onRowClick(record);
                  } else {
                    const effectivePageId = routePageId || (location.pathname.startsWith('/workspace/pages/') ? location.pathname.split('/')[3] : null);
                    const effectiveQueueId = routeQueueId || queueId || (location.pathname.startsWith('/workspace/queues/') ? location.pathname.split('/')[3] : null);
                    if (effectivePageId) {
                      navigate(`/workspace/pages/${effectivePageId}/modules/${record.moduleId}/records/${record.id}`);
                    } else if (effectiveQueueId) {
                      navigate(`/workspace/queues/${effectiveQueueId}/modules/${record.moduleId}/records/${record.id}`);
                    } else {
                      navigate(`/workspace/modules/${record.moduleId}/records/${record.id}`);
                    }
                  }
                }}
                className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-all cursor-pointer"
                title="View details"
              >
                <LucideIcons.Eye size={13} />
              </button>
              <button
                onClick={() => {
                  const key = record._record_key || String(record.id);
                  navigator.clipboard.writeText(key);
                  toast.success(`Copied "${key}" to clipboard`);
                }}
                className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-all cursor-pointer"
                title={`Copy Key (${record._record_key || record.id})`}
              >
                <LucideIcons.Copy size={13} />
              </button>
              <button
                onClick={() => setRecordToShare(record)}
                className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-all cursor-pointer"
                title="Share Record"
              >
                <LucideIcons.Share2 size={13} />
              </button>
              <button
                onClick={async () => {
                  const nextStarred = !isStarred;
                  const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
                  updateCachedRecordsStarred([record.id], nextStarred);
                  try {
                    await fetch(`${DATA_API_URL}/records/${record.id}/star`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'x-tenant-id': tenant?.id || ''
                      },
                      body: JSON.stringify({ starred: nextStarred })
                    });
                    toast.success(nextStarred ? `Starred ${record._record_key || 'record'}` : `Unstarred ${record._record_key || 'record'}`);
                    queryClient.invalidateQueries({ queryKey: ['records'] });
                    queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
                  } catch (err: any) {
                    updateCachedRecordsStarred([record.id], isStarred);
                    toast.error(err.message || 'Failed to update star');
                    queryClient.invalidateQueries({ queryKey: ['records'] });
                    queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
                  }
                }}
                className={cn(
                  "p-1.5 rounded-lg transition-all cursor-pointer",
                  isStarred 
                    ? "text-amber-500 hover:text-amber-600 bg-amber-50 dark:bg-amber-950/30" 
                    : "text-zinc-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/20"
                )}
                title={isStarred ? "Unstar Record" : "Star Record"}
              >
                <LucideIcons.Star size={13} className={cn(isStarred && "fill-amber-400 text-amber-400")} />
              </button>
              <button
                onClick={() => setRecordsToMove([record])}
                className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-all cursor-pointer"
                title="Move to Another Module"
              >
                <LucideIcons.FolderInput size={13} />
              </button>
              <button
                onClick={() => setRecordToDelete(record)}
                className="p-1.5 text-zinc-400 hover:text-rose-500 hover:bg-rose-400/10 rounded-lg transition-all cursor-pointer"
                title="Move to Recycling Bin"
              >
                <LucideIcons.Trash2 size={13} />
              </button>
            </div>
          );
        }
      });
    }

    return cols;
  }, [columnsToRender, members, platformUser, readOnly, densityClass, activeQueue?.queueConfig?.slaMinutes]);

  // Layout & Detail Presentation State
  const configuredListLayout = activeQueue?.queueConfig?.listLayout || 'table';
  const [activeLayoutOverride, setActiveLayoutOverride] = useState<'table' | 'split' | 'kanban' | 'cards' | null>(null);
  const currentListLayout = activeLayoutOverride || configuredListLayout;
  const detailViewMode = activeQueue?.queueConfig?.detailViewMode || (currentListLayout === 'split' ? 'split' : 'page');
  const kanbanGroupBy = activeQueue?.queueConfig?.listSettings?.kanbanGroupBy || 'status';

  // Split View & Modal Detail State
  const [selectedSplitRecordId, setSelectedSplitRecordId] = useState<string | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [splitStatusFilter, setSplitStatusFilter] = useState('all');
  const [splitAssigneeFilter, setSplitAssigneeFilter] = useState('all');
  const [splitSortBy, setSplitSortBy] = useState<'created' | 'updated' | 'title' | 'key'>('created');
  const [modalRecord, setModalRecord] = useState<any | null>(null);

  const splitStatusOptions = useMemo(() => {
    const statuses = new Set<string>();
    (rawRecords || []).forEach((r: any) => {
      const s = r.status || r.data?.status;
      if (s && typeof s === 'string' && s.trim()) {
        statuses.add(s.trim());
      }
    });
    if (statuses.size > 0) {
      return Array.from(statuses);
    }
    return ['Open', 'In Progress', 'Under Review', 'Completed', 'Closed'];
  }, [rawRecords]);

  // Split view filtered & sorted records
  const splitRecords = useMemo(() => {
    let list = [...filteredRecords];

    if (splitStatusFilter !== 'all') {
      const target = splitStatusFilter.toLowerCase();
      list = list.filter(r => {
        const s = r.status || r.data?.status;
        return String(s || '').toLowerCase() === target;
      });
    }
    if (splitAssigneeFilter !== 'all') {
      if (splitAssigneeFilter === 'unassigned') {
        list = list.filter(r => !r.assigneeId);
      } else {
        list = list.filter(r => r.assigneeId === splitAssigneeFilter);
      }
    }

    list.sort((a, b) => {
      if (splitSortBy === 'title') {
        const tA = (a.title || a.name || a.id || '').toLowerCase();
        const tB = (b.title || b.name || b.id || '').toLowerCase();
        return tA.localeCompare(tB);
      }
      if (splitSortBy === 'key') {
        const kA = (a._record_key || a.id || '').toLowerCase();
        const kB = (b._record_key || b.id || '').toLowerCase();
        return kA.localeCompare(kB);
      }
      if (splitSortBy === 'updated') {
        const uA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const uB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return uB - uA;
      }
      // default 'created'
      const cA = new Date(a.createdAt || 0).getTime();
      const cB = new Date(b.createdAt || 0).getTime();
      if (cB !== cA) return cB - cA;
      return (b._record_key || b.id || '').localeCompare(a._record_key || a.id || '');
    });

    return list;
  }, [filteredRecords, splitStatusFilter, splitAssigneeFilter, splitSortBy]);

  // Active split record ID resolution
  const effectiveSplitRecordId = useMemo(() => {
    if (selectedSplitRecordId && splitRecords.some(r => r.id === selectedSplitRecordId)) {
      return selectedSplitRecordId;
    }
    return splitRecords[0]?.id || null;
  }, [selectedSplitRecordId, splitRecords]);

  const effectiveSplitRecord = useMemo(() => {
    return splitRecords.find(r => r.id === effectiveSplitRecordId) || null;
  }, [effectiveSplitRecordId, splitRecords]);

  // Record open handler
  const handleOpenRecord = (record: any) => {
    if (onRowClick) {
      onRowClick(record);
      return;
    }
    if (detailViewMode === 'modal') {
      setModalRecord(record);
      return;
    }
    if (currentListLayout === 'split' || detailViewMode === 'split') {
      setSelectedSplitRecordId(record.id);
      return;
    }
    const effectivePageId = routePageId || (location.pathname.startsWith('/workspace/pages/') ? location.pathname.split('/')[3] : null);
    const effectiveQueueId = routeQueueId || queueId || (location.pathname.startsWith('/workspace/queues/') ? location.pathname.split('/')[3] : null);
    
    if (effectivePageId) {
      navigate(`/workspace/pages/${effectivePageId}/modules/${record.moduleId}/records/${record.id}`);
    } else if (effectiveQueueId) {
      navigate(`/workspace/queues/${effectiveQueueId}/modules/${record.moduleId}/records/${record.id}`);
    } else {
      navigate(`/workspace/modules/${record.moduleId}/records/${record.id}`);
    }
  };

  // Target module objects
  const targetModulesList = useMemo(() => {
    return targetModuleIds.map(mId => getRecordModule(mId)).filter(Boolean);
  }, [targetModuleIds, modules]);

  // Move card between Kanban stages
  const handleMoveKanbanCard = (recordId: string, newStage: string) => {
    if (readOnly) {
      toast.info('Preview mode — live records are not modified');
      return;
    }
    const record = filteredRecords.find(r => r.id === recordId);
    if (!record) return;

    if (kanbanGroupBy === 'priority') {
      bulkUpdateMutation.mutate({ records: [record], patchData: { priority: newStage } });
    } else if (kanbanGroupBy === 'assigneeId') {
      const assigneeId = newStage === 'unassigned' ? null : newStage;
      bulkUpdateMutation.mutate({ records: [record], patchData: { assigneeId } });
    } else {
      bulkUpdateMutation.mutate({ records: [record], patchData: { status: newStage } });
    }
  };

  // Kanban column grouping using configured workflow states and module status options
  const kanbanColumns = useMemo(() => {
    let groupKeys: string[] = [];

    if (kanbanGroupBy === 'priority') {
      groupKeys = ['Critical', 'High', 'Medium', 'Low'];
    } else if (kanbanGroupBy === 'assigneeId') {
      const assignedIds = Array.from(new Set(filteredRecords.map(r => r.assigneeId).filter(Boolean)));
      groupKeys = [...assignedIds, 'unassigned'];
    } else {
      // Default: status (Extract configured module workflow states / status field options)
      const configuredWorkflowStages: string[] = [];

      targetModulesList.forEach((mod: any) => {
        // 1. Workflow nodes (Status, Start, End, or custom nodes)
        const wf = mod?.workflow || (mod?.workflows && mod?.workflows[0]);
        if (wf?.nodes && Array.isArray(wf.nodes)) {
          wf.nodes.forEach((n: any) => {
            const label = n.name || n.label || n.id;
            if (label && !configuredWorkflowStages.includes(label)) {
              configuredWorkflowStages.push(label);
            }
          });
        }

        // 2. Status / Select options from module layout/fields
        const fields = flattenFields(mod?.layout || mod?.fields || []);
        const statusField = fields.find((f: any) => 
          f.id === 'status' || 
          f.name?.toLowerCase() === 'status' || 
          f.type === 'status' || 
          (f.type === 'select' && f.name?.toLowerCase().includes('status'))
        );
        if (statusField?.options && Array.isArray(statusField.options)) {
          statusField.options.forEach((opt: string) => {
            if (opt && !configuredWorkflowStages.includes(opt)) {
              configuredWorkflowStages.push(opt);
            }
          });
        }
      });

      // 3. Statuses actually present in loaded records
      const presentRecordStatuses: string[] = [];
      filteredRecords.forEach(r => {
        const st = r.status || r.data?.status || r.workflowState?.currentNodeName || r.workflowState?.currentNodeId;
        if (st && !configuredWorkflowStages.includes(st) && !presentRecordStatuses.includes(st)) {
          presentRecordStatuses.push(st);
        }
      });

      if (configuredWorkflowStages.length > 0) {
        groupKeys = [...configuredWorkflowStages, ...presentRecordStatuses];
      } else if (presentRecordStatuses.length > 0) {
        groupKeys = presentRecordStatuses;
      } else {
        groupKeys = ['Open', 'In Progress', 'Completed'];
      }
    }

    return groupKeys.map(key => {
      const colRecords = filteredRecords.filter(r => {
        if (kanbanGroupBy === 'priority') {
          return (r.priority || r.data?.priority || 'Medium').toLowerCase() === key.toLowerCase();
        }
        if (kanbanGroupBy === 'assigneeId') {
          return key === 'unassigned' ? !r.assigneeId : r.assigneeId === key;
        }
        const recStatus = r.status || r.data?.status;
        const recWfName = r.workflowState?.currentNodeName;
        const recWfId = r.workflowState?.currentNodeId;

        return (
          (recStatus && recStatus.toLowerCase() === key.toLowerCase()) ||
          (recWfName && recWfName.toLowerCase() === key.toLowerCase()) ||
          (recWfId && recWfId.toLowerCase() === key.toLowerCase())
        );
      });

      let label = key;
      if (kanbanGroupBy === 'assigneeId') {
        if (key === 'unassigned') {
          label = 'Unassigned';
        } else {
          const m = members.find((u: any) => u.id === key);
          label = m?.name || 'Member';
        }
      }

      return { key, label, records: colRecords };
    });
  }, [filteredRecords, kanbanGroupBy, members, targetModulesList]);

  // Layout View Switcher Dropdown Component
  const LayoutSwitcherDropdown: React.FC<{
    currentLayout: 'table' | 'split' | 'kanban' | 'cards';
    onSelectLayout: (layout: 'table' | 'split' | 'kanban' | 'cards') => void;
    compact?: boolean;
  }> = ({ currentLayout, onSelectLayout, compact = false }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      };
      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside);
      }
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, [isOpen]);

    const layouts = [
      { id: 'table' as const, label: 'Table', desc: 'Tabular spreadsheet view', icon: LucideIcons.Table },
      { id: 'split' as const, label: 'Split View', desc: 'Master list with inline detail', icon: LucideIcons.Columns },
      { id: 'kanban' as const, label: 'Kanban Board', desc: 'Visual stage & status columns', icon: LucideIcons.Kanban },
      { id: 'cards' as const, label: 'Cards Grid', desc: 'Responsive card tiles grid', icon: LucideIcons.CreditCard },
    ];

    const currentObj = layouts.find(l => l.id === currentLayout) || layouts[0];
    const CurrentIcon = currentObj.icon;

    return (
      <div className="relative inline-block text-left shrink-0" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all text-xs font-semibold select-none cursor-pointer shadow-2xs",
            isOpen
              ? "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400"
              : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
          )}
          data-tooltip="Switch queue layout view"
          data-tooltip-side="bottom"
        >
          <CurrentIcon size={14} className="text-indigo-500 shrink-0" />
          <span className={cn("truncate", compact ? "hidden sm:inline" : "")}>{currentObj.label}</span>
          <LucideIcons.ChevronDown size={12} className={cn("text-zinc-400 transition-transform duration-200 shrink-0", isOpen && "rotate-180")} />
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-1.5 w-56 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100 space-y-0.5">
            <div className="px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase text-zinc-400">
              View Layout
            </div>
            {layouts.map(layout => {
              const Icon = layout.icon;
              const isSelected = currentLayout === layout.id;
              return (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => {
                    onSelectLayout(layout.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer select-none",
                    isSelected
                      ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border",
                      isSelected
                        ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-500"
                        : "bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500"
                    )}>
                      <Icon size={14} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate leading-none">{layout.label}</div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">{layout.desc}</div>
                    </div>
                  </div>
                  {isSelected && (
                    <LucideIcons.Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0 ml-1.5" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Render Split View
  const renderSplitView = () => (
    <div key="queue-layout-split" className="flex-1 w-full h-full min-h-0 flex relative overflow-hidden bg-zinc-100/50 dark:bg-zinc-950">
      {/* Left Navigator Rail */}
      <div
        className={cn(
          "h-full flex flex-col shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-[width] duration-200 ease-out relative z-20",
          isSidebarCollapsed ? "w-0 overflow-hidden border-r-0" : "w-80 lg:w-96"
        )}
      >
        {/* Rail Header */}
        <div className="p-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider truncate">
                {activeQueue?.name || 'Queue Records'}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-mono shrink-0">
                {splitRecords.length}
              </span>
              {splitRecords.length > 0 && !readOnly && (
                <button
                  type="button"
                  onClick={selection.isAllSelected ? selection.clearSelection : selection.selectAll}
                  className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer shrink-0"
                  title={selection.isAllSelected ? "Deselect all" : "Select all"}
                >
                  <input
                    type="checkbox"
                    checked={selection.isAllSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = selection.isSomeSelected;
                    }}
                    onChange={() => {}}
                    className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
                  />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <LayoutSwitcherDropdown
                currentLayout={currentListLayout}
                onSelectLayout={(layout) => setActiveLayoutOverride(layout)}
                compact={true}
              />
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(true)}
                className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer border border-zinc-200/60 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                data-tooltip="Collapse sidebar"
                data-tooltip-side="bottom"
              >
                <LucideIcons.PanelLeftClose size={14} />
              </button>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative w-full">
            <LucideIcons.Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" size={13} />
            <input
              type="text"
              placeholder="Search queue records..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-8 pr-7 py-1.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500 transition-colors shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <LucideIcons.X size={12} />
              </button>
            )}
          </div>

          {/* Filters Bar */}
          <div className="grid grid-cols-3 gap-1.5 w-full">
            <select
              value={splitStatusFilter}
              onChange={(e) => setSplitStatusFilter(e.target.value)}
              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-400 focus:outline-none focus:border-indigo-500 uppercase tracking-wider cursor-pointer truncate"
            >
              <option value="all">All Status</option>
              {splitStatusOptions.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            <select
              value={splitAssigneeFilter}
              onChange={(e) => setSplitAssigneeFilter(e.target.value)}
              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-400 focus:outline-none focus:border-indigo-500 uppercase tracking-wider cursor-pointer truncate"
            >
              <option value="all">All Users</option>
              <option value="unassigned">Unassigned</option>
              {members.map(m => (
                <option key={m.id} value={m.id}>{m.name || m.email}</option>
              ))}
            </select>

            <select
              value={splitSortBy}
              onChange={(e) => setSplitSortBy(e.target.value as any)}
              className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10px] font-bold text-zinc-600 dark:text-zinc-400 focus:outline-none focus:border-indigo-500 uppercase tracking-wider cursor-pointer truncate"
            >
              <option value="created">Created</option>
              <option value="updated">Updated</option>
              <option value="title">Title</option>
              <option value="key">Key</option>
            </select>
          </div>
        </div>

        {/* Record Cards Stream */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
          {splitRecords.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 rounded-full flex items-center justify-center mx-auto text-zinc-400">
                <LucideIcons.Search size={18} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">No records found</p>
                <p className="text-[11px] text-zinc-500">Try adjusting your filters or search terms.</p>
              </div>
            </div>
          ) : (
            <LayoutGroup id="queue-split-records">
              {splitRecords.map((rec) => {
                const isSelected = rec.id === effectiveSplitRecordId;
                const isMultiSelected = selection.isSelected(rec.id);
                const recKey = rec._record_key || rec.id.slice(0, 8);
                const recTitle = rec.title || rec.data?.title || rec.name || rec._record_key || rec.id;
                const rawStatus = rec.status || rec.data?.status || 'Open';
                const rawPriority = rec.priority || rec.data?.priority || 'Medium';
                const assignedMember = members.find(m => m.id === rec.assigneeId);

                const rowFmt = evaluateFormattingRules(activeQueue?.queueConfig?.formattingRules, rec, visibilityContext, { targetType: 'row' });
                const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;

                return (
                  <div
                    key={rec.id}
                    onClick={(e) => {
                      if (!readOnly && e.shiftKey) {
                        e.preventDefault();
                        e.stopPropagation();
                        const anchorId = lastSelectionAnchorRef.current ?? effectiveSplitRecordId;
                        if (anchorId != null) {
                          selection.selectRange(
                            anchorId,
                            rec.id,
                            splitRecords.map((r) => r.id),
                            e.metaKey || e.ctrlKey
                          );
                        } else {
                          selection.toggleRecord(rec.id);
                          lastSelectionAnchorRef.current = rec.id;
                        }
                        return;
                      }
                      if (!readOnly && (e.metaKey || e.ctrlKey)) {
                        e.stopPropagation();
                        selection.toggleRecord(rec.id);
                        lastSelectionAnchorRef.current = rec.id;
                        return;
                      }
                      lastSelectionAnchorRef.current = rec.id;
                      setSelectedSplitRecordId(rec.id);
                    }}
                    className={cn(
                      "group p-3 rounded-none border transition-colors cursor-pointer select-none relative active:scale-[0.995] transition-transform duration-75",
                      isMultiSelected
                        ? "bg-indigo-100/75 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-400/80 ring-1 ring-inset ring-indigo-500/35 border-l-4 border-l-indigo-600 dark:border-l-indigo-400"
                        : rowFmt.hasMatch
                          ? cn("border-l-4", rowFmt.rowClassName)
                          : "bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800/80 border-l-4 border-l-transparent",
                      !isSelected && !isMultiSelected && "hover:bg-zinc-50 dark:hover:bg-zinc-800/70 hover:border-zinc-300 dark:hover:border-zinc-700"
                    )}
                    style={!isSelected && rowFmt.hasMatch && Object.keys(rowFmt.customStyle).length > 0 ? rowFmt.customStyle : undefined}
                  >
                    {/* Sliding active record highlight */}
                    {isSelected && (
                      <motion.div
                        layoutId="queueRecordActiveHighlight"
                        className={cn(
                          "absolute -inset-px z-0 pointer-events-none rounded-none border border-l-4 shadow-xs dark:shadow-[0_0_20px_rgba(99,102,241,0.08)]",
                          isMultiSelected
                            ? "bg-indigo-100/85 dark:bg-indigo-500/25 border-indigo-400 dark:border-indigo-400 ring-1 ring-inset ring-indigo-500/40 border-l-indigo-600 dark:border-l-indigo-400"
                            : "bg-indigo-50/85 dark:bg-indigo-500/[0.14] border-indigo-300/90 dark:border-indigo-500/50 border-l-indigo-600 dark:border-l-indigo-500"
                        )}
                        transition={{
                          type: "spring",
                          stiffness: 450,
                          damping: 35,
                          mass: 0.8,
                        }}
                        initial={false}
                      />
                    )}

                    {/* Content with z-10 so it sits cleanly above the sliding highlight */}
                    <div className="relative z-10 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {RowIcon && <RowIcon size={13} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
                          <span className={cn(
                            "text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md transition-all duration-200",
                            isSelected
                              ? "bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-extrabold shadow-2xs"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                          )}>
                            {recKey}
                          </span>
                          {rowFmt.hasMatch && rowFmt.badgeLabel && (
                            <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 shrink-0">
                              {rowFmt.badgeLabel}
                            </span>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[9px] font-bold border border-indigo-500/20">
                          {rawStatus}
                        </span>
                      </div>

                      <h4 className={cn(
                        "text-xs font-semibold leading-snug line-clamp-2 transition-colors duration-200",
                        isSelected ? "text-indigo-950 dark:text-white font-bold" : "text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white"
                      )}>
                        {recTitle}
                      </h4>

                      <div className="flex items-center justify-between pt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 gap-1.5">
                        {assignedMember ? (
                          <div className="flex items-center gap-1.5 min-w-0 pr-1 truncate">
                            <UserAvatarWithPresence
                              memberId={assignedMember.id}
                              avatarUrl={assignedMember.avatarUrl}
                              name={assignedMember.name}
                              status={(assignedMember as any).status || (assignedMember as any).presenceStatus}
                              size="xs"
                            />
                            <span className="truncate text-zinc-700 dark:text-zinc-300 font-medium">
                              {assignedMember.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-zinc-400 italic">Unassigned</span>
                        )}

                        <span className={cn(
                          "px-1.5 py-0.2 rounded text-[9px] font-bold border",
                          String(rawPriority).toLowerCase().includes('high') || String(rawPriority).toLowerCase().includes('critical')
                            ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700"
                        )}>
                          {rawPriority}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </LayoutGroup>
          )}
        </div>
      </div>

      {/* Right Detail Pane */}
      <div className="flex-1 h-full min-w-0 flex flex-col relative overflow-hidden bg-zinc-50 dark:bg-[#101010]">
        {isSidebarCollapsed && (
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(false)}
            className="absolute left-4 top-4 z-40 p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-md hover:scale-105 transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            data-tooltip="Expand record navigator"
            data-tooltip-side="right"
          >
            <LucideIcons.PanelLeftOpen size={16} />
            <span>Show Records</span>
          </button>
        )}

        {effectiveSplitRecord ? (
          <div className="flex-1 w-full h-full min-h-0 overflow-hidden">
            <RecordDetailView
              key="queue_split_detail_view"
              moduleIdProp={effectiveSplitRecord.moduleId}
              recordIdProp={effectiveSplitRecord.id}
              initialRecordProp={effectiveSplitRecord}
              detailLayoutTypeOverride={activeQueue?.queueConfig?.detailLayoutType}
              previewConfig={
                readOnly && getRecordModule(effectiveSplitRecord)
                  ? {
                      enabled: true,
                      moduleOverride: getRecordModule(effectiveSplitRecord),
                      dataSource: 'actual',
                      records: [effectiveSplitRecord],
                      onRecordsChange: () => {
                        toast.info('Preview mode — live records are not modified');
                      },
                    }
                  : undefined
              }
              isEmbedded={true}
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 text-center">
            <div className="p-8 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl space-y-2 max-w-sm">
              <LucideIcons.Layers size={28} className="text-zinc-400 mx-auto" />
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">No Record Selected</p>
              <p className="text-xs text-zinc-400">Select an entry from the list rail to preview details.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // Render Kanban Board View
  const renderKanbanView = () => (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col p-6 space-y-4 overflow-x-auto custom-scrollbar bg-zinc-50/50 dark:bg-zinc-950">
      {/* Top bar with layout switcher */}
      <div className="flex items-center justify-between gap-4 shrink-0">
        <div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <span>{activeQueue?.name || 'Queue Board'}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-bold border border-indigo-500/20">
              Grouped by: {kanbanGroupBy}
            </span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">{filteredRecords.length} records across {kanbanColumns.length} stages</p>
        </div>

        <div className="flex items-center gap-2">
          {filteredRecords.length > 0 && !readOnly && (
            <button
              type="button"
              onClick={selection.isAllSelected ? selection.clearSelection : selection.selectAll}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selection.isAllSelected}
                ref={(el) => {
                  if (el) el.indeterminate = selection.isSomeSelected;
                }}
                onChange={() => {}}
                className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
              />
              <span>{selection.isAllSelected ? 'Deselect All' : `Select All (${filteredRecords.length})`}</span>
            </button>
          )}
          <LayoutSwitcherDropdown
            currentLayout={currentListLayout}
            onSelectLayout={(layout) => setActiveLayoutOverride(layout)}
          />
        </div>
      </div>

      {/* Columns Container */}
      <div className="flex-1 flex gap-4 min-h-0 overflow-x-auto pb-4 custom-scrollbar">
        {kanbanColumns.map(col => (
          <div
            key={col.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const rId = e.dataTransfer.getData('text/plain');
              if (rId) handleMoveKanbanCard(rId, col.key);
            }}
            className="w-80 shrink-0 bg-zinc-100/70 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl flex flex-col max-h-full overflow-hidden"
          >
            {/* Column Header */}
            <div className="p-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between bg-white/60 dark:bg-zinc-900/60 backdrop-blur-sm shrink-0">
              <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">{col.label}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-mono">
                {col.records.length}
              </span>
            </div>

            {/* Column Cards Stream */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 custom-scrollbar">
              {col.records.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <p className="text-[11px] text-zinc-400 font-medium">No records in this stage</p>
                </div>
              ) : (
                col.records.map(rec => {
                  const recKey = rec._record_key || rec.id.slice(0, 8);
                  const recTitle = rec.title || rec.data?.title || rec.name || rec._record_key || rec.id;
                  const isSelected = selection.isSelected(rec.id);
                  const assignedMember = members.find(m => m.id === rec.assigneeId);
                  const rawPriority = rec.priority || rec.data?.priority || 'Medium';

                  const rowFmt = evaluateFormattingRules(activeQueue?.queueConfig?.formattingRules, rec, visibilityContext, { targetType: 'row' });
                  const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;

                  return (
                    <div
                      key={rec.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', rec.id)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey) {
                          e.stopPropagation();
                          selection.toggleRecord(rec.id);
                          return;
                        }
                        handleOpenRecord(rec);
                      }}
                      className={cn(
                        "p-3.5 bg-white dark:bg-zinc-900 border rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer space-y-2 select-none group active:cursor-grabbing",
                        isSelected
                          ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/20 dark:bg-indigo-950/20"
                          : "border-zinc-200/80 dark:border-zinc-800/80 hover:border-indigo-500/40",
                        rowFmt.hasMatch && cn("border-l-4", rowFmt.rowClassName)
                      )}
                      style={rowFmt.hasMatch && Object.keys(rowFmt.customStyle).length > 0 ? rowFmt.customStyle : undefined}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!readOnly && (
                            <div
                              className={cn(
                                "transition-opacity cursor-pointer p-0.5 shrink-0 -ml-1",
                                isSelected
                                  ? "opacity-100"
                                  : selection.selectedCount > 0
                                    ? "opacity-60 hover:opacity-100"
                                    : "opacity-0 group-hover:opacity-100"
                              )}
                              onClick={(e) => {
                                e.stopPropagation();
                                selection.toggleRecord(rec.id);
                              }}
                              title={isSelected ? "Deselect" : "Select"}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
                              />
                            </div>
                          )}
                          {RowIcon && <RowIcon size={12} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
                          <span className="text-[10px] font-mono font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {recKey}
                          </span>
                        </div>
                        <span className={cn(
                          "px-1.5 py-0.2 rounded text-[9px] font-bold border",
                          String(rawPriority).toLowerCase().includes('high') || String(rawPriority).toLowerCase().includes('critical')
                            ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                            : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        )}>
                          {rawPriority}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-zinc-900 dark:text-white line-clamp-2 leading-snug">
                        {recTitle}
                      </h4>

                      {renderSlaBadge(rec) && <div className="pt-0.5">{renderSlaBadge(rec)}</div>}
                      {renderExtraCardFields(rec)}

                      <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800/60 text-[10px] text-zinc-400">
                        {assignedMember ? (
                          <div className="flex items-center gap-1.5">
                            <UserAvatarWithPresence
                              memberId={assignedMember.id}
                              avatarUrl={assignedMember.avatarUrl}
                              name={assignedMember.name}
                              status={(assignedMember as any).status || (assignedMember as any).presenceStatus}
                              size="xs"
                            />
                            <span className="truncate max-w-[100px] text-zinc-700 dark:text-zinc-300 font-medium">
                              {assignedMember.name}
                            </span>
                          </div>
                        ) : (
                          <span className="italic text-zinc-400">Unassigned</span>
                        )}

                        <span className="text-zinc-400 font-mono text-[9px]">
                          {rec.createdAt ? new Date(rec.createdAt).toLocaleDateString() : 'Recent'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // Render Cards Grid View
  const renderCardsView = () => (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col p-6 space-y-5 overflow-y-auto custom-scrollbar bg-zinc-50/50 dark:bg-zinc-950">
      {/* Top Bar with Layout Switcher */}
      <div className="flex items-center justify-between gap-4 shrink-0">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-white">
            {activeQueue?.name || 'Queue Cards'}
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">Showing {filteredRecords.length} records</p>
        </div>

        <div className="flex items-center gap-2">
          {filteredRecords.length > 0 && !readOnly && (
            <button
              type="button"
              onClick={selection.isAllSelected ? selection.clearSelection : selection.selectAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selection.isAllSelected}
                ref={(el) => {
                  if (el) el.indeterminate = selection.isSomeSelected;
                }}
                onChange={() => {}}
                className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
              />
              <span>{selection.isAllSelected ? 'Deselect All' : `Select All (${filteredRecords.length})`}</span>
            </button>
          )}
          <LayoutSwitcherDropdown
            currentLayout={currentListLayout}
            onSelectLayout={(layout) => setActiveLayoutOverride(layout)}
          />
        </div>
      </div>

      {/* Cards Grid */}
      {filteredRecords.length === 0 ? (
        <div className="p-12 text-center border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl space-y-2 max-w-md mx-auto">
          <LucideIcons.CreditCard size={32} className="text-zinc-400 mx-auto" />
          <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">No records found</p>
          <p className="text-xs text-zinc-400">No items match the queue filter conditions or search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRecords.map(rec => {
            const recKey = rec._record_key || rec.id.slice(0, 8);
            const recTitle = rec.title || rec.data?.title || rec.name || rec._record_key || rec.id;
            const isSelected = selection.isSelected(rec.id);
            const rawStatus = rec.status || rec.data?.status || 'Open';
            const rawPriority = rec.priority || rec.data?.priority || 'Medium';
            const assignedMember = members.find(m => m.id === rec.assigneeId);

            const rowFmt = evaluateFormattingRules(activeQueue?.queueConfig?.formattingRules, rec, visibilityContext, { targetType: 'row' });
            const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;

            return (
              <div
                key={rec.id}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) {
                    e.stopPropagation();
                    selection.toggleRecord(rec.id);
                    return;
                  }
                  handleOpenRecord(rec);
                }}
                className={cn(
                  "p-5 bg-white dark:bg-zinc-900 border rounded-2xl shadow-xs hover:shadow-lg transition-all cursor-pointer space-y-3.5 select-none group flex flex-col justify-between",
                  isSelected
                    ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/20 dark:bg-indigo-950/20 shadow-md"
                    : "border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/40",
                  rowFmt.hasMatch && cn("border-l-4", rowFmt.rowClassName)
                )}
                style={rowFmt.hasMatch && Object.keys(rowFmt.customStyle).length > 0 ? rowFmt.customStyle : undefined}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {!readOnly && (
                        <div
                          className={cn(
                            "transition-opacity cursor-pointer p-0.5 shrink-0 -ml-1",
                            isSelected
                              ? "opacity-100"
                              : selection.selectedCount > 0
                                ? "opacity-60 hover:opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            selection.toggleRecord(rec.id);
                          }}
                          title={isSelected ? "Deselect" : "Select"}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
                          />
                        </div>
                      )}
                      {RowIcon && <RowIcon size={14} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {recKey}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[10px] font-bold border border-indigo-500/20">
                        {rawStatus}
                      </span>
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                        String(rawPriority).toLowerCase().includes('high') || String(rawPriority).toLowerCase().includes('critical')
                          ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                          : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                      )}>
                        {rawPriority}
                      </span>
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-zinc-900 dark:text-white line-clamp-2 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {recTitle}
                  </h4>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {rec.moduleName && (
                      <span className="inline-block text-[10px] font-medium text-zinc-400 bg-zinc-100 dark:bg-zinc-800/60 px-2 py-0.5 rounded-md">
                        {rec.moduleName}
                      </span>
                    )}
                    {renderSlaBadge(rec)}
                  </div>
                  {renderExtraCardFields(rec)}
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  {assignedMember ? (
                    <div className="flex items-center gap-2">
                      <UserAvatarWithPresence
                        memberId={assignedMember.id}
                        avatarUrl={assignedMember.avatarUrl}
                        name={assignedMember.name}
                        status={(assignedMember as any).status || (assignedMember as any).presenceStatus}
                        size="xs"
                      />
                      <span className="truncate max-w-[120px] text-zinc-700 dark:text-zinc-300 font-medium text-[11px]">
                        {assignedMember.name}
                      </span>
                    </div>
                  ) : (
                    <span className="italic text-[11px] text-zinc-400">Unassigned</span>
                  )}

                  <span className="text-[10px] text-zinc-400 font-mono">
                    {rec.createdAt ? new Date(rec.createdAt).toLocaleDateString() : 'Just now'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Render Table View (Default)
  const renderTableView = () => (
    <Table
      key={`queue_table_${activeQueue?.id || queueId || 'queue'}`}
      filterScopeId={activeQueue?.id || queueId || 'queue'}
      enableSavedViews={true}
      scopeType="QUEUE"
      scopeId={activeQueue?.id || queueId || 'queue'}
      tenantId={tenant?.id}
      token={(session as any)?.access_token}
      className="h-full flex-1 w-full"
      data={filteredRecords}
      columns={tableColumns}
      rowClassName={(record) => {
        const res = evaluateFormattingRules(
          activeQueue?.queueConfig?.formattingRules,
          record,
          visibilityContext,
          { targetType: 'row' }
        );
        return res.hasMatch ? res.rowClassName : undefined;
      }}
      rowStyle={(record) => {
        const res = evaluateFormattingRules(
          activeQueue?.queueConfig?.formattingRules,
          record,
          visibilityContext,
          { targetType: 'row' }
        );
        return res.hasMatch && Object.keys(res.customStyle).length > 0 ? res.customStyle : undefined;
      }}
      loading={recordsQueryLoading || platformLoading}
      pageSize={pageSize}
      onPageSizeChange={setPageSize}
      pageSizeOptions={[10, 25, 50, 100]}
      density={effectiveDensity}
      enableSelection={!readOnly}
      selectedRowIds={selection.selectedIds}
      onSelectionChange={(ids) => selection.setSelectedIds(ids)}
      hideInternalBulkBar={true}
      enableFilters={true}
      filterFields={queueFilterFields}
      enableGrouping={true}
      enableChartToggle={true}
      currentUserId={(platformUser as any)?.memberId || (platformUser as any)?.cuid || (platformUser as any)?.id || (session?.user as any)?.id}
      currentUserName={(platformUser as any)?.name || (session?.user as any)?.user_metadata?.full_name || (session?.user as any)?.email}
      assigneeOptions={members}
      statusOptions={['Open', 'In Progress', 'Under Review', 'Completed', 'Closed']}
      title={showHeader ? activeQueue?.name : undefined}
      subtitle={showHeader ? activeQueue?.description : undefined}
      headerActions={
        <div className="flex items-center gap-2">
          <LayoutSwitcherDropdown
            currentLayout={currentListLayout}
            onSelectLayout={(layout) => setActiveLayoutOverride(layout)}
          />
          {!readOnly && targetBulkModule && (
            <button
              type="button"
              onClick={() => setShowBulkPasteModal(true)}
              className="flex items-center gap-1.5 h-8 px-3 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl font-semibold text-xs transition-all shadow-xs cursor-pointer select-none border border-zinc-200 dark:border-zinc-700"
              title="Upload or paste from CSV, Excel or Sheets"
            >
              <LucideIcons.ClipboardPaste size={13} className="text-zinc-400 dark:text-zinc-400" />
              <span>Create multiple</span>
            </button>
          )}
        </div>
      }
      searchable={searchable ?? true}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search queue records..."
      noContainer={noContainer}
      onRowClick={handleOpenRecord}
      onBulkAssign={(_selectedIds, selectedItems, assigneeId, clearSelection) => {
        bulkUpdateMutation.mutate({ records: selectedItems, patchData: { assigneeId } });
        clearSelection();
      }}
      onBulkStatusChange={(_selectedIds, selectedItems, status, clearSelection) => {
        bulkUpdateMutation.mutate({ records: selectedItems, patchData: { status } });
        clearSelection();
      }}
      onBulkMove={(_selectedIds, selectedItems, clearSelection) => {
        setRecordsToMove(selectedItems);
        clearSelection();
      }}
      onBulkStar={async (selectedIds, _selectedItems, star, clearSelection) => {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
        updateCachedRecordsStarred(selectedIds, star);
        clearSelection();
        try {
          await fetch(`${DATA_API_URL}/records/star-batch`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
              'x-tenant-id': tenant?.id || ''
            },
            body: JSON.stringify({ recordIds: selectedIds, star })
          });
          toast.success(`${star ? 'Starred' : 'Unstarred'} ${selectedIds.length} record(s)`);
          queryClient.invalidateQueries({ queryKey: ['records'] });
          queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
        } catch (err: any) {
          updateCachedRecordsStarred(selectedIds, !star);
          toast.error(err.message || 'Failed to update star for records');
          queryClient.invalidateQueries({ queryKey: ['records'] });
          queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
        }
      }}
      onBulkDelete={(_selectedIds, selectedItems, clearSelection) => {
        bulkDeleteMutation.mutate({ records: selectedItems });
        clearSelection();
      }}
      bulkActions={(_selectedIds, selectedItems, clearSelection) => {
        const me = platformUser?.memberId || platformUser?.cuid || platformUser?.id;
        if (!me) return null;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                bulkUpdateMutation.mutate({ records: selectedItems, patchData: { assigneeId: me } });
                clearSelection();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              Assign to me
            </button>
          </div>
        );
      }}
    />
  );

  const isKpiRibbonVisible = propShowKpis ?? (activeQueue?.queueConfig as any)?.showKpis ?? false;
  const [isClaimingNext, setIsClaimingNext] = useState(false);

  const handleClaimNext = async () => {
    if (readOnly || isClaimingNext || !activeQueue) return;
    setIsClaimingNext(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const isPersistedQueue = activeQueue.id && activeQueue.id !== 'temp-preview-queue' && activeQueue.id !== 'custom-queue';
      if (isPersistedQueue && tenant?.id) {
        const res = await fetch(`${API_BASE_URL}/api/queues/${encodeURIComponent(activeQueue.id)}/claim-next`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || 'Could not claim next item');
          return;
        }
        if (!data.claimed) {
          toast.info(data.message || 'No unassigned items available');
          return;
        }
        queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
        queryClient.invalidateQueries({ queryKey: ['records'] });
        toast.success(`Claimed "${data.record?.data?.title || data.record?.id || 'next record'}"`);
        return;
      }

      // Fallback for unsaved preview queues: claim highest priority unassigned item client-side
      const myId = (platformUser as any)?.memberId || (platformUser as any)?.cuid || (platformUser as any)?.id;
      const nextUnassigned = filteredRecords.find(
        (r) => !r.assigneeId && !r.data?.assigneeId && !['completed', 'closed', 'resolved'].includes(String(r.status || '').toLowerCase())
      );
      if (!nextUnassigned || !myId) {
        toast.info('No unassigned items available');
        return;
      }
      updateMutation.mutate({
        recordId: nextUnassigned.id,
        moduleId: nextUnassigned.moduleId,
        assigneeId: myId,
      });
    } catch {
      toast.error('Failed to claim next item');
    } finally {
      setIsClaimingNext(false);
    }
  };

  const unassignedCount = filteredRecords.filter(
    (r) => !r.assigneeId && !r.assignee_id && !r.data?.assigneeId
  ).length;
  const slaBreachedCount = filteredRecords.filter((r) => r._sla?.slaStatus === 'breached').length;
  const slaAtRiskCount = filteredRecords.filter((r) => r._sla?.slaStatus === 'at_risk').length;

  return (
    <div className={cn("w-full h-full flex flex-col min-h-0 relative", className)}>
      {isKpiRibbonVisible && (
        <div className="px-6 pt-4 pb-2 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xs">
              <div className="text-[11px] font-medium text-zinc-500">Queue Total</div>
              <div className="text-xl font-semibold text-zinc-900 dark:text-white mt-0.5">{filteredRecords.length}</div>
            </div>
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xs">
              <div className="text-[11px] font-medium text-zinc-500">Unassigned</div>
              <div className="text-xl font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">{unassignedCount}</div>
            </div>
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xs">
              <div className="text-[11px] font-medium text-zinc-500">High Priority</div>
              <div className="text-xl font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                {filteredRecords.filter(r => {
                  const p = (r.priority || r.data?.priority || '').toLowerCase();
                  return p === 'high' || p === 'urgent' || p === 'critical';
                }).length}
              </div>
            </div>
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xs">
              <div className="text-[11px] font-medium text-zinc-500">SLA Status</div>
              <div className="text-sm font-semibold mt-1 flex items-center gap-2">
                {activeQueue?.queueConfig?.slaMinutes ? (
                  <>
                    <span className="text-rose-600 dark:text-rose-400">{slaBreachedCount} breached</span>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="text-amber-600 dark:text-amber-400">{slaAtRiskCount} at risk</span>
                  </>
                ) : (
                  <span className="text-zinc-400 font-normal">No SLA set</span>
                )}
              </div>
            </div>
            <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-medium text-zinc-500">Quick Action</div>
                <button
                  type="button"
                  disabled={readOnly || isClaimingNext || unassignedCount === 0}
                  onClick={handleClaimNext}
                  className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  <LucideIcons.UserCheck size={12} />
                  <span>{isClaimingNext ? 'Claiming...' : 'Claim Next'}</span>
                </button>
              </div>
            </div>
          </div>
          {Array.isArray((activeQueue?.queueConfig as any)?.headerMetrics) &&
            (activeQueue?.queueConfig as any).headerMetrics.length > 0 && (
              <KpiRibbon
                metrics={(activeQueue?.queueConfig as any).headerMetrics}
                variant="strip"
                className="mt-2.5"
              />
            )}
        </div>
      )}
      {currentListLayout === 'split' ? (
        renderSplitView()
      ) : currentListLayout === 'kanban' ? (
        renderKanbanView()
      ) : currentListLayout === 'cards' ? (
        renderCardsView()
      ) : (
        renderTableView()
      )}

      {/* Floating Bulk Action Bar across all views */}
      {!readOnly && (
        <FloatingBulkActionBar
          selectedIds={selection.selectedIds}
          selectedItems={selection.selectedItems}
          totalCount={filteredRecords.length}
          onClearSelection={selection.clearSelection}
          onSelectAll={selection.selectAll}
          onBulkAssign={(_selectedIds, selectedItems, assigneeId, clearSelection) => {
            bulkUpdateMutation.mutate({ records: selectedItems, patchData: { assigneeId } });
            clearSelection();
          }}
          assigneeOptions={members}
          onBulkStatusChange={(_selectedIds, selectedItems, status, clearSelection) => {
            bulkUpdateMutation.mutate({ records: selectedItems, patchData: { status } });
            clearSelection();
          }}
          statusOptions={['Open', 'In Progress', 'Under Review', 'Completed', 'Closed']}
          onBulkMove={(_selectedIds, selectedItems, clearSelection) => {
            setRecordsToMove(selectedItems);
            clearSelection();
          }}
          onBulkStar={async (selectedIds, _selectedItems, star, clearSelection) => {
            const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
            updateCachedRecordsStarred(selectedIds, star);
            clearSelection();
            try {
              await fetch(`${DATA_API_URL}/records/star-batch`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`,
                  'x-tenant-id': tenant?.id || ''
                },
                body: JSON.stringify({ recordIds: selectedIds, star })
              });
              toast.success(`${star ? 'Starred' : 'Unstarred'} ${selectedIds.length} record(s)`);
              queryClient.invalidateQueries({ queryKey: ['records'] });
              queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
            } catch (err: any) {
              updateCachedRecordsStarred(selectedIds, !star);
              toast.error(err.message || 'Failed to update star for records');
              queryClient.invalidateQueries({ queryKey: ['records'] });
              queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
            }
          }}
          onBulkDelete={(_selectedIds, selectedItems, clearSelection) => {
            bulkDeleteMutation.mutate({ records: selectedItems });
            clearSelection();
          }}
          bulkActions={(_selectedIds, selectedItems, clearSelection) => {
            const me = platformUser?.memberId || platformUser?.cuid || platformUser?.id;
            if (!me) return null;
            return (
              <button
                type="button"
                onClick={() => {
                  bulkUpdateMutation.mutate({ records: selectedItems, patchData: { assigneeId: me } });
                  clearSelection();
                }}
                className="h-8 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer shrink-0"
              >
                Assign to me
              </button>
            );
          }}
        />
      )}

      {/* Slide-over / Modal Detail View */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {modalRecord && (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-3 overflow-hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setModalRecord(null)}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                className="relative w-full h-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col z-10"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="absolute right-4 top-4 z-50">
                  <button
                    type="button"
                    onClick={() => setModalRecord(null)}
                    className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    title="Close detail"
                  >
                    <LucideIcons.X size={16} />
                  </button>
                </div>
                <div className="flex-1 w-full h-full min-h-0 overflow-hidden">
                  <RecordDetailView
                    key="queue_modal_detail_view"
                    isModal={true}
                    recordIdProp={modalRecord.id}
                    moduleIdProp={modalRecord.moduleId}
                    initialRecordProp={modalRecord}
                    detailLayoutTypeOverride={activeQueue?.queueConfig?.detailLayoutType}
                    onClose={() => setModalRecord(null)}
                  />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <AuroraModal
        isOpen={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        className="max-w-md"
      >
        <AuroraModalHeader
          title="Delete Entry?"
          subtitle="Move this record to the Recycling Bin"
          icon={<LucideIcons.AlertCircle size={18} />}
          tone="rose"
          onClose={() => setRecordToDelete(null)}
        />
        <div className="p-6">
          <p className="text-zinc-500 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed">
            Are you sure you want to delete this record? This record will be moved to the Recycling Bin and can be restored at any time.
          </p>
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setRecordToDelete(null)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => recordToDelete && singleDeleteMutation.mutate(recordToDelete)}
            disabled={singleDeleteMutation.isPending}
            className={AURORA_MODAL_DANGER_BTN}
          >
            {singleDeleteMutation.isPending ? 'Moving...' : 'Move to Recycling Bin'}
          </button>
        </AuroraModalFooter>
      </AuroraModal>

      {/* Share Record Modal */}
      <ShareRecordModal
        isOpen={!!recordToShare}
        onClose={() => setRecordToShare(null)}
        record={recordToShare}
        moduleId={recordToShare?.moduleId || activeQueue?.moduleId}
        moduleName={getRecordModuleName(recordToShare)}
      />

      {/* Move Record(s) Modal */}
      <MoveRecordModal
        isOpen={Boolean(recordsToMove && recordsToMove.length > 0)}
        onClose={() => setRecordsToMove(null)}
        sourceRecords={recordsToMove || []}
        sourceModuleId={recordsToMove?.[0]?.moduleId || activeQueue?.moduleId || ''}
        sourceModuleName={getRecordModuleName(recordsToMove?.[0])}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['records'] });
          queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
          setRecordsToMove(null);
        }}
      />

      {/* Bulk Paste from Excel / Sheets Modal */}
      {showBulkPasteModal && targetBulkModule && (
        <BulkPasteRecordModal
          isOpen={showBulkPasteModal}
          onClose={() => setShowBulkPasteModal(false)}
          module={targetBulkModule}
          tenantId={tenant?.id || ''}
          token={(import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token || ''}
          defaultValues={{
            status: 'Open'
          }}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['records'] });
            queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
          }}
        />
      )}
    </div>
  );
};
