import { useState, useEffect, useCallback } from 'react';
import { Shield, Plus, X, Fingerprint, Info, TreeDeciduous, Crown } from 'lucide-react';
import { usePermissionGroups, PermissionGroup } from '../../../hooks/usePermissionGroups';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';
import { toast } from 'sonner';
import { PageLoader } from '../../UI/PageLoader';
import {
  CONFIGURE_CARD,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface PermissionsTabProps {
  memberId: string;
  assignedGroups: PermissionGroup[];
  onUpdate: (groupIds: string[]) => Promise<void>;
}

interface EffectivePermissions {
  memberId: string;
  groups: { id: string; name: string; parentGroupId?: string }[];
  effectiveCapabilities: string[];
  breakdown: Record<string, string[]>;
}

export const PermissionsTab = ({ memberId, assignedGroups, onUpdate }: PermissionsTabProps) => {
  const { groups: allGroups, loading: groupsLoading } = usePermissionGroups();
  const { tenant } = usePlatform();
  const { session } = useAuth();
  
  const [isUpdating, setIsUpdating] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [effectivePerms, setEffectivePerms] = useState<EffectivePermissions | null>(null);
  const [fullPolicySummary, setFullPolicySummary] = useState<any>(null);
  const [loadingPerms, setLoadingPerms] = useState(true);

  const fetchEffectivePerms = useCallback(async () => {
    if (!tenant?.id || !memberId) return;
    setLoadingPerms(true);
    try {
      const headers = {
        'Authorization': `Bearer ${session?.access_token}`,
        'x-tenant-id': tenant.id
      };
      const [res, simRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/members/${memberId}/effective-permissions`, { headers }),
        fetch(`${API_BASE_URL}/api/permissions/simulate-member/${memberId}`, { method: 'POST', headers }).catch((): null => null),
      ]);
      if (!res.ok) throw new Error('Failed to load access summary');
      const data = await res.json();
      setEffectivePerms(data);
      if (simRes && simRes.ok) {
        const simData = await simRes.json();
        setFullPolicySummary(simData?.effectivePolicies || null);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message);
    } finally {
      setLoadingPerms(false);
    }
  }, [memberId, tenant?.id, session?.access_token]);

  useEffect(() => {
    fetchEffectivePerms();
  }, [fetchEffectivePerms, assignedGroups]); // Refresh summary whenever groups change

  const assignedIds = new Set(assignedGroups.map(g => g.id));

  const handleToggleGroup = async (groupId: string) => {
    setIsUpdating(true);
    try {
      const newIds = assignedIds.has(groupId)
        ? assignedGroups.filter(g => g.id !== groupId).map(g => g.id)
        : [...assignedGroups.map(g => g.id), groupId];
      
      await onUpdate(newIds);
    } finally {
      setIsUpdating(false);
    }
  };

  if (groupsLoading) {
    return (
      <PageLoader variant="compact" label="Loading permissions..." className="py-12" />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Group Management */}
        <div className={cn(CONFIGURE_CARD, 'lg:col-span-2 p-5 space-y-6')}>
          <ConfigureCardHeader
            icon={<Shield size={16} />}
            tone="indigo"
            title="Assigned Roles"
            description="Roles determine which Modules, Workflows, and AI features this person can access."
            actions={
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                {assignedGroups.length} assigned
              </span>
            }
          />

          {/* Assigned Groups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assignedGroups.length > 0 ? (
              assignedGroups.map(group => (
                <div 
                  key={group.id}
                  className="group relative flex flex-col p-3.5 rounded-lg border border-indigo-200/70 bg-indigo-50/40 dark:border-indigo-500/25 dark:bg-indigo-500/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-indigo-950 dark:text-indigo-200 truncate">{group.name}</span>
                      {group.parentGroupId && (
                        <div title="This group inherits from a parent" className="p-1 rounded-md bg-indigo-100/80 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 shrink-0">
                          <TreeDeciduous size={11} />
                        </div>
                      )}
                    </div>
                    <button 
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleToggleGroup(group.id)}
                      className="h-7 w-7 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-zinc-800 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      title="Remove group"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {group.description && (
                    <p className="text-xs text-indigo-900/70 dark:text-indigo-300/75 mt-1.5 line-clamp-2 leading-relaxed">
                      {group.description}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <div className="md:col-span-2 flex flex-col items-center justify-center p-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-center bg-zinc-50/50 dark:bg-zinc-950/40">
                <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-400 dark:text-zinc-500 mb-3">
                  <Shield size={18} strokeWidth={1.75} />
                </div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">No groups assigned</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-[260px]">This member currently has 'Standard' role permissions.</p>
              </div>
            )}
          </div>

          {/* Available Groups Section */}
          <div className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Add group</h3>
              <button 
                type="button"
                className={isAdding ? CONFIGURE_SECONDARY_BTN : CONFIGURE_PRIMARY_BTN}
                onClick={() => setIsAdding(!isAdding)}
              >
                {isAdding ? <X size={13} /> : <Plus size={13} />}
                {isAdding ? 'Done' : 'Add group'}
              </button>
            </div>

            {isAdding && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
                {allGroups.filter(g => !assignedIds.has(g.id)).map(group => (
                  <button
                    type="button"
                    key={group.id}
                    disabled={isUpdating}
                    onClick={() => handleToggleGroup(group.id)}
                    className="flex flex-col items-start p-3.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors text-left cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{group.name}</span>
                      <div className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                        <Plus size={12} />
                      </div>
                    </div>
                    {group.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">{group.description}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Key Summary & Diagnostics */}
        <div className="space-y-5">
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
            <ConfigureCardHeader
              icon={<Fingerprint size={16} />}
              tone="indigo"
              title="Effective access summary"
              description="Combined permissions across all active roles"
            />

            {loadingPerms ? (
              <div className="space-y-2.5">
                {[1,2,3].map(i => (
                  <div key={i} className="h-8 w-full bg-zinc-100 dark:bg-zinc-800 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : effectivePerms ? (
              <div className="space-y-5">
                {Object.entries(effectivePerms.breakdown).map(([category, items]) => {
                  const isGlobalFullAccess = category === '*' && items.includes('*:*');
                  
                  if (isGlobalFullAccess) {
                    return (
                      <div key={category} className="p-3.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <Crown size={14} className="text-amber-500 dark:text-amber-400 shrink-0" />
                          <h4 className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">Full access</h4>
                        </div>
                        <p className="text-xs text-indigo-900/75 dark:text-indigo-300/80 leading-relaxed">
                          This member has full access to all areas of the platform.
                        </p>
                      </div>
                    );
                  }

                  const hasCategoryWildcard = items.some(cap => cap.endsWith(':*'));

                  return (
                    <div key={category} className="space-y-2">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 capitalize flex items-center justify-between">
                        <span>{category}</span>
                        {hasCategoryWildcard ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            Full access
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">{items.length}</span>
                        )}
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map(cap => {
                          const isWildcard = cap.includes(':*');
                          return (
                            <div 
                              key={cap}
                              className={cn(
                                'px-2 py-0.5 rounded-md text-[11px] font-medium border font-mono transition-colors',
                                isWildcard
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'bg-zinc-50 border-zinc-200/80 text-zinc-700 dark:bg-zinc-800/80 dark:border-zinc-700/80 dark:text-zinc-300'
                              )}
                            >
                              {cap}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                
                {Object.keys(effectivePerms.breakdown).length === 0 && (
                  <div className="py-8 text-center bg-zinc-50/50 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 px-4">No special permissions assigned.</p>
                  </div>
                )}

                {fullPolicySummary && (
                  <div className="space-y-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Modules, Workflows &amp; AI
                    </h4>
                    <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Governed Modules</span>
                      <span className="font-mono font-semibold">{Object.keys(fullPolicySummary.modulePolicies || {}).length}</span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                      <span>Workflow Approvals</span>
                      <span className="font-semibold">
                        {fullPolicySummary.workflowPolicies?.canApprove
                          ? fullPolicySummary.workflowPolicies?.maxApprovalAmount != null
                            ? `Up to $${fullPolicySummary.workflowPolicies.maxApprovalAmount.toLocaleString()}`
                            : 'Unlimited'
                          : 'Not Allowed'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                      <span>AI Guardrail Overrides</span>
                      <span className="font-mono font-semibold">{Object.keys(fullPolicySummary.aiPolicies || {}).length}</span>
                    </div>
                  </div>
                )}

                <div className="p-3 bg-zinc-50 dark:bg-zinc-950/60 rounded-lg flex items-start gap-2.5 border border-zinc-200/80 dark:border-zinc-800">
                  <Info className="text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" size={14} />
                  <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    This summary shows combined effective access across all active Roles assigned to this person.
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Could not resolve permissions.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
