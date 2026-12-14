import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Trash2, CheckCircle2, Search, Plus, Sliders, ExternalLink, X } from 'lucide-react';
import { usePermissionGroups, PermissionGroup } from '../../../hooks/usePermissionGroups';
import { Table, Column } from '../../UI/Table';
import { CreateEditGroupModal } from './CreateEditGroupModal';
import { DeleteConfirmationModal } from '../../Common/DeleteConfirmationModal';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';
import { toast } from 'sonner';

interface SecurityGroupsProps {
  isModalOpen: boolean;
  onCloseModal: () => void;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  activeFilter?: string;
  onAddGroup?: () => void;
}

export const SecurityGroups = ({ 
  isModalOpen, 
  onCloseModal, 
  searchQuery = '', 
  onSearchChange,
  onAddGroup
}: SecurityGroupsProps) => {
  const navigate = useNavigate();
  const { groups, loading, deleteGroup } = usePermissionGroups();
  const [editingGroup, setEditingGroup] = useState<PermissionGroup | null>(null);
  const [isModalOpenState, setIsModalOpenState] = useState(false); // internal for edit mode
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleEdit = (group: PermissionGroup) => {
    setEditingGroup(group);
    setIsModalOpenState(true);
  };

  const handleDelete = async () => {
    if (!deletingGroupId) return;
    setIsDeleting(true);
    try {
      await deleteGroup(deletingGroupId);
      toast.success('Group deleted');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeleting(false);
      setDeletingGroupId(null);
    }
  };

  const columns: Column<PermissionGroup>[] = [
    {
      header: 'Name',
      accessor: (g: PermissionGroup) => (
        <div className="flex items-center gap-3 py-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-200/70 dark:border-indigo-500/25 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <Shield size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{g.name}</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">{g.description || 'Permission group definition'}</div>
          </div>
        </div>
      )
    },
    {
      header: 'Permissions',
      accessor: (g: PermissionGroup) => (
        <div className="flex flex-wrap gap-1.5 max-w-[360px]">
          {(g.capabilities as string[] || []).slice(0, 4).map(cap => (
            <div
              key={cap}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 text-[11px] font-medium text-zinc-600 dark:text-zinc-300"
            >
              <CheckCircle2 size={11} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
              <span>{cap.replace(':', ' ')}</span>
            </div>
          ))}
          {(g.capabilities as string[] || []).length > 4 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
              +{(g.capabilities as string[]).length - 4} more
            </span>
          )}
          {(g.capabilities as string[] || []).length === 0 && (
            <span className="text-xs text-zinc-400 dark:text-zinc-500 italic">No permissions assigned</span>
          )}
        </div>
      )
    },
    {
      header: 'Status',
      accessor: (g: any) => {
        const status = (g.status || 'ACTIVE').toUpperCase();
        const isDraft = status === 'DRAFT';
        const isArchived = status === 'ARCHIVED';
        return (
          <div className="flex flex-col">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 w-fit px-2 py-0.5 rounded-full border text-[11px] font-medium',
                isDraft
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-700 dark:text-amber-400'
                  : isArchived
                  ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                  : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
              )}
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  isDraft ? 'bg-amber-500' : isArchived ? 'bg-zinc-400' : 'bg-emerald-500'
                )}
              />
              {isDraft ? 'Draft' : isArchived ? 'Archived' : 'Active'}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              Updated {new Date(g.updatedAt || g.createdAt).toLocaleDateString()}
            </span>
          </div>
        );
      }
    },
    {
      header: 'Actions',
      align: 'right',
      className: 'text-right',
      accessor: (g: PermissionGroup) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/workspace/settings/builder/role/${g.id}`);
            }}
            className={cn(CONFIGURE_SECONDARY_BTN, 'h-7 px-2.5 text-[11px]')}
            title="Edit full role policy in Role Studio"
          >
            <Sliders size={12} />
            Role Studio
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setDeletingGroupId(g.id); }}
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Delete role"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )
    }
  ];

  const query = searchQuery.toLowerCase();
  const filteredGroups = groups.filter(g => 
    !query || 
    g.name.toLowerCase().includes(query) || 
    (g.description && g.description.toLowerCase().includes(query))
  );

  return (
    <div className="space-y-5">
      <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
        <ConfigureCardHeader
          icon={<Shield size={16} />}
          tone="indigo"
          title="Roles"
          description="Manage workspace Roles and permission scopes. Open Role Studio to configure Modules, Workflows, and AI guardrails."
          actions={
            <button
              type="button"
              onClick={() => navigate('/workspace/settings/platform-modules/roles-library')}
              className={CONFIGURE_SECONDARY_BTN}
            >
              <ExternalLink size={13} />
              Open Roles Library
            </button>
          }
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" size={14} />
            <input 
              type="text" 
              placeholder="Search roles..." 
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
            {filteredGroups.length} {filteredGroups.length === 1 ? 'group' : 'groups'}
          </span>
        </div>

        {filteredGroups.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center bg-zinc-50/50 dark:bg-zinc-950/40 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="h-11 w-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Shield size={20} />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {searchQuery ? 'No matching groups' : 'No security groups found'}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {searchQuery 
                  ? `No security groups matched "${searchQuery}". Try adjusting your keywords or filters.`
                  : 'Create security groups to manage roles and permission scopes for your team members.'
                }
              </p>
            </div>
            {onAddGroup && !searchQuery && (
              <button type="button" onClick={onAddGroup} className={CONFIGURE_PRIMARY_BTN}>
                <Plus size={14} /> Create group
              </button>
            )}
            {searchQuery && (
              <button type="button" onClick={() => onSearchChange?.('')} className={CONFIGURE_SECONDARY_BTN}>
                Reset search query
              </button>
            )}
          </div>
        ) : (
          <div className={CONFIGURE_TABLE_WRAP}>
            <Table 
              data={filteredGroups} 
              columns={columns} 
              loading={loading}
              pagination={true}
              onRowClick={handleEdit}
              className="bg-transparent dark:bg-transparent border-none shadow-none"
            />
          </div>
        )}
      </div>

      <CreateEditGroupModal 
        isOpen={isModalOpen || isModalOpenState}
        onClose={() => {
          onCloseModal();
          setIsModalOpenState(false);
          setEditingGroup(null);
        }}
        group={editingGroup}
      />

      <DeleteConfirmationModal 
        isOpen={!!deletingGroupId}
        onClose={() => setDeletingGroupId(null)}
        onConfirm={handleDelete}
        title="Delete Group"
        description="Are you sure you want to delete this group? Members in this group may lose access to certain features."
        isDeleting={isDeleting}
      />
    </div>
  );
};

