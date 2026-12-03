import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUsers, TenantMember } from '../../../hooks/useUsers';
import { Table } from '../../UI/Table';
import { Badge, cn } from '../../UI/Primitives';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import {
  User,
  Bot,
  Mail,
  Users,
  Clock,
  Zap,
  Briefcase,
  FileBadge,
  Search,
  Plus,
  X,
  CheckCircle2,
  UserCheck,
  ChevronRight,
} from 'lucide-react';

interface PeopleCenterProps {
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  activeFilter?: string;
  onFilterChange?: (val: string) => void;
  mode?: 'people' | 'agents' | 'all';
  onPrimaryAction?: () => void;
}

export const PeopleCenter = ({
  searchQuery = '',
  onSearchChange,
  activeFilter = 'all',
  onFilterChange,
  mode = 'all',
  onPrimaryAction,
}: PeopleCenterProps) => {
  const navigate = useNavigate();
  const { members, loading } = useUsers();

  const modeMembers = useMemo(() => {
    return members.filter((m) => {
      if (mode === 'people') return !m.isSynthetic;
      if (mode === 'agents') return m.isSynthetic;
      return true;
    });
  }, [members, mode]);

  const stats = useMemo(() => {
    const total = modeMembers.length;
    const active = modeMembers.filter((m) => m.status === 'Active').length;
    const pending = modeMembers.filter((m) => m.status === 'Pending').length;
    const assigned = modeMembers.filter((m) => m.team && m.team !== 'Unassigned').length;
    return { total, active, pending, assigned };
  }, [modeMembers]);

  const filteredMembers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return modeMembers.filter((m) => {
      let matchesFilter = true;
      if (activeFilter === 'human') matchesFilter = !m.isSynthetic;
      if (activeFilter === 'synthetic') matchesFilter = m.isSynthetic;
      if (activeFilter.startsWith('status:')) {
        const status = activeFilter.split(':')[1];
        matchesFilter = m.status === status;
      }

      const matchesSearch =
        !query ||
        m.name.toLowerCase().includes(query) ||
        m.email.toLowerCase().includes(query) ||
        m.role.toLowerCase().includes(query) ||
        (m.licenceType && m.licenceType.toLowerCase().includes(query)) ||
        m.team.toLowerCase().includes(query) ||
        (m.position && m.position.toLowerCase().includes(query));

      return matchesFilter && matchesSearch;
    });
  }, [modeMembers, activeFilter, searchQuery]);

  const columns = [
    {
      header: mode === 'agents' ? 'Digital coworker' : 'Name',
      accessor: (m: TenantMember) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors overflow-hidden">
            {m.avatarUrl ? (
              <img src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" />
            ) : m.isSynthetic ? (
              <Bot size={16} className="text-violet-600 dark:text-violet-400" />
            ) : (
              <User size={16} className="text-zinc-600 dark:text-zinc-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {m.name}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              <Mail size={11} className="shrink-0" />
              <span className="truncate">{m.email}</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Licence',
      accessor: (m: TenantMember) => (
        <div className="flex items-center gap-2">
          <FileBadge size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
          <span
            className={cn(
              'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
              m.licenceType === 'Developer'
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300'
                : m.isSynthetic
                  ? 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-700 dark:text-violet-300'
                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300'
            )}
          >
            {m.licenceType || (m.isSynthetic ? 'AI Agent' : 'Standard')}
          </span>
        </div>
      ),
    },
    {
      header: 'Team',
      accessor: (m: TenantMember) => (
        <div className="flex items-center gap-2">
          <Users size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{m.team}</span>
        </div>
      ),
    },
    {
      header: 'Position',
      accessor: (m: TenantMember) => (
        <div className="flex items-center gap-2">
          <Briefcase size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{m.position || 'Unassigned'}</span>
        </div>
      ),
    },
    {
      header: 'Status',
      accessor: (m: TenantMember) => (
        <Badge variant={m.status === 'Active' ? 'green' : m.status === 'Pending' ? 'orange' : 'zinc'}>
          {m.status}
        </Badge>
      ),
    },
    ...(mode === 'all'
      ? [
          {
            header: 'Type',
            accessor: (m: TenantMember) => (
              <div className="flex items-center gap-2">
                {m.isSynthetic ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/25 px-2.5 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                    <Zap size={10} /> Digital coworker
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                    <User size={10} /> Person
                  </span>
                )}
              </div>
            ),
          },
        ]
      : []),
    {
      header: 'Last active',
      accessor: (m: TenantMember) => (
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={12} /> {m.lastActive}
          </span>
          <ChevronRight size={14} className="text-zinc-300 dark:text-zinc-700 shrink-0" />
        </div>
      ),
    },
  ];

  const headerTitle =
    mode === 'agents' ? 'Digital coworkers' : mode === 'people' ? 'People' : 'Directory';
  const headerDescription =
    mode === 'agents'
      ? 'Autonomous AI agents provisioned across your teams and positions.'
      : mode === 'people'
        ? 'Manage workspace members, licences, team assignments, and active status.'
        : 'All people and digital coworkers in your workspace.';

  const quickFilters = [
    { id: 'all', label: 'All', count: stats.total },
    { id: 'status:Active', label: 'Active', count: stats.active },
    { id: 'status:Pending', label: 'Pending', count: stats.pending },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Google-style Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {mode === 'agents' ? 'Total digital coworkers' : 'Total people'}
            </p>
            <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
              {stats.total}
            </p>
          </div>
          <div
            className={cn(
              'w-9 h-9 rounded-lg border flex items-center justify-center shrink-0',
              mode === 'agents'
                ? 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400'
                : 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400'
            )}
          >
            {mode === 'agents' ? <Bot size={16} /> : <Users size={16} />}
          </div>
        </div>

        <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active</p>
            <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
              {stats.active}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 size={16} />
          </div>
        </div>

        <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Assigned to teams</p>
            <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
              {stats.assigned}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <UserCheck size={16} />
          </div>
        </div>
      </div>

      {/* Main Directory Table Surface */}
      <div className={CONFIGURE_TABLE_WRAP}>
        <div className="p-5 border-b border-zinc-200/80 dark:border-zinc-800 space-y-4">
          <ConfigureCardHeader
            icon={mode === 'agents' ? <Bot size={16} /> : <Users size={16} />}
            tone={mode === 'agents' ? 'violet' : 'indigo'}
            title={
              <span className="inline-flex items-center gap-2">
                <span>{headerTitle}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                  {filteredMembers.length}
                </span>
              </span>
            }
            description={headerDescription}
            actions={
              <div className="relative w-full sm:w-72 group">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-indigo-500 transition-colors pointer-events-none"
                  size={14}
                />
                <input
                  type="text"
                  placeholder={
                    mode === 'people'
                      ? 'Search people, positions or teams...'
                      : mode === 'agents'
                        ? 'Search digital coworkers, positions or teams...'
                        : 'Search people, agents, positions or teams...'
                  }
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
            }
          />

          {onFilterChange && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {quickFilters.map((chip) => {
                const isActive = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => onFilterChange(chip.id)}
                    className={cn(
                      'h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer',
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={cn(
                        'text-[10px] tabular-nums px-1.5 py-0.2 rounded-full',
                        isActive
                          ? 'bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      )}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {filteredMembers.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center space-y-4">
            <div
              className={cn(
                'h-12 w-12 rounded-xl border flex items-center justify-center',
                mode === 'agents'
                  ? 'bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400'
                  : 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400'
              )}
            >
              {mode === 'agents' ? <Bot size={22} /> : <User size={22} />}
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {searchQuery
                  ? mode === 'agents'
                    ? 'No matching digital coworkers'
                    : 'No matching people'
                  : mode === 'agents'
                    ? 'No digital coworkers provisioned'
                    : 'No people found'}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {searchQuery
                  ? `No records matched "${searchQuery}". Try adjusting your keywords or active filters.`
                  : mode === 'agents'
                    ? 'Provision a digital coworker to handle repetitive work, conduct deep analysis, or execute automated tasks 24/7.'
                    : 'Invite team members to collaborate, assign positions, and organize department structures.'}
              </p>
            </div>
            {onPrimaryAction && !searchQuery && (
              <button type="button" onClick={onPrimaryAction} className={CONFIGURE_PRIMARY_BTN}>
                <Plus size={14} /> {mode === 'agents' ? 'Provision digital coworker' : 'Add person'}
              </button>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                className={CONFIGURE_SECONDARY_BTN}
              >
                Reset search
              </button>
            )}
          </div>
        ) : (
          <Table
            data={filteredMembers}
            columns={columns}
            loading={loading}
            pagination={true}
            onRowClick={(m) =>
              navigate(`/workspace/settings/platform-modules/workforce-management/member/${m.id}`)
            }
            className="bg-transparent dark:bg-transparent border-none shadow-none"
          />
        )}
      </div>
    </div>
  );
};
