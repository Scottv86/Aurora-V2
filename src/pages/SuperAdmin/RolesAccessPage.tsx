import { ShieldCheck, Lock, CheckCircle2, ExternalLink, Shield, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/UI/PageHeader';
import { usePermissionGroups } from '../../hooks/usePermissionGroups';

const COLOR_STYLES: Record<string, { iconBg: string; badge: string }> = {
  purple: {
    iconBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
  },
  indigo: {
    iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    badge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
  },
  teal: {
    iconBg: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
    badge: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
  },
  zinc: {
    iconBg: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400',
    badge: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20',
  },
};

export const RolesAccessPage = () => {
  const navigate = useNavigate();
  const { groups, loading } = usePermissionGroups();

  const activeCount = groups.filter((g) => (g.status || 'ACTIVE') === 'ACTIVE').length;
  const draftCount = groups.filter((g) => g.status === 'DRAFT').length;
  const totalAssigned = groups.reduce((acc, g) => acc + (g.memberCount || 0), 0);

  const tiers = [
    {
      title: 'Super Admin',
      badge: 'ROOT PLATFORM',
      color: 'purple',
      description: 'Unrestricted cross-tenant platform access. Full tenant registry, provisioning, and global telemetry controls.',
      capabilities: ['Manage Tenants', 'Provision Workspaces', 'Global User Directory', 'Manage Super Admins', 'Platform Telemetry', 'System Roles'],
    },
    {
      title: 'Workspace Admin',
      badge: 'TENANT BOUND',
      color: 'indigo',
      description: 'Full administrative authority within a single workspace. Strictly isolated by tenant boundaries and RLS.',
      capabilities: ['Manage People & Teams', 'Design Modules & Studios', 'Manage Roles & Policies', 'Automations & Workflows', 'Connectors & APIs', 'Workspace Billing'],
    },
    {
      title: 'Developer Seat',
      badge: 'STUDIO ACCESS',
      color: 'teal',
      description: 'Licensed to build and configure Modules, Forms, Workflows, Sites, Roles, and API Connectors.',
      capabilities: ['Module Studio', 'Role Studio', 'Solution Studio', 'Workflow & Form Studios', 'API Keys & OpenAPI', 'Global Lists'],
    },
    {
      title: 'Standard User',
      badge: 'OPERATIONAL',
      color: 'zinc',
      description: 'Day-to-day operational access governed strictly by assigned Roles, Module policies, and AI guardrails.',
      capabilities: ['Assigned Modules', 'Create & Edit Records', 'Workflow Approvals', 'Work Queues', 'Workspace Assistant', 'Scoped Data Access'],
    },
  ];

  return (
    <div className="flex flex-col w-full px-6 lg:px-12 py-10 space-y-8">
      <PageHeader
        title="Roles & Access Policy"
        description="Platform access tiers, live workspace role inventory, and security perimeter governance."
        icon={ShieldCheck}
        actions={
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/roles-library')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm transition-colors cursor-pointer"
          >
            <ExternalLink size={14} />
            Open Roles Library
          </button>
        }
      />

      {/* Live Workspace Role Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-medium text-zinc-500">Total Roles</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
            {loading ? '—' : groups.length}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-medium text-zinc-500">Active (Enforced)</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {loading ? '—' : activeCount}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-medium text-zinc-500">Draft Roles</div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {loading ? '—' : draftCount}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <div className="text-[11px] font-medium text-zinc-500">Total Assignments</div>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {loading ? '—' : totalAssigned}
          </div>
        </div>
      </div>

      {/* Platform Access Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {tiers.map((r, i) => {
          const style = COLOR_STYLES[r.color] || COLOR_STYLES.indigo;
          return (
            <motion.div
              key={r.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2.5 rounded-xl ${style.iconBg}`}>
                    <Lock size={18} />
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider border ${style.badge}`}>
                    {r.badge}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white mb-1.5">{r.title}</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mb-5">{r.description}</p>

                <div className="space-y-2 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                  <p className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Key Permissions</p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {r.capabilities.map((cap) => (
                      <div key={cap} className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                        <span>{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Live Workspace Roles Table */}
      {groups.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield size={16} className="text-indigo-500" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Workspace Roles ({groups.length})</h3>
            </div>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {groups.map((role) => (
              <div
                key={role.id}
                onClick={() => navigate(`/workspace/settings/builder/role/${role.id}`)}
                className="px-5 py-3.5 flex items-center justify-between hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: role.color || '#4f46e5' }}
                  >
                    <Shield size={13} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{role.name}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{role.description || 'Custom workspace role'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-xs">
                  <span className="inline-flex items-center gap-1 text-zinc-500">
                    <Users size={12} />
                    {role.memberCount || 0}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      role.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : role.status === 'DRAFT'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {role.status || 'ACTIVE'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
