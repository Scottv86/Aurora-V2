import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Building2,
  Briefcase,
  Network,
  Users,
  Cpu,
  User,
  ShieldCheck,
  ExternalLink,
  Plus,
  Focus,
  CalendarOff,
  AlertCircle,
  TrendingUp,
  Layers,
  X,
} from 'lucide-react';
import { cn } from '../../../../lib/utils';
import type { OrgGraphData, OrgPosition, OrgTeam, OrgTeamMember } from '../../../../hooks/useOrgGraph';
import { getTeamAccent } from './orgLayout';

interface OrgInspectorPanelProps {
  graph: OrgGraphData;
  selectedNodeId: string | null;
  focusedPositionId: string | null;
  onClearSelection: () => void;
  onFocusSubtree: (positionId: string | null) => void;
  onSelectNode: (nodeId: string) => void;
  onReparentPosition: (positionId: string, parentId: string | null) => Promise<void>;
  onCreateSubordinate: (data: {
    positionNumber: string;
    title: string;
    description?: string;
    parentId?: string | null;
  }) => Promise<any>;
  onAssignMember: (
    memberId: string,
    updates: { positionId?: string | null; teamId?: string | null }
  ) => Promise<void>;
  onCollapse: () => void;
}

export const OrgInspectorPanel: React.FC<OrgInspectorPanelProps> = ({
  graph,
  selectedNodeId,
  focusedPositionId,
  onClearSelection,
  onFocusSubtree,
  onSelectNode,
  onReparentPosition,
  onCreateSubordinate,
  onAssignMember,
  onCollapse,
}) => {
  const navigate = useNavigate();
  const [showAddSub, setShowAddSub] = useState(false);
  const [subNumber, setSubNumber] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [assigningOccupant, setAssigningOccupant] = useState(false);

  const selectedPosition: OrgPosition | null =
    selectedNodeId?.startsWith('pos:')
      ? graph.positions.find((p) => p.id === selectedNodeId.slice(4)) || null
      : null;

  const selectedTeam: OrgTeam | null =
    selectedNodeId?.startsWith('team:')
      ? graph.teams.find((t) => t.id === selectedNodeId.slice(5)) || null
      : null;

  const selectedMember: OrgTeamMember | null = (() => {
    if (!selectedNodeId?.startsWith('member:')) return null;
    const mid = selectedNodeId.slice(7);
    for (const t of graph.teams) {
      const m = t.members.find((x) => x.id === mid);
      if (m) return m;
    }
    const u = graph.unassignedMembers.find((x) => x.id === mid);
    if (u) {
      return {
        ...u,
        positionId: null,
        positionTitle: null,
        positionNumber: null,
        parentPositionId: null,
      };
    }
    return null;
  })();

  const handleQuickAddSubordinate = async (parentId: string) => {
    if (!subNumber.trim() || !subTitle.trim()) return;
    setSubmitting(true);
    try {
      await onCreateSubordinate({
        positionNumber: subNumber.trim(),
        title: subTitle.trim(),
        parentId,
      });
      setSubNumber('');
      setSubTitle('');
      setShowAddSub(false);
    } finally {
      setSubmitting(false);
    }
  };

  // All members across the org for quick-assignment dropdown
  const allAssignableMembers = (() => {
    const map = new Map<string, { id: string; name: string; isSynthetic: boolean }>();
    graph.positions.forEach((p) =>
      p.occupants.forEach((o) => map.set(o.id, { id: o.id, name: o.name, isSynthetic: o.isSynthetic }))
    );
    graph.unassignedMembers.forEach((u) =>
      map.set(u.id, { id: u.id, name: u.name, isSynthetic: u.isSynthetic })
    );
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  })();

  return (
    <div className="w-80 h-full border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {selectedPosition ? (
            <Briefcase size={14} className="text-indigo-500 shrink-0" />
          ) : selectedTeam ? (
            <Network size={14} className="text-emerald-500 shrink-0" />
          ) : selectedMember ? (
            <User size={14} className="text-sky-500 shrink-0" />
          ) : (
            <Building2 size={14} className="text-indigo-500 shrink-0" />
          )}
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {selectedPosition
              ? 'Position Inspector'
              : selectedTeam
                ? 'Team Inspector'
                : selectedMember
                  ? 'Member Inspector'
                  : 'Executive Summary'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {selectedNodeId && selectedNodeId !== 'org:root' && (
            <button
              type="button"
              onClick={onClearSelection}
              title="Back to org summary"
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse inspector"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-5">
        {/* ==================== POSITION INSPECTOR ==================== */}
        {selectedPosition && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-semibold">
                  {selectedPosition.positionNumber}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onFocusSubtree(
                      focusedPositionId === selectedPosition.id ? null : selectedPosition.id
                    )
                  }
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                    focusedPositionId === selectedPosition.id
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400'
                  )}
                >
                  <Focus size={11} />
                  {focusedPositionId === selectedPosition.id ? 'Exit Focus' : 'Focus Subtree'}
                </button>
              </div>

              <h3 className="text-sm font-bold text-zinc-900 dark:text-white leading-snug">
                {selectedPosition.title}
              </h3>
              {selectedPosition.description && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {selectedPosition.description}
                </p>
              )}
            </div>

            {/* Subtree KPI Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2 text-center">
                <div className="text-base font-bold text-zinc-900 dark:text-white tabular-nums">
                  {selectedPosition.directReportCount}
                </div>
                <div className="text-[10px] text-zinc-500">Direct</div>
              </div>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2 text-center">
                <div className="text-base font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {selectedPosition.totalSubtreeHeadcount}
                </div>
                <div className="text-[10px] text-zinc-500">Total Staff</div>
              </div>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2 text-center">
                <div className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {selectedPosition.totalSubtreeVacancies}
                </div>
                <div className="text-[10px] text-zinc-500">Vacancies</div>
              </div>
            </div>

            {/* Reporting Line Selector */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
                Reports To
              </label>
              <select
                value={selectedPosition.parentId || ''}
                onChange={(e) => onReparentPosition(selectedPosition.id, e.target.value || null)}
                className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="">Top-Level (Reports to Organization)</option>
                {graph.positions
                  .filter((p) => p.id !== selectedPosition.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionNumber} — {p.title}
                    </option>
                  ))}
              </select>
            </div>

            {/* Occupants */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Occupants ({selectedPosition.occupantCount})
                </span>
                <button
                  type="button"
                  onClick={() => setAssigningOccupant(!assigningOccupant)}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {assigningOccupant ? 'Cancel' : '+ Assign'}
                </button>
              </div>

              {assigningOccupant && (
                <select
                  defaultValue=""
                  onChange={async (e) => {
                    const memberId = e.target.value;
                    if (!memberId) return;
                    await onAssignMember(memberId, { positionId: selectedPosition.id });
                    setAssigningOccupant(false);
                  }}
                  className="w-full h-8 rounded-lg border border-indigo-300 dark:border-indigo-600 bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none"
                >
                  <option value="">Choose person or AI agent...</option>
                  {allAssignableMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.isSynthetic ? '(AI Agent)' : ''}
                    </option>
                  ))}
                </select>
              )}

              {selectedPosition.occupants.length === 0 ? (
                <div className="rounded-lg border border-dashed border-amber-300 dark:border-amber-700/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>This position is currently vacant.</span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedPosition.occupants.map((occ) => (
                    <div
                      key={occ.id}
                      onClick={() => navigate(`/workspace/settings/workforce/people/${occ.id}`)}
                      className="flex items-center gap-2.5 p-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 bg-zinc-50/60 dark:bg-zinc-950/50 cursor-pointer transition-colors"
                    >
                      <div
                        className={cn(
                          'h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0',
                          occ.isSynthetic ? 'bg-violet-500' : 'bg-indigo-600'
                        )}
                      >
                        {occ.isSynthetic ? <Cpu size={12} /> : occ.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {occ.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate flex items-center gap-1.5">
                          <span>{occ.teamName || 'No team'}</span>
                          {occ.isOnLeave && (
                            <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                              <CalendarOff size={9} /> Leave
                            </span>
                          )}
                        </div>
                      </div>
                      <ExternalLink size={12} className="text-zinc-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Succession Pipeline */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Succession Pipeline
                </span>
                <span
                  className={cn(
                    'text-[10px] font-semibold px-1.5 py-0.5 rounded-full',
                    selectedPosition.successors.length > 0
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  )}
                >
                  {selectedPosition.successors.length > 0
                    ? `${selectedPosition.successors.length} ranked`
                    : 'No successor'}
                </span>
              </div>
              {selectedPosition.successors.length > 0 ? (
                <div className="space-y-1">
                  {selectedPosition.successors.map((s, idx) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800 text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="h-4 w-4 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {s.name}
                        </span>
                      </span>
                      <ShieldCheck size={12} className="text-emerald-500 shrink-0" />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400">
                  No successors ranked yet. Configure succession on the full position page.
                </p>
              )}
            </div>

            {/* Quick Add Subordinate */}
            <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
              {showAddSub ? (
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                    New Direct Report Position
                  </div>
                  <input
                    type="text"
                    placeholder="Position ID (e.g. POS-042)"
                    value={subNumber}
                    onChange={(e) => setSubNumber(e.target.value)}
                    className="w-full h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    placeholder="Position title"
                    value={subTitle}
                    onChange={(e) => setSubTitle(e.target.value)}
                    className="w-full h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={submitting || !subNumber.trim() || !subTitle.trim()}
                      onClick={() => handleQuickAddSubordinate(selectedPosition.id)}
                      className="flex-1 h-7 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {submitting ? 'Creating...' : 'Create'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddSub(false)}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSub(true)}
                    className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus size={13} /> Add Direct Report Position
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/workspace/settings/workforce/positions/${selectedPosition.id}`)
                    }
                    className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <ExternalLink size={12} /> Open Full Position Page
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {/* ==================== TEAM INSPECTOR ==================== */}
        {selectedTeam && (
          <>
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={cn(
                    'h-9 w-9 rounded-lg flex items-center justify-center text-white shrink-0',
                    getTeamAccent(selectedTeam.id).dot
                  )}
                >
                  <Network size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                    {selectedTeam.name}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {selectedTeam.totalCount} total · {selectedTeam.linkedPositionIds.length} roles
                  </p>
                </div>
              </div>
              {selectedTeam.description && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {selectedTeam.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5">
                <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                  <Users size={11} className="text-indigo-500" /> People
                </div>
                <div className="text-lg font-bold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                  {selectedTeam.memberCount}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5">
                <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                  <Cpu size={11} className="text-violet-500" /> AI Agents
                </div>
                <div className="text-lg font-bold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                  {selectedTeam.agentCount}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Team Roster ({selectedTeam.members.length})
              </div>
              {selectedTeam.members.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-3 text-center text-xs text-zinc-400">
                  No members assigned to this team yet.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedTeam.members.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => {
                        if (m.positionId) onSelectNode(`pos:${m.positionId}`);
                        else onSelectNode(`member:${m.id}`);
                      }}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 bg-zinc-50/60 dark:bg-zinc-950/50 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {m.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                          {m.positionTitle || 'No position'}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0',
                          m.isSynthetic
                            ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        )}
                      >
                        {m.isSynthetic ? 'Agent' : 'Staff'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate(`/workspace/settings/workforce/teams/${selectedTeam.id}`)}
                className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                <ExternalLink size={12} /> Open Team Hub
              </button>
            </div>
          </>
        )}

        {/* ==================== MEMBER INSPECTOR ==================== */}
        {selectedMember && (
          <>
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0',
                  selectedMember.isSynthetic ? 'bg-violet-500' : 'bg-indigo-600'
                )}
              >
                {selectedMember.isSynthetic ? (
                  <Cpu size={16} />
                ) : (
                  selectedMember.name.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {selectedMember.name}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {selectedMember.email}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 block">
                  Position Assignment
                </label>
                <select
                  value={selectedMember.positionId || ''}
                  onChange={(e) =>
                    onAssignMember(selectedMember.id, { positionId: e.target.value || null })
                  }
                  className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Unassigned</option>
                  {graph.positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionNumber} — {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 block">
                  Team Assignment
                </label>
                <select
                  value={
                    graph.teams.find((t) => t.members.some((m) => m.id === selectedMember.id))
                      ?.id || ''
                  }
                  onChange={(e) =>
                    onAssignMember(selectedMember.id, { teamId: e.target.value || null })
                  }
                  className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">No team</option>
                  {graph.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() =>
                  navigate(`/workspace/settings/workforce/people/${selectedMember.id}`)
                }
                className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                <ExternalLink size={12} /> Open Full Profile
              </button>
            </div>
          </>
        )}

        {/* ==================== EXECUTIVE ORG SUMMARY ==================== */}
        {!selectedPosition && !selectedTeam && !selectedMember && (
          <>
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Organization Health
              </div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                {graph.organization.name}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Click any position, team, or person on the canvas to inspect reporting chains and
                edit structure.
              </p>
            </div>

            {/* Workforce Split */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3">
                <div className="text-[10px] font-medium text-zinc-500 flex items-center gap-1">
                  <Users size={11} className="text-indigo-500" /> People
                </div>
                <div className="text-xl font-bold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                  {graph.summary.humans}
                </div>
                <div className="text-[10px] text-zinc-400">
                  {graph.summary.contractors} contractors
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3">
                <div className="text-[10px] font-medium text-zinc-500 flex items-center gap-1">
                  <Cpu size={11} className="text-violet-500" /> AI Agents
                </div>
                <div className="text-xl font-bold text-zinc-900 dark:text-white tabular-nums mt-0.5">
                  {graph.summary.aiAgents}
                </div>
                <div className="text-[10px] text-zinc-400">Digital coworkers</div>
              </div>
            </div>

            {/* Fill Rate Bar */}
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                  Position Fill Rate
                </span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {graph.summary.fillRate}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${graph.summary.fillRate}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>{graph.summary.filledPositions} filled</span>
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {graph.summary.vacantPositions} vacant
                </span>
              </div>
            </div>

            {/* Structural Governance Metrics */}
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Structural Metrics
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 text-xs">
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <TrendingUp size={12} className="text-indigo-500" /> Avg Span of Control
                  </span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {graph.summary.avgSpanOfControl} (max {graph.summary.maxSpanOfControl})
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <Layers size={12} className="text-sky-500" /> Hierarchy Depth
                  </span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {graph.summary.maxDepth} {graph.summary.maxDepth === 1 ? 'layer' : 'layers'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <ShieldCheck size={12} className="text-emerald-500" /> Succession Coverage
                  </span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {graph.summary.successionCoveragePct}%
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <CalendarOff size={12} className="text-amber-500" /> On Leave Today
                  </span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {graph.summary.onLeaveToday}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
