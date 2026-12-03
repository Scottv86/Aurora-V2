import { useState, useEffect, useCallback } from 'react';
import { Table } from '../../UI/Table';
import { Clock, ShieldCheck, UserCog, Database, Search, X } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';
import { formatDistanceToNow } from 'date-fns';
import { PageLoader } from '../../UI/PageLoader';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_TABLE_WRAP,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface ActivityLogProps {
  refreshTrigger?: number;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  activeFilter?: string;
}

export const ActivityLog = ({ refreshTrigger, searchQuery = '', onSearchChange, activeFilter = 'all' }: ActivityLogProps) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    if (!tenant?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/audit`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to fetch logs');
      const data = await res.json();
      setLogs(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, session?.access_token]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs, refreshTrigger]);

  const getActionSummary = (action: string) => {
    const parts = action.split('_');
    const verb = parts[1] === 'CREATE' ? 'Created' : 
                 parts[1] === 'UPDATE' ? 'Updated' : 
                 parts[1] === 'DELETE' ? 'Removed' :
                 parts[1] === 'INVITE' ? 'Invited' :
                 parts[1] === 'PROVISION' ? 'Hired' : 'Modified';
    
    const subject = parts[0] === 'MEMBER' ? 'Staff Member' :
                    parts[0] === 'TEAM' ? 'Team' :
                    parts[0] === 'ROLE' ? 'Role' :
                    parts[0] === 'GROUP' ? 'Group' : 'System Resource';

    return `${verb} a ${subject}`;
  };

  const getActionIcon = (action: string) => {
    if (action.includes('GROUP')) return <ShieldCheck size={15} className="text-indigo-600 dark:text-indigo-400" />;
    if (action.includes('MEMBER')) return <UserCog size={15} className="text-violet-600 dark:text-violet-400" />;
    return <Database size={15} className="text-zinc-500 dark:text-zinc-400" />;
  };

  const columns = [
    {
      header: 'Action',
      sortable: true,
      sortKey: 'action',
      accessor: (l: any) => (
        <div className="flex items-center gap-3 py-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80">
            {getActionIcon(l.action)}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {getActionSummary(l.action)}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              {l.action.replace('_', ' ')} · {l.resourceId.substring(0, 8)}
            </span>
          </div>
        </div>
      )
    },
    {
      header: 'User',
      sortable: true,
      sortKey: 'actorId',
      accessor: (l: any) => (
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-[10px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
            {String(l.actorId || '??').substring(0, 2).toUpperCase()}
          </div>
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 font-mono tabular-nums">
            {l.actorId.substring(0, 8)}
          </span>
        </div>
      )
    },
    {
      header: 'Status',
      accessor: () => (
        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
          <ShieldCheck size={11} /> Success
        </div>
      )
    },
    {
      header: 'Time',
      sortable: true,
      sortKey: 'timestamp',
      accessor: (l: any) => (
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          <Clock size={12} className="text-zinc-400 shrink-0" />
          <span>{formatDistanceToNow(new Date(l.timestamp), { addSuffix: true })}</span>
        </div>
      )
    }
  ];

  const query = searchQuery.toLowerCase();
  const filteredLogs = logs.filter(l => {
    // Phase 1: Contextual Filters
    let matchesFilter = true;
    if (activeFilter.startsWith('action:')) {
      const actionType = activeFilter.split(':')[1];
      matchesFilter = l.action.startsWith(actionType);
    }

    // Phase 2: Search Query
    if (!query) return matchesFilter;
    if (!matchesFilter) return false;

    const summary = getActionSummary(l.action).toLowerCase();
    const actionKey = l.action.toLowerCase();
    const resourceId = l.resourceId.toLowerCase();
    return summary.includes(query) || actionKey.includes(query) || resourceId.includes(query);
  });

  if (loading) {
    return (
      <PageLoader variant="compact" label="Loading activity log..." className="py-20" />
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
        <ConfigureCardHeader
          icon={<Clock size={16} />}
          tone="indigo"
          title="Activity log"
          description="Audit trail of workforce, group, and permission changes."
          actions={
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
              {filteredLogs.length} {filteredLogs.length === 1 ? 'event' : 'events'}
            </span>
          }
        />

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" size={14} />
          <input 
            type="text" 
            placeholder="Search activity logs..." 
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

        {filteredLogs.length > 0 ? (
          <div className={CONFIGURE_TABLE_WRAP}>
            <Table 
              data={filteredLogs} 
              columns={columns} 
              pagination={true} 
              pageSize={20}
              className="bg-transparent dark:bg-transparent border-none shadow-none"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center bg-zinc-50/50 dark:bg-zinc-950/40 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
            <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-400 dark:text-zinc-500 mb-3">
              <Database size={18} />
            </div>
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">No activity recorded</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">Activity logs will appear here as members perform actions.</p>
          </div>
        )}
      </div>
    </div>
  );
};

