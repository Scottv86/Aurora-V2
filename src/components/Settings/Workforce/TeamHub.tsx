import { useNavigate } from 'react-router-dom';
import { useTeams, Team } from '../../../hooks/useTeams';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';
import { Bot, User, Plus, MoreHorizontal, ArrowUpRight, Network, Search, X } from 'lucide-react';

interface TeamHubProps {
  onCreateTeam?: () => void;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  activeFilter?: string;
}

export const TeamHub = ({ onCreateTeam, searchQuery = '', onSearchChange }: TeamHubProps) => {
  const { teams, loading } = useTeams();

  const query = searchQuery.toLowerCase();
  const filteredTeams = teams.filter(
    (t) =>
      !query ||
      t.name.toLowerCase().includes(query) ||
      (t.description && t.description.toLowerCase().includes(query))
  );

  return (
    <div className="space-y-4">
      <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
        <ConfigureCardHeader
          icon={<Network size={16} />}
          tone="indigo"
          title={
            <span className="inline-flex items-center gap-2">
              <span>Teams &amp; squads</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                {filteredTeams.length}
              </span>
            </span>
          }
          description="Organize people and digital coworkers into functional units and cross-disciplinary squads."
          actions={
            <div className="relative w-full sm:w-72 group">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-indigo-500 transition-colors pointer-events-none"
                size={14}
              />
              <input
                type="text"
                placeholder="Search teams..."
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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50"
              />
            ))
          ) : filteredTeams.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-14 px-6 text-center bg-zinc-50/60 dark:bg-zinc-950/40 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="h-12 w-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-500 dark:text-zinc-400">
                <Network size={22} />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No teams found
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  You haven&apos;t created any teams yet, or none match your search criteria.
                </p>
              </div>
              {onCreateTeam && (
                <button type="button" onClick={onCreateTeam} className={CONFIGURE_PRIMARY_BTN}>
                  <Plus size={14} /> Create Team
                </button>
              )}
            </div>
          ) : (
            filteredTeams.map((team) => <TeamCard key={team.id} team={team} />)
          )}
        </div>
      </div>
    </div>
  );
};

const TeamCard = ({ team }: { team: Team }) => {
  const navigate = useNavigate();
  const totalCount = team.memberCount + team.agentCount;
  const extraCount = Math.max(0, totalCount - 2);
  const humanPct = totalCount > 0 ? Math.round((team.memberCount / totalCount) * 100) : 0;

  return (
    <div
      onClick={() => navigate(`/workspace/settings/platform-modules/workforce-management/teams/${team.id}`)}
      className={cn(
        CONFIGURE_CARD,
        'group relative flex flex-col justify-between p-5 transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 cursor-pointer'
      )}
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 overflow-hidden">
            {team.avatar ? (
              <img src={team.avatar} alt={team.name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-sm font-semibold">{team.name[0]?.toUpperCase()}</span>
            )}
          </div>
          <div className="flex items-center gap-1 text-zinc-400 dark:text-zinc-500">
            <ArrowUpRight
              size={15}
              className="text-indigo-600 dark:text-indigo-400 opacity-0 transition-opacity group-hover:opacity-100"
            />
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              aria-label="Team options"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {team.name}
          </h4>
          <p className="mt-1 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {team.description || 'No description provided.'}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 border-t border-zinc-100 dark:border-zinc-800 pt-4">
        <div className="w-full h-1 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden flex">
          {totalCount > 0 && (
            <>
              <div
                className="h-full bg-indigo-500 transition-all"
                style={{ width: `${humanPct}%` }}
              />
              <div
                className="h-full bg-violet-500 transition-all"
                style={{ width: `${100 - humanPct}%` }}
              />
            </>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center -space-x-1.5">
            {team.memberCount > 0 && (
              <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-zinc-900 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                <User size={12} />
              </div>
            )}
            {team.agentCount > 0 && (
              <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-zinc-900 bg-violet-50 dark:bg-violet-500/20 text-violet-600 dark:text-violet-300">
                <Bot size={12} />
              </div>
            )}
            {extraCount > 0 && (
              <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-zinc-900 bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                +{extraCount}
              </div>
            )}
            {totalCount === 0 && (
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">No members yet</span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            <div className="flex items-center gap-1">
              <User size={12} className="text-zinc-400 dark:text-zinc-500" />
              <span>{team.memberCount}</span>
            </div>
            <div className="flex items-center gap-1">
              <Bot size={12} className="text-violet-500 dark:text-violet-400" />
              <span>{team.agentCount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
