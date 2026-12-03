import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRegisterActiveEntity } from '../../context/ActiveEntityContext';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Briefcase,
  GitMerge,
  Info,
  LayoutGrid,
  Save,
  Shield,
  Target,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { usePosition, usePositions } from '../../hooks/usePositions';
import { usePlatform } from '../../hooks/usePlatform';
import { useUsers } from '../../hooks/useUsers';
import { AuroraSpinner } from '../../components/UI/Primitives';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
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
  CONFIGURE_SELECT,
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import { cn } from '../../lib/utils';

const POSITIONS_LIST_PATH = '/workspace/settings/platform-modules/workforce-management?tab=positions';

export const PositionDetailView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { position, loading, updatePosition, deletePosition, updateSuccessors } = usePosition(id);
  const { positions: allPositions } = usePositions();
  const { setBreadcrumbOverride } = usePlatform();
  const [activeTab, setActiveTab] = useState('overview');
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Local form state
  const [title, setTitle] = useState('');
  const [positionNumber, setPositionNumber] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');

  useEffect(() => {
    if (position) {
      setTitle(position.title);
      setPositionNumber(position.positionNumber);
      setDescription(position.description || '');
      setParentId(position.parentId || '');
      setSuccessors(position.successors || []);
    }
  }, [position]);

  useEffect(() => {
    if (id && position?.title) {
      setBreadcrumbOverride(id, position.title);
    }
  }, [id, position?.title, setBreadcrumbOverride]);

  // Real-time AI Assistant active entity registration
  const activePositionContext = useMemo(() => {
    if (!position || !position.id) return null;
    const parentPos = allPositions?.find((p) => p.id === position.parentId);
    return {
      domain: 'workforce_position' as const,
      id: String(position.id),
      title: position.title || 'Position',
      subtitle: `Position #${position.positionNumber || ''}`,
      status: 'ACTIVE',
      activeTab,
      keyAttributes: {
        'Position Title': position.title,
        'Position Number': position.positionNumber,
        'Reports To': parentPos?.title || 'None (Top Level)',
        'Description': position.description || null,
        'Successor Count': position.successors?.length || 0,
      },
      rawUrl: window.location.pathname + window.location.search,
    };
  }, [position, allPositions, activeTab]);

  useRegisterActiveEntity(activePositionContext, {
    priority: 10,
    enabled: Boolean(position?.id),
  });

  const [successors, setSuccessors] = useState<any[]>([]);
  const { members: allMembers } = useUsers();

  const trimmedPositionNumber = positionNumber.trim();
  const isDuplicatePositionNumber = useMemo(() => {
    if (!trimmedPositionNumber || !position) return false;
    const lower = trimmedPositionNumber.toLowerCase();
    return (allPositions || []).some(
      (p) => p.id !== position.id && p.positionNumber.trim().toLowerCase() === lower
    );
  }, [allPositions, position, trimmedPositionNumber]);

  const handleSave = async () => {
    if (!title.trim() || !trimmedPositionNumber || isDuplicatePositionNumber) return;
    setIsSaving(true);
    try {
      await updatePosition({
        title: title.trim(),
        positionNumber: trimmedPositionNumber,
        description,
        parentId: parentId || null,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!position) return;
    setIsDeleting(true);
    try {
      await deletePosition();
      navigate(POSITIONS_LIST_PATH);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  if (loading) {
    return (
      <PageLoader
        variant="panel"
        label="Loading Position Profile..."
        className="min-h-[60vh] bg-transparent dark:bg-transparent"
      />
    );
  }

  if (!position) {
    return (
      <div className="px-6 lg:px-8 pt-6 pb-14">
        <div className={cn(CONFIGURE_CARD, 'p-10 text-center space-y-3 max-w-lg mx-auto')}>
          <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Position not found</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            This position slot may have been deleted or you may not have permission to view it.
          </p>
          <div className="pt-2">
            <button
              type="button"
              className={CONFIGURE_SECONDARY_BTN}
              onClick={() => navigate(POSITIONS_LIST_PATH)}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Positions
            </button>
          </div>
        </div>
      </div>
    );
  }

  const occupants = position.occupants || [];

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Position definition', icon: LayoutGrid },
    { id: 'occupants', label: 'Current occupants', icon: Users, badge: occupants.length },
    { id: 'succession', label: 'Succession planning', icon: Target, badge: successors.length || undefined },
    { id: 'activity', label: 'Audit log', icon: Activity },
  ];

  const openOccupantProfile = (memberId: string) => {
    navigate(`/workspace/settings/platform-modules/workforce-management/member/${memberId}`, {
      state: {
        backTo: `/workspace/settings/platform-modules/workforce-management/positions/${position.id}`,
        backLabel: `Back to ${position.title}`,
      },
    });
  };

  return (
    <>
      <SettingsSubNavLayout
        title={position.title}
        description={`Position ${position.positionNumber} · Reports to ${position.parentTitle || 'Organization Head'}`}
        icon={Briefcase}
        sidebarWidthClass="w-64"
        sectionTitle="Position settings"
        items={subNavItems}
        activeId={activeTab}
        onTabChange={setActiveTab}
        backAction={{
          label: 'Back to Positions',
          onClick: () => navigate(POSITIONS_LIST_PATH),
        }}
        sidebarHeader={
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <Briefcase className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate leading-snug">
                  {position.title}
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium font-mono tabular-nums bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                  {position.positionNumber}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 px-0.5 truncate">
              <GitMerge className="w-3 h-3 shrink-0 text-zinc-400" />
              <span className="truncate">Reports to: {position.parentTitle || 'Organization Head'}</span>
            </p>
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
              disabled={isSaving || !title.trim() || !trimmedPositionNumber || isDuplicatePositionNumber}
              className={cn(
                CONFIGURE_PRIMARY_BTN,
                (isSaving || !title.trim() || !trimmedPositionNumber || isDuplicatePositionNumber) && 'opacity-50 cursor-not-allowed'
              )}
            >
              {isSaving ? <AuroraSpinner className="h-3.5 w-3.5 text-white" /> : <Save className="w-3.5 h-3.5" />}
              Save changes
            </button>
          </div>
        }
      >
        <div className="w-full space-y-5">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
                  <ConfigureCardHeader
                    icon={<Briefcase className="w-4 h-4" />}
                    tone="indigo"
                    title="Position definition"
                    description="Configure the position title, slot identifier, and reporting line."
                    className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                  />

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Position title
                        </label>
                        <input
                          type="text"
                          className={CONFIGURE_INPUT}
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Senior Software Engineer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Position slot number
                        </label>
                        <input
                          type="text"
                          className={cn(
                            CONFIGURE_INPUT,
                            'font-mono tabular-nums',
                            isDuplicatePositionNumber && 'border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/20'
                          )}
                          value={positionNumber}
                          onChange={(e) => setPositionNumber(e.target.value)}
                          placeholder="e.g. POS-0001"
                        />
                        {isDuplicatePositionNumber && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            Position ID &ldquo;{trimmedPositionNumber}&rdquo; already exists.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Reporting line (manager position)
                      </label>
                      <select
                        className={CONFIGURE_SELECT}
                        value={parentId}
                        onChange={(e) => setParentId(e.target.value)}
                      >
                        <option value="">None (Top Level)</option>
                        {allPositions
                          .filter((p) => p.id !== position.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title} ({p.positionNumber})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Post description &amp; requirements
                      </label>
                      <textarea
                        className="w-full min-h-[120px] p-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 resize-none leading-relaxed focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
                        placeholder="Describe the responsibilities associated with this position..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                <div className={cn(CONFIGURE_CARD, 'p-5 space-y-3')}>
                  <ConfigureCardHeader
                    icon={<Info className="w-4 h-4" />}
                    tone="blue"
                    title="Hierarchy concept"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Positions define the <strong className="font-semibold text-zinc-700 dark:text-zinc-200">slots</strong> in
                    your organization. A position can report to another position, creating your reporting chain. People or
                    digital coworkers are then assigned to these slots.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'occupants' && (
            <div className={CONFIGURE_TABLE_WRAP}>
              <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
                <ConfigureCardHeader
                  icon={<Users className="w-4 h-4" />}
                  tone="indigo"
                  title="Current occupants"
                  description="People and digital coworkers currently assigned to this position slot."
                  actions={
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700/80">
                      {occupants.length} {occupants.length === 1 ? 'occupant' : 'occupants'}
                    </span>
                  }
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className={CONFIGURE_THEAD}>
                    <tr>
                      <th className="px-5 py-3">Occupant</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                    {occupants.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-5 py-10 text-center text-zinc-500 dark:text-zinc-400">
                          This position is currently vacant.
                        </td>
                      </tr>
                    ) : (
                      occupants.map((occ) => (
                        <tr
                          key={occ.id}
                          onClick={() => openOccupantProfile(occ.id)}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                            {occ.name}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
                                occ.isSynthetic
                                  ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80'
                              )}
                            >
                              {occ.isSynthetic ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                              {occ.isSynthetic ? 'Digital coworker' : 'Person'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              className={CONFIGURE_SECONDARY_BTN}
                              onClick={(e) => {
                                e.stopPropagation();
                                openOccupantProfile(occ.id);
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

          {activeTab === 'succession' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Target className="w-4 h-4" />}
                  tone="indigo"
                  title="Strategic successors"
                  description="Identify and rank individuals ready to transition into this position context."
                  actions={
                    <>
                      <button
                        type="button"
                        className={CONFIGURE_SECONDARY_BTN}
                        onClick={() => {
                          const next = [...successors, { memberId: '', ranking: successors.length + 1 }];
                          setSuccessors(next);
                        }}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add candidate
                      </button>
                      <button
                        type="button"
                        className={CONFIGURE_PRIMARY_BTN}
                        onClick={async () => {
                          await updateSuccessors(successors);
                        }}
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save rankings
                      </button>
                    </>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                <div className="space-y-3">
                  {successors.map((suc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3.5 p-3.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-xl hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-300 shrink-0">
                        {suc.ranking || idx + 1}
                      </div>

                      <div className="flex-1 min-w-0">
                        <select
                          className={CONFIGURE_SELECT}
                          value={suc.memberId}
                          onChange={(e) => {
                            const next = [...successors];
                            next[idx].memberId = e.target.value;
                            setSuccessors(next);
                          }}
                        >
                          <option value="">Select a candidate...</option>
                          {allMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-24 shrink-0">
                        <input
                          type="number"
                          aria-label="Rank"
                          placeholder="Rank"
                          className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                          value={suc.ranking}
                          onChange={(e) => {
                            const next = [...successors];
                            next[idx].ranking = parseInt(e.target.value);
                            setSuccessors(next);
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setSuccessors(successors.filter((_, i) => i !== idx))}
                        className="p-2 rounded-full text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                        aria-label="Remove candidate"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  {!successors.length && (
                    <div className="py-10 text-center bg-zinc-50/50 dark:bg-zinc-950/40 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        No succession planning has been initiated for this position.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-5')}>
                <ConfigureCardHeader
                  icon={<Shield className="w-4 h-4" />}
                  tone="indigo"
                  title="Succession protocol"
                  description="Successors are monitored for skill readiness. When the primary occupant is decommissioned or moved, the highest-ranked successor is automatically flagged for transition review."
                />
              </div>
            </div>
          )}

          {activeTab === 'activity' && (
            <div className={cn(CONFIGURE_CARD, 'p-12 text-center space-y-3')}>
              <div className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center mx-auto text-zinc-400 dark:text-zinc-500">
                <Activity className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No audit history</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Logs of position updates and reporting line changes will appear here.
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
        title="Delete Position Slot"
        description={`Are you sure you want to permanently delete the "${position.title}" position? This action cannot be undone and may orphan reporting lines below it in the organizational hierarchy.`}
        isDeleting={isDeleting}
      />
    </>
  );
};
