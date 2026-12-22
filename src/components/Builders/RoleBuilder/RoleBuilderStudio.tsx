import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Shield, CheckCircle2, Layers, GitBranch,
  Sparkles, Eye, EyeOff, Lock, Edit3, Play, ChevronDown, ChevronRight,
  Sliders, Users, AlertTriangle, History, UserPlus, X, ListOrdered, Wand2,
  MoreHorizontal, Copy, Trash2, Download, Search, Clock, Plug
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Badge } from '../../UI/Primitives';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderLoader } from '../Common/BuilderLoader';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { getSharedSocket } from '../../../lib/socketClient';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { usePermissionGroups } from '../../../hooks/usePermissionGroups';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import { API_BASE_URL } from '../../../config';
import {
  RolePolicy,
  RoleType,
  RoleStatus,
  ModulePolicy,
  FieldVisibility,
  RowScope,
  AIPolicyDecision,
  AssignmentScopeType,
  RoleSimulationResult,
  PLATFORM_CAPABILITY_CATEGORIES,
  AI_GOVERNANCE_FEATURES,
  DEFAULT_MODULE_POLICY,
  detectSodConflicts,
} from '../../../types/roles';

type StudioTab = 'overview' | 'capabilities' | 'modules' | 'workflows' | 'ai' | 'members' | 'audit' | 'simulator';

const COLOR_PRESETS = ['#4f46e5', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#18181b'];

const ROLE_STARTER_PRESETS: Array<{
  label: string;
  description: string;
  type: RoleType;
  color: string;
  capabilities: string[];
  canApprove: boolean;
  maxApprovalAmount: number | null;
  aiPolicies: Record<string, AIPolicyDecision>;
}> = [
  {
    label: 'Read-Only Auditor',
    description: 'Inspect audit logs, view directory, and export reports without modifying data.',
    type: 'CUSTOM',
    color: '#06b6d4',
    capabilities: ['view:audit_logs', 'view:staff', 'view:teams', 'export:records'],
    canApprove: false,
    maxApprovalAmount: null,
    aiPolicies: { 'ai:workflow_actions': 'DENY', 'ai:agent_builder': 'DENY' },
  },
  {
    label: 'Case Worker',
    description: 'Create and update assigned cases within team scope without delete privileges.',
    type: 'CUSTOM',
    color: '#3b82f6',
    capabilities: ['view:staff', 'view:teams', 'create:records'],
    canApprove: false,
    maxApprovalAmount: null,
    aiPolicies: { 'ai:record_summary': 'ALLOW' },
  },
  {
    label: 'Department Supervisor',
    description: 'Team-level operational management with financial approval authority up to $10,000.',
    type: 'CUSTOM',
    color: '#8b5cf6',
    capabilities: ['view:staff', 'view:teams', 'manage:teams', 'create:records', 'export:records'],
    canApprove: true,
    maxApprovalAmount: 10000,
    aiPolicies: { 'ai:report_generator': 'ALLOW', 'ai:record_summary': 'ALLOW' },
  },
  {
    label: 'External Portal Citizen',
    description: 'External applicant role restricted strictly to own submissions with portal AI chat.',
    type: 'PORTAL',
    color: '#10b981',
    capabilities: ['create:records'],
    canApprove: false,
    maxApprovalAmount: null,
    aiPolicies: { 'ai:public_portal_chat': 'ALLOW', 'ai:agent_builder': 'DENY', 'ai:solution_builder': 'DENY' },
  },
];

const NON_DATA_FIELD_TYPES = new Set([
  'section',
  'heading',
  'divider',
  'spacer',
  'banner',
  'callout',
  'html',
  'markdown',
  'button',
  'info',
  'text_block',
  'image_banner',
  'column',
  'columns',
  'row',
  'tab',
  'tabs',
]);

const extractModuleFields = (mod: any): Array<{ id: string; label: string; type: string }> => {
  const results: Array<{ id: string; label: string; type: string }> = [];
  const seen = new Set<string>();

  const walk = (nodes: any) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      const nodeType = String(node.type || '').toLowerCase();

      // Recurse into nested containers (fieldGroup, repeatableGroup, section, columns, etc.)
      if (Array.isArray(node.fields)) walk(node.fields);
      if (Array.isArray(node.children)) walk(node.children);
      if (Array.isArray(node.columns)) {
        node.columns.forEach((col: any) => {
          if (Array.isArray(col)) walk(col);
          else if (Array.isArray(col?.fields)) walk(col.fields);
          else if (Array.isArray(col?.children)) walk(col.children);
        });
      }

      const id = node.id || node.fieldId || node.name;
      const isContainerOnly =
        NON_DATA_FIELD_TYPES.has(nodeType) ||
        nodeType === 'fieldgroup' ||
        nodeType === 'group';

      if (id && !isContainerOnly && !seen.has(id)) {
        seen.add(id);
        results.push({
          id,
          label: node.label || node.name || id,
          type: node.type || 'text',
        });
      }
    }
  };

  if (Array.isArray(mod?.layout)) walk(mod.layout);
  if (Array.isArray(mod?.config?.layout)) walk(mod.config.layout);
  if (Array.isArray(mod?.fields)) walk(mod.fields);
  if (Array.isArray(mod?.config?.fields)) walk(mod.config.fields);
  if (Array.isArray(mod?.tabs)) {
    mod.tabs.forEach((t: any) => {
      if (Array.isArray(t?.layout)) walk(t.layout);
      if (Array.isArray(t?.fields)) walk(t.fields);
    });
  }

  return results;
};

const isRealDataModule = (mod: any): boolean => {
  if (!mod || typeof mod !== 'object') return false;
  const modType = String(mod.type || '').toUpperCase();
  if (['PAGE', 'QUEUE', 'REPORT', 'DASHBOARD', 'AUTOMATION', 'SITE', 'FORM', 'WORKFLOW'].includes(modType)) {
    return false;
  }
  if (mod.isGlobal || mod.isIntakeTriage || mod.config?.isIntakeTriage || mod.config?.isQueue || mod.config?.isPage) {
    return false;
  }
  const isPlatformService = PLATFORM_MODULES.some(
    (pm) => pm.id === mod.id || pm.id === mod.templateId || pm.name === mod.name || pm.slug === mod.templateId
  );
  if (isPlatformService) return false;
  return true;
};

const slugifyRole = (val: string) =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export interface RoleBuilderStudioProps {
  draftMode?: boolean;
  initialDraftRole?: Partial<RolePolicy>;
  draftModules?: any[];
  onSaveDraft?: (role: Partial<RolePolicy>) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export const RoleBuilderStudio: React.FC<RoleBuilderStudioProps> = ({
  draftMode = false,
  initialDraftRole,
  draftModules,
  onSaveDraft,
  onDirtyChange,
}) => {
  const { id: routeId } = useParams<{ id?: string }>();
  const id = draftMode ? (initialDraftRole?.id || 'draft_role') : routeId;
  const navigate = useNavigate();
  const location = useLocation();
  const { tenant, modules: platformContextModules } = usePlatform();
  const modules = useMemo(() => {
    if (draftMode && Array.isArray(draftModules) && draftModules.length > 0) {
      return draftModules;
    }
    return platformContextModules;
  }, [draftMode, draftModules, platformContextModules]);
  const { session } = useAuth();
  const { groups, fetchRoleById, createGroup, updateGroup, deleteGroup, cloneGroup, simulateGroup } = usePermissionGroups();

  const isNew = draftMode ? false : (!id || id === 'new');
  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const [loading, setLoading] = useState(draftMode ? false : !isNew);
  const [saving, setSaving] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<{ memberId: string; name: string } | null>(null);

  // Role state
  const [name, setName] = useState(initialDraftRole?.name || '');
  const [slug, setSlug] = useState(initialDraftRole?.slug || '');
  const [description, setDescription] = useState(initialDraftRole?.description || '');
  const [type, setType] = useState<RoleType>(initialDraftRole?.type || (draftMode ? 'SOLUTION' : 'CUSTOM'));
  const [status, setStatus] = useState<RoleStatus>(initialDraftRole?.status || (draftMode ? 'DRAFT' : 'ACTIVE'));
  const [color, setColor] = useState(initialDraftRole?.color || '#4f46e5');
  const [parentGroupId, setParentGroupId] = useState<string>(initialDraftRole?.parentGroupId || '');
  const [capabilities, setCapabilities] = useState<string[]>(initialDraftRole?.capabilities || []);
  const [modulePolicies, setModulePolicies] = useState<Record<string, ModulePolicy>>(initialDraftRole?.modulePolicies || {});
  const [workflowPolicies, setWorkflowPolicies] = useState<{
    canApprove?: boolean;
    maxApprovalAmount?: number | null;
    allowedQueueIds?: string[];
    allowedWorkflowIds?: string[];
    allowedConnectorIds?: string[];
  }>({
    canApprove: initialDraftRole?.workflowPolicies?.canApprove ?? false,
    maxApprovalAmount: initialDraftRole?.workflowPolicies?.maxApprovalAmount ?? null,
    allowedQueueIds: initialDraftRole?.workflowPolicies?.allowedQueueIds || [],
    allowedWorkflowIds: initialDraftRole?.workflowPolicies?.allowedWorkflowIds || [],
    allowedConnectorIds: initialDraftRole?.workflowPolicies?.allowedConnectorIds || [],
  });
  const [aiPolicies, setAiPolicies] = useState<Record<string, AIPolicyDecision>>(initialDraftRole?.aiPolicies || {});

  // Live canvas hydration when Aurora AI updates this role/policy after user clicks Proceed
  useEffect(() => {
    const applyLiveRole = (grp: any) => {
      if (!grp || typeof grp !== 'object') return;
      if (id && id !== 'new' && grp.id && grp.id !== id) return;
      if (grp.name) setName(grp.name);
      if (grp.description !== undefined) setDescription(grp.description || '');
      if (grp.status) setStatus(grp.status as RoleStatus);
      if (Array.isArray(grp.capabilities)) setCapabilities(grp.capabilities);
      if (grp.modulePolicies && typeof grp.modulePolicies === 'object') setModulePolicies(grp.modulePolicies);
      if (grp.workflowPolicies && typeof grp.workflowPolicies === 'object') {
        setWorkflowPolicies((prev) => ({ ...prev, ...grp.workflowPolicies }));
      }
      if (grp.aiPolicies && typeof grp.aiPolicies === 'object') setAiPolicies(grp.aiPolicies);
      toast.success('Canvas updated by Aurora AI');
    };
    const onStudioUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.toolName !== 'manage_security_and_permissions') return;
      if (detail?.result?.group) applyLiveRole(detail.result.group);
    };
    const sock = getSharedSocket();
    const onRoleSocket = (payload: any) => {
      if (payload?.group) applyLiveRole(payload.group);
    };
    window.addEventListener('aurora:studio-updated', onStudioUpdated);
    sock.on('role_updated', onRoleSocket);
    return () => {
      window.removeEventListener('aurora:studio-updated', onStudioUpdated);
      sock.off('role_updated', onRoleSocket);
    };
  }, [id]);

  // Auxiliary data
  const [queues, setQueues] = useState<Array<{ id: string; name: string }>>([]);
  const [workflows, setWorkflows] = useState<Array<{ id: string; name: string }>>([]);
  const [connectors, setConnectors] = useState<Array<{ id: string; name: string }>>([]);
  const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([]);
  const [positions, setPositions] = useState<Array<{ id: string; title: string }>>([]);
  const [assignedMembers, setAssignedMembers] = useState<any[]>([]);
  const [allMembers, setAllMembers] = useState<any[]>([]);
  const [assignMode, setAssignMode] = useState<'member' | 'team' | 'position'>('member');
  const [selectedMemberToAdd, setSelectedMemberToAdd] = useState('');
  const [selectedTeamToAdd, setSelectedTeamToAdd] = useState('');
  const [selectedPositionToAdd, setSelectedPositionToAdd] = useState('');
  const [assignExpiresAt, setAssignExpiresAt] = useState('');
  const [assignScopeType, setAssignScopeType] = useState<AssignmentScopeType>('GLOBAL');
  const [assignScopeLabel, setAssignScopeLabel] = useState('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // UI & Simulator state
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [aiSearch, setAiSearch] = useState('');
  const [aiCategoryFilter, setAiCategoryFilter] = useState<string>('ALL');
  const [simResult, setSimResult] = useState<RoleSimulationResult | null>(null);
  const [memberSimResult, setMemberSimResult] = useState<any>(null);
  const [simMemberId, setSimMemberId] = useState('');
  const [simSampleModuleId, setSimSampleModuleId] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [whoCanCapability, setWhoCanCapability] = useState('manage:settings');
  const [whoCanResult, setWhoCanResult] = useState<any>(null);
  const [whoCanLoading, setWhoCanLoading] = useState(false);

  const authHeaders = useCallback(
    (withJson = false) => ({
      ...(withJson ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${(import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token}`,
      'x-tenant-id': tenant?.id || '',
    }),
    [session?.access_token, tenant?.id]
  );

  // Fetch queues, workflows, connectors, teams, positions & workspace members for pickers
  useEffect(() => {
    if (!tenant?.id) return;
    fetch(`${API_BASE_URL}/api/queues`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.queues || [];
        setQueues(list.map((q: any) => ({ id: q.id, name: q.name || q.title || q.id })));
      })
      .catch((err) => console.warn('[RoleStudio] Failed to load queues:', err));

    fetch(`${API_BASE_URL}/api/workflows`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.workflows || [];
        setWorkflows(list.map((w: any) => ({ id: w.id, name: w.name || w.title || w.id })));
      })
      .catch((err) => console.warn('[RoleStudio] Failed to load workflows:', err));

    fetch(`${API_BASE_URL}/api/connectors`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.connectors || [];
        setConnectors(list.map((c: any) => ({ id: c.id, name: c.name || c.provider || c.id })));
      })
      .catch((err) => console.warn('[RoleStudio] Failed to load connectors:', err));

    fetch(`${API_BASE_URL}/api/members`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.members || [];
        setAllMembers(list);
      })
      .catch((err) => console.warn('[RoleStudio] Failed to load members:', err));

    fetch(`${API_BASE_URL}/api/teams`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.teams || [];
        setTeams(list.map((t: any) => ({ id: t.id, name: t.name || t.id })));
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/positions`, { headers: authHeaders() })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.positions || [];
        setPositions(list.map((p: any) => ({ id: p.id, title: p.title || p.name || p.id })));
      })
      .catch(() => {});
  }, [tenant?.id, authHeaders]);

  const loadRoleMembersAndAudit = useCallback(
    async (roleId: string) => {
      if (!tenant?.id) return;
      try {
        const [mRes, aRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/permissions/groups/${roleId}/members`, { headers: authHeaders() }),
          fetch(`${API_BASE_URL}/api/permissions/groups/${roleId}/audit`, { headers: authHeaders() }),
        ]);
        if (mRes.ok) setAssignedMembers(await mRes.json());
        if (aRes.ok) setAuditLogs(await aRes.json());
      } catch {
        // non-fatal
      }
    },
    [tenant?.id, authHeaders]
  );

  // Hydrate existing role or Solution draftArtifact
  const pendingBaselineSyncRef = React.useRef(true);
  useEffect(() => {
    if (draftMode) {
      pendingBaselineSyncRef.current = true;
      setLoading(false);
      return;
    }

    const draftArtifact = (location.state as any)?.draftArtifact;
    if (isNew && draftArtifact) {
      const content = draftArtifact.content || {};
      const draftName = draftArtifact.name || content.name || 'Solution Role';
      pendingBaselineSyncRef.current = true;
      setName(draftName);
      setSlug(slugifyRole(draftName));
      setDescription(draftArtifact.description || content.description || 'Imported from Solution');
      setType('SOLUTION');
      setStatus('DRAFT');
      if (Array.isArray(content.capabilities)) setCapabilities(content.capabilities);
      if (content.modulePolicies && typeof content.modulePolicies === 'object') setModulePolicies(content.modulePolicies);
      if (content.aiPolicies && typeof content.aiPolicies === 'object') setAiPolicies(content.aiPolicies);
      toast.success(`Loaded draft Role from Solution: "${draftName}"`);
      return;
    }

    if (!isNew && id) {
      setLoading(true);
      pendingBaselineSyncRef.current = true;
      fetchRoleById(id)
        .then((role) => {
          if (!role) return;
          pendingBaselineSyncRef.current = true;
          setName(role.name || '');
          setSlug(role.slug || slugifyRole(role.name || ''));
          setDescription(role.description || '');
          setType((role.type as RoleType) || 'CUSTOM');
          setStatus((role.status as RoleStatus) || 'ACTIVE');
          setColor(role.color || '#4f46e5');
          setParentGroupId(role.parentGroupId || '');
          setCapabilities(Array.isArray(role.capabilities) ? role.capabilities : []);
          setModulePolicies(role.modulePolicies || {});
          setWorkflowPolicies(role.workflowPolicies || { canApprove: false, maxApprovalAmount: null, allowedQueueIds: [], allowedWorkflowIds: [], allowedConnectorIds: [] });
          setAiPolicies(role.aiPolicies || {});
          loadRoleMembersAndAudit(id);
        })
        .catch(() => {
          toast.error('Could not load role');
          navigate('/workspace/settings/platform-modules/roles-library');
        })
        .finally(() => setLoading(false));
    }
  }, [draftMode, id, isNew, location.state, fetchRoleById, navigate, loadRoleMembersAndAudit]);

  const applyStarterPreset = (preset: (typeof ROLE_STARTER_PRESETS)[number]) => {
    setName(preset.label);
    setSlug(slugifyRole(preset.label));
    setDescription(preset.description);
    setType(preset.type);
    setColor(preset.color);
    setCapabilities(preset.capabilities);
    setWorkflowPolicies((prev) => ({
      ...prev,
      canApprove: preset.canApprove,
      maxApprovalAmount: preset.maxApprovalAmount,
    }));
    setAiPolicies(preset.aiPolicies);
    toast.success(`Applied "${preset.label}" preset`);
  };

  // Resolve parent capabilities client-side for live "Inherited" badges
  const inheritedCapabilities = useMemo(() => {
    const inherited = new Set<string>();
    const visited = new Set<string>();
    let curr = parentGroupId;
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const p = groups.find((g) => g.id === curr);
      if (!p) break;
      (p.capabilities || []).forEach((c) => inherited.add(c));
      curr = p.parentGroupId || '';
    }
    return inherited;
  }, [parentGroupId, groups]);

  const inheritanceChainPreview = useMemo(() => {
    const chain: string[] = [];
    const visited = new Set<string>();
    let curr = parentGroupId;
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const p = groups.find((g) => g.id === curr);
      if (!p) break;
      chain.unshift(p.name);
      curr = p.parentGroupId || '';
    }
    chain.push(name || 'This Role');
    return chain;
  }, [parentGroupId, groups, name]);

  const dataModules = useMemo(() => (modules || []).filter(isRealDataModule), [modules]);

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return dataModules.filter(
      (m: any) => !q || m.name?.toLowerCase().includes(q) || m.slug?.toLowerCase().includes(q)
    );
  }, [dataModules, moduleSearch]);

  const toggleCapability = (capKey: string) => {
    setCapabilities((prev) =>
      prev.includes(capKey) ? prev.filter((c) => c !== capKey) : [...prev, capKey]
    );
  };

  const updateModulePolicy = (moduleId: string, patch: Partial<ModulePolicy>) => {
    setModulePolicies((prev) => {
      const current = prev[moduleId] || { ...DEFAULT_MODULE_POLICY };
      return {
        ...prev,
        [moduleId]: { ...current, ...patch },
      };
    });
  };

  const removeModulePolicy = (moduleId: string) => {
    setModulePolicies((prev) => {
      const next = { ...prev };
      delete next[moduleId];
      return next;
    });
  };

  const setFieldVisibility = (moduleId: string, fieldId: string, visibility: FieldVisibility) => {
    setModulePolicies((prev) => {
      const current = prev[moduleId] || { ...DEFAULT_MODULE_POLICY };
      const fields = { ...(current.fields || {}) };
      if (visibility === 'editable') {
        delete fields[fieldId];
      } else {
        fields[fieldId] = { visibility };
      }
      return {
        ...prev,
        [moduleId]: { ...current, fields },
      };
    });
  };

  const toggleAllowedQueue = (queueId: string) => {
    setWorkflowPolicies((prev) => {
      const curr = prev.allowedQueueIds || [];
      const next = curr.includes(queueId) ? curr.filter((q) => q !== queueId) : [...curr, queueId];
      return { ...prev, allowedQueueIds: next };
    });
  };

  const setAIPolicy = (featureKey: string, decision: AIPolicyDecision) => {
    setAiPolicies((prev) => {
      const next = { ...prev };
      if (decision === 'INHERIT') {
        delete next[featureKey];
      } else {
        next[featureKey] = decision;
      }
      return next;
    });
  };

  const detailsGuard = useArtifactDetailsGuard('Role', name);

  const handleSave = async (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSave(vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = (override?.description ?? description).trim();
    if (!effectiveName) {
      toast.error('Role name is required');
      setActiveTab('overview');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<RolePolicy> = {
        id: initialDraftRole?.id || id,
        name: effectiveName,
        slug: slug.trim() || slugifyRole(effectiveName),
        description: effectiveDescription,
        type,
        status,
        color,
        parentGroupId: parentGroupId || null,
        capabilities,
        modulePolicies,
        workflowPolicies,
        aiPolicies,
      };

      if (draftMode) {
        onSaveDraft?.(payload);
        baselineRoleSnapshotRef.current = serializedRoleState;
        onDirtyChange?.(false);
        toast.success(`Role "${name}" updated in Solution draft.`);
        return;
      }

      if (isNew) {
        const created = await createGroup(payload);
        baselineRoleSnapshotRef.current = serializedRoleState;
        onDirtyChange?.(false);
        toast.success(`Role "${name}" created`);
        if (created?.id) {
          navigate(`/workspace/settings/builder/role/${created.id}`, { replace: true });
        }
      } else if (id) {
        await updateGroup(id, payload);
        baselineRoleSnapshotRef.current = serializedRoleState;
        onDirtyChange?.(false);
        toast.success(`Role "${name}" saved`);
        loadRoleMembersAndAudit(id);
      }
    } catch {
      // handled in hook
    } finally {
      setSaving(false);
    }
  };

  const toggleAllowedWorkflow = (workflowId: string) => {
    setWorkflowPolicies((prev) => {
      const current = prev.allowedWorkflowIds || [];
      const next = current.includes(workflowId)
        ? current.filter((w) => w !== workflowId)
        : [...current, workflowId];
      return { ...prev, allowedWorkflowIds: next };
    });
  };

  const toggleAllowedConnector = (connectorId: string) => {
    setWorkflowPolicies((prev) => {
      const current = prev.allowedConnectorIds || [];
      const next = current.includes(connectorId)
        ? current.filter((c) => c !== connectorId)
        : [...current, connectorId];
      return { ...prev, allowedConnectorIds: next };
    });
  };

  const handleAssignMember = async () => {
    if (!id || isNew) return;
    const body: any = {
      ...(assignExpiresAt ? { expiresAt: new Date(assignExpiresAt).toISOString() } : {}),
      scopeType: assignScopeType,
      ...(assignScopeLabel.trim() ? { scopeLabel: assignScopeLabel.trim() } : {}),
    };
    if (assignMode === 'member') {
      if (!selectedMemberToAdd) return;
      body.memberId = selectedMemberToAdd;
    } else if (assignMode === 'team') {
      if (!selectedTeamToAdd) return;
      body.teamId = selectedTeamToAdd;
    } else if (assignMode === 'position') {
      if (!selectedPositionToAdd) return;
      body.positionId = selectedPositionToAdd;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/groups/${id}/members`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to assign member');
      }
      const data = await res.json();
      setSelectedMemberToAdd('');
      setSelectedTeamToAdd('');
      setSelectedPositionToAdd('');
      setAssignExpiresAt('');
      setAssignScopeLabel('');
      toast.success(
        data.assignedCount > 1
          ? `Assigned ${data.assignedCount} people to this role`
          : 'Assigned to role'
      );
      loadRoleMembersAndAudit(id);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!id || isNew) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/groups/${id}/members/${memberId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to remove member');
      setMemberToRemove(null);
      toast.success('Member removed from role');
      loadRoleMembersAndAudit(id);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRunSimulation = async () => {
    setSimLoading(true);
    try {
      // If in draftMode, new role, or has unsaved changes, simulate the live in-memory draft!
      if (draftMode || isNew || isDirty || !id) {
        const res = await fetch(`${API_BASE_URL}/api/permissions/simulate-draft`, {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({
            id: id || 'draft_preview',
            name: name || 'Untitled Role',
            status,
            parentGroupId: parentGroupId || null,
            capabilities,
            modulePolicies,
            workflowPolicies,
            aiPolicies,
          }),
        });
        if (!res.ok) throw new Error('Draft simulation failed');
        setSimResult(await res.json());
        setMemberSimResult(null);
      } else {
        const res = await simulateGroup(id);
        setSimResult(res);
        setMemberSimResult(null);
      }
    } catch (err: any) {
      toast.error(err.message || 'Simulation failed');
    } finally {
      setSimLoading(false);
    }
  };

  const handleWhoCanLookup = async () => {
    if (!whoCanCapability) return;
    setWhoCanLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/who-can`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ capability: whoCanCapability }),
      });
      if (!res.ok) throw new Error('Reverse lookup failed');
      setWhoCanResult(await res.json());
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setWhoCanLoading(false);
    }
  };

  const handleExportRole = async () => {
    if (!id || isNew || draftMode) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/groups/${id}/export`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Export failed');
      const bundle = await res.json();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `role-${slug || slugifyRole(name || 'export')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Role bundle exported as JSON');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCloneInStudio = async () => {
    if (!id || isNew || draftMode) return;
    try {
      const cloned = await cloneGroup(id);
      if (cloned?.id) {
        navigate(`/workspace/settings/builder/role/${cloned.id}`);
      }
    } catch {
      // handled in hook
    }
  };

  const handleDeleteInStudio = async () => {
    if (!id || isNew || draftMode) return;
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
      await deleteGroup(id);
      navigate('/workspace/settings/platform-modules/roles-library');
    } catch {
      // handled in hook
    }
  };

  const handleSimulateMember = async () => {
    if (!simMemberId) return;
    setSimLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/permissions/simulate-member/${simMemberId}`, {
        method: 'POST',
        headers: authHeaders(true),
      });
      if (!res.ok) throw new Error('Member simulation failed');
      setMemberSimResult(await res.json());
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSimLoading(false);
    }
  };

  const sampleRecordPreview = useMemo(() => {
    if (!simSampleModuleId) return null;
    const mod: any = dataModules.find((m: any) => m.id === simSampleModuleId);
    if (!mod) return null;
    const pol = simResult?.effectiveModulePolicies?.[mod.id] || modulePolicies[mod.id];
    const fields = extractModuleFields(mod);
    return fields.map((f) => {
      const fId = f.id;
      const vis: FieldVisibility = pol?.fields?.[fId]?.visibility || 'editable';
      const sampleVal = f.type === 'email' ? 'jane.doe@aurora.gov' : f.type === 'number' ? '42500' : 'Sample Value 8921';
      const rendered =
        vis === 'hidden'
          ? 'Hidden from this role'
          : vis === 'masked'
          ? '••••••••8921'
          : sampleVal;
      return { id: fId, label: f.label, vis, rendered };
    });
  }, [simSampleModuleId, dataModules, simResult, modulePolicies]);

  const deduplicatedCapabilityCount = useMemo(
    () => new Set([...capabilities, ...Array.from(inheritedCapabilities)]).size,
    [capabilities, inheritedCapabilities]
  );

  const sodWarnings = useMemo(
    () =>
      detectSodConflicts(
        Array.from(new Set([...capabilities, ...Array.from(inheritedCapabilities)])),
        workflowPolicies,
        modulePolicies
      ),
    [capabilities, inheritedCapabilities, workflowPolicies, modulePolicies]
  );

  const tabs: Array<{ id: StudioTab; label: string; icon: any; count?: number }> = [
    { id: 'overview', label: 'Overview & Inheritance', icon: Sliders },
    { id: 'capabilities', label: 'Platform Permissions', icon: CheckCircle2, count: deduplicatedCapabilityCount },
    { id: 'modules', label: 'Modules & Fields', icon: Layers, count: Object.keys(modulePolicies).length },
    {
      id: 'workflows',
      label: 'Workflows & Connectors',
      icon: GitBranch,
      count:
        (workflowPolicies.allowedQueueIds || []).length +
        (workflowPolicies.allowedWorkflowIds || []).length +
        (workflowPolicies.allowedConnectorIds || []).length,
    },
    { id: 'ai', label: 'AI Guardrails', icon: Sparkles, count: Object.keys(aiPolicies).length },
    ...(!isNew && !draftMode
      ? [
          { id: 'members' as StudioTab, label: 'Assigned People', icon: Users, count: assignedMembers.length },
          { id: 'audit' as StudioTab, label: 'Audit History', icon: History, count: auditLogs.length },
        ]
      : []),
    { id: 'simulator', label: 'Access Simulator', icon: Play },
  ];

  const serializedRoleState = useMemo(() => JSON.stringify({
    name, slug, description, type, status, color, parentGroupId,
    capabilities, modulePolicies, workflowPolicies, aiPolicies
  }), [name, slug, description, type, status, color, parentGroupId, capabilities, modulePolicies, workflowPolicies, aiPolicies]);
  const baselineRoleSnapshotRef = React.useRef<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (pendingBaselineSyncRef.current || baselineRoleSnapshotRef.current === null) {
      baselineRoleSnapshotRef.current = serializedRoleState;
      pendingBaselineSyncRef.current = false;
      setIsDirty(false);
      onDirtyChange?.(false);
      return;
    }
    const dirty = serializedRoleState !== baselineRoleSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [serializedRoleState, loading]);

  const performBack = () => navigate('/workspace/settings/platform-modules/roles-library');
  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(performBack);
  const handleBack = () => {
    if (isDirty && !draftMode) {
      setShowUnsavedConfirm(true);
      return;
    }
    triggerExit(performBack);
  };

  // Global Ctrl/Cmd+S save shortcut (matching Module Studio)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!saving && isDirty) {
          handleSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const aiEntityContext = useMemo(
    () => ({
      domain: 'role_builder',
      id: id || 'new',
      title: name || 'Untitled Role',
      status,
      activeTab,
      keyAttributes: {
        roleType: type,
        capabilitiesCount: deduplicatedCapabilityCount,
        modulePoliciesCount: Object.keys(modulePolicies).length,
        aiPoliciesCount: Object.keys(aiPolicies).length,
        assignedMembersCount: assignedMembers.length,
        inheritanceChain: inheritanceChainPreview,
        canApprove: Boolean(workflowPolicies.canApprove),
        maxApprovalAmount: workflowPolicies.maxApprovalAmount ?? null,
      },
    }),
    [
      id,
      name,
      status,
      activeTab,
      type,
      deduplicatedCapabilityCount,
      modulePolicies,
      aiPolicies,
      assignedMembers.length,
      inheritanceChainPreview,
      workflowPolicies.canApprove,
      workflowPolicies.maxApprovalAmount,
    ]
  );

  const lifecycle = useStudioLifecycle({
    studioType: 'role',
    artifactId: id && id !== 'new' ? id : null,
    artifactName: name || 'Untitled Role',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      description,
      slug,
      type,
      color,
      status,
      modulePolicies,
      aiPolicies,
      workflowPolicies,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (snap.slug) setSlug(snap.slug);
      if (snap.color) setColor(snap.color);
      if (snap.modulePolicies) setModulePolicies(snap.modulePolicies);
      if (snap.aiPolicies) setAiPolicies(snap.aiPolicies);
      if (snap.workflowPolicies) setWorkflowPolicies(snap.workflowPolicies);
    },
    onPersistDraft: async () => {
      await handleSave();
    },
    onAfterDeploy: async () => {
      setStatus('ACTIVE');
    },
  });

  const studioContent = loading ? (
    <BuilderLoader label="Loading Role Studio..." icon={Shield} />
  ) : (
    <div className="flex h-full w-full flex-col bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      {/* Unified Google-Style Top Studio Header (aligned with Module Studio) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Role Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIconNode={
          !draftMode ? (
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
              style={{ backgroundColor: color }}
            >
              <Shield size={14} />
            </div>
          ) : undefined
        }
        onClose={draftMode ? undefined : handleBack}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Role',
          name,
          description,
          placeholder: 'Untitled Role',
          promptOnLaunch: isNew && !draftMode,
          onCancelCreate: () => triggerExit(performBack),
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
            if (isNew) setSlug(slugifyRole(nextName));
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        leftExtra={
          <div className="flex items-center gap-2 min-w-0">
            <Badge
              variant={status === 'ACTIVE' ? 'green' : status === 'DRAFT' ? 'amber' : 'zinc'}
              className="text-[10px] font-semibold uppercase shrink-0"
            >
              {status}
            </Badge>
            <span className="hidden xl:inline text-[11px] text-zinc-400 dark:text-zinc-500 truncate max-w-[240px]">
              {inheritanceChainPreview.join(' → ')}
            </span>
          </div>
        }
        right={
          <div className="flex items-center gap-1.5">
            {!isNew && !draftMode && (
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                <Users size={13} />
                <span>{assignedMembers.length} Assigned</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAiOpen((prev) => !prev)}
              title="Toggle AI Assistant"
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isAiOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/30'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
              }`}
            >
              <Sparkles size={13} className="text-indigo-500" />
              <span className="hidden sm:inline">AI</span>
            </button>
            {!isNew && !draftMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowOverflowMenu((prev) => !prev)}
                  title="More role actions"
                  aria-label="More role actions"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <MoreHorizontal size={15} />
                </button>
                {showOverflowMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowOverflowMenu(false)} />
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1.5 z-50 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowOverflowMenu(false);
                          handleCloneInStudio();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-left cursor-pointer"
                      >
                        <Copy size={13} className="text-zinc-400" />
                        Clone as Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOverflowMenu(false);
                          handleExportRole();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-left cursor-pointer"
                      >
                        <Download size={13} className="text-zinc-400" />
                        Export JSON Bundle
                      </button>
                      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                      <button
                        type="button"
                        onClick={() => {
                          setShowOverflowMenu(false);
                          handleDeleteInStudio();
                        }}
                        disabled={type === 'SYSTEM'}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 text-left cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Delete Role
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        }
        onSave={() => handleSave()}
        isSaving={saving}
      />

      {/* Active Role Impact Banner */}
      {!isNew && !draftMode && status === 'ACTIVE' && assignedMembers.length > 0 && isDirty && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200/80 dark:border-amber-500/20 px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>
              <strong>Live impact:</strong> Saving changes to this active role will immediately update access for{' '}
              <strong>{assignedMembers.length}</strong> assigned {assignedMembers.length === 1 ? 'person' : 'people'}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className="text-amber-900 dark:text-amber-200 underline font-semibold shrink-0 cursor-pointer"
          >
            Preview changes
          </button>
        </div>
      )}

      {/* Main Studio Body */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Left Navigation Rail */}
        <aside className="w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3 flex flex-col justify-between overflow-y-auto">
          <nav className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={15} />
                    {tab.label}
                  </span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        isActive
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Policy Summary */}
          <div className="mt-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-4 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Policy Summary</div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500">Permissions</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deduplicatedCapabilityCount}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500">Governed Modules</span>
              <span className="font-bold text-zinc-900 dark:text-zinc-100">{Object.keys(modulePolicies).length}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500">AI Overrides</span>
              <span className="font-bold text-zinc-900 dark:text-zinc-100">{Object.keys(aiPolicies).length}</span>
            </div>
          </div>
        </aside>

        {/* Center Canvas */}
        <main className="flex-1 overflow-y-auto p-8">
          <div className="mx-auto max-w-4xl space-y-6">
            {/* TAB 1: OVERVIEW & INHERITANCE */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Role Identity & Inheritance</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Define the blueprint identity, classification, and optional parent role to inherit baseline permissions from.
                  </p>
                </div>

                {/* Starter Presets for New Roles */}
                {isNew && (
                  <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      <Wand2 size={14} />
                      Start from an Enterprise Preset
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {ROLE_STARTER_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyStarterPreset(preset)}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 text-left hover:border-indigo-400 transition-colors"
                        >
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{preset.label}</div>
                          <div className="text-[10px] text-zinc-500 mt-0.5 line-clamp-2">{preset.description}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Role Name *
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (isNew) setSlug(slugifyRole(e.target.value));
                        }}
                        placeholder="e.g. Senior Permit Inspector"
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Role Key
                      </label>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => setSlug(slugifyRole(e.target.value))}
                        placeholder="senior-permit-inspector"
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-indigo-500"
                      />
                      <p className="text-[11px] text-zinc-400 mt-1">Used in APIs, SCIM, and automations to reference this role.</p>
                    </div>
                  </div>

                  {/* Separation of Duties (SoD) Warnings */}
                  {sodWarnings.length > 0 && (
                    <div className="space-y-2">
                      {sodWarnings.map((w) => (
                        <div
                          key={w.id}
                          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                            w.severity === 'warning'
                              ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200'
                              : 'border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 text-blue-900 dark:text-blue-200'
                          }`}
                        >
                          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold">{w.title}</div>
                            <div className="opacity-85 mt-0.5">{w.description}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the responsibilities and data boundaries for this role..."
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Role Classification
                      </label>
                      <select
                        value={type}
                        onChange={(e) => setType(e.target.value as RoleType)}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                      >
                        <option value="CUSTOM">Custom Role</option>
                        <option value="SOLUTION">Solution Role</option>
                        <option value="PORTAL">External Portal Role</option>
                        {type === 'SYSTEM' && <option value="SYSTEM">System Role (Protected)</option>}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Lifecycle Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as RoleStatus)}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                      >
                        <option value="ACTIVE">Active (Enforced)</option>
                        <option value="DRAFT">Draft (Not Enforced)</option>
                        <option value="ARCHIVED">Archived (Not Enforced)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Badge Color
                      </label>
                      <div className="flex items-center gap-2 pt-1.5">
                        {COLOR_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setColor(c)}
                            aria-label={`Select badge color ${c}`}
                            title={c}
                            className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                              color === c ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white scale-110' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inheritance Card */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <GitBranch size={17} className="text-indigo-500" />
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Role Inheritance</h3>
                      <p className="text-xs text-zinc-500">
                        Automatically inherit capabilities, module policies, and AI defaults from a parent role. Child rules override parent rules.
                      </p>
                    </div>
                  </div>

                  <select
                    value={parentGroupId}
                    onChange={(e) => setParentGroupId(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">None (Standalone Root Role)</option>
                    {groups
                      .filter((g) => g.id !== id)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>

                  {inheritanceChainPreview.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/20 px-4 py-3 text-xs">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">Resolution Chain:</span>
                      {inheritanceChainPreview.map((step, i) => (
                        <React.Fragment key={`${step}-${i}`}>
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{step}</span>
                          {i < inheritanceChainPreview.length - 1 && <span className="text-zinc-400">→</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: PLATFORM CAPABILITIES */}
            {activeTab === 'capabilities' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Platform Capabilities</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Toggle system-wide capabilities. Permissions inherited from parent roles are highlighted automatically.
                  </p>
                </div>

                <div className="space-y-5">
                  {PLATFORM_CAPABILITY_CATEGORIES.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">{cat.category}</h3>
                        <button
                          type="button"
                          onClick={() => {
                            const keys = cat.items.map((i) => i.key);
                            const allOn = keys.every((k) => capabilities.includes(k));
                            setCapabilities((prev) =>
                              allOn ? prev.filter((k) => !keys.includes(k)) : Array.from(new Set([...prev, ...keys]))
                            );
                          }}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Toggle All
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {cat.items.map((item) => {
                          const isDirect = capabilities.includes(item.key);
                          const isInherited = inheritedCapabilities.has(item.key);
                          const isActive = isDirect || isInherited;

                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => toggleCapability(item.key)}
                              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                                isDirect
                                  ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                                  : isInherited
                                  ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/5'
                                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  isActive
                                    ? isDirect
                                      ? 'border-indigo-500 bg-indigo-500 text-white'
                                      : 'border-emerald-500 bg-emerald-500 text-white'
                                    : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                              >
                                {isActive && <CheckCircle2 size={12} strokeWidth={3} />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{item.label}</span>
                                  {isInherited && !isDirect && (
                                    <span className="rounded bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                                      Inherited
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                                  {item.description}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: DATA & MODULE SECURITY MATRIX */}
            {activeTab === 'modules' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Modules & Field Security</h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Controls which Modules, records, and individual fields people in this role can view, edit, or export.
                    </p>
                  </div>
                  <div className="relative w-56">
                    <input
                      type="text"
                      value={moduleSearch}
                      onChange={(e) => setModuleSearch(e.target.value)}
                      placeholder="Filter modules..."
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-3.5 pr-8 py-2 text-xs outline-none focus:border-indigo-500"
                    />
                    {moduleSearch && (
                      <button
                        type="button"
                        onClick={() => setModuleSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                  <div className="grid grid-cols-12 items-center border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    <div className="col-span-4">Data Module</div>
                    <div className="col-span-1 text-center">Access</div>
                    <div className="col-span-1 text-center">Create</div>
                    <div className="col-span-1 text-center">Read</div>
                    <div className="col-span-1 text-center">Edit</div>
                    <div className="col-span-1 text-center">Delete</div>
                    <div className="col-span-1 text-center">Export</div>
                    <div className="col-span-2 text-right">Row Scope</div>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredModules.length === 0 ? (
                      <div className="p-8 text-center text-xs text-zinc-500">No data modules found in this workspace.</div>
                    ) : (
                      filteredModules.map((mod: any) => {
                        const pol = modulePolicies[mod.id];
                        const isConfigured = Boolean(pol);
                        const isExpanded = expandedModuleId === mod.id;
                        const fields = extractModuleFields(mod);
                        const fieldOverrideCount = Object.keys(pol?.fields || {}).length;

                        return (
                          <div key={mod.id} className="transition-colors">
                            <div className="grid grid-cols-12 items-center px-4 py-3 text-xs hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                              <div className="col-span-4 flex items-center gap-2 min-w-0 pr-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedModuleId(isExpanded ? null : mod.id)}
                                  className="p-1 rounded-md text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                  title="Configure field-level security"
                                >
                                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                </button>
                                <div className="min-w-0">
                                  <div className="font-bold text-zinc-900 dark:text-zinc-100 truncate">{mod.name}</div>
                                  <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                                    <span>{fields.length} fields</span>
                                    {fieldOverrideCount > 0 && (
                                      <span className="text-amber-600 dark:text-amber-400 font-bold">
                                        · {fieldOverrideCount} restricted
                                      </span>
                                    )}
                                    {!isConfigured && (
                                      <button
                                        type="button"
                                        onClick={() => updateModulePolicy(mod.id, { ...DEFAULT_MODULE_POLICY })}
                                        className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                                      >
                                        · Default (Unrestricted) — Customise
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {(['access', 'create', 'read', 'update', 'delete', 'export'] as const).map((flag) => {
                                const checked = isConfigured ? Boolean(pol[flag]) : false;
                                return (
                                  <div key={flag} className="col-span-1 flex justify-center">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (!isConfigured) {
                                          // Only enable the specific flag toggled (+ access/read if needed) instead of unexpectedly turning on 4 checkboxes
                                          updateModulePolicy(mod.id, {
                                            access: flag === 'access' ? e.target.checked : true,
                                            create: flag === 'create' ? e.target.checked : false,
                                            read: flag === 'read' ? e.target.checked : flag !== 'access',
                                            update: flag === 'update' ? e.target.checked : false,
                                            delete: flag === 'delete' ? e.target.checked : false,
                                            export: flag === 'export' ? e.target.checked : false,
                                            rowScope: 'ALL',
                                            fields: {},
                                          });
                                        } else {
                                          updateModulePolicy(mod.id, { [flag]: e.target.checked });
                                        }
                                      }}
                                      className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    />
                                  </div>
                                );
                              })}

                              <div className="col-span-2 flex items-center justify-end gap-1.5">
                                <select
                                  value={pol?.rowScope || 'ALL'}
                                  onChange={(e) => updateModulePolicy(mod.id, { rowScope: e.target.value as RowScope })}
                                  className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-[11px] font-semibold outline-none"
                                >
                                  <option value="ALL">All Rows</option>
                                  <option value="TEAM">Team Only</option>
                                  <option value="OWNED">Own Only</option>
                                </select>
                                {isConfigured && (
                                  <button
                                    type="button"
                                    onClick={() => removeModulePolicy(mod.id)}
                                    className="text-[10px] text-zinc-400 hover:text-red-500 px-1"
                                    title="Reset to default"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="bg-zinc-50/80 dark:bg-zinc-950/60 border-t border-zinc-100 dark:border-zinc-800 px-10 py-4 space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                    Field-Level Security — {mod.name}
                                  </span>
                                  <span className="text-[10px] text-zinc-400">
                                    Masked values render as ••••1234 and are protected on write
                                  </span>
                                </div>

                                {fields.length === 0 ? (
                                  <div className="text-xs text-zinc-400 italic">This module has no custom fields defined yet.</div>
                                ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {fields.map((field: any) => {
                                      const fId = field.id || field.name;
                                      const currentVis: FieldVisibility = pol?.fields?.[fId]?.visibility || 'editable';
                                      return (
                                        <div
                                          key={fId}
                                          className="flex items-center justify-between rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2"
                                        >
                                          <div className="min-w-0 pr-2">
                                            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                              {field.label || field.name}
                                            </div>
                                            <div className="text-[10px] font-mono text-zinc-400 truncate">{field.type || 'text'}</div>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                            {(
                                              [
                                                { v: 'editable', icon: Edit3, label: 'Edit' },
                                                { v: 'readonly', icon: Eye, label: 'Read' },
                                                { v: 'masked', icon: Lock, label: 'Mask' },
                                                { v: 'hidden', icon: EyeOff, label: 'Hide' },
                                              ] as const
                                            ).map((opt) => (
                                              <button
                                                key={opt.v}
                                                type="button"
                                                onClick={() => setFieldVisibility(mod.id, fId, opt.v)}
                                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                                                  currentVis === opt.v
                                                    ? opt.v === 'hidden'
                                                      ? 'bg-red-500 text-white'
                                                      : opt.v === 'masked'
                                                      ? 'bg-amber-500 text-white'
                                                      : opt.v === 'readonly'
                                                      ? 'bg-blue-500 text-white'
                                                      : 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                                                }`}
                                              >
                                                <opt.icon size={10} />
                                                {opt.label}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: WORKFLOWS & QUEUES */}
            {activeTab === 'workflows' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Workflows, Approvals & Queues</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Enforce financial approval ceilings in Aurora Approvals and scope which operational queues this role can work from.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
                  <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
                    <div>
                      <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Workflow Approval Authority</div>
                      <div className="text-xs text-zinc-500">
                        Allow members with this role to approve or reject workflow, invoice, and leave decisions.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(workflowPolicies.canApprove)}
                      onChange={(e) =>
                        setWorkflowPolicies((prev) => ({ ...prev, canApprove: e.target.checked }))
                      }
                      className="h-5 w-5 rounded border-zinc-300 text-indigo-600 cursor-pointer"
                    />
                  </div>

                  {workflowPolicies.canApprove && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                        Maximum Financial Approval Limit ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={workflowPolicies.maxApprovalAmount ?? ''}
                        onChange={(e) =>
                          setWorkflowPolicies((prev) => ({
                            ...prev,
                            maxApprovalAmount: e.target.value === '' ? null : Number(e.target.value),
                          }))
                        }
                        placeholder="Leave blank for unlimited approval authority"
                        className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}
                </div>

                {/* Permitted Queues */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <ListOrdered size={16} className="text-indigo-500" />
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Allowed Work Queues</h3>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Select specific queues this role is authorized to triage. Leave all unchecked to allow all workspace queues.
                  </p>
                  {queues.length === 0 ? (
                    <div className="text-xs text-zinc-400 italic py-2">No queues configured in this workspace yet.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {queues.map((q) => {
                        const selected = (workflowPolicies.allowedQueueIds || []).includes(q.id);
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => toggleAllowedQueue(q.id)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all ${
                              selected
                                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            <span className="truncate">{q.name}</span>
                            {selected && <CheckCircle2 size={14} className="text-indigo-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Permitted Workflows */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <GitBranch size={16} className="text-indigo-500" />
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Allowed Workflows</h3>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Restrict which Workflows this role can advance or transition. Leave all unchecked to allow all workspace Workflows.
                  </p>
                  {workflows.length === 0 ? (
                    <div className="text-xs text-zinc-400 italic py-2">No Workflows configured in this workspace yet.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {workflows.map((wf) => {
                        const selected = (workflowPolicies.allowedWorkflowIds || []).includes(wf.id);
                        return (
                          <button
                            key={wf.id}
                            type="button"
                            onClick={() => toggleAllowedWorkflow(wf.id)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                              selected
                                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            <span className="truncate">{wf.name}</span>
                            {selected && <CheckCircle2 size={14} className="text-indigo-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Permitted Connectors */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <Plug size={16} className="text-indigo-500" />
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Allowed Connectors</h3>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Scope which external Connectors this role can trigger or use in automations. Leave all unchecked to allow all workspace Connectors.
                  </p>
                  {connectors.length === 0 ? (
                    <div className="text-xs text-zinc-400 italic py-2">No Connectors configured in this workspace yet.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {connectors.map((c) => {
                        const selected = (workflowPolicies.allowedConnectorIds || []).includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleAllowedConnector(c.id)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                              selected
                                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            <span className="truncate">{c.name}</span>
                            {selected && <CheckCircle2 size={14} className="text-indigo-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: AI & AGENT GUARDRAILS */}
            {activeTab === 'ai' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">AI Guardrails ({AI_GOVERNANCE_FEATURES.length} Features)</h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Allow or deny AI features for this role. An explicit Deny always takes precedence if a person holds multiple roles.
                    </p>
                  </div>
                  <div className="relative w-56">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={aiSearch}
                      onChange={(e) => setAiSearch(e.target.value)}
                      placeholder="Filter AI features..."
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-8 pr-3 py-2 text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'Assistants & Agents', 'Studios & Builders', 'Documents & Knowledge', 'Operations & Automation'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAiCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        aiCategoryFilter === cat
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                          : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                      }`}
                    >
                      {cat === 'ALL' ? `All (${AI_GOVERNANCE_FEATURES.length})` : cat}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {AI_GOVERNANCE_FEATURES.filter((feat) => {
                    const matchesCat = aiCategoryFilter === 'ALL' || feat.category === aiCategoryFilter;
                    const q = aiSearch.trim().toLowerCase();
                    const matchesQ =
                      !q ||
                      feat.label.toLowerCase().includes(q) ||
                      (feat.description || '').toLowerCase().includes(q) ||
                      feat.key.toLowerCase().includes(q);
                    return matchesCat && matchesQ;
                  }).map((feat) => {
                    const decision: AIPolicyDecision = aiPolicies[feat.key] || 'INHERIT';
                    return (
                      <div key={feat.key} className="flex items-center justify-between gap-4 px-5 py-3.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{feat.label}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                              {feat.category}
                            </span>
                          </div>
                          {feat.description && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{feat.description}</div>
                          )}
                        </div>
                        <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-zinc-950 shrink-0">
                          {(['INHERIT', 'ALLOW', 'DENY'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAIPolicy(feat.key, opt)}
                              className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                decision === opt
                                  ? opt === 'ALLOW'
                                    ? 'bg-emerald-500 text-white shadow-sm'
                                    : opt === 'DENY'
                                    ? 'bg-red-500 text-white shadow-sm'
                                    : 'bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
                                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 6: ASSIGNED PEOPLE */}
            {activeTab === 'members' && !isNew && !draftMode && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Assigned People</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Assign individuals, entire Teams, or Job Positions to this role with optional time-bound (JIT) expiry and scope. Synced with People &amp; Organisations.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
                  {/* Assignment Mode Switcher */}
                  <div className="flex items-center gap-1.5">
                    {([
                      { id: 'member', label: 'Individual Person' },
                      { id: 'team', label: 'Entire Team' },
                      { id: 'position', label: 'Job Position' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAssignMode(m.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          assignMode === m.id
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {assignMode === 'member' && (
                      <select
                        value={selectedMemberToAdd}
                        onChange={(e) => setSelectedMemberToAdd(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none"
                      >
                        <option value="">Select a person to assign...</option>
                        {allMembers
                          .filter((m: any) => !assignedMembers.some((am) => am.memberId === m.id))
                          .map((m: any) => (
                            <option key={m.id} value={m.id}>
                              {`${m.firstName || ''} ${m.familyName || ''}`.trim() || m.email} ({m.email})
                            </option>
                          ))}
                      </select>
                    )}
                    {assignMode === 'team' && (
                      <select
                        value={selectedTeamToAdd}
                        onChange={(e) => setSelectedTeamToAdd(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none"
                      >
                        <option value="">Select a Team to assign all members...</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {assignMode === 'position' && (
                      <select
                        value={selectedPositionToAdd}
                        onChange={(e) => setSelectedPositionToAdd(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none"
                      >
                        <option value="">Select a Job Position to assign...</option>
                        {positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Optional JIT Expiration & Scope */}
                    <input
                      type="date"
                      value={assignExpiresAt}
                      onChange={(e) => setAssignExpiresAt(e.target.value)}
                      title="Optional auto-expiry date (Just-In-Time access)"
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 text-xs outline-none"
                    />
                    <select
                      value={assignScopeType}
                      onChange={(e) => setAssignScopeType(e.target.value as AssignmentScopeType)}
                      title="Assignment scope"
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 text-xs outline-none"
                    >
                      <option value="GLOBAL">Global Scope</option>
                      <option value="TEAM">Team Scoped</option>
                      <option value="DEPARTMENT">Department Scoped</option>
                      <option value="REGION">Region Scoped</option>
                    </select>
                    {assignScopeType !== 'GLOBAL' && (
                      <input
                        type="text"
                        value={assignScopeLabel}
                        onChange={(e) => setAssignScopeLabel(e.target.value)}
                        placeholder="e.g. APAC Region"
                        className="w-36 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 text-xs outline-none"
                      />
                    )}
                    <Button
                      variant="primary"
                      onClick={handleAssignMember}
                      disabled={
                        (assignMode === 'member' && !selectedMemberToAdd) ||
                        (assignMode === 'team' && !selectedTeamToAdd) ||
                        (assignMode === 'position' && !selectedPositionToAdd)
                      }
                    >
                      <UserPlus size={14} className="mr-1.5" />
                      Assign
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {assignedMembers.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-400">No people assigned to this role yet.</div>
                  ) : (
                    assignedMembers.map((m) => (
                      <div key={m.memberId} className="flex items-center justify-between px-5 py-3.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{m.name}</span>
                            {m.scopeType && m.scopeType !== 'GLOBAL' && (
                              <Badge variant="blue" className="text-[10px]">
                                {m.scopeType}{m.scopeLabel ? `: ${m.scopeLabel}` : ''}
                              </Badge>
                            )}
                            {m.expiresAt && (
                              <Badge variant="amber" className="text-[10px] inline-flex items-center gap-1">
                                <Clock size={10} />
                                Expires {new Date(m.expiresAt).toLocaleDateString()}
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {m.email} {m.teamName ? `· ${m.teamName}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMemberToRemove({ memberId: m.memberId, name: m.name })}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                          title="Remove from role"
                          aria-label={`Remove ${m.name} from role`}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 7: AUDIT HISTORY */}
            {activeTab === 'audit' && !isNew && !draftMode && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Audit History</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Plain-language record of every permission update and member assignment for this role.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {auditLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-400">No audit events recorded yet.</div>
                  ) : (
                    auditLogs.map((log) => {
                      const ACTION_LABELS: Record<string, string> = {
                        GROUP_CREATE: 'Created role',
                        GROUP_UPDATE: 'Updated role policies',
                        GROUP_DELETE: 'Deleted role',
                        GROUP_CLONE: 'Cloned role',
                        GROUP_IMPORT: 'Imported role bundle',
                        GROUP_MEMBER_ADD: 'Assigned person to role',
                        GROUP_MEMBER_REMOVE: 'Removed person from role',
                        GROUP_MEMBERS_SYNC: 'Bulk synced role members',
                      };
                      return (
                        <div key={log.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                          <div>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {ACTION_LABELS[log.action] || log.action}
                            </span>
                            <span className="text-zinc-500 ml-2">
                              by <strong className="font-medium text-zinc-700 dark:text-zinc-300">{log.actorName || log.actorId}</strong>
                              {log.actorEmail ? ` (${log.actorEmail})` : ''}
                            </span>
                          </div>
                          <span className="text-[11px] text-zinc-500 shrink-0">
                            {new Date(log.timestamp).toLocaleString()}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 8: ACCESS SIMULATOR */}
            {activeTab === 'simulator' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Effective Access Simulator</h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Preview effective permissions (including unsaved edits and inheritance), test a real person, or run a reverse &ldquo;Who Can Do This?&rdquo; lookup.
                    </p>
                  </div>
                  <Button variant="primary" onClick={handleRunSimulation} disabled={simLoading}>
                    <Play size={14} className="mr-1.5" />
                    {simLoading ? 'Simulating...' : isDirty || draftMode || isNew ? 'Simulate Current Draft' : 'Simulate This Role'}
                  </Button>
                </div>

                {/* Reverse "Who Can Do This?" Lookup */}
                {!draftMode && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">Reverse Lookup: &ldquo;Who Can Do This?&rdquo;</div>
                    <div className="flex items-center gap-2">
                      <select
                        value={whoCanCapability}
                        onChange={(e) => setWhoCanCapability(e.target.value)}
                        className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none"
                      >
                        {PLATFORM_CAPABILITY_CATEGORIES.flatMap((cat) =>
                          cat.items.map((item) => (
                            <option key={item.key} value={item.key}>
                              {cat.category} — {item.label} ({item.key})
                            </option>
                          ))
                        )}
                      </select>
                      <Button variant="secondary" onClick={handleWhoCanLookup} disabled={whoCanLoading}>
                        {whoCanLoading ? 'Searching...' : 'Find Access'}
                      </Button>
                    </div>
                    {whoCanResult && (
                      <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2 text-xs">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {whoCanResult.matchingRoles?.length || 0} Active Role(s) · {whoCanResult.matchingMembers?.length || 0} Assigned Person(s)
                        </div>
                        {whoCanResult.matchingRoles?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {whoCanResult.matchingRoles.map((r: any) => (
                              <Badge key={r.id} variant="blue">
                                {r.name} ({r.memberCount})
                              </Badge>
                            ))}
                          </div>
                        )}
                        {whoCanResult.matchingMembers?.length > 0 && (
                          <div className="text-[11px] text-zinc-500">
                            People: {whoCanResult.matchingMembers.map((m: any) => `${m.name} (${m.viaRoles.join(', ')})`).join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Test As Real Workforce Member */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
                  <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">Test As Workforce Member (All Combined Roles)</div>
                  <div className="flex items-center gap-2">
                    <select
                      value={simMemberId}
                      onChange={(e) => setSimMemberId(e.target.value)}
                      className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none"
                    >
                      <option value="">Choose a Workforce member...</option>
                      {allMembers.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {`${m.firstName || ''} ${m.familyName || ''}`.trim() || m.email}
                        </option>
                      ))}
                    </select>
                    <Button variant="secondary" onClick={handleSimulateMember} disabled={!simMemberId || simLoading}>
                      Simulate Member
                    </Button>
                  </div>

                  {memberSimResult && (
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2 text-xs">
                      <div className="font-bold text-zinc-900 dark:text-zinc-100">
                        {memberSimResult.memberName} — Assigned Roles:{' '}
                        {(memberSimResult.assignedRoles || []).map((r: any) => r.name).join(', ') || 'None'}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Effective Capabilities: {memberSimResult.effectivePolicies?.capabilities?.length || 0} ·
                        Governed Modules: {Object.keys(memberSimResult.effectivePolicies?.modulePolicies || {}).length} ·
                        Approval Authority: {memberSimResult.effectivePolicies?.workflowPolicies?.canApprove ? 'Yes' : 'No'}
                        {memberSimResult.effectivePolicies?.workflowPolicies?.maxApprovalAmount != null
                          ? ` (Limit: $${memberSimResult.effectivePolicies.workflowPolicies.maxApprovalAmount.toLocaleString()})`
                          : ''}
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Sample Record Masking Preview */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">Sample Record Field-Security Preview</div>
                    <select
                      value={simSampleModuleId}
                      onChange={(e) => setSimSampleModuleId(e.target.value)}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs outline-none"
                    >
                      <option value="">Select a module to preview...</option>
                      {dataModules.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {sampleRecordPreview && (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      {sampleRecordPreview.map((row) => (
                        <div key={row.id} className="flex items-center justify-between px-3.5 py-2 text-xs bg-zinc-50/50 dark:bg-zinc-950/50">
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300">{row.label}</span>
                          <div className="flex items-center gap-2">
                            <span className={`font-mono text-[11px] ${row.vis === 'hidden' ? 'text-red-500 italic' : row.vis === 'masked' ? 'text-amber-600 font-bold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                              {row.rendered}
                            </span>
                            <Badge variant={row.vis === 'hidden' ? 'red' : row.vis === 'masked' ? 'amber' : row.vis === 'readonly' ? 'blue' : 'zinc'}>
                              {row.vis.toUpperCase()}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(isNew || isDirty || draftMode) && !simResult && (
                  <div className="flex items-center gap-3 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 p-4 text-xs text-indigo-800 dark:text-indigo-200">
                    <Sparkles size={16} className="shrink-0" />
                    Click <strong>Simulate Current Draft</strong> above to preview your unsaved edits and inherited permissions before saving.
                  </div>
                )}

                {simResult && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Resolved Inheritance Chain
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        {simResult.inheritanceChain.map((n, i) => (
                          <React.Fragment key={n.id}>
                            <span className="rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-zinc-900 dark:text-zinc-100">
                              {n.name}
                            </span>
                            {i < simResult.inheritanceChain.length - 1 && <span className="text-zinc-400">→</span>}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Effective Capabilities ({simResult.effectiveCapabilities.length})
                      </div>
                      {simResult.effectiveCapabilities.length === 0 ? (
                        <div className="text-xs text-zinc-400 italic">No platform capabilities granted.</div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {simResult.effectiveCapabilities.map((c) => (
                            <span
                              key={c.key}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                c.inherited
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                  : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300'
                              }`}
                            >
                              {c.key}
                              <span className="text-[9px] opacity-75">({c.sourceRoleName})</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Effective Module Policies ({Object.keys(simResult.effectiveModulePolicies).length})
                      </div>
                      {Object.keys(simResult.effectiveModulePolicies).length === 0 ? (
                        <div className="text-xs text-zinc-400 italic">No explicit module overrides configured.</div>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(simResult.effectiveModulePolicies).map(([modId, pol]) => {
                            const modName = (modules || []).find((m: any) => m.id === modId)?.name || modId;
                            return (
                              <div
                                key={modId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-xs"
                              >
                                <div className="font-bold text-zinc-900 dark:text-zinc-100">
                                  {modName}{' '}
                                  <span className="text-[10px] font-normal text-zinc-400">from {pol.sourceRoleName}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                  {pol.read && <Badge variant="blue">READ</Badge>}
                                  {pol.create && <Badge variant="green">CREATE</Badge>}
                                  {pol.update && <Badge variant="purple">EDIT</Badge>}
                                  {pol.delete && <Badge variant="zinc">DELETE</Badge>}
                                  <Badge variant="zinc">SCOPE: {pol.rowScope}</Badge>
                                  {Object.keys(pol.fields || {}).length > 0 && (
                                    <Badge variant="zinc">{Object.keys(pol.fields || {}).length} FIELD RULES</Badge>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {/* Effective Workflow & AI Policies */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-2 text-xs">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Effective Workflow &amp; Approval Policy
                        </div>
                        <div className="text-zinc-700 dark:text-zinc-300">
                          Approval Authority:{' '}
                          <strong>{simResult.effectiveWorkflowPolicies?.canApprove ? 'Allowed' : 'Not Allowed'}</strong>
                          {simResult.effectiveWorkflowPolicies?.maxApprovalAmount != null && (
                            <span> (Max: ${simResult.effectiveWorkflowPolicies.maxApprovalAmount.toLocaleString()})</span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Scoped Queues: {(simResult.effectiveWorkflowPolicies?.allowedQueueIds || []).length || 'All'} ·
                          Scoped Workflows: {(simResult.effectiveWorkflowPolicies?.allowedWorkflowIds || []).length || 'All'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-2 text-xs">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Effective AI Guardrails ({Object.keys(simResult.effectiveAIPolicies || {}).length})
                        </div>
                        {Object.keys(simResult.effectiveAIPolicies || {}).length === 0 ? (
                          <div className="text-zinc-400 italic">All AI features inherit workspace defaults.</div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(simResult.effectiveAIPolicies || {}).map(([key, info]) => (
                              <Badge key={key} variant={info.decision === 'ALLOW' ? 'green' : 'red'}>
                                {key.replace('ai:', '')}: {info.decision}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>

        {/* Shared Unified AI Copilot Drawer (identical to Module Studio) */}
        <StudioAICopilotDrawer
          isOpen={isAiOpen}
          onClose={() => setIsAiOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* Member Removal Confirmation Modal */}
      {memberToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-4">
            <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Remove person from role?</div>
            <p className="text-xs text-zinc-500">
              <strong>{memberToRemove.name}</strong> will immediately lose all permissions granted by <strong>{name || 'this role'}</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setMemberToRemove(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => handleRemoveMember(memberToRemove.memberId)}>
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Guard (matching Module Studio) */}
      <UnsavedChangesModal
        isOpen={showUnsavedConfirm}
        entityName="role"
        isSaving={saving}
        onSaveAndExit={async () => {
          await handleSave();
          setShowUnsavedConfirm(false);
          triggerExit(performBack);
        }}
        onDiscardAndExit={() => {
          setShowUnsavedConfirm(false);
          triggerExit(performBack);
        }}
        onCancel={() => setShowUnsavedConfirm(false)}
      />
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={handleBack}
      onEscape={showUnsavedConfirm ? undefined : handleBack}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Role Studio..."
      loaderIcon={Shield}
      isLoading={loading}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};
