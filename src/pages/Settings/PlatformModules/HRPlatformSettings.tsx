import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Lock,
  Send,
  LayoutDashboard,
  GraduationCap,
  TrendingUp,
  ShieldAlert,
  MessageSquareWarning
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';
import {
  SettingsSubNavLayout,
  SettingsSubNavItem,
} from '../../../components/Settings/SettingsSubNavLayout';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../../components/UI/AuroraModal';
import { toast } from 'sonner';

type AdminTab = 'overview' | 'training' | 'performance' | 'safety' | 'complaints';

export const HRPlatformSettings: React.FC = () => {
  const { session } = useAuth();
  const { tenant } = usePlatform();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Course creation modal
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCategory, setCourseCategory] = useState('COMPLIANCE');
  const [courseProvider, setCourseProvider] = useState('People & Culture');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseDuration, setCourseDuration] = useState('30');
  const [courseMandatory, setCourseMandatory] = useState(true);
  const [courseRecurrence, setCourseRecurrence] = useState('12');
  const [assignToAll, setAssignToAll] = useState(true);

  // Launch review cycle modal
  const [showCycleModal, setShowCycleModal] = useState(false);
  const [cycleName, setCycleName] = useState(`FY${new Date().getFullYear()} Annual Review`);
  const [cycleType, setCycleType] = useState('Annual');
  const [cycleDue, setCycleDue] = useState('');

  // Manager assessment modal
  const [assessingReview, setAssessingReview] = useState<any>(null);
  const [mgrAssessment, setMgrAssessment] = useState('');
  const [mgrRating, setMgrRating] = useState(4);

  // Safety update modal
  const [editingIncident, setEditingIncident] = useState<any>(null);
  const [incStatus, setIncStatus] = useState('Investigating');
  const [incOfficer, setIncOfficer] = useState('');
  const [incActions, setIncActions] = useState('');

  // Complaint case management
  const [selectedComplaint, setSelectedComplaint] = useState<any>(null);
  const [compStatus, setCompStatus] = useState('Investigating');
  const [compOfficer, setCompOfficer] = useState('');
  const [compResolution, setCompResolution] = useState('');
  const [officerReply, setOfficerReply] = useState('');

  const getHeaders = useCallback(() => {
    const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
    const tenantId = tenant?.id || localStorage.getItem('aurora_tenant_id') || 'default-tenant';
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-tenant-id': tenantId
    };
  }, [session, tenant]);

  const fetchDashboard = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/hr/admin/dashboard`, { headers: getHeaders() });
      if (res.ok) {
        const json = await res.json();
        setDashboard(json);
      }
    } catch (err) {
      console.warn('[HRPlatformSettings] Load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseTitle.trim()) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/admin/courses`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        title: courseTitle.trim(),
        category: courseCategory,
        provider: courseProvider,
        description: courseDesc,
        durationMinutes: parseInt(courseDuration, 10) || 30,
        isMandatory: courseMandatory,
        recurrenceMonths: courseRecurrence ? parseInt(courseRecurrence, 10) : null,
        assignToAll
      })
    });
    if (res.ok) {
      toast.success(assignToAll ? 'Course created and assigned to active staff' : 'Course added to catalog');
      setShowCourseModal(false);
      setCourseTitle('');
      setCourseDesc('');
      fetchDashboard();
    } else {
      toast.error('Failed to create course');
    }
  };

  const handleLaunchCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleName.trim()) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/admin/reviews`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        cycleName: cycleName.trim(),
        reviewType: cycleType,
        dueDate: cycleDue || undefined
      })
    });
    if (res.ok) {
      const json = await res.json();
      toast.success(`Launched review cycle for ${json.count} team member(s)`);
      setShowCycleModal(false);
      fetchDashboard();
    } else {
      toast.error('Failed to launch review cycle');
    }
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessingReview) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/admin/reviews/${assessingReview.id}/assess`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        managerAssessment: mgrAssessment,
        managerRating: mgrRating,
        status: 'Completed'
      })
    });
    if (res.ok) {
      toast.success('Manager assessment recorded');
      setAssessingReview(null);
      setMgrAssessment('');
      fetchDashboard();
    } else {
      toast.error('Failed to save assessment');
    }
  };

  const handleUpdateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIncident) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/admin/safety/${editingIncident.id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        status: incStatus,
        assignedOfficer: incOfficer,
        correctiveActions: incActions
      })
    });
    if (res.ok) {
      toast.success('Safety incident updated');
      setEditingIncident(null);
      fetchDashboard();
    } else {
      toast.error('Failed to update incident');
    }
  };

  const handleUpdateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/admin/complaints/${selectedComplaint.id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        status: compStatus,
        assignedOfficer: compOfficer,
        resolutionNotes: compResolution
      })
    });
    if (res.ok) {
      toast.success('Case updated');
      setSelectedComplaint(null);
      fetchDashboard();
    } else {
      toast.error('Failed to update case');
    }
  };

  const handleSendOfficerReply = async () => {
    if (!selectedComplaint || !officerReply.trim()) return;
    const res = await fetch(`${API_BASE_URL}/api/hr/complaints/${selectedComplaint.id}/messages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ body: officerReply.trim(), senderRole: 'OFFICER' })
    });
    if (res.ok) {
      toast.success('Confidential reply sent');
      setOfficerReply('');
      fetchDashboard();
      const updatedMsg = await res.json();
      setSelectedComplaint((prev: any) => prev ? { ...prev, messages: [...(prev.messages || []), updatedMsg] } : prev);
    }
  };

  const cardClass = 'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';
  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';
  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const metrics = dashboard?.metrics || {
    activeMembers: 0,
    trainingComplianceRate: 100,
    openSafetyIncidents: 0,
    openComplaints: 0,
    activeReviews: 0
  };

  const memberName = (m: any) => {
    if (!m) return 'Unknown';
    return m.firstName && m.familyName ? `${m.firstName} ${m.familyName}` : (m.firstName || m.workEmail || 'Member');
  };

  const navItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'training', label: 'Training', icon: GraduationCap, badge: dashboard?.courses?.length || undefined },
    { id: 'performance', label: 'Performance', icon: TrendingUp, badge: metrics.activeReviews || undefined },
    { id: 'safety', label: 'Safety', icon: ShieldAlert, badge: metrics.openSafetyIncidents || undefined },
    { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning, badge: metrics.openComplaints || undefined },
  ];

  const headerActions = (
    <div className="flex items-center gap-2">
      {(activeTab === 'overview' || activeTab === 'training') && (
        <button type="button" onClick={() => setShowCourseModal(true)} className={primaryBtnClass}>
          <Plus size={14} />
          New course
        </button>
      )}
      {activeTab === 'performance' && (
        <button type="button" onClick={() => setShowCycleModal(true)} className={primaryBtnClass}>
          <Plus size={14} />
          Launch review cycle
        </button>
      )}
    </div>
  );

  return (
    <>
      <SettingsSubNavLayout
        title="People & HR"
        description="Manage training compliance, performance cycles, WHS safety incidents, and confidential ethics cases."
        sectionTitle="HR Operations"
        items={navItems}
        activeId={activeTab}
        onTabChange={(id) => setActiveTab(id as AdminTab)}
        actions={headerActions}
      >
        {isLoading ? (
          <div className="py-12 text-center text-xs text-zinc-500 animate-pulse">Loading People &amp; HR...</div>
        ) : (
          <div className="max-w-5xl space-y-6">
            {/* TAB: OVERVIEW */}
            {activeTab === 'overview' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('training')}
                    className={`${cardClass} p-5 text-left hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors space-y-1`}
                  >
                    <span className="text-xs text-zinc-500">Training compliance</span>
                    <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{metrics.trainingComplianceRate}%</div>
                    <p className="text-[11px] text-zinc-400">{metrics.activeMembers} active staff</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('performance')}
                    className={`${cardClass} p-5 text-left hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors space-y-1`}
                  >
                    <span className="text-xs text-zinc-500">Active reviews</span>
                    <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{metrics.activeReviews}</div>
                    <p className="text-[11px] text-zinc-400">Open assessments</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('safety')}
                    className={`${cardClass} p-5 text-left hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors space-y-1`}
                  >
                    <span className="text-xs text-zinc-500">Open WHS incidents</span>
                    <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{metrics.openSafetyIncidents}</div>
                    <p className="text-[11px] text-zinc-400">Safety &amp; hazard register</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('complaints')}
                    className={`${cardClass} p-5 text-left hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors space-y-1`}
                  >
                    <span className="text-xs text-zinc-500">Confidential cases</span>
                    <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{metrics.openComplaints}</div>
                    <p className="text-[11px] text-zinc-400 flex items-center gap-1"><Lock size={10} /> Restricted access</p>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className={`${cardClass} overflow-hidden`}>
                    <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Recent safety reports</h4>
                      <button type="button" onClick={() => setActiveTab('safety')} className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">View all</button>
                    </div>
                    {(dashboard?.incidents || []).length > 0 ? (
                      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {dashboard.incidents.slice(0, 4).map((inc: any) => (
                          <div key={inc.id} className="px-5 py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{inc.title}</div>
                              <div className="text-[11px] text-zinc-500">{inc.kind} · {inc.severity} · {new Date(inc.occurredAt).toLocaleDateString()}</div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                              <span className={`w-1.5 h-1.5 rounded-full ${inc.status === 'Closed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                              {inc.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-5 py-8 text-center text-xs text-zinc-500">No safety incidents reported.</div>
                    )}
                  </div>

                  <div className={`${cardClass} overflow-hidden`}>
                    <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Recent confidential cases</h4>
                      <button type="button" onClick={() => setActiveTab('complaints')} className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">View all</button>
                    </div>
                    {(dashboard?.complaints || []).length > 0 ? (
                      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {dashboard.complaints.slice(0, 4).map((c: any) => (
                          <div key={c.id} className="px-5 py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                <span className="font-mono text-zinc-400 mr-1.5">{c.caseCode}</span>
                                {c.subject}
                              </div>
                              <div className="text-[11px] text-zinc-500">{c.category} · {c.isAnonymous ? 'Anonymous' : memberName(c.member)}</div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                              <span className={`w-1.5 h-1.5 rounded-full ${c.status === 'Resolved' || c.status === 'Closed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                              {c.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-5 py-8 text-center text-xs text-zinc-500">No confidential cases lodged.</div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* TAB: TRAINING */}
            {activeTab === 'training' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className={`xl:col-span-5 ${cardClass} overflow-hidden`}>
                  <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Course catalog ({dashboard?.courses?.length || 0})
                    </h4>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {(dashboard?.courses || []).map((c: any) => (
                      <div key={c.id} className="px-5 py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">{c.title}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            {c.isMandatory ? 'Mandatory' : 'Optional'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500">{c.category} · {c.durationMinutes}m{c.recurrenceMonths ? ` · Every ${c.recurrenceMonths}m` : ''}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`xl:col-span-7 ${cardClass} overflow-hidden`}>
                  <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Staff compliance tracker ({dashboard?.assignments?.length || 0})
                    </h4>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {(dashboard?.assignments || []).map((a: any) => (
                      <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{a.title}</div>
                          <div className="text-[11px] text-zinc-500">
                            {memberName(a.member)} {a.dueDate ? `· Due ${new Date(a.dueDate).toLocaleDateString()}` : ''}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                          <span className={`w-1.5 h-1.5 rounded-full ${a.status === 'Completed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: PERFORMANCE */}
            {activeTab === 'performance' && (
              <div className={`${cardClass} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Performance reviews ({dashboard?.reviews?.length || 0})
                  </h4>
                </div>
                {(dashboard?.reviews || []).length > 0 ? (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {dashboard.reviews.map((r: any) => (
                      <div key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{memberName(r.member)}</span>
                            <span className="text-xs text-zinc-500">· {r.cycleName}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              {r.reviewType}
                            </span>
                          </div>
                          {r.selfAssessment && <p className="text-[11px] text-zinc-500 line-clamp-1">Self: {r.selfAssessment}</p>}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                            <span className={`w-1.5 h-1.5 rounded-full ${r.status === 'Completed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            {r.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAssessingReview(r);
                              setMgrAssessment(r.managerAssessment || '');
                              setMgrRating(r.managerRating || 4);
                            }}
                            className="px-3 py-1 rounded-full text-[11px] font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            {r.managerAssessment ? 'Edit assessment' : 'Assess'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-10 text-center text-xs text-zinc-500">No performance reviews yet.</div>
                )}
              </div>
            )}

            {/* TAB: SAFETY */}
            {activeTab === 'safety' && (
              <div className={`${cardClass} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    WHS incident &amp; hazard register ({dashboard?.incidents?.length || 0})
                  </h4>
                </div>
                {(dashboard?.incidents || []).length > 0 ? (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {dashboard.incidents.map((inc: any) => (
                      <div key={inc.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{inc.title}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              {inc.kind} · {inc.severity}
                            </span>
                            {inc.isNotifiable && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 font-medium">
                                Notifiable
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500">{inc.description}</p>
                          <p className="text-[11px] text-zinc-400">
                            Reported by {memberName(inc.member)} · {new Date(inc.occurredAt).toLocaleDateString()} {inc.location ? `· ${inc.location}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                            <span className={`w-1.5 h-1.5 rounded-full ${inc.status === 'Closed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            {inc.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIncident(inc);
                              setIncStatus(inc.status);
                              setIncOfficer(inc.assignedOfficer || '');
                              setIncActions(inc.correctiveActions || '');
                            }}
                            className="px-3 py-1 rounded-full text-[11px] font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-10 text-center text-xs text-zinc-500">No safety incidents reported.</div>
                )}
              </div>
            )}

            {/* TAB: COMPLAINTS */}
            {activeTab === 'complaints' && (
              <div className={`${cardClass} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Confidential grievances &amp; whistleblower cases ({dashboard?.complaints?.length || 0})
                  </h4>
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <Lock size={11} /> Anonymous identities are never stored
                  </span>
                </div>
                {(dashboard?.complaints || []).length > 0 ? (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {dashboard.complaints.map((c: any) => (
                      <div key={c.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-mono font-semibold text-zinc-500">{c.caseCode}</span>
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{c.subject}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              {c.category}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              {c.isAnonymous ? 'Anonymous' : memberName(c.member)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500">{c.description}</p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                            <span className={`w-1.5 h-1.5 rounded-full ${c.status === 'Resolved' || c.status === 'Closed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            {c.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedComplaint(c);
                              setCompStatus(c.status);
                              setCompOfficer(c.assignedOfficer || '');
                              setCompResolution(c.resolutionNotes || '');
                            }}
                            className="px-3 py-1 rounded-full text-[11px] font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Open case
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-10 text-center text-xs text-zinc-500">No confidential cases lodged.</div>
                )}
              </div>
            )}
          </div>
        )}
      </SettingsSubNavLayout>

      {/* Create Course Modal */}
      <AuroraModal
        isOpen={showCourseModal}
        onClose={() => setShowCourseModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Create training course"
          subtitle="Add an induction, compliance module, or workplace education program."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowCourseModal(false)}
        />
        <form onSubmit={handleCreateCourse} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Course title</label>
              <input type="text" required value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} className={inputClass} placeholder="e.g. Annual Cyber Security Refresher" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Category</label>
                <select value={courseCategory} onChange={(e) => setCourseCategory(e.target.value)} className={inputClass}>
                  <option value="INDUCTION">Induction</option>
                  <option value="COMPLIANCE">Compliance</option>
                  <option value="WORKPLACE">Workplace Program</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Provider</label>
                <input type="text" value={courseProvider} onChange={(e) => setCourseProvider(e.target.value)} className={inputClass} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Duration (minutes)</label>
                <input type="number" value={courseDuration} onChange={(e) => setCourseDuration(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Recurrence (months)</label>
                <input type="number" value={courseRecurrence} onChange={(e) => setCourseRecurrence(e.target.value)} placeholder="12" className={inputClass} />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Description</label>
              <textarea rows={2} value={courseDesc} onChange={(e) => setCourseDesc(e.target.value)} className={inputClass} />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={courseMandatory} onChange={(e) => setCourseMandatory(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
                Mandatory compliance module
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={assignToAll} onChange={(e) => setAssignToAll(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
                Assign immediately to all active staff (due in 30 days)
              </label>
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button type="button" onClick={() => setShowCourseModal(false)} className="px-4 py-2 rounded-full text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
            <button type="submit" className={primaryBtnClass}>Create course</button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Launch Review Cycle Modal */}
      <AuroraModal
        isOpen={showCycleModal}
        onClose={() => setShowCycleModal(false)}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Launch performance review cycle"
          subtitle="Creates a self-assessment task for all active staff."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowCycleModal(false)}
        />
        <form onSubmit={handleLaunchCycle} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Cycle name</label>
              <input type="text" required value={cycleName} onChange={(e) => setCycleName(e.target.value)} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Type</label>
                <select value={cycleType} onChange={(e) => setCycleType(e.target.value)} className={inputClass}>
                  <option value="Annual">Annual</option>
                  <option value="Mid-Year">Mid-Year</option>
                  <option value="Probation">Probation</option>
                  <option value="Check-In">Check-In</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Due date</label>
                <input type="date" value={cycleDue} onChange={(e) => setCycleDue(e.target.value)} className={inputClass} />
              </div>
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button type="button" onClick={() => setShowCycleModal(false)} className="px-4 py-2 rounded-full text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
            <button type="submit" className={primaryBtnClass}>Launch cycle</button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Manager Assessment Modal */}
      <AuroraModal
        isOpen={Boolean(assessingReview)}
        onClose={() => setAssessingReview(null)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Manager assessment"
          subtitle={assessingReview ? `${memberName(assessingReview.member)} · ${assessingReview.cycleName}` : ''}
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setAssessingReview(null)}
        />
        <form onSubmit={handleSaveAssessment} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-4">
            {assessingReview?.selfAssessment && (
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
                <div className="text-[11px] font-semibold text-zinc-500 mb-1">Employee self-assessment ({assessingReview.selfRating || '—'}/5)</div>
                {assessingReview.selfAssessment}
              </div>
            )}
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Manager rating</label>
              <select value={mgrRating} onChange={(e) => setMgrRating(parseInt(e.target.value, 10))} className={inputClass}>
                <option value={5}>5 — Exceptional</option>
                <option value={4}>4 — Exceeds expectations</option>
                <option value={3}>3 — Meets expectations</option>
                <option value={2}>2 — Developing</option>
                <option value={1}>1 — Needs improvement</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Evaluation &amp; feedback</label>
              <textarea rows={4} required value={mgrAssessment} onChange={(e) => setMgrAssessment(e.target.value)} className={inputClass} />
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button type="button" onClick={() => setAssessingReview(null)} className="px-4 py-2 rounded-full text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
            <button type="submit" className={primaryBtnClass}>Save &amp; complete</button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Safety Incident Management Modal */}
      <AuroraModal
        isOpen={Boolean(editingIncident)}
        onClose={() => setEditingIncident(null)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Manage safety report"
          subtitle={editingIncident?.title}
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setEditingIncident(null)}
        />
        <form onSubmit={handleUpdateIncident} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Status</label>
                <select value={incStatus} onChange={(e) => setIncStatus(e.target.value)} className={inputClass}>
                  <option value="Reported">Reported</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Actioned">Actioned</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Assigned WHS Officer</label>
                <input type="text" value={incOfficer} onChange={(e) => setIncOfficer(e.target.value)} placeholder="Officer name" className={inputClass} />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Corrective actions</label>
              <textarea rows={3} value={incActions} onChange={(e) => setIncActions(e.target.value)} placeholder="Document root cause and corrective measures..." className={inputClass} />
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button type="button" onClick={() => setEditingIncident(null)} className="px-4 py-2 rounded-full text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Cancel</button>
            <button type="submit" className={primaryBtnClass}>Update report</button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Confidential Complaint Case Modal */}
      <AuroraModal
        isOpen={Boolean(selectedComplaint)}
        onClose={() => setSelectedComplaint(null)}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title={selectedComplaint ? `${selectedComplaint.caseCode} · ${selectedComplaint.subject}` : 'Case'}
          subtitle={selectedComplaint?.isAnonymous ? 'Anonymous Reporter (identity withheld)' : `Reporter: ${memberName(selectedComplaint?.member)}`}
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setSelectedComplaint(null)}
        />
        <form onSubmit={handleUpdateComplaint} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <p className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800">
              {selectedComplaint?.description}
            </p>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Case status</label>
                <select value={compStatus} onChange={(e) => setCompStatus(e.target.value)} className={inputClass}>
                  <option value="Received">Received</option>
                  <option value="Triaged">Triaged</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Case officer</label>
                <input type="text" value={compOfficer} onChange={(e) => setCompOfficer(e.target.value)} placeholder="Ethics / HR Officer" className={inputClass} />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">Resolution / outcome notes</label>
              <textarea rows={2} value={compResolution} onChange={(e) => setCompResolution(e.target.value)} className={inputClass} />
            </div>

            {/* Confidential Two-Way Messaging */}
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Confidential messages
              </div>
              {(selectedComplaint?.messages || []).map((m: any) => (
                <div key={m.id} className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs">
                  <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                    <span className="font-medium text-zinc-600 dark:text-zinc-300">{m.senderLabel}</span>
                    <span>{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-zinc-700 dark:text-zinc-200">{m.body}</p>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={officerReply}
                  onChange={(e) => setOfficerReply(e.target.value)}
                  placeholder="Send confidential message to reporter..."
                  className={inputClass}
                />
                <button type="button" onClick={handleSendOfficerReply} disabled={!officerReply.trim()} className={primaryBtnClass}>
                  <Send size={13} />
                  Reply
                </button>
              </div>
            </div>
          </div>
          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button type="button" onClick={() => setSelectedComplaint(null)} className="px-4 py-2 rounded-full text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Close</button>
            <button type="submit" className={primaryBtnClass}>Save case</button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </>
  );
};
