import React, { useState } from 'react';
import {
  ChevronLeft,
  Network,
  Users,
  Cpu,
  AlertTriangle,
  ShieldAlert,
  UserPlus,
  Check,
  Filter,
  Briefcase,
} from 'lucide-react';
import { cn } from '../../../../lib/utils';
import type { OrgGraphData } from '../../../../hooks/useOrgGraph';
import { getTeamAccent, type EntityFilter, type SlotFilter } from './orgLayout';

interface OrgLeftPanelProps {
  graph: OrgGraphData;
  activeTeamFilterId: string | null;
  onSelectTeamFilter: (teamId: string | null) => void;
  entityFilter: EntityFilter;
  onEntityFilterChange: (f: EntityFilter) => void;
  slotFilter: SlotFilter;
  onSlotFilterChange: (f: SlotFilter) => void;
  onFocusTeamNode: (teamId: string) => void;
  onAssignMember: (memberId: string, updates: { positionId?: string | null; teamId?: string | null }) => Promise<void>;
  onCollapse: () => void;
}

export const OrgLeftPanel: React.FC<OrgLeftPanelProps> = ({
  graph,
  activeTeamFilterId,
  onSelectTeamFilter,
  entityFilter,
  onEntityFilterChange,
  slotFilter,
  onSlotFilterChange,
  onFocusTeamNode,
  onAssignMember,
  onCollapse,
}) => {
  const [assigningMemberId, setAssigningMemberId] = useState<string | null>(null);
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);

  const vacantCount = graph.summary.vacantPositions;
  const noSuccessorCount = graph.positions.filter((p) => p.successors.length === 0).length;
  const highSpanCount = graph.positions.filter((p) => p.directReportCount > 6).length;

  const hasFilters = Boolean(activeTeamFilterId) || entityFilter !== 'all' || slotFilter !== 'all';

  return (
    <div className="w-64 h-full border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0 overflow-hidden">
      {/* Header (aligned with h-11 top bar) */}
      <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Filter size={13} className="text-indigo-500 shrink-0" />
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Org Directory
          </span>
        </div>
        <div className="flex items-center gap-1">
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                onSelectTeamFilter(null);
                onEntityFilterChange('all');
                onSlotFilterChange('all');
              }}
              className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline px-1 cursor-pointer"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse directory panel"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ChevronLeft size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-5">
        {/* 1. Workforce Type Filter */}
        <section className="space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1">
            Workforce Filter
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { id: 'all', label: 'All', count: graph.summary.totalHeadcount },
                { id: 'people', label: 'People', count: graph.summary.humans },
                { id: 'agents', label: 'AI Agents', count: graph.summary.aiAgents },
                { id: 'contractors', label: 'Contractors', count: graph.summary.contractors },
              ] as const
            ).map((opt) => {
              const active = entityFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onEntityFilterChange(opt.id)}
                  className={cn(
                    'flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                      : 'bg-zinc-50/70 dark:bg-zinc-950/50 border-zinc-200/70 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  <span className="text-[10px] font-semibold tabular-nums opacity-75">
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Teams & Squads */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Teams &amp; Squads
            </span>
            <span className="text-[10px] font-semibold text-zinc-400 tabular-nums">
              {graph.teams.length}
            </span>
          </div>

          {graph.teams.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-3 text-center text-[11px] text-zinc-400">
              No teams created yet
            </div>
          ) : (
            <div className="space-y-1">
              {graph.teams.map((team) => {
                const accent = getTeamAccent(team.id);
                const isSelected = activeTeamFilterId === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      onSelectTeamFilter(isSelected ? null : team.id);
                      if (!isSelected) onFocusTeamNode(team.id);
                    }}
                    className={cn(
                      'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer border',
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40'
                        : 'border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full shrink-0', accent.dot)} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {team.name}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-zinc-400 tabular-nums">
                        <span className="inline-flex items-center gap-0.5">
                          <Users size={9} /> {team.memberCount}
                        </span>
                        {team.agentCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-violet-500">
                            <Cpu size={9} /> {team.agentCount}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check size={12} className="text-indigo-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Governance & Structure Alerts */}
        <section className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1">
            Health &amp; Risk Lens
          </div>
          <div className="space-y-1">
            {[
              {
                id: 'vacant' as SlotFilter,
                label: 'Vacant Positions',
                count: vacantCount,
                icon: Briefcase,
                tone: 'text-amber-600 dark:text-amber-400',
              },
              {
                id: 'no-successor' as SlotFilter,
                label: 'No Succession Plan',
                count: noSuccessorCount,
                icon: ShieldAlert,
                tone: 'text-rose-600 dark:text-rose-400',
              },
              {
                id: 'high-span' as SlotFilter,
                label: 'High Span (>6 reports)',
                count: highSpanCount,
                icon: AlertTriangle,
                tone: 'text-orange-600 dark:text-orange-400',
              },
            ].map((item) => {
              const active = slotFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSlotFilterChange(active ? 'all' : item.id)}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors cursor-pointer border',
                    active
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                      : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <item.icon size={13} className={cn('shrink-0', item.tone)} />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Unassigned Roster (People/Agents without a Position) */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Unassigned to Position
            </span>
            <span
              className={cn(
                'text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full',
                graph.unassignedMembers.length > 0
                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              )}
            >
              {graph.unassignedMembers.length}
            </span>
          </div>

          {graph.unassignedMembers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-2.5 text-[11px] text-zinc-400 text-center">
              All staff assigned to positions
            </div>
          ) : (
            <div className="space-y-1.5">
              {graph.unassignedMembers.map((member) => {
                const isAssigning = assigningMemberId === member.id;
                const isSaving = savingMemberId === member.id;
                return (
                  <div
                    key={member.id}
                    className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {member.name}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1">
                          {member.isSynthetic ? (
                            <span className="text-violet-500 font-medium">AI Agent</span>
                          ) : (
                            <span>{member.roleId}</span>
                          )}
                          {member.teamName && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <Network size={9} /> {member.teamName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAssigningMemberId(isAssigning ? null : member.id)}
                        className="p-1 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer shrink-0"
                        title="Assign to a position"
                      >
                        <UserPlus size={13} />
                      </button>
                    </div>

                    {isAssigning && (
                      <select
                        disabled={isSaving}
                        defaultValue=""
                        onChange={async (e) => {
                          const posId = e.target.value;
                          if (!posId) return;
                          setSavingMemberId(member.id);
                          try {
                            await onAssignMember(member.id, { positionId: posId });
                            setAssigningMemberId(null);
                          } finally {
                            setSavingMemberId(null);
                          }
                        }}
                        className="w-full h-7 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-[11px] text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="">Select position...</option>
                        {graph.positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.positionNumber} — {p.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
