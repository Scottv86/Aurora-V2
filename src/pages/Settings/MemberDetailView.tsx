import React, { useState, useMemo } from 'react';
import {
  useParams,
  useNavigate,
  useSearchParams,
  useLocation,
} from 'react-router-dom';
import { useRegisterActiveEntity } from '../../context/ActiveEntityContext';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  LayoutGrid,
  User,
  Users,
  Shield,
  Settings,
  Activity,
  Trash2,
  Save,
  Cpu,
  Network,
  Zap,
  Mail,
  Phone,
  GraduationCap,
  Briefcase,
  MapPin,
  Plus,
  X,
  Calendar,
  Receipt,
  Clock,
  Copy,
  Contact,
  Globe,
  FileBadge,
  Smile,
  Sparkles,
  UserX,
  UserCheck,
  BookOpen,
  Check,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { AIFeatureOverridesPanel } from '../../components/Settings/AIFeatureOverridesPanel';
import { AIPolicyState } from '../../types/aiGovernance';
import { useMember } from '../../hooks/useMember';
import { useTeams } from '../../hooks/useTeams';
import { usePositions } from '../../hooks/usePositions';
import { useUsers } from '../../hooks/useUsers';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { generateTrainingQuestions, compileAgentDirectives, generateAgentAvatar } from '../../services/aiService';
import { Badge, cn, AuroraSpinner } from '../../components/UI/Primitives';
import { Modal } from '../../components/UI/TabsAndModal';
import {
  SettingsSubNavLayout,
  SettingsSubNavGroup,
} from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { PermissionsTab } from '../../components/Settings/Workforce/PermissionsTab';
import { AvatarUpload } from '../../components/Common/AvatarUpload';
import { OnboardingWizard } from '../../components/Settings/Workforce/OnboardingWizard';
import { SignaturePad } from '../../components/Settings/Workforce/SignaturePad';
import { CreateContractModal } from '../../components/Settings/Workforce/CreateContractModal';
import { RequestLeaveModal } from '../../components/Settings/Workforce/RequestLeaveModal';
import { UserPresenceBadge } from '../../components/Common/UserPresenceBadge';
import { InboxAccountModal } from '../../components/Apps/Inbox/InboxAccountModal';
import { InboxService } from '../../services/inboxService';
import { EmailAccount } from '../../types/inbox';
import { toast } from 'sonner';
import { PageLoader } from '../../components/UI/PageLoader';

const GmailLogo = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path fill="#4285F4" d="M1.5 5.5v13a1 1 0 0 0 1 1h3v-10l6.5 4.875L18.5 9.5v10h3a1 1 0 0 0 1-1v-13a1 1 0 0 0-1.6-.8L12 12.1 2.1 4.7a1 1 0 0 0-1.6.8z"/>
    <path fill="#34A853" d="M18.5 19.5h3a1 1 0 0 0 1-1V9.5l-4 3v7z"/>
    <path fill="#FBBC04" d="M1.5 6.5l4 3v10h-3a1 1 0 0 1-1-1v-12z"/>
    <path fill="#EA4335" d="M21.5 4.7a1 1 0 0 0-1.1-.1L12 10.9 3.6 4.6a1 1 0 0 0-1.1.1 1 1 0 0 0-.5.8v1l10 7.5 10-7.5v-1a1 1 0 0 0-.5-.8z"/>
  </svg>
);

const MicrosoftLogo = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 23 23">
    <path fill="#f25022" d="M1 1h10v10H1z"/>
    <path fill="#00a4ef" d="M1 12h10v10H1z"/>
    <path fill="#7fba00" d="M12 1h10v10H12z"/>
    <path fill="#ffb900" d="M12 12h10v10H12z"/>
  </svg>
);

const YahooLogo = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="#6001D2">
    <path d="M12 14.5l4.5-9.5h3L14 15.5V21h-3v-5.5L5.5 5h3L12 14.5z"/>
  </svg>
);

const AppleLogo = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.61-.75 1.04-1.8 0.92-2.87-.9.04-2 .6-2.63 1.34-.55.63-1.03 1.68-.9 2.71 1.01.08 2.01-.43 2.61-1.18z"/>
  </svg>
);

export const MemberDetailView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navState = (location.state as { backTo?: string; backLabel?: string } | null) || null;
  const { member, loading, updateMember, deleteMember } = useMember(id);
  const { refreshBilling, setBreadcrumbOverride, tenant } = usePlatform();
  const { user: authUser, session: authSession } = useAuth();
  const { teams } = useTeams();
  const { positions } = usePositions();
  const { cloneMember } = useUsers();

  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(tabFromUrl || 'overview');

  // Update tab if query parameter changes
  React.useEffect(() => {
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCloning, setIsCloning] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  // Real-time AI Assistant active entity registration
  const activeMemberContext = useMemo(() => {
    if (!member || !member.id) return null;
    const fullName = `${member.firstName || ''} ${(member as any).familyName || (member as any).lastName || ''}`.trim() || 'Workforce Member';
    const positionTitle = typeof member.position === 'object' ? (member.position as any)?.title : (positions?.find(p => p.id === member.position)?.title || 'Team Member');
    const teamName = typeof member.team === 'object' ? (member.team as any)?.name : (teams?.find(t => t.id === member.team)?.name || 'Unassigned Team');

    return {
      domain: 'workforce_member' as const,
      id: String(member.id),
      title: fullName,
      subtitle: `${positionTitle} • ${teamName}`,
      status: member.status || 'ACTIVE',
      activeTab,
      keyAttributes: {
        'Full Name': fullName,
        'Work Email': member.workEmail || member.email || null,
        'Phone': (member as any).phone || null,
        'Position': positionTitle,
        'Department / Team': teamName,
        'License Type': member.licenceType || 'STANDARD',
        'Status': member.status || 'ACTIVE',
        'Role': (member as any).roleId || member.role || null,
      },
      rawUrl: window.location.pathname + window.location.search,
    };
  }, [member, activeTab, positions, teams]);

  useRegisterActiveEntity(activeMemberContext, {
    priority: 10,
    enabled: Boolean(member?.id),
  });

  // Real HR Data from Database
  const [hrData, setHrData] = useState<{
    contracts: any[];
    leaveBalances: any[];
    leaveRequests: any[];
    timesheets: any[];
  }>({ contracts: [], leaveBalances: [], leaveRequests: [], timesheets: [] });
  const [_loadingHr, setLoadingHr] = useState(false);

  const loadHrData = async () => {
    if (!id || !tenant?.id) return;
    setLoadingHr(true);
    try {
      const token = authSession?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
      const res = await fetch(`http://127.0.0.1:3001/api/members/${id}/hr`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (res.ok) {
        const data = await res.json();
        setHrData(data);
      }
    } catch (e) {
      console.error('Failed to load HR data:', e);
    } finally {
      setLoadingHr(false);
    }
  };

  React.useEffect(() => {
    if (id && tenant?.id) {
      loadHrData();
    }
  }, [id, tenant?.id]);

  // Workforce Hub Enhancements
  const [avatarUrl, setAvatarUrl] = useState('');
  const [aiHumour, setAiHumour] = useState(0.5);
  const [licenceType, setLicenceType] = useState('Standard');
  const [isContractor, setIsContractor] = useState(false);
  const [workEmail, setWorkEmail] = useState('');
  const [signature, setSignature] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [workArrangements, setWorkArrangements] = useState('Office');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [positionId, setPositionId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'Pending' | 'Offline'>('Active');
  const [aiOverrides, setAiOverrides] = useState<Record<string, AIPolicyState>>({});

  // Local form state
  const [role, setRole] = useState('');
  const [modelType, setModelType] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [temperature, setTemperature] = useState(0.7);

  // New Staff Details state
  const [firstName, setFirstName] = useState('');
  const [otherName, setOtherName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [nationality, setNationality] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Relations state
  const [phoneNumbers, setPhoneNumbers] = useState<{ label: string; number: string }[]>([]);
  const [certifications, setCertifications] = useState<{ name: string; issuer: string; dateObtained?: string; expiryDate?: string }[]>([]);
  const [education, setEducation] = useState<{ institution: string; degree: string; fieldOfStudy: string; startDate?: string; endDate?: string }[]>([]);
  const [skills, setSkills] = useState<{ name: string; proficiencyLevel: string }[]>([]);

  const [kbArticles, setKbArticles] = useState<any[]>([]);
  
  // Retraining Wizard State
  const [isRetrainingOpen, setIsRetrainingOpen] = useState(false);
  const [retrainStep, setRetrainStep] = useState<'knowledge' | 'interview' | 'compile'>('knowledge');
  const [retrainKbIds, setRetrainKbIds] = useState<string[]>([]);
  const [retrainQuestions, setRetrainQuestions] = useState<string[]>([]);
  const [retrainAnswers, setRetrainAnswers] = useState<string[]>([]);
  const [loadingRetrainQuestions, setLoadingRetrainQuestions] = useState(false);
  const [loadingRetrainCompile, setLoadingRetrainCompile] = useState(false);
  const [compiledRetrainPrompt, setCompiledRetrainPrompt] = useState('');

  const [avatarPrompt, setAvatarPrompt] = useState('');
  const [generatingAvatar, setGeneratingAvatar] = useState(false);

  const handleGenerateAvatar = async () => {
    if (!avatarPrompt.trim()) return;
    setGeneratingAvatar(true);
    try {
      const url = await generateAgentAvatar(avatarPrompt);
      setAvatarUrl(url);
      await updateMember({ avatarUrl: url });
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingAvatar(false);
    }
  };

  // Mailbox & Inboxes Integration State
  const [memberAccounts, setMemberAccounts] = useState<EmailAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [testingAccId, setTestingAccId] = useState<string | null>(null);
  const [syncingAccId, setSyncingAccId] = useState<string | null>(null);

  const loadMemberAccounts = async () => {
    if (!member) return;
    setLoadingAccounts(true);
    try {
      const allAccs = await InboxService.getAccounts(tenant?.id);
      
      const isAccountMatch = (a: EmailAccount) => {
        // Shared inboxes: accessible if delegated or global
        if (a.type === 'SHARED') {
          if (!a.sharedMembers || a.sharedMembers.length === 0) return true;
          return a.sharedMembers.includes(member.id) || (member.userId && a.sharedMembers.includes(member.userId));
        }

        // 1. Direct Member ID matching
        if (a.userId && (a.userId === member.id || a.userId === member.userId)) return true;
        if ((a.config as any)?.userId && ((a.config as any).userId === member.id || (a.config as any).userId === member.userId)) return true;

        // 2. Email matching (work email, personal email, or user email)
        const memberEmails = [member.email, member.personalEmail, workEmail, personalEmail].filter(Boolean).map(e => e.toLowerCase());
        if (a.email && memberEmails.includes(a.email.toLowerCase())) return true;
        if ((a as any).userEmail && memberEmails.includes(String((a as any).userEmail).toLowerCase())) return true;
        if ((a.config as any)?.userEmail && memberEmails.includes((a.config as any).userEmail.toLowerCase())) return true;

        // 3. User name match
        const accUserName = (a as any).userName || a.name;
        if (accUserName && (accUserName.toLowerCase() === member.name?.toLowerCase() || accUserName.toLowerCase() === `${member.firstName || ''} ${member.familyName || ''}`.trim().toLowerCase())) return true;

        // 4. Current user viewing own profile fallback
        if (authUser && (authUser.id === member.id || authUser.id === member.userId || authUser.email?.toLowerCase() === member.email?.toLowerCase())) {
          return true;
        }

        return false;
      };

      const filtered = allAccs.filter(isAccountMatch);
      setMemberAccounts(filtered);
    } catch (_) {}
    finally {
      setLoadingAccounts(false);
    }
  };

  React.useEffect(() => {
    if (member) {
      loadMemberAccounts();
    }
  }, [member?.id, member?.email, tenant?.id]);

  // Fetch articles from localStorage
  React.useEffect(() => {
    if (member?.isSynthetic && tenant?.id) {
      const storageKey = `aurora_kb_articles_${tenant.id}`;
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        try {
          setKbArticles(JSON.parse(stored));
        } catch (e) {}
      }
    }
  }, [member, tenant?.id]);

  const handleStartRetrain = () => {
    setRetrainKbIds(member?.agentConfig?.kbSources || []);
    setRetrainStep('knowledge');
    setIsRetrainingOpen(true);
  };

  const handleNextRetrain = async () => {
    if (retrainStep === 'knowledge') {
      setRetrainStep('interview');
      setLoadingRetrainQuestions(true);
      try {
        const qs = await generateTrainingQuestions(firstName, member?.agentConfig?.scopeDescription || '');
        setRetrainQuestions(qs);
        setRetrainAnswers(qs.map(() => ''));
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingRetrainQuestions(false);
      }
    } else if (retrainStep === 'interview') {
      setRetrainStep('compile');
      setLoadingRetrainCompile(true);
      try {
        const selectedArticles = kbArticles.filter(art => retrainKbIds.includes(art.id));
        const prompt = await compileAgentDirectives(
          firstName,
          member?.agentConfig?.scopeDescription || '',
          retrainQuestions,
          retrainAnswers,
          selectedArticles
        );
        setCompiledRetrainPrompt(prompt);
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingRetrainCompile(false);
      }
    }
  };

  const handleConfirmRetrain = async () => {
    setIsSaving(true);
    try {
      const updatedConfig = {
        ...member?.agentConfig,
        kbSources: retrainKbIds,
        trainingAnswers: retrainQuestions.map((q, idx) => ({
          question: q,
          answer: retrainAnswers[idx] || ''
        })),
        systemPrompt: compiledRetrainPrompt
      };

      await updateMember({
        role,
        teamId,
        positionId,
        status,
        modelType,
        agentConfig: updatedConfig,
        firstName,
        otherName,
        familyName,
        personalEmail,
        homeAddress,
        workArrangements,
        emergencyContact,
        dateOfBirth,
        gender,
        nationality,
        startDate,
        endDate,
        phoneNumbers,
        certifications,
        education,
        skills,
        avatarUrl,
        aiHumour,
        licenceType,
        isContractor,
        workEmail,
        signature
      });

      setSystemPrompt(compiledRetrainPrompt);
      setIsRetrainingOpen(false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const fullName = !member?.isSynthetic && (firstName || familyName) 
    ? `${firstName} ${familyName}`.trim() 
    : member?.name;

  React.useEffect(() => {
    if (id && fullName) {
      setBreadcrumbOverride(id, fullName);
    }
  }, [id, fullName, setBreadcrumbOverride]);

  // Initialize local state when member is loaded
  React.useEffect(() => {
    if (member) {
      setRole(member.role);
      setTeamId(member.teamId || '');
      setPositionId(member.positionId || '');
      setStatus(member.status);
      setModelType(member.modelType || '');
      setSystemPrompt(member.agentConfig?.systemPrompt || '');
      setTemperature(member.agentConfig?.temperature || 0.7);

      setFirstName(member.firstName || '');
      setOtherName(member.otherName || '');
      setFamilyName(member.familyName || '');
      setPersonalEmail(member.personalEmail || '');
      setHomeAddress(member.homeAddress || '');
      setWorkArrangements(member.workArrangements || '');
      setEmergencyContact(member.emergencyContact || '');
      setDateOfBirth(member.dateOfBirth ? new Date(member.dateOfBirth).toISOString().split('T')[0] : '');
      setGender(member.gender || '');
      setNationality(member.nationality || '');
      setStartDate(member.startDate ? new Date(member.startDate).toISOString().split('T')[0] : '');
      setEndDate(member.endDate ? new Date(member.endDate).toISOString().split('T')[0] : '');

      setAvatarUrl(member.avatarUrl || '');
      setAiHumour(member.aiHumour || 0.5);
      setLicenceType(member.isSynthetic ? (member.licenceType || 'AI Agent') : (member.licenceType || 'Standard'));
      setIsContractor(member.isContractor || false);
      setWorkEmail(member.workEmail || '');
      setSignature(member.signature || '');

      setPhoneNumbers(member.phoneNumbers || []);
      setCertifications(member.certifications || []);
      setEducation(member.education || []);
      setSkills(member.skills || []);
      setAiOverrides((member.aiOverrides as Record<string, AIPolicyState>) || {});
    }
  }, [member]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateMember({
        role,
        teamId,
        positionId,
        status,
        modelType,
        agentConfig: member?.isSynthetic ? {
          ...(member.agentConfig || {}),
          systemPrompt,
          temperature
        } : undefined,
        firstName,
        otherName,
        familyName,
        personalEmail,
        homeAddress,
        workArrangements,
        emergencyContact,
        dateOfBirth,
        gender,
        nationality,
        startDate,
        endDate,
        phoneNumbers,
        certifications,
        education,
        skills,
        avatarUrl,
        aiHumour,
        licenceType,
        isContractor,
        workEmail,
        signature,
        aiOverrides
      });
      await refreshBilling();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const defaultBackTo = member?.isSynthetic
    ? '/workspace/settings/platform-modules/workforce-management?tab=agents'
    : '/workspace/settings/platform-modules/workforce-management?tab=people';
  const defaultBackLabel = member?.isSynthetic ? 'Back to Digital Coworkers' : 'Back to People';
  const backTo = navState?.backTo || defaultBackTo;
  const backLabel = navState?.backLabel || defaultBackLabel;

  const handleConfirmDelete = async () => {
    if (!member) return;
    setIsDeleting(true);
    try {
      await deleteMember();
      navigate(defaultBackTo);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleClone = async () => {
    if (!id) return;
    setIsCloning(true);
    try {
      const cloned = await cloneMember(id);
      if (cloned) {
        navigate(`/workspace/settings/platform-modules/workforce-management/member/${cloned.id}`);
      }
    } finally {
      setIsCloning(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!member) return;
    setIsTogglingStatus(true);
    const newStatus = status === 'Active' ? 'Inactive' : 'Active';
    try {
      await updateMember({ status: newStatus });
      setStatus(newStatus);
      await refreshBilling();
    } finally {
      setIsTogglingStatus(false);
    }
  };

  if (loading) {
    return (
      <PageLoader variant="panel" label="Loading Member Profile..." className="min-h-[60vh] bg-transparent dark:bg-transparent" />
    );
  }

  if (!member) {
    return (
      <div className="px-6 lg:px-8 pt-6 pb-14">
        <div className={cn(CONFIGURE_CARD, 'p-10 text-center space-y-3 max-w-lg mx-auto')}>
          <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Profile not found</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            This person or digital coworker could not be found or has been removed.
          </p>
          <div className="pt-2">
            <button
              type="button"
              className={CONFIGURE_SECONDARY_BTN}
              onClick={() => navigate(backTo)}
            >
              <ArrowLeft size={14} />
              {backLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const subNavGroups: SettingsSubNavGroup[] = member.isSynthetic
    ? [
        {
          id: 'agent-profile',
          title: 'Digital coworker',
          items: [
            { id: 'overview', label: 'Overview', icon: LayoutGrid },
            { id: 'configuration', label: 'AI configuration', icon: Sparkles },
            {
              id: 'mailboxes',
              label: 'Mailboxes',
              icon: Mail,
              badge: memberAccounts.length > 0 ? memberAccounts.length : undefined,
            },
          ],
        },
        {
          id: 'governance',
          title: 'Access & governance',
          items: [
            { id: 'permissions', label: 'Permissions', icon: Shield },
            { id: 'ai-access', label: 'AI access', icon: Sliders },
            { id: 'activity', label: 'Activity', icon: Activity },
          ],
        },
      ]
    : [
        {
          id: 'profile',
          title: 'Profile',
          items: [
            { id: 'overview', label: 'Overview', icon: LayoutGrid },
            { id: 'personal', label: 'Personal info', icon: Contact },
            { id: 'employment', label: 'Job & placement', icon: Briefcase },
            {
              id: 'professional',
              label: 'Skills & credentials',
              icon: GraduationCap,
              badge: skills.length > 0 ? skills.length : undefined,
            },
          ],
        },
        {
          id: 'hr',
          title: 'HR & operations',
          items: [
            {
              id: 'contracts',
              label: 'Contracts & pay',
              icon: Receipt,
              badge: hrData.contracts.length > 0 ? hrData.contracts.length : undefined,
            },
            { id: 'leave', label: 'Time off & hours', icon: Clock },
            {
              id: 'mailboxes',
              label: 'Mailboxes',
              icon: Mail,
              badge: memberAccounts.length > 0 ? memberAccounts.length : undefined,
            },
          ],
        },
        {
          id: 'governance',
          title: 'Access & governance',
          items: [
            { id: 'permissions', label: 'Permissions', icon: Shield },
            { id: 'ai-access', label: 'AI access', icon: Sliders },
            { id: 'activity', label: 'Activity', icon: Activity },
          ],
        },
      ];

  return (
    <>
      <SettingsSubNavLayout
        title={fullName || 'Profile'}
        description={
          member.isSynthetic
            ? 'Configure digital coworker identity, AI directives, mailboxes, and access controls.'
            : 'Manage profile details, job placement, contracts, time off, and access permissions.'
        }
        icon={member.isSynthetic ? Bot : User}
        sidebarWidthClass="w-64"
        groups={subNavGroups}
        activeId={activeTab}
        onTabChange={setActiveTab}
        backAction={{
          label: backLabel,
          onClick: () => navigate(backTo),
        }}
        sidebarHeader={
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <AvatarUpload
                currentUrl={avatarUrl}
                onUpload={async (url) => {
                  setAvatarUrl(url);
                  await updateMember({ avatarUrl: url });
                }}
                name={fullName}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate leading-snug">
                  {fullName}
                </h2>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border',
                      member.isSynthetic
                        ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-500/25'
                        : 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-500/25'
                    )}
                  >
                    {member.isSynthetic ? <Bot size={10} /> : <User size={10} />}
                    {member.isSynthetic ? 'Digital coworker' : 'Person'}
                  </span>
                  {isContractor && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700/80">
                      Contractor
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5">
              <div className="flex items-center gap-1.5">
                <UserPresenceBadge
                  status={(member as any).status || (member as any).presenceStatus || 'AVAILABLE'}
                  showLabel={true}
                />
              </div>
              <div className="flex items-center gap-1.5 truncate" title={member.email}>
                <Mail size={11} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                <span className="truncate">{member.email}</span>
              </div>
              <div className="flex items-center gap-1.5 tabular-nums">
                <Calendar size={11} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                <span>
                  Joined {new Date(member.createdAt).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              </div>
            </div>
          </div>
        }
        actions={
          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={handleClone}
              disabled={isCloning}
              className={CONFIGURE_SECONDARY_BTN}
            >
              {isCloning ? (
                <AuroraSpinner className="h-3.5 w-3.5 text-zinc-500" />
              ) : (
                <Copy size={13} />
              )}
              Clone
            </button>
            <button
              type="button"
              onClick={handleToggleStatus}
              disabled={isTogglingStatus}
              className={status === 'Active' ? CONFIGURE_SECONDARY_BTN : CONFIGURE_PRIMARY_BTN}
            >
              {isTogglingStatus ? (
                <AuroraSpinner className="h-3.5 w-3.5 text-zinc-500" />
              ) : status === 'Active' ? (
                <UserX size={13} />
              ) : (
                <UserCheck size={13} />
              )}
              {status === 'Active' ? 'Deactivate' : 'Activate'}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="h-8 px-3.5 rounded-full bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              Delete
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={CONFIGURE_PRIMARY_BTN}
            >
              {isSaving ? <AuroraSpinner className="h-3.5 w-3.5 text-white" /> : <Save size={13} />}
              Save changes
            </button>
          </div>
        }
      >
        <div className="w-full min-h-[400px]">
          {activeTab === 'overview' && (
            <div className="space-y-5">
               <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                  <ConfigureCardHeader
                    icon={<Shield size={16} />}
                    tone="blue"
                    title="General info"
                    description="Core security role, seat allocation, and workspace status."
                    actions={
                      <Badge
                        variant={status === 'Active' ? 'blue' : 'zinc'}
                        className={cn(
                          "border-none px-2.5 text-[11px] font-medium",
                          status === 'Active'
                            ? "bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        )}
                      >
                        {status}
                      </Badge>
                    }
                    className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                  />
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
                     <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Security role</label>
                        <p className="text-sm text-zinc-900 dark:text-zinc-100 font-semibold">{member.role}</p>
                     </div>
                     <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Position</label>
                        {member.positionNumber ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="blue" className="font-mono text-[11px] tabular-nums">{member.positionNumber}</Badge>
                            <p className="text-sm text-zinc-900 dark:text-zinc-100 font-semibold">{member.position}</p>
                          </div>
                        ) : (
                          <p className="text-zinc-400 dark:text-zinc-500 text-xs">Unassigned</p>
                        )}
                     </div>
                     <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Work arrangement</label>
                        <p className="text-sm text-zinc-900 dark:text-zinc-100 font-semibold">{workArrangements || 'Not specified'}</p>
                     </div>
                     <div className="space-y-1">
                         <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">License seat</label>
                         <Badge variant="zinc" className={cn(
                           "font-medium border-none text-[11px]",
                           licenceType === 'Developer' ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15" : 
                           licenceType === 'AI Agent' || licenceType === 'AI Agent Seat' ? "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/15" :
                           "text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800"
                         )}>{licenceType}</Badge>
                     </div>
                     <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Status</label>
                        <Badge variant={status === 'Active' ? 'green' : 'zinc'} className="font-medium text-[11px]">
                           {status}
                        </Badge>
                     </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
                    <button
                      type="button"
                      className={CONFIGURE_SECONDARY_BTN}
                      onClick={() => setActiveTab('activity')}
                    >
                      <Activity size={13} /> View activity log
                    </button>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Last modified: {new Date(member.updatedAt).toLocaleTimeString()}
                    </p>
                  </div>
               </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                     <ConfigureCardHeader
                       icon={<Network size={16} />}
                       tone="violet"
                       title="Team"
                       description="Primary organizational unit assignment."
                       className="pb-3 border-b border-zinc-200/80 dark:border-zinc-800"
                     />
                     <div className="flex flex-wrap gap-2">
                        {member.team !== "Unassigned" ? (
                          <button
                            type="button"
                            disabled={!member.teamId}
                            onClick={() => member.teamId && navigate(`/workspace/settings/platform-modules/workforce-management/teams/${member.teamId}`)}
                            className={cn(
                              "w-full px-4 py-3.5 bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 rounded-lg flex items-center justify-between gap-3 text-left transition-colors",
                              member.teamId && "hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 cursor-pointer group"
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                                <Zap size={16} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 leading-none mb-1">Assigned team</p>
                                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate block">{member.team}</span>
                              </div>
                            </div>
                            {member.teamId && (
                              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                            )}
                          </button>
                        ) : (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center w-full">No team allocation found for this member profile.</p>
                        )}
                     </div>
                  </div>

                  {member.isSynthetic ? (
                    <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                      <ConfigureCardHeader
                        icon={<Cpu size={16} />}
                        tone="indigo"
                        title="AI runtime"
                        description="Model engine, creativity, and connected knowledge."
                        actions={
                          <button
                            type="button"
                            onClick={() => setActiveTab('configuration')}
                            className={CONFIGURE_SECONDARY_BTN}
                          >
                            Configure
                            <ArrowRight size={12} />
                          </button>
                        }
                        className="pb-3 border-b border-zinc-200/80 dark:border-zinc-800"
                      />
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block">Model</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block truncate">
                            {modelType || 'Default'}
                          </span>
                        </div>
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block">Knowledge sources</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 block tabular-nums">
                            {member.agentConfig?.kbSources?.length || 0} connected
                          </span>
                        </div>
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block">Creativity</span>
                          <span className="font-semibold text-violet-600 dark:text-violet-400 mt-0.5 block font-mono tabular-nums">
                            {(temperature * 100).toFixed(0)}%
                          </span>
                        </div>
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block">Humor</span>
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5 block font-mono tabular-nums">
                            {Math.round(aiHumour * 100)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                       <ConfigureCardHeader
                         icon={<Mail size={16} />}
                         tone="emerald"
                         title="Work contact"
                         description="Primary workspace communication channels."
                         className="pb-3 border-b border-zinc-200/80 dark:border-zinc-800"
                       />
                       <div className="grid grid-cols-1 gap-4">
                          <div className="space-y-1">
                             <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Email</label>
                             <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                <Mail size={15} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                                <span className="truncate">{member.email}</span>
                             </div>
                          </div>
                          {phoneNumbers[0]?.number && (
                            <div className="space-y-1">
                               <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Primary contact</label>
                               <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  <Phone size={15} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                                  {phoneNumbers[0].number}
                               </div>
                            </div>
                          )}
                       </div>
                    </div>
                  )}
               </div>
            </div>
          )}

          {activeTab === 'personal' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                  <ConfigureCardHeader
                    icon={<Contact size={16} />}
                    tone="blue"
                    title="Personal details"
                    description="Legal name and preferred name details."
                    className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                  />
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">First name</label>
                      <input
                        type="text"
                        className={CONFIGURE_INPUT}
                        value={firstName}
                        onChange={e => setFirstName(e.target.value)}
                        placeholder="e.g. John"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Other / middle names</label>
                        <input
                          type="text"
                          className={CONFIGURE_INPUT}
                          value={otherName}
                          onChange={e => setOtherName(e.target.value)}
                          placeholder="e.g. Robert"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Family name</label>
                        <input
                          type="text"
                          className={CONFIGURE_INPUT}
                          value={familyName}
                          onChange={e => setFamilyName(e.target.value)}
                          placeholder="e.g. Smith"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                  <ConfigureCardHeader
                    icon={<Globe size={16} />}
                    tone="violet"
                    title="Background"
                    description="Demographic and date of birth records."
                    className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                  />
                  <div className="grid grid-cols-1 gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Gender</label>
                        <select
                          className={CONFIGURE_SELECT}
                          value={gender}
                          onChange={e => setGender(e.target.value)}
                        >
                          <option value="">Not specified</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Nationality</label>
                        <input
                          type="text"
                          className={CONFIGURE_INPUT}
                          value={nationality}
                          onChange={e => setNationality(e.target.value)}
                          placeholder="e.g. Australian"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Date of birth</label>
                      <input
                        type="date"
                        className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                        value={dateOfBirth}
                        onChange={e => setDateOfBirth(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<MapPin size={16} />}
                  tone="rose"
                  title="Personal contact info"
                  description="Private email, mailing address, and phone numbers."
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Personal email</label>
                      <input
                        type="email"
                        className={CONFIGURE_INPUT}
                        value={personalEmail}
                        onChange={e => setPersonalEmail(e.target.value)}
                        placeholder="john.doe@example.com"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Home address</label>
                      <textarea
                        className="w-full h-28 px-3 py-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none leading-relaxed"
                        value={homeAddress}
                        onChange={e => setHomeAddress(e.target.value)}
                        placeholder="Mailing address..."
                      />
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                        <Phone size={13} className="text-zinc-400 dark:text-zinc-500" /> Phone numbers
                      </label>
                      <button
                        type="button"
                        className={CONFIGURE_SECONDARY_BTN}
                        onClick={() => setPhoneNumbers([...phoneNumbers, { label: 'Mobile', number: '' }])}
                      >
                        <Plus size={13} /> Add phone
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {phoneNumbers.map((phone, idx) => (
                        <div key={idx} className="flex items-center gap-2 group">
                          <select
                            className={cn(CONFIGURE_SELECT, 'w-32 shrink-0')}
                            value={phone.label}
                            onChange={e => {
                              const next = [...phoneNumbers];
                              next[idx].label = e.target.value;
                              setPhoneNumbers(next);
                            }}
                          >
                            <option>Mobile</option>
                            <option>Work</option>
                            <option>Home</option>
                            <option>Satellite</option>
                          </select>
                          <input
                            type="text"
                            className={cn(CONFIGURE_INPUT, 'font-mono tabular-nums')}
                            value={phone.number}
                            placeholder="+61 400 000 000"
                            onChange={e => {
                              const next = [...phoneNumbers];
                              next[idx].number = e.target.value;
                              setPhoneNumbers(next);
                            }}
                          />
                          <button
                            type="button"
                            className="h-9 w-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                            onClick={() => setPhoneNumbers(phoneNumbers.filter((_, i) => i !== idx))}
                            title="Remove phone number"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                      {phoneNumbers.length === 0 && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                          No phone numbers added yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'employment' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Briefcase size={16} />}
                  tone="amber"
                  title="Job details"
                  description="Tenure dates, assignment status, organizational placement, and digital signature."
                  actions={
                    <Badge
                      variant={status === 'Active' ? 'green' : 'zinc'}
                      className="text-[11px] font-medium"
                    >
                      {status}
                    </Badge>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Start date</label>
                    <input
                      type="date"
                      className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">End date</label>
                    <input
                      type="date"
                      className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Assignment status</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive / Suspended</option>
                      <option value="Pending">Pending / Onboarding</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Work arrangement</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={workArrangements}
                      onChange={e => setWorkArrangements(e.target.value)}
                    >
                      <option value="">Not specified</option>
                      <option value="Office Based">Office based</option>
                      <option value="Work From Home">Remote / WFH</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Field Based">Field based</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-zinc-200/80 dark:border-zinc-800">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Role</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="Standard">Standard Member</option>
                      <option value="Lead">Team Lead</option>
                      <option value="Admin">Organization Admin</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Team</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={teamId}
                      onChange={(e) => setTeamId(e.target.value)}
                    >
                      <option value="">None</option>
                      {teams.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Position</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={positionId}
                      onChange={(e) => setPositionId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {positions.map(p => (
                        <option key={p.id} value={p.id}>{`${p.title} (${p.positionNumber})`}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">License seat</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={licenceType}
                      onChange={e => setLicenceType(e.target.value)}
                    >
                      <option value="Standard">Standard Seat</option>
                      <option value="Developer">Developer Seat</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 border-t border-zinc-200/80 dark:border-zinc-800">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Work email</label>
                    <input
                      type="email"
                      className={CONFIGURE_INPUT}
                      value={workEmail}
                      onChange={e => setWorkEmail(e.target.value)}
                      placeholder="e.g. system@org.ai"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Emergency contact</label>
                    <input
                      type="text"
                      className={CONFIGURE_INPUT}
                      value={emergencyContact}
                      onChange={e => setEmergencyContact(e.target.value)}
                      placeholder="Name and phone number"
                    />
                  </div>
                </div>

                <div className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Digital signature</label>
                    <Badge variant="zinc" className="text-[11px] font-medium">Digitally secured</Badge>
                  </div>
                  <SignaturePad
                    initialSignature={signature}
                    onSave={setSignature}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'professional' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<GraduationCap size={16} />}
                  tone="blue"
                  title="Education & certifications"
                  description="Academic history and professional credentials."
                  actions={
                    <button
                      type="button"
                      className={CONFIGURE_SECONDARY_BTN}
                      onClick={() => setEducation([...education, { institution: '', degree: '', fieldOfStudy: '' }])}
                    >
                      <Plus size={13} /> Add education
                    </button>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Education</h4>
                      <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">{education.length}</span>
                    </div>
                    <div className="space-y-3">
                      {education.map((edu, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 relative group space-y-3">
                          <button
                            type="button"
                            className="absolute top-3 right-3 p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            onClick={() => setEducation(education.filter((_, i) => i !== idx))}
                            title="Remove education"
                          >
                            <X size={15} />
                          </button>
                          <div className="space-y-1.5 pr-7">
                            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Institution</label>
                            <input
                              type="text"
                              className={CONFIGURE_INPUT}
                              value={edu.institution}
                              placeholder="University or school"
                              onChange={e => {
                                const next = [...education];
                                next[idx].institution = e.target.value;
                                setEducation(next);
                              }}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Degree / qualification</label>
                              <input
                                type="text"
                                className={CONFIGURE_INPUT}
                                value={edu.degree}
                                placeholder="e.g. BSc"
                                onChange={e => {
                                  const next = [...education];
                                  next[idx].degree = e.target.value;
                                  setEducation(next);
                                }}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Field of study</label>
                              <input
                                type="text"
                                className={CONFIGURE_INPUT}
                                value={edu.fieldOfStudy}
                                placeholder="e.g. Computer Science"
                                onChange={e => {
                                  const next = [...education];
                                  next[idx].fieldOfStudy = e.target.value;
                                  setEducation(next);
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                      {education.length === 0 && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                          No education records found.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Certifications</h4>
                      <button
                        type="button"
                        className={CONFIGURE_SECONDARY_BTN}
                        onClick={() => setCertifications([...certifications, { name: '', issuer: '' }])}
                      >
                        <Plus size={13} /> Add cert
                      </button>
                    </div>
                    <div className="space-y-3">
                      {certifications.map((cert, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 relative group space-y-3">
                          <button
                            type="button"
                            className="absolute top-3 right-3 p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            onClick={() => setCertifications(certifications.filter((_, i) => i !== idx))}
                            title="Remove certification"
                          >
                            <X size={15} />
                          </button>
                          <div className="space-y-1.5 pr-7">
                            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Credential name</label>
                            <input
                              type="text"
                              className={CONFIGURE_INPUT}
                              value={cert.name}
                              placeholder="e.g. AWS Solutions Architect"
                              onChange={e => {
                                const next = [...certifications];
                                next[idx].name = e.target.value;
                                setCertifications(next);
                              }}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Issuing authority</label>
                            <input
                              type="text"
                              className={CONFIGURE_INPUT}
                              value={cert.issuer}
                              placeholder="e.g. Amazon Web Services"
                              onChange={e => {
                                const next = [...certifications];
                                next[idx].issuer = e.target.value;
                                setCertifications(next);
                              }}
                            />
                          </div>
                        </div>
                      ))}
                      {certifications.length === 0 && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                          No certifications recorded.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                <ConfigureCardHeader
                  icon={<Zap size={16} />}
                  tone="amber"
                  title="Skills & expertise"
                  description="Core competencies and proficiency levels."
                  actions={
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {skills.length} {skills.length === 1 ? 'skill' : 'skills'}
                      </span>
                      <button
                        type="button"
                        className={CONFIGURE_PRIMARY_BTN}
                        onClick={() => setSkills([...skills, { name: '', proficiencyLevel: 'Intermediate' }])}
                      >
                        <Plus size={13} /> Add skill
                      </button>
                    </div>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />
                <div className="flex flex-wrap gap-2.5">
                  {skills.map((skill, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 bg-zinc-50/80 dark:bg-zinc-950/60 px-3 py-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors"
                    >
                      <input
                        className="bg-transparent text-xs font-medium focus:outline-none w-32 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                        value={skill.name}
                        placeholder="Skill name"
                        onChange={e => {
                          const next = [...skills];
                          next[idx].name = e.target.value;
                          setSkills(next);
                        }}
                      />
                      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
                      <select
                        className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-md px-2 py-0.5 cursor-pointer focus:outline-none focus:border-indigo-500"
                        value={skill.proficiencyLevel}
                        onChange={e => {
                          const next = [...skills];
                          next[idx].proficiencyLevel = e.target.value;
                          setSkills(next);
                        }}
                      >
                        <option>Beginner</option>
                        <option>Intermediate</option>
                        <option>Advanced</option>
                        <option>Expert</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setSkills(skills.filter((_, i) => i !== idx))}
                        className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        title="Remove skill"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {skills.length === 0 && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center w-full py-6 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                      No skills added yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'contracts' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Receipt size={16} />}
                  tone="zinc"
                  title="Contracts"
                  description="View and manage employment contracts."
                  actions={
                    <button
                      type="button"
                      className={CONFIGURE_PRIMARY_BTN}
                      onClick={() => setShowContractModal(true)}
                    >
                      <Plus size={13} /> Add contract
                    </button>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                {hrData.contracts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                    <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-500 dark:text-zinc-400 mb-3">
                      <FileBadge size={20} />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">No contracts found</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs text-center">
                      Add a contract to confirm this member's employment details.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {hrData.contracts.map((c: any) => {
                      const rem = c.remuneration?.[0];
                      return (
                        <div key={c.id} className="p-4 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-zinc-900 dark:text-white">{c.type} Contract</span>
                            <Badge variant={c.status === 'Active' ? 'green' : 'zinc'} className="text-[11px] font-medium">
                              {c.status}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="space-y-0.5">
                              <span className="text-zinc-500 dark:text-zinc-400 block font-medium">Start date</span>
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {new Date(c.startDate).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-zinc-500 dark:text-zinc-400 block font-medium">End date</span>
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {c.endDate ? new Date(c.endDate).toLocaleDateString() : 'Ongoing'}
                              </span>
                            </div>
                          </div>
                          {rem && (
                            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex items-baseline justify-between">
                              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Remuneration</span>
                              <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                ${Number(rem.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} {rem.currency}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {(() => {
                const activeContract = hrData.contracts.find((c: any) => c.status === 'Active') || hrData.contracts[0];
                const primaryRem = activeContract?.remuneration?.[0];
                return (
                  <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                    <ConfigureCardHeader
                      icon={<Briefcase size={16} />}
                      tone="emerald"
                      title="Salary & pay"
                      description="Active remuneration package and effective dates."
                      actions={
                        <Badge
                          variant={primaryRem ? 'green' : 'zinc'}
                          className="text-[11px] font-medium"
                        >
                          {activeContract?.status || 'Not set'}
                        </Badge>
                      }
                      className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                    />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Base salary</label>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                            {primaryRem ? `$${Number(primaryRem.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '$0.00'}
                          </span>
                          <Badge variant="zinc" className="text-[11px] font-medium">
                            {primaryRem?.currency || 'AUD'}
                          </Badge>
                        </div>
                      </div>
                      <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Contract type</label>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 pt-1">
                          {activeContract?.type || 'Not set'}
                        </p>
                      </div>
                      <div className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                        <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Effective date</label>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 pt-1 tabular-nums">
                          {activeContract?.startDate ? new Date(activeContract.startDate).toLocaleDateString() : 'Initial pay details not set.'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'leave' && (() => {
            const annualBal = hrData.leaveBalances.find((b: any) => b.type === 'Annual Leave');
            const sickBal = hrData.leaveBalances.find((b: any) => b.type === 'Sick Leave');
            const unpaidBal = hrData.leaveBalances.find((b: any) => b.type === 'Unpaid Leave');
            const overtimeBal = hrData.leaveBalances.find((b: any) => b.type === 'Banked Overtime');

            const annualDays = ((annualBal?.accrued ?? 20) - (annualBal?.used ?? 0)).toFixed(1);
            const sickDays = ((sickBal?.accrued ?? 10) - (sickBal?.used ?? 0)).toFixed(1);
            const unpaidDays = (unpaidBal?.used ?? 0).toFixed(1);
            const overtimeHrs = (overtimeBal?.accrued ?? 0).toFixed(1);

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Annual leave', value: annualDays, unit: 'Days', tone: 'blue' as const },
                    { label: 'Sick leave', value: sickDays, unit: 'Days', tone: 'rose' as const },
                    { label: 'Unpaid leave', value: unpaidDays, unit: 'Days', tone: 'zinc' as const },
                    { label: 'Banked overtime', value: overtimeHrs, unit: 'Hrs', tone: 'emerald' as const },
                  ].map((l, i) => (
                    <div key={i} className={cn(CONFIGURE_CARD, 'p-4 space-y-2')}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{l.label}</p>
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full',
                            l.tone === 'blue' ? 'bg-blue-500' :
                            l.tone === 'rose' ? 'bg-rose-500' :
                            l.tone === 'emerald' ? 'bg-emerald-500' : 'bg-zinc-400'
                          )}
                        />
                      </div>
                      <p className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                        {l.value}{' '}
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{l.unit}</span>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Recent Leave Requests */}
                {hrData.leaveRequests.length > 0 && (
                  <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
                    <ConfigureCardHeader
                      icon={<Calendar size={16} />}
                      tone="indigo"
                      title="Recent leave requests"
                      className="pb-3 border-b border-zinc-200/80 dark:border-zinc-800"
                    />
                    <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                      {hrData.leaveRequests.map((req: any) => (
                        <div key={req.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <span className="font-semibold text-zinc-900 dark:text-white block">{req.type}</span>
                            <span className="text-zinc-500 dark:text-zinc-400 block tabular-nums">
                              {new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}
                              {req.reason && ` • "${req.reason}"`}
                            </span>
                          </div>
                          <Badge variant={req.status === 'Approved' ? 'green' : req.status === 'Pending' ? 'amber' : 'red'} className="text-[11px] font-medium shrink-0">
                            {req.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
                  <div className="lg:col-span-3">
                    <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                      <ConfigureCardHeader
                        icon={<Clock size={16} />}
                        tone="amber"
                        title="Time tracking"
                        description="Monitor active shifts, logged timesheets, and availability."
                        actions={
                          <button
                            type="button"
                            className={CONFIGURE_PRIMARY_BTN}
                            onClick={() => setShowLeaveModal(true)}
                          >
                            Request time off
                          </button>
                        }
                        className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                      />

                      <div className="space-y-2.5">
                        <div className="grid grid-cols-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-400 px-4">
                          <span>Pay period</span>
                          <span className="text-center">Total hours</span>
                          <span className="text-right">Status</span>
                        </div>
                        {hrData.timesheets.length > 0 ? (
                          hrData.timesheets.map((ts: any) => (
                            <div key={ts.id} className="p-4 grid grid-cols-3 items-center bg-zinc-50/70 dark:bg-zinc-950/50 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
                              <div className="space-y-0.5">
                                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 block tabular-nums">
                                  {new Date(ts.periodStart).toLocaleDateString()} – {new Date(ts.periodEnd).toLocaleDateString()}
                                </span>
                                <span className="text-xs text-zinc-500 dark:text-zinc-400 block">Logged timesheet</span>
                              </div>
                              <div className="text-center tabular-nums">
                                <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                                  {ts.entries?.reduce((acc: number, e: any) => acc + (Number(e.hours) || 0), 0) || 0}
                                </span>
                                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 ml-1">hrs</span>
                              </div>
                              <div className="flex justify-end">
                                <Badge variant="amber" className="text-[11px] font-medium">
                                  {ts.status}
                                </Badge>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="p-4 grid grid-cols-3 items-center bg-zinc-50/70 dark:bg-zinc-950/50 rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                            <div className="space-y-0.5">
                              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 block">Current pay period</span>
                              <span className="text-xs text-zinc-500 dark:text-zinc-400 block">Active</span>
                            </div>
                            <div className="text-center tabular-nums">
                              <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">76.0</span>
                              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 ml-1">hrs</span>
                            </div>
                            <div className="flex justify-end">
                              <Badge variant="amber" className="text-[11px] font-medium">Scheduled</Badge>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-1">
                    <div className={cn(CONFIGURE_CARD, 'p-5 h-full flex flex-col justify-between gap-5 bg-indigo-50/50 dark:bg-indigo-500/10 border-indigo-200/70 dark:border-indigo-500/25')}>
                      <div className="space-y-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                          <Zap size={16} />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Plan your time off</h4>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            Submit a request for future leave or time away.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={cn(CONFIGURE_PRIMARY_BTN, 'w-full')}
                        onClick={() => setShowLeaveModal(true)}
                      >
                        Request leave
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'configuration' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Settings size={16} />}
                  tone="zinc"
                  title="Agent controls"
                  description="Configure security role, organizational placement, and AI runtime behavior."
                  actions={
                    <Badge variant="zinc" className="text-[11px] font-medium">System-level</Badge>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Security role</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="Standard">Standard Coworker</option>
                      <option value="Lead">Team Lead</option>
                      <option value="Admin">Organization Admin</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Team</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={teamId}
                      onChange={(e) => setTeamId(e.target.value)}
                    >
                      <option value="">None</option>
                      {teams.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Position</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={positionId}
                      onChange={(e) => setPositionId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {positions.map(p => (
                        <option key={p.id} value={p.id}>{`${p.title} (${p.positionNumber})`}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Status</label>
                    <select
                      className={CONFIGURE_SELECT}
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive / Suspended</option>
                      <option value="Offline">Closed</option>
                    </select>
                  </div>
                </div>

                {member.isSynthetic && (
                  <div className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-5">
                    <ConfigureCardHeader
                      icon={<Cpu size={16} />}
                      tone="violet"
                      title="Synthetic intelligence configuration"
                      description="Model selection, knowledge sources, personality sliders, and system instructions."
                    />

                    {(() => {
                      const isSystemAgent = member?.isSynthetic && member?.agentConfig?.classification === 'SYSTEM';
                      return (
                        <>
                          {isSystemAgent ? (
                            <div className="p-4 rounded-lg border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/60 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-medium leading-relaxed">
                              <strong>System-managed agent:</strong> This AI agent is built-in and managed by the platform. Directives and configuration are locked and cannot be edited.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                              <div className="p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex items-center justify-between gap-4">
                                <div className="space-y-1.5 min-w-0">
                                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <BookOpen size={14} className="text-zinc-400 dark:text-zinc-500" /> Connected knowledge bases
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {member.agentConfig?.kbSources && member.agentConfig.kbSources.length > 0 ? (
                                      member.agentConfig.kbSources.map((kbId: string) => {
                                        const art = kbArticles.find(a => a.id === kbId);
                                        return (
                                          <span key={kbId} className="text-[11px] font-medium bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-md dark:bg-indigo-500/15 dark:text-indigo-300">
                                            {art?.title || 'Knowledge Source'}
                                          </span>
                                        );
                                      })
                                    ) : (
                                      <span className="text-xs text-zinc-500 dark:text-zinc-400">No knowledge sources connected.</span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleStartRetrain}
                                  className={cn(CONFIGURE_SECONDARY_BTN, 'shrink-0')}
                                >
                                  <Cpu size={13} /> Retrain agent
                                </button>
                              </div>

                              {/* Avatar Generator */}
                              <div className="p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex items-center justify-between gap-4">
                                <div className="flex-1 space-y-2">
                                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <Sparkles size={14} className="text-zinc-400 dark:text-zinc-500" /> Generate agent avatar
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      placeholder="e.g. cute green bot vector icon"
                                      value={avatarPrompt}
                                      onChange={e => setAvatarPrompt(e.target.value)}
                                      className={CONFIGURE_INPUT}
                                    />
                                    <button
                                      type="button"
                                      onClick={handleGenerateAvatar}
                                      disabled={generatingAvatar || !avatarPrompt.trim()}
                                      className={cn(CONFIGURE_SECONDARY_BTN, 'shrink-0')}
                                    >
                                      {generatingAvatar ? (
                                        <AuroraSpinner className="h-3.5 w-3.5 text-zinc-500" />
                                      ) : (
                                        <Sparkles size={13} />
                                      )}
                                      Generate
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                            <div className="lg:col-span-1 space-y-5">
                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">AI model</label>
                                <select
                                  className={CONFIGURE_SELECT}
                                  value={modelType}
                                  onChange={(e) => setModelType(e.target.value)}
                                  disabled={isSystemAgent}
                                >
                                  <option value="OpenClaw Sweeper">OpenClaw Sweeper (Vision)</option>
                                  <option value="Gemini 2.0 Flash">Gemini 2.0 Flash (Fast)</option>
                                  <option value="Gemini 1.5 Pro">Gemini 1.5 Pro (Reasoning)</option>
                                  <option value="Claude 3.5 Sonnet">Claude 3.5 Sonnet (Logic)</option>
                                </select>
                              </div>
                              <div className="space-y-4 pt-1">
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Creativity</label>
                                    <span className="text-xs font-mono font-semibold text-violet-600 dark:text-violet-400 tabular-nums">
                                      {(temperature * 100).toFixed(0)}%
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.1"
                                    disabled={isSystemAgent}
                                    className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-600 disabled:opacity-50"
                                    value={temperature}
                                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                                  />
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                                      <Smile size={13} className="text-zinc-400 dark:text-zinc-500" /> Humor
                                    </label>
                                    <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                      {Math.round(aiHumour * 100)}%
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.1"
                                    disabled={isSystemAgent}
                                    className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-600 disabled:opacity-50"
                                    value={aiHumour}
                                    onChange={(e) => setAiHumour(parseFloat(e.target.value))}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="lg:col-span-2 space-y-1.5 text-left">
                              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between">
                                <span>System instructions</span>
                                <Sparkles size={13} className="text-violet-500 dark:text-violet-400" />
                              </label>
                              <textarea
                                className="w-full h-56 px-3.5 py-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none leading-relaxed disabled:opacity-60"
                                placeholder="Give the agent specific instructions on how to behave..."
                                value={systemPrompt}
                                disabled={isSystemAgent}
                                onChange={(e) => setSystemPrompt(e.target.value)}
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'mailboxes' && (
            <div className="space-y-5">
              <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
                <ConfigureCardHeader
                  icon={<Mail size={16} />}
                  tone="indigo"
                  title="Connected mailboxes & inboxes"
                  description="Personal mailboxes connected by this user, along with shared department mailboxes they can access."
                  actions={
                    <div className="flex items-center flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('/workspace/settings/email-connections')}
                        className={CONFIGURE_SECONDARY_BTN}
                      >
                        <Globe size={13} /> All connections
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAccountModalOpen(true)}
                        className={CONFIGURE_PRIMARY_BTN}
                      >
                        <Plus size={13} /> Connect mailbox
                      </button>
                    </div>
                  }
                  className="pb-4 border-b border-zinc-200/80 dark:border-zinc-800"
                />

                {loadingAccounts ? (
                  <PageLoader variant="compact" label="Loading connected mailboxes..." className="py-12" />
                ) : memberAccounts.length === 0 ? (
                  <div className="py-10 text-center space-y-3 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                    <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                      <Mail size={18} />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">No mailboxes connected</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                        This member does not have any active personal or delegated shared mailboxes connected yet.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAccountModalOpen(true)}
                      className={CONFIGURE_PRIMARY_BTN}
                    >
                      <Plus size={13} /> Connect mailbox for {fullName}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {memberAccounts.map((acc) => {
                      const isTesting = testingAccId === acc.id;
                      const isSyncing = syncingAccId === acc.id;
                      return (
                        <div
                          key={acc.id}
                          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {acc.provider.toLowerCase() === 'gmail' || acc.email.includes('gmail.com') ? (
                              <div className="w-9 h-9 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center shrink-0 p-2">
                                <GmailLogo className="w-4 h-4" />
                              </div>
                            ) : acc.provider.toLowerCase() === 'outlook' || acc.email.includes('outlook.com') || acc.email.includes('office365.com') ? (
                              <div className="w-9 h-9 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center shrink-0 p-2">
                                <MicrosoftLogo className="w-4 h-4" />
                              </div>
                            ) : acc.provider.toLowerCase() === 'yahoo' || acc.email.includes('yahoo.com') ? (
                              <div className="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/25 flex items-center justify-center shrink-0 p-2">
                                <YahooLogo className="w-4 h-4" />
                              </div>
                            ) : acc.provider.toLowerCase() === 'icloud' || acc.email.includes('icloud.com') ? (
                              <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center shrink-0 p-2 text-zinc-900 dark:text-white">
                                <AppleLogo className="w-4 h-4" />
                              </div>
                            ) : acc.type === 'SHARED' ? (
                              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                                <Users size={16} />
                              </div>
                            ) : (
                              <div
                                className="w-9 h-9 rounded-lg flex items-center justify-center font-semibold text-white shrink-0"
                                style={{ backgroundColor: acc.color || '#4F46E5' }}
                              >
                                <Mail size={16} />
                              </div>
                            )}
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                                  {acc.name}
                                </span>
                                <Badge variant={acc.type === 'SHARED' ? 'purple' : 'zinc'} className="text-[11px] font-medium">
                                  {acc.type === 'SHARED' ? 'Shared delegated' : 'Personal user'}
                                </Badge>
                                <Badge variant={acc.status === 'CONNECTED' ? 'green' : 'amber'} className="text-[11px] font-medium">
                                  {acc.status}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap font-mono tabular-nums">
                                <span>{acc.email}</span>
                                <span>•</span>
                                <span>Provider: {acc.provider.toUpperCase()}</span>
                                <span>•</span>
                                <span>
                                  Last sync: {acc.lastSyncedAt ? new Date(acc.lastSyncedAt).toLocaleTimeString() : 'Never'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                setTestingAccId(acc.id);
                                try {
                                  const res = await InboxService.testConnection(acc.config, tenant?.id);
                                  if (res.success) toast.success(`Connection to ${acc.email} verified!`);
                                  else toast.error(res.message);
                                } catch (e: any) {
                                  toast.error(e.message || 'Connection test failed');
                                } finally {
                                  setTestingAccId(null);
                                }
                              }}
                              disabled={isTesting}
                              className={CONFIGURE_SECONDARY_BTN}
                            >
                              {isTesting ? 'Testing...' : 'Test'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setSyncingAccId(acc.id);
                                try {
                                  await InboxService.syncAccount(acc.id, tenant?.id);
                                  toast.success(`Synced ${acc.email}`);
                                  await loadMemberAccounts();
                                } catch (_) {
                                  toast.error('Sync failed');
                                } finally {
                                  setSyncingAccId(null);
                                }
                              }}
                              disabled={isSyncing}
                              className={CONFIGURE_SECONDARY_BTN}
                            >
                              <RefreshCw size={12} className={cn(isSyncing && 'animate-spin')} />
                              {isSyncing ? 'Syncing...' : 'Sync'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (confirm(`Disconnect ${acc.email} from ${fullName}?`)) {
                                  await InboxService.deleteAccount(acc.id, tenant?.id);
                                  toast.success('Mailbox disconnected.');
                                  await loadMemberAccounts();
                                }
                              }}
                              className="h-8 w-8 rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                              title="Disconnect / Revoke access"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'permissions' && (
            <PermissionsTab 
              memberId={member.id}
              assignedGroups={(member.permissionGroups || []) as any}
              onUpdate={(groupIds) => updateMember({ permissionGroups: groupIds })}
            />
          )}

          {activeTab === 'ai-access' && (
            <AIFeatureOverridesPanel 
              targetName={fullName}
              targetType={member.isSynthetic ? 'User' : 'User'}
              overrides={aiOverrides}
              onChange={setAiOverrides}
              onSave={handleSave}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'activity' && (
            <div className={cn(CONFIGURE_CARD, 'p-10 text-center space-y-3')}>
              <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 rounded-lg flex items-center justify-center mx-auto text-zinc-500 dark:text-zinc-400">
                <Activity size={18} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No activity yet</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Activity and event logs for this {member.isSynthetic ? 'agent' : 'person'} will appear here as they interact with the platform.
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
        title={`Delete ${member.isSynthetic ? 'Agent' : 'Person'}`}
        description={`Are you sure you want to delete "${fullName}"? This action cannot be undone and will permanently remove their access and history.`}
        isDeleting={isDeleting}
      />

      <OnboardingWizard 
        isOpen={isCloning}
        onClose={() => setIsCloning(false)}
        cloneFrom={member}
      />

      <CreateContractModal 
        isOpen={showContractModal}
        onClose={() => setShowContractModal(false)}
        memberId={id || ''}
        memberName={fullName || ''}
        onSuccess={() => {
          loadHrData();
        }}
      />

      <RequestLeaveModal 
        isOpen={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        memberId={id || ''}
        onSuccess={() => {
          loadHrData();
        }}
      />
      {/* Retrain Modal */}
      <Modal
        isOpen={isRetrainingOpen}
        onClose={() => setIsRetrainingOpen(false)}
        title={`Retrain Agent: ${firstName}`}
        size="lg"
      >
        <div className="space-y-5 py-1">
          {/* Step indicators */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
            <div className="flex items-center gap-5 flex-wrap">
              <span className={cn('text-xs font-medium', retrainStep === 'knowledge' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-zinc-500 dark:text-zinc-400')}>
                1. Knowledge connect
              </span>
              <span className={cn('text-xs font-medium', retrainStep === 'interview' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-zinc-500 dark:text-zinc-400')}>
                2. Training interview
              </span>
              <span className={cn('text-xs font-medium', retrainStep === 'compile' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-zinc-500 dark:text-zinc-400')}>
                3. Compilation
              </span>
            </div>
          </div>

          <div className="min-h-[300px]">
            {retrainStep === 'knowledge' && (
              <div className="space-y-3">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Select which Knowledge Base documents this agent should consult to operate.
                </p>
                <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  {kbArticles.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-8 bg-zinc-50/70 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                      No articles found. Add some in the Knowledge Base module first.
                    </p>
                  ) : (
                    kbArticles.map(art => {
                      const isSelected = retrainKbIds.includes(art.id);
                      return (
                        <button
                          type="button"
                          key={art.id}
                          onClick={() => {
                            const newIds = isSelected 
                              ? retrainKbIds.filter(id => id !== art.id)
                              : [...retrainKbIds, art.id];
                            setRetrainKbIds(newIds);
                          }}
                          className={cn(
                            'w-full p-3.5 rounded-lg border text-left flex items-start justify-between transition-colors cursor-pointer',
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                              : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
                          )}
                        >
                          <div className="text-left min-w-0">
                            <span className="text-[11px] font-medium text-indigo-600 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/15 px-2 py-0.5 rounded-md mr-2">
                              {art.category}
                            </span>
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{art.title}</span>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-relaxed">{art.content}</p>
                          </div>
                          <div className={cn(
                            'h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ml-4',
                            isSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-zinc-300 dark:border-zinc-700'
                          )}>
                            {isSelected && <Check size={12} />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {retrainStep === 'interview' && (
              <div className="space-y-3">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Answer the AI-generated questions to program your agent's behavior.
                </p>
                {loadingRetrainQuestions ? (
                  <PageLoader variant="compact" label="AI is generating questions..." className="py-16" />
                ) : (
                  <div className="space-y-4 max-h-[280px] overflow-y-auto pr-1">
                    {retrainQuestions.map((q, idx) => (
                      <div key={idx} className="space-y-1.5 text-left">
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">{q}</label>
                        <textarea
                          className="w-full h-20 px-3 py-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none leading-relaxed"
                          value={retrainAnswers[idx] || ''}
                          onChange={(e) => {
                            const newAnswers = [...retrainAnswers];
                            newAnswers[idx] = e.target.value;
                            setRetrainAnswers(newAnswers);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {retrainStep === 'compile' && (
              <div className="space-y-3">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Review the system instructions compiled by Gemini.
                </p>
                {loadingRetrainCompile ? (
                  <PageLoader variant="compact" label="Compiling directives..." className="py-16" />
                ) : (
                  <div className="space-y-1.5 text-left">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Directives</label>
                    <textarea
                      className="w-full h-48 px-3.5 py-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-none leading-relaxed"
                      value={compiledRetrainPrompt}
                      onChange={(e) => setCompiledRetrainPrompt(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-between items-center pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              className={CONFIGURE_SECONDARY_BTN}
              onClick={() => {
                if (retrainStep === 'interview') setRetrainStep('knowledge');
                else if (retrainStep === 'compile') setRetrainStep('interview');
                else setIsRetrainingOpen(false);
              }}
              disabled={isSaving}
            >
              {retrainStep === 'knowledge' ? 'Cancel' : 'Back'}
            </button>

            <button
              type="button"
              className={CONFIGURE_PRIMARY_BTN}
              onClick={retrainStep === 'compile' ? handleConfirmRetrain : handleNextRetrain}
              disabled={isSaving || loadingRetrainQuestions || loadingRetrainCompile}
            >
              {(isSaving || loadingRetrainQuestions || loadingRetrainCompile) && (
                <AuroraSpinner className="h-3.5 w-3.5 text-white" />
              )}
              {retrainStep === 'compile' ? 'Deploy & Save' : 'Continue'}
            </button>
          </div>
        </div>
      </Modal>

      <InboxAccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        onAccountAdded={async (newAcc) => {
          setIsAccountModalOpen(false);
          toast.success(`Mailbox ${newAcc.email} connected.`);
          await loadMemberAccounts();
        }}
      />
    </>
  );
};
