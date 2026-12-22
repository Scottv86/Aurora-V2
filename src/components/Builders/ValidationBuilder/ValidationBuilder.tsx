import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, Sparkles, Layers, History, RotateCcw, Clock, BarChart3 } from 'lucide-react';
import {
  StandaloneBuilderContext,
  ValidationRulesetEntity,
  ValidationRulesetVersion,
} from '../../../types/platform';
import { ValidationsTab } from '../../Builder/ValidationsTab';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import { StudioAICopilotDrawer, StudioAIContextPayload } from '../Common/StudioAICopilotDrawer';
import { getSharedSocket } from '../../../lib/socketClient';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../../UI/AuroraModal';
import { API_BASE_URL } from '../../../config';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { PLATFORM_MODULES } from '../../../config/platformModules';
import {
  PLATFORM_MODULE_SCHEMAS,
  GLOBAL_SYSTEM_FIELDS,
  mergeWithSystemMetadataFields,
} from '../../../config/platformModuleSchemas';
import { extractWorkflowStatusesFromModules } from '../../../utils/workflowStatusExtractor';
import {
  validateExpressionSyntax,
  invalidateValidationRulesetsCache,
  isNonDataLayoutField,
  ValidationRule,
} from '../../../lib/validationEngine';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';

export interface ValidationBuilderProps {
  initialRuleset?: Partial<ValidationRulesetEntity>;
  builderContext: StandaloneBuilderContext;
  fields?: any[];
  validationRules?: any[];
  setValidationRules?: React.Dispatch<React.SetStateAction<any[]>>;
  selectedRuleId?: string | null;
  onDirtyChange?: (isDirty: boolean) => void;
  onBack?: () => void;
  onClose?: () => void;
  backLabel?: string;
  draftMode?: boolean;
  onSave?: (ruleset: any) => void;
  saveActionRef?: React.MutableRefObject<(() => Promise<void>) | null>;
  draftGlobalListData?: Record<string, any[]>;
}

export const ValidationBuilder: React.FC<ValidationBuilderProps> = ({
  initialRuleset,
  builderContext,
  fields = [],
  validationRules,
  setValidationRules,
  selectedRuleId,
  onDirtyChange,
  onBack,
  onClose,
  backLabel,
  draftMode = false,
  onSave,
  saveActionRef,
  draftGlobalListData,
}) => {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;

  const [name, setName] = useState(initialRuleset?.name || 'Untitled Rule');
  const [slug, setSlug] = useState(initialRuleset?.slug || '');
  const [ruleType, setRuleType] = useState<'VALIDATION' | 'FUNCTION' | 'SCORING'>(
    (initialRuleset?.ruleType as any) || 'VALIDATION'
  );
  const [sweepSchedule, setSweepSchedule] = useState<'off' | 'daily' | 'weekly' | 'monthly'>(
    (initialRuleset?.sweepSchedule as any) || 'off'
  );
  const [description, setDescription] = useState(initialRuleset?.description || '');
  const [status, setStatus] = useState<'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'>(
    (initialRuleset?.status as any) || 'ACTIVE'
  );
  const [priority, setPriority] = useState<number>(initialRuleset?.priority ?? 100);
  const [stopOnFirstError, setStopOnFirstError] = useState<boolean>(
    Boolean(initialRuleset?.stopOnFirstError)
  );
  const [effectiveFrom, setEffectiveFrom] = useState<string>(
    initialRuleset?.effectiveFrom ? String(initialRuleset.effectiveFrom).slice(0, 10) : ''
  );
  const [effectiveTo, setEffectiveTo] = useState<string>(
    initialRuleset?.effectiveTo ? String(initialRuleset.effectiveTo).slice(0, 10) : ''
  );
  const [associatedModuleId, setAssociatedModuleId] = useState<string>(
    initialRuleset?.moduleId ||
      builderContext.parentModuleId ||
      (builderContext.hostType === 'module' ? builderContext.hostId || '' : '')
  );
  const [localRules, setLocalRules] = useState<ValidationRule[]>(
    (initialRuleset?.rules as ValidationRule[]) || (validationRules as ValidationRule[]) || []
  );
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Unified AI Copilot Drawer
  const [isAiOpen, setIsAiOpen] = useState(false);

  // Where Used Dependency Drawer
  const [isDepsOpen, setIsDepsOpen] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyItem[]>([]);
  const [loadingDeps, setLoadingDeps] = useState(false);

  // Version History Drawer
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<ValidationRulesetVersion[]>(initialRuleset?.versions || []);
  const [currentVersion, setCurrentVersion] = useState<number>(initialRuleset?.version || 1);
  const [rollingBack, setRollingBack] = useState(false);

  // Live Cross-Aurora Data (Global Lists, Tenant Roles, Sample Records)
  const [globalListData, setGlobalListData] = useState<Record<string, any[]>>(draftGlobalListData || {});
  const [globalListNames, setGlobalListNames] = useState<string[]>(
    draftGlobalListData ? Object.keys(draftGlobalListData) : []
  );
  const [availableRoles, setAvailableRoles] = useState<Array<{ id: string; name: string }>>([]);
  const [sampleRecords, setSampleRecords] = useState<
    Array<{ id: string; label: string; data: Record<string, any> }>
  >([]);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [analytics, setAnalytics] = useState<any>(null);
  const [isActivityOpen, setIsActivityOpen] = useState(false);

  const isPersisted = Boolean(initialRuleset?.id && !initialRuleset.id.startsWith('val_') && !draftMode);

  const markDirty = (dirty: boolean) => {
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  };

  // Live canvas hydration when Aurora AI updates validation rules after user clicks Proceed
  useEffect(() => {
    const applyLiveRules = (rulesList: any[], payloadModuleId?: string) => {
      if (!Array.isArray(rulesList)) return;
      if (associatedModuleId && payloadModuleId && payloadModuleId !== associatedModuleId) return;
      setLocalRules(rulesList as ValidationRule[]);
      setIsDirty(false);
      onDirtyChange?.(false);
      toast.success('Canvas updated by Aurora AI');
    };
    const onStudioUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.toolName !== 'manage_module_validation') return;
      const rulesList = detail?.result?.module?.config?.validationRules;
      if (Array.isArray(rulesList)) applyLiveRules(rulesList, detail?.result?.module?.id);
    };
    const sock = getSharedSocket();
    const onValidationSocket = (payload: any) => {
      if (Array.isArray(payload?.validationRules)) {
        applyLiveRules(payload.validationRules, payload?.moduleId);
      }
    };
    window.addEventListener('aurora:studio-updated', onStudioUpdated);
    sock.on('validation_updated', onValidationSocket);
    return () => {
      window.removeEventListener('aurora:studio-updated', onStudioUpdated);
      sock.off('validation_updated', onValidationSocket);
    };
  }, [associatedModuleId, onDirtyChange]);

  useEffect(() => {
    if (initialRuleset) {
      setName(initialRuleset.name || 'Untitled Rule');
      setSlug(initialRuleset.slug || '');
      setRuleType((initialRuleset.ruleType as any) || 'VALIDATION');
      setSweepSchedule((initialRuleset.sweepSchedule as any) || 'off');
      setDescription(initialRuleset.description || '');
      setStatus((initialRuleset.status as any) || 'ACTIVE');
      setPriority(initialRuleset.priority ?? 100);
      setStopOnFirstError(Boolean(initialRuleset.stopOnFirstError));
      setEffectiveFrom(initialRuleset.effectiveFrom ? String(initialRuleset.effectiveFrom).slice(0, 10) : '');
      setEffectiveTo(initialRuleset.effectiveTo ? String(initialRuleset.effectiveTo).slice(0, 10) : '');
      setAssociatedModuleId(
        initialRuleset.moduleId ||
          builderContext.parentModuleId ||
          (builderContext.hostType === 'module' ? builderContext.hostId || '' : '')
      );
      setLocalRules((initialRuleset.rules as ValidationRule[]) || []);
      setVersions(initialRuleset.versions || []);
      setCurrentVersion(initialRuleset.version || 1);
    }
    markDirty(false);
  }, [initialRuleset?.id, builderContext.parentModuleId, builderContext.hostId, builderContext.hostType]);

  // Fetch Global Lists & Tenant Roles on mount
  useEffect(() => {
    if (!tenant?.id || draftMode) return;
    const headers: Record<string, string> = {
      'x-tenant-id': tenant.id,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    fetch(`${API_BASE_URL}/api/global-lists`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((lists) => {
        if (!Array.isArray(lists)) return;
        const dataMap: Record<string, any[]> = {};
        const names: string[] = [];
        lists.forEach((l: any) => {
          const items = Array.isArray(l.items) ? l.items : [];
          if (l.name) {
            dataMap[l.name] = items;
            names.push(l.name);
          }
          if (l.slug) dataMap[l.slug] = items;
        });
        setGlobalListData(dataMap);
        setGlobalListNames(names);
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/api/permissions/groups`, { headers })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((groups) => {
        if (!Array.isArray(groups)) return;
        setAvailableRoles(
          groups.map((g: any) => ({ id: g.id || g.name, name: g.name || g.id })).filter((g) => g.name)
        );
      })
      .catch(() => {});
  }, [tenant?.id, token, draftMode]);

  // Fetch rule analytics when editing a persisted rule
  useEffect(() => {
    if (!isPersisted || !tenant?.id || !initialRuleset?.id) {
      setAnalytics(null);
      return;
    }
    fetch(`${API_BASE_URL}/api/validations/${initialRuleset.id}/analytics`, {
      headers: {
        'x-tenant-id': tenant.id,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve(null)))
      .then((data) => setAnalytics(data))
      .catch(() => setAnalytics(null));
  }, [isPersisted, tenant?.id, token, initialRuleset?.id]);

  // Listen for unified AI Copilot rule-apply events (visual rule, decision table, or generated test cases)
  useEffect(() => {
    const handleAiApply = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail;
      if (!detail || typeof detail !== 'object') return;
      if (detail.name) setName(String(detail.name));
      if (detail.slug !== undefined) setSlug(String(detail.slug || ''));
      if (detail.ruleType && ['VALIDATION', 'FUNCTION', 'SCORING'].includes(String(detail.ruleType).toUpperCase())) {
        setRuleType(String(detail.ruleType).toUpperCase() as 'VALIDATION' | 'FUNCTION' | 'SCORING');
      }
      if (detail.sweepSchedule && ['off', 'daily', 'weekly', 'monthly'].includes(String(detail.sweepSchedule).toLowerCase())) {
        setSweepSchedule(String(detail.sweepSchedule).toLowerCase() as 'off' | 'daily' | 'weekly' | 'monthly');
      }
      if (detail.description !== undefined) setDescription(String(detail.description));
      if (detail.rule && typeof detail.rule === 'object') {
        handleSetValidationRules((prev) => {
          if (prev.length === 0) return [detail.rule];
          return [{ ...prev[0], ...detail.rule, id: prev[0].id || detail.rule.id }, ...prev.slice(1)];
        });
        toast.success('Applied AI-generated rule configuration');
      } else if (Array.isArray(detail.testCases) && detail.testCases.length > 0) {
        handleSetValidationRules((prev) => {
          if (prev.length === 0) return prev;
          const existing = prev[0].testCases || [];
          return [{ ...prev[0], testCases: [...existing, ...detail.testCases] }, ...prev.slice(1)];
        });
        toast.success(`Added ${detail.testCases.length} AI-generated test cases`);
      }
    };
    window.addEventListener('aurora:rules-studio:apply-draft', handleAiApply);
    return () => window.removeEventListener('aurora:rules-studio:apply-draft', handleAiApply);
  }, []);

  const handleScanExistingRecords = async () => {
    if (!tenant?.id || !associatedModuleId) {
      toast.error('Select a target module first to scan existing records.');
      return null;
    }
    try {
      const targetId = isPersisted && initialRuleset?.id ? initialRuleset.id : 'draft';
      const res = await fetch(`${API_BASE_URL}/api/validations/${targetId}/scan-records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          moduleId: associatedModuleId,
          rules: activeRules,
          limit: 500,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err?.error || 'Unable to scan existing records.');
        return null;
      }
      const result = await res.json();
      toast.success(`Scanned ${result.totalScanned} records (${result.failedCount} failed)`);
      return result;
    } catch {
      toast.error('Unable to scan existing records.');
      return null;
    }
  };

  const handleRunSweep = async () => {
    if (!tenant?.id || !isPersisted || !initialRuleset?.id) {
      toast.error('Save this rule first before running a compliance sweep.');
      return null;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${initialRuleset.id}/sweep`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ limit: 500 }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err?.error || 'Unable to run compliance sweep.');
        return null;
      }
      const result = await res.json();
      toast.success(`Compliance sweep complete: ${result.failedCount} of ${result.totalScanned} records flagged`);
      return result;
    } catch {
      toast.error('Unable to run compliance sweep.');
      return null;
    }
  };

  // Fetch real sample records when a Custom Module is selected (for Sandbox simulation)
  useEffect(() => {
    if (!tenant?.id || !associatedModuleId || draftMode) {
      setSampleRecords([]);
      return;
    }
    const isCustomModule = (modules || []).some((m) => m.id === associatedModuleId);
    if (!isCustomModule) {
      setSampleRecords([]);
      return;
    }

    setLoadingSamples(true);
    fetch(`${API_BASE_URL}/api/data/records?moduleId=${encodeURIComponent(associatedModuleId)}&limit=10`, {
      headers: {
        'x-tenant-id': tenant.id,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r): Promise<any> => (r.ok ? r.json() : Promise.resolve([])))
      .then((rows) => {
        const rawList = Array.isArray(rows) ? rows : Array.isArray(rows?.records) ? rows.records : [];
        const list = rawList.filter((rec: any) => !rec.moduleId || rec.moduleId === associatedModuleId);
        setSampleRecords(
          list.slice(0, 15).map((rec: any, idx: number) => {
            const d = rec.data && typeof rec.data === 'object' ? rec.data : rec;
            const key = rec._record_key || d._record_key;
            const summary = d.name || d.subject || d.type || (d.title && d.title.length > 4 ? d.title : '');
            const label =
              key && summary && String(summary) !== String(key)
                ? `${key} — ${summary}`
                : key || summary || rec.id?.slice(0, 8) || `Record ${idx + 1}`;
            return {
              id: rec.id || `rec_${idx}`,
              label: String(label),
              data: {
                ...d,
                status: rec.status ?? d.status ?? '',
                assigneeId: d.assigneeId ?? d.assignee ?? '',
                priority: d.priority ?? '',
                dueDate: d.dueDate ?? '',
                slaDeadline: rec.slaDeadline ? String(rec.slaDeadline).slice(0, 10) : d.slaDeadline ?? '',
                slaStatus: rec.slaStatus ?? d.slaStatus ?? 'MET',
                _record_key: d._record_key || rec.id,
                createdAt: rec.createdAt ? String(rec.createdAt).slice(0, 10) : '',
                updatedAt: rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : '',
                createdBy: rec.createdByMemberId ?? d.createdBy ?? '',
              },
            };
          })
        );
      })
      .catch(() => setSampleRecords([]))
      .finally(() => setLoadingSamples(false));
  }, [tenant?.id, token, associatedModuleId, modules, draftMode]);

  const activeRules = validationRules !== undefined ? validationRules : localRules;

  const handleSetValidationRules: React.Dispatch<React.SetStateAction<any[]>> = (updater) => {
    markDirty(true);
    if (setValidationRules) {
      setValidationRules(updater);
    } else {
      setLocalRules(updater);
    }
  };

  // Resolve real fields: explicit props -> Custom Module -> Platform Core Module -> Global System Fields
  // Always include Aurora's built-in system metadata fields (Workflow Status, Assignee, Date Created, etc.)
  const effectiveFields = useMemo(() => {
    const workflowStages = associatedModuleId
      ? extractWorkflowStatusesFromModules(modules || [], [associatedModuleId]).map((s) => s.label)
      : [];

    if (fields && fields.length > 0) {
      return mergeWithSystemMetadataFields(fields, workflowStages);
    }
    if (associatedModuleId) {
      const mod = (modules || []).find((m) => m.id === associatedModuleId);
      if (mod?.layout && Array.isArray(mod.layout)) {
        const flat: any[] = [];
        const walk = (items: any[]) => {
          items.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            if (Array.isArray(item.children)) walk(item.children);
            if (Array.isArray(item.fields)) walk(item.fields);
            if (Array.isArray(item.tabs)) {
              item.tabs.forEach((t: any) => {
                if (Array.isArray(t?.children)) walk(t.children);
                if (Array.isArray(t?.fields)) walk(t.fields);
              });
            }
            if (item.id && !isNonDataLayoutField(item)) {
              flat.push(item);
            }
          });
        };
        walk(mod.layout);
        if (flat.length > 0) return mergeWithSystemMetadataFields(flat, workflowStages);
      }
      if (PLATFORM_MODULE_SCHEMAS[associatedModuleId]) {
        return mergeWithSystemMetadataFields(PLATFORM_MODULE_SCHEMAS[associatedModuleId], workflowStages);
      }
    }
    return GLOBAL_SYSTEM_FIELDS;
  }, [fields, associatedModuleId, modules]);

  const handleOpenDependencies = async () => {
    setIsDepsOpen(true);
    if (!isPersisted || !tenant?.id || !initialRuleset?.id) {
      setDependencies([]);
      return;
    }
    setLoadingDeps(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${initialRuleset.id}/dependencies`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setDependencies(Array.isArray(data?.dependencies) ? data.dependencies : []);
      }
    } catch {
      setDependencies([]);
    } finally {
      setLoadingDeps(false);
    }
  };

  const handleOpenHistory = async () => {
    setIsHistoryOpen(true);
    if (!isPersisted || !tenant?.id || !initialRuleset?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${initialRuleset.id}/versions`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentVersion(data.currentVersion || 1);
        setVersions(Array.isArray(data.versions) ? data.versions : []);
      }
    } catch {
      // ignore
    }
  };

  const handleRollback = async (versionNum: number) => {
    if (!isPersisted || !tenant?.id || !initialRuleset?.id) return;
    setRollingBack(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/validations/${initialRuleset.id}/rollback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ version: versionNum }),
      });
      if (!res.ok) {
        toast.error('Unable to restore this version.');
        return;
      }
      const restored = await res.json();
      setName(restored.name || name);
      setDescription(restored.description || '');
      setStatus(restored.status || 'ACTIVE');
      setPriority(restored.priority ?? 100);
      setStopOnFirstError(Boolean(restored.stopOnFirstError));
      setLocalRules(Array.isArray(restored.rules) ? restored.rules : []);
      setCurrentVersion(restored.version || currentVersion + 1);
      setVersions(Array.isArray(restored.versions) ? restored.versions : []);
      invalidateValidationRulesetsCache(tenant.id);
      setIsHistoryOpen(false);
      markDirty(false);
      toast.success(`Restored version ${versionNum}`);
    } catch {
      toast.error('Unable to restore this version.');
    } finally {
      setRollingBack(false);
    }
  };

  const detailsGuard = useArtifactDetailsGuard('Rule', name);

  const handleSaveRuleset = async (override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed('saving', (vals) => {
        void handleSaveRuleset(vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = (override?.description ?? description).trim();
    if (!effectiveName) {
      toast.error('Please enter a name for this rule.');
      return;
    }

    // Sync top-level rule name & governance fields into the rule object(s)
    const syncedRules = (activeRules || []).map((r: ValidationRule, idx: number) => ({
      ...r,
      name: activeRules.length === 1 ? effectiveName : r.name || effectiveName,
      status,
      isActive: status === 'ACTIVE',
      priority,
      stopOnFirstError,
      effectiveFrom: effectiveFrom || null,
      effectiveTo: effectiveTo || null,
      errorMessage:
        r.errorMessage?.trim() ||
        (idx === 0 ? `Record did not meet rule "${effectiveName}".` : `Rule "${r.name || effectiveName}" failed.`),
    }));

    // Validate formula syntax before saving
    for (const r of syncedRules) {
      if (r.mode !== 'decision_table' && r.expression) {
        const diag = validateExpressionSyntax(r.expression, effectiveFields);
        if (!diag.valid) {
          toast.error(`Formula error: ${diag.errors[0]}`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const effectiveModuleId =
        associatedModuleId ||
        builderContext.parentModuleId ||
        (builderContext.hostType === 'module' ? builderContext.hostId : undefined) ||
        undefined;

      const autoSlug =
        ruleType === 'FUNCTION'
          ? (slug.trim() || effectiveName.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''))
          : slug.trim() || null;

      const payload = {
        id: initialRuleset?.id || `val_${Date.now()}`,
        name: effectiveName,
        slug: autoSlug,
        ruleType,
        sweepSchedule: ruleType === 'FUNCTION' ? 'off' : sweepSchedule,
        description: effectiveDescription,
        scope: ruleType === 'FUNCTION' ? 'GLOBAL' : (effectiveModuleId ? 'MODULE' : 'GLOBAL'),
        moduleId: ruleType === 'FUNCTION' ? null : (effectiveModuleId || null),
        status,
        priority,
        stopOnFirstError,
        effectiveFrom: effectiveFrom || null,
        effectiveTo: effectiveTo || null,
        rules: syncedRules,
      };

      if (draftMode) {
        markDirty(false);
        onSave?.(payload);
        builderContext.onSaveSuccess?.(payload.id, payload);
        return;
      }

      const res = await fetch(
        `${API_BASE_URL}/api/validations${isPersisted ? `/${initialRuleset!.id}` : ''}`,
        {
          method: isPersisted ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) {
        const saved = await res.json();
        invalidateValidationRulesetsCache(tenant?.id);
        markDirty(false);
        builderContext.onSaveSuccess?.(saved.id, saved);
      } else {
        const errBody = await res.json().catch(() => ({}));
        toast.error(errBody?.error || 'Unable to save rule. Please check your permissions and try again.');
      }
    } catch {
      toast.error('Unable to save rule due to a network error.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = handleSaveRuleset;
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
    };
  });

  // Unified AI Context Payload
  const aiEntityContext: StudioAIContextPayload = useMemo(
    () => ({
      domain: 'validation_rule',
      id: initialRuleset?.id || 'new_rule',
      title: name || 'Untitled Rule',
      status,
      keyAttributes: {
        ruleType,
        slug: slug || null,
        sweepSchedule,
        scope: ruleType === 'FUNCTION' ? 'GLOBAL' : (associatedModuleId ? 'MODULE' : 'GLOBAL'),
        moduleId: ruleType === 'FUNCTION' ? null : (associatedModuleId || null),
        description,
        priority,
        fields: effectiveFields.map((f) => ({ id: f.id, name: f.name, label: f.label, type: f.type })),
        globalLists: globalListNames,
        currentRule: activeRules[0] || null,
        supportedRuleTypes: ['VALIDATION', 'FUNCTION', 'SCORING'],
        supportedModes: ['visual', 'decision_table', 'expression'],
        supportedTriggers: ['always', 'create', 'update', 'status_change', 'delete', 'on_demand'],
        supportedSweepSchedules: ['off', 'daily', 'weekly', 'monthly'],
        supportedOutcomeActions: [
          'set_field_values',
          'require_approval',
          'route_to_queue',
          'flag_compliance_audit',
          'notify_users',
          'trigger_automation',
          'invoke_agent',
        ],
        supportedFunctions: [
          'IF', 'AND', 'OR', 'NOT', 'IS_NULL', 'RULE', 'RULE_OUTPUT',
          'IS_UNIQUE', 'EXISTS_IN_MODULE', 'PARENT_FIELD', 'IN_GLOBAL_LIST', 'VLOOKUP',
          'CLAMP', 'BETWEEN', 'MARGIN', 'MARKUP', 'TAX', 'EX_TAX', 'PMT', 'TIERED_RATE',
          'TODAY', 'NOW', 'TIMESPAN', 'ADD_DAYS', 'BUSINESS_DAYS_BETWEEN', 'IS_WEEKEND',
          'DAY_OF_WEEK', 'AGE_YEARS', 'IS_EXPIRED', 'DAYS_UNTIL', 'DAYS_SINCE', 'FISCAL_QUARTER',
          'IS_EMAIL', 'IS_URL', 'IS_PHONE', 'IS_NUMERIC', 'IS_ALPHA', 'IS_VALID_ABN', 'IS_VALID_LUHN', 'MASK',
          'REGEX_MATCH', 'CONTAINS_CI', 'CONTAINS_ANY', 'IN_LIST', 'SPLIT', 'LEN',
          'SUM', 'AVG', 'MEDIAN', 'ROUND', 'WEIGHTED_SUM', 'COALESCE_ZERO',
          'SUM_WHERE', 'COUNT_WHERE', 'ANY_MATCH', 'ALL_MATCH',
        ],
        applyEventName: 'aurora:rules-studio:apply-draft',
      },
    }),
    [initialRuleset?.id, name, status, ruleType, slug, sweepSchedule, associatedModuleId, description, priority, effectiveFields, globalListNames, activeRules]
  );

  const lifecycle = useStudioLifecycle({
    studioType: 'rule',
    artifactId: isPersisted ? initialRuleset?.id || null : null,
    artifactName: name || 'Untitled Rule',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      slug,
      description,
      ruleType,
      status,
      priority,
      stopOnFirstError,
      sweepSchedule,
      rules: localRules,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (Array.isArray(snap.rules)) setLocalRules(snap.rules);
    },
    onPersistDraft: async () => {
      await handleSaveRuleset();
    },
  });

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col overflow-hidden">
      {/* Single Unified 48px Studio Top Bar (Module Studio Exemplar) */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Rules Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIcon={draftMode ? undefined : ShieldCheck}
        onBack={onBack}
        backLabel={backLabel}
        onClose={draftMode ? undefined : (onClose || onBack)}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Rule',
          name,
          description,
          placeholder: 'Untitled Rule',
          promptOnLaunch: !isPersisted && !draftMode,
          onCancelCreate: onClose || onBack,
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
            markDirty(true);
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        leftExtra={
          <div className="flex items-center gap-1.5">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED');
                markDirty(true);
              }}
              className={cn(
                'h-6 px-2 rounded-full text-[11px] font-semibold border focus:outline-none cursor-pointer',
                status === 'ACTIVE'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                  : status === 'PAUSED'
                    ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/30'
                    : status === 'DRAFT'
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700'
              )}
              title="Rule lifecycle status"
            >
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <select
              value={ruleType}
              onChange={(e) => {
                const nextType = e.target.value as 'VALIDATION' | 'FUNCTION' | 'SCORING';
                setRuleType(nextType);
                if (nextType === 'FUNCTION' && !slug) {
                  setSlug(
                    name
                      .trim()
                      .toLowerCase()
                      .replace(/[^a-z0-9_]+/g, '_')
                      .replace(/^_+|_+$/g, '') || 'custom_function'
                  );
                }
                markDirty(true);
              }}
              className={cn(
                'h-6 px-2 rounded-full text-[11px] font-semibold border focus:outline-none cursor-pointer',
                ruleType === 'FUNCTION'
                  ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30'
                  : ruleType === 'SCORING'
                    ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
              )}
              title="Rule archetype: Validation Policy, Reusable Callable Function (UDF), or Scoring Rule"
            >
              <option value="VALIDATION">Validation</option>
              <option value="FUNCTION">Function (UDF)</option>
              <option value="SCORING">Scoring</option>
            </select>
          </div>
        }
        right={
          <div className="flex items-center gap-1.5">
            {(builderContext.mode === 'global' || draftMode) && ruleType !== 'FUNCTION' && (
              <select
                value={associatedModuleId}
                onChange={(e) => {
                  setAssociatedModuleId(e.target.value);
                  markDirty(true);
                }}
                className="h-8 px-2.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 max-w-[190px]"
                title="Apply globally or to a specific module"
              >
                <option value="">Global (All Modules)</option>
                <optgroup label="Custom Modules">
                  {(modules || [])
                    .filter((m) => (m as any).type !== 'PAGE')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Platform Modules">
                  {PLATFORM_MODULES.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}

            {isPersisted && (
              <>
                <button
                  type="button"
                  onClick={handleOpenDependencies}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Inspect where this rule is used"
                >
                  <Layers size={13} />
                  <span className="hidden lg:inline">Where Used</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsActivityOpen(true)}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="View rule activity & violation analytics"
                >
                  <BarChart3 size={13} />
                  <span className="hidden lg:inline">Activity</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenHistory}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="View version history and restore"
                >
                  <History size={13} />
                  <span className="hidden xl:inline">v{currentVersion}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsAiOpen((prev) => !prev)}
              className={cn(
                'h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                isAiOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-600 dark:text-indigo-400'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
              title="Open Aurora AI Assistant"
            >
              <Sparkles size={13} />
              <span className="hidden sm:inline">AI</span>
            </button>
          </div>
        }
        onSave={builderContext.mode === 'global' || draftMode ? () => handleSaveRuleset() : undefined}
        isSaving={saving}
      />

      {/* Main Workspace + Unified StudioAICopilotDrawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <div className="flex-1 min-w-0 overflow-hidden">
          <ValidationsTab
            fields={effectiveFields}
            validationRules={activeRules}
            setValidationRules={handleSetValidationRules}
            selectedRuleId={selectedRuleId}
            scopeLabel={
              associatedModuleId
                ? (modules || []).find((m) => m.id === associatedModuleId)?.name ||
                  PLATFORM_MODULES.find((pm) => pm.id === associatedModuleId)?.name ||
                  'Module'
                : 'Global (All Modules)'
            }
            globalListData={globalListData}
            globalListNames={globalListNames}
            availableRoles={availableRoles}
            sampleRecords={sampleRecords}
            loadingSampleRecords={loadingSamples}
            onScanExistingRecords={associatedModuleId && !draftMode && ruleType !== 'FUNCTION' ? handleScanExistingRecords : undefined}
            onRunSweep={associatedModuleId && isPersisted && !draftMode && ruleType !== 'FUNCTION' ? handleRunSweep : undefined}
            analytics={analytics}
            ruleMeta={{
              description,
              status,
              ruleType,
              slug,
              sweepSchedule,
              priority,
              stopOnFirstError,
              effectiveFrom,
              effectiveTo,
            }}
            onRuleMetaChange={(patch) => {
              if (patch.description !== undefined) setDescription(patch.description);
              if (patch.status !== undefined) setStatus(patch.status);
              if (patch.ruleType !== undefined) setRuleType(patch.ruleType);
              if (patch.slug !== undefined) setSlug(patch.slug);
              if (patch.sweepSchedule !== undefined) setSweepSchedule(patch.sweepSchedule);
              if (patch.priority !== undefined) setPriority(patch.priority);
              if (patch.stopOnFirstError !== undefined) setStopOnFirstError(patch.stopOnFirstError);
              if (patch.effectiveFrom !== undefined) setEffectiveFrom(patch.effectiveFrom);
              if (patch.effectiveTo !== undefined) setEffectiveTo(patch.effectiveTo);
              markDirty(true);
            }}
          />
        </div>

        <StudioAICopilotDrawer
          isOpen={isAiOpen}
          onClose={() => setIsAiOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {/* Where Used Dependency Drawer */}
      <DependencyDrawer
        isOpen={isDepsOpen}
        onClose={() => setIsDepsOpen(false)}
        entityName={name}
        entityType="Rule"
        dependencies={loadingDeps ? [] : dependencies}
      />

      {/* Version History & Rollback Modal */}
      <AuroraModal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} className="max-w-lg max-h-[82vh]">
        <AuroraModalHeader
          title="Version History"
          subtitle={`Previous saved versions of ${name}`}
          badge={`Current v${currentVersion}`}
          icon={<History size={18} />}
          tone="indigo"
          onClose={() => setIsHistoryOpen(false)}
        />
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-2.5 custom-scrollbar">
          {versions.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
              <Clock size={20} className="mx-auto text-zinc-400 mb-2" />
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No previous versions yet</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Each time you save changes, a restore point is created automatically.
              </p>
            </div>
          ) : (
            versions.map((v) => {
              const snap = v.snapshot;
              const snapRule = Array.isArray(snap?.rules) ? snap.rules[0] : null;
              const curRule = activeRules[0] || null;
              const diffs: string[] = [];
              if (snap?.name && snap.name !== name) diffs.push(`Name: "${snap.name}" → "${name}"`);
              if (snap?.status && snap.status !== status) diffs.push(`Status: ${snap.status} → ${status}`);
              if (typeof snap?.priority === 'number' && snap.priority !== priority) {
                diffs.push(`Order: ${snap.priority} → ${priority}`);
              }
              if (snapRule?.mode !== curRule?.mode) {
                diffs.push(`Mode: ${snapRule?.mode || 'visual'} → ${curRule?.mode || 'visual'}`);
              }
              if (snapRule?.expression !== curRule?.expression) {
                diffs.push('Condition / formula changed');
              }
              if (snapRule?.errorMessage !== curRule?.errorMessage) {
                diffs.push('User message changed');
              }
              const snapRows = snapRule?.decisionTable?.rows?.length || 0;
              const curRows = curRule?.decisionTable?.rows?.length || 0;
              if (snapRows !== curRows) {
                diffs.push(`Decision rows: ${snapRows} → ${curRows}`);
              }

              return (
                <div
                  key={`${v.version}_${v.savedAt}`}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold">
                          v{v.version}
                        </span>
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {v.summary || `Version ${v.version}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {new Date(v.savedAt).toLocaleString()} {v.savedBy ? `· ${v.savedBy}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={rollingBack}
                      onClick={() => handleRollback(v.version)}
                      className="h-8 px-3 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-500 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <RotateCcw size={12} />
                      <span>Restore</span>
                    </button>
                  </div>

                  {diffs.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-zinc-200/70 dark:border-zinc-800">
                      {diffs.map((d, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-400"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        <AuroraModalFooter>
          <button type="button" onClick={() => setIsHistoryOpen(false)} className={AURORA_MODAL_CANCEL_BTN}>
            Close
          </button>
        </AuroraModalFooter>
      </AuroraModal>

      {/* Rule Activity & Analytics Modal (moved out of right sidebar) */}
      <AuroraModal isOpen={isActivityOpen} onClose={() => setIsActivityOpen(false)} className="max-w-lg max-h-[82vh]">
        <AuroraModalHeader
          title="Rule Activity & Analytics"
          subtitle={`Evaluation telemetry for ${name}`}
          icon={<BarChart3 size={18} />}
          tone="indigo"
          onClose={() => setIsActivityOpen(false)}
        />
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {!analytics ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
              <BarChart3 size={20} className="mx-auto text-zinc-400 mb-2" />
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No activity recorded yet</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Activate this rule to start tracking evaluations, pass rate, and blocks.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <p className="text-[11px] text-zinc-500">Evaluated</p>
                  <p className="text-base font-semibold mt-0.5">{analytics.totalEvaluations}</p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <p className="text-[11px] text-zinc-500">Pass Rate</p>
                  <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {analytics.passRate}%
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <p className="text-[11px] text-zinc-500">Blocked</p>
                  <p className="text-base font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                    {analytics.totalBlocks}
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Recent Violations</p>
                {analytics.recentViolations?.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-4 text-center">No recent violations logged.</p>
                ) : (
                  (analytics.recentViolations || []).slice(0, 15).map((v: any, i: number) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{v.recordLabel}</span>
                        <span className="text-[11px] text-zinc-400">{new Date(v.at).toLocaleString()}</span>
                      </div>
                      <p className="text-rose-600 dark:text-rose-400 mt-0.5">{v.message}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
        <AuroraModalFooter>
          <button type="button" onClick={() => setIsActivityOpen(false)} className={AURORA_MODAL_CANCEL_BTN}>
            Close
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </div>
  );
};
