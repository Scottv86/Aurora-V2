import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield, Plus, Search, Trash2, Copy, Users, Layers,
  Sparkles, Link2, Lock, Globe, X
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { BuilderLibraryGrid, BuilderLibraryCard } from '../../components/Builders/Common/BuilderLibraryCard';
import { usePermissionGroups } from '../../hooks/usePermissionGroups';
import { RolePolicy, RoleType } from '../../types/roles';

const ROLE_TYPE_BADGE: Record<RoleType, { label: string; className: string }> = {
  SYSTEM: {
    label: 'System',
    className: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
  },
  SOLUTION: {
    label: 'Solution',
    className: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
  },
  CUSTOM: {
    label: 'Custom',
    className: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
  },
  PORTAL: {
    label: 'Portal',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
};

export const RolesLibraryPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { groups, loading, cloneGroup, deleteGroup, fetchDependencies } = usePermissionGroups();

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | RoleType | 'DRAFT'>('ALL');
  const [roleToDelete, setRoleToDelete] = useState<RolePolicy | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [depRole, setDepRole] = useState<RolePolicy | null>(null);
  const [depItems, setDepItems] = useState<DependencyItem[]>([]);

  // Handle handoff from Solutions Blueprint (PERMISSION artifact)
  useEffect(() => {
    const draftArtifact = (location.state as any)?.draftArtifact;
    if (draftArtifact) {
      navigate('/workspace/settings/builder/role/new', {
        replace: true,
        state: { draftArtifact },
      });
    }
  }, [location.state, navigate]);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((role) => {
      const matchesSearch =
        !q ||
        role.name.toLowerCase().includes(q) ||
        (role.description || '').toLowerCase().includes(q) ||
        (role.slug || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterTab === 'ALL') return true;
      if (filterTab === 'DRAFT') return role.status === 'DRAFT';
      return (role.type || 'CUSTOM') === filterTab;
    });
  }, [groups, search, filterTab]);

  const handleOpenDependencies = async (e: React.MouseEvent, role: RolePolicy) => {
    e.stopPropagation();
    setDepRole(role);
    try {
      const res = await fetchDependencies(role.id);
      const mapped: DependencyItem[] = (res?.dependencies || []).map((d: any) => ({
        id: d.id,
        name: `${d.name} (${d.type})`,
        type: d.type === 'Data Module' ? 'module' : d.type === 'External Portal' ? 'site' : 'workspace',
        url: d.path,
      }));
      setDepItems(mapped);
    } catch {
      setDepItems([]);
    }
  };

  const handleClone = async (e: React.MouseEvent, role: RolePolicy) => {
    e.stopPropagation();
    try {
      const cloned = await cloneGroup(role.id);
      toast.success(`Cloned "${role.name}" as draft`);
      if (cloned?.id) {
        navigate(`/workspace/settings/builder/role/${cloned.id}`);
      }
    } catch {
      // handled in hook
    }
  };

  const handleDelete = async () => {
    if (!roleToDelete) return;
    setIsDeleting(true);
    try {
      await deleteGroup(roleToDelete.id);
      toast.success(`Deleted role "${roleToDelete.name}"`);
      setRoleToDelete(null);
    } catch {
      // handled in hook
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Roles"
        description="Design reusable access blueprints covering platform capabilities, module CRUD, field masking, workflow approvals, and AI guardrails."
        actions={
          <Button
            onClick={() => navigate('/workspace/settings/builder/role/new')}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              placeholder="Search roles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg overflow-x-auto">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'CUSTOM', label: 'Custom' },
              { id: 'SOLUTION', label: 'Solution' },
              { id: 'PORTAL', label: 'Portal' },
              { id: 'DRAFT', label: 'Drafts' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Google-style Grid */}
        {loading && groups.length === 0 ? (
          <BuilderLibraryGrid>
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[136px] rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </BuilderLibraryGrid>
        ) : filteredRoles.length === 0 ? (
          <EmptyState
            icon={Shield}
            title={search || filterTab !== 'ALL' ? 'No roles match your search' : 'No roles found'}
            description={
              search || filterTab !== 'ALL'
                ? 'Try searching for a different keyword or switching the filter tab.'
                : 'Create reusable role blueprints to govern module CRUD, field masking, workflow approvals, and AI guardrails.'
            }
            action={{
              label: 'Create Role',
              onClick: () => navigate('/workspace/settings/builder/role/new'),
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredRoles.map((role) => {
              const typeMeta = ROLE_TYPE_BADGE[role.type || 'CUSTOM'] || ROLE_TYPE_BADGE.CUSTOM;
              const modCount = Object.keys(role.modulePolicies || {}).length;
              const capCount = (role.capabilities || []).length;
              const aiCount = Object.values(role.aiPolicies || {}).filter((v) => v && v !== 'INHERIT').length;

              return (
                <BuilderLibraryCard
                  key={role.id}
                  icon={
                    <div
                      className="w-full h-full flex items-center justify-center text-white"
                      style={{ backgroundColor: role.color || '#4f46e5' }}
                    >
                      {role.type === 'PORTAL' ? (
                        <Globe size={15} />
                      ) : role.type === 'SYSTEM' ? (
                        <Lock size={15} />
                      ) : (
                        <Shield size={15} />
                      )}
                    </div>
                  }
                  title={role.name}
                  subtitle={role.parentGroup ? `Inherits ${role.parentGroup.name}` : undefined}
                  description={
                    role.description ||
                    'Reusable access policy governing workspace capabilities and module data.'
                  }
                  onClick={() => navigate(`/workspace/settings/builder/role/${role.id}`)}
                  badge={
                    <div className="flex items-center gap-1">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${typeMeta.className}`}>
                        {typeMeta.label}
                      </span>
                      {role.status === 'DRAFT' && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Draft
                        </span>
                      )}
                    </div>
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={(e) => handleOpenDependencies(e, role)}
                        title="Dependencies"
                        className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Link2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleClone(e, role)}
                        title="Clone Role"
                        className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoleToDelete(role);
                        }}
                        title="Delete Role"
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Layers size={11} className="text-zinc-400" />
                        {modCount} {modCount === 1 ? 'mod' : 'mods'}
                      </span>
                      <span>{capCount} caps</span>
                      {aiCount > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Sparkles size={11} className="text-amber-500" />
                          {aiCount}
                        </span>
                      )}
                    </span>
                  }
                  footerRight={
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Users size={11} className="text-zinc-400" />
                      {role.memberCount || 0}
                    </span>
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      <DependencyDrawer
        isOpen={Boolean(depRole)}
        onClose={() => setDepRole(null)}
        entityName={depRole?.name || ''}
        entityType="Role"
        dependencies={depItems}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(roleToDelete)}
        onClose={() => setRoleToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Role"
        description={`Are you sure you want to delete "${roleToDelete?.name}"? Roles with active Workforce members cannot be deleted until members are reassigned.`}
        isDeleting={isDeleting}
      />
    </div>
  );
};
