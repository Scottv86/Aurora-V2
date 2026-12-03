import React, { useState, useEffect, useMemo } from 'react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../../../components/UI/AuroraModal';
import {
  Headset,
  Save,
  Clock,
  ShieldAlert,
  Bot,
  Users,
  CheckCircle2,
  PhoneCall,
  Sliders,
  ExternalLink,
  RefreshCw,
  Sparkles,
  ArrowRight,
  ListTodo,
  ListOrdered,
  Plus,
  Trash2,
  Edit2,
  Search,
  AlertTriangle,
  Layers,
  MessageSquare,
  HelpCircle,
  Calendar,
  Zap,
  Star,
  Timer,
  Globe,
  ShieldCheck,
  Copy,
  HeartHandshake,
  X,
} from 'lucide-react';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import { toast } from 'sonner';
import { cn, slugify } from '../../../lib/utils';
import { usePlatform } from '../../../context/PlatformContext';
import { ServiceDeskService } from '../../../services/serviceDeskService';
import {
  ServiceDeskTenantSettings,
  DEFAULT_SERVICE_DESK_TENANT_SETTINGS,
  ServiceDeskAllocationMode,
  ServiceDeskFeedbackCase,
  ServiceDeskCannedResponse
} from '../../../types/serviceDesk';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageLoader } from '../../../components/UI/PageLoader';

const SUB_NAV_ITEMS: SettingsSubNavItem[] = [
  { id: 'general', label: 'General & SLAs', icon: Clock, description: 'Response targets, concurrency & alerts' },
  { id: 'queues', label: 'Queues & Dispatch', icon: ListOrdered, description: 'Manage service queues, SLAs & routing' },
  { id: 'business_hours', label: 'Hours & Schedules', icon: Calendar, description: 'Operating times, timezones & off-hours' },
  { id: 'canned_responses', label: 'Canned Responses', icon: Zap, description: 'Quick-reply macros & dynamic snippets' },
  { id: 'feedback_loop', label: 'Feedback & Closed Loop', icon: Star, description: 'CSAT surveys & customer remediation SLA' },
  { id: 'inactivity', label: 'Inactivity & Ghosting', icon: Timer, description: 'Idle warnings & auto-close timers' },
  { id: 'widget', label: 'Chat Widget & Embed', icon: Globe, description: 'Launcher design, pre-chat intake & script' },
  { id: 'routing', label: 'Routing & Allocation', icon: Users, description: 'AI vs human routing & queue fallback' },
  { id: 'wrap_up', label: 'Wrap-Up & ACW', icon: CheckCircle2, description: 'Disposition codes, ACW timers & auto-fill' },
  { id: 'ai_guardrails', label: 'AI & HITL Guardrails', icon: Bot, description: 'Confidence thresholds & approvals' },
  { id: 'telephony', label: 'Telephony & Voice', icon: PhoneCall, description: 'Inbound lines, recording & greetings' },
  { id: 'security', label: 'Security & PII', icon: ShieldCheck, description: 'PII masking & data retention policy' }
];

const QUEUE_ICONS = [
  { id: 'MessageSquare', label: 'Chat / Inquiries', icon: MessageSquare },
  { id: 'PhoneCall', label: 'Voice / Telephony', icon: PhoneCall },
  { id: 'ShieldAlert', label: 'Escalations / Urgent', icon: ShieldAlert },
  { id: 'Bot', label: 'AI Assistant', icon: Bot },
  { id: 'Users', label: 'Team / Support', icon: Users },
  { id: 'HelpCircle', label: 'General Help', icon: HelpCircle }
];

const TIMEZONE_OPTIONS = [
  { value: 'Australia/Adelaide', label: 'Adelaide (ACST/ACDT UTC+9:30/10:30)' },
  { value: 'Australia/Sydney', label: 'Sydney / Melbourne (AEST/AEDT UTC+10/11)' },
  { value: 'Australia/Brisbane', label: 'Brisbane (AEST UTC+10)' },
  { value: 'Australia/Perth', label: 'Perth (AWST UTC+8)' },
  { value: 'America/New_York', label: 'New York (EST/EDT UTC-5/4)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT UTC-8/7)' },
  { value: 'Europe/London', label: 'London (GMT/BST UTC+0/1)' },
  { value: 'UTC', label: 'Universal Time (UTC)' }
];

export const ServiceDeskSettings: React.FC = () => {
  const { tenant } = usePlatform();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'general';
  const [activeTab, setActiveTab] = useState<string>(currentTab);

  const [settings, setSettings] = useState<ServiceDeskTenantSettings>(DEFAULT_SERVICE_DESK_TENANT_SETTINGS);
  const [_isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Queues Management State
  const [queues, setQueues] = useState<any[]>([]);
  const [isQueuesLoading, setIsQueuesLoading] = useState(false);
  const [queueSearch, setQueueSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'AI_FIRST' | 'HUMAN_FIRST'>('ALL');
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [queueFormData, setQueueFormData] = useState({
    name: '',
    slug: '',
    description: '',
    slaMinutes: 15,
    priority: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT',
    targetAssigneeType: 'AI_FIRST' as 'AI_FIRST' | 'HUMAN_FIRST' | 'HYBRID_CO_PILOT',
    iconName: 'MessageSquare',
    status: 'PUBLISHED' as 'PUBLISHED' | 'DRAFT'
  });
  const [isSavingQueue, setIsSavingQueue] = useState(false);
  const [deleteConfirmQueue, setDeleteConfirmQueue] = useState<any | null>(null);
  const [isDeletingQueue, setIsDeletingQueue] = useState(false);

  // Canned Responses State
  const [cannedResponses, setCannedResponses] = useState<ServiceDeskCannedResponse[]>([]);
  const [isCannedLoading, setIsCannedLoading] = useState(false);
  const [cannedSearch, setCannedSearch] = useState('');
  const [cannedCategory, setCannedCategory] = useState<string>('ALL');
  const [isCannedModalOpen, setIsCannedModalOpen] = useState(false);
  const [editingCannedId, setEditingCannedId] = useState<string | null>(null);
  const [cannedFormData, setCannedFormData] = useState({
    shortcut: '',
    title: '',
    content: '',
    category: 'General',
    isShared: true
  });
  const [isSavingCanned, setIsSavingCanned] = useState(false);
  const [deleteConfirmCanned, setDeleteConfirmCanned] = useState<ServiceDeskCannedResponse | null>(null);

  // Customer Feedback Loop State
  const [feedbackCases, setFeedbackCases] = useState<ServiceDeskFeedbackCase[]>([]);
  const [isFeedbackLoading, setIsFeedbackLoading] = useState(false);
  const [feedbackStats, setFeedbackStats] = useState<any>({
    total: 0,
    pendingOutreach: 0,
    inRemediation: 0,
    closedLoopResolved: 0,
    avgScore: 5.0,
    slaComplianceRate: 100
  });
  const [feedbackFilter, setFeedbackFilter] = useState<string>('ALL');
  const [activeRemediationModalCase, setActiveRemediationModalCase] = useState<ServiceDeskFeedbackCase | null>(null);
  const [remediationFormData, setRemediationFormData] = useState({
    status: 'RESOLVED_CLOSED_LOOP' as any,
    rootCauseCategory: 'SERVICE_DELAY',
    remediationAction: 'PHONE_OUTREACH',
    remediationNotes: ''
  });
  const [isSavingRemediation, setIsSavingRemediation] = useState(false);

  // New Holiday Modal State
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');

  // Synchronize Tab with URL
  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [searchParams]);

  // Load General Settings
  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const loaded = await ServiceDeskService.getSettings(tenant?.id);
        if (isMounted) {
          setSettings({
            ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS,
            ...loaded,
            businessHours: {
              ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS.businessHours,
              ...(loaded.businessHours || {})
            },
            inactivity: {
              ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS.inactivity,
              ...(loaded.inactivity || {})
            },
            feedbackLoop: {
              ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS.feedbackLoop,
              ...(loaded.feedbackLoop || {})
            },
            widget: {
              ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS.widget,
              ...(loaded.widget || {})
            },
            security: {
              ...DEFAULT_SERVICE_DESK_TENANT_SETTINGS.security,
              ...(loaded.security || {})
            }
          });
          setIsDirty(false);
        }
      } catch (err: any) {
        console.error('Failed to load Service Desk settings:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [tenant?.id]);

  // Load Queues
  const loadQueues = async () => {
    setIsQueuesLoading(true);
    try {
      const loaded = await ServiceDeskService.listQueues(tenant?.id);
      setQueues(Array.isArray(loaded) ? loaded : []);
    } catch (err: any) {
      console.error('Failed to fetch queues:', err);
    } finally {
      setIsQueuesLoading(false);
    }
  };

  // Load Canned Responses
  const loadCannedResponses = async () => {
    setIsCannedLoading(true);
    try {
      const loaded = await ServiceDeskService.getCannedResponses(tenant?.id);
      setCannedResponses(Array.isArray(loaded) ? loaded : []);
    } catch (err: any) {
      console.error('Failed to load canned responses:', err);
    } finally {
      setIsCannedLoading(false);
    }
  };

  // Load Feedback Cases & Stats
  const loadFeedbackData = async () => {
    setIsFeedbackLoading(true);
    try {
      const [cases, stats] = await Promise.all([
        ServiceDeskService.getFeedbackCases({}, tenant?.id),
        ServiceDeskService.getFeedbackStats(tenant?.id)
      ]);
      setFeedbackCases(Array.isArray(cases) ? cases : []);
      if (stats) setFeedbackStats(stats);
    } catch (err: any) {
      console.error('Failed to load feedback cases:', err);
    } finally {
      setIsFeedbackLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'queues') loadQueues();
    if (activeTab === 'canned_responses') loadCannedResponses();
    if (activeTab === 'feedback_loop') loadFeedbackData();
  }, [activeTab, tenant?.id]);

  const handleChange = <K extends keyof ServiceDeskTenantSettings>(key: K, value: ServiceDeskTenantSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleNestedChange = <
    K extends 'businessHours' | 'inactivity' | 'feedbackLoop' | 'widget' | 'security',
    SubK extends keyof ServiceDeskTenantSettings[K]
  >(
    section: K,
    key: SubK,
    value: ServiceDeskTenantSettings[K][SubK]
  ) => {
    setSettings(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value
      }
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const saved = await ServiceDeskService.updateSettings(settings, tenant?.id);
      setSettings(prev => ({
        ...prev,
        ...saved
      }));
      setIsDirty(false);
      toast.success('Service Desk settings saved successfully');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  // Queue Handlers
  const handleOpenCreateQueue = () => {
    setEditingQueueId(null);
    setQueueFormData({
      name: '',
      slug: '',
      description: '',
      slaMinutes: 15,
      priority: 'MEDIUM',
      targetAssigneeType: 'AI_FIRST',
      iconName: 'MessageSquare',
      status: 'PUBLISHED'
    });
    setIsQueueModalOpen(true);
  };

  const handleOpenEditQueue = (queue: any) => {
    setEditingQueueId(queue.id);
    const cfg = queue.queueConfig || {};
    setQueueFormData({
      name: queue.name || '',
      slug: queue.slug || '',
      description: queue.description || '',
      slaMinutes: cfg.slaMinutes || 15,
      priority: cfg.priority || 'MEDIUM',
      targetAssigneeType: cfg.targetAssigneeType || 'AI_FIRST',
      iconName: queue.iconName || 'MessageSquare',
      status: queue.status || 'PUBLISHED'
    });
    setIsQueueModalOpen(true);
  };

  const handleSaveQueueModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queueFormData.name.trim()) {
      toast.error('Queue name is required');
      return;
    }

    setIsSavingQueue(true);
    try {
      const existingQueue = editingQueueId ? queues.find(q => q.id === editingQueueId) : null;
      const slug = queueFormData.slug.trim() || slugify(queueFormData.name);

      const queueRecord = {
        ...(existingQueue || {}),
        id: editingQueueId || `queue-${slug}-${Date.now()}`,
        name: queueFormData.name.trim(),
        slug,
        description: queueFormData.description.trim(),
        iconName: queueFormData.iconName,
        status: queueFormData.status,
        isGlobal: true,
        queueConfig: {
          ...(existingQueue?.queueConfig || {}),
          slaMinutes: Number(queueFormData.slaMinutes) || 15,
          priority: queueFormData.priority,
          targetAssigneeType: queueFormData.targetAssigneeType
        }
      };

      await ServiceDeskService.upsertQueue(queueRecord, tenant?.id);
      toast.success(editingQueueId ? 'Queue updated successfully' : 'New queue created');
      setIsQueueModalOpen(false);
      await loadQueues();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save queue');
    } finally {
      setIsSavingQueue(false);
    }
  };

  const handleDeleteQueue = async () => {
    if (!deleteConfirmQueue) return;
    setIsDeletingQueue(true);
    try {
      await ServiceDeskService.deleteQueue(deleteConfirmQueue.id, tenant?.id);
      toast.success(`Queue "${deleteConfirmQueue.name}" deleted`);
      setDeleteConfirmQueue(null);
      await loadQueues();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete queue');
    } finally {
      setIsDeletingQueue(false);
    }
  };

  // Canned Response Handlers
  const handleOpenCreateCanned = () => {
    setEditingCannedId(null);
    setCannedFormData({
      shortcut: '',
      title: '',
      content: '',
      category: 'General',
      isShared: true
    });
    setIsCannedModalOpen(true);
  };

  const handleOpenEditCanned = (item: ServiceDeskCannedResponse) => {
    setEditingCannedId(item.id);
    setCannedFormData({
      shortcut: item.shortcut,
      title: item.title,
      content: item.content,
      category: item.category,
      isShared: item.isShared
    });
    setIsCannedModalOpen(true);
  };

  const handleSaveCannedModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cannedFormData.shortcut.trim() || !cannedFormData.content.trim()) {
      toast.error('Shortcut and content are required');
      return;
    }

    setIsSavingCanned(true);
    try {
      await ServiceDeskService.upsertCannedResponse(cannedFormData, tenant?.id);
      toast.success(editingCannedId ? 'Canned response updated' : 'New canned macro created');
      setIsCannedModalOpen(false);
      await loadCannedResponses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save canned response');
    } finally {
      setIsSavingCanned(false);
    }
  };

  const handleDeleteCanned = async () => {
    if (!deleteConfirmCanned) return;
    try {
      await ServiceDeskService.deleteCannedResponse(deleteConfirmCanned.id, tenant?.id);
      toast.success(`Macro "${deleteConfirmCanned.shortcut}" deleted`);
      setDeleteConfirmCanned(null);
      await loadCannedResponses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete macro');
    }
  };

  // Closed Loop Remediation Handlers
  const handleOpenRemediationModal = (c: ServiceDeskFeedbackCase) => {
    setActiveRemediationModalCase(c);
    setRemediationFormData({
      status: c.status === 'NEW_UNASSIGNED' || c.status === 'IN_REVIEW' ? 'REMEDIATION_OFFERED' : c.status,
      rootCauseCategory: c.rootCauseCategory || 'SERVICE_DELAY',
      remediationAction: c.remediationAction || 'PHONE_OUTREACH',
      remediationNotes: c.remediationNotes || ''
    });
  };

  const handleSaveRemediation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRemediationModalCase) return;

    setIsSavingRemediation(true);
    try {
      await ServiceDeskService.updateFeedbackCase(
        activeRemediationModalCase.id,
        remediationFormData,
        tenant?.id
      );
      toast.success('Customer remediation recorded & case updated');
      setActiveRemediationModalCase(null);
      await loadFeedbackData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update feedback case');
    } finally {
      setIsSavingRemediation(false);
    }
  };

  // Holiday Calendar Handlers
  const handleAddHoliday = () => {
    if (!newHolidayName.trim() || !newHolidayDate) {
      toast.error('Holiday name and date are required');
      return;
    }
    const updated = [
      ...settings.businessHours.holidays,
      { id: `h-${Date.now()}`, name: newHolidayName.trim(), date: newHolidayDate }
    ];
    handleNestedChange('businessHours', 'holidays', updated);
    setNewHolidayName('');
    setNewHolidayDate('');
    toast.success('Holiday added');
  };

  const handleRemoveHoliday = (id: string) => {
    const updated = settings.businessHours.holidays.filter(h => h.id !== id);
    handleNestedChange('businessHours', 'holidays', updated);
  };

  // Filtered Queues & Stats
  const filteredQueues = useMemo(() => {
    return queues.filter(q => {
      const matchesSearch =
        q.name?.toLowerCase().includes(queueSearch.toLowerCase()) ||
        q.slug?.toLowerCase().includes(queueSearch.toLowerCase()) ||
        q.description?.toLowerCase().includes(queueSearch.toLowerCase());
      if (!matchesSearch) return false;

      const assigneeType = q.queueConfig?.targetAssigneeType || 'AI_FIRST';
      if (queueFilter === 'AI_FIRST' && assigneeType !== 'AI_FIRST') return false;
      if (queueFilter === 'HUMAN_FIRST' && assigneeType === 'AI_FIRST') return false;
      return true;
    });
  }, [queues, queueSearch, queueFilter]);

  const queueStats = useMemo(() => {
    const total = queues.length;
    const aiFirst = queues.filter(q => (q.queueConfig?.targetAssigneeType || 'AI_FIRST') === 'AI_FIRST').length;
    const humanFirst = total - aiFirst;
    const avgSla = total > 0
      ? Math.round(queues.reduce((acc, q) => acc + (q.queueConfig?.slaMinutes || 15), 0) / total)
      : 15;
    return { total, aiFirst, humanFirst, avgSla };
  }, [queues]);

  // Filtered Canned Responses
  const filteredCanned = useMemo(() => {
    return cannedResponses.filter(c => {
      const matchesSearch =
        c.shortcut?.toLowerCase().includes(cannedSearch.toLowerCase()) ||
        c.title?.toLowerCase().includes(cannedSearch.toLowerCase()) ||
        c.content?.toLowerCase().includes(cannedSearch.toLowerCase());
      if (!matchesSearch) return false;
      if (cannedCategory !== 'ALL' && c.category !== cannedCategory) return false;
      return true;
    });
  }, [cannedResponses, cannedSearch, cannedCategory]);

  // Filtered Feedback Cases
  const filteredFeedback = useMemo(() => {
    return feedbackCases.filter(c => {
      if (feedbackFilter === 'PENDING' && c.status !== 'NEW_UNASSIGNED' && c.status !== 'IN_REVIEW') return false;
      if (feedbackFilter === 'REMEDIATION' && c.status !== 'OUTREACH_SCHEDULED' && c.status !== 'REMEDIATION_OFFERED') return false;
      if (feedbackFilter === 'RESOLVED' && c.status !== 'RESOLVED_CLOSED_LOOP') return false;
      return true;
    });
  }, [feedbackCases, feedbackFilter]);

  const renderQueueIcon = (iconName?: string) => {
    switch (iconName) {
      case 'PhoneCall':
        return <PhoneCall className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'ShieldAlert':
        return <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
      case 'Bot':
        return <Bot className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
      case 'Users':
        return <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'HelpCircle':
        return <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      default:
        return <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  const copyWidgetScript = () => {
    const scriptTag = `<script src="${window.location.origin}/widget.js" data-tenant-id="${tenant?.id || 'demo'}" async></script>`;
    navigator.clipboard.writeText(scriptTag);
    toast.success('Widget embed code copied to clipboard!');
  };

  const textareaCls = cn(CONFIGURE_INPUT, 'h-auto py-2 resize-none');
  const toggleTileCls =
    'flex items-center justify-between gap-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer';
  const checkboxCls =
    'w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 accent-indigo-600 cursor-pointer shrink-0';

  return (
    <SettingsSubNavLayout
      title="Service Desk Settings"
      description="Omnichannel contact center configurations, SLAs, business hours, quick reply macros, and closed-loop feedback processes."
      items={SUB_NAV_ITEMS}
      activeId={activeTab}
      onTabChange={handleTabChange}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/workspace/apps/service-desk')}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Headset size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Open Service Desk</span>
            <ExternalLink size={12} className="opacity-60" />
          </button>

          {activeTab !== 'queues' && activeTab !== 'canned_responses' && activeTab !== 'feedback_loop' && (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || !isDirty}
              className={cn(
                CONFIGURE_PRIMARY_BTN,
                !isDirty && 'cursor-not-allowed'
              )}
            >
              {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="w-full space-y-6">
        {/* =====================================================================
            TAB 1: GENERAL & SLAS
            ===================================================================== */}
        {activeTab === 'general' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Clock size={16} />}
                tone="indigo"
                title="Service Level Agreements (SLAs)"
                description="Set target response thresholds for chat conversations and inbound customer requests."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Default first response target (minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={settings.defaultSlaTargetMinutes}
                    onChange={e => handleChange('defaultSlaTargetMinutes', parseInt(e.target.value) || 15)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                    Interactions exceeding this handle time without an operator turn will flag as SLA Breached.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Breach warning window (minutes prior)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={settings.slaBreachWarningMinutes}
                    onChange={e => handleChange('slaBreachWarningMinutes', parseInt(e.target.value) || 5)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                    Warning pill appears in the queue when an interaction is within this window of breach.
                  </span>
                </div>
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Sliders size={16} />}
                tone="indigo"
                title="Operator Workload & Alerts"
                description="Control simultaneous conversation limits and audio/visual desktop notifications."
              />

              <div className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Max concurrent chats per operator
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={settings.maxConcurrentChatsPerOperator}
                    onChange={e => handleChange('maxConcurrentChatsPerOperator', parseInt(e.target.value) || 3)}
                    className={cn(CONFIGURE_INPUT, 'w-48 tabular-nums')}
                  />
                </div>

                <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Audible Sound Alerts</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Play ringing sound on inbound voice calls and ping on customer chat replies</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.enableSoundAlerts}
                      onChange={e => handleChange('enableSoundAlerts', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Browser Desktop Notifications</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Trigger system notifications when an interaction is assigned while app is minimized</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.enableBrowserNotifications}
                      onChange={e => handleChange('enableBrowserNotifications', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 2: QUEUES & DISPATCH
            ===================================================================== */}
        {activeTab === 'queues' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total queues</div>
                <div className="text-2xl font-semibold text-zinc-900 dark:text-white mt-1 tabular-nums">{queueStats.total}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Dispatched contact lines</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">AI first</div>
                <div className="text-2xl font-semibold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{queueStats.aiFirst}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Autonomous intake triage</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-amber-600 dark:text-amber-400">Human escalations</div>
                <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{queueStats.humanFirst}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Direct operator dispatch</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-blue-600 dark:text-blue-400">Avg SLA target</div>
                <div className="text-2xl font-semibold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">{queueStats.avgSla}m</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">First response commitment</div>
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<ListOrdered size={16} />}
                tone="indigo"
                title="Service Desk Queues & Dispatches"
                description="Manage service queues, response SLAs, assignment policies, and contact channels."
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => navigate('/workspace/settings/platform-modules/queues-management')}
                      className={CONFIGURE_SECONDARY_BTN}
                    >
                      <Layers size={13} className="text-indigo-600 dark:text-indigo-400" />
                      <span>Queue Studio</span>
                      <ExternalLink size={11} className="opacity-60" />
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenCreateQueue}
                      className={CONFIGURE_PRIMARY_BTN}
                    >
                      <Plus size={14} />
                      <span>New Queue</span>
                    </button>
                  </>
                }
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                <div className="relative flex-1 max-w-sm">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                  <input
                    type="text"
                    value={queueSearch}
                    onChange={e => setQueueSearch(e.target.value)}
                    placeholder="Search queues by name or slug..."
                    className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
                  />
                  {queueSearch && (
                    <button
                      type="button"
                      onClick={() => setQueueSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setQueueFilter('ALL')}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer tabular-nums",
                      queueFilter === 'ALL'
                        ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-2xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    All ({queues.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueFilter('AI_FIRST')}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer tabular-nums",
                      queueFilter === 'AI_FIRST'
                        ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    AI First ({queueStats.aiFirst})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueFilter('HUMAN_FIRST')}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer tabular-nums",
                      queueFilter === 'HUMAN_FIRST'
                        ? "bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-400 shadow-2xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    Human Escalation ({queueStats.humanFirst})
                  </button>
                </div>
              </div>

              {isQueuesLoading ? (
                <PageLoader variant="compact" label="Loading queues..." className="py-12" />
              ) : filteredQueues.length === 0 ? (
                <div className="py-12 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                  <ListOrdered size={28} className="mx-auto text-zinc-400 dark:text-zinc-600 mb-2 opacity-60" />
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">No queues found</p>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {filteredQueues.map(queue => {
                    const cfg = queue.queueConfig || {};
                    const isAiFirst = (cfg.targetAssigneeType || 'AI_FIRST') === 'AI_FIRST';
                    const priority = cfg.priority || 'MEDIUM';
                    const slaMinutes = cfg.slaMinutes || 15;

                    return (
                      <div
                        key={queue.id}
                        className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-indigo-500/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                            {renderQueueIcon(queue.iconName)}
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                                {queue.name}
                              </span>
                              <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                                {queue.slug || queue.id}
                              </span>
                              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 px-2 py-0.5 rounded-full">
                                {queue.status === 'DRAFT' ? 'Draft' : 'Published'}
                              </span>
                            </div>

                            {queue.description && (
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                                {queue.description}
                              </p>
                            )}

                            <div className="flex items-center gap-2 pt-1 flex-wrap">
                              <span
                                className={cn(
                                  "text-[11px] font-medium px-2 py-0.5 rounded-md border flex items-center gap-1",
                                  isAiFirst
                                    ? "bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-200/80 dark:border-violet-500/20"
                                    : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20"
                                )}
                              >
                                {isAiFirst ? <Bot size={11} /> : <Users size={11} />}
                                {isAiFirst ? 'AI Assistant First' : 'Human Operator First'}
                              </span>

                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20 flex items-center gap-1 tabular-nums">
                                <Clock size={11} />
                                {slaMinutes >= 60 ? `${slaMinutes / 60}h SLA` : `${slaMinutes}m SLA`}
                              </span>

                              <span
                                className={cn(
                                  "text-[11px] font-medium px-2 py-0.5 rounded-md border",
                                  priority === 'URGENT'
                                    ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/20"
                                    : priority === 'HIGH'
                                    ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20"
                                    : "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200/80 dark:border-indigo-500/20"
                                )}
                              >
                                {priority.charAt(0) + priority.slice(1).toLowerCase()} Priority
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditQueue(queue)}
                            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Edit Queue Configuration"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/workspace/settings/platform-modules/queues-management', { state: { queueId: queue.id } })}
                            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Open in Full Queue Studio"
                          >
                            <ExternalLink size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmQueue(queue)}
                            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Delete Queue"
                          >
                            <Trash2 size={13} />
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

        {/* =====================================================================
            TAB 3: BUSINESS HOURS & SCHEDULES
            ===================================================================== */}
        {activeTab === 'business_hours' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Calendar size={16} />}
                tone="indigo"
                title="Operating Schedules & Timezone"
                description="Define when your live human contact center is open and how after-hours inquiries are handled."
                actions={
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Enforce schedule</span>
                    <input
                      type="checkbox"
                      checked={settings.businessHours.enabled}
                      onChange={e => handleNestedChange('businessHours', 'enabled', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                }
              />

              <div className="pt-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Operating timezone
                </label>
                <select
                  value={settings.businessHours.timezone}
                  onChange={e => handleNestedChange('businessHours', 'timezone', e.target.value)}
                  className={cn(CONFIGURE_SELECT, 'w-full sm:w-80')}
                >
                  {TIMEZONE_OPTIONS.map(tz => (
                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                  ))}
                </select>
              </div>

              {/* Weekly Schedules Grid */}
              <div className="space-y-2 pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">Weekly schedule</div>
                {settings.businessHours.schedules.map((sched, idx) => (
                  <div
                    key={sched.day}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={sched.enabled}
                        onChange={e => {
                          const updated = [...settings.businessHours.schedules];
                          updated[idx] = { ...updated[idx], enabled: e.target.checked };
                          handleNestedChange('businessHours', 'schedules', updated);
                        }}
                        className={checkboxCls}
                      />
                      <span className="font-medium capitalize text-zinc-800 dark:text-zinc-200 w-24">
                        {sched.day}
                      </span>
                    </div>

                    {sched.enabled ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={sched.openTime}
                          onChange={e => {
                            const updated = [...settings.businessHours.schedules];
                            updated[idx] = { ...updated[idx], openTime: e.target.value };
                            handleNestedChange('businessHours', 'schedules', updated);
                          }}
                          className="h-8 px-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 tabular-nums"
                        />
                        <span className="text-zinc-500 dark:text-zinc-400">to</span>
                        <input
                          type="time"
                          value={sched.closeTime}
                          onChange={e => {
                            const updated = [...settings.businessHours.schedules];
                            updated[idx] = { ...updated[idx], closeTime: e.target.value };
                            handleNestedChange('businessHours', 'schedules', updated);
                          }}
                          className="h-8 px-2 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 tabular-nums"
                        />
                      </div>
                    ) : (
                      <span className="text-zinc-500 dark:text-zinc-400 font-medium italic pr-4">Closed</span>
                    )}
                  </div>
                ))}
              </div>

              {/* Off-Hours Strategy */}
              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Off-hours handling policy</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'AI_CONCIERGE',
                      label: '24/7 AI Concierge',
                      desc: 'AI handles customer inquiries and takes callback notes.',
                      icon: Bot
                    },
                    {
                      id: 'AUTO_RESPONDER',
                      label: 'Auto-Responder',
                      desc: 'Sends custom out-of-office notification with hours.',
                      icon: MessageSquare
                    },
                    {
                      id: 'TICKET_LEAD',
                      label: 'Intake Ticket Form',
                      desc: 'Prompts visitor to create a formal offline support ticket.',
                      icon: ListTodo
                    }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleNestedChange('businessHours', 'offHoursStrategy', opt.id as any)}
                      className={cn(
                        "p-3.5 rounded-lg border text-left text-xs transition-colors cursor-pointer flex flex-col justify-between",
                        settings.businessHours.offHoursStrategy === opt.id
                          ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-500 text-zinc-900 dark:text-white ring-1 ring-indigo-500/20"
                          : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700"
                      )}
                    >
                      <div>
                        <div className="font-semibold mb-1">{opt.label}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">{opt.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="pt-2">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Off-hours notice message
                  </label>
                  <textarea
                    rows={2}
                    value={settings.businessHours.offHoursMessage}
                    onChange={e => handleNestedChange('businessHours', 'offHoursMessage', e.target.value)}
                    className={textareaCls}
                  />
                </div>
              </div>

              {/* Holiday Calendar */}
              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Holiday closure exceptions</span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Holiday Name (e.g. Boxing Day)"
                    value={newHolidayName}
                    onChange={e => setNewHolidayName(e.target.value)}
                    className={cn(CONFIGURE_INPUT, 'flex-1 min-w-[160px]')}
                  />
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={e => setNewHolidayDate(e.target.value)}
                    className={cn(CONFIGURE_INPUT, 'w-auto tabular-nums')}
                  />
                  <button
                    type="button"
                    onClick={handleAddHoliday}
                    className={cn(CONFIGURE_SECONDARY_BTN, 'h-9 shrink-0')}
                  >
                    Add Holiday
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {settings.businessHours.holidays.map(h => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-white">{h.name}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">{h.date}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveHoliday(h.id)}
                        className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 4: CANNED RESPONSES & QUICK REPLY MACROS
            ===================================================================== */}
        {activeTab === 'canned_responses' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Zap size={16} />}
                tone="indigo"
                title="Canned Responses & Quick Macros"
                description={
                  <>
                    Pre-composed standard snippets operators can trigger with{' '}
                    <code className="text-indigo-600 dark:text-indigo-400 font-mono font-semibold">/slash</code>{' '}
                    commands in the chat composer.
                  </>
                }
                actions={
                  <button
                    type="button"
                    onClick={handleOpenCreateCanned}
                    className={CONFIGURE_PRIMARY_BTN}
                  >
                    <Plus size={14} />
                    <span>New Macro</span>
                  </button>
                }
              />

              {/* Search & Filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                <div className="relative flex-1 max-w-sm">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                  <input
                    type="text"
                    value={cannedSearch}
                    onChange={e => setCannedSearch(e.target.value)}
                    placeholder="Search by /shortcut or keyword..."
                    className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
                  />
                  {cannedSearch && (
                    <button
                      type="button"
                      onClick={() => setCannedSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs self-start sm:self-auto overflow-x-auto">
                  {['ALL', 'General', 'Support', 'Billing', 'Technical'].map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCannedCategory(cat)}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap",
                        cannedCategory === cat
                          ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-2xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      {cat === 'ALL' ? 'All' : cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Tokens Legend */}
              <div className="p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/20 text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center gap-2 flex-wrap">
                <span className="font-medium text-indigo-700 dark:text-indigo-400">Supported merge tokens:</span>
                <span className="font-mono bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 px-1.5 py-0.5 rounded text-zinc-700 dark:text-zinc-300">&#123;&#123;customerName&#125;&#125;</span>
                <span className="font-mono bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 px-1.5 py-0.5 rounded text-zinc-700 dark:text-zinc-300">&#123;&#123;operatorName&#125;&#125;</span>
                <span className="font-mono bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 px-1.5 py-0.5 rounded text-zinc-700 dark:text-zinc-300">&#123;&#123;siteName&#125;&#125;</span>
                <span className="font-mono bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 px-1.5 py-0.5 rounded text-zinc-700 dark:text-zinc-300">&#123;&#123;ticketId&#125;&#125;</span>
              </div>

              {/* Macro Cards */}
              {isCannedLoading ? (
                <PageLoader variant="compact" label="Loading macros..." className="py-12" />
              ) : filteredCanned.length === 0 ? (
                <div className="py-12 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                  <Zap size={28} className="mx-auto text-zinc-400 dark:text-zinc-600 mb-2 opacity-60" />
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">No canned macros match your filter</p>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {filteredCanned.map(item => (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-indigo-500/30 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 group"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20 px-2 py-0.5 rounded-md">
                            {item.shortcut}
                          </span>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                            {item.title}
                          </span>
                          <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                            {item.category}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed bg-white dark:bg-zinc-900/60 p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60">
                          {item.content}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 self-end sm:self-start shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditCanned(item)}
                          className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="Edit Macro"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmCanned(item)}
                          className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete Macro"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 5: CUSTOMER FEEDBACK & CLOSED-LOOP PROCESS
            ===================================================================== */}
        {activeTab === 'feedback_loop' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Top Stat Overview Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-amber-600 dark:text-amber-400">Average CSAT</div>
                <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1 tabular-nums">
                  <Star size={18} className="fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                  <span>{feedbackStats.avgScore}</span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal">/ 5.0</span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">{feedbackStats.total} ratings received</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-rose-600 dark:text-rose-400">Pending outreach</div>
                <div className="text-2xl font-semibold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{feedbackStats.pendingOutreach}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Low scores requiring action</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">In remediation</div>
                <div className="text-2xl font-semibold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{feedbackStats.inRemediation}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Contacted / voucher issued</div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Closed-loop SLA</div>
                <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{feedbackStats.slaComplianceRate}%</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">24h supervisor resolution</div>
              </div>
            </div>

            {/* Closed-Loop Case Pipeline Studio */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <ConfigureCardHeader
                  icon={<HeartHandshake size={16} />}
                  tone="rose"
                  title="Closed-Loop Customer Remediation Cases"
                  description="When dissatisfied customers leave low ratings, automated closed-loop cases require supervisor outreach within 24 hours."
                />

                <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs self-start shrink-0">
                  {[
                    { id: 'ALL', label: 'All Cases' },
                    { id: 'PENDING', label: 'Action Required' },
                    { id: 'REMEDIATION', label: 'In Remediation' },
                    { id: 'RESOLVED', label: 'Closed Loop' }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFeedbackFilter(f.id)}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap",
                        feedbackFilter === f.id
                          ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-2xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {isFeedbackLoading ? (
                <PageLoader variant="compact" label="Loading feedback pipeline..." className="py-12" />
              ) : filteredFeedback.length === 0 ? (
                <div className="py-12 text-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                  <HeartHandshake size={28} className="mx-auto text-zinc-400 dark:text-zinc-600 mb-2 opacity-60" />
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">No feedback cases in this view</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">All customer satisfaction reviews are up-to-date.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredFeedback.map(c => {
                    const isClosed = c.status === 'RESOLVED_CLOSED_LOOP';
                    const isLow = c.score <= 2;

                    return (
                      <div
                        key={c.id}
                        className={cn(
                          "p-4 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                          isLow && !isClosed
                            ? "bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-500/30"
                            : "bg-zinc-50/70 dark:bg-zinc-950/60 border-zinc-200/80 dark:border-zinc-800/80"
                        )}
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                              {c.visitorName}
                            </span>
                            <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 px-2 py-0.5 rounded-md text-amber-700 dark:text-amber-400 font-semibold text-xs tabular-nums">
                              <Star size={11} className="fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                              <span>{c.score} / {c.maxScore}</span>
                            </div>
                            <span
                              className={cn(
                                "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                                c.status === 'NEW_UNASSIGNED'
                                  ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/20"
                                  : c.status === 'OUTREACH_SCHEDULED' || c.status === 'REMEDIATION_OFFERED'
                                  ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20"
                                  : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20"
                              )}
                            >
                              {c.status.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase())}
                            </span>
                            {c.rootCauseCategory && (
                              <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                                {c.rootCauseCategory.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>

                          {c.comment && (
                            <p className="text-xs text-zinc-700 dark:text-zinc-300 italic bg-white dark:bg-zinc-900/60 p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60">
                              "{c.comment}"
                            </p>
                          )}

                          {c.remediationNotes && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <CheckCircle2 size={12} />
                              <span>Remediation: {c.remediationNotes}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenRemediationModal(c)}
                            className={
                              isClosed
                                ? CONFIGURE_SECONDARY_BTN
                                : 'h-8 px-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer'
                            }
                          >
                            {isClosed ? 'View Remediation' : 'Action Remediation'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* CSAT Survey Configuration Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Star size={16} />}
                tone="amber"
                title="Automated Post-Interaction CSAT Survey"
                description="Trigger 1-click customer feedback surveys immediately upon closing chat conversations."
                actions={
                  <input
                    type="checkbox"
                    checked={settings.feedbackLoop.enableCsatSurvey}
                    onChange={e => handleNestedChange('feedbackLoop', 'enableCsatSurvey', e.target.checked)}
                    className={checkboxCls}
                  />
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Rating scale style
                  </label>
                  <select
                    value={settings.feedbackLoop.ratingType}
                    onChange={e => handleNestedChange('feedbackLoop', 'ratingType', e.target.value as any)}
                    className={CONFIGURE_SELECT}
                  >
                    <option value="CSAT_5_STAR">5-Star Scale (⭐ ⭐ ⭐ ⭐ ⭐)</option>
                    <option value="CSAT_EMOJI">3-Point Smiley Faces (😃 😐 🙁)</option>
                    <option value="NPS_10">10-Point Net Promoter Score (NPS 1–10)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Closed-loop SLA target (hours)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="168"
                    value={settings.feedbackLoop.feedbackSlaHours}
                    onChange={e => handleNestedChange('feedbackLoop', 'feedbackSlaHours', parseInt(e.target.value) || 24)}
                    className={cn(CONFIGURE_INPUT, 'font-mono tabular-nums')}
                  />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Survey headline prompt
                  </label>
                  <input
                    type="text"
                    value={settings.feedbackLoop.surveyPrompt}
                    onChange={e => handleNestedChange('feedbackLoop', 'surveyPrompt', e.target.value)}
                    className={CONFIGURE_INPUT}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Follow-up text prompt
                  </label>
                  <input
                    type="text"
                    value={settings.feedbackLoop.followUpPrompt}
                    onChange={e => handleNestedChange('feedbackLoop', 'followUpPrompt', e.target.value)}
                    className={CONFIGURE_INPUT}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 6: INACTIVITY & GHOSTING PREVENTION
            ===================================================================== */}
        {activeTab === 'inactivity' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Timer size={16} />}
                tone="indigo"
                title="Inactivity Prompts & Auto-Close (Ghosting Prevention)"
                description="Keep agent queues clean by warning idle visitors and automatically wrapping up abandoned conversations."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Customer idle warning timer (minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={settings.inactivity.idleWarningMinutes}
                    onChange={e => handleNestedChange('inactivity', 'idleWarningMinutes', parseInt(e.target.value) || 5)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                    Duration of visitor silence before system sends a friendly check-in prompt.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Auto-close abandoned session timer (minutes)
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="120"
                    value={settings.inactivity.autoCloseMinutes}
                    onChange={e => handleNestedChange('inactivity', 'autoCloseMinutes', parseInt(e.target.value) || 10)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                    If visitor remains silent past this threshold, the session auto-resolves.
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Idle warning prompt message
                </label>
                <textarea
                  rows={2}
                  value={settings.inactivity.idleWarningMessage}
                  onChange={e => handleNestedChange('inactivity', 'idleWarningMessage', e.target.value)}
                  className={textareaCls}
                />
              </div>

              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Customer reconnect grace period (minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={settings.inactivity.reconnectGraceMinutes}
                  onChange={e => handleNestedChange('inactivity', 'reconnectGraceMinutes', parseInt(e.target.value) || 15)}
                  className={cn(CONFIGURE_INPUT, 'w-48 tabular-nums')}
                />
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                  Returning visitors within this window resume the existing chat rather than starting a duplicate thread.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 7: CHAT WIDGET & EMBED SCRIPT
            ===================================================================== */}
        {activeTab === 'widget' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Globe size={16} />}
                tone="indigo"
                title="Web Chat Widget Styling & Embed Code"
                description="Customize the look and lead-capture form of the chat bubble embedded on your customer portals and websites."
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Launcher brand accent
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.widget.themeColor}
                      onChange={e => handleNestedChange('widget', 'themeColor', e.target.value)}
                      className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer p-0.5 bg-white dark:bg-zinc-900 shrink-0"
                    />
                    <input
                      type="text"
                      value={settings.widget.themeColor}
                      onChange={e => handleNestedChange('widget', 'themeColor', e.target.value)}
                      className={cn(CONFIGURE_INPUT, 'w-28 font-mono')}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Launcher style
                  </label>
                  <select
                    value={settings.widget.launcherStyle}
                    onChange={e => handleNestedChange('widget', 'launcherStyle', e.target.value as any)}
                    className={CONFIGURE_SELECT}
                  >
                    <option value="PILL">Pill with Text ("Chat with us")</option>
                    <option value="BUBBLE">Circular Icon Bubble</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Screen position
                  </label>
                  <select
                    value={settings.widget.position}
                    onChange={e => handleNestedChange('widget', 'position', e.target.value as any)}
                    className={CONFIGURE_SELECT}
                  >
                    <option value="BOTTOM_RIGHT">Bottom Right Corner</option>
                    <option value="BOTTOM_LEFT">Bottom Left Corner</option>
                  </select>
                </div>
              </div>

              {/* Pre-Chat Lead Capture Form */}
              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Pre-chat intake requirements</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className={toggleTileCls}>
                    <span className="text-xs font-medium text-zinc-900 dark:text-white">Require Customer Name</span>
                    <input
                      type="checkbox"
                      checked={settings.widget.requireName}
                      onChange={e => handleNestedChange('widget', 'requireName', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <span className="text-xs font-medium text-zinc-900 dark:text-white">Require Customer Email</span>
                    <input
                      type="checkbox"
                      checked={settings.widget.requireEmail}
                      onChange={e => handleNestedChange('widget', 'requireEmail', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <span className="text-xs font-medium text-zinc-900 dark:text-white">Require Customer Phone</span>
                    <input
                      type="checkbox"
                      checked={settings.widget.requirePhone}
                      onChange={e => handleNestedChange('widget', 'requirePhone', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <span className="text-xs font-medium text-zinc-900 dark:text-white">Allow Anonymous Instant Chat</span>
                    <input
                      type="checkbox"
                      checked={settings.widget.allowAnonymous}
                      onChange={e => handleNestedChange('widget', 'allowAnonymous', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                </div>
              </div>

              {/* One-Click Embed Snippet */}
              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Website HTML embed script</span>
                  <button
                    type="button"
                    onClick={copyWidgetScript}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Copy size={12} />
                    <span>Copy Snippet</span>
                  </button>
                </div>

                <pre className="p-3.5 rounded-lg bg-zinc-900 dark:bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                  {`<script src="${window.location.origin}/widget.js" data-tenant-id="${tenant?.id || 'demo'}" async></script>`}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 8: ROUTING & ALLOCATION
            ===================================================================== */}
        {activeTab === 'routing' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Users size={16} />}
                tone="indigo"
                title="Primary Interaction Routing Strategy"
                description="Determines how incoming portal site chats and web inquiries are allocated upon arrival."
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {[
                  {
                    id: 'AI_FIRST',
                    label: 'AI First (Concierge)',
                    desc: 'AI Assistant answers immediately, resolves FAQs from knowledge base, and escalates to humans only if requested or confidence is low.',
                    icon: Bot
                  },
                  {
                    id: 'HUMAN_FIRST',
                    label: 'Human First (Direct)',
                    desc: 'Chats immediately ring online operators based on Round-Robin and active presence queue readiness.',
                    icon: Users
                  },
                  {
                    id: 'TRIAGE_AGENT',
                    label: 'Triage Agent (Dispatcher)',
                    desc: 'A classifier agent gathers caller intent, company, and urgency before routing to the designated team queue.',
                    icon: Sparkles
                  }
                ].map(opt => {
                  const isSelected = settings.primaryAllocationMode === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChange('primaryAllocationMode', opt.id as ServiceDeskAllocationMode)}
                      className={cn(
                        "p-4 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between",
                        isSelected
                          ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-500 text-zinc-900 dark:text-white ring-1 ring-indigo-500/20"
                          : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700"
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Icon size={18} className={isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-zinc-400'} />
                          {isSelected && <CheckCircle2 size={16} className="text-indigo-600 dark:text-indigo-400" />}
                        </div>
                        <div className="font-semibold text-xs text-zinc-900 dark:text-white">{opt.label}</div>
                        <div className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">{opt.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<ShieldAlert size={16} />}
                tone="amber"
                title="Human Fallback & Unanswered Timeout"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Queue timeout before fallback (seconds)
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="600"
                    value={settings.queueTimeoutSeconds}
                    onChange={e => handleChange('queueTimeoutSeconds', parseInt(e.target.value) || 120)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                </div>

                <div className="flex items-end">
                  <label className={cn(toggleTileCls, 'w-full')}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Auto-Fallback to Queue</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Re-route automatically if assigned operator does not answer</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.fallbackToQueueOnTimeout}
                      onChange={e => handleChange('fallbackToQueueOnTimeout', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 9: WRAP-UP & AFTER-CALL WORK (ACW)
            ===================================================================== */}
        {activeTab === 'wrap_up' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<CheckCircle2 size={16} />}
                tone="indigo"
                title="Wrap-Up Dispositions & After-Call Work (ACW)"
                description="Enforce disposition logging, resolution tags, and follow-up notes when resolving interactions."
              />

              <div className="space-y-4 pt-1">
                <label className={toggleTileCls}>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white">Mandatory Wrap-Up Before Closure</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Require operators to choose an Outcome and Topic code before a session is marked Resolved
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.requireWrapUpToClose}
                    onChange={e => handleChange('requireWrapUpToClose', e.target.checked)}
                    className={checkboxCls}
                  />
                </label>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    After-call work (ACW) grace period (seconds)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="600"
                    value={settings.acwTimeoutSeconds}
                    onChange={e => handleChange('acwTimeoutSeconds', parseInt(e.target.value) || 60)}
                    className={cn(CONFIGURE_INPUT, 'w-48 tabular-nums')}
                  />
                </div>

                <label className={toggleTileCls}>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
                      AI Auto-Suggested Wrap-Up
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Gemini analyzes transcript to pre-fill Outcome code, Topic, and AI Summary
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableAiWrapUpAutoSuggest}
                    onChange={e => handleChange('enableAiWrapUpAutoSuggest', e.target.checked)}
                    className={checkboxCls}
                  />
                </label>
              </div>
            </div>

            {/* Quick Links to System Lists */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<ListTodo size={16} />}
                tone="indigo"
                title="Underlying System Lookup Lists"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div
                  onClick={() => navigate('/workspace/settings/platform-modules/global-lists?filter=system')}
                  className="p-3.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-500/40 bg-zinc-50 dark:bg-zinc-950/60 cursor-pointer group transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      Service Desk Wrap-Up Outcomes
                    </span>
                    <ArrowRight size={14} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Configure resolution codes (Resolved, Escalated, Callback, etc.)</p>
                </div>

                <div
                  onClick={() => navigate('/workspace/settings/platform-modules/global-lists?filter=system')}
                  className="p-3.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-500/40 bg-zinc-50 dark:bg-zinc-950/60 cursor-pointer group transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      Service Desk Interaction Topics
                    </span>
                    <ArrowRight size={14} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Configure root cause categories (Billing, Tech Support, Sales, etc.)</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 10: AI & HITL GUARDRAILS
            ===================================================================== */}
        {activeTab === 'ai_guardrails' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<Bot size={16} />}
                tone="indigo"
                title="AI Confidence Thresholds & HITL Approvals"
                description="Ensure autonomous AI agents stay within compliance and escalate when uncertain."
              />

              <div className="space-y-4 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Escalation confidence threshold
                    </label>
                    <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {Math.round(settings.aiConfidenceEscalationThreshold * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.30"
                    max="0.95"
                    step="0.05"
                    value={settings.aiConfidenceEscalationThreshold}
                    onChange={e => handleChange('aiConfidenceEscalationThreshold', parseFloat(e.target.value))}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Require Human Approval for Refunds</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Hold monetary refunds until supervisor confirms in chat</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.requireHitlApprovalForRefunds}
                      onChange={e => handleChange('requireHitlApprovalForRefunds', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Require Human Approval for Subscription Cancellations</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Require agent turn before finalizing account termination</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.requireHitlApprovalForCancellations}
                      onChange={e => handleChange('requireHitlApprovalForCancellations', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>

                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">AI Real-time Whisper Suggestions</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Generate draft replies and relevant KB articles into the operator's co-pilot rail</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.enableAiWhisperSuggestions}
                      onChange={e => handleChange('enableAiWhisperSuggestions', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 11: TELEPHONY & VOICE
            ===================================================================== */}
        {activeTab === 'telephony' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<PhoneCall size={16} />}
                tone="indigo"
                title="Telephony & Inbound Voice Switchboard"
                description="Configure primary inbound voice numbers, voice queue greetings, and compliance recording policies."
              />

              <div className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Primary tenancy inbound number
                  </label>
                  <input
                    type="text"
                    value={settings.inboundVoiceNumber || ''}
                    onChange={e => handleChange('inboundVoiceNumber', e.target.value)}
                    placeholder="e.g. +61 421 904 332"
                    className={cn(CONFIGURE_INPUT, 'w-full sm:w-80 font-mono')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Voice queue greeting message
                  </label>
                  <textarea
                    rows={2}
                    value={settings.voiceQueueGreeting || ''}
                    onChange={e => handleChange('voiceQueueGreeting', e.target.value)}
                    className={textareaCls}
                  />
                </div>

                <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
                  <label className={toggleTileCls}>
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white">Record Inbound Calls for QA & Compliance</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Audio recordings attach to the resolved Service Desk session</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.recordCalls}
                      onChange={e => handleChange('recordCalls', e.target.checked)}
                      className={checkboxCls}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 12: SECURITY & PII REDACTION
            ===================================================================== */}
        {activeTab === 'security' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
              <ConfigureCardHeader
                icon={<ShieldCheck size={16} />}
                tone="emerald"
                title="PII Redaction & PCI-DSS Compliance"
                description="Automatically redact sensitive personal identification numbers from chat messages and transcripts."
                actions={
                  <input
                    type="checkbox"
                    checked={settings.security.enablePiiMasking}
                    onChange={e => handleNestedChange('security', 'enablePiiMasking', e.target.checked)}
                    className={checkboxCls}
                  />
                }
              />

              <div className="space-y-2.5 pt-1">
                <label className={toggleTileCls}>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white">Mask Credit Card Numbers (PCI-DSS)</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Replaces 13-19 digit card numbers with **** **** **** 1234 in real-time</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.security.maskCreditCards}
                    onChange={e => handleNestedChange('security', 'maskCreditCards', e.target.checked)}
                    className={checkboxCls}
                  />
                </label>

                <label className={toggleTileCls}>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white">Mask Tax File Numbers & SSNs</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Redacts government identification numbers from operator logs</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.security.maskTfnAndSsn}
                    onChange={e => handleNestedChange('security', 'maskTfnAndSsn', e.target.checked)}
                    className={checkboxCls}
                  />
                </label>

                <label className={toggleTileCls}>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white">Mask Passwords & API Tokens</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Detects and hides credential patterns sent accidentally in chat</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.security.maskPasswords}
                    onChange={e => handleNestedChange('security', 'maskPasswords', e.target.checked)}
                    className={checkboxCls}
                  />
                </label>
              </div>

              <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Chat transcript retention window
                </label>
                <select
                  value={settings.security.retentionDays}
                  onChange={e => handleNestedChange('security', 'retentionDays', parseInt(e.target.value) || 0)}
                  className={cn(CONFIGURE_SELECT, 'w-64')}
                >
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days (Recommended)</option>
                  <option value={180}>180 Days (6 Months)</option>
                  <option value={365}>365 Days (1 Year)</option>
                  <option value={0}>Indefinite Retention</option>
                </select>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                  Transcripts older than this retention period are automatically pruned or anonymized.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          QUEUE CREATE / EDIT MODAL
          ===================================================================== */}
      <AuroraModal
        isOpen={isQueueModalOpen}
        onClose={() => setIsQueueModalOpen(false)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title={editingQueueId ? 'Edit Service Queue' : 'Create New Service Queue'}
          icon={<ListOrdered size={18} />}
          tone="indigo"
          onClose={() => setIsQueueModalOpen(false)}
        />

        <form onSubmit={handleSaveQueueModal} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Queue name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. VIP Priority Inquiries"
                value={queueFormData.name}
                onChange={e => {
                  const name = e.target.value;
                  setQueueFormData(prev => ({
                    ...prev,
                    name,
                    slug: prev.slug && editingQueueId ? prev.slug : slugify(name)
                  }));
                }}
                className={CONFIGURE_INPUT}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Slug / identifier
                </label>
                <input
                  type="text"
                  placeholder="vip-priority-inquiries"
                  value={queueFormData.slug}
                  onChange={e => setQueueFormData(prev => ({ ...prev, slug: slugify(e.target.value) }))}
                  className={cn(CONFIGURE_INPUT, 'font-mono')}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Icon
                </label>
                <select
                  value={queueFormData.iconName}
                  onChange={e => setQueueFormData(prev => ({ ...prev, iconName: e.target.value }))}
                  className={CONFIGURE_SELECT}
                >
                  {QUEUE_ICONS.map(i => (
                    <option key={i.id} value={i.id}>{i.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Description
              </label>
              <textarea
                rows={2}
                placeholder="Describe the type of interactions, customers, or inquiries dispatched to this queue..."
                value={queueFormData.description}
                onChange={e => setQueueFormData(prev => ({ ...prev, description: e.target.value }))}
                className={textareaCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Target assignee strategy
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQueueFormData(prev => ({ ...prev, targetAssigneeType: 'AI_FIRST' }))}
                  className={cn(
                    "p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer flex items-center gap-2",
                    queueFormData.targetAssigneeType === 'AI_FIRST'
                      ? "bg-violet-50 dark:bg-violet-950/40 border-violet-500 text-violet-700 dark:text-violet-300 font-semibold"
                      : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  )}
                >
                  <Bot size={16} className="shrink-0 text-violet-600 dark:text-violet-400" />
                  <div>
                    <div className="text-xs">AI Assistant First</div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-normal">Autonomous triage</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setQueueFormData(prev => ({ ...prev, targetAssigneeType: 'HUMAN_FIRST' }))}
                  className={cn(
                    "p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer flex items-center gap-2",
                    queueFormData.targetAssigneeType === 'HUMAN_FIRST'
                      ? "bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-700 dark:text-amber-300 font-semibold"
                      : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  )}
                >
                  <Users size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <div className="text-xs">Human Direct</div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-normal">Immediate operator ring</div>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Routing priority
                </label>
                <select
                  value={queueFormData.priority}
                  onChange={e => setQueueFormData(prev => ({ ...prev, priority: e.target.value as any }))}
                  className={CONFIGURE_SELECT}
                >
                  <option value="LOW">Low (Routine / General)</option>
                  <option value="MEDIUM">Medium (Standard Ticket)</option>
                  <option value="HIGH">High (Escalated / Paid)</option>
                  <option value="URGENT">Urgent (Outage / Emergency)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  First response SLA (minutes)
                </label>
                <input
                  type="number"
                  min="1"
                  max="10080"
                  value={queueFormData.slaMinutes}
                  onChange={e => setQueueFormData(prev => ({ ...prev, slaMinutes: parseInt(e.target.value) || 15 }))}
                  className={cn(CONFIGURE_INPUT, 'font-mono tabular-nums')}
                />
              </div>
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setIsQueueModalOpen(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingQueue}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              {isSavingQueue ? 'Saving...' : editingQueueId ? 'Update Queue' : 'Create Queue'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* =====================================================================
          CANNED MACRO CREATE / EDIT MODAL
          ===================================================================== */}
      <AuroraModal
        isOpen={isCannedModalOpen}
        onClose={() => setIsCannedModalOpen(false)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title={editingCannedId ? 'Edit Canned Response' : 'Create Quick Reply Macro'}
          icon={<Zap size={18} />}
          tone="indigo"
          onClose={() => setIsCannedModalOpen(false)}
        />

        <form onSubmit={handleSaveCannedModal} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Shortcut command <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="/shortcut"
                  value={cannedFormData.shortcut}
                  onChange={e => setCannedFormData(prev => ({ ...prev, shortcut: e.target.value }))}
                  className={cn(CONFIGURE_INPUT, 'text-indigo-600 dark:text-indigo-400 font-mono font-semibold')}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Category
                </label>
                <select
                  value={cannedFormData.category}
                  onChange={e => setCannedFormData(prev => ({ ...prev, category: e.target.value }))}
                  className={CONFIGURE_SELECT}
                >
                  <option value="General">General</option>
                  <option value="Billing">Billing & Refunds</option>
                  <option value="Support">Support & Troubleshooting</option>
                  <option value="Technical">Technical & Integrations</option>
                  <option value="Sales">Sales & Inquiries</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Macro title
              </label>
              <input
                type="text"
                placeholder="e.g. Warm Customer Welcome"
                value={cannedFormData.title}
                onChange={e => setCannedFormData(prev => ({ ...prev, title: e.target.value }))}
                className={CONFIGURE_INPUT}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Response content <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-1 flex-wrap">
                  {['{{customerName}}', '{{operatorName}}', '{{siteName}}'].map(tok => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => setCannedFormData(prev => ({ ...prev, content: `${prev.content} ${tok}` }))}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                      title="Click to insert token"
                    >
                      +{tok}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={4}
                required
                placeholder="Type the response message. Use tokens like {{customerName}} for dynamic interpolation..."
                value={cannedFormData.content}
                onChange={e => setCannedFormData(prev => ({ ...prev, content: e.target.value }))}
                className={cn(CONFIGURE_INPUT, 'h-auto py-2')}
              />
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setIsCannedModalOpen(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingCanned}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              {isSavingCanned ? 'Saving...' : editingCannedId ? 'Update Macro' : 'Create Macro'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* =====================================================================
          CLOSED-LOOP REMEDIATION ACTION MODAL
          ===================================================================== */}
      <AuroraModal
        isOpen={Boolean(activeRemediationModalCase)}
        onClose={() => setActiveRemediationModalCase(null)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title="Closed-Loop Customer Remediation"
          icon={<HeartHandshake size={18} />}
          tone="rose"
          onClose={() => setActiveRemediationModalCase(null)}
        />

        {activeRemediationModalCase && (
          <form onSubmit={handleSaveRemediation} className="flex flex-col flex-1 min-h-0">
            <div className="p-6 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100">
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-900 dark:text-white">{activeRemediationModalCase.visitorName}</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1 tabular-nums">
                    <Star size={12} className="fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                    {activeRemediationModalCase.score} / {activeRemediationModalCase.maxScore}
                  </span>
                </div>
                {activeRemediationModalCase.comment && (
                  <p className="text-zinc-600 dark:text-zinc-400 italic">"{activeRemediationModalCase.comment}"</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Root cause category
                  </label>
                  <select
                    value={remediationFormData.rootCauseCategory}
                    onChange={e => setRemediationFormData(prev => ({ ...prev, rootCauseCategory: e.target.value }))}
                    className={CONFIGURE_SELECT}
                  >
                    <option value="SERVICE_DELAY">Service Delay / Long Hold</option>
                    <option value="AGENT_CONDUCT">Operator Conduct / Attitude</option>
                    <option value="TECHNICAL_DEFECT">Platform Defect / Software Bug</option>
                    <option value="BILLING_DISPUTE">Billing Dispute / Unexpected Fee</option>
                    <option value="PRODUCT_GAP">Missing Feature / Policy Gap</option>
                    <option value="MISCOMMUNICATION">Miscommunication / Unclear Advice</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Remediation action
                  </label>
                  <select
                    value={remediationFormData.remediationAction}
                    onChange={e => setRemediationFormData(prev => ({ ...prev, remediationAction: e.target.value }))}
                    className={CONFIGURE_SELECT}
                  >
                    <option value="PHONE_OUTREACH">Supervisor Courtesy Phone Call</option>
                    <option value="APOLOGY_EMAIL">Personal Executive Apology Email</option>
                    <option value="CREDIT_VOUCHER">Service Credit / Discount Voucher</option>
                    <option value="REFUND">Full Refund Issued</option>
                    <option value="GOODWILL_UPGRADE">Goodwill Tier Upgrade</option>
                    <option value="PROCESS_FIX">Internal Process Correction</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Closed-loop resolution state
                </label>
                <select
                  value={remediationFormData.status}
                  onChange={e => setRemediationFormData(prev => ({ ...prev, status: e.target.value as any }))}
                  className={CONFIGURE_SELECT}
                >
                  <option value="OUTREACH_SCHEDULED">Outreach Scheduled (Customer Contact Pending)</option>
                  <option value="REMEDIATION_OFFERED">Remediation Offered (Awaiting Customer Response)</option>
                  <option value="RESOLVED_CLOSED_LOOP">Resolved & Closed Loop (Customer Satisfied / Complete)</option>
                  <option value="DISMISSED">Dismissed / Spurious Feedback</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Remediation details & customer notes
                </label>
                <textarea
                  rows={3}
                  placeholder="Record summary of customer phone conversation, credit voucher code, or corrective action taken..."
                  value={remediationFormData.remediationNotes}
                  onChange={e => setRemediationFormData(prev => ({ ...prev, remediationNotes: e.target.value }))}
                  className={textareaCls}
                />
              </div>
            </div>

            <AuroraModalFooter>
              <button
                type="button"
                onClick={() => setActiveRemediationModalCase(null)}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingRemediation}
                className={AURORA_MODAL_DANGER_BTN}
              >
                {isSavingRemediation ? 'Saving...' : 'Save Remediation'}
              </button>
            </AuroraModalFooter>
          </form>
        )}
      </AuroraModal>

      {/* =====================================================================
          DELETE QUEUE CONFIRMATION MODAL
          ===================================================================== */}
      <AuroraModal
        isOpen={Boolean(deleteConfirmQueue)}
        onClose={() => setDeleteConfirmQueue(null)}
        className="max-w-sm"
      >
        <AuroraModalHeader
          title="Delete Queue?"
          icon={<AlertTriangle size={18} />}
          tone="rose"
          onClose={() => setDeleteConfirmQueue(null)}
        />
        {deleteConfirmQueue && (
          <>
            <div className="p-6">
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Are you sure you want to delete <span className="font-semibold text-zinc-900 dark:text-white">"{deleteConfirmQueue.name}"</span>?
              </p>
            </div>
            <AuroraModalFooter>
              <button
                type="button"
                onClick={() => setDeleteConfirmQueue(null)}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteQueue}
                disabled={isDeletingQueue}
                className={AURORA_MODAL_DANGER_BTN}
              >
                {isDeletingQueue ? 'Deleting...' : 'Delete Queue'}
              </button>
            </AuroraModalFooter>
          </>
        )}
      </AuroraModal>

      {/* =====================================================================
          DELETE CANNED CONFIRMATION MODAL
          ===================================================================== */}
      <AuroraModal
        isOpen={Boolean(deleteConfirmCanned)}
        onClose={() => setDeleteConfirmCanned(null)}
        className="max-w-sm"
      >
        <AuroraModalHeader
          title="Delete Macro?"
          icon={<AlertTriangle size={18} />}
          tone="rose"
          onClose={() => setDeleteConfirmCanned(null)}
        />
        {deleteConfirmCanned && (
          <>
            <div className="p-6">
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Are you sure you want to delete shortcut <span className="font-semibold text-zinc-900 dark:text-white">{deleteConfirmCanned.shortcut}</span>?
              </p>
            </div>
            <AuroraModalFooter>
              <button
                type="button"
                onClick={() => setDeleteConfirmCanned(null)}
                className={AURORA_MODAL_CANCEL_BTN}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCanned}
                className={AURORA_MODAL_DANGER_BTN}
              >
                Delete Macro
              </button>
            </AuroraModalFooter>
          </>
        )}
      </AuroraModal>
    </SettingsSubNavLayout>
  );
};