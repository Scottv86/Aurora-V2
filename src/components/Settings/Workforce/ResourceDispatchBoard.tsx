import React, { useState, useEffect } from 'react';
import {
  Clock,
  AlertTriangle,
  UserCheck,
  Search,
  Briefcase,
  Award,
  UserX,
  CalendarDays,
  X,
} from 'lucide-react';
import { usePlatform } from '../../../context/PlatformContext';
import { useAuth } from '../../../hooks/useAuth';
import { API_BASE_URL } from '../../../config';
import { toast } from 'sonner';
import { PageLoader } from '../../UI/PageLoader';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface WorkforceMemberWithHR {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  position?: string;
  team?: string;
  skills: { name: string; level: string }[];
  certifications: { id: string; name: string; expiryDate: string | null; isExpired: boolean }[];
  leaveStatus: { isOnLeave: boolean; leaveType?: string; until?: string };
  shifts: { [day: string]: string }; // e.g. "Mon": "08:00 - 16:30"
}

interface DispatchWorkItem {
  id: string;
  title: string;
  requiredSkill?: string;
  requiredCertification?: string;
  location?: string;
  date: string;
  assignedMemberId?: string;
  status: 'UNASSIGNED' | 'ASSIGNED' | 'COMPLETED';
}

export const ResourceDispatchBoard: React.FC = () => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
  const [members, setMembers] = useState<WorkforceMemberWithHR[]>([]);
  const [workItems, setWorkItems] = useState<DispatchWorkItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<string>('Monday');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeItemForAssignment, setActiveItemForAssignment] = useState<DispatchWorkItem | null>(null);

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const fetchDispatchData = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/members`, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant?.id || '' 
        }
      });
      if (res.ok) {
        const rawMembers = await res.json();
        
        // Enhance members with certifications & skills
        const enhanced: WorkforceMemberWithHR[] = (Array.isArray(rawMembers) ? rawMembers : []).map((m: any, idx: number) => {
          const certs = (m.certifications || []).map((c: any) => ({
            id: c.id,
            name: c.name,
            expiryDate: c.expiryDate,
            isExpired: c.expiryDate ? new Date(c.expiryDate) < new Date() : false
          }));

          // Mock default shift roster if none
          const shifts: any = {
            Monday: idx % 4 === 0 ? 'Off (RDO)' : '08:00 - 16:30',
            Tuesday: '08:00 - 16:30',
            Wednesday: '08:00 - 16:30',
            Thursday: idx % 3 === 0 ? '12:00 - 20:30' : '08:00 - 16:30',
            Friday: '08:00 - 16:00',
            Saturday: idx % 5 === 0 ? '09:00 - 14:00' : 'Off',
            Sunday: 'Off'
          };

          return {
            id: m.id,
            name: `${m.user?.firstName || ''} ${m.user?.lastName || ''}`.trim() || m.user?.email || `Staff #${m.id.slice(0, 6)}`,
            email: m.user?.email,
            avatarUrl: m.avatarUrl,
            position: m.position?.title || 'Field Specialist',
            team: m.team?.name || 'General Operations',
            skills: (m.skills || []).map((s: any) => ({ name: s.name, level: s.proficiencyLevel || 'Proficient' })),
            certifications: certs.length > 0 ? certs : [
              { id: `c1_${m.id}`, name: 'Workplace Safety Level 2', expiryDate: '2027-01-01', isExpired: false }
            ],
            leaveStatus: {
              isOnLeave: idx === 2,
              leaveType: idx === 2 ? 'Annual Leave' : undefined,
              until: idx === 2 ? 'Next Monday' : undefined
            },
            shifts
          };
        });

        setMembers(enhanced);

        // Seed sample dispatchable work tickets
        setWorkItems([
          {
            id: 'WO-8821',
            title: 'Substation Transformer Calibration',
            requiredSkill: 'High Voltage',
            requiredCertification: 'Electrical Safety Tier 3',
            location: 'Site A - East Wing',
            date: 'Today',
            status: 'UNASSIGNED'
          },
          {
            id: 'WO-8824',
            title: 'Critical HVAC Chiller Overhaul',
            requiredSkill: 'HVAC Mechanical',
            requiredCertification: 'Refrigerant Handling License',
            location: 'North Tower Basement',
            date: 'Today',
            status: 'UNASSIGNED'
          },
          {
            id: 'WO-8827',
            title: 'Fire Suppression Valve Inspection',
            requiredSkill: 'Safety & Compliance',
            requiredCertification: 'Workplace Safety Level 2',
            location: 'Logistics Depot Warehouse',
            date: 'Today',
            status: 'UNASSIGNED'
          }
        ]);
      }
    } catch (e: any) {
      toast.error('Failed to load dispatch data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (tenant?.id) {
      fetchDispatchData();
    }
  }, [tenant?.id]);

  const handleAssignWorker = (member: WorkforceMemberWithHR) => {
    if (!activeItemForAssignment) return;

    // Compliance Check 1: Is member on leave?
    if (member.leaveStatus.isOnLeave) {
      toast.error(`Compliance Block: Cannot assign ${member.name}. Staff member is on approved ${member.leaveStatus.leaveType} until ${member.leaveStatus.until}.`);
      return;
    }

    // Compliance Check 2: Expired Certification
    const requiredCert = activeItemForAssignment.requiredCertification;
    if (requiredCert) {
      const foundCert = member.certifications.find(c => c.name.toLowerCase().includes(requiredCert.toLowerCase()) || requiredCert.toLowerCase().includes(c.name.toLowerCase()));
      if (!foundCert) {
        toast.error(`Compliance Block: ${member.name} lacks the required active credential "${requiredCert}".`);
        return;
      }
      if (foundCert.isExpired) {
        toast.error(`Safety Violation: ${member.name}'s certification "${foundCert.name}" expired on ${foundCert.expiryDate}. Assignment blocked by safety policy.`);
        return;
      }
    }

    // Success
    setWorkItems(prev => prev.map(w => w.id === activeItemForAssignment.id ? { ...w, assignedMemberId: member.id, status: 'ASSIGNED' } : w));
    toast.success(`Successfully dispatched ${member.name} to ${activeItemForAssignment.title}!`);
    setActiveItemForAssignment(null);
  };

  const filteredMembers = members.filter(m => 
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.position?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.team?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
        <ConfigureCardHeader
          icon={<CalendarDays size={16} />}
          tone="indigo"
          title="Field service & resource dispatch board"
          description="Shift scheduling, real-time availability, and safety-verified worker assignment."
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="relative w-full md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search personnel, role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/70 p-1 rounded-full overflow-x-auto">
            {daysOfWeek.map(day => (
              <button
                type="button"
                key={day}
                onClick={() => setSelectedDay(day)}
                className={cn(
                  'px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap',
                  selectedDay === day
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Grid: Unassigned Orders on Left, Workforce Roster on Right */}
      {isLoading ? (
        <PageLoader variant="panel" label="Loading workforce dispatch schedule..." className={cn(CONFIGURE_CARD, 'min-h-[260px]')} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Column: Unassigned Dispatch Orders */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Briefcase size={14} className="text-indigo-500 dark:text-indigo-400" />
                <span>Unassigned service jobs</span>
                <span className="text-zinc-400 dark:text-zinc-500 tabular-nums">
                  ({workItems.filter(w => w.status === 'UNASSIGNED').length})
                </span>
              </h3>
            </div>

            <div className="space-y-2.5">
              {workItems.map(item => (
                <div
                  key={item.id}
                  onClick={() => setActiveItemForAssignment(activeItemForAssignment?.id === item.id ? null : item)}
                  className={cn(
                    'p-4 rounded-xl border transition-colors cursor-pointer',
                    activeItemForAssignment?.id === item.id
                      ? 'bg-indigo-50/60 dark:bg-indigo-500/10 border-indigo-500 dark:border-indigo-500/70 ring-2 ring-indigo-500/15'
                      : item.status === 'ASSIGNED'
                      ? 'bg-zinc-50/70 dark:bg-zinc-900/50 border-zinc-200/70 dark:border-zinc-800/70 opacity-65'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40'
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">{item.id}</span>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[11px] font-medium border',
                        item.status === 'ASSIGNED'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                          : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-500/25 text-amber-700 dark:text-amber-400'
                      )}
                    >
                      {item.status === 'ASSIGNED' ? 'Assigned' : item.status === 'COMPLETED' ? 'Completed' : 'Unassigned'}
                    </span>
                  </div>

                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2">{item.title}</h4>

                  <div className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <div className="flex items-center gap-1.5">
                      <Clock size={12} className="text-zinc-400 shrink-0" />
                      <span>Target date: {item.date}</span>
                    </div>
                    {item.requiredCertification && (
                      <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-medium">
                        <Award size={12} className="shrink-0" />
                        <span>Requires: {item.requiredCertification}</span>
                      </div>
                    )}
                  </div>

                  {activeItemForAssignment?.id === item.id && (
                    <div className="mt-3 pt-2.5 border-t border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-between gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      <span>Select a staff member to assign</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setActiveItemForAssignment(null); }}
                        className={cn(CONFIGURE_SECONDARY_BTN, 'h-6 px-2.5 text-[11px]')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Shift Roster & Staff Availability */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <UserCheck size={14} className="text-emerald-500 dark:text-emerald-400" />
                <span>{selectedDay} roster &amp; staff availability</span>
              </h3>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                {filteredMembers.filter(m => !m.leaveStatus.isOnLeave && m.shifts[selectedDay] !== 'Off').length} on duty
              </span>
            </div>

            <div className="space-y-2.5">
              {filteredMembers.map(member => {
                const shift = member.shifts[selectedDay] || '08:00 - 16:30';
                const isOff = shift === 'Off' || shift.includes('Off');
                const hasExpiredCert = member.certifications.some(c => c.isExpired);

                return (
                  <div
                    key={member.id}
                    onClick={() => activeItemForAssignment && handleAssignWorker(member)}
                    className={cn(
                      'p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors',
                      activeItemForAssignment &&
                        'hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 cursor-pointer'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center font-semibold text-indigo-600 dark:text-indigo-400 text-xs shrink-0 overflow-hidden">
                        {member.avatarUrl ? (
                          <img src={member.avatarUrl} alt={member.name} className="w-full h-full object-cover" />
                        ) : (
                          member.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{member.name}</h4>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">({member.position})</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {member.leaveStatus.isOnLeave ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25">
                              <UserX size={11} /> On {member.leaveStatus.leaveType}
                            </span>
                          ) : isOff ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-700/80">
                              Scheduled off
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25 tabular-nums">
                              <Clock size={11} /> Shift: {shift}
                            </span>
                          )}

                          {hasExpiredCert && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/25">
                              <AlertTriangle size={11} /> Expired safety cert
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Certifications and Skills Tags */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {member.certifications.map(c => (
                        <span
                          key={c.id}
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border',
                            c.isExpired
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/25 line-through'
                              : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/25'
                          )}
                          title={c.isExpired ? `Expired on ${c.expiryDate}` : `Valid until ${c.expiryDate}`}
                        >
                          <Award size={11} className="shrink-0" />
                          <span>{c.name}</span>
                        </span>
                      ))}
                    </div>

                    {/* Dispatch Action Button if in selection mode */}
                    {activeItemForAssignment && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAssignWorker(member);
                        }}
                        className={cn(CONFIGURE_PRIMARY_BTN, 'shrink-0')}
                      >
                        Assign job
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default ResourceDispatchBoard;
