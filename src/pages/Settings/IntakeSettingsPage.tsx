import { useState, useEffect } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { API_BASE_URL } from '../../config';
import { cn } from '../../lib/utils';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Info,
  ShieldAlert,
  GitFork,
  Play,
  Clock,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  SlidersHorizontal,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  SettingsSubNavLayout,
  SettingsSubNavItem,
} from '../../components/Settings/SettingsSubNavLayout';
import { RoutingSandboxModal } from '../../components/Triage/RoutingSandboxModal';
import { PageLoader } from '../../components/UI/PageLoader';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_DANGER_BTN,
} from '../../components/UI/AuroraModal';
import {
  CONFIGURE_TABLE_WRAP,
  CONFIGURE_THEAD,
} from '../../components/Settings/ConfigurePrimitives';

interface VisualCondition {
  fieldId: string;
  operator:
    | 'equals'
    | 'contains'
    | 'starts_with'
    | 'ends_with'
    | 'is_empty'
    | 'is_not_empty';
  value: string;
}

interface VisualMapping {
  type: 'source' | 'custom' | 'ignore';
  value: string;
}
type VisualMappings = Record<string, VisualMapping>;

const compileConditions = (list: VisualCondition[]): string => {
  if (list.length === 0) return '';

  const parts = list.map((cond) => {
    const { fieldId, operator, value } = cond;
    if (!fieldId) return 'true';

    const escapedValue = (value || '').replace(/"/g, '\\"');

    switch (operator) {
      case 'equals':
        return `String(record['${fieldId}'] || '') === "${escapedValue}"`;
      case 'contains':
        return `String(record['${fieldId}'] || '').toLowerCase().includes("${escapedValue}".toLowerCase())`;
      case 'starts_with':
        return `String(record['${fieldId}'] || '').toLowerCase().startsWith("${escapedValue}".toLowerCase())`;
      case 'ends_with':
        return `String(record['${fieldId}'] || '').toLowerCase().endsWith("${escapedValue}".toLowerCase())`;
      case 'is_empty':
        return `(!record['${fieldId}'] || String(record['${fieldId}']).trim() === '')`;
      case 'is_not_empty':
        return `(record['${fieldId}'] && String(record['${fieldId}']).trim() !== '')`;
      default:
        return 'true';
    }
  });

  return parts.filter((p) => p !== 'true').join(' && ') || '';
};

const parseConditions = (condStr: string): VisualCondition[] => {
  if (!condStr || condStr.trim() === '') return [];

  const parts = condStr.split(' && ');
  const list: VisualCondition[] = [];

  for (const part of parts) {
    const trimmed = part.trim();

    const equalsMatch = trimmed.match(
      /^String\(record\['([^']+)'\]\s*\|\|\s*''\)\s*===\s*"([^"]*)"$/
    );
    if (equalsMatch) {
      list.push({
        fieldId: equalsMatch[1],
        operator: 'equals',
        value: equalsMatch[2],
      });
      continue;
    }

    const containsMatch = trimmed.match(
      /^String\(record\['([^']+)'\]\s*\|\|\s*''\)\.toLowerCase\(\)\.includes\("([^"]*)"\.toLowerCase\(\)\)$/
    );
    if (containsMatch) {
      list.push({
        fieldId: containsMatch[1],
        operator: 'contains',
        value: containsMatch[2],
      });
      continue;
    }

    const startsMatch = trimmed.match(
      /^String\(record\['([^']+)'\]\s*\|\|\s*''\)\.toLowerCase\(\)\.startsWith\("([^"]*)"\.toLowerCase\(\)\)$/
    );
    if (startsMatch) {
      list.push({
        fieldId: startsMatch[1],
        operator: 'starts_with',
        value: startsMatch[2],
      });
      continue;
    }

    const endsMatch = trimmed.match(
      /^String\(record\['([^']+)'\]\s*\|\|\s*''\)\.toLowerCase\(\)\.endsWith\("([^"]*)"\.toLowerCase\(\)\)$/
    );
    if (endsMatch) {
      list.push({
        fieldId: endsMatch[1],
        operator: 'ends_with',
        value: endsMatch[2],
      });
      continue;
    }

    const emptyMatch = trimmed.match(
      /^\(!record\['([^']+)'\]\s*\|\|\s*String\(record\['[^']+'\]\)\.trim\(\)\s*===\s*''\)$/
    );
    if (emptyMatch) {
      list.push({ fieldId: emptyMatch[1], operator: 'is_empty', value: '' });
      continue;
    }

    const notEmptyMatch = trimmed.match(
      /^\(record\['([^']+)'\]\s*&&\s*String\(record\['[^']+'\]\)\.trim\(\)\s*!==\s*''\)$/
    );
    if (notEmptyMatch) {
      list.push({
        fieldId: notEmptyMatch[1],
        operator: 'is_not_empty',
        value: '',
      });
      continue;
    }

    const legacyIncludes = trimmed.match(
      /^([a-zA-Z0-9_-]+)\.includes\("([^"]*)"\)$/
    );
    if (legacyIncludes) {
      list.push({
        fieldId: legacyIncludes[1],
        operator: 'contains',
        value: legacyIncludes[2],
      });
      continue;
    }

    const legacyEquals = trimmed.match(/^([a-zA-Z0-9_-]+)\s*===\s*"([^"]*)"$/);
    if (legacyEquals) {
      list.push({
        fieldId: legacyEquals[1],
        operator: 'equals',
        value: legacyEquals[2],
      });
      continue;
    }

    list.push({ fieldId: 'email', operator: 'contains', value: trimmed });
  }

  return list;
};

const serializeMappings = (
  mappings: VisualMappings
): Record<string, string> => {
  const result: Record<string, string> = {};

  Object.entries(mappings).forEach(([targetId, config]) => {
    if (config.type === 'ignore') return;
    if (config.type === 'source') {
      result[targetId] = `{{ trigger.record.${config.value} }}`;
    } else {
      result[targetId] = config.value || '';
    }
  });

  return result;
};

const parseMappings = (rawMap: Record<string, string>): VisualMappings => {
  const result: VisualMappings = {};

  Object.entries(rawMap || {}).forEach(([targetId, rawValue]) => {
    if (!rawValue) {
      result[targetId] = { type: 'ignore', value: '' };
      return;
    }

    const match = String(rawValue).match(
      /^\{\{\s*trigger\.record\.([a-zA-Z0-9_-]+)\s*\}\}$/
    );
    if (match) {
      result[targetId] = { type: 'source', value: match[1] };
    } else {
      result[targetId] = { type: 'custom', value: String(rawValue) };
    }
  });

  return result;
};

const INPUT_CLASS =
  'w-full h-9 bg-zinc-50/80 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all';

const SELECT_CLASS =
  'w-full h-9 bg-zinc-50/80 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all cursor-pointer';

export const IntakeSettingsPage = () => {
  const { tenant, modules, modulesLoading, refreshModules } = usePlatform();
  const { session } = useAuth();
  const token =
    (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
  const [activeTab, setActiveTab] = useState<'routing' | 'security'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'security' ? 'security' : 'routing';
  });

  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [sandboxMode, setSandboxMode] = useState<'global' | 'rule'>('global');
  const [sandboxRules, setSandboxRules] = useState<any[]>([]);
  const [sandboxRuleName, setSandboxRuleName] = useState('');
  const [sandboxSourceFields, setSandboxSourceFields] = useState<any[]>([]);

  const [quarantineRecords, setQuarantineRecords] = useState<any[]>([]);
  const [quarantineLoading, setQuarantineLoading] = useState(false);
  const [inspectedRecord, setInspectedRecord] = useState<any>(null);
  const [triageModule, setTriageModule] = useState<any>(null);
  const [triageRules, setTriageRules] = useState<any[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);

  // Rule editor form state
  const [ruleName, setRuleName] = useState('');
  const [targetModuleId, setTargetModuleId] = useState('');
  const [archiveSource, setArchiveSource] = useState(true);
  const [triggerMode, setTriggerMode] = useState<
    'IMMEDIATE' | 'GLOBAL_SCHEDULE' | 'CUSTOM_SCHEDULE'
  >('GLOBAL_SCHEDULE');
  const [customScheduleType, setCustomScheduleType] = useState<
    'INTERVAL' | 'DAILY' | 'WEEKLY'
  >('INTERVAL');
  const [customIntervalValue, setCustomIntervalValue] = useState<number>(15);
  const [customIntervalUnit, setCustomIntervalUnit] = useState<
    'minutes' | 'hours'
  >('minutes');
  const [customTime, setCustomTime] = useState<string>('09:00');
  const [customDays, setCustomDays] = useState<string[]>([
    '1',
    '2',
    '3',
    '4',
    '5',
  ]);
  const [sourceModuleId, setSourceModuleId] = useState('public_form');
  const [conditionsList, setConditionsList] = useState<VisualCondition[]>([]);
  const [fieldMappings, setFieldMappings] = useState<VisualMappings>({});

  const activeQuarantineCount = quarantineRecords.filter(
    (r) => r.status === 'QUARANTINED'
  ).length;

  const subNavItems: SettingsSubNavItem[] = [
    {
      id: 'routing',
      label: 'Routing & Channels',
      icon: GitFork,
      description: 'Rule-based distribution',
      badge: triageRules.length > 0 ? triageRules.length : undefined,
    },
    {
      id: 'security',
      label: 'Security & Quarantine',
      icon: ShieldCheck,
      description: 'Threat rules & sanitization',
      badge: activeQuarantineCount > 0 ? activeQuarantineCount : undefined,
    },
  ];

  const handleOpenRuleSandbox = () => {
    const compiledCondition = compileConditions(conditionsList);
    const serializedMapping = serializeMappings(fieldMappings);

    let triggers = [];
    if (triggerMode === 'IMMEDIATE') {
      triggers = [
        { type: 'FORM_SUBMITTED', formId: sourceModuleId || 'public_form' },
      ];
    } else if (triggerMode === 'GLOBAL_SCHEDULE') {
      triggers = [
        {
          type: 'CRON',
          cronExpression: 'GLOBAL',
          moduleId: triageModule.id,
          formId: sourceModuleId || 'public_form',
        },
      ];
    } else {
      const compiledCron = compileCustomCron();
      triggers = [
        {
          type: 'CRON',
          cronExpression: compiledCron,
          moduleId: triageModule.id,
          formId: sourceModuleId || 'public_form',
        },
      ];
    }

    const tempRule = {
      id: selectedRuleId === 'new' ? 'temp-rule' : selectedRuleId,
      name: ruleName || 'Draft Rule',
      moduleId: triageModule.id,
      isActive: true,
      status: 'DRAFT',
      conditions: compiledCondition || null,
      triggers,
      actions: [
        {
          type: 'ROUTE_TO_MODULE',
          config: {
            targetModuleId,
            fieldMapping: serializedMapping,
            archiveSource,
          },
        },
      ],
    };

    setSandboxMode('rule');
    setSandboxRules([tempRule]);
    setSandboxRuleName(ruleName || 'Draft Rule');
    setSandboxSourceFields(getSourceFieldsList());
    setIsSandboxOpen(true);
  };

  const compileCustomCron = () => {
    if (customScheduleType === 'INTERVAL') {
      if (customIntervalUnit === 'minutes') {
        return `*/${customIntervalValue} * * * *`;
      } else {
        return `0 */${customIntervalValue} * * *`;
      }
    } else if (customScheduleType === 'DAILY') {
      const [hour, minute] = customTime.split(':');
      return `${minute || '0'} ${hour || '9'} * * *`;
    } else if (customScheduleType === 'WEEKLY') {
      const [hour, minute] = customTime.split(':');
      const daysStr = customDays.length > 0 ? customDays.join(',') : '*';
      return `${minute || '0'} ${hour || '9'} * * ${daysStr}`;
    }
    return '*/15 * * * *';
  };

  const getBusinessModules = (list: any[]) => {
    if (!list) return [];
    return list.filter((m: any) => {
      if (m.enabled === false || m.status === 'INACTIVE') return false;
      if (m.category?.toLowerCase() === 'platform') return false;
      if (m.type === 'PLATFORM' || m.type === 'SYSTEM') return false;
      if (m.isGlobal) return false;
      if (m.config?.isPlatform || m.config?.isSystem) return false;
      if (triageModule && m.id === triageModule.id) return false;
      if (m.isIntakeTriage || m.config?.isIntakeTriage) return false;

      const lowerName = m.name.toLowerCase();
      if (
        lowerName.includes('triage') ||
        lowerName.includes('intake') ||
        lowerName.includes('automation')
      )
        return false;

      return true;
    });
  };

  const parseCronExpression = (cron: string) => {
    if (!cron || cron === 'GLOBAL') {
      setCustomScheduleType('INTERVAL');
      setCustomIntervalValue(15);
      setCustomIntervalUnit('minutes');
      setCustomTime('09:00');
      setCustomDays(['1', '2', '3', '4', '5']);
      return;
    }

    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return;

    const [minute, hour, , , dayOfWeek] = parts;

    if (minute.startsWith('*/')) {
      setCustomScheduleType('INTERVAL');
      setCustomIntervalValue(parseInt(minute.substring(2)) || 15);
      setCustomIntervalUnit('minutes');
    } else if (hour.startsWith('*/') && minute === '0') {
      setCustomScheduleType('INTERVAL');
      setCustomIntervalValue(parseInt(hour.substring(2)) || 1);
      setCustomIntervalUnit('hours');
    } else if (dayOfWeek !== '*' && dayOfWeek !== '?') {
      setCustomScheduleType('WEEKLY');
      const cleanHour = hour.padStart(2, '0');
      const cleanMin = minute.padStart(2, '0');
      setCustomTime(`${cleanHour}:${cleanMin}`);
      setCustomDays(dayOfWeek.split(','));
    } else {
      setCustomScheduleType('DAILY');
      const cleanHour = hour.padStart(2, '0');
      const cleanMin = minute.padStart(2, '0');
      setCustomTime(`${cleanHour}:${cleanMin}`);
    }
  };

  const getSourceFieldsList = () => {
    if (sourceModuleId && sourceModuleId !== 'public_form') {
      let sourceModule = modules?.find((m: any) => m.id === sourceModuleId);
      let activeForm = null;

      if (!sourceModule && modules) {
        for (const m of modules) {
          const form = m.forms?.find((f: any) => f.id === sourceModuleId);
          if (form) {
            sourceModule = m;
            activeForm = form;
            break;
          }
        }
      }

      if (sourceModule) {
        const flattenFields = (layoutFields: any[]): any[] => {
          const result: any[] = [];
          (layoutFields || []).forEach((f) => {
            if (f.type !== 'section') {
              result.push(f);
            }
            if (f.fields && Array.isArray(f.fields)) {
              result.push(...flattenFields(f.fields));
            }
          });
          return result;
        };

        if (activeForm) {
          const formFieldIds = new Set(
            activeForm.fields?.map((ff: any) => ff.id) || []
          );
          const allFields = flattenFields(sourceModule.layout);
          return allFields.filter((f) => formFieldIds.has(f.id));
        }

        return flattenFields(sourceModule.layout);
      }
    }
    return triageModule?.layout || [];
  };

  const getFieldDatabaseKey = (f: any): string => {
    if (f.id && f.id.startsWith('field-')) {
      return f.id;
    }
    return f.name || f.id || '';
  };

  useEffect(() => {
    loadTriageConfig();
  }, [modules]);

  const loadTriageConfig = async () => {
    if (!modules) return;
    const triage = modules.find(
      (m: any) => m.isIntakeTriage === true || m.config?.isIntakeTriage === true
    ) as any;
    setTriageModule(triage || null);

    if (triage) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/automations?moduleId=${triage.id}`,
          {
            headers: {
              'x-tenant-id': tenant?.id || '',
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (res.ok) {
          const rules = await res.json();
          setTriageRules(rules);
        }
      } catch (err) {
        console.error('Failed to load triage rules:', err);
      }
    }
  };

  const handleSaveGlobalSchedule = async (newCron: string) => {
    if (!triageModule) return;
    try {
      const {
        id,
        name,
        category,
        iconName,
        type,
        enabled,
        isGlobal,
        templateId,
        status,
        createdAt,
        isIntakeTriage,
        ...restConfig
      } = triageModule;

      const res = await fetch(
        `${API_BASE_URL}/api/data/modules/${triageModule.id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name,
            category,
            iconName,
            type,
            enabled,
            isGlobal,
            templateId,
            ...restConfig,
            config: {
              ...(triageModule.config || {}),
              globalSchedule: newCron,
            },
          }),
        }
      );

      if (res.ok) {
        toast.success('Global distribution schedule updated');
        await refreshModules();
      } else {
        throw new Error('Failed to update global schedule');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to save global schedule');
    }
  };

  const handleSaveSlaConfig = async (newSlaConfig: any) => {
    if (!triageModule) return;
    try {
      const {
        id,
        name,
        category,
        iconName,
        type,
        enabled,
        isGlobal,
        templateId,
        status,
        createdAt,
        isIntakeTriage,
        ...restConfig
      } = triageModule;

      const res = await fetch(
        `${API_BASE_URL}/api/data/modules/${triageModule.id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name,
            category,
            iconName,
            type,
            enabled,
            isGlobal,
            templateId,
            ...restConfig,
            config: {
              ...(triageModule.config || {}),
              slaConfig: newSlaConfig,
            },
          }),
        }
      );

      if (res.ok) {
        toast.success('SLA settings updated');
        await refreshModules();
      } else {
        throw new Error('Failed to update SLA settings');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to save SLA settings');
    }
  };

  const handleSelectRule = (rule: any) => {
    setSelectedRuleId(rule.id);
    setRuleName(rule.name);
    setConditionsList(parseConditions(rule.conditions || ''));

    const trigger = rule.triggers?.[0];
    if (trigger?.type === 'CRON') {
      if (trigger.cronExpression === 'GLOBAL') {
        setTriggerMode('GLOBAL_SCHEDULE');
      } else {
        setTriggerMode('CUSTOM_SCHEDULE');
        parseCronExpression(trigger.cronExpression || '*/15 * * * *');
      }
      setSourceModuleId(trigger.formId || 'public_form');
    } else {
      setTriggerMode('IMMEDIATE');
      setSourceModuleId(trigger?.formId || 'public_form');
    }

    const routeAction = rule.actions?.find(
      (a: any) => a.type === 'ROUTE_TO_MODULE'
    );
    if (routeAction) {
      setTargetModuleId(routeAction.config.targetModuleId || '');
      setFieldMappings(parseMappings(routeAction.config.fieldMapping || {}));
      setArchiveSource(routeAction.config.archiveSource !== false);
    } else {
      setTargetModuleId('');
      setFieldMappings({});
      setArchiveSource(true);
    }
  };

  const handleCreateRule = () => {
    setSelectedRuleId('new');
    setRuleName('New Routing Rule');
    setConditionsList([]);
    setTriggerMode('GLOBAL_SCHEDULE');
    setSourceModuleId('public_form');
    setTargetModuleId('');
    setFieldMappings({});
    setArchiveSource(true);
    setCustomScheduleType('INTERVAL');
    setCustomIntervalValue(15);
    setCustomIntervalUnit('minutes');
    setCustomTime('09:00');
    setCustomDays(['1', '2', '3', '4', '5']);
  };

  const handleSaveRule = async (asDraft: boolean = false) => {
    if (!ruleName) {
      toast.error('Rule name is required');
      return;
    }
    if (!targetModuleId) {
      toast.error('Please select a target module');
      return;
    }

    const isEdit = selectedRuleId !== 'new';
    const compiledCondition = compileConditions(conditionsList);
    const serializedMapping = serializeMappings(fieldMappings);

    let triggers = [];
    if (triggerMode === 'IMMEDIATE') {
      triggers = [
        { type: 'FORM_SUBMITTED', formId: sourceModuleId || 'public_form' },
      ];
    } else if (triggerMode === 'GLOBAL_SCHEDULE') {
      triggers = [
        {
          type: 'CRON',
          cronExpression: 'GLOBAL',
          moduleId: triageModule.id,
          formId: sourceModuleId || 'public_form',
        },
      ];
    } else {
      const compiledCron = compileCustomCron();
      triggers = [
        {
          type: 'CRON',
          cronExpression: compiledCron,
          moduleId: triageModule.id,
          formId: sourceModuleId || 'public_form',
        },
      ];
    }

    const ruleData = {
      name: ruleName,
      moduleId: triageModule.id,
      isActive: !asDraft,
      status: asDraft ? 'DRAFT' : 'PUBLISHED',
      parentRuleId: isEdit && asDraft ? selectedRuleId : undefined,
      conditions: compiledCondition || null,
      triggers,
      actions: [
        {
          type: 'ROUTE_TO_MODULE',
          config: {
            targetModuleId,
            fieldMapping: serializedMapping,
            archiveSource,
          },
        },
      ],
    };

    try {
      const url = isEdit
        ? `${API_BASE_URL}/api/automations/${selectedRuleId}`
        : `${API_BASE_URL}/api/automations`;
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(ruleData),
      });

      if (res.ok) {
        toast.success('Routing rule saved successfully');
        setSelectedRuleId(null);
        loadTriageConfig();
      } else {
        const errObj = await res.json();
        throw new Error(errObj.error || 'Failed to save rule');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/automations/${ruleId}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        toast.success('Routing rule deleted');
        if (selectedRuleId === ruleId) setSelectedRuleId(null);
        loadTriageConfig();
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const loadQuarantineRecords = async () => {
    try {
      setQuarantineLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine`, {
        headers: {
          'x-tenant-id': tenant?.id || '',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setQuarantineRecords(data);
      } else {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Server returned ${res.status}`);
      }
    } catch (err: any) {
      console.error('Failed to load quarantine log:', err);
      toast.error(`Failed to load quarantine logs: ${err.message}`);
    } finally {
      setQuarantineLoading(false);
    }
  };

  const handleDeleteQuarantine = async (id: string) => {
    if (
      !confirm(
        'Are you sure you want to permanently delete this quarantined record?'
      )
    )
      return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/automations/quarantine/${id}`,
        {
          method: 'DELETE',
          headers: {
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (res.ok) {
        toast.success('Quarantined record permanently deleted');
        loadQuarantineRecords();
      } else {
        throw new Error('Failed to delete quarantined record');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleReleaseQuarantine = async (id: string) => {
    if (
      !confirm(
        'Are you sure you want to release this record to the active Work Distribution queue?'
      )
    )
      return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/automations/quarantine/${id}/release`,
        {
          method: 'POST',
          headers: {
            'x-tenant-id': tenant?.id || '',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (res.ok) {
        toast.success('Record successfully released to queue');
        loadQuarantineRecords();
      } else {
        const errObj = await res.json();
        throw new Error(errObj.error || 'Failed to release quarantined record');
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    if (tenant?.id && token) {
      loadQuarantineRecords();
    }
  }, [tenant?.id, token]);

  const renderSecurityTab = () => {
    return (
      <div className="w-full space-y-5">
        <div className={CONFIGURE_TABLE_WRAP}>
          {/* Card Header */}
          <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert size={16} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Inbound Security Quarantine
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {quarantineRecords.length}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Isolated submissions flagged by inbound threat screening and payload sanitization rules.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadQuarantineRecords}
              disabled={quarantineLoading}
              className="h-8 px-3 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw
                size={13}
                className={cn(quarantineLoading && 'animate-spin')}
              />
              <span>Refresh</span>
            </button>
          </div>

          {/* Table or Empty State */}
          {quarantineLoading ? (
            <div className="py-16 text-center text-xs text-zinc-500 dark:text-zinc-400 animate-pulse">
              Loading quarantine logs...
            </div>
          ) : quarantineRecords.length === 0 ? (
            <div className="py-16 px-6 text-center flex flex-col items-center">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <ShieldCheck size={20} />
              </div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                No items in quarantine
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
                All inbound intake payloads have passed security screening.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead className={CONFIGURE_THEAD}>
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 font-semibold">Channel</th>
                    <th className="py-2.5 px-3 font-semibold">Source</th>
                    <th className="py-2.5 px-3 font-semibold">Threat Flags</th>
                    <th className="py-2.5 px-3 font-semibold">Blocked At</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 pl-3 pr-5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                  {quarantineRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {rec.sourceChannel}
                      </td>
                      <td className="py-3 px-3 text-zinc-600 dark:text-zinc-400">
                        {rec.sourceName}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {(rec.reasons || []).map(
                            (reason: string, idx: number) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25"
                                title={reason}
                              >
                                {reason.split(':')[0]}
                              </span>
                            )
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums text-[11px] whitespace-nowrap">
                        {new Date(rec.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border',
                            rec.status === 'QUARANTINED'
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              rec.status === 'QUARANTINED'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            )}
                          />
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectedRecord(rec)}
                            className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye size={11} />
                            Inspect
                          </button>
                          {rec.status === 'QUARANTINED' && (
                            <button
                              type="button"
                              onClick={() => handleReleaseQuarantine(rec.id)}
                              className="h-7 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 hover:text-white border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <RotateCcw size={11} />
                              Release
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteQuarantine(rec.id)}
                            className="h-7 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-600 hover:text-white border border-rose-200/80 dark:border-rose-500/30 text-[11px] font-medium text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 size={11} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <SettingsSubNavLayout
      title="Triage"
      description="Configure tenancy-wide rules to automatically route, validate, and distribute incoming requests."
      icon={GitFork}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      actions={
        activeTab === 'routing' && triageModule ? (
          <button
            type="button"
            onClick={handleCreateRule}
            className="h-8 px-3.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={14} />
            <span>New routing rule</span>
          </button>
        ) : undefined
      }
    >
      {activeTab === 'routing' ? (
        modulesLoading ? (
          <PageLoader
            variant="panel"
            label="Loading Triage settings..."
            className="flex-1"
          />
        ) : triageModule ? (
          <div className="w-full space-y-5">
            {/* Top Row: Global Distribution Schedule & SLA Escalation Thresholds */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Global Distribution Schedule Card */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Clock size={15} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Global Distribution Schedule
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Shared processing interval for rules using the global queue schedule.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Distribution interval
                    </label>
                    <select
                      value={
                        [
                          '*/5 * * * *',
                          '*/15 * * * *',
                          '0 * * * *',
                          '0 0 * * *',
                        ].includes(
                          triageModule?.config?.globalSchedule || '*/5 * * * *'
                        )
                          ? triageModule?.config?.globalSchedule ||
                            '*/5 * * * *'
                          : 'CUSTOM'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextCron =
                          val !== 'CUSTOM' ? val : '*/5 9-17 * * 1-5';
                        handleSaveGlobalSchedule(nextCron);
                      }}
                      className={SELECT_CLASS}
                    >
                      <option value="*/5 * * * *">Every 5 Minutes</option>
                      <option value="*/15 * * * *">Every 15 Minutes</option>
                      <option value="0 * * * *">Hourly</option>
                      <option value="0 0 * * *">Daily at Midnight</option>
                      <option value="CUSTOM">Custom Cron Expression</option>
                    </select>
                  </div>

                  {(!['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 0 * * *'].includes(
                    triageModule?.config?.globalSchedule || '*/5 * * * *'
                  ) ||
                    triageModule?.config?.globalSchedule === 'CUSTOM') && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                        Cron expression
                      </label>
                      <input
                        type="text"
                        value={
                          triageModule?.config?.globalSchedule || '*/5 * * * *'
                        }
                        onChange={(e) =>
                          handleSaveGlobalSchedule(e.target.value)
                        }
                        className={cn(INPUT_CLASS, 'font-mono')}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* SLA Escalation Rules Card */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <AlertTriangle size={15} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      SLA Escalation Thresholds
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Define response time targets for incoming triage submissions.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Warning period (hours)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={triageModule?.config?.slaConfig?.warningHours ?? 0.5}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0.5;
                        handleSaveSlaConfig({
                          ...(triageModule?.config?.slaConfig || {}),
                          warningHours: val,
                        });
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Breach period (hours)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={triageModule?.config?.slaConfig?.breachHours ?? 24}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 24;
                        handleSaveSlaConfig({
                          ...(triageModule?.config?.slaConfig || {}),
                          breachHours: val,
                        });
                      }}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Main Routing Rules Master-Detail Card */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden">
              {/* Card Header */}
              <div className="px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Routing Rules
                  </h3>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {triageRules.length}
                  </span>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                    · Evaluated sequentially on intake
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCreateRule}
                  className="h-7.5 px-3 rounded-full bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add rule</span>
                </button>
              </div>

              {/* Split Body */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[440px] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200/80 dark:divide-zinc-800">
                {/* Left Column: Rules List */}
                <div className="lg:col-span-4 bg-zinc-50/40 dark:bg-zinc-950/40 flex flex-col">
                  <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/70 overflow-y-auto max-h-[640px] custom-scrollbar">
                    {triageRules.map((rule) => {
                      const routeAction = rule.actions?.find(
                        (a: any) => a.type === 'ROUTE_TO_MODULE'
                      );
                      const targetMod = modules?.find(
                        (m: any) => m.id === routeAction?.config?.targetModuleId
                      );
                      const isSelected = selectedRuleId === rule.id;
                      const isDraft = rule.status === 'DRAFT' || !rule.isActive;

                      return (
                        <div
                          key={rule.id}
                          onClick={() => handleSelectRule(rule)}
                          className={cn(
                            'px-4 py-3.5 text-left cursor-pointer transition-colors relative flex items-start justify-between gap-2 group',
                            isSelected
                              ? 'bg-indigo-50/75 dark:bg-indigo-500/10'
                              : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60'
                          )}
                        >
                          {isSelected && (
                            <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-indigo-600 dark:bg-indigo-400 rounded-r-full" />
                          )}

                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                'text-xs font-semibold truncate',
                                isSelected
                                  ? 'text-indigo-950 dark:text-white'
                                  : 'text-zinc-900 dark:text-zinc-100'
                              )}
                            >
                              {rule.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <ArrowRight size={10} />
                                {targetMod ? targetMod.name : 'Unassigned module'}
                              </span>
                              <span
                                className={cn(
                                  'px-1.5 py-0.5 rounded-full text-[10px] font-medium border',
                                  isDraft
                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30'
                                    : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                                )}
                              >
                                {rule.status ||
                                  (rule.isActive ? 'Published' : 'Draft')}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteRule(rule.id);
                            }}
                            className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-all cursor-pointer shrink-0"
                            title="Delete rule"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}

                    {triageRules.length === 0 && (
                      <div className="py-16 px-6 text-center flex flex-col items-center">
                        <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-400 flex items-center justify-center mb-2.5">
                          <GitFork size={17} />
                        </div>
                        <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          No routing rules yet
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 max-w-[200px] leading-relaxed">
                          Create a rule to automatically dispatch incoming submissions into modules.
                        </p>
                        <button
                          type="button"
                          onClick={handleCreateRule}
                          className="mt-3 h-7.5 px-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus size={12} />
                          Create rule
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Rule Editor */}
                <div className="lg:col-span-8 p-6 bg-white dark:bg-zinc-900 flex flex-col">
                  {selectedRuleId ? (
                    <div className="space-y-6 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-200/80 dark:border-zinc-800">
                        <div>
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                            {selectedRuleId === 'new'
                              ? 'New Routing Rule'
                              : 'Edit Routing Rule'}
                          </h4>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Define trigger timing, source form, destination module, and field mappings.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-5 flex-1">
                        {/* Rule Name */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                            Rule name
                          </label>
                          <input
                            type="text"
                            value={ruleName}
                            onChange={(e) => setRuleName(e.target.value)}
                            className={INPUT_CLASS}
                            placeholder="e.g. Route Employee Onboarding Requests"
                          />
                        </div>

                        {/* Trigger Mode */}
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                            Trigger schedule
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {[
                              {
                                id: 'IMMEDIATE',
                                title: 'Run Immediately',
                                desc: 'Execute routing instantly on new form submissions.',
                              },
                              {
                                id: 'GLOBAL_SCHEDULE',
                                title: 'Global Schedule',
                                desc: 'Run on the shared distribution interval above.',
                              },
                              {
                                id: 'CUSTOM_SCHEDULE',
                                title: 'Custom Schedule',
                                desc: 'Use a dedicated cron schedule for this rule.',
                              },
                            ].map((opt) => {
                              const active = triggerMode === opt.id;
                              return (
                                <label
                                  key={opt.id}
                                  className={cn(
                                    'p-3.5 border rounded-xl cursor-pointer flex flex-col gap-1 transition-all',
                                    active
                                      ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400/80 dark:border-indigo-500/40 ring-1 ring-indigo-500/20'
                                      : 'bg-zinc-50/50 dark:bg-zinc-950/50 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                                  )}
                                >
                                  <input
                                    type="radio"
                                    name="triggerMode"
                                    checked={active}
                                    onChange={() =>
                                      setTriggerMode(opt.id as any)
                                    }
                                    className="sr-only"
                                  />
                                  <span
                                    className={cn(
                                      'text-xs font-semibold',
                                      active
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : 'text-zinc-900 dark:text-zinc-100'
                                    )}
                                  >
                                    {opt.title}
                                  </span>
                                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                    {opt.desc}
                                  </span>
                                </label>
                              );
                            })}
                          </div>

                          {triggerMode === 'CUSTOM_SCHEDULE' && (
                            <div className="mt-2.5 p-4 bg-zinc-50/80 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 rounded-xl space-y-3.5">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                                    Pattern
                                  </label>
                                  <select
                                    value={customScheduleType}
                                    onChange={(e) =>
                                      setCustomScheduleType(
                                        e.target.value as any
                                      )
                                    }
                                    className={SELECT_CLASS}
                                  >
                                    <option value="INTERVAL">
                                      At regular intervals
                                    </option>
                                    <option value="DAILY">Daily</option>
                                    <option value="WEEKLY">Weekly</option>
                                  </select>
                                </div>

                                {customScheduleType === 'INTERVAL' && (
                                  <>
                                    <div className="space-y-1.5">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                                        Run every
                                      </label>
                                      <input
                                        type="number"
                                        min={1}
                                        value={customIntervalValue}
                                        onChange={(e) =>
                                          setCustomIntervalValue(
                                            parseInt(e.target.value) || 1
                                          )
                                        }
                                        className={INPUT_CLASS}
                                      />
                                    </div>
                                    <div className="space-y-1.5">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                                        Unit
                                      </label>
                                      <select
                                        value={customIntervalUnit}
                                        onChange={(e) =>
                                          setCustomIntervalUnit(
                                            e.target.value as any
                                          )
                                        }
                                        className={SELECT_CLASS}
                                      >
                                        <option value="minutes">Minutes</option>
                                        <option value="hours">Hours</option>
                                      </select>
                                    </div>
                                  </>
                                )}

                                {(customScheduleType === 'DAILY' ||
                                  customScheduleType === 'WEEKLY') && (
                                  <div className="space-y-1.5 sm:col-span-2">
                                    <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                                      Time of day
                                    </label>
                                    <input
                                      type="time"
                                      value={customTime}
                                      onChange={(e) =>
                                        setCustomTime(e.target.value)
                                      }
                                      className={INPUT_CLASS}
                                    />
                                  </div>
                                )}
                              </div>

                              {customScheduleType === 'WEEKLY' && (
                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                                    Days of the week
                                  </label>
                                  <div className="flex gap-1.5 flex-wrap">
                                    {[
                                      { label: 'Mon', value: '1' },
                                      { label: 'Tue', value: '2' },
                                      { label: 'Wed', value: '3' },
                                      { label: 'Thu', value: '4' },
                                      { label: 'Fri', value: '5' },
                                      { label: 'Sat', value: '6' },
                                      { label: 'Sun', value: '0' },
                                    ].map((d) => {
                                      const isSelected = customDays.includes(
                                        d.value
                                      );
                                      return (
                                        <button
                                          key={d.value}
                                          type="button"
                                          onClick={() => {
                                            setCustomDays((prev) =>
                                              isSelected
                                                ? prev.filter(
                                                    (x) => x !== d.value
                                                  )
                                                : [...prev, d.value]
                                            );
                                          }}
                                          className={cn(
                                            'h-7.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                                            isSelected
                                              ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                          )}
                                        >
                                          {d.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Source & Destination Modules */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                              Intake source form
                            </label>
                            <select
                              value={sourceModuleId}
                              onChange={(e) =>
                                setSourceModuleId(e.target.value)
                              }
                              className={SELECT_CLASS}
                            >
                              <option value="public_form">
                                All Intake Forms
                              </option>
                              {getBusinessModules(modules).flatMap((m: any) => {
                                const forms = m.forms || [];
                                const publicForms = forms.filter(
                                  (f: any) => f.usage === 'public_link'
                                );
                                return publicForms.map((f: any) => (
                                  <option key={f.id} value={f.id}>
                                    {m.name} — {f.name}
                                  </option>
                                ));
                              })}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                              Destination business module
                            </label>
                            <select
                              value={targetModuleId}
                              onChange={(e) =>
                                setTargetModuleId(e.target.value)
                              }
                              className={SELECT_CLASS}
                            >
                              <option value="">
                                Select destination module...
                              </option>
                              {getBusinessModules(modules).map((m: any) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Field Mapping Setup */}
                        <div className="space-y-2.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                            Field mappings
                          </label>
                          <div className="border border-zinc-200/80 dark:border-zinc-800 rounded-xl bg-zinc-50/50 dark:bg-zinc-950/40 p-3.5 space-y-2">
                            {targetModuleId ? (
                              (() => {
                                const targetModule = modules?.find(
                                  (m: any) => m.id === targetModuleId
                                );
                                const flattenFields = (
                                  layoutFields: any[]
                                ): any[] => {
                                  const result: any[] = [];
                                  (layoutFields || []).forEach((f) => {
                                    if (f.type !== 'section') {
                                      result.push(f);
                                    }
                                    if (f.fields && Array.isArray(f.fields)) {
                                      result.push(...flattenFields(f.fields));
                                    }
                                  });
                                  return result;
                                };
                                const fields = flattenFields(
                                  targetModule?.layout || []
                                );

                                if (fields.length === 0) {
                                  return (
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-4">
                                      No custom fields found on the destination module.
                                    </p>
                                  );
                                }

                                return (
                                  <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                                    {fields.map((f) => {
                                      const mapping = fieldMappings[f.id] || {
                                        type: 'ignore',
                                        value: '',
                                      };
                                      return (
                                        <div
                                          key={f.id}
                                          className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 px-3 py-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800"
                                        >
                                          <div className="min-w-0">
                                            <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 block truncate">
                                              {f.label || f.name}
                                            </span>
                                            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 capitalize">
                                              {f.type}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0">
                                            <select
                                              value={mapping.type}
                                              onChange={(e) => {
                                                const type = e.target
                                                  .value as any;
                                                setFieldMappings((prev) => ({
                                                  ...prev,
                                                  [f.id]: {
                                                    type,
                                                    value:
                                                      type === 'ignore'
                                                        ? ''
                                                        : prev[f.id]?.value ||
                                                          '',
                                                  },
                                                }));
                                              }}
                                              className="h-7.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 text-[11px] text-zinc-700 dark:text-zinc-200 cursor-pointer focus:outline-none focus:border-indigo-500"
                                            >
                                              <option value="ignore">
                                                Ignore
                                              </option>
                                              <option value="source">
                                                Source field
                                              </option>
                                              <option value="custom">
                                                Static value
                                              </option>
                                            </select>

                                            {mapping.type === 'source' && (
                                              <select
                                                value={mapping.value}
                                                onChange={(e) => {
                                                  const val = e.target.value;
                                                  setFieldMappings((prev) => ({
                                                    ...prev,
                                                    [f.id]: {
                                                      ...prev[f.id],
                                                      value: val,
                                                    },
                                                  }));
                                                }}
                                                className="h-7.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 text-[11px] text-zinc-700 dark:text-zinc-200 cursor-pointer max-w-[150px] focus:outline-none focus:border-indigo-500"
                                              >
                                                <option value="">
                                                  Select field...
                                                </option>
                                                {getSourceFieldsList().map(
                                                  (sf: any) => (
                                                    <option
                                                      key={sf.id || sf.name}
                                                      value={getFieldDatabaseKey(
                                                        sf
                                                      )}
                                                    >
                                                      {sf.label || sf.name}
                                                    </option>
                                                  )
                                                )}
                                              </select>
                                            )}

                                            {mapping.type === 'custom' && (
                                              <input
                                                type="text"
                                                value={mapping.value}
                                                onChange={(e) => {
                                                  const val = e.target.value;
                                                  setFieldMappings((prev) => ({
                                                    ...prev,
                                                    [f.id]: {
                                                      ...prev[f.id],
                                                      value: val,
                                                    },
                                                  }));
                                                }}
                                                className="h-7.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-[11px] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 w-[140px]"
                                                placeholder="Static value..."
                                              />
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })()
                            ) : (
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-4">
                                Select a destination module above to configure field mappings.
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Archive Source Checkbox */}
                        <label className="flex items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none pt-1">
                          <input
                            type="checkbox"
                            checked={archiveSource}
                            onChange={(e) => setArchiveSource(e.target.checked)}
                            className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                          <span>
                            Archive source triage record automatically after routing
                          </span>
                        </label>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={handleOpenRuleSandbox}
                          className="h-8 px-3.5 rounded-full bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-500/30 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Play size={11} className="fill-current" />
                          <span>Test rule</span>
                        </button>

                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedRuleId(null)}
                            className="h-8 px-3.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveRule(true)}
                            className="h-8 px-3.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
                          >
                            Save as draft
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveRule(false)}
                            className="h-8 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
                          >
                            Save & publish
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Clean Centered Empty State */
                    <div className="flex-1 flex flex-col items-center justify-center py-16 px-6 text-center">
                      <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-400 flex items-center justify-center mb-3">
                        <SlidersHorizontal size={20} />
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Routing Rules Editor
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs leading-relaxed">
                        Select a rule on the left to inspect or edit its configuration, or create a new routing pathway.
                      </p>
                      <button
                        type="button"
                        onClick={handleCreateRule}
                        className="mt-4 h-8 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>New routing rule</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-12 text-center flex flex-col items-center">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mb-3">
              <Info size={22} />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Triage is not configured
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md leading-relaxed">
              The Triage system is currently being provisioned. Please wait or refresh the page to load the configuration.
            </p>
          </div>
        )
      ) : (
        renderSecurityTab()
      )}

      {/* Inspect Payload Modal */}
      <AuroraModal
        isOpen={Boolean(inspectedRecord)}
        onClose={() => setInspectedRecord(null)}
        className="max-w-2xl max-h-[88vh]"
      >
        <AuroraModalHeader
          title="Inspect Inbound Payload"
          subtitle={
            inspectedRecord ? `Record ID: ${inspectedRecord.id}` : undefined
          }
          icon={<ShieldAlert size={18} />}
          tone="rose"
          onClose={() => setInspectedRecord(null)}
        />

        {inspectedRecord && (
          <>
            <div className="p-6 flex-1 overflow-y-auto">
              <div className="max-h-[360px] overflow-y-auto bg-zinc-50 dark:bg-zinc-950 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 font-mono text-xs text-zinc-800 dark:text-zinc-200 custom-scrollbar select-text">
                <pre>{JSON.stringify(inspectedRecord.payload, null, 2)}</pre>
              </div>
            </div>

            <AuroraModalFooter
              left={
                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-xs">
                  Flags:{' '}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    {(inspectedRecord.reasons || []).join(', ')}
                  </span>
                </div>
              }
            >
              {inspectedRecord.status === 'QUARANTINED' && (
                <button
                  type="button"
                  onClick={() => {
                    const recId = inspectedRecord.id;
                    setInspectedRecord(null);
                    handleReleaseQuarantine(recId);
                  }}
                  className="px-4 h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl cursor-pointer text-xs transition-colors shadow-xs"
                >
                  Release to Queue
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const recId = inspectedRecord.id;
                  setInspectedRecord(null);
                  handleDeleteQuarantine(recId);
                }}
                className={AURORA_MODAL_DANGER_BTN}
              >
                Delete Permanently
              </button>
            </AuroraModalFooter>
          </>
        )}
      </AuroraModal>

      <RoutingSandboxModal
        isOpen={isSandboxOpen}
        onClose={() => setIsSandboxOpen(false)}
        triageRules={sandboxRules}
        token={token}
        tenantId={tenant?.id || ''}
        singleRuleMode={sandboxMode === 'rule'}
        ruleName={sandboxRuleName}
        sourceFields={sandboxSourceFields}
        modules={modules}
      />
    </SettingsSubNavLayout>
  );
};
