import React, { useState, useEffect } from 'react';
import { 
  User as UserIcon, 
  ShieldCheck, 
  Sliders, 
  Bell, 
  KeyRound, 
  Building2, 
  Copy, 
  Plus, 
  Trash2, 
  Moon, 
  Sun, 
  Globe, 
  Clock, 
  Lock, 
  Eye, 
  EyeOff, 
  RefreshCw,
  Shield,
  Laptop,
  CheckCircle2,
  Camera,
  Award,
  Zap,
  Check,
  BadgeCheck,
  MapPin,
  Plane,
  DollarSign,
  FileText,
  Sparkles,
  GraduationCap,
  TrendingUp,
  ShieldAlert,
  MessageSquareWarning
} from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
} from '../UI/AuroraModal';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { useTheme } from '../../hooks/useTheme';
import { API_BASE_URL } from '../../config';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';
import { useEmployeeHR } from './EmployeeHub/useEmployeeHR';
import { HROverviewTab } from './EmployeeHub/HROverviewTab';
import { LeaveTab } from './EmployeeHub/LeaveTab';
import { TimesheetTab } from './EmployeeHub/TimesheetTab';
import { WorkArrangementsTab } from './EmployeeHub/WorkArrangementsTab';
import { RemunerationTab } from './EmployeeHub/RemunerationTab';
import { RequestsTab } from './EmployeeHub/RequestsTab';
import { SkillsCertificationsTab } from './EmployeeHub/SkillsCertificationsTab';
import { TrainingTab } from './EmployeeHub/TrainingTab';
import { PerformanceTab } from './EmployeeHub/PerformanceTab';
import { SafetyTab } from './EmployeeHub/SafetyTab';
import { ComplaintsTab } from './EmployeeHub/ComplaintsTab';
import { useHRModules } from './EmployeeHub/useHRModules';

export type TabType = 
  | 'hr-overview'
  | 'hr-leave'
  | 'hr-timesheet'
  | 'hr-arrangements'
  | 'hr-pay'
  | 'hr-requests'
  | 'hr-credentials'
  | 'hr-training'
  | 'hr-performance'
  | 'hr-safety'
  | 'hr-complaints'
  | 'profile'
  | 'security'
  | 'preferences'
  | 'notifications'
  | 'developer'
  | 'workspaces'
  | 'licence';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: TabType;
}

interface PersonalToken {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsed: string;
  expiresIn: string;
}

export const AccountModal: React.FC<AccountModalProps> = ({ isOpen, onClose, initialTab }) => {
  const { user: authUser, isSuperAdmin, tenantIds, currentRoleId } = useAuth();
  const { user: platformUser, refetchContext } = usePlatform();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'hr-overview');

  // Workforce & HR Hub state & operations
  const {
    data: hrData,
    submitLeave,
    withdrawLeave,
    saveTimesheet,
    submitTimesheet,
    recallTimesheet,
    updateWorkArrangements,
    lodgeRequest,
    withdrawRequest,
    addCertification,
    deleteCertification,
    addSkill,
    deleteSkill,
    updatePersonalDetails
  } = useEmployeeHR();

  const {
    overview: hrModules,
    enrollTraining,
    completeTraining,
    createGoal,
    updateGoal,
    deleteGoal,
    createReview,
    submitSelfAssessment,
    signOffReview,
    reportSafetyIncident,
    submitErgonomicAssessment,
    lodgeComplaint,
    lookupComplaintByCode,
    sendComplaintMessage
  } = useHRModules();

  // User Name & Avatar resolution
  const platformName = (platformUser?.firstName && platformUser?.lastName)
    ? `${platformUser.firstName} ${platformUser.lastName}`
    : (platformUser?.firstName || platformUser?.lastName);

  const resolvedName = platformName 
    || authUser?.user_metadata?.full_name 
    || authUser?.user_metadata?.display_name 
    || authUser?.user_metadata?.name 
    || authUser?.email?.split('@')[0] 
    || 'Aurora User';

  const resolvedAvatarUrl = platformUser?.avatarUrl 
    || authUser?.user_metadata?.avatar_url 
    || authUser?.user_metadata?.avatar 
    || authUser?.user_metadata?.picture 
    || '';

  const activeLicence = platformUser?.licenceType || 'Developer';

  // Profile form state
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [bio, setBio] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image file size must be under 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setAvatarUrl(result);
        setImgError(false);
        toast.success('Image loaded! Click "Save Profile" to apply.');
      }
    };
    reader.readAsDataURL(file);
  };

  // Security / Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [is2FAEnabled, setIs2FAEnabled] = useState(false);

  // Preferences state
  const [selectedTheme, setSelectedTheme] = useState<'light' | 'dark' | 'system'>(theme || 'dark');
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');
  const [defaultView, setDefaultView] = useState('dashboard');

  // Notifications state
  const [notifyWorkflowFailures, setNotifyWorkflowFailures] = useState(true);
  const [notifyAITasks, setNotifyAITasks] = useState(true);
  const [notifySystemHealth, setNotifySystemHealth] = useState(false);
  const [notifyMentions, setNotifyMentions] = useState(true);
  const [emailDigest, setEmailDigest] = useState<'instant' | 'daily' | 'off'>('instant');

  // Developer Keys state
  const [tokens, setTokens] = useState<PersonalToken[]>([
    {
      id: 'pat-1',
      name: 'Antigravity CLI (laptop-work)',
      prefix: 'aurora_pat_9a8f...',
      createdAt: '2026-07-20',
      lastUsed: '2 hours ago',
      expiresIn: '90 days'
    }
  ]);
  const [newTokenName, setNewTokenName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [isCreatingToken, setIsCreatingToken] = useState(false);

  // Sync profile data on modal open or user state update
  useEffect(() => {
    if (isOpen) {
      if (initialTab) {
        setActiveTab(initialTab);
      } else {
        setActiveTab('hr-overview');
      }
      setFirstName(platformUser?.firstName || authUser?.user_metadata?.first_name || resolvedName.split(' ')[0] || '');
      setLastName(platformUser?.lastName || authUser?.user_metadata?.last_name || resolvedName.split(' ').slice(1).join(' ') || '');
      setDisplayName(resolvedName);
      setAvatarUrl(resolvedAvatarUrl);
      setJobTitle(platformUser?.position || authUser?.user_metadata?.job_title || 'Systems Analyst');
      setBio(authUser?.user_metadata?.bio || '');
      setImgError(false);

      if (hrData?.member) {
        setEmergencyContact(hrData.member.emergencyContact || 'Sarah Powers (Spouse) - +61 400 123 456');
        setHomeAddress(hrData.member.homeAddress || 'Level 14, 200 George Street, Sydney NSW 2000');
        setPersonalEmail(hrData.member.personalEmail || 'personal.contact@example.com');
      }
    }
  }, [isOpen, initialTab, authUser, platformUser, resolvedName, resolvedAvatarUrl, hrData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      const fullComputedName = `${firstName.trim()} ${lastName.trim()}`.trim() || displayName;
      const cleanAvatar = avatarUrl.trim();

      // 1. Update Supabase Auth user metadata
      const { error } = await supabase.auth.updateUser({
        data: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          full_name: fullComputedName,
          display_name: displayName || fullComputedName,
          avatar_url: cleanAvatar,
          job_title: jobTitle,
          bio: bio
        }
      });
      if (error) throw error;

      // 2. Persist to Prisma DB
      const sess = await supabase.auth.getSession();
      const token = (import.meta as any).env.VITE_DEV_TOKEN || sess.data.session?.access_token;
      if (token) {
        await fetch(`${API_BASE_URL}/api/platform/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            displayName: displayName || fullComputedName,
            avatarUrl: cleanAvatar,
            jobTitle
          })
        }).catch(() => {});
      }

      // 3. Update personal, emergency, and address records
      await updatePersonalDetails({
        emergencyContact,
        homeAddress,
        personalEmail
      });

      if (refetchContext) {
        await refetchContext();
      }

      toast.success('Profile and employee details updated!');
    } catch (err: any) {
      console.error('[AccountModal] Failed to save profile:', err);
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match!');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters long');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });
      if (error) throw error;
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update password');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleCreateToken = () => {
    if (!newTokenName.trim()) {
      toast.error('Please enter a token name');
      return;
    }
    const randomHex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const fullKey = `aurora_pat_live_${randomHex}`;
    const newToken: PersonalToken = {
      id: `pat-${Date.now()}`,
      name: newTokenName.trim(),
      prefix: `${fullKey.substring(0, 16)}...`,
      createdAt: new Date().toISOString().split('T')[0],
      lastUsed: 'Just now',
      expiresIn: '90 days'
    };

    setTokens([newToken, ...tokens]);
    setGeneratedKey(fullKey);
    setNewTokenName('');
    setIsCreatingToken(false);
    toast.success('Personal access token created!');
  };

  const handleRevokeToken = (tokenId: string) => {
    setTokens(tokens.filter(t => t.id !== tokenId));
    toast.success('Token revoked');
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  const getInitials = () => {
    const nameToUse = resolvedName || displayName;
    if (nameToUse) {
      const parts = nameToUse.trim().split(' ');
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      }
      return nameToUse.substring(0, 2).toUpperCase();
    }
    return authUser?.email?.substring(0, 2).toUpperCase() || 'AU';
  };

  const activeAvatar = avatarUrl || resolvedAvatarUrl;

  const navItemClass = (tab: TabType) =>
    `w-full flex items-center gap-2.5 px-3.5 py-2 rounded-full text-xs transition-colors ${
      activeTab === tab
        ? 'bg-zinc-200/75 dark:bg-zinc-800 text-zinc-900 dark:text-white font-semibold'
        : 'text-zinc-600 dark:text-zinc-400 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white'
    }`;

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      containerClassName="p-2 sm:p-3"
      className="w-full h-full max-w-none max-h-none rounded-2xl bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
    >
      <AuroraModalHeader
        title={resolvedName}
        subtitle={`${authUser?.email || platformUser?.email || 'Account Settings'} · ${isSuperAdmin ? 'Super Admin' : activeLicence}`}
        icon={
          activeAvatar && !imgError ? (
            <img 
              src={activeAvatar} 
              alt={resolvedName} 
              onError={() => setImgError(true)}
              className="w-full h-full object-cover rounded-full" 
            />
          ) : (
            <span className="font-semibold text-xs">{getInitials()}</span>
          )
        }
        tone="zinc"
        className="bg-white dark:bg-zinc-950 border-zinc-200/80 dark:border-zinc-800/80 py-3.5"
        onClose={onClose}
      />

      {/* Body Layout (Google Account Rail + Tonal Canvas) */}
            <div className="flex flex-1 overflow-hidden">
              
              {/* Navigation Sidebar */}
              <div className="w-56 shrink-0 border-r border-zinc-200/80 dark:border-zinc-800/80 px-3 py-4 bg-white dark:bg-zinc-950 space-y-5 overflow-y-auto">
                
                {/* SECTION 1: ACCOUNT */}
                <div className="space-y-0.5">
                  <div className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Account
                  </div>

                  <button onClick={() => setActiveTab('profile')} className={navItemClass('profile')}>
                    <UserIcon size={15} className="shrink-0 opacity-75" />
                    Profile
                  </button>

                  <button onClick={() => setActiveTab('licence')} className={navItemClass('licence')}>
                    <BadgeCheck size={15} className="shrink-0 opacity-75" />
                    Licence
                  </button>
                </div>

                {/* SECTION 2: WORKPLACE */}
                <div className="space-y-0.5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                  <div className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Workplace
                  </div>

                  <button onClick={() => setActiveTab('hr-overview')} className={navItemClass('hr-overview')}>
                    <Sparkles size={15} className="shrink-0 opacity-75" />
                    Overview
                  </button>

                  <button onClick={() => setActiveTab('hr-leave')} className={navItemClass('hr-leave')}>
                    <Plane size={15} className="shrink-0 opacity-75" />
                    Leave
                  </button>

                  <button onClick={() => setActiveTab('hr-timesheet')} className={navItemClass('hr-timesheet')}>
                    <Clock size={15} className="shrink-0 opacity-75" />
                    Timesheets
                  </button>

                  <button onClick={() => setActiveTab('hr-arrangements')} className={navItemClass('hr-arrangements')}>
                    <MapPin size={15} className="shrink-0 opacity-75" />
                    Schedule
                  </button>

                  <button onClick={() => setActiveTab('hr-pay')} className={navItemClass('hr-pay')}>
                    <DollarSign size={15} className="shrink-0 opacity-75" />
                    Pay
                  </button>

                  <button onClick={() => setActiveTab('hr-requests')} className={navItemClass('hr-requests')}>
                    <FileText size={15} className="shrink-0 opacity-75" />
                    Requests
                  </button>

                  <button onClick={() => setActiveTab('hr-credentials')} className={navItemClass('hr-credentials')}>
                    <Award size={15} className="shrink-0 opacity-75" />
                    Skills
                  </button>

                  <button onClick={() => setActiveTab('hr-training')} className={navItemClass('hr-training')}>
                    <GraduationCap size={15} className="shrink-0 opacity-75" />
                    Training
                  </button>

                  <button onClick={() => setActiveTab('hr-performance')} className={navItemClass('hr-performance')}>
                    <TrendingUp size={15} className="shrink-0 opacity-75" />
                    Performance
                  </button>

                  <button onClick={() => setActiveTab('hr-safety')} className={navItemClass('hr-safety')}>
                    <ShieldAlert size={15} className="shrink-0 opacity-75" />
                    Safety
                  </button>

                  <button onClick={() => setActiveTab('hr-complaints')} className={navItemClass('hr-complaints')}>
                    <MessageSquareWarning size={15} className="shrink-0 opacity-75" />
                    Complaints
                  </button>
                </div>

                {/* SECTION 3: SYSTEM */}
                <div className="space-y-0.5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                  <div className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    System
                  </div>

                  <button onClick={() => setActiveTab('security')} className={navItemClass('security')}>
                    <ShieldCheck size={15} className="shrink-0 opacity-75" />
                    Security
                  </button>

                  <button onClick={() => setActiveTab('preferences')} className={navItemClass('preferences')}>
                    <Sliders size={15} className="shrink-0 opacity-75" />
                    Preferences
                  </button>

                  <button onClick={() => setActiveTab('notifications')} className={navItemClass('notifications')}>
                    <Bell size={15} className="shrink-0 opacity-75" />
                    Notifications
                  </button>

                  <button onClick={() => setActiveTab('developer')} className={navItemClass('developer')}>
                    <KeyRound size={15} className="shrink-0 opacity-75" />
                    Keys
                  </button>

                  <button onClick={() => setActiveTab('workspaces')} className={navItemClass('workspaces')}>
                    <Building2 size={15} className="shrink-0 opacity-75" />
                    Workspaces
                  </button>
                </div>
              </div>

              {/* Main Content Area */}
              <div className="flex-1 bg-[#f8f9fa] dark:bg-zinc-950/60 px-6 sm:px-10 py-8 overflow-y-auto">
                <div className="max-w-5xl mx-auto">

                {/* HR HUB TABS */}
                {activeTab === 'hr-overview' && (
                  hrData ? (
                    <HROverviewTab hrData={hrData} onNavigateTab={(tab) => setActiveTab(tab as TabType)} />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading workforce dashboard...
                    </div>
                  )
                )}

                {activeTab === 'hr-leave' && (
                  hrData ? (
                    <LeaveTab
                      hrData={hrData}
                      onSubmitLeave={submitLeave}
                      onWithdrawLeave={withdrawLeave}
                    />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading leave records...
                    </div>
                  )
                )}

                {activeTab === 'hr-timesheet' && (
                  hrData ? (
                    <TimesheetTab 
                      hrData={hrData} 
                      onSaveTimesheet={saveTimesheet} 
                      onSubmitTimesheet={submitTimesheet}
                      onRecallTimesheet={recallTimesheet}
                    />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading timesheet hours...
                    </div>
                  )
                )}

                {activeTab === 'hr-arrangements' && (
                  hrData ? (
                    <WorkArrangementsTab 
                      hrData={hrData} 
                      onUpdateArrangements={updateWorkArrangements} 
                    />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading work arrangements...
                    </div>
                  )
                )}

                {activeTab === 'hr-pay' && (
                  hrData ? (
                    <RemunerationTab hrData={hrData} />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading remuneration & payslips...
                    </div>
                  )
                )}

                {activeTab === 'hr-requests' && (
                  hrData ? (
                    <RequestsTab
                      hrData={hrData}
                      onLodgeRequest={lodgeRequest}
                      onWithdrawRequest={withdrawRequest}
                    />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading workplace requests...
                    </div>
                  )
                )}

                {activeTab === 'hr-credentials' && (
                  hrData ? (
                    <SkillsCertificationsTab
                      hrData={hrData}
                      onAddCertification={addCertification}
                      onDeleteCertification={deleteCertification}
                      onAddSkill={addSkill}
                      onDeleteSkill={deleteSkill}
                    />
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-500 animate-pulse">
                      Loading skills and credentials...
                    </div>
                  )
                )}

                {activeTab === 'hr-training' && (
                  <TrainingTab
                    courses={hrModules.training.courses}
                    assignments={hrModules.training.assignments}
                    onEnrollTraining={enrollTraining}
                    onCompleteTraining={completeTraining}
                  />
                )}

                {activeTab === 'hr-performance' && (
                  <PerformanceTab
                    goals={hrModules.performance.goals}
                    reviews={hrModules.performance.reviews}
                    onCreateGoal={createGoal}
                    onUpdateGoal={updateGoal}
                    onDeleteGoal={deleteGoal}
                    onCreateReview={createReview}
                    onSubmitSelfAssessment={submitSelfAssessment}
                    onSignOffReview={signOffReview}
                  />
                )}

                {activeTab === 'hr-safety' && (
                  <SafetyTab
                    incidents={hrModules.safety.incidents}
                    ergonomicAssessments={hrModules.safety.ergonomicAssessments}
                    onReportIncident={reportSafetyIncident}
                    onSubmitErgonomic={submitErgonomicAssessment}
                  />
                )}

                {activeTab === 'hr-complaints' && (
                  <ComplaintsTab
                    cases={hrModules.complaints.cases}
                    onLodgeComplaint={lodgeComplaint}
                    onLookupByCode={lookupComplaintByCode}
                    onSendMessage={sendComplaintMessage}
                  />
                )}

                {/* TAB 1: PROFILE */}
                {activeTab === 'profile' && (
                  <form onSubmit={handleSaveProfile} className="w-full space-y-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Profile & Contacts</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Manage your identity, job details, emergency contacts, and residential records.</p>
                      </div>
                      <button
                        type="submit"
                        disabled={isSavingProfile}
                        className={`${primaryBtnClass} self-start sm:self-auto`}
                      >
                        {isSavingProfile && <RefreshCw size={13} className="animate-spin" />}
                        Save changes
                      </button>
                    </div>

                    {/* Hidden File Input */}
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleFileSelect} 
                    />

                    {/* 2-Column Responsive Layout */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
                      
                      {/* Left Column (8 cols): Primary Profile Form */}
                      <div className="xl:col-span-8 space-y-5">
                        
                        {/* Section 1: Basic Identity Information */}
                        <div className={`${cardClass} p-6 space-y-4`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Basic identity
                          </h4>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">First name</label>
                              <input
                                type="text"
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                placeholder="First name"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Last name</label>
                              <input
                                type="text"
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                placeholder="Last name"
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Display name</label>
                              <input
                                type="text"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="How your name appears in Aurora"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Job title</label>
                              <input
                                type="text"
                                value={jobTitle}
                                onChange={(e) => setJobTitle(e.target.value)}
                                placeholder="e.g. Systems Analyst"
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Bio</label>
                            <textarea
                              rows={3}
                              value={bio}
                              onChange={(e) => setBio(e.target.value)}
                              placeholder="Brief summary of your responsibilities, team function, or active focus..."
                              className={inputClass}
                            />
                          </div>
                        </div>

                        {/* Section 2: Contact Information */}
                        <div className={`${cardClass} p-6 space-y-4`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Contact details
                          </h4>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Primary work email</label>
                              <div className="relative">
                                <input
                                  type="email"
                                  disabled
                                  value={authUser?.email || platformUser?.email || ''}
                                  className="w-full px-3.5 py-2.5 pr-20 rounded-xl bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 cursor-not-allowed"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <Check size={12} />
                                  Verified
                                </span>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Personal email</label>
                              <input
                                type="email"
                                value={personalEmail}
                                onChange={(e) => setPersonalEmail(e.target.value)}
                                placeholder="personal.email@gmail.com"
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                                Emergency contact
                              </label>
                              <input
                                type="text"
                                value={emergencyContact}
                                onChange={(e) => setEmergencyContact(e.target.value)}
                                placeholder="e.g. Sarah Powers (Spouse) - +61 400 123 456"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                                Home address
                              </label>
                              <input
                                type="text"
                                value={homeAddress}
                                onChange={(e) => setHomeAddress(e.target.value)}
                                placeholder="e.g. Level 14, 200 George Street, Sydney NSW 2000"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* Right Column (4 cols): Unified Account Summary & Workforce Passport */}
                      <div className="xl:col-span-4">
                        <div className={`${cardClass} overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800`}>
                          {/* Circular Avatar Upload */}
                          <div className="p-6 flex flex-col items-center text-center">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="relative group rounded-full focus:outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
                              title="Change profile photo"
                            >
                              <div className="w-20 h-20 rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 text-xl font-semibold relative">
                                {activeAvatar && !imgError ? (
                                  <img 
                                    src={activeAvatar} 
                                    alt={resolvedName} 
                                    onError={() => setImgError(true)}
                                    className="w-full h-full object-cover" 
                                  />
                                ) : (
                                  getInitials()
                                )}
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                  <Camera size={18} />
                                </div>
                              </div>
                              <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-sm flex items-center justify-center text-zinc-600 dark:text-zinc-300 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-700 transition-colors">
                                <Camera size={13} />
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="mt-3 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            >
                              Change profile photo
                            </button>
                          </div>

                          {/* Workforce Passport Rows */}
                          <div className="p-5 space-y-3">
                            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                              Workforce passport
                            </h4>

                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                              <div className="flex items-center justify-between py-2.5">
                                <span className="text-zinc-500 dark:text-zinc-400">Team</span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">{hrData?.member?.team?.name || 'Unassigned'}</span>
                              </div>
                              <div className="flex items-center justify-between py-2.5">
                                <span className="text-zinc-500 dark:text-zinc-400">Manager</span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">{hrData?.manager?.name || '—'}</span>
                              </div>
                              <div className="flex items-center justify-between py-2.5">
                                <span className="text-zinc-500 dark:text-zinc-400">Arrangement</span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">{hrData?.workArrangements?.pattern || 'Standard'}</span>
                              </div>
                              <div className="flex items-center justify-between py-2.5">
                                <span className="text-zinc-500 dark:text-zinc-400">Contract</span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">{hrData?.contracts?.[0]?.type || 'Active'}</span>
                              </div>
                              <div className="flex items-center justify-between pt-2.5">
                                <span className="text-zinc-500 dark:text-zinc-400">Digital Twin</span>
                                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Active
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  </form>
                )}

                {/* TAB 2: LICENCE TYPE */}
                {activeTab === 'licence' && (
                  <div className="space-y-6 w-full">
                    <div>
                      <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Licence Type & Capabilities</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">View your active platform licence tier, feature capabilities, and seat privileges.</p>
                    </div>

                    {/* Active Licence Summary Card */}
                    <div className={`${cardClass} p-6 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          <BadgeCheck size={16} className="text-zinc-500 dark:text-zinc-400" />
                          Active licence: {activeLicence}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
                          Your enterprise seat is provisioned with full module development rights, distributed computing matrix access, Antigravity AI sub-agents, and high-frequency webhook triggers.
                        </p>
                      </div>
                      <span className="px-3.5 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-full shrink-0 self-start md:self-auto">
                        Enterprise {activeLicence}
                      </span>
                    </div>

                    {/* 3-Column Licence Tiers Grid */}
                    <div className="space-y-3">
                      <h4 className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Available platform tiers</h4>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                        {/* Developer Licence Card */}
                        <div className={`p-5 rounded-2xl border flex flex-col justify-between transition-colors ${
                          activeLicence === 'Developer'
                            ? 'bg-white dark:bg-zinc-900 border-indigo-600 dark:border-indigo-500'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800'
                        }`}>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <Zap size={15} className="text-zinc-500" />
                                Developer
                              </div>
                              {activeLicence === 'Developer' ? (
                                <span className="text-[10px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full">Current</span>
                              ) : (
                                <button onClick={() => toast.info('Licence upgrade request submitted to administrator')} className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:underline">Request</button>
                              )}
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">Designed for engineers building modules, executing CLI commands, and configuring sub-agents.</p>
                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Module Editor & Schema Catalog</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Compute Matrix Sandboxes</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Antigravity Sub-agents & Swarms</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Personal API Tokens & CLI Access</div>
                            </div>
                          </div>
                          <div className="mt-5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400">
                            Seat assigned by organization admin
                          </div>
                        </div>

                        {/* Standard Licence Card */}
                        <div className={`p-5 rounded-2xl border flex flex-col justify-between transition-colors ${
                          activeLicence === 'Standard'
                            ? 'bg-white dark:bg-zinc-900 border-indigo-600 dark:border-indigo-500'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800'
                        }`}>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <UserIcon size={15} className="text-zinc-500" />
                                Standard
                              </div>
                              {activeLicence === 'Standard' && (
                                <span className="text-[10px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full">Current</span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">Ideal for team operations, automated triage queues, document workflows, and AI chat.</p>
                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Triage & Work Queue Management</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Aurora Drive Cloud Storage</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> AI Assistant Interactive Chat</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Operational Analytics & Reports</div>
                            </div>
                          </div>
                          <div className="mt-5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400">
                            Standard enterprise seat
                          </div>
                        </div>

                        {/* AI Agent Seat Licence Card */}
                        <div className={`${cardClass} p-5 flex flex-col justify-between`}>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <Laptop size={15} className="text-zinc-500" />
                                AI Agent Seat
                              </div>
                              <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full">Autonomous</span>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">Autonomous compute seat for background AI agents, automated handovers, and Digital Twins.</p>
                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> 24/7 Digital Twin Standby</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Overnight Batch Automation</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Morning Handover Synthesis</div>
                              <div className="flex items-center gap-2"><Check size={13} className="text-zinc-400 shrink-0" /> Dedicated Background Token Pool</div>
                            </div>
                          </div>
                          <div className="mt-5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400">
                            Available across all enterprise plans
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: SECURITY */}
                {activeTab === 'security' && (
                  <div className="space-y-6 w-full">
                    <div>
                      <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Security & Authentication</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Manage your password, two-factor authentication, and active device sessions.</p>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
                      {/* Left Column (7 cols): Password Change Form */}
                      <div className="xl:col-span-7">
                        <form onSubmit={handleChangePassword} className={`${cardClass} p-6 space-y-5`}>
                          <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                              <Lock size={14} className="text-zinc-400" />
                              Change password
                            </h4>
                            <span className="text-[11px] text-zinc-400">Last changed 42 days ago</span>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Current password</label>
                            <input
                              type="password"
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              placeholder="••••••••••••"
                              className={inputClass}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">New password</label>
                              <div className="relative">
                                <input
                                  type={showNewPassword ? 'text' : 'password'}
                                  value={newPassword}
                                  onChange={(e) => setNewPassword(e.target.value)}
                                  placeholder="Min 8 characters"
                                  className={`${inputClass} pr-10`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowNewPassword(!showNewPassword)}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                                >
                                  {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Confirm new password</label>
                              <input
                                type="password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Re-enter password"
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Use at least 8 characters with an uppercase letter and a symbol.
                          </p>

                          <div className="flex justify-end pt-1">
                            <button
                              type="submit"
                              disabled={isUpdatingPassword || !newPassword}
                              className={primaryBtnClass}
                            >
                              {isUpdatingPassword ? 'Updating...' : 'Update password'}
                            </button>
                          </div>
                        </form>
                      </div>

                      {/* Right Column (5 cols): 2FA & Active Sessions */}
                      <div className="xl:col-span-5 space-y-5">
                        {/* Two-Factor Authentication Status */}
                        <div className={`${cardClass} p-5 space-y-3`}>
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="p-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 rounded-xl">
                                <Shield size={17} />
                              </div>
                              <div>
                                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Two-factor authentication</div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">TOTP authenticator app</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIs2FAEnabled(!is2FAEnabled);
                                toast.info(is2FAEnabled ? '2FA disabled for session' : '2FA verification prompt initiated');
                              }}
                              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors shrink-0 ${
                                is2FAEnabled
                                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                  : 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                              }`}
                            >
                              {is2FAEnabled ? 'Enabled' : 'Turn on'}
                            </button>
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            Requires an authentication code from Google Authenticator, 1Password, or YubiKey when signing in from an unrecognized device.
                          </p>
                        </div>

                        {/* Active Sessions */}
                        <div className={`${cardClass} p-5 space-y-3`}>
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Active sessions</h4>
                            <button
                              type="button"
                              onClick={() => toast.success('Logged out of all other devices')}
                              className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium transition-colors"
                            >
                              Sign out others
                            </button>
                          </div>

                          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                            <div className="py-2.5 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-3">
                                <Laptop size={15} className="text-zinc-400 shrink-0" />
                                <div>
                                  <div className="font-medium text-zinc-900 dark:text-zinc-100">Current Web Browser</div>
                                  <div className="text-[11px] text-zinc-500">Windows 11 · Chrome · 127.0.0.1</div>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Now
                              </span>
                            </div>

                            <div className="pt-2.5 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-3">
                                <KeyRound size={15} className="text-zinc-400 shrink-0" />
                                <div>
                                  <div className="font-medium text-zinc-900 dark:text-zinc-100">Antigravity CLI (agy)</div>
                                  <div className="text-[11px] text-zinc-500">CLI Daemon · Adelaide, AU</div>
                                </div>
                              </div>
                              <span className="text-[11px] text-zinc-400">
                                4h ago
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: PREFERENCES */}
                {activeTab === 'preferences' && (
                  <div className="space-y-6 w-full">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">UX Preferences</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Customize visual appearance, timezone, date conventions, and default workspace views.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toast.success('Preferences saved successfully!')}
                        className={`${primaryBtnClass} self-start sm:self-auto`}
                      >
                        Save preferences
                      </button>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
                      {/* Left Column (6 cols): Appearance & UI */}
                      <div className="xl:col-span-6 space-y-5">
                        <div className={`${cardClass} p-6 space-y-4`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Appearance
                          </h4>
                          
                          <div className="grid grid-cols-3 gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTheme('dark');
                                if (theme !== 'dark') toggleTheme();
                              }}
                              className={`p-4 rounded-xl border flex flex-col items-center gap-2 text-xs font-medium transition-colors ${
                                theme === 'dark'
                                  ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                              }`}
                            >
                              <Moon size={18} />
                              Dark
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTheme('light');
                                if (theme !== 'light') toggleTheme();
                              }}
                              className={`p-4 rounded-xl border flex flex-col items-center gap-2 text-xs font-medium transition-colors ${
                                theme === 'light'
                                  ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                              }`}
                            >
                              <Sun size={18} />
                              Light
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedTheme('system')}
                              className={`p-4 rounded-xl border flex flex-col items-center gap-2 text-xs font-medium transition-colors ${
                                selectedTheme === 'system'
                                  ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                              }`}
                            >
                              <Laptop size={18} />
                              System
                            </button>
                          </div>
                        </div>

                        <div className={`${cardClass} p-6 space-y-4`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Default workspace landing
                          </h4>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Initial view on login</label>
                            <select
                              value={defaultView}
                              onChange={(e) => setDefaultView(e.target.value)}
                              className={inputClass}
                            >
                              <option value="dashboard">Executive Dashboard (Overview & Analytics)</option>
                              <option value="triage">Triage Work Queue (Priority Actions)</option>
                              <option value="drive">Aurora Drive & Files (Document Library)</option>
                              <option value="analytics">Analytics & Metrics (System KPIs)</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* Right Column (6 cols): Regional & Localization */}
                      <div className="xl:col-span-6">
                        <div className={`${cardClass} p-6 space-y-4`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Regional & date formats
                          </h4>

                          <div className="space-y-4">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Timezone</label>
                              <div className="relative">
                                <Globe size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <select
                                  value={timezone}
                                  onChange={(e) => setTimezone(e.target.value)}
                                  className={`${inputClass} pl-10`}
                                >
                                  <option value="UTC">UTC (Coordinated Universal Time)</option>
                                  <option value="America/New_York">Eastern Time (US & Canada - UTC-5)</option>
                                  <option value="America/Los_Angeles">Pacific Time (US & Canada - UTC-8)</option>
                                  <option value="Europe/London">London (GMT/BST - UTC+0)</option>
                                  <option value="Australia/Adelaide">Australia/Adelaide (ACST - UTC+9:30)</option>
                                  <option value="Australia/Sydney">Australia/Sydney (AEST - UTC+10:00)</option>
                                  <option value="Asia/Tokyo">Tokyo (JST - UTC+9:00)</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Date display format</label>
                              <div className="relative">
                                <Clock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <select
                                  value={dateFormat}
                                  onChange={(e) => setDateFormat(e.target.value)}
                                  className={`${inputClass} pl-10`}
                                >
                                  <option value="YYYY-MM-DD">YYYY-MM-DD (ISO standard, e.g. 2026-11-13)</option>
                                  <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 13/11/2026)</option>
                                  <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/13/2026)</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: NOTIFICATIONS */}
                {activeTab === 'notifications' && (
                  <div className="space-y-6 w-full">
                    <div>
                      <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Notifications</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Choose how and when Aurora delivers system alerts and digest summaries.</p>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
                      {/* Left Column (8 cols): Event Subscriptions */}
                      <div className={`xl:col-span-8 ${cardClass} divide-y divide-zinc-100 dark:divide-zinc-800`}>
                        <label className="p-4.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                          <div>
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Workflow & module execution failures</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">Instant alert when a running module pipeline encounters an exception</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={notifyWorkflowFailures}
                            onChange={(e) => setNotifyWorkflowFailures(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                          />
                        </label>

                        <label className="p-4.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                          <div>
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">AI builder & sub-agent completion</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">Notify when an async AI workflow generation or background task finishes</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={notifyAITasks}
                            onChange={(e) => setNotifyAITasks(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                          />
                        </label>

                        <label className="p-4.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                          <div>
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">System infrastructure & health warnings</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">Alert for cluster latency spikes, quota limits, or compute node changes</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={notifySystemHealth}
                            onChange={(e) => setNotifySystemHealth(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                          />
                        </label>

                        <label className="p-4.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                          <div>
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Team mentions & handover requests</div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">Alert when a colleague delegates work, approves leave, or requests sign-off</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={notifyMentions}
                            onChange={(e) => setNotifyMentions(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                          />
                        </label>
                      </div>

                      {/* Right Column (4 cols): Delivery Frequency */}
                      <div className="xl:col-span-4">
                        <div className={`${cardClass} p-5 space-y-3`}>
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Email digest frequency
                          </h4>
                          <select
                            value={emailDigest}
                            onChange={(e) => setEmailDigest(e.target.value as any)}
                            className={inputClass}
                          >
                            <option value="instant">Instant real-time emails</option>
                            <option value="daily">Daily morning digest (08:00 AM)</option>
                            <option value="off">Off (in-app bell only)</option>
                          </select>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            Daily summaries consolidate unread workplace requests, timesheet approvals, and module run results into one briefing.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: DEVELOPER KEYS */}
                {activeTab === 'developer' && (
                  <div className="space-y-6 w-full">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Developer Keys</h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Personal access tokens for authenticating the Antigravity CLI, CI pipelines, and APIs.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCreatingToken(true)}
                        className={`${primaryBtnClass} self-start sm:self-auto`}
                      >
                        <Plus size={14} />
                        New access token
                      </button>
                    </div>

                    {/* Generated Token Warning Banner */}
                    {generatedKey && (
                      <div className={`${cardClass} p-4 border-emerald-500/40 space-y-2`}>
                        <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 size={15} /> Token generated
                          </span>
                          <span className="text-[11px] text-zinc-500">Copy now — it won&apos;t be shown again.</span>
                        </div>
                        <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono">
                          <span className="flex-1 truncate select-all">{generatedKey}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(generatedKey, 'Access token')}
                            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                          >
                            <Copy size={14} />
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
                      {/* Left Column (5 cols): Token Creation & CLI Quickstart */}
                      <div className="xl:col-span-5">
                        {isCreatingToken ? (
                          <div className={`${cardClass} p-5 space-y-4`}>
                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              Generate new access token
                            </h4>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Token name</label>
                              <input
                                type="text"
                                value={newTokenName}
                                onChange={(e) => setNewTokenName(e.target.value)}
                                placeholder="e.g. CI/CD Deployment Token"
                                className={inputClass}
                              />
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setIsCreatingToken(false)}
                                className="px-4 py-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full text-xs font-medium transition-colors"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleCreateToken}
                                className={primaryBtnClass}
                              >
                                Generate
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className={`${cardClass} p-5 space-y-3`}>
                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              CLI quickstart
                            </h4>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                              Use personal access tokens to authenticate local workstations or terminal sessions:
                            </p>
                            <pre className="p-3 rounded-xl bg-zinc-900 text-zinc-200 text-xs font-mono overflow-x-auto">
                              <code>agy login --token agy_live_...</code>
                            </pre>
                            <p className="text-[11px] text-zinc-400">
                              Tokens inherit the API privileges of your active licence.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Right Column (7 cols): Active Tokens List */}
                      <div className={`xl:col-span-7 ${cardClass} overflow-hidden`}>
                        <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Active tokens ({tokens.length})
                          </h4>
                          <span className="text-[11px] text-zinc-400">Auto-expires in 90 days</span>
                        </div>

                        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                          {tokens.map((t) => (
                            <div key={t.id} className="px-5 py-3.5 flex items-center justify-between text-xs hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors">
                              <div className="space-y-0.5">
                                <div className="font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                  <KeyRound size={14} className="text-zinc-400" />
                                  {t.name}
                                </div>
                                <div className="text-[11px] text-zinc-500 font-mono">
                                  {t.prefix}•••••••••••• · Last used {t.lastUsed}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRevokeToken(t.id)}
                                className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-full transition-colors"
                                title="Revoke token"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 7: WORKSPACES */}
                {activeTab === 'workspaces' && (
                  <div className="space-y-6 w-full">
                    <div>
                      <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Workspaces & License</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Overview of your organizational tenant partitions, licence entitlements, and role scopes.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full items-start">
                      <div className={`${cardClass} p-6 space-y-4`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            Super administrator scope
                          </span>
                          <span className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {isSuperAdmin ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>

                        <div className="text-xs divide-y divide-zinc-100 dark:divide-zinc-800 border-t border-zinc-100 dark:border-zinc-800">
                          <div className="flex items-center justify-between py-2.5">
                            <span className="text-zinc-500 dark:text-zinc-400">Active role</span>
                            <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{currentRoleId || platformUser?.role || 'Default Member'}</span>
                          </div>
                          <div className="flex items-center justify-between py-2.5">
                            <span className="text-zinc-500 dark:text-zinc-400">Tenants</span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">{tenantIds.length || 1} organization partition(s)</span>
                          </div>
                          <div className="flex items-center justify-between pt-2.5">
                            <span className="text-zinc-500 dark:text-zinc-400">Cluster zone</span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">ap-southeast-2 (Sydney)</span>
                          </div>
                        </div>
                      </div>

                      <div className={`${cardClass} p-6 space-y-3`}>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                          <Building2 size={15} className="text-zinc-400" />
                          Enterprise tier · {activeLicence}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Your tenant account includes access to Module Studio, Analytics Engine, Distributed Compute Matrix, and Antigravity AI Sub-agents.
                        </p>
                        <div className="pt-2 text-[11px] text-zinc-400">
                          To request additional tenant seats or custom resource allocations, contact your organization IT administrator.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                </div>
              </div>
            </div>
    </AuroraModal>
  );
};
