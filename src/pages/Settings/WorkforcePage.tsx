import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import { PeopleCenter } from '../../components/Settings/Workforce/PeopleCenter';
import { TeamHub } from '../../components/Settings/Workforce/TeamHub';
import { OrgDesign } from '../../components/Settings/Workforce/OrgDesign';
import { OrgVisualizer } from '../../components/Settings/Workforce/OrgVisualizer';
import { SecurityGroups } from '../../components/Settings/Workforce/SecurityGroups';
import { ActivityLog } from '../../components/Settings/Workforce/ActivityLog';
import { OnboardingWizard } from '../../components/Settings/Workforce/OnboardingWizard';
import { CreateTeamModal } from '../../components/Settings/Workforce/CreateTeamModal';
import { ResourceDispatchBoard } from '../../components/Settings/Workforce/ResourceDispatchBoard';
import { LayoutGrid, Users, ShieldCheck, Filter, Plus, Network, Shield, Activity, Bot, Sparkles, CalendarDays } from 'lucide-react';
import { useCapabilities } from '../../hooks/useCapabilities';
import { LicenseGate, LicenseRestrictedPlaceholder } from '../../components/Auth/LicenseGate';
import { AgentBuilderStudio } from '../../components/Builders/AgentBuilder/AgentBuilderStudio';
import { CONFIGURE_PRIMARY_BTN, CONFIGURE_SECONDARY_BTN } from '../../components/Settings/ConfigurePrimitives';
import { cn } from '../../lib/utils';

export const WorkforcePage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const validTabs = ['people', 'agents', 'teams', 'positions', 'dispatch', 'groups', 'visualizer', 'audit'];
  const [activeTab, setActiveTab] = useState(tabParam && validTabs.includes(tabParam) ? tabParam : 'people');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && validTabs.includes(tab)) {
      setActiveTab(tab);
    } else if (!tab) {
      setActiveTab('people');
    }
  }, [searchParams]);
  
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [onboardingType, setOnboardingType] = useState<'human' | 'agent' | undefined>(undefined);
  const [isAgentStudioOpen, setIsAgentStudioOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isPositionModalOpen, setIsPositionModalOpen] = useState(false);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const { hasCapability } = useCapabilities();
  
  const subNavItems: SettingsSubNavItem[] = [
    { id: 'people', label: 'People', icon: Users, description: 'Workspace members' },
    { id: 'agents', label: 'Digital Coworkers', icon: Bot, description: 'AI agents' },
    { id: 'teams', label: 'Teams & Squads', icon: Network, description: 'Organizational units' },
    { id: 'positions', label: 'Positions & Roles', icon: Shield, description: 'Job title hierarchy' },
    { id: 'dispatch', label: 'Resource Dispatch', icon: CalendarDays, description: 'Shift scheduling & certified worker dispatch' },
    ...(hasCapability('view:settings') ? [{ id: 'groups', label: 'Security Groups', icon: ShieldCheck, description: 'Access permissions' }] : []),
    { id: 'visualizer', label: 'Org Visualizer', icon: LayoutGrid, description: 'Interactive org tree' },
    ...(hasCapability('view:audit_logs') ? [{ id: 'audit', label: 'Activity Log', icon: Activity, description: 'Audit trail' }] : [])
  ];

  const getFilterOptions = () => {
    switch (activeTab) {
      case 'people':
      case 'agents':
        return [
          { id: 'all', label: 'All' },
          { id: 'status:Active', label: 'Active Only' },
          { id: 'status:Pending', label: 'Open Slots' }
        ];
      case 'positions':
        return [
          { id: 'all', label: 'All Positions' },
          { id: 'filled', label: 'Filled Positions' },
          { id: 'open', label: 'Open Slots' }
        ];
      case 'audit':
        return [
          { id: 'all', label: 'All Events' },
          { id: 'action:MEMBER', label: 'Personnel Events' },
          { id: 'action:TEAM', label: 'Structure Events' }
        ];
      default:
        return [{ id: 'all', label: 'No Filters Available' }];
    }
  };

  const getPrimaryAction = () => {
    switch (activeTab) {
      case 'people':
        return { label: 'Add Person', icon: Plus, onClick: () => { setOnboardingType('human'); setIsOnboardingOpen(true); } };
      case 'agents':
        return { label: 'Add Agent', icon: Plus, onClick: () => { setOnboardingType('agent'); setIsOnboardingOpen(true); } };
      case 'teams':
        return { label: 'Create Team', icon: Plus, onClick: () => setIsTeamModalOpen(true) };
      case 'positions':
        return { label: 'Create Position', icon: Plus, onClick: () => setIsPositionModalOpen(true) };
      case 'groups':
        return { label: 'Create Group', icon: Shield, onClick: () => setIsGroupModalOpen(true) };
      case 'audit':
        return { label: 'Refresh Activity', icon: Activity, onClick: () => setRefreshTrigger(t => t + 1) };
      default:
        return null;
    }
  };

  const action = getPrimaryAction();
  const filterOptions = getFilterOptions();

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <SettingsSubNavLayout
        title="Workforce Management"
        description="Organize workspace members, teams, positions, and control access permissions."
        icon={Users}
        items={subNavItems}
        activeId={activeTab}
        fullBleed={activeTab === 'visualizer'}
        onTabChange={(id) => { 
          setActiveTab(id); 
          setActiveFilter('all'); 
          setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            if (id === 'people') {
              next.delete('tab');
            } else {
              next.set('tab', id);
            }
            return next;
          });
        }}
        actions={
          <div className="flex items-center gap-2">
            {activeTab !== 'visualizer' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
                className={cn(
                  CONFIGURE_SECONDARY_BTN,
                  activeFilter !== 'all' &&
                    'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20'
                )}
              >
                <Filter size={13} />
                <span>
                  {activeFilter === 'all'
                    ? 'Filter'
                    : filterOptions.find(o => o.id === activeFilter)?.label || 'Filtered'}
                </span>
              </button>

              {isFilterMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsFilterMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 shadow-sm animate-in fade-in zoom-in-95 duration-150">
                    <div className="mb-1 px-2.5 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                      Filter by status &amp; type
                    </div>
                    {filterOptions.map(option => (
                      <button
                        type="button"
                        key={option.id}
                        onClick={() => {
                          setActiveFilter(option.id);
                          setIsFilterMenuOpen(false);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          activeFilter === option.id
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/80'
                        )}
                      >
                        <span>{option.label}</span>
                        {activeFilter === option.id && (
                          <div className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            )}

            {activeTab === 'agents' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={CONFIGURE_SECONDARY_BTN}
                  onClick={() => { setOnboardingType('agent'); setIsOnboardingOpen(true); }}
                >
                  <Plus size={14} /> Quick Provision
                </button>
                <button
                  type="button"
                  className={CONFIGURE_PRIMARY_BTN}
                  onClick={() => setIsAgentStudioOpen(true)}
                >
                  <Sparkles size={14} /> Agent Studio
                </button>
              </div>
            ) : action && (
              <button
                type="button"
                className={CONFIGURE_PRIMARY_BTN}
                onClick={action.onClick}
              >
                <action.icon size={14} /> {action.label}
              </button>
            )}
          </div>
        }
      >
        <div className={cn("w-full", activeTab === 'visualizer' && "h-full flex-1 flex flex-col min-h-0")}>
          {activeTab === 'people' && (
            <PeopleCenter 
              mode="people"
              searchQuery={searchQuery} 
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter} 
              onFilterChange={setActiveFilter}
              onPrimaryAction={() => {
                setOnboardingType('human');
                setIsOnboardingOpen(true);
              }}
            />
          )}
          {activeTab === 'agents' && (
            <PeopleCenter 
              mode="agents"
              searchQuery={searchQuery} 
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter} 
              onFilterChange={setActiveFilter}
              onPrimaryAction={() => {
                setOnboardingType('agent');
                setIsOnboardingOpen(true);
              }}
            />
          )}
          {activeTab === 'teams' && (
            <TeamHub 
              onCreateTeam={() => setIsTeamModalOpen(true)} 
              searchQuery={searchQuery} 
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter}
            />
          )}
          {activeTab === 'positions' && (
            <OrgDesign 
              isModalOpen={isPositionModalOpen} 
              onCloseModal={() => setIsPositionModalOpen(false)} 
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter}
              onAddPosition={() => setIsPositionModalOpen(true)}
            />
          )}
          {activeTab === 'dispatch' && <ResourceDispatchBoard />}
          {activeTab === 'groups' && (
            <SecurityGroups 
              isModalOpen={isGroupModalOpen} 
              onCloseModal={() => setIsGroupModalOpen(false)} 
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter}
              onAddGroup={() => setIsGroupModalOpen(true)}
            />
          )}
          {activeTab === 'visualizer' && <OrgVisualizer />}
          {activeTab === 'audit' && (
            <ActivityLog 
              refreshTrigger={refreshTrigger} 
              searchQuery={searchQuery} 
              onSearchChange={setSearchQuery}
              activeFilter={activeFilter}
            />
          )}
        </div>
        
        <OnboardingWizard 
          isOpen={isOnboardingOpen}
          onClose={() => setIsOnboardingOpen(false)}
          defaultType={onboardingType}
        />
        
        <CreateTeamModal 
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
        />

        {isAgentStudioOpen && (
          <AgentBuilderStudio 
            onClose={() => setIsAgentStudioOpen(false)}
            onDeploySuccess={() => {
              setIsAgentStudioOpen(false);
              setRefreshTrigger(t => t + 1);
            }}
          />
        )}
      </SettingsSubNavLayout>
    </LicenseGate>
  );
};
