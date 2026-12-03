import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRegisterActiveEntity } from '../../context/ActiveEntityContext';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bot,
  LayoutGrid,
  Network,
  Save,
  Search,
  Sliders,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { AIFeatureOverridesPanel } from '../../components/Settings/AIFeatureOverridesPanel';
import { AIPolicyState } from '../../types/aiGovernance';
import { useTeam } from '../../hooks/useTeams';
import { usePlatform } from '../../hooks/usePlatform';
import { AuroraSpinner } from '../../components/UI/Primitives';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { UserAvatarWithPresence } from '../../components/Common/UserPresenceBadge';
import { AvatarUpload } from '../../components/Common/AvatarUpload';
import { PageLoader } from '../../components/UI/PageLoader';
import {
  SettingsSubNavLayout,
  SettingsSubNavItem,
} from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import { cn } from '../../lib/utils';

type MemberSortKey = 'name' | 'isSynthetic';

const TEAMS_LIST_PATH = '/workspace/settings/platform-modules/workforce-management?tab=teams';

export const TeamDetailView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { team, loading, updateTeam, deleteTeam } = useTeam(id);
  const { setBreadcrumbOverride } = usePlatform();
  const [activeTab, setActiveTab] = useState('overview');
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [memberSortKey, setMemberSortKey] = useState<MemberSortKey>('name');
  const [memberSortDir, setMemberSortDir] = useState<'asc' | 'desc'>('asc');
  const [rosterSearch, setRosterSearch] = useState('');

  // Local form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [aiOverrides, setAiOverrides] = useState<Record<string, AIPolicyState>>({});

  useEffect(() => {
    if (team) {
      setName(team.name);
      setDescription(team.description || '');
      setAvatarUrl(team.avatar || '');
      setAiOverrides(((team as any).aiOverrides as Record<string, AIPolicyState>) || {});
    }
  }, [team]);

  useEffect(() => {
    if (id && team?.name) {
      setBreadcrumbOverride(id, team.name);
    }
  }, [id, team?.name, setBreadcrumbOverride]);

  // Real-time AI Assistant active entity registration
  const activeTeamContext = useMemo(() => {
    if (!team || !team.id) return null;
    return {
      domain: 'workforce_team' as const,
      id: String(team.id),
      title: team.name || 'Workforce Team',
      subtitle: `Team • ${team.members?.length || 0} Members`,
      status: 'ACTIVE',
      activeTab,
      keyAttributes: {
        'Team Name': team.name,
        'Description': team.description || null,
        'Member Count': team.members?.length || 0,
      },
      rawUrl: window.location.pathname + window.location.search,
    };
  }, [team, activeTab]);

  useRegisterActiveEntity(activeTeamContext, {
    priority: 10,
    enabled: Boolean(team?.id),
  });

  const sortedMembers = useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    const members = [...(team?.members || [])].filter((m) => {
      if (!query) return true;
      return (
        (m.name || '').toLowerCase().includes(query) ||
        (m.email || '').toLowerCase().includes(query)
      );
    });
    members.sort((a, b) => {
      if (memberSortKey === 'name') {
        const cmp = (a.name || '').localeCompare(b.name || '');
        return memberSortDir === 'asc' ? cmp : -cmp;
      }
      const cmp = Number(Boolean(a.isSynthetic)) - Number(Boolean(b.isSynthetic));
      return memberSortDir === 'asc' ? cmp : -cmp;
    });
    return members;
  }, [team?.members, memberSortKey, memberSortDir, rosterSearch]);

  const toggleMemberSort = (key: MemberSortKey) => {
    if (memberSortKey === key) {
      setMemberSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setMemberSortKey(key);
      setMemberSortDir('asc');
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateTeam({ name, description, avatarUrl, aiOverrides } as any);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!team) return;
    setIsDeleting(true);
    try {
      await deleteTeam();
      navigate(TEAMS_LIST_PATH);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  if (loading) {
    return (
      <PageLoader
        variant="panel"
        label="Loading Team Profile..."
        className="min-h-[60vh] bg-transparent dark:bg-transparent"
      />
    );
  }

  if (!team) {
    return (
      <div className="px-6 lg:px-8 pt-6 pb-14">
        <div className={cn(CONFIGURE_CARD, 'p-10 text-center space-y-3 max-w-lg mx-auto')}>
          <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Team not found</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            This team may have been deleted or you may not have permission to view it.
          </p>
          <div className="pt-2">
            <button
              type="button"
              className={CONFIGURE_SECONDARY_BTN}
              onClick={() => navigate(TEAMS_LIST_PATH)}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Teams
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalCapacity = team.memberCount + team.agentCount;
  const humanPct = totalCapacity > 0 ? Math.round((team.memberCount / totalCapacity) * 100) : 0;
  const aiPct = totalCapacity > 0 ? Math.round((team.agentCount / totalCapacity) * 100) : 0;

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'members', label: 'Team roster', icon: Users, badge: team.members?.length || 0 },
    { id: 'ai-access', label: 'AI access', icon: Sliders },
    { id: 'activity', label: 'Activity', icon: Activity },
  ];

  const openMemberProfile = (memberId: string) => {
    navigate(`/workspace/settings/platform-modules/workforce-management/member/${memberId}`, {
      state: {
        backTo: `/workspace/settings/platform-modules/workforce-management/teams/${team.id}`,
        backLabel: `Back to ${team.name}`,
      },
    });
  };

  return (
    <>
      <SettingsSubNavLayout
        title={team.name}
        description={team.description || 'Manage team details, roster assignments, and AI access overrides.'}
        icon={Network}
        sidebarWidthClass="w-64"
        sectionTitle="Team settings"
        items={subNavItems}
        activeId={activeTab}
        onTabChange={setActiveTab}
        backAction={{
          label: 'Back to Teams',
          onClick: () => navigate(TEAMS_LIST_PATH),
        }}
        sidebarHeader={
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <AvatarUpload
                currentUrl={avatarUrl}
                onUpload={async (url) => {
                  setAvatarUrl(url);
                  await updateTeam({ avatarUrl: url });
                }}
                name={name}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate leading-snug">
                  {team.name}
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                  Operational unit
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums px-0.5">
              <span className="inline-flex items-center gap-1">
                <User className="w-3 h-3 text-zinc-400" />
                {team.memberCount} {team.memberCount === 1 ? 'person' : 'people'}
              </span>
              <span className="text-zinc-300 dark:text-zinc-700">•</span>
              <span className="inline-flex items-center gap-1">
                <Bot className="w-3 h-3 text-violet-500 dark:text-violet-400" />
                {team.agentCount} {team.agentCount === 1 ? 'agent' : 'agents'}
              </span>
            </div>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDelete}
              className="h-8 px-3.5 rounded-full bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={CONFIGURE_PRIMARY_BTN}
            >
              {isSaving ? <AuroraSpinner className="h-3.5 w-3.5 text-white" /> : <Save className="w-3.5 h-3.5" />}
              Save changes
            </button>
          </div>
        }
      >
        <div className="w-full space-y-5">
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Compact Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total members</p>
                    <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                      {totalCapacity}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">People</p>
                    <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                      {team.memberCount}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Digital coworkers</p>
                    <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                      {team.agentCount}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2">
                  <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
                    <ConfigureCardHeader
                      icon={<Network className="w-4 h-4" />}
                      tone="indigo"
                      title="Team profile"
                      description="Define the team name and operational mission across your workspace."
                      className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                    />

                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Team name
                        </label>
                        <input
                          type="text"
                          className={CONFIGURE_INPUT}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Engineering, Sales, Support"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Purpose &amp; mission
                        </label>
                        <textarea
                          className="w-full min-h-[130px] p-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 resize-none leading-relaxed focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
                          placeholder="Define the core objectives and responsibilities of this team..."
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
                    <ConfigureCardHeader
                      icon={<BarChart3 className="w-4 h-4" />}
                      tone="blue"
                      title="Workforce mix"
                      description="Ratio of people to digital coworkers."
                      className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                    />

                    <div className="space-y-4">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-zinc-500 dark:text-zinc-400">Active slots</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {totalCapacity} {totalCapacity === 1 ? 'member' : 'members'}
                        </span>
                      </div>

                      <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden flex">
                        {totalCapacity > 0 && (
                          <>
                            <div
                              className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all"
                              style={{ width: `${humanPct}%` }}
                            />
                            <div
                              className="h-full bg-violet-500 dark:bg-violet-400 transition-all"
                              style={{ width: `${aiPct}%` }}
                            />
                          </>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-500" />
                            People
                          </div>
                          <p className="text-base font-semibold text-zinc-900 dark:text-white mt-1 tabular-nums">
                            {humanPct}%
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            <span className="w-2 h-2 rounded-full bg-violet-500 dark:bg-violet-400" />
                            AI Agents
                          </div>
                          <p className="text-base font-semibold text-zinc-900 dark:text-white mt-1 tabular-nums">
                            {aiPct}%
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveTab('members')}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'w-full')}
                      >
                        <span>View team roster</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className={CONFIGURE_TABLE_WRAP}>
              <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <ConfigureCardHeader
                  icon={<Users className="w-4 h-4" />}
                  tone="indigo"
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Team roster</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                        {sortedMembers.length}
                      </span>
                    </span>
                  }
                  description="People and digital coworkers currently assigned to this team."
                />
                <div className="relative w-full sm:w-64 shrink-0">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Filter roster..."
                    className={cn(CONFIGURE_INPUT, 'pl-8 pr-8')}
                  />
                  {rosterSearch && (
                    <button
                      type="button"
                      onClick={() => setRosterSearch('')}
                      aria-label="Clear filter"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => toggleMemberSort('name')}
                          className="inline-flex items-center gap-1.5 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <span>Member</span>
                          {memberSortKey === 'name' ? (
                            memberSortDir === 'asc' ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          )}
                        </button>
                      </th>
                      <th className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => toggleMemberSort('isSynthetic')}
                          className="inline-flex items-center gap-1.5 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <span>Type</span>
                          {memberSortKey === 'isSynthetic' ? (
                            memberSortDir === 'asc' ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          )}
                        </button>
                      </th>
                      <th className="px-5 py-3 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                    {sortedMembers.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-5 py-12 text-center text-zinc-500 dark:text-zinc-400">
                          {rosterSearch
                            ? `No team members matched "${rosterSearch}".`
                            : 'No members assigned to this team yet.'}
                        </td>
                      </tr>
                    ) : (
                      sortedMembers.map((m) => (
                        <tr
                          key={m.id}
                          onClick={() => openMemberProfile(m.id)}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer group"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3 font-medium text-zinc-900 dark:text-zinc-100">
                              <UserAvatarWithPresence
                                memberId={m.id}
                                avatarUrl={m.avatarUrl}
                                name={m.name}
                                status={m.status || m.presenceStatus || 'AVAILABLE'}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <span className="block truncate font-semibold text-zinc-900 dark:text-zinc-100">
                                  {m.name}
                                </span>
                                {m.email && (
                                  <span className="block truncate text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                                    {m.email}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
                                m.isSynthetic
                                  ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80'
                              )}
                            >
                              {m.isSynthetic ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                              {m.isSynthetic ? 'Digital coworker' : 'Person'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              className={CONFIGURE_SECONDARY_BTN}
                              onClick={(e) => {
                                e.stopPropagation();
                                openMemberProfile(m.id);
                              }}
                            >
                              <span>View profile</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'ai-access' && (
            <AIFeatureOverridesPanel
              title="Team AI Access Overrides"
              description={`Configure AI feature access overrides for all members in ${team.name}. Members will inherit these unless they have individual overrides.`}
              targetName={team.name}
              targetType="Team"
              overrides={aiOverrides}
              onChange={setAiOverrides}
              onSave={handleSave}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'activity' && (
            <div className={cn(CONFIGURE_CARD, 'p-12 text-center space-y-3')}>
              <div className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center mx-auto text-zinc-400 dark:text-zinc-500">
                <Activity className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No team activity yet</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Major changes to this team&apos;s configuration or membership will appear here.
                </p>
              </div>
            </div>
          )}
        </div>
      </SettingsSubNavLayout>

      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Team"
        description={`Are you sure you want to permanently delete the "${team.name}" team? This action cannot be undone and will impact all associated staff.`}
        isDeleting={isDeleting}
      />
    </>
  );
};
