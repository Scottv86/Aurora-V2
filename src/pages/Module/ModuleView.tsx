import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { RecordDetailView } from '../Record/RecordDetailView';
import { createPortal } from 'react-dom';
import { Table } from '../../components/UI/Table';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../../components/UI/AuroraModal';
import { PageLoader } from '../../components/UI/PageLoader';
import { Breadcrumbs } from '../../components/Navigation/Breadcrumbs';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  motion, 
  AnimatePresence
} from 'motion/react';
import { 
  Plus, 
  Trash2,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Share2,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  Layout,
  ClipboardPaste,
  ChevronDown
} from 'lucide-react';
import { 
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  AreaChart, Area
} from 'recharts';
import L from 'leaflet';
import * as LucideIcons from 'lucide-react';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { DATA_API_URL, API_BASE_URL } from '../../config';
import { FieldInput } from '../../components/FieldInput';
import { builderCache } from '../../utils/builderCache';
import { generateAISummary, evaluateCalculations } from '../../services/aiService';
import { fetchModule, fetchRecords } from '../../services/dataService';
import { cn, isFieldVisible, flattenFields, getFieldValue, checkCondition, evaluateExpression, evaluateFormula, slugify, evaluateFormattingRules } from '../../lib/utils';
import { validateRecordRules, fetchExternalValidationRulesets, mergeValidationRulesForModule, evaluateVisualCondition, resolveDotPathValue } from '../../lib/validationEngine';
import { getSystemMetaFields, resolveFormInitialValues } from '../../lib/formFieldUtils';
import { Module, ModuleField } from '../../types/platform';
import { ModulePreviewConfig } from '../../types/preview';
import { calculateDefaultValue } from '../../services/fieldService';
import { CollapsibleFieldGroup } from '../../components/UI/CollapsibleFieldGroup';
import { RepeatableGroupBlock } from '../../components/Platform/RepeatableGroupBlock';
import { GlobalMetricEmbed } from '../../components/UI/GlobalMetricEmbed';
import { KpiRibbon } from '../../components/UI/KpiRibbon';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { UserAvatarWithPresence } from '../../components/Common/UserPresenceBadge';
import { PartyEntityBadge } from '../../components/Common/PartyProfileHoverCard';
import { useModalStack } from '../../context/ModalStackContext';
import { ShareRecordModal } from '../../components/Platform/ShareRecordModal';
import { MoveRecordModal } from '../../components/Platform/MoveRecordModal';
import { BulkPasteRecordModal } from '../../components/Platform/BulkPasteRecordModal';
import { FloatingBulkActionBar } from '../../components/UI/FloatingBulkActionBar';
import { useRecordSelection } from '../../hooks/useRecordSelection';
import { RecordActivityDrawer } from '../../components/Platform/RecordActivityDrawer';
import { TransitionRequirementsModal } from '../../components/Platform/TransitionRequirementsModal';
import { resolveRecordNextStep, checkMissingRequiredFields, resolveRecordSlaStatus, buildPipelineSteps } from '../../lib/workflowProcessUtils';
import { isFieldHiddenBySecurity, isFieldMaskedBySecurity, formatMaskedFieldValue } from '../../utils/fieldSecurity';
import { useCapabilities } from '../../hooks/useCapabilities';
import { useRecordListPresence } from '../../hooks/useRecordListPresence';
import { RecordListPresence } from '../../components/Record/RecordListPresence';
import { getSharedSocket } from '../../lib/socketClient';
import { AuroraSpinner } from '../../components/UI/Primitives';

const InlineAssigneeCell = ({
  record,
  members = [],
  platformUser,
  updateMutation,
  inlineEditEnabled
}: {
  record: any;
  members?: any[];
  platformUser: any;
  updateMutation: any;
  inlineEditEnabled: boolean;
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
      
      // Page has a sticky header (Navbar = 64px, Breadcrumbs = 40px) which totals 104px.
      // We set a safety limit of 110px to avoid overlapping with headers.
      const headerHeight = 110;
      const spaceBelow = window.innerHeight - rect.bottom - 16; // 16px safety margin at bottom
      const spaceAbove = rect.top - headerHeight;
      const dropdownHeight = 240; // max dropdown height (max-h-60)
      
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
        width: Math.max(rect.width, 224), // w-56 is 224px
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
  const resolvedUser = members?.find((m: any) => m.id === val);

  if (!inlineEditEnabled) {
    if (resolvedUser) {
      return (
        <div className="flex items-center gap-2 min-w-0">
          <UserAvatarWithPresence
            avatarUrl={resolvedUser.avatarUrl}
            name={resolvedUser.name}
            status={(resolvedUser as any).status || (resolvedUser as any).presenceStatus}
            size="xs"
            showPresence={false}
          />
          <span className="font-normal text-zinc-700 dark:text-zinc-200 truncate">
            {resolvedUser.name}
          </span>
        </div>
      );
    }
    return <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>;
  }

  const handleUpdate = (newId: string | null) => {
    updateMutation.mutate({
      recordId: record.id,
      data: { assigneeId: newId }
    });
  };

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        ref={buttonRef}
        onClick={(e) => {
          e.stopPropagation();
          setShowMenu(!showMenu);
        }}
        className={cn(
          "flex items-center gap-2 px-2 py-1 rounded-xl transition-all border text-left group",
          showMenu 
            ? "bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500/50 text-indigo-900 dark:text-indigo-100" 
            : "bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-900/50 dark:hover:bg-zinc-800 border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700 text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
        )}
      >
        {resolvedUser ? (
          <>
            <UserAvatarWithPresence
              avatarUrl={resolvedUser.avatarUrl}
              name={resolvedUser.name}
              status={(resolvedUser as any).status || (resolvedUser as any).presenceStatus}
              size="xs"
              showPresence={false}
            />
            <span className="text-xs font-medium truncate max-w-[140px]">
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

      {createPortal(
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
                  onClick={() => {
                    const me = members.find(m => m.id === platformUser?.memberId || m.id === platformUser?.cuid);
                    if (me) handleUpdate(me.id);
                    setShowMenu(false);
                  }}
                  className="w-full text-left px-2 py-1 rounded-lg text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors flex items-center gap-2"
                >
                  <LucideIcons.UserCheck size={10} />
                  <span>Assign to me</span>
                </button>
                <button
                  onClick={() => {
                    handleUpdate(null);
                    setShowMenu(false);
                  }}
                  className="w-full text-left px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center gap-2"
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
                    <X size={11} />
                  </button>
                )}
              </div>

              {/* Members List */}
              <div className="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-36 scrollbar-thin">
                {(members || [])
                  .filter(m => !m.isSynthetic && m.name.toLowerCase().includes(search.toLowerCase()))
                  .map(member => {
                    const isSelected = val === member.id;
                    return (
                      <button
                        key={member.id}
                        onClick={() => {
                          handleUpdate(member.id);
                          setShowMenu(false);
                        }}
                        className={cn(
                          "w-full text-left px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50",
                          isSelected ? "bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 font-semibold" : "text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UserAvatarWithPresence
                            avatarUrl={member.avatarUrl}
                            name={member.name}
                            status={(member as any).status || (member as any).presenceStatus}
                            size="xs"
                          />
                          <span className="truncate">{member.name}</span>
                        </div>
                        {isSelected && <LucideIcons.Check size={10} className="text-indigo-500 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                {(members || []).filter(m => !m.isSynthetic && m.name.toLowerCase().includes(search.toLowerCase())).length === 0 && (
                  <p className="text-[9px] text-zinc-400 text-center py-2 italic font-medium">No members found</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

const InlineParticipantCell = ({
  record,
  members = [],
  platformUser,
  updateMutation,
  inlineEditEnabled
}: {
  record: any;
  members?: any[];
  platformUser?: any;
  updateMutation: any;
  inlineEditEnabled: boolean;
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

  const participantIds: string[] = Array.isArray(record.participantIds) ? record.participantIds : [];
  const selectedMembers = members.filter(m => participantIds.includes(m.id));

  if (!inlineEditEnabled) {
    if (selectedMembers.length > 0) {
      return (
        <div className="flex items-center -space-x-1 overflow-hidden">
          {selectedMembers.slice(0, 3).map(m => (
            <UserAvatarWithPresence
              key={m.id}
              avatarUrl={m.avatarUrl}
              name={m.name}
              status={(m as any).status || (m as any).presenceStatus}
              size="xs"
            />
          ))}
          {selectedMembers.length > 3 && (
            <span className="text-[9px] font-bold text-zinc-500 pl-1">+{selectedMembers.length - 3}</span>
          )}
        </div>
      );
    }
    return <span className="text-zinc-400 dark:text-zinc-600">-</span>;
  }

  const handleToggle = (memberId: string) => {
    const exists = participantIds.includes(memberId);
    const newIds = exists ? participantIds.filter(id => id !== memberId) : [...participantIds, memberId];
    updateMutation.mutate({
      recordId: record.id,
      data: { participantIds: newIds }
    });
  };

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        ref={buttonRef}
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
        {selectedMembers.length > 0 ? (
          <div className="flex items-center -space-x-1 overflow-hidden">
            {selectedMembers.slice(0, 3).map(m => (
              <UserAvatarWithPresence
                key={m.id}
                avatarUrl={m.avatarUrl}
                name={m.name}
                status={(m as any).status || (m as any).presenceStatus}
                size="xs"
              />
            ))}
          </div>
        ) : (
          <div className="w-5 h-5 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-zinc-400 group-hover:text-indigo-500 group-hover:border-indigo-500 transition-colors">
            <LucideIcons.Users size={10} />
          </div>
        )}
        <span className="text-[11px] font-bold">
          {selectedMembers.length > 0 ? `${selectedMembers.length}` : 'Add'}
        </span>
        <LucideIcons.ChevronDown size={12} className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors shrink-0" />
      </button>

      {createPortal(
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
              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/20 flex flex-col gap-0.5">
                <button
                  onClick={() => {
                    const me = members.find(m => m.id === platformUser?.memberId || m.id === platformUser?.cuid);
                    if (me) handleToggle(me.id);
                  }}
                  className="w-full text-left px-2 py-1 rounded-lg text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors flex items-center gap-1.5"
                >
                  <LucideIcons.UserPlus size={10} />
                  <span>Toggle myself</span>
                </button>
              </div>

              <div className="p-1 border-b border-zinc-100 dark:border-zinc-800 relative">
                <LucideIcons.Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={10} />
                <input
                  type="text"
                  placeholder="Search members..."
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
                    <X size={11} />
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-36 scrollbar-thin">
                {(members || [])
                  .filter(m => !m.isSynthetic && m.name.toLowerCase().includes(search.toLowerCase()))
                  .map(member => {
                    const isSelected = participantIds.includes(member.id);
                    return (
                      <button
                        key={member.id}
                        onClick={() => handleToggle(member.id)}
                        className={cn(
                          "w-full text-left px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/50",
                          isSelected ? "bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 font-semibold" : "text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UserAvatarWithPresence
                            avatarUrl={member.avatarUrl}
                            name={member.name}
                            status={(member as any).status || (member as any).presenceStatus}
                            size="xs"
                          />
                          <span className="truncate">{member.name}</span>
                        </div>
                        {isSelected && <LucideIcons.Check size={10} className="text-indigo-500 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

interface RecordActionsCellProps {
  record: any;
  onView?: () => void;
  onViewActivity?: () => void;
  onShare: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove?: () => void;
  onToggleStar?: () => void;
  isStarred?: boolean;
  onCopyKey: () => void;
  onCopyLink: () => void;
  onQuickStatus?: (status: string) => void;
  onQuickAssign?: (assigneeId: string) => void;
  statusOptions?: (string | { label: string; value: string; color?: string })[];
  members?: any[];
  currentUserId?: string;
}

const RecordActionsCell: React.FC<RecordActionsCellProps> = ({
  record,
  onView,
  onViewActivity,
  onShare,
  onDelete,
  onDuplicate,
  onMove,
  onToggleStar,
  isStarred = false,
  onCopyKey,
  onCopyLink,
  onQuickStatus,
  onQuickAssign,
  statusOptions = [],
  members: _members = [],
  currentUserId
}) => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUpward: boolean } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (buttonRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      setShowMoreMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showMoreMenu]);

  useEffect(() => {
    if (!showMoreMenu || !buttonRef.current) return;
    const updateCoords = () => {
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      const menuHeight = 240;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 70;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;

      setCoords({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left: Math.max(12, rect.right - 208),
        openUpward: openUp
      });
    };
    updateCoords();
    window.addEventListener('scroll', updateCoords, true);
    window.addEventListener('resize', updateCoords);
    return () => {
      window.removeEventListener('scroll', updateCoords, true);
      window.removeEventListener('resize', updateCoords);
    };
  }, [showMoreMenu]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyKey();
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1500);
  };

  const isAssignedToCurrent = currentUserId && (record.assigneeId === currentUserId);

  const isActionPillActive = showMoreMenu || copiedKey;

  return (
    <div className="relative flex items-center justify-end h-6 select-none" onClick={(e) => e.stopPropagation()}>
      {/* Resting state: clean minimal indicator (star if starred + subtle overflow trigger) */}
      <div
        className={cn(
          "flex items-center justify-end gap-1 transition-opacity duration-100",
          isActionPillActive ? "opacity-0 pointer-events-none" : "opacity-100 group-hover:opacity-0 group-focus-within:opacity-0"
        )}
      >
        {onToggleStar && isStarred && (
          <LucideIcons.Star size={13} className="fill-amber-400 text-amber-400 shrink-0" />
        )}
        <span className="p-1 text-zinc-400/70 dark:text-zinc-500 flex items-center justify-center">
          <LucideIcons.MoreHorizontal size={14} />
        </span>
      </div>

      {/* Hover / Active state: floating Google Drive / Linear-style action pill */}
      <div
        className={cn(
          "absolute right-0 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-700/80 shadow-sm transition-all duration-100",
          isActionPillActive
            ? "opacity-100 pointer-events-auto scale-100"
            : "opacity-0 pointer-events-none scale-95 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:scale-100"
        )}
      >
        {/* 1. Quick View / Edit details */}
        {onView && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onView();
            }}
            className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-md transition-colors cursor-pointer"
            title="View details"
          >
            <LucideIcons.Eye size={13} />
          </button>
        )}

        {/* 2. Quick Copy Key */}
        <button
          type="button"
          onClick={handleCopy}
          className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-md transition-colors cursor-pointer"
          title={copiedKey ? "Copied!" : `Copy Key (${record._record_key || record.id})`}
        >
          {copiedKey ? (
            <LucideIcons.Check size={13} className="text-emerald-500 animate-in zoom-in-50 duration-150" />
          ) : (
            <LucideIcons.Copy size={13} />
          )}
        </button>

        {/* 3. Quick Star */}
        {onToggleStar && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStar();
            }}
            className={cn(
              "p-1 rounded-md transition-colors cursor-pointer",
              isStarred
                ? "text-amber-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                : "text-zinc-500 dark:text-zinc-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30"
            )}
            title={isStarred ? "Unstar Record" : "Star Record"}
          >
            <LucideIcons.Star size={13} className={cn(isStarred && "fill-amber-400 text-amber-400")} />
          </button>
        )}

        {/* 4. More Actions Menu Button */}
        <button
          ref={buttonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowMoreMenu(!showMoreMenu);
          }}
          className={cn(
            "p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer",
            showMoreMenu && "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white"
          )}
          title="More Actions"
        >
          <LucideIcons.MoreHorizontal size={14} />
        </button>
      </div>

      {/* 5. More Actions Portal Menu */}
      {showMoreMenu && coords && createPortal(
        <div 
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: coords.openUpward ? undefined : coords.top,
            bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
            left: coords.left,
            zIndex: 99999
          }}
          className="w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-1.5 text-xs text-zinc-700 dark:text-zinc-200 animate-in fade-in zoom-in-95 duration-100 backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header info */}
          <div className="px-2.5 py-1.5 mb-1 border-b border-zinc-100 dark:border-zinc-800 text-[10px] uppercase font-bold tracking-wider text-zinc-400">
            {record._record_key || 'Record Actions'}
          </div>

          {/* Share Record in Menu */}
          <button
            type="button"
            onClick={() => {
              setShowMoreMenu(false);
              onShare();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
          >
            <LucideIcons.Share2 size={13} className="text-zinc-400" />
            <span>Share Record</span>
          </button>

          {/* Activity Feed in Menu */}
          {onViewActivity && (
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                onViewActivity();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <LucideIcons.History size={13} className="text-indigo-500" />
              <span>View Activity Feed</span>
            </button>
          )}

          {/* Star / Unstar in menu */}
          {onToggleStar && (
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                onToggleStar();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <LucideIcons.Star size={13} className={cn(isStarred ? "fill-amber-400 text-amber-400" : "text-zinc-400")} />
              <span>{isStarred ? "Unstar Record" : "Star Record"}</span>
            </button>
          )}

          {/* Duplicate Record */}
          <button
            type="button"
            onClick={() => {
              setShowMoreMenu(false);
              onDuplicate();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
          >
            <LucideIcons.CopyPlus size={13} className="text-zinc-400" />
            <span>Duplicate Record</span>
          </button>

          {/* Move to Another Module */}
          {onMove && (
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                onMove();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
            >
              <LucideIcons.FolderInput size={13} className="text-zinc-400" />
              <span>Move to Another Module</span>
            </button>
          )}

          {/* Copy Link */}
          <button
            type="button"
            onClick={() => {
              setShowMoreMenu(false);
              onCopyLink();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
          >
            <LucideIcons.Link2 size={13} className="text-zinc-400" />
            <span>Copy Record Link</span>
          </button>

          {/* Assign to Me */}
          {currentUserId && !isAssignedToCurrent && onQuickAssign && (
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                onQuickAssign(currentUserId);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
            >
              <LucideIcons.UserCheck size={13} className="text-indigo-400" />
              <span>Assign to Me</span>
            </button>
          )}

          {/* Quick Status Submenu */}
          {onQuickStatus && statusOptions && statusOptions.length > 0 && (
            <div className="my-1 pt-1 border-t border-zinc-100 dark:border-zinc-800">
              <div className="px-2.5 py-1 text-[9px] uppercase font-semibold tracking-wider text-zinc-400">
                Change Status
              </div>
              <div className="flex flex-wrap gap-1 px-1.5 py-1">
                {statusOptions.slice(0, 4).map((opt: any, idx: number) => {
                  const optVal = typeof opt === 'string' ? opt : opt.value || opt.label;
                  const isCurrent = (record.status || '').toLowerCase() === optVal.toLowerCase();
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        onQuickStatus(optVal);
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors",
                        isCurrent 
                          ? "bg-indigo-600 text-white font-semibold"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                      )}
                    >
                      {typeof opt === 'string' ? opt : opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

          {/* Delete Record */}
          <button
            type="button"
            onClick={() => {
              setShowMoreMenu(false);
              onDelete();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
          >
            <LucideIcons.Trash2 size={13} />
            <span>Move to Recycling Bin</span>
          </button>
        </div>,
        document.body
      )}
    </div>
  );
};

const doesModuleMatchId = (mod: any, targetId?: string | null): boolean => {
  if (!mod || !targetId) return false;
  return (
    mod.id === targetId ||
    slugify(mod.name || '') === targetId ||
    mod.name?.toLowerCase() === targetId.toLowerCase()
  );
};

const getValidatedCachedRecords = (cacheKey: string, expectedModuleId?: string | null): Record<string, any>[] => {
  const cached = builderCache.get<Record<string, any>[]>(cacheKey);
  if (!Array.isArray(cached) || cached.length === 0) return [];
  if (expectedModuleId) {
    const hasMismatchedRecord = cached.some((r) => r?.moduleId && r.moduleId !== expectedModuleId);
    if (hasMismatchedRecord) {
      builderCache.invalidate(cacheKey);
      return [];
    }
  }
  return cached;
};

export const ModuleView = (props: { previewConfig?: ModulePreviewConfig } = {}) => {
  const { moduleId: moduleIdRaw } = useParams();
  const instanceKey = props.previewConfig?.enabled
    ? `preview:${props.previewConfig.moduleOverride?.id || 'default'}`
    : `route:${moduleIdRaw || 'default'}`;

  return <ModuleViewContent key={instanceKey} {...props} />;
};

const ModuleViewContent = ({ previewConfig }: { previewConfig?: ModulePreviewConfig } = {}) => {
  const isPreview = Boolean(previewConfig?.enabled);
  const { moduleId: moduleIdRaw } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queueIdRaw = searchParams.get('queueId');
  const [selectedSplitRecordId, setSelectedSplitRecordId] = useState<string | null>(() => searchParams.get('recordId') || null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [splitStatusFilter, setSplitStatusFilter] = useState<string>('all');
  const [splitAssigneeFilter, setSplitAssigneeFilter] = useState<string>('all');
  const [splitSortBy, setSplitSortBy] = useState<'created' | 'updated' | 'title' | 'key'>('created');
  const { session, user } = useAuth();
  const { tenant, isLoading: platformLoading, modules, members, user: platformUser, menuConfig, isDeveloper } = usePlatform();
  const { canModule } = useCapabilities();
  const [externalRulesets, setExternalRulesets] = useState<any[]>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    fetchExternalValidationRulesets(API_BASE_URL, tenant.id, session?.access_token).then(setExternalRulesets);
  }, [tenant?.id, session?.access_token]);

  const isTenantAdmin = !isPreview && (isDeveloper || 
    platformUser?.role === 'TENANT_ADMIN' || 
    platformUser?.role?.toLowerCase() === 'tenant admin' || 
    platformUser?.role?.toLowerCase() === 'admin' || 
    platformUser?.isSuperAdmin === true || 
    platformUser?.licenceType === 'Developer');

  const effectiveSecurityUser = useMemo(() => {
    if (isPreview && previewConfig?.simulatedUser) {
      return previewConfig.simulatedUser;
    }
    if (isPreview && previewConfig?.simulatedRole) {
      const role = previewConfig.simulatedRole;
      return {
        ...(platformUser || user || {}),
        role,
        roleId: role,
        isSuperAdmin: role === 'admin',
        permissionGroupIds: [role]
      };
    }
    return platformUser || user;
  }, [isPreview, previewConfig?.simulatedUser, previewConfig?.simulatedRole, platformUser, user]);

  const moduleId = useMemo(() => {
    if (isPreview && previewConfig?.moduleOverride?.id) {
      return previewConfig.moduleOverride.id;
    }
    if (!moduleIdRaw || !modules) return moduleIdRaw || '';
    const matchedMod = modules.find(
      (m: any) => m.type !== 'PAGE' && (slugify(m.name) === moduleIdRaw || m.name.toLowerCase() === moduleIdRaw.toLowerCase())
    );
    return matchedMod ? matchedMod.id : moduleIdRaw;
  }, [isPreview, previewConfig?.moduleOverride?.id, moduleIdRaw, modules]);
  
  const activeQueue = useMemo(() => {
    if (!menuConfig?.sections || !queueIdRaw) return null;

    const findItem = (items: any[]): any => {
      for (const item of items) {
        if (item.id === queueIdRaw || slugify(item.label) === queueIdRaw || item.label.toLowerCase() === queueIdRaw.toLowerCase()) return item;
        if (item.children) {
          const found = findItem(item.children);
          if (found) return found;
        }
      }
      return null;
    };

    for (const section of menuConfig.sections) {
      const found = findItem(section.items || []);
      if (found) return found;
    }
    return null;
  }, [menuConfig, queueIdRaw]);

  const queueId = useMemo(() => {
    return activeQueue ? activeQueue.id : queueIdRaw;
  }, [activeQueue, queueIdRaw]);

  const activeTenantMember = useMemo(() => {
    return (members || []).find((m: any) => {
      const authId = (platformUser as any)?.id || (session?.user as any)?.id;
      const authEmail = (platformUser as any)?.email || (session?.user as any)?.email;
      return (
        (authId && (m.id === authId || m.userId === authId || m.cuid === authId || m.memberId === authId)) ||
        (authEmail && m.email?.toLowerCase() === authEmail?.toLowerCase())
      );
    });
  }, [members, platformUser, session]);

  const resolvedCurrentUserId = useMemo(() => {
    if (isPreview && previewConfig?.simulatedUser?.id) {
      return previewConfig.simulatedUser.id;
    }
    return activeTenantMember?.id || (platformUser as any)?.id || (session?.user as any)?.id;
  }, [isPreview, previewConfig?.simulatedUser?.id, activeTenantMember, platformUser, session]);

  const resolvedCurrentUserName = useMemo(() => {
    if (isPreview && previewConfig?.simulatedUser?.name) {
      return previewConfig.simulatedUser.name;
    }
    return activeTenantMember?.name || (platformUser as any)?.name || (session?.user as any)?.user_metadata?.full_name || (session?.user as any)?.email;
  }, [isPreview, previewConfig?.simulatedUser?.name, activeTenantMember, platformUser, session]);

  useModalStack();

  const resolvedTenantId = tenant?.id || platformUser?.tenantId || (user as any)?.tenantId;
  const { getRecordCollaborators } = useRecordListPresence({
    tenantId: resolvedTenantId,
    currentUserId: resolvedCurrentUserId,
    enabled: Boolean(resolvedTenantId) && !isPreview,
  });
  const matchedModuleInitial = useMemo(() => {
    if (isPreview && previewConfig?.moduleOverride) return previewConfig.moduleOverride;
    if (!moduleId || !modules) return null;
    return modules.find(
      (m: any) => m.type !== 'PAGE' && (m.id === moduleId || slugify(m.name) === moduleId || m.name?.toLowerCase() === moduleId.toLowerCase())
    ) || null;
  }, [isPreview, previewConfig?.moduleOverride, moduleId, modules]);

  const recordsCacheKey = `records_${tenant?.id || 'default'}_${moduleId || 'none'}`;
  const [moduleData, setModuleData] = useState<Module | null>(() => matchedModuleInitial);
  const [records, setRecords] = useState<Record<string, any>[]>(() =>
    isPreview ? (previewConfig?.records || []) : getValidatedCachedRecords(recordsCacheKey, moduleId)
  );
  const [showNewEntryModal, setShowNewEntryModal] = useState(false);
  const [showBulkPasteModal, setShowBulkPasteModal] = useState(false);
  const [showCreateDropdown, setShowCreateDropdown] = useState(false);
  const createDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showCreateDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (createDropdownRef.current && !createDropdownRef.current.contains(e.target as Node)) {
        setShowCreateDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showCreateDropdown]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [newEntryData, setNewEntryData] = useState<Record<string, any>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<string | null>(null);
  const [recordToShare, setRecordToShare] = useState<any | null>(null);
  const [activityRecord, setActivityRecord] = useState<any | null>(null);
  const [recordsToMove, setRecordsToMove] = useState<any[] | null>(null);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [syncedSearchQuery, setSyncedSearchQuery] = useState('');
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      setPage(1);
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [userPageSize, setUserPageSize] = useState<number | null>(null);
  const defaultPageSize = (moduleData as any)?.interfaceSettings?.master?.pagination?.pageSize || 25;
  const pageSize = userPageSize || defaultPageSize;
  const setPageSize = (size: number) => {
    setUserPageSize(size);
    setPage(1);
  };
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [totalRecords, setTotalRecords] = useState(0);

  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [activeQuickAction, setActiveQuickAction] = useState<any | null>(null);
  const [showQuickActionModal, setShowQuickActionModal] = useState(false);
  const [actionFormData, setActionFormData] = useState<Record<string, any>>({});
  const [actionFormErrors, setActionFormErrors] = useState<Record<string, string>>({});
  const [actionForm, setActionForm] = useState<any | null>(null);
  const [actionStepId, setActionStepId] = useState<string | null>(null);
  const [selectedCreateFormId, setSelectedCreateFormId] = useState<string | null>(null);

  const workspaceCreateForms = useMemo(() => {
    const forms = (moduleData as any)?.forms || [];
    const matched = forms.filter((f: any) => f.usage === 'workspace_create');
    if (matched.length > 0) return matched;
    if (forms.length === 1 && (!forms[0].usage || forms[0].usage === 'undefined' || forms[0].usage === 'workspace_create')) {
      return [forms[0]];
    }
    return [];
  }, [moduleData]);

  const createForm = useMemo(() => {
    if (selectedCreateFormId) {
      const foundById = workspaceCreateForms.find((f: any) => f.id === selectedCreateFormId);
      if (foundById) return foundById;
    }
    return workspaceCreateForms[0] || null;
  }, [workspaceCreateForms, selectedCreateFormId]);

  const visibilityContext = useMemo(() => {
    return {
      user: platformUser || user,
      tenant,
      session
    };
  }, [platformUser, user, tenant, session]);

  const visibleTabs = useMemo(() => {
    if (!moduleData?.tabs) return [];
    return moduleData.tabs.filter(tab => isFieldVisible(tab, newEntryData, visibilityContext));
  }, [moduleData?.tabs, newEntryData, visibilityContext]);

  useEffect(() => {
    if (visibleTabs.length > 0 && (!activeTabId || !visibleTabs.find(t => t.id === activeTabId))) {
      setActiveTabId(visibleTabs[0].id);
    }
  }, [visibleTabs, activeTabId]);

  const Icon = useMemo(() => {
    if (!moduleData) return LucideIcons.Layers;
    const iconSource = (moduleData as any).iconName || (moduleData as any).icon;
    
    if (typeof iconSource === 'string' && iconSource.trim() !== '') {
      return (LucideIcons as any)[iconSource] || LucideIcons.Layers;
    }
    
    if (typeof iconSource === 'function' || (typeof iconSource === 'object' && iconSource !== null && (iconSource as any).$$typeof)) {
      return iconSource;
    }
    
    return LucideIcons.Layers;
  }, [moduleData]);

  const allFields = useMemo(() => {
    const topContainers = (moduleData?.layout || []).filter((item: any) =>
      ['repeatableGroup', 'fieldGroup', 'group', 'card', 'accordion'].includes(item?.type)
    );
    const raw = flattenFields(moduleData?.layout || []) as ModuleField[];
    const meta = getSystemMetaFields(moduleData?.workflow || (moduleData?.workflows && moduleData.workflows[0]));
    const formCustomFields: ModuleField[] = ((moduleData as any)?.forms || []).flatMap(
      (f: any) => (Array.isArray(f.customFields) ? f.customFields : Array.isArray(f.schema?.customFields) ? f.schema.customFields : [])
    );
    const map = new Map<string, any>();
    [...topContainers, ...raw, ...meta, ...formCustomFields].forEach((f: any) => {
      if (f && f.id && !map.has(f.id)) {
        map.set(f.id, f);
      }
    });
    return Array.from(map.values()).filter((f: any) => !isFieldHiddenBySecurity(f.id, moduleData, effectiveSecurityUser));
  }, [moduleData, platformUser, user]);

  const activeWorkflow = useMemo(() => {
    return moduleData?.workflow || (moduleData?.workflows && moduleData.workflows[0]) || null;
  }, [moduleData]);

  const moduleStatusOptions = useMemo(() => {
    // 1. If module has an active workflow, extract stages in DAG pipeline order
    if (activeWorkflow && activeWorkflow.nodes && activeWorkflow.nodes.length > 0) {
      const { stages } = buildPipelineSteps(activeWorkflow, new Set(), new Set(), false);
      if (stages && stages.length > 0) {
        return stages.map(s => s.name);
      }
      const stageNodes = activeWorkflow.nodes.filter((n: any) => 
        n.type === 'STATUS' || n.type === 'START' || n.type === 'END' || n.isStage
      );
      if (stageNodes.length > 0) {
        return stageNodes.map((n: any) => n.name);
      }
    }

    // 2. Check if module has a status field (by id or name, but NOT generic select field!)
    const statusField = (allFields || []).find((f: any) => 
      f.id === 'status' || f.name?.toLowerCase() === 'status' || f.label?.toLowerCase() === 'status'
    );
    if (statusField?.options && Array.isArray(statusField.options) && statusField.options.length > 0) {
      return statusField.options.map((opt: any) => typeof opt === 'string' ? opt : (opt.label || opt.value || opt.name));
    }

    // 3. Fallback: extract distinct statuses from existing records
    const existingStatuses = new Set<string>();
    (records || []).forEach((r: any) => {
      const s = r.status || (r.data && r.data.status);
      if (s && typeof s === 'string' && s.trim()) {
        existingStatuses.add(s.trim());
      }
    });
    if (existingStatuses.size > 0) {
      return Array.from(existingStatuses);
    }

    // 4. Default fallback
    return ['Draft', 'In Progress', 'Under Review', 'Completed', 'Archived'];
  }, [activeWorkflow, allFields, records]);

  const displayFields = useMemo(() => {
    return allFields.filter((f: ModuleField) => 
      !['heading', 'divider', 'spacer', 'alert', 'fieldGroup', 'repeatableGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline'].includes(f.type)
    );
  }, [allFields]);

  const fieldToGroupMap = useMemo(() => {
    const map: Record<string, string> = {};
    const containerTypes = ['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested', 'stepper', 'timeline'];
    
    const processFields = (fields: any[], parentId?: string) => {
      fields.forEach((f: any) => {
        if (parentId) {
          map[f.id] = parentId;
        }
        if (containerTypes.includes(f.type) && f.fields) {
          processFields(f.fields, f.id);
        }
      });
    };
    
    processFields(moduleData?.layout || []);
    return map;
  }, [moduleData]);

  const queryClient = useQueryClient();
  const { data: moduleResult, isLoading: moduleQueryLoading, error: moduleError } = useQuery({
    queryKey: ['module', tenant?.id, moduleId],
    queryFn: async () => {
      if (!tenant?.id || !moduleId) return null;
      const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
      return fetchModule(moduleId, tenant.id, token, modules);
    },
    enabled: !isPreview && !!tenant?.id && !!moduleId && !platformLoading && (!!session?.access_token || !!(import.meta as any).env.VITE_DEV_TOKEN)
  });

  const recordsQueryEnabled = !isPreview && !!tenant?.id && !!moduleId && !platformLoading && (!!session?.access_token || !!(import.meta as any).env.VITE_DEV_TOKEN);

  const {
    data: recordsResult,
    isLoading: recordsQueryLoading,
    isFetching: recordsQueryFetching,
    isPlaceholderData: recordsIsPlaceholderData
  } = useQuery({
    queryKey: ['records', tenant?.id, moduleId, queueId ? 'all' : page, queueId ? 2000 : pageSize, queueId ? '' : debouncedSearchQuery],
    queryFn: async () => {
      if (!tenant?.id || !moduleId) return null;
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      return fetchRecords(
        moduleId,
        tenant.id,
        token,
        queueId ? 1 : page,
        queueId ? 2000 : pageSize,
        queueId ? undefined : { search: debouncedSearchQuery }
      );
    },
    enabled: recordsQueryEnabled,
    placeholderData: (previousData, previousQuery) => {
      // Only keep previous page data when paginating within the SAME module.
      // Never carry previous module's records into a newly navigated module.
      if (previousQuery?.queryKey?.[2] === moduleId) {
        return previousData;
      }
      return undefined;
    }
  });

  useEffect(() => {
    if (!isPreview || !previewConfig) return;
    setModuleData(previewConfig.moduleOverride);
    if (previewConfig.designMode) {
      setActiveLayoutOverride(null);
    }
  }, [isPreview, previewConfig?.moduleOverride, previewConfig?.designMode]);

  useEffect(() => {
    if (!isPreview || !previewConfig) return;
    setRecords(previewConfig.records || []);
    setTotalRecords((previewConfig.records || []).length);
  }, [isPreview, previewConfig?.records]);

  const initialFormOpenedRef = useRef(false);
  useEffect(() => {
    if (!isPreview || !previewConfig?.initialCreateFormId || initialFormOpenedRef.current) return;
    initialFormOpenedRef.current = true;
    const modForms = (previewConfig.moduleOverride as any)?.forms || [];
    const targetForm = modForms.find((f: any) => f.id === previewConfig.initialCreateFormId);
    if (targetForm) {
      setSelectedCreateFormId(targetForm.id);
    }
    setShowNewEntryModal(true);
  }, [isPreview, previewConfig?.initialCreateFormId, previewConfig?.moduleOverride]);

  // Fast switch when moduleId changes
  useEffect(() => {
    if (isPreview) return;
    const nextMod = (modules || []).find(
      (m: any) => m.type !== 'PAGE' && doesModuleMatchId(m, moduleId)
    );
    setModuleData(nextMod || null);
    const cached = getValidatedCachedRecords(recordsCacheKey, moduleId);
    setRecords(cached);
    setTotalRecords(cached.length);
    setPage(1);
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setSyncedSearchQuery('');
  }, [isPreview, moduleId, modules, recordsCacheKey]);

  useEffect(() => {
    if (isPreview || !moduleResult) return;
    if (doesModuleMatchId(moduleResult, moduleId)) {
      setModuleData(moduleResult);
    }
  }, [isPreview, moduleResult, moduleId]);

  useEffect(() => {
    if (isPreview || !recordsResult || recordsIsPlaceholderData) return;
    const recs = recordsResult.records || [];
    setRecords(prev => {
      if (!prev || prev.length === 0) return recs;
      return recs.map((incoming: any) => {
        const local = prev.find(p => p.id === incoming.id);
        if (!local) return incoming;
        const localTime = new Date(local.updatedAt || 0).getTime();
        const incomingTime = new Date(incoming.updatedAt || 0).getTime();
        // If local has newer or equal timestamp, preserve the updated status and workflow state
        if (localTime >= incomingTime && local.status) {
          return {
            ...incoming,
            status: local.status,
            workflowState: local.workflowState || incoming.workflowState,
            data: {
              ...(incoming.data || {}),
              ...(local.data || {}),
              status: local.status
            }
          };
        }
        return incoming;
      });
    });
    setSyncedSearchQuery(queueId ? '' : debouncedSearchQuery);
    if (!debouncedSearchQuery) {
      builderCache.set(recordsCacheKey, recs);
    }
    if (!queueId) {
      setTotalRecords(recordsResult.total ?? recs.length);
    }
  }, [isPreview, recordsResult, recordsIsPlaceholderData, queueId, recordsCacheKey, pageSize, debouncedSearchQuery]);

  const isSearchPending = !isPreview && !queueId && searchQuery.trim() !== syncedSearchQuery;

  // Combined loading state for progressive rendering
  const isSessionReady = !!session?.access_token || !!(import.meta as any).env.VITE_DEV_TOKEN;
  const isModuleMismatched = !isPreview && !!moduleData && !!moduleId && !doesModuleMatchId(moduleData, moduleId);
  const loading = moduleQueryLoading || !isSessionReady || isModuleMismatched;
  // Prevent a 1-frame empty-state flash between recordsResult resolving (or being read from cache)
  // and the effect syncing recordsResult.records into local `records` state.
  const hasPendingRecordsSync =
    !isPreview &&
    !recordsIsPlaceholderData &&
    Array.isArray(recordsResult?.records) &&
    recordsResult.records.length > 0 &&
    records.length === 0;
  const recordsLoading =
    (!isPreview && !recordsQueryEnabled && records.length === 0) ||
    recordsQueryLoading ||
    recordsIsPlaceholderData ||
    (recordsQueryFetching && records.length === 0) ||
    hasPendingRecordsSync;

  // Real-time optimistic synchronization for embedded and global record updates
  const handleEmbeddedRecordUpdate = useCallback((updated: any) => {
    if (!updated?.id) return;
    const nowIso = new Date().toISOString();
    const normalizedUpdate = {
      ...updated,
      updatedAt: updated.updatedAt || nowIso
    };
    setRecords(prev => prev.map(r => 
      r.id === updated.id 
        ? { 
            ...r, 
            ...normalizedUpdate, 
            status: normalizedUpdate.status || r.status,
            workflowState: normalizedUpdate.workflowState || r.workflowState,
            data: {
              ...(r.data || {}),
              ...(normalizedUpdate.data || {}),
              status: normalizedUpdate.status || r.status
            }
          } 
        : r
    ));
    const cached = builderCache.get<Record<string, any>[]>(recordsCacheKey);
    if (Array.isArray(cached)) {
      builderCache.set(
        recordsCacheKey,
        cached.map(r => r.id === updated.id ? { 
          ...r, 
          ...normalizedUpdate, 
          status: normalizedUpdate.status || r.status,
          workflowState: normalizedUpdate.workflowState || r.workflowState,
          data: {
            ...(r.data || {}),
            ...(normalizedUpdate.data || {}),
            status: normalizedUpdate.status || r.status
          }
        } : r)
      );
    }
  }, [recordsCacheKey]);

  useEffect(() => {
    const handleRecordUpdatedEvent = (e: any) => {
      const detail = e.detail;
      if (!detail?.recordId || !detail?.record) return;

      const updated = detail.record;
      const nowIso = new Date().toISOString();
      const normalizedUpdate = {
        ...updated,
        updatedAt: updated.updatedAt || nowIso
      };

      setRecords(prev => prev.map(r => 
        r.id === detail.recordId 
          ? { 
              ...r, 
              ...normalizedUpdate, 
              status: normalizedUpdate.status || r.status,
              workflowState: normalizedUpdate.workflowState || r.workflowState,
              data: {
                ...(r.data || {}),
                ...(normalizedUpdate.data || {}),
                status: normalizedUpdate.status || r.status
              }
            } 
          : r
      ));
      const cached = builderCache.get<Record<string, any>[]>(recordsCacheKey);
      if (Array.isArray(cached)) {
        builderCache.set(
          recordsCacheKey,
          cached.map(r => r.id === detail.recordId ? { 
            ...r, 
            ...normalizedUpdate, 
            status: normalizedUpdate.status || r.status,
            workflowState: normalizedUpdate.workflowState || r.workflowState,
            data: {
              ...(r.data || {}),
              ...(normalizedUpdate.data || {}),
              status: normalizedUpdate.status || r.status
            }
          } : r)
        );
      }
    };

    window.addEventListener('aurora:record-updated', handleRecordUpdatedEvent as EventListener);
    return () => window.removeEventListener('aurora:record-updated', handleRecordUpdatedEvent as EventListener);
  }, [recordsCacheKey]);

  // Real-time synchronization via WebSockets (instant updates for AI Assistant, other users, background sync)
  useEffect(() => {
    if (!resolvedTenantId) return;
    const socket = getSharedSocket(undefined, resolvedTenantId);

    const isCurrentModule = (rec: any) => {
      if (!rec) return false;
      const recModId = rec.moduleId || rec.module?.id;
      const curModId = moduleData?.id || (typeof moduleId === 'string' ? moduleId : '');
      if (!recModId || !curModId) return true;
      return (
        recModId === curModId ||
        recModId.toLowerCase() === curModId.toLowerCase() ||
        slugify(recModId) === slugify(curModId) ||
        (moduleData?.name && slugify(moduleData.name) === slugify(recModId))
      );
    };

    const handleRecordAdded = (newRecord: any) => {
      if (!newRecord?.id || !isCurrentModule(newRecord)) return;

      const formattedRecord = {
        ...newRecord,
        data: newRecord.data || newRecord,
        _record_key: newRecord._record_key || newRecord.data?._record_key || `#${String(newRecord.id).slice(-6)}`,
        status: newRecord.status || newRecord.data?.status || 'New',
        createdAt: newRecord.createdAt || new Date().toISOString(),
        updatedAt: newRecord.updatedAt || new Date().toISOString(),
      };

      setRecords((prev) => {
        if (prev.some((r) => r.id === formattedRecord.id)) return prev;
        const next = [formattedRecord, ...prev];
        builderCache.set(recordsCacheKey, next);
        return next;
      });
      setTotalRecords((t) => t + 1);

      // Invalidate queries so background pagination & server sync stays pristine
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
    };

    const handleRecordUpdated = (updatedRecord: any) => {
      if (!updatedRecord?.id || !isCurrentModule(updatedRecord)) return;

      const nowIso = new Date().toISOString();
      const normalizedUpdate = {
        ...updatedRecord,
        updatedAt: updatedRecord.updatedAt || nowIso,
      };

      setRecords((prev) => {
        const next = prev.map((r) =>
          r.id === updatedRecord.id
            ? {
                ...r,
                ...normalizedUpdate,
                status: normalizedUpdate.status || r.status,
                workflowState: normalizedUpdate.workflowState || r.workflowState,
                data: {
                  ...(r.data || {}),
                  ...(normalizedUpdate.data || {}),
                  status: normalizedUpdate.status || r.status,
                },
              }
            : r
        );
        builderCache.set(recordsCacheKey, next);
        return next;
      });

      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
    };

    const handleRecordDeleted = (delPayload: any) => {
      const delId = typeof delPayload === 'string' ? delPayload : delPayload?.id;
      if (!delId) return;

      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== delId);
        builderCache.set(recordsCacheKey, next);
        return next;
      });
      setTotalRecords((t) => Math.max(0, t - 1));

      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
    };

    const handleCustomRecordAdded = (e: any) => {
      const rec = e.detail?.record || e.detail;
      if (rec) handleRecordAdded(rec);
    };

    socket.on('record_added', handleRecordAdded);
    socket.on('record_updated', handleRecordUpdated);
    socket.on('record_deleted', handleRecordDeleted);
    window.addEventListener('aurora:record-added', handleCustomRecordAdded as EventListener);

    return () => {
      socket.off('record_added', handleRecordAdded);
      socket.off('record_updated', handleRecordUpdated);
      socket.off('record_deleted', handleRecordDeleted);
      window.removeEventListener('aurora:record-added', handleCustomRecordAdded as EventListener);
    };
  }, [resolvedTenantId, moduleId, moduleData?.id, moduleData?.name, recordsCacheKey, queryClient, tenant?.id]);

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const { _silentToast, ...finalData } = payload || {};
      if (isPreview && previewConfig) {
        const prefix = (moduleData as any)?.recordKeyPrefix || 'REC';
        const suffix = (moduleData as any)?.recordKeySuffix || '';
        const baseNext = Number((moduleData as any)?.nextKeyNumber) || 1;
        const maxExistingNum = (records || []).reduce((max: number, r: any) => {
          const match = String(r?._record_key || '').match(/(\d+)/);
          const n = match ? parseInt(match[1], 10) : 0;
          return n > max ? n : max;
        }, 0);
        const nextNum = Math.max(baseNext, maxExistingNum + 1);
        const normalizedPrefix = prefix.endsWith('-') ? prefix.slice(0, -1) : prefix;
        const recordKey = `${normalizedPrefix}-${nextNum}${suffix}`;
        const now = new Date().toISOString();
        const sandboxRecord: Record<string, any> = {
          id: `sandbox_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          moduleId,
          _record_key: recordKey,
          status: finalData.status || 'Open',
          createdAt: now,
          updatedAt: now,
          createdBy: resolvedCurrentUserName || 'Sandbox User',
          ...finalData,
          data: {
            ...(finalData.data || {}),
            ...finalData,
            _record_key: recordKey
          }
        };
        previewConfig.onRecordsChange(prev => [sandboxRecord, ...prev], 'Created record');
        return sandboxRecord;
      }

      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({
          moduleId: moduleId,
          ...finalData
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save record');
      }

      return res.json();
    },
    onSuccess: (savedRecord, variables: any) => {
      if (!isPreview) {
        queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
        
        const queryKey = ['records', tenant?.id, moduleId, page, pageSize];
        queryClient.setQueryData(queryKey, (old: any) => {
          if (!old) return old;
          return {
            ...old,
            records: [savedRecord, ...old.records.filter((r: any) => r.id !== savedRecord.id)],
            total: old.total + 1,
            totalPages: Math.ceil((old.total + 1) / pageSize)
          };
        });
      }

      setRecords(prev => {
        if (prev.some(r => r.id === savedRecord.id)) return prev;
        return [savedRecord, ...prev];
      });
      setTotalRecords(t => t + 1);

      if (!variables?._silentToast) {
        toast.success(isPreview ? 'Record created (Sandbox)' : 'Record created successfully');
      }
      setShowNewEntryModal(false);
      setNewEntryData({});
    },
    onError: (error: any) => {
      console.error("Save Error:", error);
      toast.error(error.message || (editingRecord ? "Failed to update record" : "Failed to create record"));
    }
  });

  const handleSubmitQuickAction = async () => {
    if (!tenant?.id || !moduleId || !actionForm) return;

    setIsSubmitting(true);
    try {
      const allFormFields = actionForm.isMultistep 
        ? (actionForm.steps || []).flatMap((s: any) => s.fields || [])
        : (actionForm.fields || []);

      let hasErrors = false;
      const errors: Record<string, string> = {};
      allFormFields.forEach((fObj: any) => {
        if (fObj.id.startsWith('visual-')) return;
        if (!isFieldVisible(fObj, actionFormData, visibilityContext)) return;
        const field = allFields.find(f => f.id === fObj.id);
        const isRequired = fObj.required || field?.required;
        const value = actionFormData[fObj.id];
        if (isRequired && (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0))) {
          hasErrors = true;
          errors[fObj.id] = 'This field is required';
        } else if (value !== undefined && value !== null && value !== '' && fObj.validation?.pattern) {
          try {
            const rx = new RegExp(fObj.validation.pattern);
            if (!rx.test(String(value))) {
              hasErrors = true;
              errors[fObj.id] = fObj.validation.errorMessage || 'Invalid format';
            }
          } catch {}
        }
      });

      if (hasErrors) {
        setActionFormErrors(errors);
        toast.error('Please check the highlighted fields.');
        setIsSubmitting(false);
        return;
      }

      let finalData = {
        ...evaluateCalculations(actionFormData, allFields),
        _formId: actionForm.id,
        ...(actionForm.settings?.autoTransitionStatus && !actionFormData.status
          ? { status: actionForm.settings.autoTransitionStatus }
          : {}),
      };
      
      const hasAISummary = allFields.some(f => f.type === 'ai_summary');
      if (hasAISummary) {
        toast.info("Generating AI Summary...");
        const aiSummaryField = allFields.find(f => f.type === 'ai_summary');
        if (aiSummaryField) {
          finalData[aiSummaryField.id] = await generateAISummary(finalData, allFields);
        }
      }

      const targetRecordId =
        actionForm.settings?.actionTargetMode === 'update_record'
          ? effectiveSelectedSplitRecordId || records[0]?.id
          : null;

      if (targetRecordId) {
        const existingRec = records.find((r) => r.id === targetRecordId) || {};
        await createMutation.mutateAsync({
          ...existingRec,
          ...finalData,
          id: targetRecordId,
        });
        toast.success(`Action "${activeQuickAction?.label}" updated record successfully!`);
      } else {
        await createMutation.mutateAsync(finalData);
        toast.success(`Action "${activeQuickAction?.label}" completed and record created successfully!`);
      }
      setShowQuickActionModal(false);
      setActiveQuickAction(null);
      setActionForm(null);
      setActionFormData({});
    } catch (error: any) {
      toast.error(error.message || 'Failed to submit quick action.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateEntry = async () => {
    if (!tenant?.id || !moduleId || !moduleData) return;
    
    setIsSubmitting(true);
    try {
      let finalData = evaluateCalculations(newEntryData, allFields);

      // Validate required fields and regex constraints in custom create form if present
      if (createForm) {
        finalData._formId = createForm.id;
        const allFormFields = createForm.isMultistep 
          ? (createForm.steps || []).flatMap((s: any) => s.fields || [])
          : (createForm.fields || []);
        
        let hasErrors = false;
        let regexErrorMsg = '';
        allFormFields.forEach((fObj: any) => {
          if (fObj.id.startsWith('visual-')) return;
          if (fObj.hidden) return;
          if (!isFieldVisible(fObj, finalData, visibilityContext)) return;
          const field = allFields.find(f => f.id === fObj.id);
          const isRequired = fObj.required || field?.required;
          const value = getFieldValue(finalData, fObj.id, field?.name);
          if (isRequired && (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0))) {
            hasErrors = true;
          } else if (value !== undefined && value !== null && value !== '' && fObj.validation?.pattern) {
            try {
              const rx = new RegExp(fObj.validation.pattern);
              if (!rx.test(String(value))) {
                hasErrors = true;
                regexErrorMsg = fObj.validation.errorMessage || `Invalid format for ${fObj.labelOverride || field?.label || fObj.id}`;
              }
            } catch {}
          }
        });
        if (hasErrors) {
          toast.error(regexErrorMsg || 'Please fill in all required fields.');
          setIsSubmitting(false);
          return;
        }
      }
      
      // Validate business validation rules before saving
      const moduleRules = moduleData?.config?.validationRules || (moduleData as any)?.validationRules || [];
      const rules = mergeValidationRulesForModule(moduleData?.id || moduleId, moduleRules, externalRulesets);
      const validationErrors = validateRecordRules(finalData, rules, allFields, {}, undefined, {
        isNewRecord: true,
        userRole: effectiveSecurityUser?.role
      });
      if (validationErrors.length > 0) {
        const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
        const bypassableWarnings = validationErrors.filter(e => e.enforcement === 'confirm');

        if (hardErrors.length > 0) {
          const toastErrors = hardErrors.filter(e => {
            const rule = rules.find((r: any) => r.id === e.ruleId);
            return rule?.showToast !== false;
          });
          if (toastErrors.length > 0) {
            toast.error(
              toastErrors
                .map(e => {
                  const rule = rules.find((r: any) => r.id === e.ruleId);
                  return isPreview && rule?.name ? `${rule.name}: ${e.message}` : e.message;
                })
                .join(' | ')
            );
          }
          setIsSubmitting(false);
          return;
        }

        if (bypassableWarnings.length > 0) {
          const msg = bypassableWarnings.map(e => e.message).join('\n');
          const confirmed = window.confirm(`Validation Warnings:\n\n${msg}\n\nDo you want to save anyway?`);
          if (!confirmed) {
            setIsSubmitting(false);
            return;
          }
        }

        // Show toast alerts for silent warnings if configured
        const silentWarnings = validationErrors.filter(e => {
          const rule = rules.find((r: any) => r.id === e.ruleId);
          return e.severity === 'warning' && rule?.bypassMode !== 'confirm';
        });
        const toastWarnings = silentWarnings.filter(e => {
          const rule = rules.find((r: any) => r.id === e.ruleId);
          return rule?.showToast !== false;
        });
        if (toastWarnings.length > 0) {
          toast.warning(toastWarnings.map(e => e.message).join(' | '));
        }
      }
      
      const hasAISummary = allFields.some(f => f.type === 'ai_summary');
      if (hasAISummary) {
        toast.info("Generating AI Summary...");
        const aiSummaryField = allFields.find(f => f.type === 'ai_summary');
        if (aiSummaryField) {
          finalData[aiSummaryField.id] = await generateAISummary(finalData, allFields);
        }
      }

      await createMutation.mutateAsync(finalData);
    } catch (error: any) {
      // Error handled by mutation
    } finally {
      setIsSubmitting(false);
    }
  };

  const evaluateAllDataPopulationRules = async (currentData: any) => {
    const rules = moduleData?.config?.dataPopulationRules || (moduleData as any)?.dataPopulationRules || [];
    if (rules.length === 0) return;

    for (const rule of rules) {
      // 1. Evaluate condition
      const condition = rule.condition || { operator: 'not_null' };
      const fieldIdToEval = rule.triggerFieldId || condition.fieldId;
      if (!fieldIdToEval) continue;

      const triggerVal = getFieldValue(currentData, fieldIdToEval);
      
      let conditionMatches = false;
      if (condition.operator === 'not_null') {
        conditionMatches = triggerVal !== null && triggerVal !== undefined && triggerVal !== '';
      } else if (condition.operator === 'equals') {
        conditionMatches = String(triggerVal) === String(condition.value);
      } else if (condition.operator === 'not_equals') {
        conditionMatches = String(triggerVal) !== String(condition.value);
      }

      if (!conditionMatches) continue;

      // 2. Gather input parameter payload
      const payload: Record<string, any> = {};
      (rule.inputMappings || []).forEach((m: any) => {
        if (m.inputName && m.sourceFieldId) {
          payload[m.inputName] = getFieldValue(currentData, m.sourceFieldId) ?? '';
        }
      });

      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await fetch(`${API_BASE_URL}/api/nexus-proxy/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant?.id || ''
          },
          body: JSON.stringify({
            connectorId: rule.connectorId,
            moduleId: moduleId,
            noReshape: true,
            payload
          })
        });

        if (!res.ok) throw new Error("Connector execution failed");
        const json = await res.json();
        const rawData = json.data || json;

        if (rawData && typeof rawData === 'object') {
          // Apply output mappings
          setNewEntryData(prev => {
            const updatedData = { ...prev };
            let changed = false;

            (rule.outputMappings || []).forEach((m: any) => {
              if (m.targetFieldId && m.sourceFieldId) {
                const val = rawData[m.sourceFieldId];
                if (val !== undefined && getFieldValue(updatedData, m.targetFieldId) !== val) {
                  const targetGroupId = fieldToGroupMap[m.targetFieldId];
                  if (targetGroupId) {
                    updatedData[targetGroupId] = {
                      ...(updatedData[targetGroupId] || {}),
                      [m.targetFieldId]: val
                    };
                  } else {
                    updatedData[m.targetFieldId] = val;
                  }
                  changed = true;
                }
              }
            });

            return changed ? updatedData : prev;
          });
        }
      } catch (err) {
        console.error("Failed to run data population rule on load:", err);
      }
    }
  };

  const evaluateDataPopulationRules = async (changedFieldId: string, currentData: any) => {
    const rules = moduleData?.config?.dataPopulationRules || (moduleData as any)?.dataPopulationRules || [];
    const visibilityContext = { user };

    const isRuleTriggeredByField = (rule: any, fieldId: string): boolean => {
      if (rule.triggerFieldId === fieldId) return true;
      if ((rule.triggerMode || 'visual') === 'visual' && rule.condition) {
        const extractFields = (c: any): string[] => {
          if (!c) return [];
          if (c.type === 'rule') {
            const list = [];
            if (c.fieldId && c.fieldType === 'field') list.push(c.fieldId);
            if (c.value && c.valueType === 'field') list.push(c.value);
            return list;
          }
          if (c.type === 'group') {
            return (c.rules || []).flatMap(extractFields);
          }
          if (c.fieldId) return [c.fieldId];
          return [];
        };
        return extractFields(rule.condition).includes(fieldId);
      }
      if (rule.triggerMode === 'expression' && rule.conditionExpression) {
        const regex = new RegExp(`\\{\\s*${fieldId}\\s*\\}`, 'i');
        return regex.test(rule.conditionExpression);
      }
      return false;
    };

    const matchingRules = rules.filter((r: any) => isRuleTriggeredByField(r, changedFieldId));
    
    if (matchingRules.length === 0) return;

    for (const rule of matchingRules) {
      // 1. Evaluate condition
      let conditionMatches = false;
      if ((rule.triggerMode || 'visual') === 'visual') {
        if (rule.condition) {
          conditionMatches = evaluateVisualCondition(rule.condition, currentData, allFields);
        } else if (rule.triggerFieldId) {
          const triggerVal = getFieldValue(currentData, rule.triggerFieldId);
          conditionMatches = triggerVal !== null && triggerVal !== undefined && triggerVal !== '';
        } else {
          conditionMatches = true;
        }
      } else if (rule.triggerMode === 'expression' && rule.conditionExpression) {
        try {
          const result = evaluateFormula(rule.conditionExpression, currentData);
          conditionMatches = (result as any) === true || String(result).toLowerCase() === 'true';
        } catch (e) {
          console.error("Trigger expression evaluation error:", e);
          conditionMatches = false;
        }
      } else {
        conditionMatches = true;
      }

      if (!conditionMatches) continue;

      // 2. Gather input parameter payload
      const payload: Record<string, any> = {};
      (rule.inputMappings || []).forEach((m: any) => {
        if (m.inputName) {
          if (m.mappingType === 'expression' && m.expression) {
            payload[m.inputName] = evaluateExpression(m.expression, currentData, visibilityContext);
          } else if (m.sourceFieldId) {
            payload[m.inputName] = getFieldValue(currentData, m.sourceFieldId) ?? '';
          }
        }
      });

      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await fetch(`${API_BASE_URL}/api/nexus-proxy/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant?.id || ''
          },
          body: JSON.stringify({
            connectorId: rule.connectorId,
            moduleId: moduleId,
            noReshape: true,
            payload
          })
        });

        if (!res.ok) throw new Error("Connector execution failed");
        const json = await res.json();
        const rawData = json.data || json;

        if (rawData && typeof rawData === 'object') {
          // Apply output mappings
          setNewEntryData(prev => {
            const updatedData = { ...prev };
            let changed = false;

            (rule.outputMappings || []).forEach((m: any) => {
              if (m.targetFieldId && m.sourceFieldId) {
                const rawVal = resolveDotPathValue(rawData, m.sourceFieldId);
                const val = (rawVal !== undefined && rawVal !== null && rawVal !== '') ? rawVal : (m.fallbackValue !== undefined && m.fallbackValue !== '' ? m.fallbackValue : undefined);
                if (val !== undefined) {
                  const targetField = allFields.find(f => f.id === m.targetFieldId);
                  let finalVal = val;
                  if (targetField && targetField.type === 'repeatableGroup' && Array.isArray(val)) {
                    const childFields = targetField.fields || [];
                    finalVal = val.map((item: any) => {
                      const mappedItem: Record<string, any> = {};
                      childFields.forEach((cf: any) => {
                        const sourceVal = item[cf.name] !== undefined ? item[cf.name]
                                       : item[cf.label] !== undefined ? item[cf.label]
                                       : item[cf.id];
                        if (sourceVal !== undefined) {
                          mappedItem[cf.id] = sourceVal;
                        }
                      });
                      return mappedItem;
                    });
                  }
                  
                  const targetGroupId = fieldToGroupMap[m.targetFieldId];
                  if (targetGroupId) {
                    updatedData[targetGroupId] = {
                      ...(updatedData[targetGroupId] || {}),
                      [m.targetFieldId]: finalVal
                    };
                  } else {
                    updatedData[m.targetFieldId] = finalVal;
                  }
                  changed = true;
                }
              }
            });

            return changed ? updatedData : prev;
          });
        }
      } catch (err) {
        console.error("Failed to run data population rule:", err);
        if (rule.onFailure === 'block') {
          toast.error(`Integration "${rule.name || rule.connectorId}" failed.`);
        } else if (rule.onFailure === 'warn') {
          toast.warning(`Integration "${rule.name || rule.connectorId}" failed to populate fields.`);
        }
      }
    }
  };

  const handleFieldChange = (fieldId: string, val: any, metadata?: any) => {
    let finalData: any;
    
    setNewEntryData(prev => {
      let updatedData = { ...prev };
      
      const groupId = fieldToGroupMap[fieldId];
      if (groupId) {
        updatedData[groupId] = { ...(prev[groupId] || {}), [fieldId]: val };
      }
      updatedData[fieldId] = val;
      
      // Execute Lookup Output Mappings
      const field = allFields.find(f => f.id === fieldId);
      if ((field?.type === 'lookup' || field?.type === 'party' || field?.lookupSource === 'connector') && field.lookupOutputMappings?.length) {
        // ONLY clear and populate if the lookup value itself has changed.
        if (val !== getFieldValue(prev, fieldId, field?.name)) {
          // First, null out all target fields to clear any previously mapped values
          field.lookupOutputMappings.forEach((mapping: any) => {
            if (mapping.targetFieldId) {
              const targetFieldId = mapping.targetFieldId;
              const targetField = allFields.find(f => f.id === targetFieldId);
              const targetGroupId = fieldToGroupMap[targetFieldId];

              updatedData[targetFieldId] = null;
              if (targetField?.name) {
                updatedData[targetField.name] = null;
              }
              if (targetGroupId) {
                updatedData[targetGroupId] = { 
                  ...(updatedData[targetGroupId] || {}), 
                  [targetFieldId]: null,
                  ...(targetField?.name ? { [targetField.name]: null } : {})
                };
              }
            }
          });

          // Then, map the new values from metadata if available
          if (metadata && typeof metadata === 'object') {
            field.lookupOutputMappings.forEach((mapping: any) => {
              if (mapping.sourceFieldId && mapping.targetFieldId) {
                const sourceValue = 
                  metadata[mapping.sourceFieldId] ?? 
                  getFieldValue(metadata, mapping.sourceFieldId) ??
                  (mapping.sourceFieldId.includes('.') 
                    ? mapping.sourceFieldId.split('.').reduce((obj: any, key: string) => obj?.[key], metadata)
                    : undefined);
                if (sourceValue !== undefined) {
                  const targetFieldId = mapping.targetFieldId;
                  const targetField = allFields.find(f => f.id === targetFieldId);
                  const targetGroupId = fieldToGroupMap[targetFieldId];

                  updatedData[targetFieldId] = sourceValue;
                  if (targetField?.name) {
                    updatedData[targetField.name] = sourceValue;
                  }
                  if (targetGroupId) {
                    updatedData[targetGroupId] = { 
                      ...(updatedData[targetGroupId] || {}), 
                      [targetFieldId]: sourceValue,
                      ...(targetField?.name ? { [targetField.name]: sourceValue } : {})
                    };
                  }
                }
              }
            });
          }
        }
      }
      
      // Re-calculate dynamic defaults that might depend on this field
      allFields.forEach(f => {
        if (f.id !== fieldId && f.defaultType === 'field_copy' && f.defaultSourceFieldId === fieldId) {
          const currentVal = getFieldValue(updatedData, f.id);
          const oldDefault = calculateDefaultValue(f, prev);
          
          // Only overwrite if it was empty or matched the previous default
          if (!currentVal || currentVal === oldDefault) {
            const defaultVal = calculateDefaultValue(f, updatedData);
            const targetGroupId = fieldToGroupMap[f.id];
            if (targetGroupId) {
              updatedData[targetGroupId] = {
                ...(updatedData[targetGroupId] || {}),
                [f.id]: defaultVal
              };
            } else {
              updatedData[f.id] = defaultVal;
            }
          }
        }
      });
      
      finalData = updatedData;
      return updatedData;
    });

    if (finalData) {
      evaluateDataPopulationRules(fieldId, finalData);
    }
  };

  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarViewMode, setCalendarViewMode] = useState<'year' | 'month' | 'week' | 'day'>('month');
  const [activeDetailRecordId, setActiveDetailRecordId] = useState<string | null>(null);
  const [cardImgIndices, setCardImgIndices] = useState<Record<string, number>>({});
  const [activeLayoutOverride, setActiveLayoutOverride] = useState<string | null>(() => {
    if (!moduleId) return null;
    try {
      return localStorage.getItem(`aurora_view_layout_${moduleId}`) || null;
    } catch {
      return null;
    }
  });
  const [activeDensityOverride, setActiveDensityOverride] = useState<'compact' | 'standard' | 'spacious' | null>(() => {
    if (!moduleId) return null;
    try {
      const saved = localStorage.getItem(`aurora_view_density_${moduleId}`);
      return saved === 'compact' || saved === 'standard' || saved === 'spacious' ? saved : null;
    } catch {
      return null;
    }
  });
  const [showMoreViewsDropdown, setShowMoreViewsDropdown] = useState(false);
  const moreViewsDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moduleId) return;
    try {
      setActiveLayoutOverride(localStorage.getItem(`aurora_view_layout_${moduleId}`) || null);
      const savedDensity = localStorage.getItem(`aurora_view_density_${moduleId}`);
      setActiveDensityOverride(savedDensity === 'compact' || savedDensity === 'standard' || savedDensity === 'spacious' ? savedDensity : null);
    } catch {
      setActiveLayoutOverride(null);
      setActiveDensityOverride(null);
    }
  }, [moduleId]);

  useEffect(() => {
    if (!showMoreViewsDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreViewsDropdownRef.current && !moreViewsDropdownRef.current.contains(e.target as Node)) {
        setShowMoreViewsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showMoreViewsDropdown]);

  // Handle ?action=create from global Command Palette
  useEffect(() => {
    if (searchParams.get('action') === 'create' && moduleData) {
      const initialDefaults: any = {};
      allFields.forEach((f: any) => {
        const defVal = calculateDefaultValue(f, initialDefaults);
        if (defVal !== undefined && defVal !== null && defVal !== '') {
          initialDefaults[f.id] = defVal;
        }
      });
      setNewEntryData(initialDefaults);
      setEditingRecord(null);
      setShowNewEntryModal(true);
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        return next;
      }, { replace: true });
    }
  }, [searchParams, moduleData, allFields, setSearchParams]);

  const handleSelectViewLayout = useCallback((layoutType: string | null) => {
    setShowMoreViewsDropdown(false);
    if (previewConfig?.designMode) {
      setActiveLayoutOverride(null);
      previewConfig.onLayoutTypeChange?.(layoutType || 'table');
      return;
    }
    setActiveLayoutOverride(layoutType);
    if (isPreview || !moduleId) return;
    try {
      if (layoutType) {
        localStorage.setItem(`aurora_view_layout_${moduleId}`, layoutType);
      } else {
        localStorage.removeItem(`aurora_view_layout_${moduleId}`);
      }
    } catch {}
  }, [moduleId, isPreview, previewConfig]);

  const handleSelectViewDensity = useCallback((density: 'compact' | 'standard' | 'spacious' | null) => {
    setActiveDensityOverride(density);
    if (isPreview || !moduleId) return;
    try {
      if (density) {
        localStorage.setItem(`aurora_view_density_${moduleId}`, density);
      } else {
        localStorage.removeItem(`aurora_view_density_${moduleId}`);
      }
    } catch {}
  }, [moduleId, isPreview]);

  const interfaceSettings = useMemo(() => {
    const raw = (moduleData as any)?.interfaceSettings || {
      master: {
        layoutType: 'table',
        density: 'standard',
        pagination: { enabled: true, pageSize: 25 }
      },
      detail: {
        layoutType: 'tabs'
      },
      actions: []
    };

    return {
      ...raw,
      master: {
        ...(raw.master || {}),
        layoutType: activeLayoutOverride || raw.master?.layoutType || 'table',
        density: activeDensityOverride || raw.master?.density || 'standard'
      },
      actions: (raw.actions || []).filter((act: any) => act.label?.trim().toLowerCase() !== 'archive')
    };
  }, [moduleData, activeLayoutOverride, activeDensityOverride]);

  const getRecordTitle = useCallback((r: any) => {
    if (!r) return 'Untitled';
    const fieldId = moduleData?.config?.titleFieldId || (moduleData as any)?.titleFieldId;
    if (fieldId) {
      if (fieldId === 'createdAt') {
        return r.createdAt ? new Date(r.createdAt).toLocaleDateString() : 'Just now';
      }
      if (fieldId === 'createdBy') {
        return r.createdBy || 'System';
      }
      if (fieldId === '_record_key') {
        return r._record_key || r.id;
      }
      const f = allFields.find(field => field.id === fieldId);
      const val = getFieldValue(r, fieldId, f?.name);
      if (val) return String(val);
    }
    if (displayFields[0]) {
      const val = getFieldValue(r, displayFields[0].id, displayFields[0].name);
      if (val) return String(val);
    }
    return r.title || r.name || r._record_key || r.id || 'Untitled';
  }, [moduleData, allFields, displayFields]);

  const handleRecordClick = (recordId: string) => {
    if (interfaceSettings.master.layoutType === 'split') {
      setSelectedSplitRecordId(recordId);
      if (!isPreview) {
        setSearchParams(prev => {
          const next = new URLSearchParams(prev);
          next.set('recordId', recordId);
          return next;
        }, { replace: true });
      }
      return;
    }
    if (isPreview && previewConfig?.onOpenRecord) {
      const targetRec = records.find(r => r.id === recordId);
      if (targetRec) {
        previewConfig.onOpenRecord(targetRec);
        return;
      }
    }
    const detailViewMode = interfaceSettings.master.detailViewMode || 'page';
    if (detailViewMode === 'modal') {
      setActiveDetailRecordId(recordId);
    } else {
      navigate(`/workspace/modules/${moduleIdRaw}/records/${recordId}`);
    }
  };

  const handleDuplicateRecord = async (record: any) => {
    const recordLabel = record._record_key || record.name || record.title || 'record';
    const toastId = toast.loading(`Cloning ${recordLabel}...`);

    try {
      const duplicateData: Record<string, any> = {};

      // 1. Copy values for all fields configured in the module
      (allFields || []).forEach((f: any) => {
        const val = record[f.id] !== undefined ? record[f.id] : (record.data ? record.data[f.id] : undefined);
        if (val !== undefined && val !== null) {
          // Deep clone objects/arrays if present
          duplicateData[f.id] = typeof val === 'object' ? JSON.parse(JSON.stringify(val)) : val;
        }
      });

      // 2. Also copy all other custom properties present on the record
      const systemKeys = new Set([
        'id', '_record_key', 'createdAt', 'updatedAt', 'createdBy', 'createdByMember',
        'module', 'moduleName', 'moduleIcon', 'workflowState', 'slaDeadline', 'data'
      ]);

      Object.entries(record).forEach(([key, val]) => {
        if (!systemKeys.has(key) && !key.startsWith('_') && val !== undefined && val !== null) {
          if (duplicateData[key] === undefined) {
            duplicateData[key] = typeof val === 'object' ? JSON.parse(JSON.stringify(val)) : val;
          }
        }
      });

      // 3. Update title or name with (Copy) if present
      if (duplicateData.name && typeof duplicateData.name === 'string') {
        duplicateData.name = `${duplicateData.name} (Copy)`;
      }
      if (duplicateData.title && typeof duplicateData.title === 'string') {
        duplicateData.title = `${duplicateData.title} (Copy)`;
      }

      // 4. Carry over assignee and status if defined
      if (record.assigneeId) {
        duplicateData.assigneeId = record.assigneeId;
      }
      if (record.status) {
        duplicateData.status = record.status;
      }

      await createMutation.mutateAsync({
        ...duplicateData,
        _silentToast: true
      });

      toast.success(`Successfully cloned ${recordLabel}`, { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to clone record', { id: toastId });
    }
  };

  const handleCopyRecordKey = (record: any) => {
    const key = record._record_key || String(record.id);
    navigator.clipboard.writeText(key);
    toast.success(`Copied "${key}" to clipboard`);
  };

  const handleCopyRecordLink = (record: any) => {
    const url = `${window.location.origin}/workspace/modules/${moduleIdRaw || moduleId}/records/${record.id}`;
    navigator.clipboard.writeText(url);
    toast.success('Copied record link to clipboard');
  };

  const [advancingRecordId, setAdvancingRecordId] = useState<string | null>(null);
  const [quickCompleteRecord, setQuickCompleteRecord] = useState<any | null>(null);
  const [quickCompleteAction, setQuickCompleteAction] = useState<any | null>(null);
  const [quickCompleteMissingFields, setQuickCompleteMissingFields] = useState<ModuleField[]>([]);

  const handleQuickAdvanceWorkflow = async (record: any, action: any, additionalData?: Record<string, any>) => {
    if (!tenant?.id || !moduleId || !action || advancingRecordId) return;

    // If there are required fields missing and no additionalData was supplied, prompt with modal
    if (!additionalData && action.requiredFieldIds && action.requiredFieldIds.length > 0) {
      const missing = checkMissingRequiredFields(action.requiredFieldIds, record, allFields);
      if (missing.length > 0) {
        setQuickCompleteRecord(record);
        setQuickCompleteAction(action);
        setQuickCompleteMissingFields(missing);
        return;
      }
    }

    setAdvancingRecordId(record.id);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const body: any = { 
        moduleId,
        ...(additionalData || {})
      };
      if (action.isStart) {
        body.transitionTo = action.targetNodeId;
      } else {
        body.status = action.targetNodeName;
        body.transitionTo = action.targetNodeId;
      }

      const res = await fetch(`${DATA_API_URL}/records/${record.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to advance workflow');
      }

      queryClient.invalidateQueries({ queryKey: ['records', tenant.id, moduleId] });
      toast.success(action.isStart ? 'Workflow started' : `Advanced to "${action.targetNodeName}"`);
      setQuickCompleteRecord(null);
      setQuickCompleteAction(null);
      setQuickCompleteMissingFields([]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to advance workflow');
    } finally {
      setAdvancingRecordId(null);
    }
  };

  const handleQuickUpdateStatus = async (record: any, newStatus: string) => {
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/records/${record.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({ moduleId, status: newStatus, data: { status: newStatus } })
      });
      if (!res.ok) throw new Error('Failed to update status');
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      toast.success(`Status updated to "${newStatus}"`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleQuickUpdateAssignee = async (record: any, assigneeId: string) => {
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/records/${record.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({ moduleId, assigneeId })
      });
      if (!res.ok) throw new Error('Failed to update assignee');
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      toast.success('Assignee updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update assignee');
    }
  };

  const handleToggleStar = async (record: any) => {
    const currentStarred = (record._starredUserIds || []).includes(resolvedCurrentUserId) || record.is_starred || record._is_starred;
    const nextStarred = !currentStarred;

    // Optimistic UI update
    setRecords(prev => prev.map(r => {
      if (r.id !== record.id) return r;
      const list = Array.isArray(r._starredUserIds) ? [...r._starredUserIds] : [];
      const updatedList = nextStarred 
        ? Array.from(new Set([...list, resolvedCurrentUserId]))
        : list.filter(uid => uid !== resolvedCurrentUserId);
      return { ...r, _starredUserIds: updatedList, is_starred: nextStarred };
    }));

    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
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
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
    } catch (err: any) {
      // Rollback
      setRecords(prev => prev.map(r => {
        if (r.id !== record.id) return r;
        const list = Array.isArray(r._starredUserIds) ? [...r._starredUserIds] : [];
        const updatedList = currentStarred 
          ? Array.from(new Set([...list, resolvedCurrentUserId]))
          : list.filter(uid => uid !== resolvedCurrentUserId);
        return { ...r, _starredUserIds: updatedList, is_starred: currentStarred };
      }));
      toast.error(err.message || 'Failed to update star');
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
    }
  };

  const handleBulkStar = async (selectedIds: (string | number)[], _selectedItems: any[], star: boolean, clearSelection: () => void) => {
    const targetIdSet = new Set(selectedIds.map(String));

    // Optimistic UI state update
    setRecords(prev => prev.map(r => {
      if (!targetIdSet.has(String(r.id))) return r;
      const list = Array.isArray(r._starredUserIds) ? [...r._starredUserIds] : [];
      const updatedList = star 
        ? Array.from(new Set([...list, resolvedCurrentUserId]))
        : list.filter(uid => uid !== resolvedCurrentUserId);
      return { ...r, _starredUserIds: updatedList, is_starred: star };
    }));

    clearSelection();

    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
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
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update star for records');
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      queryClient.invalidateQueries({ queryKey: ['queue-renderer-records'] });
    }
  };

  const handleBulkAssign = (selectedIds: (string | number)[], _selectedItems: any[], assigneeId: string, clearSelection: () => void) => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
    Promise.all(selectedIds.map(id => 
      fetch(`${DATA_API_URL}/records/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({ moduleId, assigneeId })
      })
    )).then(() => {
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      toast.success(`Updated assignee for ${selectedIds.length} record(s)`);
      clearSelection();
    }).catch(err => {
      toast.error(err.message || 'Failed to update assignee');
    });
  };

  const handleBulkStatusChange = (selectedIds: (string | number)[], _selectedItems: any[], status: string, clearSelection: () => void) => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
    Promise.all(selectedIds.map(id => 
      fetch(`${DATA_API_URL}/records/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify({ moduleId, status, data: { status } })
      })
    )).then(() => {
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      toast.success(`Updated status for ${selectedIds.length} record(s)`);
      clearSelection();
    }).catch(err => {
      toast.error(err.message || 'Failed to update status');
    });
  };

  const handleBulkDelete = (selectedIds: (string | number)[], _selectedItems: any[], clearSelection: () => void) => {
    const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
    Promise.all(selectedIds.map(id => 
      fetch(`${DATA_API_URL}/records/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        }
      })
    )).then(() => {
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      toast.success(`Moved ${selectedIds.length} record(s) to Recycling Bin`);
      clearSelection();
    }).catch(err => {
      toast.error(err.message || 'Failed to delete records');
    });
  };

  const memberSearchMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members || []) {
      if (m?.id) {
        map.set(String(m.id), `${m.name || ''} ${m.email || ''}`.toLowerCase());
      }
    }
    return map;
  }, [members]);

  const workflowNodeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of activeWorkflow?.nodes || []) {
      if (n?.id && n?.name) {
        map.set(String(n.id), String(n.name).toLowerCase());
      }
    }
    return map;
  }, [activeWorkflow]);

  const urlFilterField = searchParams.get('filterField') || '';
  const urlFilterValue = searchParams.get('filterValue') || '';
  const clearUrlDrilldownFilter = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('filterField');
      next.delete('filterValue');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const filteredRecords = useMemo(() => {
    let result = records;

    // Apply URL drill-down filter from Metrics Studio dimension breakdowns
    if (urlFilterField && urlFilterValue) {
      const targetLower = urlFilterValue.toLowerCase();
      result = result.filter((record: any) => {
        const raw = record[urlFilterField] !== undefined ? record[urlFilterField] : record.data?.[urlFilterField];
        if (targetLower === 'unassigned') {
          return raw === null || raw === undefined || String(raw).trim() === '';
        }
        return String(raw ?? '').toLowerCase() === targetLower;
      });
    }

    // Apply Queue conditions
    if (activeQueue?.queueConfig?.conditions) {
      result = result.filter(record => 
        checkCondition(activeQueue.queueConfig.conditions, record, visibilityContext)
      );
    }

    if (!searchQuery.trim()) return result;
    // Only bypass client-side filtering once `records` itself has been synced with the
    // server response for this exact search query (prevents a 1-frame flash of unfiltered rows).
    if (!isPreview && !queueId && syncedSearchQuery && syncedSearchQuery === searchQuery.trim()) {
      return result;
    }
    const query = searchQuery.trim().toLowerCase();

    const SKIP_KEYS = new Set([
      'moduleId',
      'moduleIcon',
      'path',
      'workflowState',
      'createdByMember',
    ]);

    const matchesValue = (val: unknown, depth = 0): boolean => {
      if (val === null || val === undefined || depth > 4) return false;
      if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
        const str = String(val);
        if (str.toLowerCase().includes(query)) return true;
        const memberText = memberSearchMap.get(str);
        if (memberText && memberText.includes(query)) return true;
        return false;
      }
      if (Array.isArray(val)) {
        return val.some(item => matchesValue(item, depth + 1));
      }
      if (typeof val === 'object') {
        return Object.entries(val as Record<string, unknown>).some(([k, v]) => {
          if (k.startsWith('_') && k !== '_record_key') return false;
          if (SKIP_KEYS.has(k)) return false;
          return matchesValue(v, depth + 1);
        });
      }
      return false;
    };

    return result.filter(record => {
      if (record._record_key && String(record._record_key).toLowerCase().includes(query)) {
        return true;
      }
      const wfNodeId = record.workflowState?.currentNodeId;
      if (wfNodeId) {
        const wfNodeName = workflowNodeNameMap.get(String(wfNodeId));
        if (wfNodeName && wfNodeName.includes(query)) return true;
      }
      return Object.entries(record).some(([key, val]) => {
        if (key.startsWith('_') && key !== '_record_key') return false;
        if (SKIP_KEYS.has(key)) return false;
        return matchesValue(val, 0);
      });
    });
  }, [records, searchQuery, syncedSearchQuery, isPreview, queueId, activeQueue, visibilityContext, memberSearchMap, workflowNodeNameMap, urlFilterField, urlFilterValue]);

  // Record Multi-selection for bulk operations across all views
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

  // Keep pagination totals in sync dynamically when queue matches change
  useEffect(() => {
    if (queueId) {
      setTotalRecords(filteredRecords.length);
    }
  }, [filteredRecords, queueId, pageSize]);

  const updateMutation = useMutation({
    mutationFn: async ({ recordId, data }: { recordId: string; data: any }) => {
      // Validate business validation rules before saving
      const originalRecord = records.find(r => r.id === recordId) || {};
      const fullRecord = { ...originalRecord, ...data };
      const moduleRules = moduleData?.config?.validationRules || (moduleData as any)?.validationRules || [];
      const rules = mergeValidationRulesForModule(moduleData?.id || moduleId, moduleRules, externalRulesets);
      const validationErrors = validateRecordRules(fullRecord, rules, allFields, {}, undefined, {
        isNewRecord: false,
        userRole: effectiveSecurityUser?.role
      });
      if (validationErrors.length > 0) {
        const hardErrors = validationErrors.filter(e => e.enforcement === 'block');
        const bypassableWarnings = validationErrors.filter(e => e.enforcement === 'confirm');

        if (hardErrors.length > 0) {
          const toastErrors = hardErrors.filter(e => {
            const rule = rules.find((r: any) => r.id === e.ruleId);
            return rule?.showToast !== false;
          });
          if (toastErrors.length === 0) {
            throw new Error("Silent: Validation failed");
          }
          throw new Error(toastErrors.map(e => e.message).join(' | '));
        }

        if (bypassableWarnings.length > 0) {
          const msg = bypassableWarnings.map(e => e.message).join('\n');
          const confirmed = window.confirm(`Validation Warnings:\n\n${msg}\n\nDo you want to save anyway?`);
          if (!confirmed) {
            throw new Error("Silent: Validation bypassed by user cancel");
          }
        }

        // Show toast alerts for silent warnings if configured
        const silentWarnings = validationErrors.filter(e => {
          const rule = rules.find((r: any) => r.id === e.ruleId);
          return e.severity === 'warning' && rule?.bypassMode !== 'confirm';
        });
        const toastWarnings = silentWarnings.filter(e => {
          const rule = rules.find((r: any) => r.id === e.ruleId);
          return rule?.showToast !== false;
        });
        if (toastWarnings.length > 0) {
          toast.warning(toastWarnings.map(e => e.message).join(' | '));
        }
      }

      if (isPreview && previewConfig) {
        const updatedRecord = {
          ...originalRecord,
          ...data,
          data: { ...(originalRecord.data || {}), ...data },
          updatedAt: new Date().toISOString()
        };
        previewConfig.onRecordsChange(
          prev => prev.map(r => (r.id === recordId ? updatedRecord : r)),
          'Updated record'
        );
        return updatedRecord;
      }

      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${DATA_API_URL}/records/${recordId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        },
        body: JSON.stringify(data)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update record');
      }

      return res.json();
    },
    onMutate: async ({ recordId, data }) => {
      // Cancel any outgoing refetches for records (so they don't overwrite our optimistic update)
      await queryClient.cancelQueries({ queryKey: ['records', tenant?.id, moduleId] });

      // Snapshot the previous value
      const queryKey = ['records', tenant?.id, moduleId, page, pageSize];
      const previousRecordsData = queryClient.getQueryData(queryKey);

      // Optimistically update the React Query cache
      if (previousRecordsData) {
        queryClient.setQueryData(
          queryKey,
          (old: any) => {
            if (!old) return old;
            return {
              ...old,
              records: old.records.map((r: any) => 
                r.id === recordId ? { ...r, ...data } : r
              )
            };
          }
        );
      }

      // Also optimistically update the local component state
      setRecords(prev => 
        prev.map((r: any) => r.id === recordId ? { ...r, ...data } : r)
      );

      return { previousRecordsData, queryKey };
    },
    onError: (error: any, _variables, context: any) => {
      // Rollback to the previous state on error
      if (context?.previousRecordsData) {
        queryClient.setQueryData(context.queryKey, context.previousRecordsData);
        setRecords(context.previousRecordsData.records);
      }
      const msg = error.message || "Failed to update record";
      if (msg.startsWith("Silent:")) {
        return;
      }
      if (msg.startsWith("Warning: ")) {
        toast.warning(msg.replace("Warning: ", ""));
      } else {
        toast.error(msg);
      }
    },
    onSettled: () => {
      if (!isPreview) {
        queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      }
    },
    onSuccess: () => {
      toast.success(isPreview ? 'Record updated (Sandbox)' : 'Record updated successfully');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (recordId: string) => {
      if (isPreview && previewConfig) {
        previewConfig.onRecordsChange(
          prev => prev.filter(r => r.id !== recordId),
          'Deleted record'
        );
        return { deletedRecordId: recordId };
      }

      const token = (import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token;
      const res = await fetch(`${DATA_API_URL}/records/${recordId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || ''
        }
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete record');
      }
      const data = await res.json();
      return { ...data, deletedRecordId: recordId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
      const deletedId = data?.deletedRecordId;
      if (deletedId) {
        const queryKey = ['records', tenant?.id, moduleId, page, pageSize];
        queryClient.setQueryData(queryKey, (old: any) => {
          if (!old) return old;
          const updatedRecords = old.records.filter((r: any) => r.id !== deletedId);
          const newTotal = Math.max(0, old.total - 1);
          return {
            ...old,
            records: updatedRecords,
            total: newTotal,
            totalPages: Math.ceil(newTotal / pageSize)
          };
        });

        setRecords(prev => prev.filter(r => r.id !== deletedId));
        setTotalRecords(t => Math.max(0, t - 1));
      }
      toast.success("Record moved to Recycling Bin");
      setRecordToDelete(null);
    },
    onError: (error: any) => {
      console.error("Delete Error:", error);
      toast.error(error.message || "Failed to delete record");
    }
  });

  const handleDeleteEntry = async (recordId: string) => {
    if (!tenant?.id || !moduleId) return;
    deleteMutation.mutate(recordId);
  };

  const kanbanConfig = useMemo(() => {
    const stages = moduleStatusOptions && moduleStatusOptions.length > 0
      ? moduleStatusOptions
      : ['Todo', 'In Progress', 'Done'];
    const fieldId = 'status';

    const grouped: Record<string, any[]> = {};
    stages.forEach((stage: string) => {
      grouped[stage] = [];
    });

    filteredRecords.forEach((record: any) => {
      const wfNode = activeWorkflow?.nodes?.find((n: any) => n.id === record.workflowState?.currentNodeId);
      const val = record.status || wfNode?.name || record[fieldId] || (record.data && record.data.status) || stages[0];
      const matchedStage = stages.find((s: string) => s.toLowerCase() === String(val).toLowerCase()) || stages[0];
      if (grouped[matchedStage]) {
        grouped[matchedStage].push(record);
      } else {
        if (grouped[stages[0]]) grouped[stages[0]].push(record);
      }
    });

    return { stages, fieldId, grouped };
  }, [moduleStatusOptions, filteredRecords, activeWorkflow]);

  const handleMoveCard = (recordId: string, newStage: string) => {
    const fieldId = kanbanConfig.fieldId;
    updateMutation.mutate({
      recordId,
      data: {
        [fieldId]: newStage,
        status: newStage
      }
    });
  };

  const pipelineConfig = useMemo(() => {
    const statusField = allFields.find(f => (f.type as string) === 'status' || f.name === 'status');
    const stages = statusField?.options || ['Lead', 'Qualification', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'];
    const fieldId = statusField?.id || 'status';

    const valueFieldId = interfaceSettings.master.pipelineValueFieldId || '';
    const dateFieldId = interfaceSettings.master.pipelineDateFieldId || '';

    const grouped: Record<string, any[]> = {};
    stages.forEach(stage => {
      grouped[stage] = [];
    });

    filteredRecords.forEach(record => {
      const val = record[fieldId] || record.status || stages[0];
      if (grouped[val]) {
        grouped[val].push(record);
      } else {
        if (grouped[stages[0]]) grouped[stages[0]].push(record);
      }
    });

    // Calculate aggregated column statistics
    const columnTotals: Record<string, number> = {};
    stages.forEach(stage => {
      const cards = grouped[stage] || [];
      const total = cards.reduce((sum, rec) => {
        const value = parseFloat(rec[valueFieldId]) || 0;
        return sum + value;
      }, 0);
      columnTotals[stage] = total;
    });

    return { stages, fieldId, valueFieldId, dateFieldId, grouped, columnTotals };
  }, [allFields, filteredRecords, interfaceSettings]);

  const handleMovePipelineCard = (recordId: string, newStage: string) => {
    const fieldId = pipelineConfig.fieldId;
    updateMutation.mutate({
      recordId,
      data: {
        [fieldId]: newStage,
        status: newStage
      }
    });
  };

  const calendarData = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const dateFieldId = interfaceSettings.master.calendarDateFieldId || (moduleData as any)?.schedulingConfig?.startDateFieldId || allFields.find(f => f.type === 'date')?.id || 'createdAt';
    const endDateFieldId = interfaceSettings.master.calendarEndDateFieldId || (moduleData as any)?.schedulingConfig?.endDateFieldId || allFields.find(f => f.id === 'check_out' || f.id === 'endDate' || f.name === 'endDate')?.id;
    const enableBuffers = interfaceSettings.master.calendarEnableBuffers ?? ((moduleData as any)?.schedulingConfig?.archetype === 'RENTAL' || (moduleData as any)?.schedulingConfig?.archetype === 'FIELD_SERVICE');
    const enableHoldBadges = interfaceSettings.master.calendarEnableHoldBadges !== false;
    const enableSlotBooking = interfaceSettings.master.calendarEnableSlotBooking !== false;

    // 1. Month View parameters
    const firstDayIndex = new Date(year, month, 1).getDay();
    const numDays = new Date(year, month + 1, 0).getDate();
    
    // 2. Week View parameters
    const startOfWeek = new Date(currentDate);
    const dayOfWeek = currentDate.getDay(); // 0 is Sunday
    startOfWeek.setDate(currentDate.getDate() - dayOfWeek);
    startOfWeek.setHours(0, 0, 0, 0);

    const weekDates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      return d;
    });

    // 3. Year View mappings
    // yearRecordsMap: monthIndex (0..11) -> day (1..31) -> record[]
    const yearRecordsMap: Record<number, Record<number, any[]>> = {};
    for (let m = 0; m < 12; m++) {
      yearRecordsMap[m] = {};
    }

    // 4. Month View mappings
    // monthRecordsMap: day (1..31) -> record[]
    const monthRecordsMap: Record<number, any[]> = {};

    // 5. Week View mappings
    // weekRecordsMap: dayIndex (0..6) -> record[]
    const weekRecordsMap: Record<number, any[]> = {
      0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []
    };

    // 6. Day View mappings
    // dayRecords: record[], hourlyRecords: hour (8..18) -> record[], allDayRecords: record[]
    const dayRecords: any[] = [];
    const hourlyRecords: Record<number, any[]> = {};
    const allDayRecords: any[] = [];
    for (let h = 8; h <= 18; h++) {
      hourlyRecords[h] = [];
    }

    // Iterate and map records
    filteredRecords.forEach(record => {
      const rawDate = record[dateFieldId] || record.createdAt;
      if (!rawDate) return;
      const dateObj = new Date(rawDate);
      if (isNaN(dateObj.getTime())) return;

      const recordYear = dateObj.getFullYear();
      const recordMonth = dateObj.getMonth();
      const recordDay = dateObj.getDate();

      // Check multi-day spanning
      const rawEndDate = endDateFieldId ? record[endDateFieldId] : null;
      const endDateObj = rawEndDate ? new Date(rawEndDate) : null;
      const isMultiDay = !!(endDateObj && !isNaN(endDateObj.getTime()) && endDateObj.getTime() > dateObj.getTime());
      const isHeld = record.status === 'HELD' || record.status === 'tentative';

      // Year mapping
      if (recordYear === year) {
        if (!yearRecordsMap[recordMonth][recordDay]) {
          yearRecordsMap[recordMonth][recordDay] = [];
        }
        yearRecordsMap[recordMonth][recordDay].push(record);
      }

      // Month mapping (with multi-day spanning)
      if (isMultiDay && endDateObj) {
        for (let d = 1; d <= numDays; d++) {
          const currentCellEnd = new Date(year, month, d, 23, 59, 59);
          const currentCellStart = new Date(year, month, d, 0, 0, 0);
          if (currentCellEnd >= dateObj && currentCellStart <= endDateObj) {
            if (!monthRecordsMap[d]) {
              monthRecordsMap[d] = [];
            }
            const isStart = dateObj.getFullYear() === year && dateObj.getMonth() === month && dateObj.getDate() === d;
            const isEnd = endDateObj.getFullYear() === year && endDateObj.getMonth() === month && endDateObj.getDate() === d;
            const isMiddle = !isStart && !isEnd;
            monthRecordsMap[d].push({
              ...record,
              _calendarMeta: {
                isMultiDay: true,
                isStart,
                isEnd,
                isMiddle,
                isHeld,
                hasBuffer: isEnd && enableBuffers
              }
            });
          }
        }
      } else {
        if (recordYear === year && recordMonth === month) {
          if (!monthRecordsMap[recordDay]) {
            monthRecordsMap[recordDay] = [];
          }
          monthRecordsMap[recordDay].push({
            ...record,
            _calendarMeta: {
              isMultiDay: false,
              isStart: true,
              isEnd: true,
              isMiddle: false,
              isHeld,
              hasBuffer: false
            }
          });
        }
      }

      // Week mapping
      weekDates.forEach((wDate, idx) => {
        if (
          dateObj.getFullYear() === wDate.getFullYear() &&
          dateObj.getMonth() === wDate.getMonth() &&
          dateObj.getDate() === wDate.getDate()
        ) {
          weekRecordsMap[idx].push(record);
        }
      });

      // Day mapping
      if (
        recordYear === currentDate.getFullYear() &&
        recordMonth === currentDate.getMonth() &&
        recordDay === currentDate.getDate()
      ) {
        dayRecords.push(record);

        const hour = dateObj.getHours();
        const hasTime = dateObj.getHours() !== 0 || dateObj.getMinutes() !== 0 || dateObj.getSeconds() !== 0;

        if (hasTime && hour >= 8 && hour <= 18) {
          hourlyRecords[hour].push(record);
        } else {
          allDayRecords.push(record);
        }
      }
    });

    return {
      year,
      month,
      firstDayIndex,
      numDays,
      dateFieldId,
      endDateFieldId,
      enableBuffers,
      enableHoldBadges,
      enableSlotBooking,
      weekDates,
      yearRecordsMap,
      monthRecordsMap,
      weekRecordsMap,
      dayRecords,
      hourlyRecords,
      allDayRecords
    };
  }, [filteredRecords, allFields, currentDate, interfaceSettings, moduleData]);

  const monthNames = [
    "January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December"
  ];

  const splitStatusOptions = moduleStatusOptions;

  const splitRecords = useMemo(() => {
    let result = [...filteredRecords];
    if (splitStatusFilter !== 'all') {
      result = result.filter(r => {
        const wfNode = activeWorkflow?.nodes?.find((n: any) => n.id === r.workflowState?.currentNodeId);
        const sName = r.status || wfNode?.name || (r.data && r.data.status);
        const sId = r.workflowState?.currentNodeId;
        const target = splitStatusFilter.toLowerCase();
        return (
          (sName && String(sName).toLowerCase() === target) ||
          (sId && String(sId).toLowerCase() === target)
        );
      });
    }
    if (splitAssigneeFilter !== 'all') {
      if (splitAssigneeFilter === 'unassigned') {
        result = result.filter(r => !r.assigneeId);
      } else {
        result = result.filter(r => r.assigneeId === splitAssigneeFilter);
      }
    }
    result.sort((a, b) => {
      if (splitSortBy === 'updated') {
        return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
      }
      if (splitSortBy === 'title') {
        return (getRecordTitle(a) || '').localeCompare(getRecordTitle(b) || '');
      }
      if (splitSortBy === 'key') {
        return (a._record_key || a.id || '').localeCompare(b._record_key || b.id || '');
      }
      // default 'created'
      const cDiff = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (cDiff !== 0) return cDiff;
      return (b._record_key || b.id || '').localeCompare(a._record_key || a.id || '');
    });
    return result;
  }, [filteredRecords, splitStatusFilter, splitAssigneeFilter, splitSortBy, getRecordTitle, activeWorkflow]);

  const effectiveSelectedSplitRecordId = useMemo(() => {
    if (selectedSplitRecordId && splitRecords.some(r => r.id === selectedSplitRecordId)) {
      return selectedSplitRecordId;
    }
    const urlRecordId = searchParams.get('recordId');
    if (urlRecordId && splitRecords.some(r => r.id === urlRecordId)) {
      return urlRecordId;
    }
    return splitRecords[0]?.id || null;
  }, [selectedSplitRecordId, splitRecords, searchParams]);

  // Keep selectedSplitRecordId synced if not set
  useEffect(() => {
    if (effectiveSelectedSplitRecordId && selectedSplitRecordId !== effectiveSelectedSplitRecordId) {
      setSelectedSplitRecordId(effectiveSelectedSplitRecordId);
    }
  }, [effectiveSelectedSplitRecordId, selectedSplitRecordId]);

  // Keyboard navigation up / down
  const handleSplitKeyDown = useCallback((e: KeyboardEvent) => {
    if (interfaceSettings.master.layoutType !== 'split') return;
    if (!splitRecords || splitRecords.length === 0) return;
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || (activeEl as HTMLElement).isContentEditable)) {
      return;
    }
    const currentIndex = splitRecords.findIndex(r => r.id === effectiveSelectedSplitRecordId);
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      const nextIndex = currentIndex < splitRecords.length - 1 ? currentIndex + 1 : 0;
      const nextRecord = splitRecords[nextIndex];
      if (nextRecord) {
        setSelectedSplitRecordId(nextRecord.id);
        setSearchParams(prev => {
          const next = new URLSearchParams(prev);
          next.set('recordId', nextRecord.id);
          return next;
        }, { replace: true });
      }
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : splitRecords.length - 1;
      const prevRecord = splitRecords[prevIndex];
      if (prevRecord) {
        setSelectedSplitRecordId(prevRecord.id);
        setSearchParams(prev => {
          const next = new URLSearchParams(prev);
          next.set('recordId', prevRecord.id);
          return next;
        }, { replace: true });
      }
    }
  }, [splitRecords, effectiveSelectedSplitRecordId, interfaceSettings.master.layoutType, setSearchParams]);

  useEffect(() => {
    if (interfaceSettings.master.layoutType === 'split') {
      window.addEventListener('keydown', handleSplitKeyDown);
      return () => window.removeEventListener('keydown', handleSplitKeyDown);
    }
  }, [interfaceSettings.master.layoutType, handleSplitKeyDown]);

  const getSplitStatusStyle = (statusStr: string) => {
    const s = (statusStr || '').toLowerCase();
    if (['done', 'completed', 'resolved', 'closed', 'approved'].some(k => s.includes(k))) {
      return {
        badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20',
        dot: 'bg-emerald-500'
      };
    }
    if (['in progress', 'active', 'progress', 'doing', 'working', 'in review', 'review'].some(k => s.includes(k))) {
      return {
        badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-500/20',
        dot: 'bg-indigo-500'
      };
    }
    if (['pending', 'blocked', 'hold', 'on hold', 'waiting', 'paused'].some(k => s.includes(k))) {
      return {
        badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20',
        dot: 'bg-amber-500'
      };
    }
    if (['cancelled', 'rejected', 'failed', 'declined', 'closed lost'].some(k => s.includes(k))) {
      return {
        badge: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border-rose-200/60 dark:border-rose-500/20',
        dot: 'bg-rose-500'
      };
    }
    return {
      badge: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
      dot: 'bg-zinc-400'
    };
  };

  const formatSplitTime = (dateStr?: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const renderSplitView = () => {
    return (
      <div key="layout-split" className="flex-1 w-full h-full min-h-0 flex relative overflow-hidden bg-zinc-100/50 dark:bg-zinc-950">
        {/* Left Sidebar: Record Navigator */}
        <div
          className={cn(
            "h-full flex flex-col shrink-0 bg-white dark:bg-zinc-900 transition-[width] duration-200 ease-out relative z-20",
            previewConfig?.designMode
              ? "w-full border-r-0"
              : isSidebarCollapsed
                ? "w-0 overflow-hidden border-r-0"
                : "w-80 lg:w-96 border-r border-zinc-200 dark:border-zinc-800"
          )}
        >
          {/* Unified Rail Header - Exactly h-[54px] to align 1:1 with RecordHeaderSurface on the right */}
          <div className="h-[54px] px-3.5 bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center gap-2 shrink-0 box-border w-full min-w-0">
            {/* Prominent Google-style Tonal Search Pill */}
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none" size={14} />
              <input
                type="text"
                placeholder={splitRecords.length > 0 ? `Search ${splitRecords.length} records...` : 'Search records...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {urlFilterField && urlFilterValue && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 shrink-0">
                <span>
                  {allFields.find((f: any) => f.id === urlFilterField)?.label || urlFilterField}: <strong>{urlFilterValue}</strong>
                </span>
                <button
                  type="button"
                  onClick={clearUrlDrilldownFilter}
                  className="p-0.5 rounded-full hover:bg-indigo-200/60 dark:hover:bg-indigo-500/30 cursor-pointer"
                  title="Clear metric breakdown filter"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-0.5 shrink-0">
              {splitRecords.length > 0 && (
                <button
                  type="button"
                  onClick={selection.isAllSelected || selection.isSomeSelected ? selection.clearSelection : selection.selectAll}
                  className={cn(
                    "w-7.5 h-7.5 flex items-center justify-center rounded-lg transition-colors cursor-pointer",
                    selection.isAllSelected || selection.isSomeSelected
                      ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                      : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                  title={
                    selection.isAllSelected
                      ? `Deselect all (${selection.selectedCount})`
                      : selection.isSomeSelected
                        ? `Clear selection (${selection.selectedCount}) • Esc`
                        : `Select all (${splitRecords.length}) • Ctrl/Shift+Click cards`
                  }
                >
                  {selection.isAllSelected ? (
                    <LucideIcons.CheckSquare size={15} />
                  ) : selection.isSomeSelected ? (
                    <LucideIcons.MinusSquare size={15} />
                  ) : (
                    <LucideIcons.Square size={15} />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(true)}
                className="w-7.5 h-7.5 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                title="Collapse sidebar"
              >
                <PanelLeftClose size={15} />
              </button>
            </div>
          </div>

          {/* Filter Bar Row - Exactly h-10 to align with Tab bar on the right */}
          <div className="h-10 px-3 border-b border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center shrink-0 box-border w-full min-w-0">
            <div className="grid grid-cols-3 gap-1 w-full min-w-0">
              {/* Status Filter Dropdown */}
              <select
                value={splitStatusFilter}
                onChange={(e) => setSplitStatusFilter(e.target.value)}
                className={cn(
                  "w-full min-w-0 rounded-lg px-2 py-1 text-[11px] font-medium focus:outline-none cursor-pointer truncate transition-colors border",
                  splitStatusFilter !== 'all'
                    ? "bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold"
                    : "bg-transparent border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200"
                )}
              >
                <option value="all">Status: All</option>
                {splitStatusOptions.map((opt: any) => {
                  const optVal = typeof opt === 'string' ? opt : opt.value || opt.label || opt.name;
                  const optLabel = typeof opt === 'string' ? opt : opt.label || opt.name || opt.value;
                  return (
                    <option key={optVal} value={optVal}>{optLabel}</option>
                  );
                })}
              </select>

              {/* Assignee Filter Dropdown */}
              <select
                value={splitAssigneeFilter}
                onChange={(e) => setSplitAssigneeFilter(e.target.value)}
                className={cn(
                  "w-full min-w-0 rounded-lg px-2 py-1 text-[11px] font-medium focus:outline-none cursor-pointer truncate transition-colors border",
                  splitAssigneeFilter !== 'all'
                    ? "bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold"
                    : "bg-transparent border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200"
                )}
              >
                <option value="all">Assignee: All</option>
                <option value="unassigned">Unassigned</option>
                {(members || []).map((m: any) => (
                  <option key={m.id} value={m.id}>{m.name || m.email}</option>
                ))}
              </select>

              {/* Sort Dropdown */}
              <select
                value={splitSortBy}
                onChange={(e) => setSplitSortBy(e.target.value as any)}
                className="w-full min-w-0 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 focus:outline-none cursor-pointer truncate transition-colors"
                title="Sort records"
              >
                <option value="created">Sort: Created</option>
                <option value="updated">Sort: Updated</option>
                <option value="title">Sort: Title</option>
                <option value="key">Sort: Key</option>
              </select>
            </div>
          </div>

          {/* Record Items List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
            {splitRecords.length === 0 && recordsLoading ? (
              <div className="space-y-1.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="p-3 border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 space-y-2 animate-pulse"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-4 w-16 rounded bg-zinc-100 dark:bg-zinc-800" />
                      <div className="h-4 w-14 rounded bg-zinc-100 dark:bg-zinc-800" />
                    </div>
                    <div className="h-3.5 w-4/5 rounded bg-zinc-100 dark:bg-zinc-800" />
                    <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800" />
                  </div>
                ))}
              </div>
            ) : splitRecords.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 rounded-full flex items-center justify-center mx-auto text-zinc-400">
                  <Search size={18} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">No records found</p>
                  <p className="text-[11px] text-zinc-500">Try adjusting your filters or search terms.</p>
                </div>
                {(searchQuery || splitStatusFilter !== 'all' || splitAssigneeFilter !== 'all') && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSplitStatusFilter('all');
                      setSplitAssigneeFilter('all');
                    }}
                    className="px-3 py-1 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {splitRecords.map((rec: any) => {
                  const isSelected = rec.id === effectiveSelectedSplitRecordId;
                  const isMultiSelected = selection.isSelected(rec.id);
                  const recTitle = getRecordTitle(rec);
                  const recKey = rec._record_key || rec.id.slice(0, 8);
                  const activeWf = moduleData?.workflow || (moduleData?.workflows && moduleData.workflows[0]) || null;
                  const wfNode = activeWf?.nodes?.find((n: any) => n.id === rec.workflowState?.currentNodeId);
                  const rawStatus = rec.status || wfNode?.name || (rec.data && rec.data.status) || (rec.workflowState?.currentNodeId) || 'Todo';
                  const statusStyle = getSplitStatusStyle(rawStatus);
                  const assignedMember = (members || []).find((m: any) => m.id === rec.assigneeId);
                  const timeAgo = formatSplitTime(rec.updatedAt || rec.createdAt);
                  const isStarred = (rec._starredUserIds || []).includes(resolvedCurrentUserId) || rec.is_starred || rec._is_starred || false;

                  const rules = interfaceSettings?.master?.formattingRules || moduleData?.interfaceSettings?.master?.formattingRules || moduleData?.formattingRules || (moduleData?.config as any)?.formattingRules;
                  const rowFmt = evaluateFormattingRules(rules, rec, visibilityContext, { targetType: 'row' });
                  const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;

                  const statusFmt = evaluateFormattingRules(rules, rec, visibilityContext, { targetType: 'column', targetId: 'status' });
                  const StatusIcon = statusFmt.hasMatch && statusFmt.iconName ? (LucideIcons as any)[statusFmt.iconName] : null;

                  return (
                    <div
                      key={rec.id}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          e.preventDefault();
                          e.stopPropagation();
                          const anchorId = lastSelectionAnchorRef.current ?? effectiveSelectedSplitRecordId;
                          if (anchorId != null) {
                            selection.selectRange(
                              anchorId,
                              rec.id,
                              splitRecords.map((r: any) => r.id),
                              e.metaKey || e.ctrlKey
                            );
                          } else {
                            selection.toggleRecord(rec.id);
                            lastSelectionAnchorRef.current = rec.id;
                          }
                          return;
                        }
                        if (e.metaKey || e.ctrlKey) {
                          e.stopPropagation();
                          selection.toggleRecord(rec.id);
                          lastSelectionAnchorRef.current = rec.id;
                          return;
                        }
                        lastSelectionAnchorRef.current = rec.id;
                        handleRecordClick(rec.id);
                      }}
                      className={cn(
                        "group p-3 rounded-none border transition-colors duration-150 ease-out cursor-pointer select-none relative",
                        isSelected && isMultiSelected
                          ? "bg-indigo-100/85 dark:bg-indigo-500/25 border-indigo-400 dark:border-indigo-400 ring-1 ring-inset ring-indigo-500/40 border-l-4 border-l-indigo-600 dark:border-l-indigo-400 shadow-xs dark:shadow-[0_0_20px_rgba(99,102,241,0.08)]"
                          : isSelected
                            ? "bg-indigo-50/85 dark:bg-indigo-500/[0.14] border-indigo-300/90 dark:border-indigo-500/50 border-l-4 border-l-indigo-600 dark:border-l-indigo-500 shadow-xs dark:shadow-[0_0_20px_rgba(99,102,241,0.08)]"
                            : isMultiSelected
                              ? "bg-indigo-100/75 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-400/80 ring-1 ring-inset ring-indigo-500/35 border-l-4 border-l-indigo-600 dark:border-l-indigo-400"
                              : rowFmt.hasMatch
                                ? cn("border-l-4", rowFmt.rowClassName)
                                : "pl-[15px] bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800/80",
                        !isSelected && !isMultiSelected && "hover:bg-zinc-50 dark:hover:bg-zinc-800/70 hover:border-zinc-300 dark:hover:border-zinc-700"
                      )}
                      style={!isSelected && rowFmt.hasMatch && Object.keys(rowFmt.customStyle).length > 0 ? rowFmt.customStyle : undefined}
                    >
                      <div className="relative space-y-1.5">
                        {/* Top Row: Key + Status + Time */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {RowIcon && <RowIcon size={13} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
                            <span className={cn(
                              "text-[10px] font-semibold px-1.5 py-0.5 rounded-md transition-all duration-200",
                              isSelected
                                ? "bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-bold shadow-2xs"
                                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                            )}>
                              {recKey}
                            </span>
                            <RecordListPresence
                              collaborators={getRecordCollaborators(rec.id, rec._record_key)}
                              compact
                            />
                            {rowFmt.hasMatch && rowFmt.badgeLabel && (
                              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 shrink-0">
                                {rowFmt.badgeLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={cn(
                              "flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-md border",
                              statusFmt.hasMatch && statusFmt.cellBadgeClassName
                                ? statusFmt.cellBadgeClassName
                                : statusStyle.badge
                            )}>
                              {StatusIcon ? (
                                <StatusIcon size={10} className={cn("shrink-0", statusFmt.iconColor)} />
                              ) : (
                                <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", statusStyle.dot)} />
                              )}
                              <span className="truncate max-w-[80px]">{rawStatus}</span>
                            </span>
                            {timeAgo && (
                              <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-medium shrink-0">
                                {timeAgo}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Middle Row: Title */}
                        <h4 className={cn(
                          "text-xs font-semibold leading-snug line-clamp-2 transition-colors duration-200",
                          isSelected ? "text-indigo-950 dark:text-white font-bold" : "text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white"
                        )}>
                          {recTitle}
                        </h4>

                        {/* Bottom Row: Assignee & Actions */}
                        <div className="flex items-center justify-between pt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 gap-1.5">
                          {assignedMember ? (
                            <div className="flex items-center gap-1.5 min-w-0 pr-1 truncate">
                              <UserAvatarWithPresence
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
                            <div className="flex items-center gap-1 text-zinc-400 italic min-w-0 pr-1 truncate">
                              <User size={11} />
                              <span>Unassigned</span>
                            </div>
                          )}

                          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                            <RecordActionsCell
                              record={rec}
                              onViewActivity={() => setActivityRecord(rec)}
                              onShare={() => setRecordToShare(rec)}
                              onDelete={() => setRecordToDelete(rec.id)}
                              onDuplicate={() => handleDuplicateRecord(rec)}
                              onMove={() => setRecordsToMove([rec])}
                              onToggleStar={() => handleToggleStar(rec)}
                              isStarred={isStarred}
                              onCopyKey={() => handleCopyRecordKey(rec)}
                              onCopyLink={() => handleCopyRecordLink(rec)}
                              onQuickStatus={(status) => handleQuickUpdateStatus(rec, status)}
                              onQuickAssign={(assigneeId) => handleQuickUpdateAssignee(rec, assigneeId)}
                              statusOptions={moduleStatusOptions}
                              members={members}
                              currentUserId={resolvedCurrentUserId}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>

        {/* Right Main Panel: Inline Record Detail (hidden in Module Studio List design mode) */}
        {!previewConfig?.designMode && (
        <div className="flex-1 h-full min-w-0 flex flex-col relative overflow-hidden bg-zinc-50 dark:bg-[#101010]">
          {/* Floating Expand Sidebar Button when collapsed */}
          {isSidebarCollapsed && (
            <button
              onClick={() => setIsSidebarCollapsed(false)}
              className="absolute left-4 top-4 z-40 p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-md hover:scale-105 transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              title="Expand record navigator"
            >
              <PanelLeftOpen size={16} />
              <span>Show Records</span>
            </button>
          )}

          {effectiveSelectedSplitRecordId ? (
            <div className="flex-1 w-full h-full min-h-0 overflow-hidden">
              <RecordDetailView
                key="split_detail_view"
                moduleIdProp={moduleId}
                recordIdProp={effectiveSelectedSplitRecordId}
                initialRecordProp={records.find(r => r.id === effectiveSelectedSplitRecordId)}
                isEmbedded={true}
                previewConfig={previewConfig}
                onRecordUpdate={handleEmbeddedRecordUpdate}
                onClose={() => {
                  setSelectedSplitRecordId(null);
                  if (!isPreview) {
                    queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
                  }
                }}
              />
            </div>
          ) : recordsLoading ? (
            <PageLoader variant="panel" label="Loading records..." className="h-full flex-1" />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl flex items-center justify-center text-zinc-400 shadow-xs">
                <Layout size={28} className="text-zinc-400" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                  No record selected
                </h3>
                <p className="text-xs text-zinc-500">
                  Select a record from the left sidebar to view its fields, workflow, and history, or create a new entry.
                </p>
              </div>
              <button
                onClick={() => {
                  const initialDefaults: any = {};
                  allFields.forEach((f: any) => {
                    const defVal = calculateDefaultValue(f, initialDefaults);
                    if (defVal !== undefined && defVal !== null && defVal !== '') {
                      initialDefaults[f.id] = defVal;
                    }
                  });
                  setNewEntryData(initialDefaults);
                  evaluateAllDataPopulationRules(initialDefaults);
                  setEditingRecord(null);
                  setShowNewEntryModal(true);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} />
                <span>Create Entry</span>
              </button>
            </div>
          )}
        </div>
        )}
      </div>
    );
  };

  const renderKanbanView = () => {
    const { stages, grouped } = kanbanConfig;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 shadow-2xs">
          <div className="flex items-center gap-3 flex-1 max-w-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
              <input 
                type="text" 
                placeholder="Filter board cards..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/60 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            {records.length > 0 && (
              <button
                type="button"
                onClick={selection.isAllSelected ? selection.clearSelection : selection.selectAll}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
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
                <span>{selection.isAllSelected ? 'Deselect All' : `Select All (${records.length})`}</span>
              </button>
            )}
            <div className="text-[11px] font-medium text-zinc-400 hidden sm:block">
              {records.length} {records.length === 1 ? 'record' : 'records'} across {stages.length} stages
            </div>
          </div>
        </div>

        <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
          {stages.map((stage: string) => {
            const cards = grouped[stage] || [];
            return (
              <div 
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const rId = e.dataTransfer.getData('text/plain');
                  if (rId) handleMoveCard(rId, stage);
                }}
                className="bg-zinc-50/90 dark:bg-zinc-900/40 border border-zinc-200/70 dark:border-zinc-800/70 rounded-2xl p-3.5 flex flex-col min-h-[500px] w-[300px] shrink-0"
              >
                <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-zinc-200/60 dark:border-zinc-800/60">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-100 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    {stage}
                  </span>
                  <span className="px-2 py-0.5 bg-zinc-200/70 dark:bg-zinc-800 rounded-md text-[10px] font-bold text-zinc-600 dark:text-zinc-400">
                    {cards.length}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[620px] pr-1 custom-scrollbar">
                  {cards.map(record => {
                    const isSelected = selection.isSelected(record.id);
                    return (
                    <div 
                      key={record.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', record.id)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey) {
                          e.stopPropagation();
                          selection.toggleRecord(record.id);
                          return;
                        }
                        handleRecordClick(record.id);
                      }}
                      className={cn(
                        "p-3.5 bg-white dark:bg-zinc-900 border rounded-xl cursor-grab active:cursor-grabbing hover:shadow-sm transition-all group relative space-y-2.5",
                        isSelected
                          ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/20"
                          : "border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-500/40 dark:hover:border-indigo-500/40"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className={cn(
                              "transition-opacity cursor-pointer p-0.5 shrink-0 -ml-0.5",
                              isSelected
                                ? "opacity-100"
                                : selection.selectedCount > 0
                                  ? "opacity-60 hover:opacity-100"
                                  : "opacity-0 group-hover:opacity-100"
                            )}
                            onClick={(e) => {
                              e.stopPropagation();
                              selection.toggleRecord(record.id);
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
                          <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500">
                            {record._record_key || `#${String(record.id || '').slice(-6)}`}
                          </span>
                          <RecordListPresence
                            collaborators={getRecordCollaborators(record.id, record._record_key)}
                            compact
                          />
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecordToShare(record);
                            }}
                            className="p-1 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-zinc-400 hover:text-indigo-500 rounded cursor-pointer transition-colors"
                            title="Share Record"
                          >
                            <Share2 size={12} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecordToDelete(record.id);
                            }}
                            className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-zinc-400 hover:text-rose-500 rounded cursor-pointer transition-colors"
                            title="Delete Record"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-zinc-900 dark:text-white leading-relaxed">
                          {getRecordTitle(record)}
                        </p>
                        {displayFields.slice(1, 3).map((f: any) => {
                          const val = record[f.id] || record[f.name];
                          if (val === undefined || val === null || val === '') return null;
                          
                          if (
                            f.type === 'party' ||
                            f.targetPlatformModuleId === 'people-organisations' ||
                            f.platformEntity === 'people-organisations' ||
                            f.platformEntity === 'directory'
                          ) {
                            return (
                              <div key={f.id} className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-medium truncate">
                                <span className="font-bold text-zinc-500">{f.label}:</span>
                                <PartyEntityBadge partyId={String(val)} size="xs" />
                              </div>
                            );
                          }

                          if (f.type === 'user') {
                            const resolvedUser = members?.find((m: any) => m.id === val);
                            return (
                              <div key={f.id} className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-medium truncate">
                                <span className="font-bold text-zinc-500">{f.label}:</span>
                                <div className="flex items-center gap-1 min-w-0">
                                  {resolvedUser ? (
                                    <>
                                      <div className={cn(
                                        "w-4 h-4 rounded-full flex items-center justify-center overflow-hidden shrink-0 border border-zinc-200/50 dark:border-zinc-800/50",
                                        resolvedUser.isSynthetic 
                                          ? "bg-indigo-500/10 text-indigo-600" 
                                          : "bg-zinc-100 text-zinc-600"
                                      )}>
                                        {resolvedUser.avatarUrl ? (
                                          <img src={resolvedUser.avatarUrl} alt={resolvedUser.name} className="w-full h-full object-cover" />
                                        ) : (
                                          resolvedUser.isSynthetic ? <LucideIcons.Bot size={8} /> : <LucideIcons.User size={8} />
                                        )}
                                      </div>
                                      <span className="text-zinc-700 dark:text-zinc-300 font-bold truncate">{resolvedUser.name}</span>
                                    </>
                                  ) : (
                                    <span className="text-zinc-500 truncate">{val}</span>
                                  )}
                                </div>
                              </div>
                            );
                          }
                          
                          return (
                            <p key={f.id} className="text-[10px] text-zinc-400 font-medium truncate">
                              <span className="font-bold text-zinc-500">{f.label}:</span> {val}
                            </p>
                          );
                        })}
                      </div>

                      {/* Next Step & SLA Pill on Kanban Card */}
                      {(() => {
                        const activeWorkflow = moduleData?.workflow || (moduleData?.workflows && moduleData.workflows[0]) || null;
                        const slaStatus = resolveRecordSlaStatus(record);
                        const res = activeWorkflow ? resolveRecordNextStep(record, activeWorkflow, allFields) : null;
                        if (!res?.primaryAction && !res?.isCompleted && slaStatus.level === 'NONE') return null;

                        return (
                          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/50 flex items-center justify-between gap-1 text-[10px]">
                            {res?.isCompleted ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                                <LucideIcons.Check size={11} className="stroke-[2.5]" />
                                <span>Completed</span>
                              </span>
                            ) : res?.primaryAction ? (
                              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 max-w-full truncate" title={res.primaryAction.label}>
                                <LucideIcons.ArrowRight size={10} className="shrink-0" />
                                <span className="text-zinc-400 dark:text-zinc-500 font-semibold">Next:</span>
                                <span className="font-bold truncate">{res.primaryAction.label}</span>
                              </span>
                            ) : null}

                            {slaStatus.level !== 'NONE' && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0 ml-auto border",
                                  slaStatus.level === 'OVERDUE'
                                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                                    : slaStatus.level === 'TODAY'
                                    ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                                )}
                                title={slaStatus.label}
                              >
                                <span className={cn(
                                  "w-1.5 h-1.5 rounded-full shrink-0",
                                  slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                                )} />
                                <span className="truncate max-w-[85px]">{slaStatus.label}</span>
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex justify-end gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/50">
                        {stages.indexOf(stage) > 0 && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              const prevStage = stages[stages.indexOf(stage) - 1];
                              handleMoveCard(record.id, prevStage);
                            }}
                            className="p-1 text-[10px] font-black text-zinc-400 hover:text-indigo-500 uppercase"
                            title="Move Left"
                          >
                            ←
                          </button>
                        )}
                        {stages.indexOf(stage) < stages.length - 1 && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextStage = stages[stages.indexOf(stage) + 1];
                              handleMoveCard(record.id, nextStage);
                            }}
                            className="p-1 text-[10px] font-black text-zinc-400 hover:text-indigo-500 uppercase"
                            title="Move Right"
                          >
                            →
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  })}
                  {cards.length === 0 && (
                    <div className="h-28 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-center text-zinc-400 text-[10px] font-bold uppercase">
                      Empty column
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderPipelineView = () => {
    const { stages, valueFieldId, dateFieldId, grouped, columnTotals } = pipelineConfig;

    const formatCurrency = (val: any) => {
      const parsed = parseFloat(val);
      if (isNaN(parsed)) return '$0';
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0
      }).format(parsed);
    };

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-4 shadow-sm">
          <div className="flex items-center gap-4 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
              <input 
                type="text" 
                placeholder="Filter pipeline deals..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            {filteredRecords.length > 0 && (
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
            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest hidden md:block">
              Value Source: <span className="text-indigo-500 font-black">{allFields.find(f => f.id === valueFieldId)?.label || 'None (Count Only)'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-6 overflow-x-auto pb-4 custom-scrollbar">
          {stages.map((stage: string) => {
            const cards = grouped[stage] || [];
            const totalValue = columnTotals[stage] || 0;
            return (
              <div 
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const rId = e.dataTransfer.getData('text/plain');
                  if (rId) handleMovePipelineCard(rId, stage);
                }}
                className="bg-zinc-50 dark:bg-zinc-900/20 border border-zinc-200/50 dark:border-zinc-800/50 rounded-[2rem] p-4 flex flex-col min-h-[550px] w-full md:w-[280px] shrink-0"
              >
                {/* Column Header */}
                <div className="mb-4 pb-3 border-b border-zinc-200/50 dark:border-zinc-800/50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-indigo-500" />
                      {stage}
                    </span>
                    <span className="px-2 py-0.5 bg-zinc-200/50 dark:bg-zinc-800/50 rounded-full text-[9px] font-bold text-zinc-500">
                      {cards.length}
                    </span>
                  </div>
                  {valueFieldId && (
                    <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 font-mono tracking-tight">
                      {formatCurrency(totalValue)}
                    </div>
                  )}
                </div>

                {/* Cards List */}
                <div className="flex-1 space-y-3.5 overflow-y-auto max-h-[500px] pr-1 custom-scrollbar">
                  {cards.map(record => {
                    const value = record[valueFieldId];
                    const dateVal = record[dateFieldId];
                    const assignee = members?.find((m: any) => m.id === record.assigneeId);
                    const isSelected = selection.isSelected(record.id);

                    return (
                      <div 
                        key={record.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', record.id)}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey) {
                            e.stopPropagation();
                            selection.toggleRecord(record.id);
                            return;
                          }
                          handleRecordClick(record.id);
                        }}
                        className={cn(
                          "p-5 bg-white dark:bg-zinc-900 border rounded-2xl cursor-grab active:cursor-grabbing hover:shadow-lg transition-all group relative space-y-3.5",
                          isSelected
                            ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/20"
                            : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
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
                                selection.toggleRecord(record.id);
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
                            <RecordListPresence
                              collaborators={getRecordCollaborators(record.id, record._record_key)}
                              compact
                            />
                          </div>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setRecordToShare(record);
                              }}
                              className="p-1 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-zinc-400 hover:text-indigo-500 rounded cursor-pointer transition-colors"
                              title="Share Record"
                            >
                              <Share2 size={11} />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setRecordToDelete(record.id);
                              }}
                              className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-zinc-400 hover:text-rose-500 rounded cursor-pointer transition-colors"
                              title="Delete Record"
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>
                        </div>
                        
                        <div className="space-y-1">
                          <p className="text-xs font-black text-zinc-900 dark:text-white leading-snug">
                            {getRecordTitle(record)}
                          </p>
                          {valueFieldId && value !== undefined && value !== null && (
                            <p className="text-sm font-black font-mono text-zinc-800 dark:text-zinc-200">
                              {formatCurrency(value)}
                            </p>
                          )}
                          {dateFieldId && dateVal && (
                            <p className="text-[9px] font-bold text-zinc-400 font-mono">
                              Close: {new Date(dateVal).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' })}
                            </p>
                          )}
                        </div>

                        {/* Card Footer Assignee */}
                        <div className="flex items-center justify-between pt-2.5 border-t border-zinc-100 dark:border-zinc-800/60">
                          <div className="flex items-center gap-1">
                            {assignee ? (
                              <div className={cn(
                                "w-4 h-4 rounded-full flex items-center justify-center overflow-hidden shrink-0 border border-zinc-200/50 dark:border-zinc-800/50",
                                assignee.isSynthetic 
                                  ? "bg-indigo-500/10 text-indigo-600" 
                                  : "bg-zinc-100 text-zinc-600"
                              )}>
                                {assignee.avatarUrl ? (
                                  <img src={assignee.avatarUrl} alt={assignee.name} className="w-full h-full object-cover" />
                                ) : (
                                  assignee.isSynthetic ? <LucideIcons.Bot size={8} /> : <LucideIcons.User size={8} />
                                )}
                              </div>
                            ) : (
                              <div className="w-4 h-4 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center border border-zinc-200/30">
                                <LucideIcons.User size={8} className="text-zinc-400" />
                              </div>
                            )}
                            <span className="text-[9px] text-zinc-400 font-bold truncate max-w-[80px]">
                              {assignee?.name || 'Unassigned'}
                            </span>
                          </div>
                          
                          <div className="flex gap-1">
                            {stages.indexOf(stage) > 0 && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const prevStage = stages[stages.indexOf(stage) - 1];
                                  handleMovePipelineCard(record.id, prevStage);
                                }}
                                className="p-0.5 text-[9px] font-black text-zinc-400 hover:text-indigo-500"
                                title="Move Stage Back"
                              >
                                ←
                              </button>
                            )}
                            {stages.indexOf(stage) < stages.length - 1 && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextStage = stages[stages.indexOf(stage) + 1];
                                  handleMovePipelineCard(record.id, nextStage);
                                }}
                                className="p-0.5 text-[9px] font-black text-zinc-400 hover:text-indigo-500"
                                title="Move Stage Next"
                              >
                                →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {cards.length === 0 && (
                    <div className="h-24 border border-dashed border-zinc-200 dark:border-zinc-800/80 rounded-2xl flex items-center justify-center text-zinc-400 text-[9px] font-black uppercase tracking-wider">
                      No deals
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderCalendarView = () => {
    const { 
      year, 
      month, 
      firstDayIndex, 
      numDays, 
      dateFieldId, 
      enableHoldBadges,
      enableSlotBooking,
      weekDates, 
      yearRecordsMap, 
      monthRecordsMap, 
      weekRecordsMap, 
      dayRecords, 
      hourlyRecords, 
      allDayRecords 
    } = calendarData;

    const getMonthDaysGrid = (y: number, m: number) => {
      const firstDay = new Date(y, m, 1).getDay();
      const numD = new Date(y, m + 1, 0).getDate();
      const grid = [];
      for (let i = 0; i < firstDay; i++) {
        grid.push(null);
      }
      for (let d = 1; d <= numD; d++) {
        grid.push(d);
      }
      return grid;
    };

    const formatWeekRange = () => {
      const start = weekDates[0];
      const end = weekDates[6];
      if (start.getMonth() === end.getMonth()) {
        return `${monthNames[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`;
      } else if (start.getFullYear() === end.getFullYear()) {
        return `${monthNames[start.getMonth()].slice(0, 3)} ${start.getDate()} – ${monthNames[end.getMonth()].slice(0, 3)} ${end.getDate()}, ${start.getFullYear()}`;
      } else {
        return `${monthNames[start.getMonth()].slice(0, 3)} ${start.getDate()}, ${start.getFullYear()} – ${monthNames[end.getMonth()].slice(0, 3)} ${end.getDate()}, ${end.getFullYear()}`;
      }
    };

    const getHeaderTitle = () => {
      if (calendarViewMode === 'year') {
        return `${year}`;
      } else if (calendarViewMode === 'month') {
        return `${monthNames[month]} ${year}`;
      } else if (calendarViewMode === 'week') {
        return formatWeekRange();
      } else {
        // day view
        return `${monthNames[currentDate.getMonth()]} ${currentDate.getDate()}, ${currentDate.getFullYear()}`;
      }
    };

    const handlePrev = () => {
      if (calendarViewMode === 'year') {
        setCurrentDate(new Date(year - 1, month, 1));
      } else if (calendarViewMode === 'month') {
        setCurrentDate(new Date(year, month - 1, 1));
      } else if (calendarViewMode === 'week') {
        const d = new Date(currentDate);
        d.setDate(d.getDate() - 7);
        setCurrentDate(d);
      } else if (calendarViewMode === 'day') {
        const d = new Date(currentDate);
        d.setDate(d.getDate() - 1);
        setCurrentDate(d);
      }
    };

    const handleNext = () => {
      if (calendarViewMode === 'year') {
        setCurrentDate(new Date(year + 1, month, 1));
      } else if (calendarViewMode === 'month') {
        setCurrentDate(new Date(year, month + 1, 1));
      } else if (calendarViewMode === 'week') {
        const d = new Date(currentDate);
        d.setDate(d.getDate() + 7);
        setCurrentDate(d);
      } else if (calendarViewMode === 'day') {
        const d = new Date(currentDate);
        d.setDate(d.getDate() + 1);
        setCurrentDate(d);
      }
    };

    const handleToday = () => {
      setCurrentDate(new Date());
    };

    const renderYearView = () => {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-in fade-in duration-300">
          {monthNames.map((mName, mIdx) => {
            const monthDays = getMonthDaysGrid(year, mIdx);
            const dayMap = yearRecordsMap[mIdx] || {};
            const monthRecordsCount = Object.values(dayMap).reduce((sum, list) => sum + (list?.length || 0), 0);

            return (
              <div 
                key={mName}
                onClick={() => {
                  setCurrentDate(new Date(year, mIdx, 1));
                  setCalendarViewMode('month');
                }}
                className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between min-h-[180px]"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-black uppercase tracking-wider text-zinc-900 dark:text-white group-hover:text-indigo-500 transition-colors">
                    {mName}
                  </span>
                  {monthRecordsCount > 0 && (
                    <span className="text-[10px] font-black text-indigo-500 bg-indigo-500/10 px-2 py-0.5 rounded-full">
                      {monthRecordsCount} {monthRecordsCount === 1 ? 'record' : 'records'}
                    </span>
                  )}
                </div>
                
                <div className="grid grid-cols-7 gap-1 flex-1 items-center justify-items-center">
                  {monthDays.map((dayVal, idx) => {
                    if (dayVal === null) {
                      return <div key={idx} className="w-2.5 h-2.5 rounded-sm bg-transparent" />;
                    }
                    const hasRecords = dayMap[dayVal]?.length > 0;
                    return (
                      <div 
                        key={idx} 
                        title={hasRecords ? `${dayMap[dayVal].length} records on ${mName} ${dayVal}` : undefined}
                        className={cn(
                          "w-2.5 h-2.5 rounded-sm transition-all duration-300",
                          hasRecords 
                            ? "bg-indigo-500 dark:bg-indigo-400 shadow-[0_0_6px_rgba(99,102,241,0.5)] scale-110" 
                            : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      );
    };

    const renderMonthView = () => {
      const daysInWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const cells = [];
      for (let i = 0; i < firstDayIndex; i++) {
        cells.push(null);
      }
      for (let d = 1; d <= numDays; d++) {
        cells.push(d);
      }

      return (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] overflow-hidden shadow-sm animate-in fade-in duration-300">
          <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
            {daysInWeek.map(day => (
              <div key={day} className="py-4 text-center text-[10px] font-black text-zinc-400 uppercase tracking-wider">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-zinc-200 dark:divide-zinc-800">
            {cells.map((day, idx) => {
              const dayRecordsList = day ? (monthRecordsMap[day] || []) : [];
              return (
                <div 
                  key={idx} 
                  onClick={() => {
                    if (day) {
                      setCurrentDate(new Date(year, month, day));
                      setCalendarViewMode('day');
                    }
                  }}
                  className={cn(
                    "min-h-[120px] p-2.5 flex flex-col space-y-2 transition-colors cursor-pointer hover:bg-zinc-50/50 dark:hover:bg-zinc-800/10 group/cell",
                    !day ? "bg-zinc-50/30 dark:bg-zinc-950/10 cursor-default" : "bg-white dark:bg-zinc-900"
                  )}
                >
                  {day && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className={cn(
                          "text-xs font-bold font-mono",
                          new Date().getDate() === day && new Date().getMonth() === month && new Date().getFullYear() === year
                            ? "w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-black"
                            : "text-zinc-500"
                        )}>
                          {day}
                        </span>
                        {dayRecordsList.length > 0 && (
                          <span className="text-[9px] font-black text-indigo-500 bg-indigo-500/10 px-1.5 py-0.5 rounded-full">
                            {dayRecordsList.length}
                          </span>
                        )}
                      </div>

                      {enableSlotBooking && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowNewEntryModal(true);
                          }}
                          className="opacity-0 group-hover/cell:opacity-100 transition-opacity text-[9px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-1.5 py-0.5 rounded-md flex items-center gap-0.5 cursor-pointer shadow-xs"
                          title="Quick Book on this date"
                        >
                          <Plus size={10} />
                          <span>Book</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[90px] custom-scrollbar pr-0.5">
                    {dayRecordsList.map((record, rIdx) => {
                      const meta = record._calendarMeta;
                      const isHeld = meta?.isHeld && enableHoldBadges;
                      const isMulti = meta?.isMultiDay;

                      return (
                        <div key={`${record.id}-${rIdx}`} className="space-y-0.5">
                          <div 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRecordClick(record.id);
                            }}
                            className={cn(
                              "px-2 py-1 text-[9px] font-bold truncate cursor-pointer transition-all flex items-center justify-between group/rec shadow-xs",
                              isHeld
                                ? "bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 rounded-lg animate-pulse"
                                : isMulti
                                  ? meta.isStart
                                    ? "bg-indigo-600 text-white rounded-l-lg rounded-r-xs border border-indigo-700"
                                    : meta.isEnd
                                      ? "bg-indigo-700 text-white rounded-r-lg rounded-l-xs border border-indigo-800"
                                      : "bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border-y border-indigo-500/30 rounded-none font-medium"
                                  : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-200"
                            )}
                          >
                            <span className="truncate flex items-center gap-1">
                              {isHeld && <span className="text-[8px]">⏳</span>}
                              {isMulti && meta.isStart && <span className="text-[8px] opacity-75">● In:</span>}
                              {isMulti && meta.isMiddle && <span className="text-[8px] opacity-75">↔</span>}
                              {isMulti && meta.isEnd && <span className="text-[8px] opacity-75">⇥ Out:</span>}
                              {getRecordTitle(record)}
                            </span>
                            {isHeld && (
                              <span className="text-[7px] font-black uppercase tracking-wider bg-amber-500/20 px-1 py-0.2 rounded text-amber-600 dark:text-amber-300">
                                Hold
                              </span>
                            )}
                          </div>

                          {meta?.hasBuffer && (
                            <div className="text-[8px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-dashed border-amber-500/30 rounded px-1.5 py-0.5 flex items-center gap-1">
                              <span>🧹 Turnover Buffer</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    };

    const renderWeekView = () => {
      const daysInWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      
      return (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] overflow-hidden shadow-sm animate-in fade-in duration-300">
          <div className="grid grid-cols-7 divide-x divide-zinc-200 dark:divide-zinc-800">
            {weekDates.map((wDate, idx) => {
              const dayRecordsList = weekRecordsMap[idx] || [];
              const isToday = wDate.getDate() === new Date().getDate() &&
                              wDate.getMonth() === new Date().getMonth() &&
                              wDate.getFullYear() === new Date().getFullYear();
              
              return (
                <div key={idx} className="flex flex-col min-h-[500px]">
                  {/* Day Header */}
                  <div 
                    onClick={() => {
                      setCurrentDate(wDate);
                      setCalendarViewMode('day');
                    }}
                    className={cn(
                      "p-4 text-center border-b border-zinc-200 dark:border-zinc-800 cursor-pointer hover:bg-zinc-50/50 dark:hover:bg-zinc-800/10 transition-colors",
                      isToday ? "bg-indigo-50/5" : "bg-zinc-50/20 dark:bg-zinc-900/20"
                    )}
                  >
                    <div className="text-[10px] font-black text-zinc-400 uppercase tracking-wider mb-1">
                      {daysInWeek[idx].slice(0, 3)}
                    </div>
                    <div className={cn(
                      "text-lg font-black font-mono inline-flex items-center justify-center w-8 h-8 rounded-full",
                      isToday ? "bg-indigo-600 text-white shadow-sm shadow-indigo-500/25" : "text-zinc-900 dark:text-white"
                    )}>
                      {wDate.getDate()}
                    </div>
                  </div>

                  {/* Day Records Body */}
                  <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[400px] custom-scrollbar bg-white dark:bg-zinc-900">
                    {dayRecordsList.map(record => (
                      <div 
                        key={record.id}
                        onClick={() => handleRecordClick(record.id)}
                        className="p-4 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md transition-all cursor-pointer space-y-2 group"
                      >
                        <p className="text-[11px] font-bold text-zinc-900 dark:text-white leading-relaxed truncate">
                          {getRecordTitle(record)}
                        </p>
                        
                        {displayFields[1] && (
                          <p className="text-[9px] text-zinc-400 font-medium truncate">
                            <span className="font-bold text-zinc-500">{displayFields[1].label}:</span> {record[displayFields[1].id] || record[displayFields[1].name]}
                          </p>
                        )}
                      </div>
                    ))}
                    {dayRecordsList.length === 0 && (
                      <div className="h-20 border border-dashed border-zinc-200 dark:border-zinc-800/80 rounded-2xl flex items-center justify-center text-zinc-400 text-[9px] font-bold uppercase tracking-wider">
                        No records
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    };

    const renderDayView = () => {
      const hours = Array.from({ length: 11 }, (_, i) => i + 8); // 8 to 18

      return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-300">
          {/* Left panel: Hourly Schedule */}
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] p-6 shadow-sm space-y-6">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white border-b border-zinc-100 dark:border-zinc-800 pb-3">
              Daily Schedule
            </h4>
            
            <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
              {/* All Day Slots */}
              {allDayRecords.length > 0 && (
                <div className="flex gap-4 border-b border-zinc-100 dark:border-zinc-800/50 pb-4">
                  <div className="w-16 shrink-0 text-right">
                    <span className="text-[10px] font-black text-indigo-500 uppercase tracking-wider bg-indigo-500/10 px-2 py-0.5 rounded-full">
                      All Day
                    </span>
                  </div>
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {allDayRecords.map(record => (
                      <div 
                        key={record.id}
                        onClick={() => handleRecordClick(record.id)}
                        className="p-3 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition-all flex items-center justify-between"
                      >
                        <span className="text-[11px] font-bold text-zinc-900 dark:text-white truncate flex-1">
                          {getRecordTitle(record)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hourly Slots */}
              {hours.map(hour => {
                const hourRecords = hourlyRecords[hour] || [];
                const isAm = hour < 12;
                const hourLabel = `${hour === 12 ? 12 : hour % 12}:00 ${isAm ? 'AM' : 'PM'}`;

                return (
                  <div key={hour} className="flex gap-4 items-start min-h-[48px]">
                    <div className="w-16 shrink-0 text-right pt-1">
                      <span className="text-[10px] font-mono font-bold text-zinc-400">
                        {hourLabel}
                      </span>
                    </div>
                    <div className="flex-1 border-t border-zinc-100 dark:border-zinc-800/60 pt-2">
                      {hourRecords.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {hourRecords.map(record => (
                            <div 
                              key={record.id}
                              onClick={() => handleRecordClick(record.id)}
                              className="p-3 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition-all flex items-center justify-between group"
                            >
                              <span className="text-[11px] font-bold text-zinc-900 dark:text-white truncate flex-1">
                                {getRecordTitle(record)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[9px] text-zinc-300 dark:text-zinc-700 italic pt-1 uppercase tracking-wider font-semibold">
                          Free slot
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right panel: Record Index */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] p-6 shadow-sm space-y-6 flex flex-col max-h-[675px]">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white">
                Records Summary
              </h4>
              <span className="text-[10px] font-black text-indigo-500 bg-indigo-500/10 px-2 py-0.5 rounded-full">
                {dayRecords.length} {dayRecords.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1.5 custom-scrollbar">
              {dayRecords.map(record => (
                <div 
                  key={record.id}
                  onClick={() => handleRecordClick(record.id)}
                  className="p-5 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md transition-all cursor-pointer space-y-3 group"
                >
                  <div className="flex items-center justify-end">
                    <span className="text-[9px] font-bold text-zinc-400 font-mono">
                      {new Date(record[dateFieldId] || record.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs font-black text-zinc-900 dark:text-white leading-relaxed">
                    {getRecordTitle(record)}
                  </p>
                  
                  {displayFields.slice(1, 4).map((f: any) => {
                    const val = record[f.id] || record[f.name];
                    if (val === undefined || val === null || val === '') return null;
                    
                    if (f.type === 'user') {
                      const resolvedUser = members?.find((m: any) => m.id === val);
                      return (
                        <div key={f.id} className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-semibold">
                          <span className="text-zinc-500">{f.label}:</span>
                          <span className="text-zinc-700 dark:text-zinc-300 font-bold">{resolvedUser?.name || val}</span>
                        </div>
                      );
                    }
                    return (
                      <p key={f.id} className="text-[10px] text-zinc-400 font-semibold truncate">
                        <span className="text-zinc-500">{f.label}:</span> {val}
                      </p>
                    );
                  })}
                </div>
              ))}
              {dayRecords.length === 0 && (
                <div className="h-full border border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl flex flex-col items-center justify-center p-8 text-center text-zinc-400 space-y-2 py-20">
                  <LucideIcons.Calendar size={28} className="text-zinc-300 dark:text-zinc-700" />
                  <span className="text-[10px] font-black uppercase tracking-wider">No scheduled records</span>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <button 
              onClick={handlePrev}
              className="p-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-xl border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              <LucideIcons.ChevronLeft size={16} />
            </button>
            <h3 className="text-base font-black uppercase tracking-wider text-zinc-900 dark:text-white min-w-[150px] text-center">
              {getHeaderTitle()}
            </h3>
            <button 
              onClick={handleNext}
              className="p-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-xl border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              <LucideIcons.ChevronRight size={16} />
            </button>
            <button 
              onClick={handleToday}
              className="px-4 py-2 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700/80 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-black uppercase tracking-wider rounded-xl border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              Today
            </button>
          </div>
          <div className="flex items-center gap-4 self-end sm:self-center">
            <div className="flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-2xl border border-zinc-200/50 dark:border-zinc-700/50">
              {(['year', 'month', 'week', 'day'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setCalendarViewMode(mode)}
                  className={cn(
                    "px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all",
                    calendarViewMode === mode 
                      ? "bg-white dark:bg-zinc-900 text-indigo-500 shadow-sm border border-zinc-200/50 dark:border-zinc-800/50" 
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
            <div className="hidden md:block text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
              Date source: <span className="text-indigo-500 font-black">{allFields.find(f => f.id === dateFieldId)?.label || 'Created Date'}</span>
            </div>
          </div>
        </div>

        {/* View Mode Router */}
        {calendarViewMode === 'year' && renderYearView()}
        {calendarViewMode === 'month' && renderMonthView()}
        {calendarViewMode === 'week' && renderWeekView()}
        {calendarViewMode === 'day' && renderDayView()}
      </div>
    );
  };

  const LeafletMapWrapper = ({
    records,
    interfaceSettings,
    handleRecordClick,
    displayFields
  }: any) => {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<L.Map | null>(null);
    const markersRef = useRef<L.Marker[]>([]);
    const [selectedRecord, setSelectedRecord] = useState<any>(null);
    const [mapSearch, setMapSearch] = useState('');
    
    // Coordinate cache to avoid hitting Nominatim rate limits/network delays on every render
    const [coordsCache, setCoordsCache] = useState<Record<string, [number, number]>>({});
    const [loadingGeocode, setLoadingGeocode] = useState(false);

    // Address field ID
    const addressFieldId = interfaceSettings.master.mapAddressFieldId || '_record_key';

    // 1. Dynamic CSS injection
    useEffect(() => {
      const linkId = 'leaflet-css-link';
      if (!document.getElementById(linkId)) {
        const link = document.createElement('link');
        link.id = linkId;
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
    }, []);

    // 2. Geocoding helper
    const geocodeAddress = async (addressText: string, recordId: string): Promise<[number, number]> => {
      // Check cache
      if (coordsCache[recordId]) return coordsCache[recordId];
      
      // Deterministic fallback (San Francisco center by default, offset based on hash of recordId)
      const getFallback = (): [number, number] => {
        let hash = 0;
        for (let i = 0; i < recordId.length; i++) {
          hash = recordId.charCodeAt(i) + ((hash << 5) - hash);
        }
        const latOffset = (hash % 1000) / 15000;
        const lngOffset = ((hash >> 3) % 1000) / 15000;
        return [37.7749 + latOffset, -122.4194 + lngOffset]; // San Francisco area
      };

      if (!addressText || addressText === '-' || addressText === recordId) {
        return getFallback();
      }

      // Try Nominatim API
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(addressText)}`;
        const res = await fetch(url, {
          headers: {
            'Accept-Language': 'en'
          }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.length > 0) {
            const lat = parseFloat(data[0].lat);
            const lng = parseFloat(data[0].lon);
            const coords: [number, number] = [lat, lng];
            setCoordsCache(prev => ({ ...prev, [recordId]: coords }));
            return coords;
          }
        }
      } catch (e) {
        console.warn("Geocoding failed, using deterministic fallback", e);
      }

      const fallback = getFallback();
      setCoordsCache(prev => ({ ...prev, [recordId]: fallback }));
      return fallback;
    };

    // 3. Geocode all records
    useEffect(() => {
      const geocodeAll = async () => {
        setLoadingGeocode(true);
        for (const record of records) {
          const addressText = record[addressFieldId] || record._record_key || '';
          await geocodeAddress(addressText, record.id);
        }
        setLoadingGeocode(false);
      };
      geocodeAll();
    }, [records, addressFieldId]);

    // 4. Initialize Map
    useEffect(() => {
      if (!mapContainerRef.current) return;
      
      // Create map centered in San Francisco
      const map = L.map(mapContainerRef.current).setView([37.7749, -122.4194], 13);
      mapRef.current = map;

      // Add clean tiles (Voyager dark/light matching dashboard)
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
      }).addTo(map);

      return () => {
        map.remove();
        mapRef.current = null;
      };
    }, []);

    // 5. Update Markers when coordinates are geocoded
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      // Clear previous markers
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];

      const bounds: [number, number][] = [];

      records.forEach((record: any) => {
        const coords = coordsCache[record.id];
        if (!coords) return;

        bounds.push(coords);

        // Create styled divIcon marker
        const markerHtml = `
          <div class="relative flex items-center justify-center">
            <div class="w-8 h-8 rounded-full bg-indigo-600/20 animate-ping absolute"></div>
            <div class="w-6 h-6 rounded-full bg-white dark:bg-zinc-900 border-2 border-indigo-600 shadow-lg flex items-center justify-center relative z-10">
              <div class="w-2.5 h-2.5 rounded-full bg-indigo-600"></div>
            </div>
          </div>
        `;

        const customIcon = L.divIcon({
          html: markerHtml,
          className: 'custom-map-marker-icon',
          iconSize: [32, 32],
          iconAnchor: [16, 16]
        });

        const marker = L.marker(coords, { icon: customIcon }).addTo(map);
        markersRef.current.push(marker);

        // Marker click popup
        marker.on('click', () => {
          setSelectedRecord(record);
          map.setView(coords, Math.max(map.getZoom(), 15));
        });
      });

      // Auto-fit bounds if we have markers
      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
      }
    }, [records, coordsCache]);

    const filteredList = useMemo(() => {
      if (!mapSearch) return records;
      const query = mapSearch.toLowerCase();
      return records.filter((r: any) => 
        String(r._record_key || '').toLowerCase().includes(query) ||
        String(r[addressFieldId] || '').toLowerCase().includes(query)
      );
    }, [records, mapSearch, addressFieldId]);

    const handlePanToRecord = (record: any) => {
      const coords = coordsCache[record.id];
      const map = mapRef.current;
      if (coords && map) {
        setSelectedRecord(record);
        map.setView(coords, 16);
      }
    };

    return (
      <div className="flex flex-col lg:flex-row h-[600px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[32px] overflow-hidden shadow-sm">
        {/* Sidebar Record list */}
        <div className="w-full lg:w-80 flex flex-col border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/20">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
              <input 
                type="text" 
                placeholder="Search locations..."
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              {mapSearch && (
                <button
                  type="button"
                  onClick={() => setMapSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest px-1">
              Source: <span className="text-indigo-500 font-bold">{addressFieldId === '_record_key' ? 'Record Key' : addressFieldId}</span>
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
            {filteredList.map((record: any) => {
              const isSelected = selectedRecord?.id === record.id;
              return (
                <div 
                  key={record.id}
                  onClick={() => handlePanToRecord(record)}
                  className={cn(
                    "p-4 rounded-2xl border cursor-pointer transition-all",
                    isSelected
                      ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-900 dark:text-white font-semibold"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                  )}
                >
                  {loadingGeocode && !coordsCache[record.id] && (
                    <div className="flex justify-end mb-1">
                      <AuroraSpinner className="w-3 h-3 text-indigo-500" />
                    </div>
                  )}
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-1 truncate">
                    {getRecordTitle(record)}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-1 truncate">
                    {record[addressFieldId] || 'No location address'}
                  </p>
                </div>
              );
            })}
            {filteredList.length === 0 && (
              <p className="text-center text-[10px] text-zinc-400 uppercase tracking-widest py-8">No records mapped</p>
            )}
          </div>
        </div>

        {/* Leaflet Canvas */}
        <div className="flex-1 relative h-full min-h-[300px]">
          <div ref={mapContainerRef} className="w-full h-full z-10" />

          {/* Floating Details Overlay */}
          <AnimatePresence>
            {selectedRecord && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="absolute bottom-6 left-6 right-6 lg:left-auto lg:right-6 lg:w-96 p-5 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xl border border-zinc-200/50 dark:border-zinc-800/50 rounded-3xl shadow-2xl z-20 flex flex-col gap-3"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="text-sm font-bold text-zinc-950 dark:text-white">
                      {getRecordTitle(selectedRecord)}
                    </h4>
                  </div>
                  <button 
                    onClick={() => setSelectedRecord(null)}
                    className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 rounded-lg"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="text-[10px] text-zinc-600 dark:text-zinc-400 space-y-1 bg-zinc-50/50 dark:bg-zinc-900/50 p-3 rounded-2xl">
                  {displayFields.slice(1, 4).map((f: any) => {
                    const val = selectedRecord[f.id] || selectedRecord[f.name];
                    if (val === undefined || val === null || val === '') return null;
                    return (
                      <div key={f.id} className="flex justify-between gap-4">
                        <span className="font-bold text-zinc-500">{f.label || f.name}:</span>
                        <span className="truncate">{String(val)}</span>
                      </div>
                    );
                  })}
                  <div className="flex justify-between gap-4 border-t border-zinc-100 dark:border-zinc-800/50 pt-1.5 mt-1.5">
                    <span className="font-bold text-zinc-500">Address:</span>
                    <span className="truncate" title={selectedRecord[addressFieldId]}>{selectedRecord[addressFieldId] || '-'}</span>
                  </div>
                </div>

                <button 
                  onClick={() => handleRecordClick(selectedRecord.id)}
                  className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20 uppercase tracking-widest"
                >
                  Open Details
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  };

  const renderMapView = () => {
    return (
      <LeafletMapWrapper 
        records={filteredRecords}
        interfaceSettings={interfaceSettings}
        members={members}
        handleRecordClick={handleRecordClick}
        moduleId={moduleId}
        displayFields={displayFields}
      />
    );
  };

  const renderCardsView = () => {
    const cardFields: any[] = interfaceSettings.master.cardFields || [];
    const activeCardFields = cardFields.length > 0
      ? cardFields.filter((cf: any) => cf.visible !== false).map((cf: any) => {
          const customField = displayFields.find(f => f.id === cf.fieldId);
          const systemField = [
            { id: 'createdAt', label: 'Created Date', type: 'date' },
            { id: 'createdBy', label: 'Created By', type: 'user' },
            { id: 'updatedAt', label: 'Updated Date', type: 'date' },
            { id: 'status', label: 'Status', type: 'select' },
            { id: 'assigneeId', label: 'Assignee', type: 'user' }
          ].find(sf => sf.id === cf.fieldId);
          return customField || systemField;
        }).filter(Boolean)
      : displayFields.slice(1, 4);

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl border border-zinc-200 dark:border-white/10 rounded-3xl p-4 shadow-sm">
          <div className="flex items-center gap-4 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
              <input 
                type="text" 
                placeholder="Search cards..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>
          {filteredRecords.length > 0 && (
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredRecords.map((record: any) => {
            const statusField = allFields.find(f => f.id === 'status' || f.name === 'status');
            const status = record.status || record[statusField?.id || ''] || '-';
            const isSelected = selection.isSelected(record.id);
            const assignee = members?.find((m: any) => m.id === record.assigneeId);

            return (
              <div 
                key={record.id}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) {
                    e.stopPropagation();
                    selection.toggleRecord(record.id);
                    return;
                  }
                  handleRecordClick(record.id);
                }}
                className={cn(
                  "group relative bg-white/50 dark:bg-white/[0.03] backdrop-blur-xl border rounded-[2rem] p-6 hover:shadow-xl hover:-translate-y-0.5 cursor-pointer transition-all duration-300 flex flex-col justify-between min-h-[220px]",
                  isSelected
                    ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/40 dark:bg-indigo-950/25 shadow-md"
                    : "border-zinc-200/80 dark:border-white/[0.07] hover:border-zinc-350 dark:hover:border-zinc-700"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={cn(
                        "transition-opacity cursor-pointer p-0.5 -ml-1",
                        isSelected
                          ? "opacity-100"
                          : selection.selectedCount > 0
                            ? "opacity-60 hover:opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleRecord(record.id);
                      }}
                      title={isSelected ? "Deselect record" : "Select record"}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600 pointer-events-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <RecordListPresence
                        collaborators={getRecordCollaborators(record.id, record._record_key)}
                        compact
                      />
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[9px] font-bold uppercase tracking-wider">
                        {status}
                      </span>
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-zinc-900 dark:text-white mt-4 line-clamp-2 leading-snug group-hover:text-indigo-500 transition-colors">
                    {getRecordTitle(record)}
                  </h4>

                  <div className="mt-4 space-y-1.5 border-t border-zinc-200/80 dark:border-white/[0.06] pt-3">
                    {activeCardFields.map((f: any) => {
                      let val = record[f.id] || record[f.name];
                      if (f.id === 'createdBy' && record.createdBy) {
                        const creator = members?.find((m: any) => 
                          m.id === record.createdBy || 
                          m.cuid === record.createdBy ||
                          (typeof record.createdBy === 'string' && m.name && m.name.toLowerCase() === record.createdBy.toLowerCase()) ||
                          (typeof record.createdBy === 'string' && m.email && m.email.toLowerCase() === record.createdBy.toLowerCase())
                        );
                        if (creator) val = creator.name;
                      }
                      if (f.id === 'assigneeId' && record.assigneeId) {
                        const assigneeUser = members?.find((m: any) => m.id === record.assigneeId);
                        if (assigneeUser) val = assigneeUser.name;
                      }
                      if (f.id === 'createdAt' || f.id === 'updatedAt') {
                        val = record[f.id] ? new Date(record[f.id]).toLocaleDateString() : '';
                      }
                      if (val === undefined || val === null || val === '') return null;
                      return (
                        <p key={f.id} className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate flex items-center justify-between">
                          <span className="font-bold text-zinc-400">{f.label || f.name}:</span>
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">{String(val)}</span>
                        </p>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between mt-6 pt-3 border-t border-zinc-200/80 dark:border-white/[0.06]">
                  <span className="text-[9px] text-zinc-400 font-bold">{record.createdAt ? new Date(record.createdAt).toLocaleDateString() : 'Just now'}</span>
                  
                  {assignee ? (
                    <div className="flex items-center gap-1.5" title={`Assignee: ${assignee.name}`}>
                      <UserAvatarWithPresence
                        avatarUrl={assignee.avatarUrl}
                        name={assignee.name}
                        status={(assignee as any).status || (assignee as any).presenceStatus}
                        size="xs"
                      />
                    </div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-zinc-400">
                      <LucideIcons.User size={8} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {filteredRecords.length === 0 && (
            <div className="col-span-full py-16 text-center text-zinc-400 font-bold text-xs uppercase tracking-widest">No cards found</div>
          )}
        </div>
      </div>
    );
  };

  const renderPortfolioView = () => {
    const portfolioSettings = interfaceSettings.master.portfolioSettings || {};
    const galleryFieldId = portfolioSettings.galleryFieldId;
    const keyInfoFieldIds = portfolioSettings.keyInfoFieldIds || [];

    const activeKeyFields = keyInfoFieldIds.length > 0
      ? keyInfoFieldIds.map((fieldId: string) => {
          const customField = displayFields.find(f => f.id === fieldId);
          const systemField = [
            { id: 'createdAt', label: 'Created Date', type: 'date' },
            { id: 'createdBy', label: 'Created By', type: 'user' },
            { id: 'updatedAt', label: 'Updated Date', type: 'date' },
            { id: 'status', label: 'Status', type: 'select' },
            { id: 'assigneeId', label: 'Assignee', type: 'user' }
          ].find(sf => sf.id === fieldId);
          return customField || systemField;
        }).filter(Boolean)
      : displayFields.slice(1, 4);

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-4 shadow-sm">
          <div className="flex items-center gap-4 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
              <input 
                type="text" 
                placeholder="Search portfolio..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
          </div>
          {filteredRecords.length > 0 && (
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredRecords.map((record: any) => {
            const statusField = allFields.find(f => f.id === 'status' || f.name === 'status');
            const status = record.status || record[statusField?.id || ''] || '-';
            const assignee = members?.find((m: any) => m.id === record.assigneeId);
            const isSelected = selection.isSelected(record.id);
            
            // Extract images from gallery image field or auto-detect
            const isValidImageUrl = (url: any): boolean => {
              if (typeof url !== 'string') return false;
              const trimmed = url.trim();
              return (
                trimmed.startsWith('http://') ||
                trimmed.startsWith('https://') ||
                trimmed.startsWith('data:image/') ||
                trimmed.startsWith('blob:') ||
                trimmed.startsWith('/uploads/') ||
                trimmed.includes('unsplash.com') ||
                trimmed.includes('cloudinary.com') ||
                /\.(jpg|jpeg|png|webp|avif|gif|svg)(\?.*)?$/i.test(trimmed)
              );
            };

            const images: string[] = [];
            if (galleryFieldId && record[galleryFieldId]) {
              const val = record[galleryFieldId];
              if (Array.isArray(val)) {
                images.push(...val.filter(isValidImageUrl));
              } else if (typeof val === 'string') {
                if (val.includes(',')) {
                  images.push(...val.split(',').map((s: string) => s.trim()).filter(isValidImageUrl));
                } else if (isValidImageUrl(val)) {
                  images.push(val.trim());
                }
              }
            } else {
              // Auto-detect file/url fields that contain image URLs
              allFields.forEach((field: any) => {
                const val = record[field.id];
                if (val && (field.type === 'file' || field.type === 'url')) {
                  if (typeof val === 'string') {
                    if (val.includes(',')) {
                      images.push(...val.split(',').map((s: string) => s.trim()).filter(isValidImageUrl));
                    } else if (isValidImageUrl(val)) {
                      images.push(val.trim());
                    }
                  } else if (Array.isArray(val)) {
                    images.push(...val.filter(isValidImageUrl));
                  }
                }
              });
            }

            // Fallbacks if no image is available
            if (images.length === 0) {
              const fallbacks = [
                "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80",
                "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=600&q=80",
                "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=600&q=80",
                "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=600&q=80"
              ];
              const charSum = record.id.split('').reduce((sum: number, char: string) => sum + char.charCodeAt(0), 0);
              images.push(fallbacks[charSum % fallbacks.length]);
            }

            const activeImgIdx = cardImgIndices[record.id] || 0;

            const handlePrevImage = (e: React.MouseEvent) => {
              e.stopPropagation();
              setCardImgIndices(prev => ({
                ...prev,
                [record.id]: activeImgIdx === 0 ? images.length - 1 : activeImgIdx - 1
              }));
            };

            const handleNextImage = (e: React.MouseEvent) => {
              e.stopPropagation();
              setCardImgIndices(prev => ({
                ...prev,
                [record.id]: activeImgIdx === images.length - 1 ? 0 : activeImgIdx + 1
              }));
            };

            return (
              <div 
                key={record.id}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) {
                    e.stopPropagation();
                    selection.toggleRecord(record.id);
                    return;
                  }
                  handleRecordClick(record.id);
                }}
                className={cn(
                  "group relative bg-white dark:bg-zinc-900/50 border rounded-[2.5rem] overflow-hidden hover:shadow-xl hover:-translate-y-0.5 cursor-pointer transition-all duration-300 flex flex-col justify-between min-h-[340px]",
                  isSelected
                    ? "border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/20 dark:bg-indigo-950/20 shadow-md"
                    : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-350 dark:hover:border-zinc-700"
                )}
              >
                {/* Picture Gallery Slider inside card header */}
                <div className="h-44 w-full relative bg-zinc-150 dark:bg-zinc-800 border-b border-zinc-100 dark:border-zinc-800/80 overflow-hidden group/gallery">
                  <img 
                    src={images[activeImgIdx]} 
                    alt={record.name || 'Listing'} 
                    className="w-full h-full object-cover select-none transition-transform duration-500 group-hover:scale-105"
                  />
                  {images.length > 1 && (
                    <>
                      <button 
                        onClick={handlePrevImage}
                        className="absolute left-3 top-1/2 -translate-y-1/2 p-1.5 bg-black/30 hover:bg-black/50 text-white rounded-full opacity-0 group-hover/gallery:opacity-100 transition-opacity backdrop-blur-md border border-white/10 z-10"
                      >
                        <LucideIcons.ChevronLeft size={14} />
                      </button>
                      <button 
                        onClick={handleNextImage}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 bg-black/30 hover:bg-black/50 text-white rounded-full opacity-0 group-hover/gallery:opacity-100 transition-opacity backdrop-blur-md border border-white/10 z-10"
                      >
                        <LucideIcons.ChevronRight size={14} />
                      </button>
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1 z-10">
                        {images.map((_, i) => (
                          <div 
                            key={i} 
                            className={cn(
                              "w-1.5 h-1.5 rounded-full transition-all duration-300", 
                              activeImgIdx === i ? "bg-white w-3" : "bg-white/40"
                            )} 
                          />
                        ))}
                      </div>
                    </>
                  )}
                  <div className="absolute top-4 left-4 flex items-center gap-1.5 z-10">
                    <div
                      className={cn(
                        "transition-opacity cursor-pointer p-1 rounded-lg bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center",
                        isSelected
                          ? "opacity-100 bg-indigo-600/90 border-indigo-400"
                          : selection.selectedCount > 0
                            ? "opacity-75 hover:opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleRecord(record.id);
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
                    <div className="px-2 py-0.5 bg-black/40 backdrop-blur-md rounded-lg text-white text-[8px] font-black uppercase tracking-widest border border-white/10">
                      {activeImgIdx + 1} / {images.length}
                    </div>
                  </div>
                </div>

                <div className="p-6 flex-grow flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-end">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[9px] font-bold uppercase tracking-wider">
                        {status}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-zinc-900 dark:text-white mt-4 line-clamp-2 leading-snug group-hover:text-indigo-500 transition-colors">
                      {getRecordTitle(record)}
                    </h4>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-3 mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/60">
                      {activeKeyFields.map((f: any) => {
                        let val = record[f.id] || record[f.name];
                        if (f.id === 'createdBy' && record.createdBy) {
                          const creator = members?.find((m: any) => 
                            m.id === record.createdBy || 
                            m.cuid === record.createdBy ||
                            (typeof record.createdBy === 'string' && m.name && m.name.toLowerCase() === record.createdBy.toLowerCase()) ||
                            (typeof record.createdBy === 'string' && m.email && m.email.toLowerCase() === record.createdBy.toLowerCase())
                          );
                          if (creator) val = creator.name;
                        }
                        if (f.id === 'assigneeId' && record.assigneeId) {
                          const assigneeUser = members?.find((m: any) => m.id === record.assigneeId);
                          if (assigneeUser) val = assigneeUser.name;
                        }
                        if (f.id === 'createdAt' || f.id === 'updatedAt') {
                          val = record[f.id] ? new Date(record[f.id]).toLocaleDateString() : '';
                        }
                        
                        return (
                          <div key={f.id} className="min-w-0">
                            <span className="text-[8px] font-black text-zinc-400 uppercase tracking-widest block">{f.label || f.name}</span>
                            <span className="text-[10px] font-bold text-zinc-755 dark:text-zinc-350 truncate block mt-0.5">
                              {val !== undefined && val !== null && val !== '' ? String(val) : '—'}
                            </span>
                          </div>
                        );
                      })}
                      {activeKeyFields.length === 0 && (
                        <p className="col-span-2 text-[9px] text-zinc-400 italic text-center">No key info configured</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-6 pt-3 border-t border-zinc-100 dark:border-zinc-800/60">
                    <span className="text-[9px] text-zinc-400 font-bold">{record.createdAt ? new Date(record.createdAt).toLocaleDateString() : 'Just now'}</span>
                    
                    {assignee ? (
                      <div className="flex items-center gap-1.5" title={`Assignee: ${assignee.name}`}>
                        <UserAvatarWithPresence
                          avatarUrl={assignee.avatarUrl}
                          name={assignee.name}
                          status={(assignee as any).status || (assignee as any).presenceStatus}
                          size="xs"
                        />
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-zinc-400">
                        <LucideIcons.User size={8} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filteredRecords.length === 0 && (
            <div className="col-span-full py-16 text-center text-zinc-400 font-bold text-xs uppercase tracking-widest">No cards found</div>
          )}
        </div>
      </div>
    );
  };

  const renderTimelineView = () => {
    const dateFieldId = interfaceSettings.master.timelineDateFieldId || 'createdAt';
    
    const sortedTimelineRecords = [...filteredRecords].sort((a, b) => {
      const dateA = new Date(a[dateFieldId] || a.createdAt || 0).getTime();
      const dateB = new Date(b[dateFieldId] || b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-4 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
              <input 
                type="text" 
                placeholder="Search timeline..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-9 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
            Timeline Date: <span className="text-indigo-500 font-black">{dateFieldId === 'createdAt' ? 'Created Date' : (allFields.find(f => f.id === dateFieldId)?.label || dateFieldId)}</span>
          </div>
        </div>

        <div className="relative border-l border-zinc-200 dark:border-zinc-800 pl-8 ml-4 space-y-8 py-4">
          {sortedTimelineRecords.map((record: any) => {
            const rawDate = record[dateFieldId] || record.createdAt;
            const dateObj = rawDate ? new Date(rawDate) : new Date();
            const dateStr = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const timeStr = dateObj.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
            
            const assignee = members?.find((m: any) => m.id === record.assigneeId);
            const status = record.status || '-';

            return (
              <div key={record.id} className="relative group animate-in slide-in-from-left-4 duration-300">
                <div className="absolute -left-[41px] top-1.5 w-6 h-6 rounded-full bg-white dark:bg-zinc-950 border-2 border-indigo-600 shadow-md flex items-center justify-center z-10 transition-transform group-hover:scale-125 duration-200">
                  <div className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                </div>

                <div 
                  onClick={() => handleRecordClick(record.id)}
                  className="bg-white dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-350 dark:hover:border-zinc-700 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all duration-300 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] font-mono text-zinc-400">{dateStr} • {timeStr}</span>
                      <span className="px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-[9px] font-bold text-indigo-500 uppercase tracking-widest">
                        {status}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-white leading-tight">
                      {getRecordTitle(record)}
                    </h4>
                    <p className="text-[10px] text-zinc-400">
                      ID: {record._record_key || record.id}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    {assignee && (
                      <div className="flex items-center gap-2 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                        <UserAvatarWithPresence
                          avatarUrl={assignee.avatarUrl}
                          name={assignee.name}
                          status={(assignee as any).status || (assignee as any).presenceStatus}
                          size="xs"
                        />
                        <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-300">{assignee.name}</span>
                      </div>
                    )}
                    <ChevronRight size={16} className="text-zinc-400 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>
            );
          })}
          {sortedTimelineRecords.length === 0 && (
            <p className="text-center text-zinc-400 uppercase tracking-widest text-xs py-8">No records on the timeline</p>
          )}
        </div>
      </div>
    );
  };

  const renderGanttView = () => {
    const startFieldId = interfaceSettings.master.ganttStartDateFieldId || 'createdAt';
    const endFieldId = interfaceSettings.master.ganttEndDateFieldId || 'createdAt';

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const prevMonth = () => {
      setCurrentDate(new Date(year, month - 1, 1));
    };

    const nextMonth = () => {
      setCurrentDate(new Date(year, month + 1, 1));
    };

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <button 
              onClick={prevMonth}
              className="p-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-xl border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <h3 className="text-base font-black uppercase tracking-wider text-zinc-900 dark:text-white min-w-[150px] text-center">
              {monthNames[month]} {year}
            </h3>
            <button 
              onClick={nextMonth}
              className="p-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-xl border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest space-x-4">
            <span>Start: <span className="text-indigo-500 font-bold">{startFieldId === 'createdAt' ? 'Created Date' : (allFields.find(f => f.id === startFieldId)?.label || startFieldId)}</span></span>
            <span>End: <span className="text-indigo-500 font-bold">{endFieldId === 'createdAt' ? 'Created Date' : (allFields.find(f => f.id === endFieldId)?.label || endFieldId)}</span></span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] overflow-hidden shadow-sm flex flex-col">
          <div className="flex overflow-x-auto custom-scrollbar border-b border-zinc-200 dark:border-zinc-800 min-w-full">
            <div className="w-56 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/20 p-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
              Tasks
            </div>
            
            <div className="flex-1 flex min-w-[700px]">
              {daysArray.map((day) => (
                <div key={day} className="flex-1 min-w-[32px] text-center py-4 border-r border-zinc-100 dark:border-zinc-800 text-[10px] font-bold text-zinc-400 uppercase tracking-wider font-mono">
                  {day}
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[450px] overflow-y-auto custom-scrollbar">
            {filteredRecords.map((record: any) => {
              const rStart = record[startFieldId] || record.createdAt;
              const rEnd = record[endFieldId] || record.createdAt;

              const dateStart = rStart ? new Date(rStart) : new Date(year, month, 1);
              const dateEnd = rEnd ? new Date(rEnd) : new Date(year, month, daysInMonth);

              let startIdx = 1;
              if (dateStart.getFullYear() === year && dateStart.getMonth() === month) {
                startIdx = dateStart.getDate();
              } else if (dateStart.getTime() > new Date(year, month, daysInMonth).getTime()) {
                return null;
              }

              let endIdx = daysInMonth;
              if (dateEnd.getFullYear() === year && dateEnd.getMonth() === month) {
                endIdx = dateEnd.getDate();
              } else if (dateEnd.getTime() < new Date(year, month, 1).getTime()) {
                return null;
              }

              startIdx = Math.max(1, startIdx);
              endIdx = Math.min(daysInMonth, Math.max(startIdx, endIdx));

              const dayWidth = 100 / daysInMonth;
              const barLeft = (startIdx - 1) * dayWidth;
              const barWidth = (endIdx - startIdx + 1) * dayWidth;

              const status = record.status || '-';

              return (
                <div 
                  key={record.id} 
                  onClick={() => handleRecordClick(record.id)}
                  className="flex min-w-full items-center group hover:bg-zinc-50/50 dark:hover:bg-zinc-950/20 cursor-pointer transition-colors"
                >
                  <div className="w-56 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/10 p-4 truncate">
                    <span className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate group-hover:text-indigo-500 transition-colors">
                      {getRecordTitle(record)}
                    </span>
                  </div>

                  <div className="flex-1 flex min-w-[700px] h-12 relative items-center">
                    {daysArray.map((day) => (
                      <div key={day} className="absolute top-0 bottom-0 border-r border-zinc-100 dark:border-zinc-800/40 pointer-events-none" style={{ left: `${(day - 1) * dayWidth}%`, width: `${dayWidth}%` }} />
                    ))}

                    <div 
                      className="absolute h-6 rounded-lg bg-indigo-600 text-white text-[9px] font-black uppercase tracking-wider flex items-center px-3 truncate transition-all shadow-md group-hover:shadow-lg shadow-indigo-600/10 border border-indigo-500/20"
                      style={{ left: `${barLeft}%`, width: `${barWidth}%` }}
                    >
                      <span className="truncate">{status}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredRecords.length === 0 && (
              <p className="text-center text-zinc-400 uppercase tracking-widest text-xs py-12">No tasks available</p>
            )}
          </div>
        </div>
      </div>
    );
  };

  const analyticsData = useMemo(() => {
    const statusCounts: Record<string, number> = {};
    const assigneeCounts: Record<string, number> = {};
    const dateCounts: Record<string, number> = {};

    records.forEach(r => {
      const status = r.status || 'Active';
      statusCounts[status] = (statusCounts[status] || 0) + 1;

      if (r.assigneeId) {
        const member = members?.find((m: any) => m.id === r.assigneeId);
        const name = member ? member.name : 'Unknown';
        assigneeCounts[name] = (assigneeCounts[name] || 0) + 1;
      } else {
        assigneeCounts['Unassigned'] = (assigneeCounts['Unassigned'] || 0) + 1;
      }

      if (r.createdAt) {
        const dStr = new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        dateCounts[dStr] = (dateCounts[dStr] || 0) + 1;
      }
    });

    const statusData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));
    const assigneeData = Object.entries(assigneeCounts).map(([name, value]) => ({ name, value }));
    const trendData = Object.entries(dateCounts)
      .map(([date, count]) => ({ date, count }))
      .slice(-10);

    const todoCounts = statusCounts['Todo'] || statusCounts['Pending'] || 0;
    const progressCounts = statusCounts['In Progress'] || statusCounts['Active'] || 0;
    const doneCounts = statusCounts['Done'] || statusCounts['Completed'] || 0;

    return {
      total: records.length,
      todoCounts,
      progressCounts,
      doneCounts,
      statusData,
      assigneeData,
      trendData
    };
  }, [records, members]);

  const renderAnalyticsView = () => {
    const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

    return (
      <div className="space-y-8 animate-in fade-in duration-300">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">Total Records</span>
            <span className="text-3xl font-black text-zinc-900 dark:text-white mt-4">{analyticsData.total}</span>
            <span className="text-[9px] text-emerald-500 font-bold mt-2 flex items-center gap-1">
              Active volume
            </span>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">To Do / Pending</span>
            <span className="text-3xl font-black text-zinc-900 dark:text-white mt-4">{analyticsData.todoCounts}</span>
            <span className="text-[9px] text-zinc-400 font-bold mt-2">Requires attention</span>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">In Progress</span>
            <span className="text-3xl font-black text-zinc-900 dark:text-white mt-4">{analyticsData.progressCounts}</span>
            <span className="text-[9px] text-indigo-500 font-bold mt-2">Currently being processed</span>
          </div>

          <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">Completed / Done</span>
            <span className="text-3xl font-black text-zinc-900 dark:text-white mt-4">{analyticsData.doneCounts}</span>
            <span className="text-[9px] text-emerald-500 font-bold mt-2">Successfully closed</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] p-6 shadow-sm flex flex-col">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white mb-6">Status Breakdown</h4>
            <div className="h-64 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
                <PieChart>
                  <Pie
                    data={analyticsData.statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {analyticsData.statusData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ background: '#18181b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px', fontWeight: 'bold' }} 
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mt-4">
              {analyticsData.statusData.map((entry, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-500">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <span>{entry.name}: {entry.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] p-6 shadow-sm flex flex-col">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white mb-6">Creation Activity Trend</h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
                <AreaChart data={analyticsData.trendData}>
                  <defs>
                    <linearGradient id="colorTrend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e720" />
                  <XAxis dataKey="date" tickLine={false} style={{ fontSize: '10px', fill: '#888' }} />
                  <YAxis tickLine={false} style={{ fontSize: '10px', fill: '#888' }} />
                  <Tooltip contentStyle={{ background: '#18181b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px', fontWeight: 'bold' }} />
                  <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorTrend)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[2rem] p-6 shadow-sm flex flex-col lg:col-span-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white mb-6">Workload distribution by Member</h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 100, height: 100 }}>
                <BarChart data={analyticsData.assigneeData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e720" />
                  <XAxis dataKey="name" tickLine={false} style={{ fontSize: '10px', fill: '#888' }} />
                  <YAxis tickLine={false} style={{ fontSize: '10px', fill: '#888' }} />
                  <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} contentStyle={{ background: '#18181b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px', fontWeight: 'bold' }} />
                  <Bar dataKey="value" fill="#6366f1" radius={[8, 8, 0, 0]} maxBarSize={48}>
                    {analyticsData.assigneeData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTableView = () => {
    const tableDensity: 'compact' | 'standard' | 'spacious' =
      interfaceSettings.master.density === 'compact'
        ? 'compact'
        : interfaceSettings.master.density === 'spacious'
        ? 'spacious'
        : 'standard';

    const renderEmptyValue = () => (
      <span className="text-zinc-300 dark:text-zinc-600 select-none">—</span>
    );

    const renderDateValue = (raw: any, includeTime = false) => {
      if (!raw) return renderEmptyValue();
      const d = new Date(raw);
      if (isNaN(d.getTime())) {
        return <span className="text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">{String(raw)}</span>;
      }
      const shortLabel = d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        ...(includeTime ? { hour: 'numeric', minute: '2-digit' } : {})
      });
      const fullTooltip = d.toLocaleString(undefined, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      return (
        <span
          className="text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap"
          title={fullTooltip}
        >
          {shortLabel}
        </span>
      );
    };

    const renderStatusPill = (rawStatus?: string | null) => {
      const label = rawStatus ? String(rawStatus).trim() : '';
      if (!label) return renderEmptyValue();
      const s = label.toLowerCase();
      let pillClasses = 'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/25';
      let dotClass = 'bg-indigo-500 dark:bg-indigo-400';

      if (s.includes('done') || s.includes('approved') || s.includes('completed') || s.includes('success') || s.includes('active') || s.includes('published') || s.includes('closed')) {
        pillClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/25';
        dotClass = 'bg-emerald-500 dark:bg-emerald-400';
      } else if (s.includes('progress') || s.includes('review') || s.includes('pending') || s.includes('running') || s.includes('waiting') || s.includes('medium')) {
        pillClasses = 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25';
        dotClass = 'bg-amber-500 dark:bg-amber-400';
      } else if (s.includes('reject') || s.includes('error') || s.includes('failed') || s.includes('cancelled') || s.includes('blocked') || s.includes('overdue') || s.includes('high') || s.includes('urgent') || s.includes('critical')) {
        pillClasses = 'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/25';
        dotClass = 'bg-rose-500 dark:bg-rose-400';
      } else if (s.includes('draft') || s.includes('todo') || s.includes('backlog') || s.includes('archived') || s.includes('low') || s.includes('minor')) {
        pillClasses = 'bg-zinc-100 text-zinc-600 border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';
        dotClass = 'bg-zinc-400 dark:bg-zinc-500';
      }

      return (
        <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11.5px] font-medium border whitespace-nowrap leading-4", pillClasses)}>
          <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", dotClass)} />
          <span>{label}</span>
        </span>
      );
    };

    // Define the custom column accessor mapper
    const mapCustomFieldToColumn = (field: any, colConfig?: any) => {
      const colWidth = colConfig?.width || field.columnWidth;
      const isNumericField = field.type === 'number' || field.type === 'currency';
      return {
        header: colConfig?.label || field.label || field.name,
        sortable: true,
        sortKey: field.id || field.name,
        filterKey: field.id || field.name,
        align: isNumericField ? ('right' as const) : undefined,
        style: colWidth ? { width: `${colWidth}px`, minWidth: `${colWidth}px` } : undefined,
        accessor: (record: any) => {
        const rawVal = record[field.id] || record[field.name];
        const val = isFieldMaskedBySecurity(field.id, moduleData, effectiveSecurityUser)
          ? formatMaskedFieldValue(rawVal)
          : rawVal;
        if (field.type === 'checkbox' || field.type === 'boolean') {
          return (
            <span className={cn(
              "inline-flex items-center text-xs font-medium",
              val ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-400 dark:text-zinc-500"
            )}>
              {val ? 'Yes' : 'No'}
            </span>
          );
        }

        if (field.type === 'date' || field.type === 'datetime') {
          return renderDateValue(val, field.type === 'datetime');
        }
        
        if (
          field.type === 'party' ||
          field.targetPlatformModuleId === 'people-organisations' ||
          field.platformEntity === 'people-organisations' ||
          field.platformEntity === 'directory'
        ) {
          if (!val) return renderEmptyValue();
          return <PartyEntityBadge partyId={String(val)} size="sm" showSubtitle={false} />;
        }

        if (field.type === 'user') {
          if (!val) return renderEmptyValue();
          const resolvedUser = members?.find((m: any) => m.id === val);
          if (resolvedUser) {
            return (
              <div className="flex items-center gap-2 min-w-0">
                <UserAvatarWithPresence
                  avatarUrl={resolvedUser.avatarUrl}
                  name={resolvedUser.name}
                  status={(resolvedUser as any).status || (resolvedUser as any).presenceStatus}
                  size="xs"
                  showPresence={false}
                />
                <span className="font-normal text-zinc-700 dark:text-zinc-200 truncate">
                  {resolvedUser.name}
                </span>
              </div>
            );
          }
          return (
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-white/10 flex items-center justify-center overflow-hidden shrink-0 text-zinc-400 border border-zinc-200 dark:border-zinc-800">
                <LucideIcons.User size={12} />
              </div>
              <span className="font-medium text-zinc-600 dark:text-zinc-400 truncate">
                {val}
              </span>
            </div>
          );
        }
        
        if (field.type === 'repeatableGroup' || field.type === 'collection') {
          const count = Array.isArray(val) ? val.length : 0;
          return (
            <span className="inline-flex items-center px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-full border border-zinc-200/80 dark:border-zinc-700 tabular-nums whitespace-nowrap">
              {count} {count === 1 ? 'item' : 'items'}
            </span>
          );
        }

        if (Array.isArray(val)) {
          if (val.length === 0) return renderEmptyValue();
          return (
            <div className="flex flex-wrap gap-1 max-w-[220px]">
              {val.map((v: any, k: number) => {
                let displayStr = '';
                if (v && typeof v === 'object') {
                  const stringValues = Object.values(v).map(String).filter(s => s && s !== '[object Object]');
                  displayStr = stringValues[0] || 'Item';
                } else {
                  displayStr = String(v);
                }
                return (
                  <span key={k} className="px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-md border border-zinc-200/80 dark:border-zinc-700 truncate max-w-[140px]" title={displayStr}>
                    {displayStr}
                  </span>
                );
              })}
            </div>
          );
        }

        if (val && typeof val === 'object') {
          return <span className="text-zinc-400 italic text-xs">Complex Data</span>;
        }

        let baseContent: React.ReactNode =
          val !== undefined && val !== null && val !== '' ? (
            field.type === 'number' || field.type === 'currency' ? (
              <span className="tabular-nums font-normal text-zinc-700 dark:text-zinc-200">
                {(() => {
                  const num = typeof val === 'number' ? val : Number(val);
                  return Number.isFinite(num) ? num.toLocaleString() : String(val);
                })()}
              </span>
            ) : (
              <span className="text-zinc-700 dark:text-zinc-200">{val}</span>
            )
          ) : (
            renderEmptyValue()
          );
        if (field.id === 'status' || field.name?.toLowerCase() === 'status') {
          baseContent = renderStatusPill(val || record.status);
        }

        const rules = interfaceSettings?.master?.formattingRules || moduleData?.interfaceSettings?.master?.formattingRules || moduleData?.formattingRules || (moduleData?.config as any)?.formattingRules;
        const fmtResult = evaluateFormattingRules(rules, record, visibilityContext, { targetType: 'column', targetId: field.id || field.name });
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
      }
    };
    };

    // Define System fields columns
    const getSysColLabel = (fieldId: string, fallback: string) =>
      interfaceSettings.master.columns?.find((c: any) => c.fieldId === fieldId)?.label || fallback;

    const systemColumnsMap: Record<string, any> = {
      createdAt: {
        header: getSysColLabel('createdAt', 'Created'),
        sortable: true,
        sortKey: 'createdAt',
        filterKey: 'createdAt',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'createdAt')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'createdAt').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'createdAt').width}px` } 
          : { minWidth: '130px' },
        accessor: (record: any) => (
          record.createdAt ? renderDateValue(record.createdAt) : (
            <span className="text-zinc-400 dark:text-zinc-500 whitespace-nowrap">Just now</span>
          )
        )
      },
      createdBy: {
        header: getSysColLabel('createdBy', 'Created By'),
        sortable: true,
        sortKey: 'createdBy',
        filterKey: 'createdBy',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'createdBy')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'createdBy').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'createdBy').width}px` } 
          : undefined,
        accessor: (record: any) => {
          const val = record.createdBy;
          if (!val) return renderEmptyValue();
          const resolvedUser = members?.find((m: any) => {
            if (!m) return false;
            if (m.id === val || m.cuid === val || m.userId === val) return true;
            if (record.createdByMemberId && (m.id === record.createdByMemberId || m.cuid === record.createdByMemberId)) return true;
            if (typeof val === 'string') {
              const vTrim = val.trim().toLowerCase();
              if (m.name && m.name.trim().toLowerCase() === vTrim) return true;
              if (m.email && m.email.toLowerCase() === vTrim) return true;
              const fullName = `${m.firstName || ''} ${m.familyName || m.lastName || ''}`.trim().toLowerCase();
              if (fullName && fullName === vTrim) return true;
            }
            return false;
          });
          if (resolvedUser) {
            return (
              <div className="flex items-center gap-2 min-w-0">
                <UserAvatarWithPresence
                  avatarUrl={resolvedUser.avatarUrl}
                  name={resolvedUser.name}
                  status={(resolvedUser as any).status || (resolvedUser as any).presenceStatus}
                  size="xs"
                  showPresence={false}
                />
                <span className="font-normal text-zinc-700 dark:text-zinc-200 truncate">
                  {resolvedUser.name}
                </span>
              </div>
            );
          }
          return (
            <div className="flex items-center gap-2 min-w-0">
              <UserAvatarWithPresence
                name={String(val)}
                size="xs"
              />
              <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {String(val)}
              </span>
            </div>
          );
        }
      },
      updatedAt: {
        header: getSysColLabel('updatedAt', 'Updated'),
        sortable: true,
        sortKey: 'updatedAt',
        filterKey: 'updatedAt',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'updatedAt')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'updatedAt').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'updatedAt').width}px` } 
          : { minWidth: '130px' },
        accessor: (record: any) => (
          record.updatedAt ? renderDateValue(record.updatedAt) : (
            <span className="text-zinc-400 dark:text-zinc-500 whitespace-nowrap">Just now</span>
          )
        )
      },
      status: {
        header: getSysColLabel('status', 'Status'),
        sortable: true,
        sortKey: 'status',
        filterKey: 'status',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'status')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'status').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'status').width}px` } 
          : { minWidth: '104px' },
        accessor: (record: any) => renderStatusPill(record.status)
      },
      nextStep: {
        header: getSysColLabel('nextStep', 'Next Step'),
        sortable: false,
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'nextStep')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'nextStep').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'nextStep').width}px` } 
          : { minWidth: '170px' },
        accessor: (record: any) => {
          const activeWorkflow = moduleData?.workflow || (moduleData?.workflows && moduleData.workflows[0]) || null;
          const slaStatus = resolveRecordSlaStatus(record);

          if (!activeWorkflow) {
            if (slaStatus.level !== 'NONE') {
              return (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border leading-5 whitespace-nowrap",
                    slaStatus.level === 'OVERDUE'
                      ? "bg-rose-50 border-rose-200/80 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300"
                      : slaStatus.level === 'TODAY'
                      ? "bg-amber-50 border-amber-200/80 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"
                      : "bg-emerald-50 border-emerald-200/80 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-300"
                  )}
                  title={slaStatus.label}
                >
                  <span className={cn(
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                  )} />
                  <span className="truncate max-w-[130px]">{slaStatus.label}</span>
                </span>
              );
            }
            return renderEmptyValue();
          }
          const res = resolveRecordNextStep(record, activeWorkflow, allFields);
          const isRowAdvancing = advancingRecordId === record.id;

          if (res.isCompleted) {
            return (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-200/80 dark:border-emerald-500/25 leading-5 whitespace-nowrap">
                  <LucideIcons.Check size={12} className="stroke-[2.5]" />
                  <span>Done</span>
                </span>
                {slaStatus.level !== 'NONE' && (
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0",
                      slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                    )}
                    title={slaStatus.label}
                  />
                )}
              </div>
            );
          }
          if (!res.isStarted) {
            return (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isRowAdvancing}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (res.primaryAction) {
                      handleQuickAdvanceWorkflow(record, res.primaryAction);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:text-white dark:hover:text-white bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-600 dark:hover:bg-amber-500 px-2.5 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-500/25 leading-5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 group/wf"
                  title="Click to start workflow"
                >
                  {isRowAdvancing ? (
                    <AuroraSpinner size={12} className="text-amber-600 group-hover/wf:text-white" />
                  ) : (
                    <LucideIcons.Zap size={12} className="text-amber-600 dark:text-amber-400 group-hover/wf:text-white transition-colors" />
                  )}
                  <span>Start Workflow</span>
                </button>
                {slaStatus.level !== 'NONE' && (
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0",
                      slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                    )}
                    title={slaStatus.label}
                  />
                )}
              </div>
            );
          }
          if (res.primaryAction) {
            return (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isRowAdvancing}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleQuickAdvanceWorkflow(record, res.primaryAction);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:text-white dark:hover:text-white bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-600 dark:hover:bg-indigo-500 px-2.5 py-0.5 rounded-full border border-indigo-200/80 dark:border-indigo-500/25 leading-5 whitespace-nowrap transition-colors max-w-[180px] truncate group/wf cursor-pointer disabled:opacity-50"
                  title={`Click to advance: ${res.primaryAction.label}`}
                >
                  {isRowAdvancing ? (
                    <AuroraSpinner size={12} className="text-indigo-600 group-hover/wf:text-white shrink-0" />
                  ) : (
                    <LucideIcons.ArrowRight size={12} className="shrink-0 transition-transform group-hover/wf:translate-x-0.5" />
                  )}
                  <span className="truncate">{res.primaryAction.label}</span>
                </button>
                {slaStatus.level !== 'NONE' && (
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0",
                      slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                    )}
                    title={slaStatus.label}
                  />
                )}
              </div>
            );
          }
          if (slaStatus.level !== 'NONE') {
            return (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border leading-5 whitespace-nowrap",
                  slaStatus.level === 'OVERDUE'
                    ? "bg-rose-50 border-rose-200/80 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300"
                    : slaStatus.level === 'TODAY'
                    ? "bg-amber-50 border-amber-200/80 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"
                    : "bg-emerald-50 border-emerald-200/80 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-300"
                )}
                title={slaStatus.label}
              >
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full shrink-0",
                  slaStatus.level === 'OVERDUE' ? "bg-rose-500 animate-ping" : slaStatus.level === 'TODAY' ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
                )} />
                <span className="truncate max-w-[130px]">{slaStatus.label}</span>
              </span>
            );
          }
          return renderEmptyValue();
        }
      },
      assigneeId: {
        header: getSysColLabel('assigneeId', 'Assignee'),
        sortable: true,
        sortKey: 'assigneeId',
        filterKey: 'assigneeId',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'assigneeId')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'assigneeId').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'assigneeId').width}px` } 
          : undefined,
        accessor: (record: any) => {
          const colConfig = interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'assigneeId');
          const inlineEditEnabled = colConfig?.inlineEdit === true;
          return (
            <InlineAssigneeCell
              record={record}
              members={members}
              platformUser={platformUser}
              updateMutation={updateMutation}
              inlineEditEnabled={inlineEditEnabled}
            />
          );
        }
      },
      participantIds: {
        header: getSysColLabel('participantIds', 'Participants'),
        sortable: false,
        filterKey: 'participantIds',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'participantIds')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'participantIds').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === 'participantIds').width}px` } 
          : undefined,
        accessor: (record: any) => {
          const colConfig = interfaceSettings.master.columns?.find((c: any) => c.fieldId === 'participantIds');
          const inlineEditEnabled = colConfig?.inlineEdit === true;
          return (
            <InlineParticipantCell
              record={record}
              members={members}
              platformUser={platformUser}
              updateMutation={updateMutation}
              inlineEditEnabled={inlineEditEnabled}
            />
          );
        }
      }
    };

    // Sort displayColumns based on configured order in interfaceSettings
    const configured = interfaceSettings.master.columns || [];

    const builtColumns: any[] = [];
    if (configured.length > 0) {
      configured.forEach((c: any) => {
        if (c.visible === false || c.fieldId === '_record_key') return;
        
        // Is it a custom field?
        const customField = displayFields.find((f: any) => f.id === c.fieldId);
        if (customField) {
          builtColumns.push({ ...mapCustomFieldToColumn(customField, c), id: customField.id });
        } else if (systemColumnsMap[c.fieldId]) {
          // Is it a configured system field?
          builtColumns.push({ ...systemColumnsMap[c.fieldId], id: c.fieldId });
        }
      });
    } else {
      // Fallback: Default ordering (Custom fields with showInTable === true first, then default status & createdAt)
      const fallbackCustom = displayFields.filter((field: any) => field.showInTable === true);
      fallbackCustom.forEach((field: any) => {
        builtColumns.push({ ...mapCustomFieldToColumn(field), id: field.id });
      });
      if (!fallbackCustom.some((f: any) => f.id === 'status' || f.name?.toLowerCase() === 'status')) {
        builtColumns.push({ ...systemColumnsMap.status, id: 'status' });
      }
      if (moduleData?.workflow || (moduleData?.workflows && moduleData.workflows.length > 0)) {
        builtColumns.push({ ...systemColumnsMap.nextStep, id: 'nextStep' });
      }
      builtColumns.push({ ...systemColumnsMap.createdAt, id: 'createdAt' });
    }

    const tableColumns = [
      {
        id: '_record_key',
        removable: false,
        header: interfaceSettings.master.columns?.find((c: any) => c.fieldId === '_record_key')?.label || 'Key',
        sortable: true,
        sortKey: '_record_key',
        filterKey: '_record_key',
        style: interfaceSettings.master.columns?.find((c: any) => c.fieldId === '_record_key')?.width 
          ? { width: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === '_record_key').width}px`, minWidth: `${interfaceSettings.master.columns.find((c: any) => c.fieldId === '_record_key').width}px` } 
          : { minWidth: '96px' },
        accessor: (record: any) => {
          const rules = interfaceSettings?.master?.formattingRules || moduleData?.interfaceSettings?.master?.formattingRules || moduleData?.formattingRules || (moduleData?.config as any)?.formattingRules;
          const rowFmt = evaluateFormattingRules(rules, record, visibilityContext, { targetType: 'row' });
          const RowIcon = rowFmt.hasMatch && rowFmt.iconName ? (LucideIcons as any)[rowFmt.iconName] : null;
          const collabs = getRecordCollaborators(record.id, record._record_key);

          return (
            <span className="inline-flex items-center gap-1.5 font-normal text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {RowIcon && <RowIcon size={13} className={cn("shrink-0", rowFmt.iconColor || "text-rose-500")} />}
              <span>{record._record_key || '—'}</span>
              <RecordListPresence collaborators={collabs} compact />
              {rowFmt.hasMatch && rowFmt.badgeLabel && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 ml-0.5">
                  {rowFmt.badgeLabel}
                </span>
              )}
            </span>
          );
        }
      },
      ...builtColumns,
      {
        header: '',
        align: 'right' as const,
        width: 56,
        minWidth: 56,
        maxWidth: 64,
        sticky: 'right',
        className: 'text-right',
        filterable: false,
        accessor: (record: any) => {
          const isStarred = (record._starredUserIds || []).includes(resolvedCurrentUserId) || record.is_starred || record._is_starred || false;
          return (
            <RecordActionsCell
              record={record}
              onView={() => handleRecordClick(String(record.id))}
              onViewActivity={() => setActivityRecord(record)}
              onShare={() => setRecordToShare(record)}
              onDelete={() => setRecordToDelete(record.id)}
              onDuplicate={() => handleDuplicateRecord(record)}
              onMove={() => setRecordsToMove([record])}
              onToggleStar={() => handleToggleStar(record)}
              isStarred={isStarred}
              onCopyKey={() => handleCopyRecordKey(record)}
              onCopyLink={() => handleCopyRecordLink(record)}
              onQuickStatus={(status) => handleQuickUpdateStatus(record, status)}
              onQuickAssign={(assigneeId) => handleQuickUpdateAssignee(record, assigneeId)}
              statusOptions={moduleStatusOptions}
              members={members}
              currentUserId={resolvedCurrentUserId}
            />
          );
        }
      }
    ];

    const moduleFilterFields = (() => {
      const systemFieldOptions = [
        { id: '_record_key', label: 'Key', type: 'text' as const },
        { id: '_starred', label: 'Starred', type: 'boolean' as const },
        { id: 'assigneeId', label: 'Assignee', type: 'user' as const, userOptions: members },
        { id: 'status', label: 'Status', type: 'status' as const, options: moduleStatusOptions },
        { id: 'nextStep', label: 'Next Step', type: 'text' as const },
        { id: 'createdAt', label: 'Created At', type: 'date' as const },
        { id: 'updatedAt', label: 'Updated At', type: 'date' as const }
      ];
      const customFieldOptions = (allFields || []).map((f: any) => ({
        id: f.id,
        label: f.label || f.name || f.id,
        type: f.type || 'text',
        options: f.options,
        userOptions: ['user', 'member', 'assignee'].includes(f.type) || f.id === 'assigneeId' || f.id === 'assignee' ? members : undefined
      }));
      const map = new Map();
      [...systemFieldOptions, ...customFieldOptions].forEach(item => map.set(item.id, item));
      return Array.from(map.values());
    })();

    const tbConfig = (interfaceSettings.master as any)?.toolbar || {};

    return (
      <div key="layout-table" className="flex-1 h-full min-h-0 flex flex-col w-full overflow-hidden">
        <Table 
          key={`module_table_${moduleIdRaw || moduleData?.id}`}
          filterScopeId={moduleIdRaw || moduleData?.id}
          enableSavedViews={tbConfig.enableSavedViews !== false}
          scopeType="MODULE"
          scopeId={moduleIdRaw || moduleData?.id}
          tenantId={tenant?.id}
          token={(session as any)?.access_token}
          data={filteredRecords as any}
          onRowClick={(record) => handleRecordClick(String(record.id))}
          rowClassName={(record) => {
            const rules = interfaceSettings?.master?.formattingRules || moduleData?.interfaceSettings?.master?.formattingRules || moduleData?.formattingRules || (moduleData?.config as any)?.formattingRules;
            const res = evaluateFormattingRules(rules, record, visibilityContext, { targetType: 'row' });
            return res.hasMatch ? res.rowClassName : undefined;
          }}
          rowStyle={(record) => {
            const rules = interfaceSettings?.master?.formattingRules || moduleData?.interfaceSettings?.master?.formattingRules || moduleData?.formattingRules || (moduleData?.config as any)?.formattingRules;
            const res = evaluateFormattingRules(rules, record, visibilityContext, { targetType: 'row' });
            return res.hasMatch && Object.keys(res.customStyle).length > 0 ? res.customStyle : undefined;
          }}
          className="h-full flex-1 w-full"
          columns={tableColumns}
          density={tableDensity}
          loading={recordsQueryLoading || recordsQueryFetching || recordsIsPlaceholderData || isSearchPending}
          noContainer={true}
          searchable={true}
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={`Search ${(moduleData?.name || 'records').toLowerCase()}...`}
          enableGrouping={tbConfig.enableGrouping !== false}
          enableChartToggle={false}
          enableSpreadsheetMode={tbConfig.enableSpreadsheetMode === true}
          enableFilters={true}
          filterFields={moduleFilterFields}
          currentUserId={resolvedCurrentUserId}
          currentUserName={resolvedCurrentUserName}
          pagination={interfaceSettings.master.pagination?.enabled !== false}
          page={page}
          onPageChange={setPage}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          totalCount={totalRecords}
          pageSizeOptions={[10, 25, 50, 100]}
          enableSelection={tbConfig.enableBulkActions !== false}
          selectedRowIds={selection.selectedIds}
          onSelectionChange={(ids) => selection.setSelectedIds(ids)}
          hideInternalBulkBar={true}
          assigneeOptions={members}
          statusOptions={moduleStatusOptions}
          onBulkStar={handleBulkStar}
          onBulkAssign={handleBulkAssign}
          onBulkStatusChange={handleBulkStatusChange}
          onBulkMove={(_selectedIds, selectedItems) => {
            setRecordsToMove(selectedItems);
          }}
          onBulkDelete={canModule(moduleData?.id || moduleId || '', 'delete') ? handleBulkDelete : undefined}
          designMode={previewConfig?.designMode ? {
            selectedColumnId: previewConfig.selectedDesignTargetId,
            onSelectColumn: (colId) => previewConfig.onSelectDesignTarget?.(colId),
            onReorderColumn: previewConfig.onReorderColumn,
            onResizeColumn: previewConfig.onResizeColumn,
            onRemoveColumn: previewConfig.onRemoveColumn,
            onDropField: (fieldId, isSystem, targetColId, position) => {
              previewConfig.onAddColumnAt?.(fieldId, isSystem, targetColId, position);
            }
          } : undefined}
        />
      </div>
    );
  };

  if ((loading || platformLoading || isModuleMismatched) && (!moduleData || isModuleMismatched)) {
    return <PageLoader variant="panel" label="Loading module..." className="h-full flex-1" />;
  }

  if (!moduleData && !loading) {
    if (moduleError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] p-8 space-y-4">
          <LucideIcons.AlertCircle className="text-red-500" size={48} />
          <h2 className="text-xl font-bold">Failed to load module</h2>
          <p className="text-zinc-500">{(moduleError as any)?.message || "An unexpected error occurred"}</p>
          <button 
            onClick={() => navigate('/workspace')}
            className="px-6 py-2 bg-zinc-900 text-white rounded-xl font-bold"
          >
            Go Back
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] p-8 space-y-4">
        <LucideIcons.SearchX className="text-zinc-400" size={48} />
        <h2 className="text-xl font-bold">Module not found</h2>
        <p className="text-zinc-500">We couldn't find the module you're looking for ({moduleId}).</p>
        <button 
          onClick={() => navigate('/workspace')}
          className="px-6 py-2 bg-zinc-900 text-white rounded-xl font-bold"
        >
          Go Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full flex-1 min-h-0 h-full bg-transparent overflow-hidden">
      
      {/* Tier 1: Consistent Breadcrumbs & Context Action Bar */}
      {(() => {
        const isSplitLayout = (interfaceSettings.master?.layoutType || 'table') === 'split';
        const activeSplitRec = isSplitLayout && effectiveSelectedSplitRecordId
          ? records.find((r: any) => r.id === effectiveSelectedSplitRecordId)
          : null;
        const activeSplitKey = activeSplitRec?._record_key || null;

        return (
      <div
        onClick={previewConfig?.designMode ? () => previewConfig.onSelectDesignTarget?.('__table_settings') : undefined}
        className={cn(
          "sticky top-0 z-30 h-10 border-b border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between px-5 shrink-0 gap-3",
          previewConfig?.designMode && "cursor-pointer hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors"
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          {isPreview ? (
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="text-zinc-500 dark:text-zinc-400 font-medium">Workspace</span>
              <ChevronRight size={12} className="text-zinc-300 dark:text-zinc-700 shrink-0" />
              <span className={cn("truncate", activeSplitKey ? "text-zinc-600 dark:text-zinc-300 font-medium" : "font-semibold text-zinc-900 dark:text-white")}>
                {moduleData?.name || 'Module'}
              </span>
              {activeSplitKey && (
                <>
                  <ChevronRight size={12} className="text-zinc-300 dark:text-zinc-700 shrink-0" />
                  <span className="font-semibold text-zinc-900 dark:text-white shrink-0">
                    {activeSplitKey}
                  </span>
                </>
              )}
              {previewConfig?.designMode && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-medium">
                  Live Workspace UI
                </span>
              )}
            </div>
          ) : (
            <Breadcrumbs
              trailingCrumb={
                activeSplitKey
                  ? { label: activeSplitKey, copyValue: activeSplitKey }
                  : null
              }
            />
          )}
        </div>

        {/* Center/Right: Interactive Multi-View Switcher + Context Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Clean Tonal View Switcher Dropdown */}
          <div className="relative" ref={moreViewsDropdownRef}>
            {(() => {
              const ALL_MODULE_LAYOUTS = [
                { id: 'table', label: 'Table', description: 'Interactive grid with inline editing', icon: LucideIcons.Table2 },
                { id: 'split', label: 'Split View', description: 'Side-by-side list and detail pane', icon: LucideIcons.Columns2 },
                { id: 'kanban', label: 'Board', description: 'Status columns with drag cards', icon: LucideIcons.Kanban },
                { id: 'calendar', label: 'Calendar', description: 'Day, week, and month schedule', icon: LucideIcons.Calendar },
                { id: 'analytics', label: 'Analytics', description: 'Charts, trends, and aggregations', icon: LucideIcons.BarChart3 },
                { id: 'pipeline', label: 'Pipeline', description: 'Stage totals and deal cards', icon: LucideIcons.GitCommitHorizontal },
                { id: 'timeline', label: 'Timeline', description: 'Chronological activity stream', icon: LucideIcons.Clock },
                { id: 'gantt', label: 'Gantt Chart', description: 'Duration bars across dates', icon: LucideIcons.GanttChart },
                { id: 'cards', label: 'Gallery Cards', description: 'Grid of card records', icon: LucideIcons.LayoutGrid },
                { id: 'portfolio', label: 'Portfolio', description: 'Showcase with image carousels', icon: LucideIcons.Briefcase },
                { id: 'map', label: 'Geo Map', description: 'Geocoded records on Leaflet map', icon: LucideIcons.MapPin }
              ] as const;

              const currentLayout = interfaceSettings.master?.layoutType || 'table';
              const enabledViews: string[] | undefined = (interfaceSettings.master as any)?.toolbar?.enabledViews;
              const visibleLayouts = Array.isArray(enabledViews) && enabledViews.length > 0
                ? ALL_MODULE_LAYOUTS.filter(l => enabledViews.includes(l.id) || l.id === currentLayout)
                : ALL_MODULE_LAYOUTS;
              const activeLayout = ALL_MODULE_LAYOUTS.find((l) => l.id === currentLayout) || ALL_MODULE_LAYOUTS[0];
              const ActiveIcon = activeLayout.icon;

              return (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMoreViewsDropdown((prev) => !prev)}
                    className={cn(
                      'flex items-center justify-center gap-1.5 h-7.5 px-2.5 bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/80 border border-transparent text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors group shrink-0 cursor-pointer select-none',
                      showMoreViewsDropdown && 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30'
                    )}
                    title={`View: ${activeLayout.label} (click to switch)`}
                    aria-label={`Current view layout is ${activeLayout.label}. Click to switch view.`}
                  >
                    <ActiveIcon size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="hidden sm:inline">{activeLayout.label}</span>
                    <ChevronDown size={11} className={cn('text-zinc-400 transition-transform duration-150 shrink-0', showMoreViewsDropdown && 'rotate-180')} />
                  </button>

                  <AnimatePresence>
                    {showMoreViewsDropdown && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 4 }}
                        transition={{ duration: 0.12 }}
                        className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-1.5 z-50 divide-y divide-zinc-100 dark:divide-zinc-800/60"
                      >
                        <div className="px-2.5 py-1.5 mb-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Layout Views</span>
                            <span className="text-[10px] font-semibold text-indigo-500 dark:text-indigo-400">{activeLayout.label}</span>
                          </div>
                        </div>

                        <div className="py-1 space-y-0.5 max-h-80 overflow-y-auto custom-scrollbar">
                          {visibleLayouts.map((layout) => {
                            const LayoutIcon = layout.icon;
                            const isSelected = currentLayout === layout.id;
                            return (
                              <button
                                key={layout.id}
                                type="button"
                                onClick={() => handleSelectViewLayout(layout.id)}
                                className={cn(
                                  'w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer group',
                                  isSelected
                                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold'
                                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={cn(
                                      'w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                                      isSelected
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-800 dark:group-hover:text-zinc-200'
                                    )}
                                  >
                                    <LayoutIcon size={13} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs truncate leading-tight">{layout.label}</div>
                                    <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate leading-tight">{layout.description}</div>
                                  </div>
                                </div>
                                {isSelected && <LucideIcons.Check size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0 ml-2" />}
                              </button>
                            );
                          })}
                        </div>

                        {/* Row Density Switcher */}
                        <div className="pt-2 pb-1 px-1.5">
                          <div className="flex items-center justify-between px-1 mb-1.5">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Row density</span>
                            <span className="text-[10px] font-medium text-zinc-400 capitalize">{interfaceSettings.master?.density || 'standard'}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/90">
                            {(['compact', 'standard', 'spacious'] as const).map((d) => {
                              const isCurrentDensity = (interfaceSettings.master?.density || 'standard') === d;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => handleSelectViewDensity(d)}
                                  className={cn(
                                    'py-1 rounded-md text-[11px] font-medium capitalize transition-all cursor-pointer',
                                    isCurrentDensity
                                      ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                                  )}
                                >
                                  {d}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {(activeLayoutOverride || activeDensityOverride) && (
                          <div className="pt-1.5 mt-1 px-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectViewLayout(null);
                                handleSelectViewDensity(null);
                              }}
                              className="w-full text-center px-2 py-1.5 rounded-lg text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                            >
                              Reset to module default
                            </button>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              );
            })()}
          </div>

          {/* Configure Module (Admin only) */}
          {isTenantAdmin && (
            <button
              type="button"
              onClick={() => {
                const currentPath = location.pathname + location.search;
                const targetUrl = `/workspace/settings/builder/${moduleData?.id || moduleId}`;
                navigate(`${targetUrl}?returnUrl=${encodeURIComponent(currentPath)}`, { state: { returnUrl: currentPath } });
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 bg-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 border border-transparent hover:border-zinc-200/80 dark:hover:border-zinc-700/80 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-md text-xs font-medium transition-colors group shrink-0 cursor-pointer select-none"
              title="Configure Module in Studio"
            >
              <SlidersHorizontal size={13} className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors shrink-0" />
              <span>Configure</span>
            </button>
          )}

          {/* Custom Action Buttons */}
          {interfaceSettings.actions?.filter((act: any) => act.id !== 'act-1' && act.label?.trim().toLowerCase() !== 'export pdf')?.map((act: any) => {
            const ActionIcon = (LucideIcons as any)[act.icon] || LucideIcons.Zap;
            return (
              <button
                key={act.id}
                onClick={() => {
                  if ((act.actionType === 'export_pdf' || act.label?.trim().toLowerCase() === 'export pdf') && effectiveSelectedSplitRecordId) {
                    window.dispatchEvent(new CustomEvent('aurora:export-record-pdf', {
                      detail: { recordId: effectiveSelectedSplitRecordId }
                    }));
                    return;
                  }
                  const form = act.targetFormId
                    ? (moduleData as any)?.forms?.find((f: any) => f.id === act.targetFormId)
                    : (moduleData as any)?.forms?.find((f: any) => f.usage === 'action_trigger');
                  setActiveQuickAction(act);
                  setActionForm(form || null);
                  const defaults: any = {};
                  if (form) {
                    const allFormFields = form.isMultistep 
                      ? (form.steps || []).flatMap((s: any) => s.fields || [])
                      : (form.fields || []);
                    allFormFields.forEach((fObj: any) => {
                      const field = allFields.find(f => f.id === fObj.id);
                      const defVal = calculateDefaultValue(field, defaults);
                      if (defVal !== undefined && defVal !== null && defVal !== '') {
                        defaults[fObj.id] = defVal;
                      }
                    });
                    if (form.isMultistep && form.steps?.length > 0) {
                      const visibleSteps = form.steps.filter((s: any) => isFieldVisible(s, defaults, visibilityContext));
                      setActionStepId(visibleSteps[0]?.id || form.steps[0].id);
                    }
                  }
                  setActionFormData(defaults);
                  setActionFormErrors({});
                  setShowQuickActionModal(true);
                }}
                className="flex items-center gap-1.5 h-7 px-2 bg-white dark:bg-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-zinc-700/80 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium transition-all shadow-2xs cursor-pointer select-none"
              >
                <ActionIcon size={12} className="text-zinc-500 dark:text-zinc-400" />
                <span>{act.label}</span>
              </button>
            );
          })}

          {/* Direct Form Action Trigger Buttons (for forms with usage === 'action_trigger') */}
          {((moduleData as any)?.forms || [])
            .filter((f: any) => f.usage === 'action_trigger')
            .map((form: any) => {
              const btnLabel =
                form.settings?.actionButtonLabel ||
                form.settings?.workspaceButtonLabel ||
                form.name;
              return (
                <button
                  key={`form-action-${form.id}`}
                  type="button"
                  onClick={() => {
                    setActiveQuickAction({ id: form.id, label: btnLabel });
                    setActionForm(form);
                    const defaults: any = {};
                    const allFormFields = form.isMultistep
                      ? (form.steps || []).flatMap((s: any) => s.fields || [])
                      : (form.fields || []);
                    allFormFields.forEach((fObj: any) => {
                      const field = allFields.find((f) => f.id === fObj.id);
                      const defVal = calculateDefaultValue(field, defaults);
                      if (defVal !== undefined && defVal !== null && defVal !== '') {
                        defaults[fObj.id] = defVal;
                      }
                    });
                    if (form.settings?.autoTransitionStatus) {
                      defaults.status = form.settings.autoTransitionStatus;
                    }
                    if (form.isMultistep && form.steps?.length > 0) {
                      const visibleSteps = form.steps.filter((s: any) =>
                        isFieldVisible(s, defaults, visibilityContext)
                      );
                      setActionStepId(visibleSteps[0]?.id || form.steps[0].id);
                    }
                    setActionFormData(defaults);
                    setActionFormErrors({});
                    setShowQuickActionModal(true);
                  }}
                  className="flex items-center gap-1.5 h-7 px-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 rounded-lg text-xs font-semibold transition-all shadow-2xs cursor-pointer select-none"
                >
                  <LucideIcons.Zap size={12} className="text-amber-500" />
                  <span>{btnLabel}</span>
                </button>
              );
            })}
          
          {/* Linear / Notion Style Split Button for Create & Bulk Import */}
          <div className={cn("relative flex items-center shadow-xs", !canModule(moduleData?.id || moduleId || '', 'create') && "hidden")} ref={createDropdownRef}>
            {/* Primary Action Button */}
            <button 
              type="button"
              onClick={() => {
                const targetForm = workspaceCreateForms[0] || createForm;
                setSelectedCreateFormId(targetForm?.id || null);
                const baseDefaults: any = {};
                allFields.forEach((f: any) => {
                  const defVal = calculateDefaultValue(f, baseDefaults);
                  if (defVal !== undefined && defVal !== null && defVal !== '') {
                    baseDefaults[f.id] = defVal;
                  }
                });
                const initialDefaults = targetForm
                  ? resolveFormInitialValues(
                      targetForm,
                      moduleData?.layout || [],
                      moduleData?.workflow,
                      { user: platformUser || user, initialData: baseDefaults }
                    )
                  : baseDefaults;
                setNewEntryData(initialDefaults);
                evaluateAllDataPopulationRules(initialDefaults);
                setEditingRecord(null);
                if (moduleData?.tabs && moduleData.tabs.length > 0) {
                  setActiveTabId(moduleData.tabs[0].id);
                } else {
                  setActiveTabId(null);
                }
                
                if (targetForm && targetForm.isMultistep && targetForm.steps?.length > 0) {
                  const visibleSteps = targetForm.steps.filter((s: any) => isFieldVisible(s, initialDefaults, visibilityContext));
                  setActiveStepId(visibleSteps[0]?.id || targetForm.steps[0].id);
                } else {
                  setActiveStepId(null);
                }
                
                setShowNewEntryModal(true);
                setShowCreateDropdown(false);
              }}
              className="flex items-center gap-1.5 h-7.5 pl-2.5 pr-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-l-lg font-semibold text-xs transition-all cursor-pointer select-none border-r border-indigo-700/50 active:scale-[0.98]"
            >
              <Plus size={13} />
              <span>{createForm?.settings?.workspaceButtonLabel && createForm.settings.workspaceButtonLabel !== 'New Entry' ? createForm.settings.workspaceButtonLabel : 'Create'}</span>
            </button>

            {/* Dropdown Toggle Caret */}
            <button
              type="button"
              onClick={() => setShowCreateDropdown(!showCreateDropdown)}
              className="flex items-center justify-center w-5.5 h-7.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-r-lg text-xs transition-all cursor-pointer select-none active:scale-[0.98]"
              title="More creation options"
            >
              <ChevronDown size={11} className={cn("transition-transform duration-150", showCreateDropdown && "rotate-180")} />
            </button>

            {/* Linear / Notion Dropdown Popover */}
            <AnimatePresence>
              {showCreateDropdown && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute right-0 top-full mt-1.5 w-64 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-1.5 z-50 overflow-hidden font-sans"
                >
                  {(workspaceCreateForms.length > 0 ? workspaceCreateForms : [null]).map((cfItem: any, cfIdx: number) => (
                    <button
                      key={cfItem?.id || `default-create-${cfIdx}`}
                      type="button"
                      onClick={() => {
                        setSelectedCreateFormId(cfItem?.id || null);
                        const baseDefaults: any = {};
                        allFields.forEach((f: any) => {
                          const defVal = calculateDefaultValue(f, baseDefaults);
                          if (defVal !== undefined && defVal !== null && defVal !== '') {
                            baseDefaults[f.id] = defVal;
                          }
                        });
                        const initialDefaults = cfItem
                          ? resolveFormInitialValues(
                              cfItem,
                              moduleData?.layout || [],
                              moduleData?.workflow,
                              { user: platformUser || user, initialData: baseDefaults }
                            )
                          : baseDefaults;
                        setNewEntryData(initialDefaults);
                        evaluateAllDataPopulationRules(initialDefaults);
                        setEditingRecord(null);
                        if (moduleData?.tabs && moduleData.tabs.length > 0) {
                          setActiveTabId(moduleData.tabs[0].id);
                        } else {
                          setActiveTabId(null);
                        }
                        if (cfItem && cfItem.isMultistep && cfItem.steps?.length > 0) {
                          const visibleSteps = cfItem.steps.filter((s: any) => isFieldVisible(s, initialDefaults, visibilityContext));
                          setActiveStepId(visibleSteps[0]?.id || cfItem.steps[0].id);
                        } else {
                          setActiveStepId(null);
                        }
                        setShowNewEntryModal(true);
                        setShowCreateDropdown(false);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group cursor-pointer"
                    >
                      <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                        <Plus size={14} />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                          {cfItem ? cfItem.name : 'New Record'}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug line-clamp-1">
                          {cfItem?.settings?.description || cfItem?.description || 'Open single record creation form'}
                        </div>
                      </div>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setShowBulkPasteModal(true);
                      setShowCreateDropdown(false);
                    }}
                    className="w-full flex items-start gap-2.5 p-2 rounded-xl text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                      <ClipboardPaste size={14} />
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
                        <span>Create multiple</span>
                        <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">Ctrl+V</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                        Upload or paste from CSV, Excel or Sheets
                      </div>
                    </div>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
        );
      })()}

      {/* Main Content Area */}
      <div className="flex-1 w-full min-h-0 flex flex-col relative z-10 overflow-hidden">
        {Array.isArray((moduleData as any)?.config?.headerMetrics) &&
          (moduleData as any).config.headerMetrics.length > 0 && (
            <div className="px-6 pt-3 pb-1 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-950/30 shrink-0">
              <KpiRibbon
                metrics={(moduleData as any).config.headerMetrics}
                runtimeContext={{ moduleId: moduleData?.id || moduleId }}
                variant="strip"
              />
            </div>
          )}
        {recordsLoading || records.length > 0 ? (
          interfaceSettings.master.layoutType === 'split' ? (
            renderSplitView()
          ) : interfaceSettings.master.layoutType === 'pipeline' ? (
            <div key="layout-pipeline" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderPipelineView()}</div>
          ) : interfaceSettings.master.layoutType === 'kanban' ? (
            <div key="layout-kanban" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderKanbanView()}</div>
          ) : interfaceSettings.master.layoutType === 'calendar' ? (
            <div key="layout-calendar" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderCalendarView()}</div>
          ) : interfaceSettings.master.layoutType === 'map' ? (
            <div key="layout-map" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderMapView()}</div>
          ) : interfaceSettings.master.layoutType === 'cards' ? (
            <div key="layout-cards" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderCardsView()}</div>
          ) : interfaceSettings.master.layoutType === 'portfolio' ? (
            <div key="layout-portfolio" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderPortfolioView()}</div>
          ) : interfaceSettings.master.layoutType === 'timeline' ? (
            <div key="layout-timeline" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderTimelineView()}</div>
          ) : interfaceSettings.master.layoutType === 'gantt' ? (
            <div key="layout-gantt" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderGanttView()}</div>
          ) : interfaceSettings.master.layoutType === 'analytics' ? (
            <div key="layout-analytics" className="flex-1 p-6 overflow-y-auto custom-scrollbar">{renderAnalyticsView()}</div>
          ) : (
            renderTableView()
          )
        ) : (
          <div key="layout-empty" className="flex-1 p-8 flex items-center justify-center">
            <div className="p-12 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-3xl text-center space-y-4 max-w-md w-full">
              <div className="w-16 h-16 bg-zinc-50 dark:bg-zinc-900 rounded-full flex items-center justify-center mx-auto border border-zinc-200 dark:border-zinc-800">
                <Icon size={24} className="text-zinc-400 dark:text-zinc-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">No data found in {moduleData?.name || 'Module'}</h3>
                <p className="text-zinc-500 text-xs mt-1">Start by creating your first entry or importing data.</p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button 
                  onClick={() => {
                    const initialDefaults = {};
                    allFields.forEach((f: any) => {
                      if (f.defaultValue !== undefined && f.defaultValue !== '') {
                        (initialDefaults as any)[f.id] = f.defaultValue;
                      }
                    });
                    setNewEntryData(initialDefaults);
                    evaluateAllDataPopulationRules(initialDefaults);
                    setEditingRecord(null);
                    if (moduleData?.tabs && moduleData.tabs.length > 0) {
                      setActiveTabId(moduleData.tabs[0].id);
                    } else {
                      setActiveTabId(null);
                    }

                    if (createForm && createForm.isMultistep && createForm.steps?.length > 0) {
                      const visibleSteps = createForm.steps.filter((s: any) => isFieldVisible(s, initialDefaults, visibilityContext));
                      setActiveStepId(visibleSteps[0]?.id || createForm.steps[0].id);
                    } else {
                      setActiveStepId(null);
                    }

                    setShowNewEntryModal(true);
                  }}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer"
                >
                  Create
                </button>

                <button 
                  onClick={() => setShowBulkPasteModal(true)}
                  className="px-5 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white rounded-xl text-xs font-semibold transition-all shadow-xs border border-zinc-200 dark:border-zinc-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste size={13} className="text-zinc-400 dark:text-zinc-400" />
                  <span>Create multiple</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <AuroraModal
        isOpen={showNewEntryModal}
        onClose={() => {
          setShowNewEntryModal(false);
          setEditingRecord(null);
          setNewEntryData({});
        }}
        className="max-w-2xl"
      >
              {/* Modal Header */}
              <div className="px-6 py-4.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/40 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <Plus size={18} strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white truncate">
                        {createForm ? createForm.name : `New ${moduleData?.name || 'Record'} Entry`}
                      </h2>
                      {moduleData?.name && createForm?.name !== moduleData.name && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200/50 dark:border-zinc-700/50 shrink-0">
                          {moduleData.name}
                        </span>
                      )}
                    </div>
                    {createForm?.settings?.description ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {createForm.settings.description}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
                        Fill in the details below to create a new record.
                      </p>
                    )}
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => {
                    setShowNewEntryModal(false);
                    setEditingRecord(null);
                    setNewEntryData({});
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer shrink-0 ml-3"
                  title="Close"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-6 max-h-[62vh] overflow-y-auto custom-scrollbar w-full">
                {createForm ? (
                  <div className="space-y-6 w-full">
                    {createForm.isMultistep && (
                      <div className="flex items-center gap-2 px-1 mb-5 pb-4 border-b border-zinc-100 dark:border-zinc-800/80 overflow-x-auto no-scrollbar">
                        {createForm.steps
                          .filter((s: any) => isFieldVisible(s, newEntryData, visibilityContext))
                          .map((step: any, idx: number, list: any[]) => {
                            const isActive = activeStepId === step.id;
                            const activeIdx = list.findIndex(s => s.id === activeStepId);
                            const isCompleted = activeIdx > idx;

                            return (
                              <div key={step.id} className="flex items-center gap-2 shrink-0">
                                <div className={cn(
                                  "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                  isActive 
                                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30" 
                                    : isCompleted 
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" 
                                      : "bg-zinc-100 dark:bg-zinc-800/60 text-zinc-400 dark:text-zinc-500 border border-transparent"
                                )}>
                                  <span className={cn(
                                    "w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold",
                                    isActive 
                                      ? "bg-indigo-600 text-white" 
                                      : isCompleted 
                                        ? "bg-emerald-500 text-white" 
                                        : "bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300"
                                  )}>
                                    {isCompleted ? <LucideIcons.Check size={10} strokeWidth={3} /> : idx + 1}
                                  </span>
                                  <span>{step.title}</span>
                                </div>
                                {idx < list.length - 1 && (
                                  <div className="w-4 h-px bg-zinc-200 dark:bg-zinc-800" />
                                )}
                              </div>
                            );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-12 gap-x-5 gap-y-4 w-full font-sans select-none">
                      {(() => {
                        const currentStep = createForm.isMultistep 
                          ? createForm.steps.find((s: any) => s.id === activeStepId)
                          : null;
                        const fields = currentStep ? currentStep.fields : createForm.fields;

                        return fields.map((fObj: any) => {
                          const isVisual = fObj.id.startsWith('visual-');
                          const field = isVisual ? null : allFields.find(f => f.id === fObj.id);
                          if (!isVisual && !field) return null;

                          // Evaluate Visibility
                          if (!isFieldVisible(fObj, newEntryData, visibilityContext)) return null;

                          const labelOverride = fObj.labelOverride || field?.label;
                          const isRequired = fObj.required || field?.required;
                          const isReadOnly = fObj.readOnly || (field as any)?.readOnly;

                          return (
                            <div key={fObj.id} className={cn(
                              "flex flex-col",
                              fObj.width === 'half' || fObj.width === '6' ? "col-span-12 sm:col-span-6" :
                              fObj.width === 'one-third' || fObj.width === '4' ? "col-span-12 sm:col-span-4" :
                              fObj.width === 'two-thirds' || fObj.width === '8' ? "col-span-12 sm:col-span-8" :
                              fObj.width === 'one-quarter' || fObj.width === '3' ? "col-span-12 sm:col-span-3" :
                              "col-span-12"
                            )}>
                              {isVisual ? (
                                <div className="py-1">
                                  {fObj.type === 'heading' && (
                                    <h4 className="font-bold text-zinc-900 dark:text-white text-sm pt-2 pb-1 border-b border-zinc-100 dark:border-zinc-800/80 mb-2 flex items-center gap-2">
                                      {fObj.labelOverride || 'Section Heading'}
                                    </h4>
                                  )}
                                  {fObj.type === 'divider' && (
                                    <div className="w-full h-px bg-zinc-200 dark:bg-zinc-800 my-2" />
                                  )}
                                  {fObj.type === 'spacer' && (
                                    <div style={{ height: fObj.height === 'sm' ? 12 : fObj.height === 'lg' ? 40 : fObj.height === 'xl' ? 64 : 20 }} />
                                  )}
                                  {fObj.type === 'html-text' && (
                                    <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed prose dark:prose-invert max-w-none">
                                      {fObj.labelOverride || 'Text content goes here...'}
                                    </div>
                                  )}
                                </div>
                              ) : field?.type === 'repeatableGroup' ? (
                                (() => {
                                  const rawSubs = Array.isArray(field.fields) ? field.fields : [];
                                  const activeSubs = Array.isArray(fObj.includedSubFieldIds)
                                    ? fObj.includedSubFieldIds
                                        .map(
                                          (subId: string) =>
                                            rawSubs.find((sf: any) => sf && sf.id === subId) ||
                                            allFields.find((af: any) => af && af.id === subId)
                                        )
                                        .filter(Boolean)
                                    : rawSubs;
                                  const repField = {
                                    ...field,
                                    label: labelOverride || field.label,
                                    collapsible: fObj.collapsible ?? true,
                                    defaultCollapsed: fObj.defaultCollapsed ?? false,
                                    fields: activeSubs,
                                  };
                                  return (
                                    <CollapsibleFieldGroup
                                      field={repField}
                                      count={(newEntryData[field.id] || []).length}
                                    >
                                      <RepeatableGroupBlock
                                        field={repField}
                                        value={newEntryData[field.id] || []}
                                        onChange={(val) => handleFieldChange(field.id, val)}
                                        readOnly={isReadOnly}
                                        hideHeader
                                      />
                                    </CollapsibleFieldGroup>
                                  );
                                })()
                              ) : ['fieldGroup', 'group', 'card', 'accordion'].includes(
                                  field?.type || ''
                                ) ? (
                                (() => {
                                  const rawChildren = Array.isArray(field?.fields)
                                    ? field!.fields!
                                    : [];
                                  const activeChildren = Array.isArray(fObj.includedSubFieldIds)
                                    ? fObj.includedSubFieldIds
                                        .map(
                                          (subId: string) =>
                                            rawChildren.find((cf: any) => cf && cf.id === subId) ||
                                            allFields.find((af: any) => af && af.id === subId)
                                        )
                                        .filter(Boolean)
                                    : rawChildren;
                                  const grpField = {
                                    ...field!,
                                    label: labelOverride || field!.label,
                                    collapsible: fObj.collapsible ?? true,
                                    defaultCollapsed: fObj.defaultCollapsed ?? false,
                                    fields: activeChildren,
                                  };
                                  return (
                                    <CollapsibleFieldGroup field={grpField}>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                        {activeChildren.map((nestedField: any) => {
                                          if (
                                            !isFieldVisible(
                                              nestedField,
                                              newEntryData,
                                              visibilityContext
                                            )
                                          )
                                            return null;
                                          return (
                                            <div key={nestedField.id} className="flex flex-col">
                                              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5">
                                                <span>
                                                  {nestedField.label}
                                                  {nestedField.required && (
                                                    <span className="text-rose-500 ml-1">*</span>
                                                  )}
                                                </span>
                                              </label>
                                              <FieldInput
                                                field={nestedField}
                                                value={newEntryData[nestedField.id]}
                                                onChange={(val, metadata) =>
                                                  handleFieldChange(nestedField.id, val, metadata)
                                                }
                                                recordData={newEntryData}
                                                readonly={Boolean(isReadOnly || nestedField.readonly)}
                                                allFields={allFields}
                                              />
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </CollapsibleFieldGroup>
                                  );
                                })()
                              ) : (
                                <>
                                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5 relative group/label">
                                    <span className="flex items-center gap-1.5">
                                      <span>{labelOverride}</span>
                                      {isRequired && <span className="text-rose-500 font-bold">*</span>}
                                    </span>
                                    {field?.tooltip && (
                                      <div className="relative cursor-help">
                                        <LucideIcons.HelpCircle size={11} className="text-zinc-400 hover:text-indigo-500 transition-colors" />
                                        <div className="absolute bottom-full right-0 mb-1.5 px-2.5 py-1.5 bg-zinc-900 text-white text-[10px] rounded-lg opacity-0 group-hover/label:opacity-100 pointer-events-none transition-all duration-200 whitespace-pre-wrap w-48 shadow-xl border border-white/10 z-50">
                                          {field.tooltip}
                                          <div className="absolute top-full right-2 border-4 border-transparent border-t-zinc-900" />
                                        </div>
                                      </div>
                                    )}
                                  </label>
                                  <FieldInput 
                                    field={field!}
                                    value={getFieldValue(newEntryData, field!.id, field!.name)}
                                    onChange={(val, metadata) => handleFieldChange(field!.id, val, metadata)}
                                    recordData={newEntryData}
                                    readonly={isReadOnly}
                                    allFields={allFields}
                                  />
                                  {field?.helperText && (
                                    <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1 font-medium leading-tight">{field.helperText}</p>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                ) : (
                  <>
                    {visibleTabs && visibleTabs.length > 0 && (
                      <div className="flex gap-1.5 mb-5 p-1 bg-zinc-100 dark:bg-zinc-900/60 rounded-xl overflow-x-auto no-scrollbar border border-zinc-200/60 dark:border-zinc-800/60">
                        {visibleTabs.map((tab: any) => (
                          <button
                            key={tab.id}
                            onClick={() => setActiveTabId(tab.id)}
                            className={cn(
                              "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer",
                              activeTabId === tab.id
                                ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs font-bold"
                                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                            )}
                          >
                            {interfaceSettings.detail?.showTabIcons && (
                              <DynamicIcon name={tab.iconName || 'Layout'} size={13} className="shrink-0" />
                            )}
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {moduleData?.layout ? (
                      <div className="grid grid-cols-12 gap-x-5 gap-y-4 w-full">
                        {(moduleData.layout || [])
                          .filter((field: ModuleField) => {
                            if (visibleTabs.length === 0) return true;
                            const firstTabId = visibleTabs[0]?.id;
                            const fieldTabId = field.tabId || firstTabId;
                            return fieldTabId === activeTabId;
                          })
                          .sort((a, b) => ((a.rowIndex || 0) - (b.rowIndex || 0)) || ((a.startCol || 0) - (b.startCol || 0)))
                          .map((field: ModuleField) => {
                            if (!isFieldVisible(field, newEntryData, visibilityContext)) return null;
                            
                            return (
                                <div 
                                  key={field.id} 
                                  className={cn(
                                    "flex flex-col",
                                    field.colSpan === 1 ? "col-span-1" :
                                    field.colSpan === 2 ? "col-span-2" :
                                    field.colSpan === 3 ? "col-span-3" :
                                    field.colSpan === 4 ? "col-span-4" :
                                    field.colSpan === 5 ? "col-span-5" :
                                    field.colSpan === 6 ? "col-span-12 sm:col-span-6" :
                                    field.colSpan === 7 ? "col-span-7" :
                                    field.colSpan === 8 ? "col-span-8" :
                                    field.colSpan === 9 ? "col-span-9" :
                                    field.colSpan === 10 ? "col-span-10" :
                                    field.colSpan === 11 ? "col-span-11" : "col-span-12"
                                  )}
                                  style={{
                                    gridColumnStart: field.startCol ? field.startCol + 1 : 'auto',
                                    gridRowStart: (field.rowIndex !== undefined) ? field.rowIndex + 1 : 'auto'
                                  }}
                                >
                                {field.type === 'heading' ? (
                                  <h4 className={cn(
                                    "font-bold text-zinc-900 dark:text-white pt-2 pb-1 border-b border-zinc-100 dark:border-zinc-800/80 mb-2 flex items-center gap-2",
                                    field.options?.[0] === 'h1' ? "text-xl" :
                                    field.options?.[0] === 'h3' ? "text-sm" :
                                    field.options?.[0] === 'h4' ? "text-xs" : "text-base"
                                  )}>{field.label}</h4>
                                ) : field.type === 'divider' ? (
                                  <div className="w-full h-px bg-zinc-200 dark:bg-zinc-800 my-2" />
                                ) : field.type === 'spacer' ? (
                                  <div className="w-full h-6" />
                                ) : field.type === 'alert' ? (
                                  <div className={cn(
                                    "p-3 rounded-xl border text-xs",
                                    field.options?.[0] === 'success' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400" :
                                    field.options?.[0] === 'warning' ? "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400" :
                                    field.options?.[0] === 'error' ? "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400" :
                                    "bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                                  )}>
                                    {field.label}
                                  </div>
                                ) : ['fieldGroup', 'group', 'card', 'accordion', 'tabs_nested'].includes(field.type) ? (
                                  <CollapsibleFieldGroup field={field}>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                      {(field.fields || []).map((nestedField: any) => {
                                        if (!isFieldVisible(nestedField, newEntryData[field.id] || {}, visibilityContext)) return null;
                                        return (
                                        <div key={nestedField.id} className="flex flex-col">
                                          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5 relative group/label">
                                            <span>{nestedField.label}</span>
                                            {nestedField.tooltip && (
                                              <div className="relative cursor-help">
                                                <LucideIcons.HelpCircle size={11} className="text-zinc-400 hover:text-indigo-500 transition-colors" />
                                                <div className="absolute bottom-full right-0 mb-1.5 px-2.5 py-1.5 bg-zinc-900 text-white text-[10px] rounded-lg opacity-0 group-hover/label:opacity-100 pointer-events-none transition-all duration-200 whitespace-pre-wrap w-48 shadow-xl border border-white/10 z-50">
                                                  {nestedField.tooltip}
                                                  <div className="absolute top-full right-2 border-4 border-transparent border-t-zinc-900" />
                                                </div>
                                              </div>
                                            )}
                                          </label>
                                          <FieldInput 
                                            field={nestedField}
                                            value={(() => {
                                              const val = newEntryData[field.id]?.[nestedField.id];
                                              if (val !== undefined) return val;
                                              return calculateDefaultValue(nestedField, newEntryData[field.id] || {});
                                            })()}
                                            onChange={(val, metadata) => handleFieldChange(nestedField.id, val, metadata)}
                                            recordData={newEntryData[field.id] || {}}
                                            allFields={allFields}
                                          />
                                        </div>
                                      )})}
                                    </div>
                                  </CollapsibleFieldGroup>
                                ) : field.type === 'global_metric' ? (
                                  <GlobalMetricEmbed
                                    config={(field as any).metricConfig || { kpiId: '', variant: 'compact' }}
                                    runtimeContext={{ moduleId: moduleData?.id || moduleId }}
                                  />
                                ) : field.type === 'repeatableGroup' ? (
                                  <CollapsibleFieldGroup field={field} count={(newEntryData[field.id] || []).length}>
                                    <RepeatableGroupBlock 
                                      field={field}
                                      value={newEntryData[field.id] || []}
                                      onChange={(val) => handleFieldChange(field.id, val)}
                                      hideHeader={true}
                                    />
                                  </CollapsibleFieldGroup>
                                ) : (
                                  <>
                                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5 relative group/label">
                                      <span className="flex items-center gap-1.5">
                                        <span>{field.label}</span>
                                        {field.required && <span className="text-rose-500 font-bold">*</span>}
                                      </span>
                                      {field.tooltip && (
                                        <div className="relative cursor-help">
                                          <LucideIcons.HelpCircle size={11} className="text-zinc-400 hover:text-indigo-500 transition-colors" />
                                          <div className="absolute bottom-full right-0 mb-1.5 px-2.5 py-1.5 bg-zinc-900 text-white text-[10px] rounded-lg opacity-0 group-hover/label:opacity-100 pointer-events-none transition-all duration-200 whitespace-pre-wrap w-48 shadow-xl border border-white/10 z-50">
                                            {field.tooltip}
                                            <div className="absolute top-full right-2 border-4 border-transparent border-t-zinc-900" />
                                          </div>
                                        </div>
                                      )}
                                    </label>
                                    <FieldInput 
                                      field={field}
                                      value={(() => {
                                      const val = newEntryData[field.id];
                                      if (val !== undefined) return val;
                                      return calculateDefaultValue(field, newEntryData);
                                    })()}
                                      onChange={(val, metadata) => handleFieldChange(field.id, val, metadata)}
                                      recordData={newEntryData}
                                      allFields={allFields}
                                    />
                                    {field?.helperText && (
                                     <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1 font-medium leading-tight">{field.helperText}</p>
                                   )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="text-zinc-500 text-sm italic">
                        No fields configured for this layout.
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-zinc-400 dark:text-zinc-500 font-medium hidden sm:flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shadow-2xs">Esc</span>
                  <span>to cancel</span>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                  {createForm?.isMultistep && activeStepId !== createForm.steps[0].id ? (
                    <button
                      type="button"
                      onClick={() => {
                        const visibleSteps = createForm.steps.filter((s: any) => isFieldVisible(s, newEntryData, visibilityContext));
                        const currentIdx = visibleSteps.findIndex((s: any) => s.id === activeStepId);
                        if (currentIdx > 0) {
                          setActiveStepId(visibleSteps[currentIdx - 1].id);
                        }
                      }}
                      className="px-4 h-9 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 border border-zinc-200 dark:border-zinc-700 rounded-xl font-semibold text-xs text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-2xs"
                    >
                      Back
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => {
                        setShowNewEntryModal(false);
                        setEditingRecord(null);
                        setNewEntryData({});
                      }}
                      className="px-4 h-9 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 border border-zinc-200 dark:border-zinc-700 rounded-xl font-semibold text-xs text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-2xs"
                    >
                      Cancel
                    </button>
                  )}
                  <button 
                    type="button"
                    onClick={async () => {
                      if (createForm?.isMultistep) {
                        // Validation
                        const currentStep = createForm.steps.find((s: any) => s.id === activeStepId);
                        const fieldsToValidate = currentStep ? currentStep.fields : [];
                        let hasErrors = false;
                        fieldsToValidate.forEach((fObj: any) => {
                          if (fObj.id.startsWith('visual-')) return;
                          if (!isFieldVisible(fObj, newEntryData, visibilityContext)) return;
                          const field = allFields.find(f => f.id === fObj.id);
                          const isRequired = fObj.required || field?.required;
                          const value = newEntryData[fObj.id];
                          if (isRequired && (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0))) {
                            hasErrors = true;
                          }
                        });
                        if (hasErrors) {
                          toast.error('Please fill in all required fields.');
                          return;
                        }

                        const visibleSteps = createForm.steps.filter((s: any) => isFieldVisible(s, newEntryData, visibilityContext));
                        const currentIdx = visibleSteps.findIndex((s: any) => s.id === activeStepId);
                        if (currentIdx < visibleSteps.length - 1) {
                          setActiveStepId(visibleSteps[currentIdx + 1].id);
                          return;
                        }
                      }
                      handleCreateEntry();
                    }}
                    disabled={isSubmitting}
                    className="px-5 h-9 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-indigo-500/25 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <AuroraSpinner size={14} />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>
                        {createForm?.isMultistep && activeStepId !== createForm.steps[createForm.steps.length - 1].id 
                          ? 'Continue' 
                          : (createForm?.settings?.submitLabel || 'Create Record')}
                      </span>
                    )}
                  </button>
                </div>
              </div>
      </AuroraModal>

      <AuroraModal
        isOpen={showQuickActionModal}
        onClose={() => {
          setShowQuickActionModal(false);
          setActiveQuickAction(null);
          setActionForm(null);
          setActionFormData({});
        }}
        className="max-w-2xl"
      >
              {/* Modal Header */}
              <div className="px-6 py-4.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/40 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <LucideIcons.Zap size={18} strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white truncate">
                      {activeQuickAction?.label || 'Quick Action'}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {actionForm?.settings?.description || 'Execute this action on the workspace module.'}
                    </p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => {
                    setShowQuickActionModal(false);
                    setActiveQuickAction(null);
                    setActionForm(null);
                    setActionFormData({});
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer shrink-0 ml-3"
                  title="Close"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-6 max-h-[62vh] overflow-y-auto custom-scrollbar w-full">
                {actionForm ? (
                  <div className="space-y-6 w-full">
                    {actionForm.isMultistep && (
                      <div className="flex items-center gap-2 px-1 mb-5 pb-4 border-b border-zinc-100 dark:border-zinc-800/80 overflow-x-auto no-scrollbar">
                        {actionForm.steps
                          .filter((s: any) => isFieldVisible(s, actionFormData, visibilityContext))
                          .map((step: any, idx: number, list: any[]) => {
                            const isActive = actionStepId === step.id;
                            const activeIdx = list.findIndex(s => s.id === actionStepId);
                            const isCompleted = activeIdx > idx;

                            return (
                              <div key={step.id} className="flex items-center gap-2 shrink-0">
                                <div className={cn(
                                  "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                  isActive 
                                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30" 
                                    : isCompleted 
                                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" 
                                      : "bg-zinc-100 dark:bg-zinc-800/60 text-zinc-400 dark:text-zinc-500 border border-transparent"
                                )}>
                                  <span className={cn(
                                    "w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold",
                                    isActive 
                                      ? "bg-indigo-600 text-white" 
                                      : isCompleted 
                                        ? "bg-emerald-500 text-white" 
                                        : "bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300"
                                  )}>
                                    {isCompleted ? <LucideIcons.Check size={10} strokeWidth={3} /> : idx + 1}
                                  </span>
                                  <span>{step.title}</span>
                                </div>
                                {idx < list.length - 1 && (
                                  <div className="w-4 h-px bg-zinc-200 dark:bg-zinc-800" />
                                )}
                              </div>
                            );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-12 gap-x-5 gap-y-4 w-full font-sans select-none">
                      {(() => {
                        const currentStep = actionForm.isMultistep 
                          ? actionForm.steps.find((s: any) => s.id === actionStepId)
                          : null;
                        const fields = currentStep ? currentStep.fields : actionForm.fields;

                        return (fields || []).map((fObj: any) => {
                          const isVisual = fObj.id.startsWith('visual-');
                          const field = isVisual ? null : allFields.find(f => f.id === fObj.id);
                          if (!isVisual && !field) return null;

                          // Evaluate Visibility
                          if (!isFieldVisible(fObj, actionFormData, visibilityContext)) return null;

                          const labelOverride = fObj.labelOverride || field?.label;
                          const isRequired = fObj.required || field?.required;
                          const isReadOnly = fObj.readOnly || (field as any)?.readOnly;
                          const error = actionFormErrors[fObj.id];

                          return (
                            <div key={fObj.id} className={cn(
                              "flex flex-col",
                              fObj.width === 'half' || fObj.width === '6' ? "col-span-12 sm:col-span-6" :
                              fObj.width === 'one-third' || fObj.width === '4' ? "col-span-12 sm:col-span-4" :
                              fObj.width === 'two-thirds' || fObj.width === '8' ? "col-span-12 sm:col-span-8" :
                              fObj.width === 'one-quarter' || fObj.width === '3' ? "col-span-12 sm:col-span-3" :
                              "col-span-12"
                            )}>
                              {isVisual ? (
                                <div className="py-1">
                                  {fObj.type === 'heading' && (
                                    <h4 className="font-bold text-zinc-900 dark:text-white text-sm pt-2 pb-1 border-b border-zinc-100 dark:border-zinc-800/80 mb-2 flex items-center gap-2">
                                      {fObj.labelOverride || 'Section Heading'}
                                    </h4>
                                  )}
                                  {fObj.type === 'divider' && (
                                    <div className="w-full h-px bg-zinc-200 dark:bg-zinc-800 my-2" />
                                  )}
                                  {fObj.type === 'spacer' && (
                                    <div style={{ height: fObj.height === 'sm' ? 12 : fObj.height === 'lg' ? 40 : fObj.height === 'xl' ? 64 : 20 }} />
                                  )}
                                  {fObj.type === 'html-text' && (
                                    <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed prose dark:prose-invert max-w-none">
                                      {fObj.labelOverride || 'Text content goes here...'}
                                    </div>
                                  )}
                                </div>
                              ) : field?.type === 'repeatableGroup' ? (
                                (() => {
                                  const rawSubs = Array.isArray(field.fields) ? field.fields : [];
                                  const activeSubs = Array.isArray(fObj.includedSubFieldIds)
                                    ? fObj.includedSubFieldIds
                                        .map(
                                          (subId: string) =>
                                            rawSubs.find((sf: any) => sf && sf.id === subId) ||
                                            allFields.find((af: any) => af && af.id === subId)
                                        )
                                        .filter(Boolean)
                                    : rawSubs;
                                  const repField = {
                                    ...field,
                                    label: labelOverride || field.label,
                                    collapsible: fObj.collapsible ?? true,
                                    defaultCollapsed: fObj.defaultCollapsed ?? false,
                                    fields: activeSubs,
                                  };
                                  return (
                                    <CollapsibleFieldGroup
                                      field={repField}
                                      count={(actionFormData[field.id] || []).length}
                                    >
                                      <RepeatableGroupBlock
                                        field={repField}
                                        value={actionFormData[field.id] || []}
                                        onChange={(val) =>
                                          setActionFormData((prev) => ({
                                            ...prev,
                                            [field.id]: val,
                                          }))
                                        }
                                        readOnly={isReadOnly}
                                        hideHeader
                                      />
                                    </CollapsibleFieldGroup>
                                  );
                                })()
                              ) : ['fieldGroup', 'group', 'card', 'accordion'].includes(
                                  field?.type || ''
                                ) ? (
                                (() => {
                                  const rawChildren = Array.isArray(field?.fields)
                                    ? field!.fields!
                                    : [];
                                  const activeChildren = Array.isArray(fObj.includedSubFieldIds)
                                    ? fObj.includedSubFieldIds
                                        .map(
                                          (subId: string) =>
                                            rawChildren.find((cf: any) => cf && cf.id === subId) ||
                                            allFields.find((af: any) => af && af.id === subId)
                                        )
                                        .filter(Boolean)
                                    : rawChildren;
                                  const grpField = {
                                    ...field!,
                                    label: labelOverride || field!.label,
                                    collapsible: fObj.collapsible ?? true,
                                    defaultCollapsed: fObj.defaultCollapsed ?? false,
                                    fields: activeChildren,
                                  };
                                  return (
                                    <CollapsibleFieldGroup field={grpField}>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                        {activeChildren.map((nestedField: any) => {
                                          if (
                                            !isFieldVisible(
                                              nestedField,
                                              actionFormData,
                                              visibilityContext
                                            )
                                          )
                                            return null;
                                          return (
                                            <div key={nestedField.id} className="flex flex-col">
                                              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5">
                                                <span>
                                                  {nestedField.label}
                                                  {nestedField.required && (
                                                    <span className="text-rose-500 ml-1">*</span>
                                                  )}
                                                </span>
                                              </label>
                                              <FieldInput
                                                field={nestedField}
                                                value={actionFormData[nestedField.id]}
                                                onChange={(val) =>
                                                  setActionFormData((prev) => ({
                                                    ...prev,
                                                    [nestedField.id]: val,
                                                  }))
                                                }
                                                recordData={actionFormData}
                                                readonly={Boolean(isReadOnly || nestedField.readonly)}
                                                allFields={allFields}
                                              />
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </CollapsibleFieldGroup>
                                  );
                                })()
                              ) : (
                                <>
                                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-1.5 mb-1.5 relative group/label">
                                    <span className="flex items-center gap-1.5">
                                      <span>{labelOverride}</span>
                                      {isRequired && <span className="text-rose-500 font-bold">*</span>}
                                    </span>
                                    {field?.tooltip && (
                                      <div className="relative cursor-help">
                                        <LucideIcons.HelpCircle size={11} className="text-zinc-400 hover:text-indigo-500 transition-colors" />
                                        <div className="absolute bottom-full right-0 mb-1.5 px-2.5 py-1.5 bg-zinc-900 text-white text-[10px] rounded-lg opacity-0 group-hover/label:opacity-100 pointer-events-none transition-all duration-200 whitespace-pre-wrap w-48 shadow-xl border border-white/10 z-50">
                                          {field.tooltip}
                                          <div className="absolute top-full right-2 border-4 border-transparent border-t-zinc-900" />
                                        </div>
                                      </div>
                                    )}
                                  </label>
                                  <FieldInput 
                                    field={field!}
                                    value={actionFormData[field!.id]}
                                    onChange={(val) => {
                                      setActionFormData(prev => ({ ...prev, [field!.id]: val }));
                                      if (actionFormErrors[field!.id]) {
                                        setActionFormErrors(prev => {
                                          const next = { ...prev };
                                          delete next[field!.id];
                                          return next;
                                        });
                                      }
                                    }}
                                    recordData={actionFormData}
                                    readonly={isReadOnly}
                                    allFields={allFields}
                                  />
                                  {error && (
                                    <p className="text-[10px] text-rose-500 mt-1 font-semibold">{error}</p>
                                  )}
                                  {field?.helperText && !error && (
                                    <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1 font-medium leading-tight">{field.helperText}</p>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-zinc-500 italic text-xs">
                    No action form layout configured. Click Submit to execute.
                  </div>
                )}
              </div>
              <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-zinc-400 dark:text-zinc-500 font-medium hidden sm:flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shadow-2xs">Esc</span>
                  <span>to cancel</span>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                  {actionForm?.isMultistep && actionStepId !== actionForm.steps[0].id ? (
                    <button
                      type="button"
                      onClick={() => {
                        const visibleSteps = actionForm.steps.filter((s: any) => isFieldVisible(s, actionFormData, visibilityContext));
                        const currentIdx = visibleSteps.findIndex((s: any) => s.id === actionStepId);
                        if (currentIdx > 0) {
                          setActionStepId(visibleSteps[currentIdx - 1].id);
                        }
                      }}
                      className="px-4 h-9 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 border border-zinc-200 dark:border-zinc-700 rounded-xl font-semibold text-xs text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-2xs"
                    >
                      Back
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={() => {
                        setShowQuickActionModal(false);
                        setActiveQuickAction(null);
                        setActionForm(null);
                        setActionFormData({});
                      }}
                      className="px-4 h-9 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 border border-zinc-200 dark:border-zinc-700 rounded-xl font-semibold text-xs text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer shadow-2xs"
                    >
                      Cancel
                    </button>
                  )}
                  <button 
                    type="button"
                    onClick={async () => {
                      if (actionForm?.isMultistep) {
                        // Validation
                        const currentStep = actionForm.steps.find((s: any) => s.id === actionStepId);
                        const fieldsToValidate = currentStep ? currentStep.fields : [];
                        let hasErrors = false;
                        const errors: Record<string, string> = {};
                        fieldsToValidate.forEach((fObj: any) => {
                          if (fObj.id.startsWith('visual-')) return;
                          if (!isFieldVisible(fObj, actionFormData, visibilityContext)) return;
                          const field = allFields.find(f => f.id === fObj.id);
                          const isRequired = fObj.required || field?.required;
                          const value = actionFormData[fObj.id];
                          if (isRequired && (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0))) {
                            hasErrors = true;
                            errors[fObj.id] = 'This field is required';
                          }
                        });
                        if (hasErrors) {
                          setActionFormErrors(errors);
                          toast.error('Please fill in all required fields.');
                          return;
                        }

                        const visibleSteps = actionForm.steps.filter((s: any) => isFieldVisible(s, actionFormData, visibilityContext));
                        const currentIdx = visibleSteps.findIndex((s: any) => s.id === actionStepId);
                        if (currentIdx < visibleSteps.length - 1) {
                          setActionStepId(visibleSteps[currentIdx + 1].id);
                          return;
                        }
                      }
                      handleSubmitQuickAction();
                    }}
                    disabled={isSubmitting}
                    className="px-5 h-9 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-indigo-500/25 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <AuroraSpinner size={14} />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>
                        {actionForm?.isMultistep && actionStepId !== actionForm.steps[actionForm.steps.length - 1].id 
                          ? 'Continue' 
                          : (actionForm?.settings?.submitLabel || 'Submit')}
                      </span>
                    )}
                  </button>
                </div>
              </div>
      </AuroraModal>

      <AuroraModal
        isOpen={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        className="max-w-md"
      >
        <AuroraModalHeader
          title="Delete Entry?"
          icon={<LucideIcons.AlertCircle size={18} />}
          tone="rose"
          onClose={() => setRecordToDelete(null)}
        />
        <div className="p-6">
          <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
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
            onClick={() => recordToDelete && handleDeleteEntry(recordToDelete)}
            className={AURORA_MODAL_DANGER_BTN}
          >
            Move to Recycling Bin
          </button>
        </AuroraModalFooter>
      </AuroraModal>

      <AuroraModal
        isOpen={Boolean(activeDetailRecordId)}
        onClose={() => {
          setActiveDetailRecordId(null);
          queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
        }}
        containerClassName="p-2 sm:p-3 overflow-hidden"
        className="w-full h-full max-w-none"
      >
        <div className="flex-1 w-full h-full min-h-0 overflow-hidden flex flex-col">
          {activeDetailRecordId && (
            <RecordDetailView 
              moduleIdProp={moduleId} 
              recordIdProp={activeDetailRecordId} 
              initialRecordProp={records.find(r => r.id === activeDetailRecordId)}
              isModal={true} 
              previewConfig={previewConfig}
              onRecordUpdate={handleEmbeddedRecordUpdate}
              onClose={() => {
                setActiveDetailRecordId(null);
                if (!isPreview) {
                  queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
                }
              }} 
            />
          )}
        </div>
      </AuroraModal>

      {/* Share Record Modal */}
      <ShareRecordModal
        isOpen={!!recordToShare}
        onClose={() => setRecordToShare(null)}
        record={recordToShare}
        moduleId={moduleData?.id || (typeof moduleId === 'string' ? moduleId : '')}
        moduleName={moduleData?.name}
      />

      {/* Record Activity & Audit Drawer */}
      <RecordActivityDrawer
        isOpen={!!activityRecord}
        onClose={() => setActivityRecord(null)}
        recordId={activityRecord?.id || ''}
        recordKey={activityRecord?._record_key}
        recordTitle={activityRecord?.premises_name || activityRecord?.name || activityRecord?.title}
        moduleName={moduleData?.name}
        moduleId={moduleData?.id || (typeof moduleId === 'string' ? moduleId : '')}
      />

      {/* Quick Complete Requirements Modal for Table Advancements */}
      {quickCompleteRecord && quickCompleteAction && (
        <TransitionRequirementsModal
          isOpen={!!quickCompleteRecord}
          onClose={() => {
            setQuickCompleteRecord(null);
            setQuickCompleteAction(null);
            setQuickCompleteMissingFields([]);
          }}
          targetNodeName={quickCompleteAction.targetNodeName}
          missingFields={quickCompleteMissingFields}
          onConfirm={async (values) => {
            await handleQuickAdvanceWorkflow(quickCompleteRecord, quickCompleteAction, values);
          }}
          isSubmitting={advancingRecordId === quickCompleteRecord.id}
        />
      )}

      {/* Move Record(s) Modal */}
      <MoveRecordModal
        isOpen={Boolean(recordsToMove && recordsToMove.length > 0)}
        onClose={() => setRecordsToMove(null)}
        sourceRecords={recordsToMove || []}
        sourceModuleId={moduleData?.id || (typeof moduleId === 'string' ? moduleId : '')}
        sourceModuleName={moduleData?.name}
        sourceFields={allFields}
        onSuccess={({ targetModuleId }) => {
          queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
          queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, targetModuleId] });
          setRecordsToMove(null);
        }}
      />

      {/* Bulk Paste from Excel / Sheets Modal */}
      {showBulkPasteModal && moduleData && (
        <BulkPasteRecordModal
          isOpen={showBulkPasteModal}
          onClose={() => setShowBulkPasteModal(false)}
          module={moduleData}
          tenantId={tenant?.id || ''}
          token={(import.meta as any).env.VITE_DEV_TOKEN || (session as any)?.access_token || ''}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['records', tenant?.id, moduleId] });
            queryClient.invalidateQueries({ queryKey: ['records'] });
          }}
        />
      )}
      {/* Universal Floating Bulk Action Bar across all views */}
      <FloatingBulkActionBar
        selectedIds={selection.selectedIds}
        selectedItems={selection.selectedItems}
        totalCount={totalRecords}
        onClearSelection={selection.clearSelection}
        onSelectAll={selection.selectAll}
        onBulkAssign={handleBulkAssign}
        assigneeOptions={members}
        onBulkStatusChange={handleBulkStatusChange}
        statusOptions={moduleStatusOptions}
        onBulkMove={(_selectedIds, selectedItems) => setRecordsToMove(selectedItems)}
        onBulkStar={handleBulkStar}
        onBulkDelete={handleBulkDelete}
      />
    </div>
  );
};
