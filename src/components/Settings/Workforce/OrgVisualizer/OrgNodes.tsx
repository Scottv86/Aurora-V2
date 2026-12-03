import React from 'react';
import { Handle, Position as HandlePosition } from '@xyflow/react';
import {
  Building2,
  Users,
  Cpu,
  User,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Plus,
  Network,
  AlertCircle,
  CalendarOff,
  Briefcase,
} from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { getTeamAccent, NODE_DIMS, type OrgOrientation } from './orgLayout';
import type { OrgPosition, OrgSummary, OrgTeam, OrgTeamMember } from '../../../../hooks/useOrgGraph';

const getHandlePositions = (orientation: OrgOrientation) =>
  orientation === 'LR'
    ? { target: HandlePosition.Left, source: HandlePosition.Right }
    : { target: HandlePosition.Top, source: HandlePosition.Bottom };

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

/* -------------------------------------------------------------------------- */
/* 1. Organization Root Node                                                  */
/* -------------------------------------------------------------------------- */
export const OrgRootNode: React.FC<{ data: any; selected?: boolean }> = ({ data, selected }) => {
  const orientation: OrgOrientation = data.orientation || 'TB';
  const handles = getHandlePositions(orientation);
  const org = data.organization as { name: string; logoUrl: string | null };
  const summary = data.summary as OrgSummary;

  return (
    <div
      style={{ width: NODE_DIMS.orgRoot.width, height: NODE_DIMS.orgRoot.height }}
      onClick={() => data.onSelectNode?.('org:root')}
      className={cn(
        'relative flex flex-col justify-between rounded-xl border bg-white dark:bg-zinc-900 px-4 py-3 shadow-xs transition-all cursor-pointer select-none',
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-zinc-300/90 dark:border-zinc-700 hover:border-indigo-400 dark:hover:border-indigo-500/60'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {org.logoUrl ? (
          <img
            src={org.logoUrl}
            alt={org.name}
            className="h-9 w-9 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
          />
        ) : (
          <div className="h-9 w-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Building2 size={17} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Organization
          </div>
          <div className="text-sm font-bold text-zinc-900 dark:text-white truncate leading-tight">
            {org.name}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
        <span className="inline-flex items-center gap-1">
          <Users size={11} className="text-indigo-500" />
          <strong className="text-zinc-800 dark:text-zinc-200">{summary.humans}</strong> people
        </span>
        <span className="inline-flex items-center gap-1">
          <Cpu size={11} className="text-violet-500" />
          <strong className="text-zinc-800 dark:text-zinc-200">{summary.aiAgents}</strong> agents
        </span>
        <span className="inline-flex items-center gap-1">
          <Network size={11} className="text-emerald-500" />
          <strong className="text-zinc-800 dark:text-zinc-200">{summary.totalTeams}</strong> teams
        </span>
      </div>

      <Handle
        type="source"
        position={handles.source}
        className="!w-2 !h-2 !bg-indigo-500 !border-2 !border-white dark:!border-zinc-900"
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Section Header Node (Matrix Lens)                                       */
/* -------------------------------------------------------------------------- */
export const SectionHeaderNode: React.FC<{ data: any }> = ({ data }) => {
  const orientation: OrgOrientation = data.orientation || 'TB';
  const handles = getHandlePositions(orientation);
  const isEmerald = data.tone === 'emerald';

  return (
    <div
      style={{ width: NODE_DIMS.sectionHeader.width, height: NODE_DIMS.sectionHeader.height }}
      className={cn(
        'relative flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 shadow-2xs select-none',
        isEmerald
          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70'
          : 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/70'
      )}
    >
      <Handle
        type="target"
        position={handles.target}
        className="!w-2 !h-2 !bg-zinc-400 !border-2 !border-white dark:!border-zinc-900"
      />
      <div className="min-w-0">
        <div
          className={cn(
            'text-xs font-bold truncate',
            isEmerald ? 'text-emerald-900 dark:text-emerald-200' : 'text-indigo-900 dark:text-indigo-200'
          )}
        >
          {data.title}
        </div>
        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{data.subtitle}</div>
      </div>
      <span
        className={cn(
          'px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0',
          isEmerald
            ? 'bg-emerald-600 text-white'
            : 'bg-indigo-600 text-white'
        )}
      >
        {data.count}
      </span>
      <Handle
        type="source"
        position={handles.source}
        className="!w-2 !h-2 !bg-zinc-400 !border-2 !border-white dark:!border-zinc-900"
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Position Node (Enterprise Reporting Card)                               */
/* -------------------------------------------------------------------------- */
export const PositionNode: React.FC<{ data: any; selected?: boolean }> = ({ data, selected }) => {
  const pos: OrgPosition = data.position;
  const orientation: OrgOrientation = data.orientation || 'TB';
  const handles = getHandlePositions(orientation);
  const primaryOccupant = pos.occupants[0];
  const isVacant = pos.occupantCount === 0;
  const hasSuccessors = pos.successors.length > 0;
  const anyOnLeave = pos.occupants.some((o) => o.isOnLeave);
  const isCollapsed = Boolean(data.isCollapsed);
  const hasChildren = Boolean(data.hasChildren);
  const isDropTarget = Boolean(data.isDropTarget);
  const isDimmed = Boolean(data.isDimmed);
  const isHighlighted = Boolean(data.isHighlighted);
  const editMode = Boolean(data.editMode);

  const primaryTeam = pos.teams[0];
  const primaryTeamAccent = primaryTeam ? getTeamAccent(primaryTeam.id) : null;

  return (
    <div
      style={{ width: NODE_DIMS.position.width, height: NODE_DIMS.position.height }}
      onClick={() => data.onSelectNode?.(`pos:${pos.id}`)}
      className={cn(
        'group relative flex flex-col rounded-xl border bg-white dark:bg-zinc-900 px-3.5 py-2.5 shadow-2xs transition-all cursor-pointer select-none',
        isDimmed && 'opacity-30 saturate-50',
        isDropTarget
          ? 'border-indigo-500 ring-4 ring-indigo-500/25 bg-indigo-50/40 dark:bg-indigo-950/30 scale-[1.02]'
          : selected
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
            : isHighlighted
              ? 'border-indigo-400/90 dark:border-indigo-500/70 shadow-xs'
              : isVacant
                ? 'border-dashed border-amber-300 dark:border-amber-600/60 hover:border-amber-400'
                : 'border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50'
      )}
    >
      {/* Top Accent Strip (Team Colour or Vacancy/Agent indicator) */}
      <div
        className={cn(
          'absolute top-0 left-3 right-3 h-[2.5px] rounded-b-full',
          isVacant
            ? 'bg-amber-400/80'
            : primaryTeamAccent
              ? primaryTeamAccent.dot
              : primaryOccupant?.isSynthetic
                ? 'bg-violet-500'
                : 'bg-indigo-500'
        )}
      />

      <Handle
        type="target"
        position={handles.target}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />

      {/* Row 1: Position ID + Status + Succession */}
      <div className="flex items-center justify-between gap-1.5 mt-0.5">
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700/70 text-zinc-700 dark:text-zinc-300 font-mono text-[10px] font-semibold tabular-nums truncate max-w-[96px]">
          {pos.positionNumber}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {anyOnLeave && (
            <span
              title="Occupant currently on approved leave"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[9px] font-semibold"
            >
              <CalendarOff size={9} />
              Leave
            </span>
          )}
          {hasSuccessors && (
            <span
              title={`${pos.successors.length} ranked successor${pos.successors.length > 1 ? 's' : ''}`}
              className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/30"
            >
              <ShieldCheck size={10} />
            </span>
          )}
          <span
            className={cn(
              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border',
              isVacant
                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30'
                : primaryOccupant?.isSynthetic
                  ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30'
                  : primaryOccupant?.isContractor
                    ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30'
                    : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30'
            )}
          >
            {isVacant ? (
              <>
                <AlertCircle size={9} />
                Vacant
              </>
            ) : primaryOccupant?.isSynthetic ? (
              <>
                <Cpu size={9} />
                Agent
              </>
            ) : primaryOccupant?.isContractor ? (
              <>
                <User size={9} />
                Contractor
              </>
            ) : (
              <>
                <User size={9} />
                Staff
              </>
            )}
          </span>
        </div>
      </div>

      {/* Row 2: Position Title */}
      <h4 className="mt-1.5 text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate leading-snug">
        {pos.title}
      </h4>

      {/* Row 3: Occupant Avatar & Name */}
      <div className="mt-1.5 flex items-center gap-2 min-w-0">
        {primaryOccupant ? (
          <>
            {primaryOccupant.avatarUrl ? (
              <img
                src={primaryOccupant.avatarUrl}
                alt={primaryOccupant.name}
                className="h-6 w-6 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
              />
            ) : (
              <div
                className={cn(
                  'h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0',
                  primaryOccupant.isSynthetic ? 'bg-violet-500' : 'bg-indigo-600'
                )}
              >
                {primaryOccupant.isSynthetic ? <Cpu size={11} /> : getInitials(primaryOccupant.name)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {primaryOccupant.name}
              </div>
            </div>
            {pos.occupantCount > 1 && (
              <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
                +{pos.occupantCount - 1}
              </span>
            )}
          </>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-amber-600/90 dark:text-amber-400/90 italic">
            <Briefcase size={12} className="shrink-0" />
            <span>Open headcount slot</span>
          </div>
        )}
      </div>

      {/* Row 4: Team Pills */}
      <div className="mt-1.5 flex items-center gap-1 overflow-hidden min-h-[18px]">
        {pos.teams.length > 0 ? (
          <>
            {pos.teams.slice(0, 2).map((t) => {
              const accent = getTeamAccent(t.id);
              return (
                <span
                  key={t.id}
                  className={cn(
                    'inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md border text-[10px] font-medium truncate max-w-[118px]',
                    accent.pill
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', accent.dot)} />
                  <span className="truncate">{t.name}</span>
                </span>
              );
            })}
            {pos.teams.length > 2 && (
              <span className="text-[10px] font-medium text-zinc-400 shrink-0">
                +{pos.teams.length - 2}
              </span>
            )}
          </>
        ) : (
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">No team assigned</span>
        )}
      </div>

      {/* Row 5: Footer Rollup Metrics */}
      <div className="mt-auto pt-1.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1" title="Occupants in this position">
            <Users size={10} />
            {pos.occupantCount}
          </span>
          {pos.directReportCount > 0 && (
            <span
              className="text-indigo-600 dark:text-indigo-400 font-semibold"
              title={`${pos.directReportCount} direct reports, ${pos.totalSubtreeHeadcount} total people in subtree`}
            >
              {pos.directReportCount} direct · {pos.totalSubtreeHeadcount} total
            </span>
          )}
        </div>

        {pos.totalSubtreeVacancies > 0 && (
          <span
            className="text-amber-600 dark:text-amber-400 font-semibold"
            title={`${pos.totalSubtreeVacancies} vacant position(s) in subtree`}
          >
            {pos.totalSubtreeVacancies} open
          </span>
        )}
      </div>

      {/* Quick Add Subordinate Button (visible on hover in Edit Mode) */}
      {editMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onAddSubordinate?.(pos.id);
          }}
          title="Add subordinate position"
          className="nodrag nopan absolute -right-2.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100 h-5 w-5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm flex items-center justify-center transition-all cursor-pointer z-20"
        >
          <Plus size={11} />
        </button>
      )}

      {/* Collapse / Expand Branch Button */}
      {hasChildren && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onToggleCollapse?.(`pos:${pos.id}`);
          }}
          title={isCollapsed ? `Expand ${data.hiddenCount} subordinate positions` : 'Collapse branch'}
          className={cn(
            'nodrag nopan absolute z-20 flex items-center gap-0.5 rounded-full border px-1.5 h-5 text-[10px] font-bold tabular-nums shadow-xs transition-colors cursor-pointer',
            orientation === 'LR'
              ? '-right-3 top-1/2 -translate-y-1/2'
              : '-bottom-2.5 left-1/2 -translate-x-1/2',
            isCollapsed
              ? 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500'
              : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400 hover:text-indigo-600'
          )}
        >
          {isCollapsed ? (
            <>
              <ChevronRight size={10} />
              <span>+{data.hiddenCount}</span>
            </>
          ) : (
            <ChevronDown size={10} />
          )}
        </button>
      )}

      <Handle
        type="source"
        position={handles.source}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Team Node (Teams & Squads + Matrix Lens)                                */
/* -------------------------------------------------------------------------- */
export const TeamNode: React.FC<{ data: any; selected?: boolean }> = ({ data, selected }) => {
  const team: OrgTeam = data.team;
  const accent = data.accent || getTeamAccent(team.id);
  const orientation: OrgOrientation = data.orientation || 'TB';
  const handles = getHandlePositions(orientation);
  const isCollapsed = Boolean(data.isCollapsed);
  const hasChildren = Boolean(data.hasChildren);
  const isDimmed = Boolean(data.isDimmed);
  const isHighlighted = Boolean(data.isHighlighted);
  const isUnassignedBucket = Boolean(data.isUnassignedBucket);

  return (
    <div
      style={{ width: NODE_DIMS.team.width, height: NODE_DIMS.team.height }}
      onClick={() => data.onSelectNode?.(`team:${team.id}`)}
      className={cn(
        'relative flex flex-col rounded-xl border bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs transition-all cursor-pointer select-none',
        isDimmed && 'opacity-30 saturate-50',
        isUnassignedBucket && 'border-dashed',
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
          : isHighlighted
            ? cn(accent.border, 'shadow-xs')
            : 'border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50'
      )}
    >
      <div className={cn('absolute top-0 left-3 right-3 h-[3px] rounded-b-full', accent.dot)} />

      <Handle
        type="target"
        position={handles.target}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />

      <div className="flex items-start gap-2.5 min-w-0">
        {team.avatarUrl ? (
          <img
            src={team.avatarUrl}
            alt={team.name}
            className="h-8 w-8 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
          />
        ) : (
          <div
            className={cn(
              'h-8 w-8 rounded-lg flex items-center justify-center text-white shrink-0',
              accent.dot
            )}
          >
            <Network size={15} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            {isUnassignedBucket ? 'Roster Bucket' : 'Team / Squad'}
          </div>
          <h4 className="text-[13px] font-bold text-zinc-900 dark:text-white truncate leading-tight">
            {team.name}
          </h4>
        </div>
      </div>

      <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
        {team.description || 'Organizational team unit'}
      </p>

      <div className="mt-auto pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] font-medium tabular-nums">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
            <Users size={11} className="text-indigo-500" />
            {team.memberCount}
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
            <Cpu size={11} className="text-violet-500" />
            {team.agentCount}
          </span>
        </div>
        {team.linkedPositionIds.length > 0 && (
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
            {team.linkedPositionIds.length} {team.linkedPositionIds.length === 1 ? 'role' : 'roles'}
          </span>
        )}
      </div>

      {hasChildren && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onToggleCollapse?.(`team:${team.id}`);
          }}
          className={cn(
            'nodrag nopan absolute z-20 flex items-center gap-0.5 rounded-full border px-1.5 h-5 text-[10px] font-bold tabular-nums shadow-xs transition-colors cursor-pointer',
            orientation === 'LR'
              ? '-right-3 top-1/2 -translate-y-1/2'
              : '-bottom-2.5 left-1/2 -translate-x-1/2',
            isCollapsed
              ? 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500'
              : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400 hover:text-indigo-600'
          )}
        >
          {isCollapsed ? (
            <>
              <ChevronRight size={10} />
              <span>+{data.hiddenCount}</span>
            </>
          ) : (
            <ChevronDown size={10} />
          )}
        </button>
      )}

      <Handle
        type="source"
        position={handles.source}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Member Node (Teams & Squads Lens)                                       */
/* -------------------------------------------------------------------------- */
export const MemberNode: React.FC<{ data: any; selected?: boolean }> = ({ data, selected }) => {
  const member: OrgTeamMember = data.member;
  const orientation: OrgOrientation = data.orientation || 'TB';
  const handles = getHandlePositions(orientation);
  const isDimmed = Boolean(data.isDimmed);

  return (
    <div
      style={{ width: NODE_DIMS.member.width, height: NODE_DIMS.member.height }}
      onClick={() => data.onSelectNode?.(`member:${member.id}`)}
      className={cn(
        'relative flex flex-col justify-between rounded-xl border bg-white dark:bg-zinc-900 px-3 py-2.5 shadow-2xs transition-all cursor-pointer select-none',
        isDimmed && 'opacity-30 saturate-50',
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
          : 'border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50'
      )}
    >
      <Handle
        type="target"
        position={handles.target}
        className="!w-2 !h-2 !bg-zinc-300 dark:!bg-zinc-600 !border-2 !border-white dark:!border-zinc-900"
      />

      <div className="flex items-center gap-2.5 min-w-0">
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt={member.name}
            className="h-8 w-8 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
          />
        ) : (
          <div
            className={cn(
              'h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0',
              member.isSynthetic ? 'bg-violet-500' : 'bg-indigo-600'
            )}
          >
            {member.isSynthetic ? <Cpu size={14} /> : getInitials(member.name)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {member.name}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
            {member.positionTitle || 'No position assigned'}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100 dark:border-zinc-800 text-[10px]">
        <span
          className={cn(
            'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-semibold',
            member.isSynthetic
              ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300'
              : member.isContractor
                ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
          )}
        >
          {member.isSynthetic ? 'AI Agent' : member.isContractor ? 'Contractor' : member.roleId}
        </span>

        {member.isOnLeave ? (
          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
            <CalendarOff size={10} />
            On leave
          </span>
        ) : member.positionNumber ? (
          <span className="font-mono text-zinc-400 dark:text-zinc-500 tabular-nums">
            {member.positionNumber}
          </span>
        ) : (
          <span className="text-amber-600 dark:text-amber-400 font-medium">Unassigned</span>
        )}
      </div>
    </div>
  );
};
