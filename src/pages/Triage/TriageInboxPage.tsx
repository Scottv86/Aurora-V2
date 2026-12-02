import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import { Link } from 'react-router-dom';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { usePositions } from '../../hooks/usePositions';
import { useRegisterActiveEntity } from '../../context/ActiveEntityContext';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';
import {
  Clock,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Zap,
  Search,
  GitFork,
  HelpCircle,
  XCircle,
  User,
  Mail,
  Phone,
  FileText,
  Check,
  RotateCcw,
  Info,
  ExternalLink,
  Layers,
  Copy,
  Play,
  Pause,
  ShieldAlert,
  Inbox,
  X,
  Columns,
  LayoutList,
  Pencil,
  ArrowUpDown,
  ChevronRight,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FieldInput } from '../../components/FieldInput';
import { PageLoader } from '../../components/UI/PageLoader';

// Helper: Reconstruct dynamic form fields by filtering standard DB fields
const getRecordFields = (rec: any) => {
  if (!rec) return {};
  const data = rec.data || {};
  const standardKeys = [
    'id',
    'moduleId',
    'status',
    'associations',
    'path',
    'createdAt',
    'updatedAt',
    'createdBy',
    'workflowState',
    'data',
  ];
  const fields: Record<string, any> = { ...data };
  for (const [key, value] of Object.entries(rec)) {
    if (!standardKeys.includes(key)) {
      fields[key] = value;
    }
  }
  return fields;
};

// Helper: Flatten layout fields in target module config
const flattenFields = (fields: any[]): any[] => {
  const result: any[] = [];
  if (!fields) return result;
  fields.forEach((f) => {
    const containerTypes = [
      'fieldGroup',
      'group',
      'card',
      'accordion',
      'tabs_nested',
      'stepper',
      'timeline',
    ];
    if (containerTypes.includes(f.type) && f.fields) {
      result.push(...flattenFields(f.fields));
    } else {
      result.push(f);
    }
  });
  return result;
};

// Helper: Smart auto-mapping keys matching target to source
const findAutoMapKey = (
  targetId: string,
  targetLabel: string,
  sourceKeys: string[]
) => {
  const cleanStr = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetCleanId = cleanStr(targetId);
  const targetCleanLabel = cleanStr(targetLabel);

  for (const k of sourceKeys) {
    if (cleanStr(k) === targetCleanId) return k;
  }
  for (const k of sourceKeys) {
    if (cleanStr(k) === targetCleanLabel) return k;
  }
  for (const k of sourceKeys) {
    const kClean = cleanStr(k);
    if (kClean.includes(targetCleanId) || targetCleanId.includes(kClean))
      return k;
    if (kClean.includes(targetCleanLabel) || targetCleanLabel.includes(kClean))
      return k;
  }
  if (
    targetCleanId === 'name' ||
    targetCleanId === 'fullname' ||
    targetCleanId === 'submittedby'
  ) {
    const aliases = ['submitted_by', 'submittedby', 'name', 'fullname', 'email'];
    for (const alias of aliases) {
      const match = sourceKeys.find((k) => cleanStr(k) === cleanStr(alias));
      if (match) return match;
    }
  }
  return '';
};

// Helper: Get original module this form was created under
const getOriginalModule = (rec: any, modulesList: any[]) => {
  if (!rec || !modulesList) return null;
  const fields = getRecordFields(rec);
  const origId = fields._originalModuleId || rec._originalModuleId;
  if (!origId) return null;
  return modulesList.find((m: any) => m.id === origId) || null;
};

// Helper: Get field label from original module layout if available
const getFieldLabel = (key: string, originalModule: any) => {
  if (!originalModule) return key.replace(/_/g, ' ');
  const fields = flattenFields(
    originalModule.layout || originalModule.config?.layout || []
  );
  const field = fields.find((f: any) => f.id === key);
  return field ? field.label || field.name || key : key.replace(/_/g, ' ');
};

// Helper: Extract customer reference number from record data
const getRecordCustomerRef = (rec: any) => {
  if (!rec) return '';
  const fields = getRecordFields(rec);
  return fields._customerRef || rec._customerRef || '';
};

// Helper: Compact relative / human date formatting
const formatCompactTime = (iso?: string) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

// Helper: Light & Dark Material 3 tonal status styles
const getStatusStyles = (status: string) => {
  switch (status?.toLowerCase()) {
    case 'new':
      return {
        pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        dot: 'bg-emerald-500',
        label: 'New',
      };
    case 'in review':
    case 'in_review':
      return {
        pill: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
        dot: 'bg-indigo-500',
        label: 'In Review',
      };
    case 'needs info':
    case 'needs_info':
      return {
        pill: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        dot: 'bg-amber-500',
        label: 'Needs Info',
      };
    case 'routed':
    case 'archived':
      return {
        pill: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
        dot: 'bg-blue-500',
        label: 'Routed',
      };
    case 'rejected':
      return {
        pill: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
        dot: 'bg-rose-500',
        label: 'Rejected',
      };
    default:
      return {
        pill: 'bg-zinc-100 text-zinc-700 border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
        dot: 'bg-zinc-400',
        label: status || 'Pending',
      };
  }
};

export const TriageInboxPage = () => {
  const {
    tenant,
    modules,
    modulesLoading,
    members = [],
    teams = [],
    updateTenant,
  } = usePlatform();
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const token =
    (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
  const [triageModule, setTriageModule] = useState<any>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);

  // Real-time AI Assistant active entity registration
  const activeTriageContext = useMemo(() => {
    if (!selectedRecord || !selectedRecord.id) return null;
    const fields = getRecordFields(selectedRecord);
    const title =
      fields.name ||
      fields.subject ||
      fields.submitted_by ||
      fields.title ||
      `Submission #${selectedRecord.id.slice(0, 8)}`;
    const sourceChannel =
      fields._submissionSource ||
      selectedRecord._submissionSource ||
      'Public Portal Intake';

    const cleanAttributes: Record<string, any> = {
      'Source Channel': sourceChannel,
      Submitter: fields.submitted_by || fields.name || fields.contact_name || null,
      Email: fields.email || fields.work_email || null,
      Phone: fields.phone || null,
      'SLA Status': selectedRecord.slaStatus || 'ON_TRACK',
      'Target Deadline': selectedRecord.slaDeadline
        ? new Date(selectedRecord.slaDeadline).toLocaleString()
        : null,
      'Workflow State':
        selectedRecord.workflowState?.currentNodeId ||
        selectedRecord.status ||
        'UNASSIGNED',
    };

    let added = 0;
    for (const [k, v] of Object.entries(fields)) {
      if (added >= 6) break;
      if (k.startsWith('_') || cleanAttributes[k] || typeof v === 'object')
        continue;
      cleanAttributes[k] = String(v);
      added++;
    }

    return {
      domain: 'triage_submission' as const,
      id: String(selectedRecord.id),
      title: String(title),
      subtitle: `${sourceChannel} • SLA: ${selectedRecord.slaStatus || 'Active'}`,
      status: selectedRecord.status || 'NEW',
      slaStatus: selectedRecord.slaStatus,
      keyAttributes: cleanAttributes,
      rawUrl: window.location.pathname + window.location.search,
    };
  }, [selectedRecord]);

  useRegisterActiveEntity(activeTriageContext, {
    priority: 20,
    enabled: Boolean(selectedRecord?.id),
  });

  const [loading, setLoading] = useState(false);
  const [suggestedMatches, setSuggestedMatches] = useState<any[]>([]);
  const [executionRuns, setExecutionRuns] = useState<any[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [triageRules, setTriageRules] = useState<any[]>([]);
  const [countdownText, setCountdownText] = useState<string>('');
  const [isRunningTriage, setIsRunningTriage] = useState(false);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(() => {
    const ws = (tenant?.workspaceSettings as any)?.triageAutoDistributionPaused;
    if (ws !== undefined) return Boolean(ws);
    return localStorage.getItem('auto_distribution_paused') === 'true';
  });
  const [quarantineCount, setQuarantineCount] = useState<number>(0);

  // View & UI states
  const [viewMode, setViewMode] = useState<'split' | 'table'>('split');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    const ws = (tenant?.workspaceSettings as any)?.triageAutoDistributionPaused;
    if (ws !== undefined) {
      setIsTimerPaused(Boolean(ws));
    }
  }, [tenant?.workspaceSettings]);

  // Query for records
  const { data: recordsData, isFetching: isRecordsFetching } = useQuery({
    queryKey: ['records', tenant?.id, triageModule?.id, 1, 100],
    queryFn: async () => {
      if (!triageModule?.id || !tenant?.id) return { records: [], total: 0 };
      const res = await fetch(
        `${API_BASE_URL}/api/data/records?moduleId=${triageModule.id}&page=1&limit=100&_t=${Date.now()}`,
        {
          headers: {
            'x-tenant-id': tenant.id,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) throw new Error('Failed to load triage queue');
      return await res.json();
    },
    enabled: !!triageModule?.id && !!tenant?.id && !!token,
    staleTime: 1000 * 60 * 5,
  });

  // Query for triage rules
  const { data: rulesData } = useQuery({
    queryKey: ['triage-rules', tenant?.id, triageModule?.id],
    queryFn: async () => {
      if (!triageModule?.id || !tenant?.id) return [];
      const res = await fetch(
        `${API_BASE_URL}/api/automations?moduleId=${triageModule.id}&_t=${Date.now()}`,
        {
          headers: {
            'x-tenant-id': tenant.id,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) throw new Error('Failed to load rules');
      return await res.json();
    },
    enabled: !!triageModule?.id && !!tenant?.id && !!token,
    staleTime: 1000 * 60 * 5,
  });

  // Query for quarantine count
  const { data: quarantineData } = useQuery({
    queryKey: ['triage-quarantine', tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return 0;
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine`, {
        headers: {
          'x-tenant-id': tenant.id,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) throw new Error('Failed to load quarantine count');
      const data = await res.json();
      const activeQuarantined = (data || []).filter(
        (r: any) => r.status === 'QUARANTINED'
      );
      return activeQuarantined.length;
    },
    enabled: !!tenant?.id && !!token,
    staleTime: 1000 * 60 * 5,
  });

  useEffect(() => {
    if (recordsData?.records) {
      setRecords(recordsData.records);
    }
  }, [recordsData]);

  useEffect(() => {
    if (rulesData) {
      setTriageRules(rulesData);
    }
  }, [rulesData]);

  useEffect(() => {
    if (quarantineData !== undefined) {
      setQuarantineCount(quarantineData);
    }
  }, [quarantineData]);

  const autoRunTriggeredRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(
    localStorage.getItem('auto_distribution_paused') === 'true' ? Date.now() : 0
  );
  const accumulatedPausedMsRef = useRef<number>(0);
  const lastNextRunRef = useRef<number>(0);

  // Collaboration / Tabs / Filter states
  const [comments, setComments] = useState<any[]>([]);
  const [newCommentBody, setNewCommentBody] = useState('');
  const [activeTab, setActiveTab] = useState<
    'assessment' | 'default_map' | 'source' | 'activity' | 'rules'
  >('assessment');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<
    'pending' | 'needs_info' | 'routed' | 'rejected' | 'all'
  >('pending');

  // Manual Routing panel states
  const [isRouting, setIsRouting] = useState(false);
  const [selectedTargetModuleId, setSelectedTargetModuleId] = useState('');
  const [mappings, setMappings] = useState<
    Record<string, { type: 'source' | 'custom' | 'ignore'; value: string }>
  >({});
  const [routingInProgress, setRoutingInProgress] = useState(false);
  const [isEditingForm, setIsEditingForm] = useState(false);
  const [editedFormData, setEditedFormData] = useState<Record<string, any>>({});

  const { positions } = usePositions();

  const currentMember = members?.find((m: any) => m.userId === user?.id);
  const currentMemberId = currentMember?.id || '';

  const getAssigneeDisplayName = useCallback(
    (rec: any) => {
      const fields = getRecordFields(rec);
      const id = fields.assigneeId || rec.assigneeId;
      const type = fields.assigneeType || rec.assigneeType || 'USER';
      if (!id) return null;
      if (type === 'USER') {
        const m = members.find((mem: any) => mem.id === id);
        return m ? m.name || m.email : 'Assigned user';
      }
      if (type === 'TEAM') {
        const t = teams.find((team: any) => team.id === id);
        return t ? `Team: ${t.name}` : 'Assigned team';
      }
      const p = positions.find((pos: any) => pos.id === id);
      return p ? p.title : 'Assigned position';
    },
    [members, teams, positions]
  );

  const handleAssigneeChange = async (
    newAssigneeId: string | null,
    assigneeType: string = 'USER'
  ) => {
    if (!selectedRecord) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            moduleId: triageModule.id,
            assigneeId: newAssigneeId,
            assigneeType: newAssigneeId ? assigneeType : 'USER',
          }),
        }
      );

      if (!res.ok) {
        const errObj = await res.json();
        throw new Error(errObj.error || 'Failed to update assignee');
      }

      const updatedRecord = await res.json();
      setSelectedRecord(updatedRecord);
      setRecords((prev) =>
        prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
      );

      let assigneeName = 'Unassigned';
      if (newAssigneeId) {
        if (assigneeType === 'USER') {
          const m = members.find((mem: any) => mem.id === newAssigneeId);
          assigneeName = m ? m.name : 'Unknown User';
        } else if (assigneeType === 'TEAM') {
          const t = teams.find((team: any) => team.id === newAssigneeId);
          assigneeName = t ? `Team: ${t.name}` : 'Unknown Team';
        } else {
          const p = positions.find((pos: any) => pos.id === newAssigneeId);
          assigneeName = p ? `Position: ${p.title}` : 'Unknown Position';
        }
      }

      toast.success(
        newAssigneeId ? `Assigned to ${assigneeName}` : 'Set to unassigned'
      );

      const userLabel =
        user?.user_metadata?.full_name || user?.email || 'System User';
      await postSystemComment(
        selectedRecord.id,
        `Assignee updated to "${assigneeName}" by ${userLabel}`
      );
    } catch (err: any) {
      toast.error(err.message || 'Assignment failed');
    }
  };

  const handleAssigneeTypeChange = async (newType: string) => {
    if (!selectedRecord) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            moduleId: triageModule.id,
            assigneeId: null,
            assigneeType: newType,
          }),
        }
      );

      if (!res.ok) {
        const errObj = await res.json();
        throw new Error(errObj.error || 'Failed to update assignee type');
      }

      const updatedRecord = await res.json();
      setSelectedRecord(updatedRecord);
      setRecords((prev) =>
        prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
      );
      toast.success(`Switched assignment type to ${newType.toLowerCase()}`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update assignee type');
    }
  };

  // Port coordinates state for node connection curves
  const [portCoords, setPortCoords] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [activeSourcePort, setActiveSourcePort] = useState<string | null>(null);
  const canvasRef = useRef<SVGSVGElement>(null);

  const updatePortCoordinates = () => {
    if (!canvasRef.current) return;
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const newCoords: Record<string, { x: number; y: number }> = {};

    const ports = document.querySelectorAll('[data-port-id]');
    ports.forEach((portEl) => {
      const portId = portEl.getAttribute('data-port-id');
      if (portId) {
        const rect = portEl.getBoundingClientRect();
        newCoords[portId] = {
          x: rect.left + rect.width / 2 - canvasRect.left,
          y: rect.top + rect.height / 2 - canvasRect.top,
        };
      }
    });
    setPortCoords(newCoords);
  };

  useEffect(() => {
    if (isRouting) {
      const timer = setTimeout(updatePortCoordinates, 100);
      window.addEventListener('resize', updatePortCoordinates);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', updatePortCoordinates);
      };
    }
  }, [isRouting, selectedTargetModuleId, mappings]);

  useEffect(() => {
    if (modules) {
      const triage = modules.find(
        (m: any) =>
          m.isIntakeTriage === true || m.config?.isIntakeTriage === true
      );
      setTriageModule(triage || null);
    }
  }, [modules]);

  useEffect(() => {
    if (selectedRecord) {
      loadRecordComments(selectedRecord.id);
      setIsRouting(false);
      setSelectedTargetModuleId('');
      setMappings({});
      setIsEditingForm(false);
      setEditedFormData(getRecordFields(selectedRecord));
      if (activeTab === 'default_map' && !getOriginalModule(selectedRecord, modules)) {
        setActiveTab('assessment');
      }
    } else {
      setIsEditingForm(false);
      setEditedFormData({});
    }
  }, [selectedRecord]);

  // Dynamic mapping generator on target module selection
  useEffect(() => {
    if (!selectedTargetModuleId || !selectedRecord) {
      setMappings({});
      return;
    }
    const targetModule = modules.find(
      (m: any) => m.id === selectedTargetModuleId
    );
    if (!targetModule) return;

    const targetFields = flattenFields(
      targetModule.layout || targetModule.config?.layout || []
    );
    const sourceFields = getRecordFields(selectedRecord);
    const sourceKeys = Object.keys(sourceFields);

    const newMappings: Record<string, any> = {};
    targetFields.forEach((field: any) => {
      if (field.type === 'section' || field.type === 'row') return;
      const autoKey = findAutoMapKey(field.id, field.label || '', sourceKeys);
      if (autoKey) {
        newMappings[field.id] = { type: 'source', value: autoKey };
      } else {
        newMappings[field.id] = { type: 'ignore', value: '' };
      }
    });
    setMappings(newMappings);
  }, [selectedTargetModuleId, selectedRecord, modules]);

  const getFormFields = () => {
    if (!selectedRecord || !modules) return [];
    const originalModule = getOriginalModule(selectedRecord, modules);
    if (!originalModule) return [];

    const publicForm = originalModule.forms?.find(
      (f: any) => f.usage === 'public_link'
    );
    if (!publicForm) return [];

    const formFields: any[] = [];
    const formFieldsSource =
      publicForm.isMultistep && publicForm.steps
        ? publicForm.steps.flatMap((step: any) => step.fields || [])
        : publicForm.fields || [];

    const allLayoutFields = flattenFields(
      originalModule.layout || originalModule.config?.layout || []
    );

    formFieldsSource.forEach((fObj: any) => {
      if (fObj.id && !fObj.id.startsWith('visual-')) {
        const fieldDef = allLayoutFields.find((f: any) => f.id === fObj.id);
        if (fieldDef) {
          formFields.push({
            id: fObj.id,
            field: fieldDef,
            label:
              fObj.labelOverride || fieldDef.label || fieldDef.name || fObj.id,
            width: fObj.width || 'full',
            required: fObj.required || fieldDef.required,
          });
        }
      }
    });

    return formFields;
  };

  const getAdditionalFields = (formFields: any[]) => {
    if (!selectedRecord) return [];
    const recordFields = getRecordFields(selectedRecord);
    const formFieldIds = new Set(formFields.map((f) => f.id));

    const additional: any[] = [];
    Object.entries(recordFields)
      .filter(([k]) => !k.startsWith('_') && !formFieldIds.has(k))
      .forEach(([key, val]) => {
        additional.push({
          id: key,
          label: key.replace(/_/g, ' '),
          value: val,
        });
      });

    return additional;
  };

  const handleManualRunTriage = async () => {
    setIsRunningTriage(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/run-triage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        toast.success(data.message || 'Queue auto-distribution completed');
        loadInboxRecords();
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to trigger queue');
      }
    } catch (err: any) {
      toast.error(err.message || 'Manual run failed');
    } finally {
      setIsRunningTriage(false);
    }
  };

  const loadInboxRecords = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['records', tenant?.id, triageModule?.id, 1, 100],
        }),
        queryClient.invalidateQueries({
          queryKey: ['triage-rules', tenant?.id, triageModule?.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['triage-quarantine', tenant?.id],
        }),
      ]);
    } catch (err) {
      console.error('Failed to invalidate queries:', err);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, triageModule?.id, queryClient]);

  useEffect(() => {
    if (!selectedRecord) {
      setSuggestedMatches([]);
      return;
    }

    const fetchSuggestions = async () => {
      try {
        const recordFields = getRecordFields(selectedRecord);
        const name = recordFields.submitted_by || recordFields.name || '';
        const email = recordFields.email || recordFields.personal_email || '';

        const res = await fetch(
          `${API_BASE_URL}/api/data/records/suggest-associations?email=${encodeURIComponent(email)}&name=${encodeURIComponent(name)}`,
          {
            headers: {
              'x-tenant-id': tenant?.id || '',
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (res.ok) {
          const data = await res.json();
          setSuggestedMatches(data);
        }
      } catch (err) {
        console.error('Failed to load suggestion matches:', err);
      }
    };

    fetchSuggestions();
  }, [selectedRecord, tenant?.id, token]);

  useEffect(() => {
    if (!selectedRecord) {
      setExecutionRuns([]);
      return;
    }

    const fetchRuns = async () => {
      setLoadingRuns(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/automations/runs/record/${selectedRecord.id}`,
          {
            headers: {
              'x-tenant-id': tenant?.id || '',
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (res.ok) {
          const data = await res.json();
          setExecutionRuns(data);
        }
      } catch (err) {
        console.error('Failed to load runs:', err);
      } finally {
        setLoadingRuns(false);
      }
    };

    fetchRuns();
  }, [selectedRecord, tenant?.id, token]);

  const handleLinkAssociation = async (match: any) => {
    if (!selectedRecord || !triageModule) return;
    try {
      const currentAssoc = Array.isArray(selectedRecord.associations)
        ? selectedRecord.associations
        : [];

      if (currentAssoc.some((a: any) => a.record_id === match.id)) {
        toast.info('Already associated with this record');
        return;
      }

      const updatedAssoc = [
        ...currentAssoc,
        {
          record_id: match.id,
          module_id: match.type.startsWith('party:')
            ? 'platform:party'
            : 'platform:workforce',
          relationship:
            match.type === 'workforce' ? 'Assigned Employee' : 'Primary Contact',
          displayName: match.name,
        },
      ];

      const res = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            moduleId: triageModule.id,
            associations: updatedAssoc,
          }),
        }
      );

      if (res.ok) {
        const updatedRecord = await res.json();
        setSelectedRecord(updatedRecord);
        setRecords((prev) =>
          prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
        );
        toast.success(`Linked to ${match.name}!`);
      } else {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to link');
      }
    } catch (err: any) {
      toast.error(err.message || 'Linking failed');
    }
  };

  // Setup Socket.IO for real-time updates
  useEffect(() => {
    if (!tenant?.id || !token || !triageModule?.id) return;

    let socket: any = null;
    let isActive = true;

    const connectSocket = async () => {
      try {
        const { io } = await import('socket.io-client');
        if (!isActive) return;

        socket = io('http://127.0.0.1:3001', {
          auth: { token },
        });

        socket.on('connect', () => {
          socket.emit('join_tenant', tenant.id);
        });

        const refreshQueue = () => {
          queryClient.invalidateQueries({
            queryKey: ['records', tenant.id, triageModule.id, 1, 100],
          });
          queryClient.invalidateQueries({
            queryKey: ['triage-quarantine', tenant.id],
          });
        };

        socket.on('record_added', refreshQueue);
        socket.on('record_updated', refreshQueue);
        socket.on('record_deleted', refreshQueue);
      } catch (err) {
        console.error('[Socket] Connection failed:', err);
      }
    };

    connectSocket();

    return () => {
      isActive = false;
      if (socket) {
        socket.emit('leave_tenant', tenant.id);
        socket.disconnect();
      }
    };
  }, [tenant?.id, token, triageModule?.id, queryClient]);

  // Resolved schedule info
  const scheduleMeta = useMemo(() => {
    const scheduledRule = triageRules.find(
      (r) => r.isActive && r.triggers?.some((t: any) => t.type === 'CRON')
    );
    let cronExpr = scheduledRule?.triggers?.find(
      (t: any) => t.type === 'CRON'
    )?.cronExpression;

    if (cronExpr === 'GLOBAL') {
      cronExpr = triageModule?.config?.globalSchedule || '*/5 * * * *';
    }
    if (!cronExpr && triageModule) {
      cronExpr = triageModule?.config?.globalSchedule || '*/5 * * * *';
    }
    return { scheduledRule, cronExpr };
  }, [triageRules, triageModule]);

  useEffect(() => {
    const { cronExpr } = scheduleMeta;
    if (!cronExpr) {
      setCountdownText('');
      return;
    }

    const updateTimer = () => {
      const now = new Date();
      const nextRun = getNextCronDate(cronExpr, now);

      if (
        lastNextRunRef.current &&
        nextRun.getTime() !== lastNextRunRef.current
      ) {
        accumulatedPausedMsRef.current = 0;
        if (isTimerPaused) {
          pausedTimeRef.current = Date.now();
        }
      }
      lastNextRunRef.current = nextRun.getTime();

      const baseDiffMs = nextRun.getTime() - now.getTime();
      const currentPausedMs =
        isTimerPaused && pausedTimeRef.current > 0
          ? Date.now() - pausedTimeRef.current
          : 0;
      const adjustedDiffMs =
        baseDiffMs + accumulatedPausedMsRef.current + currentPausedMs;

      if (adjustedDiffMs <= 0) {
        setCountdownText('Running...');
        const minuteKey = Math.floor(nextRun.getTime() / 60000);
        if (autoRunTriggeredRef.current !== minuteKey) {
          autoRunTriggeredRef.current = minuteKey;
          if (!isTimerPaused) {
            handleManualRunTriage();
          }
        }
        return;
      }

      const totalSec = Math.floor(adjustedDiffMs / 1000);
      const min = Math.floor(totalSec / 60);
      const sec = totalSec % 60;
      setCountdownText(min > 0 ? `${min}m ${sec}s` : `${sec}s`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [scheduleMeta, isTimerPaused]);

  const handleToggleTimerPause = () => {
    const newVal = !isTimerPaused;
    setIsTimerPaused(newVal);
    localStorage.setItem('auto_distribution_paused', String(newVal));
    if (updateTenant && tenant) {
      updateTenant({
        workspaceSettings: {
          ...((tenant.workspaceSettings as object) || {}),
          triageAutoDistributionPaused: newVal,
        },
      }).catch(() => {});
    }
    if (newVal) {
      pausedTimeRef.current = Date.now();
    } else {
      if (pausedTimeRef.current > 0) {
        accumulatedPausedMsRef.current += Date.now() - pausedTimeRef.current;
      }
      pausedTimeRef.current = 0;
    }
  };

  const loadRecordComments = async (recordId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/data/${recordId}/comments`, {
        headers: {
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const comms = await res.json();
        setComments(comms);
      }
    } catch (err) {
      console.error('Failed to load comments:', err);
    }
  };

  const postSystemComment = async (recordId: string, text: string) => {
    try {
      await fetch(`${API_BASE_URL}/api/data/${recordId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          body: text,
          author: 'System Workflow',
        }),
      });
    } catch (err) {
      console.error('Failed to post system comment:', err);
    }
  };

  const handlePostComment = async () => {
    if (!newCommentBody.trim() || !selectedRecord) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/${selectedRecord.id}/comments`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            body: newCommentBody,
            author:
              user?.user_metadata?.full_name || user?.email || 'System User',
          }),
        }
      );
      if (res.ok) {
        setNewCommentBody('');
        loadRecordComments(selectedRecord.id);
        toast.success('Note added');
      }
    } catch (err) {
      toast.error('Failed to add note');
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selectedRecord) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: newStatus,
            moduleId: triageModule.id,
          }),
        }
      );
      if (res.ok) {
        toast.success(`Submission status updated to: ${newStatus}`);
        await loadInboxRecords();
        setSelectedRecord((prev: any) =>
          prev ? { ...prev, status: newStatus } : null
        );
        loadRecordComments(selectedRecord.id);
      } else {
        throw new Error('Failed to update status');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleSaveForm = async () => {
    if (!selectedRecord || !triageModule) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            moduleId: triageModule.id,
            ...editedFormData,
          }),
        }
      );
      if (res.ok) {
        const updatedRecord = await res.json();
        toast.success('Pre-assessment form updated successfully');
        await loadInboxRecords();
        setSelectedRecord(updatedRecord);
        setIsEditingForm(false);
      } else {
        const err = await res.json();
        throw new Error(
          err.error || 'Failed to save pre-assessment form changes'
        );
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to save pre-assessment form changes');
    }
  };

  const handleTriggerRule = async (ruleId: string) => {
    if (!selectedRecord) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/automations/${ruleId}/trigger`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ recordId: selectedRecord.id }),
        }
      );

      if (res.ok) {
        toast.success('Routing rule executed successfully');
        queryClient.invalidateQueries({ queryKey: ['records'] });
        setSelectedRecord(null);
        loadInboxRecords();
      } else {
        const errObj = await res.json();
        throw new Error(errObj.error || 'Failed to trigger routing rule');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleManualDispatch = async () => {
    if (!selectedRecord || !selectedTargetModuleId) return;
    setRoutingInProgress(true);

    try {
      const targetModule = modules.find(
        (m: any) => m.id === selectedTargetModuleId
      );
      if (!targetModule) throw new Error('Target module not found');

      const sourceFields = getRecordFields(selectedRecord);
      const dispatchPayload: Record<string, any> = {
        moduleId: selectedTargetModuleId,
        associations: [],
        path: null,
      };

      Object.entries(mappings).forEach(([targetFieldId, mappingConfig]) => {
        if (mappingConfig.type === 'source') {
          dispatchPayload[targetFieldId] = sourceFields[mappingConfig.value];
        } else if (mappingConfig.type === 'custom') {
          dispatchPayload[targetFieldId] = mappingConfig.value;
        }
      });

      const targetFields = flattenFields(
        targetModule.layout || targetModule.fields || []
      );
      const missingRequired = targetFields.filter(
        (f) => f.required && !dispatchPayload[f.id] && !dispatchPayload[f.name]
      );
      if (missingRequired.length > 0) {
        toast.warning(
          `Notice: Destination requires "${missingRequired
            .slice(0, 3)
            .map((f) => f.label || f.name)
            .join(', ')}". Dispatching with available mapped data.`
        );
      }

      const createRes = await fetch(`${API_BASE_URL}/api/data/records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(dispatchPayload),
      });

      if (!createRes.ok) {
        const errObj = await createRes.json();
        throw new Error(
          errObj.error || 'Failed to create record in destination module'
        );
      }

      const newRecord = await createRes.json();

      const archiveRes = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: 'Routed',
            moduleId: triageModule.id,
          }),
        }
      );

      if (archiveRes.ok) {
        const userLabel =
          user?.user_metadata?.full_name || user?.email || 'System User';
        await postSystemComment(
          selectedRecord.id,
          `Record successfully routed to standard module "${targetModule.name}" (Record ID: ${newRecord.id}) by ${userLabel}`
        );
        toast.success(
          `Submission successfully routed to "${targetModule.name}"!`
        );
      }

      setIsRouting(false);
      setSelectedRecord(null);
      queryClient.invalidateQueries({ queryKey: ['records'] });
      await loadInboxRecords();
    } catch (err: any) {
      toast.error(err.message || 'Routing failed');
    } finally {
      setRoutingInProgress(false);
    }
  };

  const handleDefaultRoute = async () => {
    const originalModule = getOriginalModule(selectedRecord, modules);
    if (!selectedRecord || !originalModule) return;
    setRoutingInProgress(true);

    try {
      const sourceFields = getRecordFields(selectedRecord);
      const targetFields = flattenFields(
        originalModule.layout || originalModule.config?.layout || []
      );

      const dispatchPayload: Record<string, any> = {
        moduleId: originalModule.id,
        associations: [],
        path: null,
      };

      targetFields.forEach((field: any) => {
        if (field.type === 'section' || field.type === 'row') return;
        if (sourceFields[field.id] !== undefined) {
          dispatchPayload[field.id] = sourceFields[field.id];
        }
      });

      const createRes = await fetch(`${API_BASE_URL}/api/data/records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(dispatchPayload),
      });

      if (!createRes.ok) {
        const errObj = await createRes.json();
        throw new Error(
          errObj.error || 'Failed to create record in destination module'
        );
      }

      const newRecord = await createRes.json();

      const archiveRes = await fetch(
        `${API_BASE_URL}/api/data/records/${selectedRecord.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: 'Routed',
            moduleId: triageModule.id,
          }),
        }
      );

      if (archiveRes.ok) {
        const userLabel =
          user?.user_metadata?.full_name || user?.email || 'System User';
        await postSystemComment(
          selectedRecord.id,
          `Record routed automatically to original module "${originalModule.name}" (Record ID: ${newRecord.id}) by ${userLabel}`
        );
        toast.success(
          `Submission routed successfully to "${originalModule.name}"!`
        );
      }

      setSelectedRecord(null);
      queryClient.invalidateQueries({ queryKey: ['records'] });
      await loadInboxRecords();
    } catch (err: any) {
      toast.error(err.message || 'Default routing failed');
    } finally {
      setRoutingInProgress(false);
    }
  };

  const kpis = useMemo(() => {
    let pending = 0,
      needsInfo = 0,
      routed = 0,
      rejected = 0;
    records.forEach((r) => {
      const s = (r.status || 'new').toLowerCase();
      if (s === 'new' || s === 'in review' || s === 'in_review' || s === 'active')
        pending++;
      else if (s === 'needs info' || s === 'needs_info') needsInfo++;
      else if (s === 'routed' || s === 'archived') routed++;
      else if (s === 'rejected') rejected++;
    });
    return { pending, needsInfo, routed, rejected };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((rec) => {
      const fields = getRecordFields(rec);
      const displayName = String(
        fields.submitted_by ||
          fields.name ||
          fields.fullName ||
          fields.email ||
          'Anonymous Submission'
      ).toLowerCase();
      const displayDesc = String(
        fields.description || fields.issueDescription || ''
      ).toLowerCase();
      const customerRef = String(getRecordCustomerRef(rec)).toLowerCase();

      if (
        q &&
        !displayName.includes(q) &&
        !displayDesc.includes(q) &&
        !customerRef.includes(q)
      ) {
        return false;
      }

      if (onlyMine && currentMemberId) {
        const aType = fields.assigneeType || rec.assigneeType || 'USER';
        const aId = fields.assigneeId || rec.assigneeId;
        if (aType !== 'USER' || aId !== currentMemberId) return false;
      }

      const statusLower = (rec.status || 'new').toLowerCase();
      if (activeFilter === 'pending') {
        return (
          statusLower === 'new' ||
          statusLower === 'in review' ||
          statusLower === 'in_review' ||
          statusLower === 'active'
        );
      }
      if (activeFilter === 'needs_info') {
        return statusLower === 'needs info' || statusLower === 'needs_info';
      }
      if (activeFilter === 'routed') {
        return statusLower === 'routed' || statusLower === 'archived';
      }
      if (activeFilter === 'rejected') {
        return statusLower === 'rejected';
      }
      return true;
    });

    return list.sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
  }, [records, searchQuery, activeFilter, onlyMine, currentMemberId, sortOrder]);

  const handleAutoMap = () => {
    if (!selectedTargetModuleId) return;
    const targetModule = modules.find(
      (m: any) => m.id === selectedTargetModuleId
    );
    if (!targetModule) return;

    const targetFields = flattenFields(
      targetModule.layout || targetModule.config?.layout || []
    );
    const sourceFields = getRecordFields(selectedRecord);
    const sourceKeys = Object.keys(sourceFields);

    const newMappings = { ...mappings };
    targetFields.forEach((field: any) => {
      if (field.type === 'section' || field.type === 'row') return;
      const autoKey = findAutoMapKey(field.id, field.label || '', sourceKeys);
      if (autoKey) {
        newMappings[field.id] = { type: 'source', value: autoKey };
      }
    });
    setMappings(newMappings);
    toast.success('Auto-mapped matching fields');
    setTimeout(updatePortCoordinates, 100);
  };

  const handleClearAllMappings = () => {
    setMappings({});
    toast.success('Cleared all mappings');
    setTimeout(updatePortCoordinates, 100);
  };

  const renderRoutingModal = () => {
    const originalModule = selectedRecord
      ? getOriginalModule(selectedRecord, modules)
      : null;

    return (
      <AuroraModal
        isOpen={Boolean(isRouting && selectedRecord)}
        onClose={() => setIsRouting(false)}
        className="max-w-5xl h-[85vh]"
      >
        <AuroraModalHeader
          title="Manual Intake Work Dispatcher"
          subtitle="Map incoming submission fields to the target business module's schema."
          icon={<GitFork size={18} />}
          tone="indigo"
          onClose={() => setIsRouting(false)}
          actions={
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                Destination:
              </span>
              <select
                value={selectedTargetModuleId}
                onChange={(e) => setSelectedTargetModuleId(e.target.value)}
                className="h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="">Select Target Module...</option>
                {modules
                  ?.filter(
                    (m: any) =>
                      m.enabled &&
                      m.type !== 'PAGE' &&
                      m.id !== triageModule?.id &&
                      m.isIntakeTriage !== true &&
                      m.config?.isIntakeTriage !== true
                  )
                  .map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </div>
          }
        />

        {/* Modal Body / Canvas */}
        <div className="flex-1 overflow-hidden relative flex bg-zinc-50/70 dark:bg-zinc-950">
          {selectedTargetModuleId ? (
            <div className="flex-1 flex overflow-hidden relative">
              {/* SVG Connections Overlay Canvas */}
              <svg
                ref={canvasRef}
                className="absolute inset-0 pointer-events-none w-full h-full z-10"
              >
                <defs>
                  <linearGradient
                    id="wire-gradient"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#9333ea" stopOpacity="0.85" />
                  </linearGradient>
                </defs>

                {(() => {
                  const targetModule = modules.find(
                    (m: any) => m.id === selectedTargetModuleId
                  );
                  if (!targetModule) return null;
                  const targetFields = flattenFields(
                    targetModule.layout || targetModule.config?.layout || []
                  );

                  return targetFields.map((field: any) => {
                    const currentMap = mappings[field.id];
                    if (!currentMap || currentMap.type !== 'source') return null;

                    const start = portCoords[`source-${currentMap.value}`];
                    const end = portCoords[`target-${field.id}`];
                    if (!start || !end) return null;

                    const dx = Math.abs(end.x - start.x) * 0.4;
                    const pathData = `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;

                    return (
                      <g key={field.id}>
                        <path
                          d={pathData}
                          fill="none"
                          stroke="rgba(79, 70, 229, 0.14)"
                          strokeWidth="4.5"
                        />
                        <path
                          d={pathData}
                          fill="none"
                          stroke="url(#wire-gradient)"
                          strokeWidth="1.75"
                        />
                      </g>
                    );
                  });
                })()}
              </svg>

              {/* Left Column: Source Fields */}
              <div
                onScroll={updatePortCoordinates}
                className="w-[38%] overflow-y-auto p-5 space-y-2.5 custom-scrollbar border-r border-zinc-200/80 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/30"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    Source Fields
                  </span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full">
                    Click port to connect
                  </span>
                </div>

                {(selectedRecord
                  ? Object.keys(getRecordFields(selectedRecord))
                  : []
                )
                  .filter((k) => !k.startsWith('_'))
                  .map((k) => {
                    const label = getFieldLabel(k, originalModule);
                    const val = selectedRecord
                      ? getRecordFields(selectedRecord)[k]
                      : undefined;
                    const displayValue =
                      val === undefined || val === null
                        ? ''
                        : typeof val === 'object'
                          ? JSON.stringify(val)
                          : String(val);
                    const isSelected = activeSourcePort === k;

                    return (
                      <div
                        key={k}
                        className={cn(
                          'p-3 bg-white dark:bg-zinc-900 border rounded-xl flex items-center justify-between group transition-all',
                          isSelected
                            ? 'border-indigo-500 ring-2 ring-indigo-500/15'
                            : 'border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        )}
                      >
                        <div className="flex-1 min-w-0 pr-3">
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 block truncate">
                            {label}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate block mt-0.5">
                            {displayValue || 'Empty'}
                          </span>
                        </div>

                        <button
                          type="button"
                          data-port-id={`source-${k}`}
                          onClick={() =>
                            setActiveSourcePort(isSelected ? null : k)
                          }
                          className={cn(
                            'w-5 h-5 rounded-full flex items-center justify-center transition-all relative cursor-pointer outline-none shrink-0',
                            isSelected
                              ? 'bg-indigo-600 text-white scale-110 shadow-sm'
                              : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 border border-zinc-300 dark:border-zinc-700'
                          )}
                        >
                          <div
                            className={cn(
                              'w-2 h-2 rounded-full',
                              isSelected
                                ? 'bg-white'
                                : 'bg-zinc-400 group-hover:bg-indigo-500'
                            )}
                          />
                        </button>
                      </div>
                    );
                  })}
              </div>

              {/* Middle Connector Space */}
              <div className="w-[24%] border-r border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 relative flex flex-col justify-center items-center p-4">
                <div className="text-center space-y-2.5 select-none">
                  {activeSourcePort ? (
                    <>
                      <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mx-auto">
                        <GitFork size={15} />
                      </div>
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        Select destination port
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[150px] mx-auto">
                        Click a target port on the right to connect{' '}
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {getFieldLabel(activeSourcePort, originalModule)}
                        </span>
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-9 h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-400 rounded-full flex items-center justify-center mx-auto">
                        <Info size={15} />
                      </div>
                      <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Visual Mapper
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[150px] mx-auto">
                        Select a source port on the left, then click a target port on the right.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Right Column: Target Fields */}
              <div
                onScroll={updatePortCoordinates}
                className="w-[38%] overflow-y-auto p-5 space-y-2.5 custom-scrollbar bg-white/60 dark:bg-zinc-900/30"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    Destination Fields
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutoMap}
                      className="px-2.5 py-1 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 rounded-lg border border-indigo-200/80 dark:border-indigo-500/30 cursor-pointer transition-colors"
                    >
                      Auto-map
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllMappings}
                      className="px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {(() => {
                  const targetModule = modules.find(
                    (m: any) => m.id === selectedTargetModuleId
                  );
                  if (!targetModule) return null;
                  const targetFields = flattenFields(
                    targetModule.layout || targetModule.config?.layout || []
                  );

                  return targetFields.map((field: any) => {
                    if (field.type === 'section' || field.type === 'row')
                      return null;
                    const currentMap = mappings[field.id] || {
                      type: 'ignore',
                      value: '',
                    };
                    const isMapped = currentMap.type === 'source';
                    const isCustom = currentMap.type === 'custom';
                    const isIgnored = currentMap.type === 'ignore';

                    return (
                      <div
                        key={field.id}
                        className={cn(
                          'p-3 bg-white dark:bg-zinc-900 border rounded-xl flex flex-col gap-2 transition-all',
                          isMapped
                            ? 'border-indigo-300/80 dark:border-indigo-500/40'
                            : isCustom
                              ? 'border-amber-300/80 dark:border-amber-500/40'
                              : 'border-zinc-200/80 dark:border-zinc-800'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              data-port-id={`target-${field.id}`}
                              onClick={() => {
                                if (activeSourcePort) {
                                  setMappings((prev) => ({
                                    ...prev,
                                    [field.id]: {
                                      type: 'source',
                                      value: activeSourcePort,
                                    },
                                  }));
                                  setActiveSourcePort(null);
                                  setTimeout(updatePortCoordinates, 100);
                                }
                              }}
                              className={cn(
                                'w-5 h-5 rounded-full flex items-center justify-center transition-all relative cursor-pointer outline-none shrink-0',
                                isMapped
                                  ? 'bg-purple-600 text-white shadow-sm'
                                  : activeSourcePort
                                    ? 'bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-400 scale-105'
                                    : 'bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700'
                              )}
                            >
                              <div
                                className={cn(
                                  'w-2 h-2 rounded-full',
                                  isMapped
                                    ? 'bg-white'
                                    : activeSourcePort
                                      ? 'bg-indigo-500'
                                      : 'bg-zinc-400'
                                )}
                              />
                            </button>

                            <div className="min-w-0">
                              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 block truncate">
                                {field.label || field.id}
                                {field.required && (
                                  <span className="text-rose-500 ml-0.5">*</span>
                                )}
                              </span>
                              <span className="text-[10px] text-zinc-400 dark:text-zinc-500 capitalize">
                                {field.type}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 rounded-lg p-0.5 text-[10px] font-medium shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setMappings((prev) => ({
                                  ...prev,
                                  [field.id]: { type: 'ignore', value: '' },
                                }));
                                setTimeout(updatePortCoordinates, 100);
                              }}
                              className={cn(
                                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                                isIgnored
                                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-2xs'
                                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                              )}
                            >
                              Ignore
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMappings((prev) => ({
                                  ...prev,
                                  [field.id]: { type: 'custom', value: '' },
                                }));
                                setTimeout(updatePortCoordinates, 100);
                              }}
                              className={cn(
                                'px-2 py-0.5 rounded-md transition-all cursor-pointer',
                                isCustom
                                  ? 'bg-amber-500 text-white shadow-2xs'
                                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                              )}
                            >
                              Custom
                            </button>
                          </div>
                        </div>

                        {isMapped && (
                          <div className="flex items-center justify-between bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 px-2.5 py-1.5 rounded-lg text-[11px] text-indigo-700 dark:text-indigo-300">
                            <div className="truncate pr-2">
                              <span className="text-[10px] text-indigo-500 dark:text-indigo-400 mr-1">
                                From:
                              </span>
                              <span className="font-medium">
                                {getFieldLabel(currentMap.value, originalModule)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setMappings((prev) => {
                                  const next = { ...prev };
                                  delete next[field.id];
                                  return next;
                                });
                                setTimeout(updatePortCoordinates, 100);
                              }}
                              className="text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 font-medium text-[10px] cursor-pointer shrink-0"
                            >
                              Disconnect
                            </button>
                          </div>
                        )}

                        {isCustom && (
                          <input
                            type="text"
                            value={currentMap.value || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setMappings((prev) => ({
                                ...prev,
                                [field.id]: { type: 'custom', value: val },
                              }));
                            }}
                            placeholder="Enter custom value..."
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                          />
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                <GitFork size={20} />
              </div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                Select a destination module
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs leading-relaxed">
                Choose a business module in the header to load its schema and map incoming submission fields.
              </p>
            </div>
          )}
        </div>

        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setIsRouting(false)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleManualDispatch}
            disabled={routingInProgress || !selectedTargetModuleId}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            <GitFork
              size={13}
              className={routingInProgress ? 'animate-spin' : ''}
            />
            {routingInProgress ? 'Dispatching...' : 'Dispatch Submission'}
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    );
  };

  const filterChips: {
    id: 'pending' | 'needs_info' | 'routed' | 'rejected' | 'all';
    label: string;
    count: number;
    activeClass: string;
    dotClass?: string;
  }[] = [
    {
      id: 'pending',
      label: 'Pending',
      count: kpis.pending,
      activeClass:
        'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30',
      dotClass: 'bg-indigo-500',
    },
    {
      id: 'needs_info',
      label: 'Needs info',
      count: kpis.needsInfo,
      activeClass:
        'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
      dotClass: 'bg-amber-500',
    },
    {
      id: 'routed',
      label: 'Routed',
      count: kpis.routed,
      activeClass:
        'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
      dotClass: 'bg-blue-500',
    },
    {
      id: 'rejected',
      label: 'Rejected',
      count: kpis.rejected,
      activeClass:
        'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
      dotClass: 'bg-rose-500',
    },
    {
      id: 'all',
      label: 'All',
      count: records.length,
      activeClass:
        'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100',
    },
  ];

  const selectedOriginalModule = selectedRecord
    ? getOriginalModule(selectedRecord, modules)
    : null;

  return (
    <div className="flex flex-col w-full flex-1 min-h-0 h-full bg-white dark:bg-zinc-950 overflow-hidden relative">
      {/* Top Bar: Unified Google Workspace Header & Search Pill */}
      <div className="sticky top-0 z-30 bg-white dark:bg-zinc-950 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Title, Total Count & Tonal Search Pill */}
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <h1 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-1.5 shrink-0">
            <span>Triage</span>
            <span className="text-[11px] font-normal text-zinc-400 font-mono">
              ({records.length})
            </span>
          </h1>

          <div className="relative w-56 sm:w-64 focus-within:sm:w-72 h-8 flex items-center transition-all duration-200">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
              size={14}
            />
            <input
              type="text"
              placeholder="Search submissions or refs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 bg-zinc-100/85 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:bg-white dark:focus:bg-zinc-900 border border-transparent focus:border-indigo-400/80 dark:focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 rounded-full pl-8.5 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Right: Auto-Distribution Pill, Refresh & View Switcher */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {scheduleMeta.cronExpr && countdownText && (
            <div
              className="flex items-center gap-2 h-8 pl-3 pr-1 rounded-full bg-zinc-100/85 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs shrink-0"
              title={`${scheduleMeta.scheduledRule ? `Rule: ${scheduleMeta.scheduledRule.name}` : 'Global Queue Schedule'} (${scheduleMeta.cronExpr})`}
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  isTimerPaused
                    ? 'bg-amber-500'
                    : 'bg-emerald-500 animate-pulse'
                )}
              />
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 hidden sm:inline">
                {isTimerPaused ? 'Paused' : 'Next check'}
              </span>
              <span
                className={cn(
                  'text-[11px] font-mono font-medium',
                  isTimerPaused
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-900 dark:text-zinc-100'
                )}
              >
                {countdownText}
              </span>

              <span className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-700" />

              <button
                type="button"
                onClick={handleToggleTimerPause}
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer',
                  isTimerPaused
                    ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-500/20'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                )}
                title={
                  isTimerPaused
                    ? 'Resume auto-distribution'
                    : 'Pause auto-distribution'
                }
              >
                {isTimerPaused ? <Play size={11} /> : <Pause size={11} />}
              </button>

              <button
                type="button"
                onClick={handleManualRunTriage}
                disabled={isRunningTriage}
                className="h-6 px-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                title="Run auto-distribution now"
              >
                <Zap
                  size={10}
                  className={isRunningTriage ? 'animate-pulse' : ''}
                />
                <span>{isRunningTriage ? 'Running' : 'Run now'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={loadInboxRecords}
            disabled={loading || isRecordsFetching}
            className="flex items-center justify-center w-8 h-8 rounded-full text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Refresh queue"
          >
            <RefreshCw
              size={14}
              className={cn((loading || isRecordsFetching) && 'animate-spin')}
            />
          </button>

          {/* View Switcher */}
          <div className="flex items-center p-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              title="Split inbox view"
              className={cn(
                'p-1.5 rounded-full transition-all cursor-pointer',
                viewMode === 'split'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <Columns size={13} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Queue table view"
              className={cn(
                'p-1.5 rounded-full transition-all cursor-pointer',
                viewMode === 'table'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <LayoutList size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Chips Bar: Material 3 Tonal Status & Quarantine Strip */}
      <div className="px-5 pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 flex-wrap">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveFilter(chip.id)}
                className={cn(
                  'h-7.5 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer border inline-flex items-center gap-1.5',
                  active
                    ? chip.activeClass
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                )}
              >
                {chip.dotClass && (
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full shrink-0',
                      chip.dotClass
                    )}
                  />
                )}
                <span>{chip.label}</span>
                <span
                  className={cn(
                    'text-[11px] font-mono',
                    active ? 'opacity-85' : 'text-zinc-400 dark:text-zinc-500'
                  )}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}

          {currentMemberId && (
            <>
              <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5 hidden sm:block" />
              <button
                type="button"
                onClick={() => setOnlyMine((v) => !v)}
                className={cn(
                  'h-7.5 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer border inline-flex items-center gap-1.5',
                  onlyMine
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                )}
              >
                <UserCheck size={12} />
                <span>Assigned to me</span>
              </button>
            </>
          )}

          {(searchQuery || onlyMine) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setOnlyMine(false);
              }}
              className="h-7.5 px-2.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Right: Security Quarantine Pill */}
        <Link
          to="/workspace/settings/intake?tab=security"
          className={cn(
            'h-7.5 px-3 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-all',
            quarantineCount > 0
              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30 hover:bg-rose-100/80 dark:hover:bg-rose-500/20'
              : 'bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          )}
          title="Review quarantined submissions"
        >
          <ShieldAlert
            size={12}
            className={quarantineCount > 0 ? 'text-rose-500' : 'text-zinc-400'}
          />
          <span>Quarantine</span>
          <span
            className={cn(
              'text-[11px] font-mono px-1.5 py-0 rounded-full',
              quarantineCount > 0
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200 font-semibold'
                : 'text-zinc-400'
            )}
          >
            {quarantineCount}
          </span>
        </Link>
      </div>

      {/* Main Workspace Surface */}
      {modulesLoading ? (
        <PageLoader
          variant="panel"
          label="Loading Triage..."
          className="flex-1"
        />
      ) : !triageModule ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-400 flex items-center justify-center mb-3">
            <Inbox size={22} />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Triage is not configured
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm leading-relaxed">
            The Triage intake module is currently being provisioned. Refresh the page once setup finishes.
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* Full-Width Google-Style Queue Table View */
        <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
          {filteredRecords.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-12 text-center">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <CheckCircle2 size={20} />
              </div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                Queue is clear
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
                No submissions match the current filter or search query.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur-xs border-b border-zinc-200/80 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 pl-5 pr-3">Submission</th>
                  <th className="py-2.5 px-3">Ref</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Assignee</th>
                  <th className="py-2.5 px-3">Received</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {filteredRecords.map((rec) => {
                  const fields = getRecordFields(rec);
                  const displayName =
                    fields.submitted_by ||
                    fields.name ||
                    fields.fullName ||
                    fields.email ||
                    'Anonymous Submission';
                  const displayDesc =
                    fields.description ||
                    fields.issueDescription ||
                    'No description provided.';
                  const displaySource = fields._submissionSource || 'API Webhook';
                  const statusStyles = getStatusStyles(rec.status);
                  const refCode = getRecordCustomerRef(rec);
                  const assigneeName = getAssigneeDisplayName(rec);
                  const hasValidationErr =
                    rec.validationErrors && rec.validationErrors.length > 0;

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => {
                        setSelectedRecord(rec);
                        setViewMode('split');
                      }}
                      className="hover:bg-zinc-50/90 dark:hover:bg-zinc-900/60 cursor-pointer transition-colors group"
                    >
                      <td className="py-3 pl-5 pr-3 max-w-[320px]">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {displayName}
                          </span>
                          {hasValidationErr && (
                            <span
                              title={
                                rec.validationErrors[0]?.message ||
                                'Validation notice'
                              }
                              className="inline-flex shrink-0"
                            >
                              <AlertCircle
                                size={13}
                                className="text-rose-500"
                              />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {displayDesc}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {refCode ? (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {refCode}
                          </span>
                        ) : (
                          <span className="text-zinc-300 dark:text-zinc-700">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                        {displaySource}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border',
                            statusStyles.pill
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              statusStyles.dot
                            )}
                          />
                          {statusStyles.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                        {assigneeName || (
                          <span className="text-zinc-400 dark:text-zinc-600">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                        {formatCompactTime(rec.createdAt)}
                      </td>
                      <td
                        className="py-3 pl-3 pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRecord(rec);
                            setIsRouting(true);
                          }}
                          className="h-7 px-2.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 hover:text-white text-indigo-700 dark:text-indigo-300 text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <GitFork size={11} />
                          Route
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* Full-Height Split Inbox View (Edge-to-Edge Google Workspace Layout) */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Queue Stream */}
          <aside className="w-[330px] lg:w-[370px] shrink-0 border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-950 flex flex-col min-h-0">
            {/* Compact List Sub-header */}
            <div className="px-4 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
              <span>
                {filteredRecords.length}{' '}
                {filteredRecords.length === 1 ? 'submission' : 'submissions'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                title="Toggle sort order"
              >
                <ArrowUpDown size={11} />
                <span>{sortOrder === 'newest' ? 'Newest' : 'Oldest'}</span>
              </button>
            </div>

            {/* Scrollable List */}
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/60 dark:divide-zinc-800/70 custom-scrollbar">
              {filteredRecords.map((rec) => {
                const fields = getRecordFields(rec);
                const isSelected = selectedRecord?.id === rec.id;
                const displayName =
                  fields.submitted_by ||
                  fields.name ||
                  fields.fullName ||
                  fields.email ||
                  'Anonymous Submission';
                const displayDesc =
                  fields.description ||
                  fields.issueDescription ||
                  'No description provided.';
                const displaySource = fields._submissionSource || 'API Webhook';
                const statusStyles = getStatusStyles(rec.status);
                const refCode = getRecordCustomerRef(rec);
                const hasValidationErr =
                  rec.validationErrors && rec.validationErrors.length > 0;

                return (
                  <button
                    type="button"
                    key={rec.id}
                    onClick={() => setSelectedRecord(rec)}
                    className={cn(
                      'w-full px-4 py-3 text-left cursor-pointer transition-colors relative block',
                      isSelected
                        ? 'bg-indigo-50/75 dark:bg-indigo-500/10'
                        : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60'
                    )}
                  >
                    {isSelected && (
                      <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-[13px] font-semibold truncate',
                          isSelected
                            ? 'text-indigo-950 dark:text-white'
                            : 'text-zinc-900 dark:text-zinc-100'
                        )}
                      >
                        {displayName}
                      </span>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0 tabular-nums">
                        {formatCompactTime(rec.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {displayDesc}
                    </p>

                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border',
                          statusStyles.pill
                        )}
                      >
                        <span
                          className={cn(
                            'w-1.5 h-1.5 rounded-full',
                            statusStyles.dot
                          )}
                        />
                        {statusStyles.label}
                      </span>

                      {refCode && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-mono">
                          {refCode}
                        </span>
                      )}

                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate max-w-[110px]">
                        {displaySource}
                      </span>

                      {hasValidationErr && (
                        <span
                          className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400"
                          title={
                            rec.validationErrors[0]?.message ||
                            'Validation notice'
                          }
                        >
                          <AlertCircle size={11} />
                          Issue
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredRecords.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                    <CheckCircle2 size={18} />
                  </div>
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Queue is empty
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 max-w-[210px] leading-relaxed">
                    No submissions match your current status filter or search.
                  </p>
                </div>
              )}
            </div>
          </aside>

          {/* Right Detail Workspace */}
          <main className="flex-1 min-w-0 flex flex-col bg-white dark:bg-zinc-950 overflow-hidden">
            {selectedRecord ? (
              <>
                {/* Sticky Detail Header */}
                <div className="px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shrink-0 space-y-3">
                  {/* Top Row: Identity + Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-white truncate">
                        {getRecordFields(selectedRecord).submitted_by ||
                          getRecordFields(selectedRecord).name ||
                          getRecordFields(selectedRecord).email ||
                          'Ingested Submission'}
                      </h2>

                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0',
                          getStatusStyles(selectedRecord.status).pill
                        )}
                      >
                        <span
                          className={cn(
                            'w-1.5 h-1.5 rounded-full',
                            getStatusStyles(selectedRecord.status).dot
                          )}
                        />
                        {getStatusStyles(selectedRecord.status).label}
                      </span>

                      {getRecordCustomerRef(selectedRecord) && (
                        <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 shrink-0">
                          {getRecordCustomerRef(selectedRecord)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setIsRouting(true)}
                        className="h-8 px-3.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <GitFork size={13} />
                        <span>Route submission</span>
                      </button>

                      {selectedRecord.status?.toLowerCase() !== 'needs info' &&
                        selectedRecord.status?.toLowerCase() !==
                          'needs_info' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange('Needs Info')}
                            className="h-8 px-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-amber-50 dark:hover:bg-amber-500/10 hover:border-amber-300 dark:hover:border-amber-500/40 text-zinc-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <HelpCircle size={13} />
                            <span>Needs info</span>
                          </button>
                        )}

                      {selectedRecord.status?.toLowerCase() !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange('Rejected')}
                          className="h-8 px-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-300 dark:hover:border-rose-500/40 text-zinc-700 dark:text-zinc-200 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <XCircle size={13} />
                          <span>Reject</span>
                        </button>
                      )}

                      {selectedRecord.status?.toLowerCase() !== 'new' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange('New')}
                          className="h-8 px-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:border-emerald-300 dark:hover:border-emerald-500/40 text-zinc-700 dark:text-zinc-200 hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RotateCcw size={13} />
                          <span>Re-open</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Secondary Meta & Assignment Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Assignee
                      </span>

                      <select
                        value={
                          getRecordFields(selectedRecord).assigneeType || 'USER'
                        }
                        onChange={(e) =>
                          handleAssigneeTypeChange(e.target.value)
                        }
                        className="h-7 bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value="USER">User</option>
                        <option value="TEAM">Team</option>
                        <option value="POSITION">Position</option>
                      </select>

                      {(() => {
                        const type =
                          getRecordFields(selectedRecord).assigneeType || 'USER';
                        const currentValue =
                          getRecordFields(selectedRecord).assigneeId || '';

                        if (type === 'USER') {
                          return (
                            <select
                              value={currentValue}
                              onChange={(e) =>
                                handleAssigneeChange(
                                  e.target.value || null,
                                  'USER'
                                )
                              }
                              className="h-7 bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[220px]"
                            >
                              <option value="">Unassigned</option>
                              {members?.map((m: any) => {
                                const memberTeam =
                                  teams?.find((t: any) => t.id === m.teamId)
                                    ?.name || '';
                                const suffix = [m.position, memberTeam]
                                  .filter(Boolean)
                                  .join(' · ');
                                return (
                                  <option key={m.id} value={m.id}>
                                    {m.name || m.email}{' '}
                                    {suffix ? `(${suffix})` : ''}
                                  </option>
                                );
                              })}
                            </select>
                          );
                        }
                        if (type === 'TEAM') {
                          return (
                            <select
                              value={currentValue}
                              onChange={(e) =>
                                handleAssigneeChange(
                                  e.target.value || null,
                                  'TEAM'
                                )
                              }
                              className="h-7 bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                            >
                              <option value="">Select Team...</option>
                              {teams?.map((t: any) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          );
                        }
                        return (
                          <select
                            value={currentValue}
                            onChange={(e) =>
                              handleAssigneeChange(
                                e.target.value || null,
                                'POSITION'
                              )
                            }
                            className="h-7 bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                          >
                            <option value="">Select Position...</option>
                            {positions?.map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        );
                      })()}

                      {currentMemberId &&
                        (getRecordFields(selectedRecord).assigneeType ===
                          'USER' &&
                        getRecordFields(selectedRecord).assigneeId ===
                          currentMemberId ? (
                          <button
                            type="button"
                            onClick={() => handleAssigneeChange(null, 'USER')}
                            className="h-7 px-2.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                          >
                            Unassign
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleAssigneeChange(currentMemberId, 'USER')
                            }
                            className="h-7 px-2.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 rounded-lg transition-colors cursor-pointer"
                          >
                            Assign to me
                          </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                      <Clock size={12} />
                      <span>
                        {new Date(selectedRecord.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Google-Style Underline Tabs */}
                <div className="px-6 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center gap-5 shrink-0 bg-white dark:bg-zinc-950 overflow-x-auto">
                  {[
                    { id: 'assessment', label: 'Pre-Assessment' },
                    ...(selectedOriginalModule
                      ? [{ id: 'default_map', label: 'Default Mapping' }]
                      : []),
                    { id: 'source', label: 'Source' },
                    {
                      id: 'activity',
                      label: `Activity (${comments.length})`,
                    },
                    {
                      id: 'rules',
                      label: `Rules (${triageRules.length})`,
                    },
                  ].map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id as any)}
                        className={cn(
                          'py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                          active
                            ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Detail Content */}
                <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar">
                  <div className="max-w-4xl space-y-5">
                    {/* Sanitization Warnings Alert Banner */}
                    {(() => {
                      const fields = getRecordFields(selectedRecord);
                      const flags =
                        fields._sanitizationFlags ||
                        selectedRecord._sanitizationFlags;
                      if (!flags || !Array.isArray(flags) || flags.length === 0)
                        return null;

                      return (
                        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 text-amber-800 dark:text-amber-300 px-4 py-3 rounded-xl flex items-start gap-2.5 text-xs leading-relaxed">
                          <ShieldAlert
                            size={15}
                            className="shrink-0 text-amber-600 dark:text-amber-400 mt-0.5"
                          />
                          <div>
                            <span className="font-semibold">
                              Inbound security action applied:
                            </span>{' '}
                            Potentially unsafe HTML tags, event handlers, or
                            scripts were automatically stripped from this record{' '}
                            <span className="font-mono text-[11px] opacity-85">
                              ({flags.join(', ')})
                            </span>
                            .
                          </div>
                        </div>
                      );
                    })()}

                    {/* Tab: Pre-Assessment */}
                    {activeTab === 'assessment' &&
                      (() => {
                        const formFields = getFormFields();
                        const hasForm = formFields.length > 0;
                        const additionalFields = hasForm
                          ? getAdditionalFields(formFields)
                          : [];

                        return (
                          <div className="space-y-5">
                            {/* SLA Target Banner */}
                            {selectedRecord.slaDeadline && (
                              <div
                                className={cn(
                                  'px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs',
                                  selectedRecord.slaStatus === 'PAUSED'
                                    ? 'bg-blue-50 dark:bg-blue-500/10 border-blue-200/80 dark:border-blue-500/25 text-blue-700 dark:text-blue-300'
                                    : selectedRecord.slaStatus === 'ESCALATED'
                                      ? 'bg-purple-50 dark:bg-purple-500/10 border-purple-200/80 dark:border-purple-500/25 text-purple-700 dark:text-purple-300'
                                      : selectedRecord.slaStatus === 'BREACHED'
                                        ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/25 text-rose-700 dark:text-rose-300'
                                        : selectedRecord.slaStatus === 'WARNING'
                                          ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/25 text-amber-700 dark:text-amber-300'
                                          : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                )}
                              >
                                <div className="flex items-center gap-2 font-medium">
                                  {selectedRecord.slaStatus === 'BREACHED' ||
                                  selectedRecord.slaStatus === 'ESCALATED' ? (
                                    <AlertTriangle size={14} />
                                  ) : (
                                    <Clock size={14} />
                                  )}
                                  <span>
                                    {selectedRecord.slaStatus === 'PAUSED' &&
                                      'SLA Paused (Waiting on client / hold)'}
                                    {selectedRecord.slaStatus === 'ESCALATED' &&
                                      'Executive Escalation (>120% breached)'}
                                    {selectedRecord.slaStatus === 'BREACHED' &&
                                      'SLA Breached (Response overdue)'}
                                    {selectedRecord.slaStatus === 'WARNING' &&
                                      'SLA Warning (>75% elapsed)'}
                                    {(!selectedRecord.slaStatus ||
                                      selectedRecord.slaStatus === 'MET') &&
                                      'SLA On Track (Business hours)'}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] opacity-85">
                                  {selectedRecord.slaStatus === 'PAUSED'
                                    ? 'Timer frozen'
                                    : `Target: ${new Date(selectedRecord.slaDeadline).toLocaleString()}`}
                                </span>
                              </div>
                            )}

                            {/* Section Header & Edit Controls */}
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                {isEditingForm
                                  ? 'Editing submission fields'
                                  : 'Submitted fields'}
                              </h3>
                              <div className="flex items-center gap-1.5">
                                {isEditingForm ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsEditingForm(false);
                                        setEditedFormData(
                                          getRecordFields(selectedRecord)
                                        );
                                      }}
                                      className="h-7 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveForm}
                                      className="h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white transition-colors cursor-pointer"
                                    >
                                      Save changes
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditedFormData(
                                        getRecordFields(selectedRecord)
                                      );
                                      setIsEditingForm(true);
                                    }}
                                    className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Pencil size={11} />
                                    <span>Edit fields</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Field Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {hasForm ? (
                                <>
                                  {formFields.map(
                                    ({ id, field, label, width }) => {
                                      const val = isEditingForm
                                        ? editedFormData[id]
                                        : selectedRecord[id] !== undefined
                                          ? selectedRecord[id]
                                          : selectedRecord.data?.[id];
                                      const displayValue =
                                        val === undefined || val === null
                                          ? ''
                                          : typeof val === 'object'
                                            ? JSON.stringify(val)
                                            : String(val);
                                      const isLink =
                                        !isEditingForm &&
                                        (displayValue.startsWith('http://') ||
                                          displayValue.startsWith('https://'));
                                      let Icon = FileText;
                                      if (id.toLowerCase().includes('email'))
                                        Icon = Mail;
                                      else if (
                                        id.toLowerCase().includes('phone') ||
                                        id.toLowerCase().includes('tel')
                                      )
                                        Icon = Phone;
                                      else if (
                                        id.toLowerCase().includes('user') ||
                                        id.toLowerCase().includes('name')
                                      )
                                        Icon = User;

                                      return (
                                        <div
                                          key={id}
                                          className={cn(
                                            'px-4 py-3 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl group transition-colors hover:border-zinc-300 dark:hover:border-zinc-700',
                                            width === 'half'
                                              ? 'sm:col-span-1'
                                              : 'sm:col-span-2'
                                          )}
                                        >
                                          {isEditingForm ? (
                                            <div className="space-y-1.5 w-full">
                                              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                                <Icon size={11} />
                                                {label}
                                              </label>
                                              <FieldInput
                                                field={field}
                                                value={editedFormData[id]}
                                                onChange={(newVal) => {
                                                  setEditedFormData((prev) => ({
                                                    ...prev,
                                                    [id]: newVal,
                                                  }));
                                                }}
                                                density="compact"
                                              />
                                            </div>
                                          ) : (
                                            <div>
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                                  <Icon
                                                    size={11}
                                                    className="text-zinc-400"
                                                  />
                                                  {label}
                                                </span>
                                                {displayValue && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      navigator.clipboard.writeText(
                                                        displayValue
                                                      );
                                                      toast.success(
                                                        `Copied ${label}`
                                                      );
                                                    }}
                                                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-all cursor-pointer"
                                                    title="Copy value"
                                                  >
                                                    <Copy size={11} />
                                                  </button>
                                                )}
                                              </div>
                                              {isLink ? (
                                                <a
                                                  href={displayValue}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 break-all mt-1"
                                                >
                                                  {displayValue}
                                                  <ExternalLink size={11} />
                                                </a>
                                              ) : (
                                                <p className="text-[13px] text-zinc-900 dark:text-zinc-100 leading-relaxed break-words mt-1">
                                                  {displayValue || (
                                                    <span className="text-zinc-400 dark:text-zinc-600 italic text-xs">
                                                      Empty
                                                    </span>
                                                  )}
                                                </p>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }
                                  )}

                                  {additionalFields.length > 0 && (
                                    <div className="sm:col-span-2 pt-3 mt-1 border-t border-zinc-200/70 dark:border-zinc-800">
                                      <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                                        Additional Metadata
                                      </span>
                                    </div>
                                  )}

                                  {additionalFields.map(
                                    ({ id, label, value }) => {
                                      const val = isEditingForm
                                        ? editedFormData[id]
                                        : value;
                                      const displayValue =
                                        val === undefined || val === null
                                          ? ''
                                          : typeof val === 'object'
                                            ? JSON.stringify(val)
                                            : String(val);
                                      const isLink =
                                        !isEditingForm &&
                                        (displayValue.startsWith('http://') ||
                                          displayValue.startsWith('https://'));

                                      return (
                                        <div
                                          key={id}
                                          className={cn(
                                            'px-4 py-3 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl group transition-colors hover:border-zinc-300 dark:hover:border-zinc-700',
                                            displayValue.length > 50
                                              ? 'sm:col-span-2'
                                              : 'sm:col-span-1'
                                          )}
                                        >
                                          {isEditingForm ? (
                                            <div className="space-y-1.5 w-full">
                                              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 capitalize block">
                                                {label}
                                              </label>
                                              <input
                                                type="text"
                                                value={displayValue}
                                                onChange={(e) => {
                                                  setEditedFormData((prev) => ({
                                                    ...prev,
                                                    [id]: e.target.value,
                                                  }));
                                                }}
                                                className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                                              />
                                            </div>
                                          ) : (
                                            <div>
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 capitalize">
                                                  {label}
                                                </span>
                                                {displayValue && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      navigator.clipboard.writeText(
                                                        displayValue
                                                      );
                                                      toast.success(
                                                        `Copied ${label}`
                                                      );
                                                    }}
                                                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-all cursor-pointer"
                                                    title="Copy value"
                                                  >
                                                    <Copy size={11} />
                                                  </button>
                                                )}
                                              </div>
                                              {isLink ? (
                                                <a
                                                  href={displayValue}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 break-all mt-1"
                                                >
                                                  {displayValue}
                                                  <ExternalLink size={11} />
                                                </a>
                                              ) : (
                                                <p className="text-[13px] text-zinc-900 dark:text-zinc-100 leading-relaxed break-words mt-1">
                                                  {displayValue || (
                                                    <span className="text-zinc-400 dark:text-zinc-600 italic text-xs">
                                                      Empty
                                                    </span>
                                                  )}
                                                </p>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }
                                  )}
                                </>
                              ) : (
                                <>
                                  {Object.entries(
                                    getRecordFields(selectedRecord)
                                  )
                                    .filter(([k]) => !k.startsWith('_'))
                                    .map(([key, val]) => {
                                      const cleanLabel = getFieldLabel(
                                        key,
                                        selectedOriginalModule
                                      );
                                      let Icon = FileText;
                                      if (key.toLowerCase().includes('email'))
                                        Icon = Mail;
                                      else if (
                                        key.toLowerCase().includes('phone') ||
                                        key.toLowerCase().includes('tel')
                                      )
                                        Icon = Phone;
                                      else if (
                                        key.toLowerCase().includes('user') ||
                                        key.toLowerCase().includes('name')
                                      )
                                        Icon = User;

                                      const currentVal = isEditingForm
                                        ? editedFormData[key]
                                        : val;
                                      const displayValue =
                                        currentVal === undefined ||
                                        currentVal === null
                                          ? ''
                                          : typeof currentVal === 'object'
                                            ? JSON.stringify(currentVal)
                                            : String(currentVal);
                                      const isLink =
                                        !isEditingForm &&
                                        (displayValue.startsWith('http://') ||
                                          displayValue.startsWith('https://'));

                                      return (
                                        <div
                                          key={key}
                                          className={cn(
                                            'px-4 py-3 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl group transition-colors hover:border-zinc-300 dark:hover:border-zinc-700',
                                            key
                                              .toLowerCase()
                                              .includes('description') ||
                                              key
                                                .toLowerCase()
                                                .includes('content') ||
                                              displayValue.length > 50
                                              ? 'sm:col-span-2'
                                              : 'sm:col-span-1'
                                          )}
                                        >
                                          {isEditingForm ? (
                                            <div className="space-y-1.5 w-full">
                                              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 capitalize">
                                                <Icon size={11} />
                                                {cleanLabel}
                                              </label>
                                              <input
                                                type="text"
                                                value={displayValue}
                                                onChange={(e) => {
                                                  setEditedFormData((prev) => ({
                                                    ...prev,
                                                    [key]: e.target.value,
                                                  }));
                                                }}
                                                className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                                              />
                                            </div>
                                          ) : (
                                            <div>
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 capitalize flex items-center gap-1.5">
                                                  <Icon
                                                    size={11}
                                                    className="text-zinc-400"
                                                  />
                                                  {cleanLabel}
                                                </span>
                                                {displayValue && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      navigator.clipboard.writeText(
                                                        displayValue
                                                      );
                                                      toast.success(
                                                        `Copied ${cleanLabel}`
                                                      );
                                                    }}
                                                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-all cursor-pointer"
                                                    title="Copy value"
                                                  >
                                                    <Copy size={11} />
                                                  </button>
                                                )}
                                              </div>
                                              {isLink ? (
                                                <a
                                                  href={displayValue}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 break-all mt-1"
                                                >
                                                  {displayValue}
                                                  <ExternalLink size={11} />
                                                </a>
                                              ) : (
                                                <p className="text-[13px] text-zinc-900 dark:text-zinc-100 leading-relaxed break-words mt-1">
                                                  {displayValue || (
                                                    <span className="text-zinc-400 dark:text-zinc-600 italic text-xs">
                                                      Empty
                                                    </span>
                                                  )}
                                                </p>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}

                                  {Object.entries(
                                    getRecordFields(selectedRecord)
                                  ).filter(([k]) => !k.startsWith('_'))
                                    .length === 0 && (
                                    <div className="sm:col-span-2 py-10 text-center text-zinc-400 dark:text-zinc-500 text-xs">
                                      No fields available on this submission record.
                                    </div>
                                  )}
                                </>
                              )}
                            </div>

                            {/* AI-Suggested Entity Matches */}
                            {suggestedMatches.length > 0 && (
                              <div className="pt-4 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2.5">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                  <Sparkles
                                    size={13}
                                    className="text-indigo-500"
                                  />
                                  <span>Suggested Contact & Org Matches</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {suggestedMatches.map((match: any) => (
                                    <div
                                      key={match.id}
                                      className="px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl flex items-center justify-between gap-3"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                          {match.name}
                                        </p>
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                          {match.details}{' '}
                                          {match.email
                                            ? `(${match.email})`
                                            : ''}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleLinkAssociation(match)
                                        }
                                        className="h-7 px-3 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 hover:text-white text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer shrink-0"
                                      >
                                        Link
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                    {/* Tab: Default Mapping */}
                    {activeTab === 'default_map' &&
                      selectedOriginalModule &&
                      (() => {
                        const sourceFields = getRecordFields(selectedRecord);
                        const targetFields = flattenFields(
                          selectedOriginalModule.layout ||
                            selectedOriginalModule.config?.layout ||
                            []
                        );

                        return (
                          <div className="space-y-4">
                            <div className="bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/25 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                              <div className="flex gap-2.5 items-center min-w-0">
                                <Info
                                  size={16}
                                  className="text-indigo-600 dark:text-indigo-400 shrink-0"
                                />
                                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                  This submission originated from{' '}
                                  <span className="font-semibold text-zinc-900 dark:text-white">
                                    {selectedOriginalModule.name}
                                  </span>
                                  . You can dispatch it directly using its
                                  1-to-1 field mapping.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={handleDefaultRoute}
                                disabled={routingInProgress}
                                className="h-8 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
                              >
                                <Check
                                  size={13}
                                  className={
                                    routingInProgress ? 'animate-spin' : ''
                                  }
                                />
                                Route to {selectedOriginalModule.name}
                              </button>
                            </div>

                            <div className="border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900">
                              <div className="grid grid-cols-12 gap-3 px-4 py-2.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/80">
                                <span className="col-span-4">Source Field</span>
                                <span className="col-span-4">
                                  Ingested Value
                                </span>
                                <span className="col-span-4">
                                  Destination Field
                                </span>
                              </div>
                              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                                {targetFields.map((field) => {
                                  if (
                                    field.type === 'section' ||
                                    field.type === 'row'
                                  )
                                    return null;
                                  const val = sourceFields[field.id];
                                  if (val === undefined) return null;

                                  return (
                                    <div
                                      key={field.id}
                                      className="grid grid-cols-12 gap-3 px-4 py-2.5 items-center text-xs"
                                    >
                                      <span className="col-span-4 text-zinc-600 dark:text-zinc-400 truncate">
                                        {getFieldLabel(
                                          field.id,
                                          selectedOriginalModule
                                        )}
                                      </span>
                                      <span className="col-span-4 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] truncate">
                                        {typeof val === 'object'
                                          ? JSON.stringify(val)
                                          : String(val)}
                                      </span>
                                      <span className="col-span-4 text-zinc-800 dark:text-zinc-200 font-medium truncate">
                                        {field.label || field.id}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                    {/* Tab: Source */}
                    {activeTab === 'source' &&
                      (() => {
                        const origMod = selectedOriginalModule || triageModule;
                        if (!origMod) return null;

                        const fields = getRecordFields(selectedRecord);
                        const sourceChannel =
                          fields._submissionSource ||
                          selectedRecord._submissionSource ||
                          'Public Portal Form';
                        const submittedFormId =
                          fields?._formId || selectedRecord?.data?._formId;
                        const publicForm =
                          origMod.forms?.find(
                            (f: any) => f.id === submittedFormId
                          ) ||
                          origMod.forms?.find(
                            (f: any) => f.usage === 'public_link'
                          );
                        const formName =
                          publicForm?.name || `${origMod.name} Form`;
                        const publicUrl = publicForm
                          ? `${window.location.origin}/portal?moduleId=${origMod.id}&formId=${publicForm.id}`
                          : `${window.location.origin}/portal?moduleId=${origMod.id}`;

                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-4 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl">
                              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <Layers size={12} />
                                Intake Channel
                              </span>
                              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-1.5">
                                {sourceChannel}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Routed through Platform Triage router.
                              </p>
                            </div>

                            <div className="p-4 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl">
                              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <FileText size={12} />
                                Source Form
                              </span>
                              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-1.5">
                                {formName}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Configured as public_link form definition.
                              </p>
                            </div>

                            <div className="p-4 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl sm:col-span-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                  <ExternalLink size={12} />
                                  Public Form URL
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(publicUrl);
                                    toast.success('Form URL copied');
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                >
                                  <Copy size={11} />
                                  Copy
                                </button>
                              </div>
                              <div className="flex items-center justify-between gap-3 mt-1.5">
                                <a
                                  href={publicUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                                >
                                  {publicUrl}
                                </a>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25 text-[10px] font-medium shrink-0">
                                  Active
                                </span>
                              </div>
                            </div>

                            <div className="p-4 bg-zinc-50/70 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl sm:col-span-2">
                              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <CheckCircle2 size={12} />
                                Origin Module
                              </span>
                              <div className="flex items-center gap-2 mt-1.5">
                                <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                                  {origMod.name}
                                </span>
                                <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500">
                                  ({origMod.id})
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                    {/* Tab: Activity Log */}
                    {activeTab === 'activity' && (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-1.5 focus-within:border-indigo-500 focus-within:bg-white dark:focus-within:bg-zinc-950 transition-colors">
                          <input
                            type="text"
                            value={newCommentBody}
                            onChange={(e) => setNewCommentBody(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handlePostComment();
                              }
                            }}
                            className="flex-1 bg-transparent px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                            placeholder="Add an internal note or assessment log..."
                          />
                          <button
                            type="button"
                            onClick={handlePostComment}
                            disabled={!newCommentBody.trim()}
                            className="h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Send size={11} />
                            <span>Post</span>
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {comments.map((comm) => {
                            const isSystem = comm.author === 'System Workflow';
                            return (
                              <div
                                key={comm.id}
                                className={cn(
                                  'px-4 py-3 border rounded-xl space-y-1',
                                  isSystem
                                    ? 'bg-zinc-50/70 dark:bg-zinc-900/40 border-zinc-200/70 dark:border-zinc-800 border-l-2 border-l-indigo-500'
                                    : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800'
                                )}
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span
                                    className={cn(
                                      'font-semibold',
                                      isSystem
                                        ? 'text-indigo-600 dark:text-indigo-400'
                                        : 'text-zinc-900 dark:text-zinc-100'
                                    )}
                                  >
                                    {comm.author}
                                  </span>
                                  <span className="text-zinc-400 dark:text-zinc-500">
                                    {new Date(comm.timestamp).toLocaleString()}
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed break-words">
                                  {comm.body}
                                </p>
                              </div>
                            );
                          })}
                          {comments.length === 0 && (
                            <div className="py-10 text-center text-xs text-zinc-400 dark:text-zinc-500">
                              No activity or collaboration notes recorded yet.
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab: Automated Rules */}
                    {activeTab === 'rules' && (
                      <div className="space-y-4">
                        <div className="bg-zinc-50/80 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                          <Zap
                            size={14}
                            className="text-indigo-500 shrink-0"
                          />
                          <span>
                            Trigger automated routing rules on this submission or
                            inspect execution audit logs below.
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Available Rules */}
                          <div className="space-y-2">
                            <h4 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                              Available Rules
                            </h4>
                            <div className="space-y-2">
                              {triageRules.map((rule) => (
                                <button
                                  type="button"
                                  key={rule.id}
                                  onClick={() => handleTriggerRule(rule.id)}
                                  className="w-full p-3.5 border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-400/80 dark:hover:border-indigo-500/50 rounded-xl text-left flex items-center justify-between gap-3 cursor-pointer transition-all group"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                                      {rule.name}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono truncate">
                                      {rule.conditions || 'Unconditional'}
                                    </p>
                                  </div>
                                  <ChevronRight
                                    size={14}
                                    className="text-zinc-400 group-hover:text-indigo-500 shrink-0 transition-colors"
                                  />
                                </button>
                              ))}
                              {triageRules.length === 0 && (
                                <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center py-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                                  No automated rules configured.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Run Audit Logs */}
                          <div className="space-y-2">
                            <h4 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                              Execution Audit Logs
                            </h4>
                            <div className="space-y-2">
                              {loadingRuns ? (
                                <p className="text-xs text-zinc-400 animate-pulse text-center py-8">
                                  Loading audit logs...
                                </p>
                              ) : executionRuns.length > 0 ? (
                                executionRuns.map((run) => (
                                  <div
                                    key={run.id}
                                    className="p-3.5 border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-xl space-y-1.5"
                                  >
                                    <div className="flex justify-between items-center gap-2">
                                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                        {run.triggerSource}
                                      </span>
                                      <span
                                        className={cn(
                                          'px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0',
                                          run.status === 'SUCCESS'
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                                        )}
                                      >
                                        {run.status}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {new Date(run.startedAt).toLocaleString()}
                                    </p>
                                    {run.stepLogs &&
                                      Array.isArray(run.stepLogs) &&
                                      run.stepLogs.length > 0 && (
                                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 mt-1.5 space-y-1">
                                          {run.stepLogs.map(
                                            (step: any, sIdx: number) => (
                                              <div
                                                key={sIdx}
                                                className="text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center justify-between"
                                              >
                                                <span>{step.actionType}</span>
                                                <span className="font-mono text-[10px] text-zinc-500">
                                                  {step.status}
                                                </span>
                                              </div>
                                            )
                                          )}
                                        </div>
                                      )}
                                  </div>
                                ))
                              ) : (
                                <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center py-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                                  No run logs for this record.
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              /* Clean Centered Empty Selection State */
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-400 flex items-center justify-center mb-3">
                  <Inbox size={22} />
                </div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                  No submission selected
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs leading-relaxed">
                  Select an incoming request from the queue on the left to review
                  fields, leave notes, or route it into a module.
                </p>
              </div>
            )}
          </main>
        </div>
      )}

      {/* Visual Work Dispatch Modal */}
      {renderRoutingModal()}
    </div>
  );
};

// Helper to calculate next run date for standard cron expressions
function getNextCronDate(expression: string, now: Date): Date {
  const fields = expression.split(' ');
  if (fields.length !== 5) {
    return new Date(now.getTime() + 60000);
  }

  const matchesField = (field: string, val: number): boolean => {
    if (field === '*') return true;
    if (field.includes('/')) {
      const parts = field.split('/');
      const step = parseInt(parts[1], 10);
      if (parts[0] === '*' || parts[0] === '0') {
        return val % step === 0;
      }
    }
    if (field.includes(',')) {
      return field.split(',').map(Number).includes(val);
    }
    if (field.includes('-')) {
      const [start, end] = field.split('-').map(Number);
      return val >= start && val <= end;
    }
    return parseInt(field, 10) === val;
  };

  const candidate = new Date(now.getTime());
  candidate.setSeconds(0);
  candidate.setMilliseconds(0);

  for (let i = 0; i < 1440; i++) {
    candidate.setMinutes(candidate.getMinutes() + 1);

    const m = candidate.getMinutes();
    const h = candidate.getHours();
    const dom = candidate.getDate();
    const mo = candidate.getMonth() + 1;
    const dow = candidate.getDay();

    if (
      matchesField(fields[0], m) &&
      matchesField(fields[1], h) &&
      matchesField(fields[2], dom) &&
      matchesField(fields[3], mo) &&
      matchesField(fields[4], dow)
    ) {
      return candidate;
    }
  }

  return new Date(now.getTime() + 300000);
}
