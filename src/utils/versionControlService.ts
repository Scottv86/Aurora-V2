import {
  ModuleVersionSnapshot,
  ModuleVersionSnapshotState,
  VersionFieldDiff,
  Field,
  AICommitResult
} from '../types/versionControl';
import { API_BASE_URL } from '../config';
import { supabase } from '../lib/supabase';

const STORAGE_KEY_PREFIX = 'aurora_module_version_snapshots';
const MAX_VERSIONS_PER_MODULE = 25;
let hydratedTenantId: string | null = null;
let memoryVersions: ModuleVersionSnapshot[] | null = null;

function getActiveTenantIdSync(): string {
  if (typeof window === 'undefined') return '';
  let tenantId = localStorage.getItem('aurora_active_tenant_id') || '';
  if (!tenantId) {
    try {
      const cacheRaw = localStorage.getItem('aurora_platform_cache');
      if (cacheRaw) tenantId = JSON.parse(cacheRaw)?.tenant?.id || '';
    } catch {}
  }
  return tenantId;
}

function getStorageKey(): string {
  const tid = getActiveTenantIdSync();
  return tid ? `${STORAGE_KEY_PREFIX}:${tid}` : STORAGE_KEY_PREFIX;
}

type Listener = (versions: ModuleVersionSnapshot[]) => void;
const listeners = new Set<Listener>();

function pruneVersionsPerModule(
  list: ModuleVersionSnapshot[],
  maxPerModule = MAX_VERSIONS_PER_MODULE
): ModuleVersionSnapshot[] {
  const byModule = new Map<string, ModuleVersionSnapshot[]>();
  list.forEach(v => {
    if (!v || !v.moduleId) return;
    const arr = byModule.get(v.moduleId) || [];
    arr.push(v);
    byModule.set(v.moduleId, arr);
  });

  const kept: ModuleVersionSnapshot[] = [];
  byModule.forEach(arr => {
    const sorted = [...arr].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const top = sorted.slice(0, maxPerModule);
    const topIds = new Set(top.map(v => v.id));
    // Always preserve the live deployed version even if older than maxPerModule
    sorted.forEach(v => {
      if (v.isDeployed && !topIds.has(v.id)) {
        top.push(v);
        topIds.add(v.id);
      }
    });
    kept.push(...top);
  });

  return kept.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function writeToLocalStorageSafe(list: ModuleVersionSnapshot[]): void {
  if (typeof window === 'undefined') return;
  const key = getStorageKey();
  let candidate = list;
  // Progressively trim oldest non-deployed snapshots if localStorage quota is tight
  for (const limit of [MAX_VERSIONS_PER_MODULE, 12, 6, 3, 1]) {
    try {
      localStorage.setItem(key, JSON.stringify(candidate));
      return;
    } catch {
      candidate = pruneVersionsPerModule(candidate, limit);
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify(candidate));
  } catch (e) {
    console.warn('[versionControlService] localStorage quota exceeded; keeping versions in memory & server:', e);
  }
}

function notifyListeners(versions: ModuleVersionSnapshot[]) {
  listeners.forEach(fn => {
    try {
      fn(versions);
    } catch (e) {
      console.error('Error notifying version control listener:', e);
    }
  });
}

async function resolveAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { data } = await supabase.auth.getSession();
    const token =
      data?.session?.access_token ||
      (import.meta as any).env?.VITE_DEV_TOKEN ||
      localStorage.getItem('aurora_token') ||
      '';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    let tenantId = localStorage.getItem('aurora_active_tenant_id') || '';
    if (!tenantId) {
      const cacheRaw = localStorage.getItem('aurora_platform_cache');
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        tenantId = parsed?.tenant?.id || '';
      }
    }
    if (tenantId) headers['x-tenant-id'] = tenantId;
  } catch (_) {}
  return headers;
}

async function hydrateVersionsFromBackend(): Promise<void> {
  if (typeof window === 'undefined') return;
  const currentTenantId = getActiveTenantIdSync();
  if (hydratedTenantId && hydratedTenantId !== currentTenantId) {
    memoryVersions = null;
  }
  if (hydratedTenantId === currentTenantId && currentTenantId) return;
  hydratedTenantId = currentTenantId || null;
  try {
    const headers = await resolveAuthHeaders();
    if (!headers['x-tenant-id'] || !headers['Authorization']) return;
    hydratedTenantId = headers['x-tenant-id'];
    const res = await fetch(`${API_BASE_URL}/api/data/module-versions`, { headers });
    if (res.ok) {
      const serverVersions: ModuleVersionSnapshot[] = await res.json();
      if (Array.isArray(serverVersions)) {
        const synced = sanitizeStaleGeneratingFlags(
          pruneVersionsPerModule(serverVersions)
        );
        memoryVersions = synced;
        writeToLocalStorageSafe(synced);
        notifyListeners(synced);
      }
    }
  } catch (_) {}
}

async function syncVersionsToBackend(list: ModuleVersionSnapshot[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const headers = await resolveAuthHeaders();
    if (!headers['x-tenant-id'] || !headers['Authorization']) return;
    await fetch(`${API_BASE_URL}/api/data/module-versions`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ versions: list })
    });
  } catch (err) {
    console.warn('[versionControlService] Background server sync warning:', err);
  }
}

export const mapFieldTypeToSql = (type?: string): string => {
  switch (type) {
    case 'number':
    case 'currency':
    case 'rating':
    case 'progress':
      return 'NUMERIC(14, 2)';
    case 'autonumber':
      return 'BIGINT';
    case 'checkbox':
    case 'boolean':
    case 'toggle':
      return 'BOOLEAN DEFAULT FALSE';
    case 'date':
      return 'DATE';
    case 'time':
      return 'TIME';
    case 'longText':
    case 'textarea':
    case 'richtext':
    case 'html':
      return 'TEXT';
    case 'file':
    case 'signature':
    case 'canvas':
      return 'VARCHAR(1024)';
    case 'select':
    case 'radio':
    case 'tag':
    case 'lookup':
    case 'user':
      return 'VARCHAR(255)';
    case 'sub_module':
    case 'relationship_m2m':
    case 'repeatableGroup':
    case 'fieldGroup':
      return 'JSONB';
    default:
      return 'VARCHAR(255)';
  }
};

const CONTAINER_ONLY_TYPES = new Set(['divider', 'spacer', 'heading', 'alert']);
const GROUP_TYPES = new Set([
  'fieldGroup',
  'group',
  'collapsible_group',
  'repeatableGroup',
  'section',
  'columns',
  'card',
  'accordion',
  'tabs_nested',
  'stepper',
  'timeline'
]);

const INTERNAL_DIFF_KEYS = new Set([
  'id',
  'fields',
  'children',
  'subFields',
  '_parentGroupLabel',
  '_isContainer',
  'isCollapsed'
]);

const flatten = (
  fields: Field[],
  includeContainers = false
): Array<Field & { _parentGroupLabel?: string; _isContainer?: boolean }> => {
  const list: Array<Field & { _parentGroupLabel?: string; _isContainer?: boolean }> = [];
  const walk = (items: Field[], parentGroupLabel?: string) => {
    (items || []).forEach(f => {
      if (!f) return;
      const isGroup = GROUP_TYPES.has(f.type) || Array.isArray(f.fields) || Array.isArray((f as any).children);
      const isLayoutOnly = CONTAINER_ONLY_TYPES.has(f.type);
      if (includeContainers) {
        list.push({
          ...f,
          ...(parentGroupLabel ? { _parentGroupLabel: parentGroupLabel } : {}),
          _isContainer: isGroup || isLayoutOnly
        });
      } else if (!isLayoutOnly && !GROUP_TYPES.has(f.type)) {
        list.push(parentGroupLabel ? { ...f, _parentGroupLabel: parentGroupLabel } : f);
      }
      const nextGroupLabel = isGroup ? (f.label || f.name || parentGroupLabel) : parentGroupLabel;
      if (Array.isArray(f.fields) && f.fields.length > 0) walk(f.fields, nextGroupLabel);
      if (Array.isArray((f as any).children) && (f as any).children.length > 0) walk((f as any).children, nextGroupLabel);
      if (Array.isArray((f as any).subFields) && (f as any).subFields.length > 0) walk((f as any).subFields, nextGroupLabel);
    });
  };
  walk(fields);
  return list;
};

export const countSchemaFields = (fields: Field[] | undefined): number => {
  return flatten(fields || [], false).length;
};

const safeStringify = (val: any): string => {
  try {
    return JSON.stringify(val ?? null);
  } catch {
    return '';
  }
};

const VOLATILE_METADATA_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'created_at',
  'updated_at',
  'version',
  'versions',
  'usage',
  'lastRunAt',
  'runCount',
  'webhookSecret',
  'tenantId',
  'moduleId',
  'authorId',
  'updatedBy',
  'createdBy',
]);

const canonicalize = (val: any): any => {
  if (val === null || val === undefined) return null;
  if (Array.isArray(val)) return val.map(canonicalize);
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    Object.keys(val)
      .sort()
      .forEach(k => {
        if (VOLATILE_METADATA_KEYS.has(k)) return;
        const v = val[k];
        if (v !== undefined) out[k] = canonicalize(v);
      });
    return out;
  }
  return val;
};

const canonicalStringify = (val: any): string => safeStringify(canonicalize(val));

const pickFormContent = (f: any) => ({
  name: f?.name ?? '',
  title: f?.title ?? '',
  description: f?.description ?? '',
  type: f?.type ?? '',
  status: f?.status ?? '',
  isMultistep: Boolean(f?.isMultistep),
  isPublic: Boolean(f?.isPublic),
  fields: f?.fields ?? [],
  customFields: f?.customFields ?? [],
  steps: f?.steps ?? [],
  settings: f?.settings ?? null,
});

const pickWorkflowContent = (wf: any) => ({
  name: wf?.name ?? '',
  description: wf?.description ?? '',
  status: wf?.status ?? '',
  triggerType: wf?.triggerType ?? '',
  nodes: wf?.nodes ?? [],
  edges: wf?.edges ?? [],
});

const STALE_AI_GENERATION_MS = 90_000;

const sanitizeStaleGeneratingFlags = (list: ModuleVersionSnapshot[]): ModuleVersionSnapshot[] => {
  const now = Date.now();
  return list.map(v => {
    if (!v.isGeneratingAI) return v;
    const age = now - new Date(v.createdAt || 0).getTime();
    if (isNaN(age) || age > STALE_AI_GENERATION_MS) {
      return { ...v, isGeneratingAI: false };
    }
    return v;
  });
};

const shortVal = (val: any): string => {
  if (val === undefined || val === null || val === '') return 'empty';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'string') return val.length > 40 ? `"${val.slice(0, 37)}..."` : `"${val}"`;
  if (typeof val === 'number') return String(val);
  const s = safeStringify(val);
  return s.length > 45 ? `${s.slice(0, 42)}...` : s;
};

export const versionControlService = {
  getAllVersions(): ModuleVersionSnapshot[] {
    hydrateVersionsFromBackend();
    if (memoryVersions !== null) {
      return sanitizeStaleGeneratingFlags(memoryVersions);
    }
    try {
      const data = localStorage.getItem(getStorageKey());
      const parsed: ModuleVersionSnapshot[] = data ? JSON.parse(data) : [];
      const cleaned = sanitizeStaleGeneratingFlags(pruneVersionsPerModule(parsed));
      memoryVersions = cleaned;
      if (cleaned.length !== parsed.length) {
        writeToLocalStorageSafe(cleaned);
      }
      return cleaned;
    } catch {
      return [];
    }
  },

  getVersions(moduleId: string): ModuleVersionSnapshot[] {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    return list
      .filter((v: ModuleVersionSnapshot) => v.moduleId === moduleId)
      .sort(
        (a: ModuleVersionSnapshot, b: ModuleVersionSnapshot) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  },

  getLiveVersion(moduleId: string): ModuleVersionSnapshot | null {
    const list: ModuleVersionSnapshot[] = this.getVersions(moduleId);
    return list.find((v: ModuleVersionSnapshot) => v.isDeployed) || list[0] || null;
  },

  getVersionById(versionId: string): ModuleVersionSnapshot | null {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    return list.find((v: ModuleVersionSnapshot) => v.id === versionId) || null;
  },

  getNextVersionTag(moduleId: string, isMajor = false): string {
    const list: ModuleVersionSnapshot[] = this.getVersions(moduleId);
    if (list.length === 0) return 'v1.0';
    let maxMajor = 1;
    let maxMinor = 0;
    list.forEach((v: ModuleVersionSnapshot) => {
      const clean = (v.versionTag || 'v1.0').replace(/^v/, '');
      const [majStr, minStr] = clean.split('.');
      const maj = parseInt(majStr, 10) || 1;
      const min = parseInt(minStr, 10) || 0;
      if (maj > maxMajor || (maj === maxMajor && min > maxMinor)) {
        maxMajor = maj;
        maxMinor = min;
      }
    });
    return isMajor ? `v${maxMajor + 1}.0` : `v${maxMajor}.${maxMinor + 1}`;
  },

  saveAll(list: ModuleVersionSnapshot[]): void {
    const cleaned = sanitizeStaleGeneratingFlags(pruneVersionsPerModule(list));
    memoryVersions = cleaned;
    writeToLocalStorageSafe(cleaned);
    notifyListeners(cleaned);
    syncVersionsToBackend(cleaned);
  },

  updateSnapshot(versionId: string, patch: Partial<ModuleVersionSnapshot>): ModuleVersionSnapshot | null {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    let updatedItem: ModuleVersionSnapshot | null = null;
    const updated = list.map((v: ModuleVersionSnapshot) => {
      if (v.id === versionId) {
        updatedItem = { ...v, ...patch };
        return updatedItem;
      }
      return v;
    });
    if (updatedItem) {
      this.saveAll(updated);
    }
    return updatedItem;
  },

  markVersionLive(moduleId: string, versionId: string, author = 'Admin'): ModuleVersionSnapshot | null {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    let promoted: ModuleVersionSnapshot | null = null;
    const now = new Date().toISOString();
    const updated = list.map((v: ModuleVersionSnapshot) => {
      if (v.moduleId !== moduleId) return v;
      if (v.id === versionId) {
        promoted = {
          ...v,
          isDeployed: true,
          deployedAt: now,
          promotedBy: author
        };
        return promoted;
      }
      return v.isDeployed ? { ...v, isDeployed: false } : v;
    });
    this.saveAll(updated);
    return promoted;
  },

  computeDiff(
    baseFields: Field[],
    compareFields: Field[],
    options?: { moduleName?: string; softDeleteDropped?: boolean; tabs?: Array<{ id: string; label?: string; name?: string }> }
  ): VersionFieldDiff[] {
    const baseList = flatten(baseFields, true);
    const compareList = flatten(compareFields, true);
    const softDelete = options?.softDeleteDropped ?? true;
    const safeModuleName = String(options?.moduleName || 'module');
    const tbl = `${safeModuleName.toLowerCase().replace(/\s+/g, '_')}_tbl`;
    const tabLabelMap = new Map<string, string>(
      (options?.tabs || []).map(t => [t.id, t.label || t.name || t.id])
    );

    const baseMap = new Map(baseList.map(f => [f.id, f]));
    const compareMap = new Map(compareList.map(f => [f.id, f]));

    const diffs: VersionFieldDiff[] = [];

    compareList.forEach(curr => {
      const prev = baseMap.get(curr.id);
      const currName = String(curr.name || curr.label || curr.id || 'column');
      const col = currName.toLowerCase().replace(/\s+/g, '_');
      const isContainer = Boolean(curr._isContainer);
      const entityNoun = isContainer ? (curr.type || 'container') : `${curr.type} field`;

      if (!prev) {
        const groupSuffix = curr._parentGroupLabel ? ` in "${curr._parentGroupLabel}"` : '';
        const tabLabel = (curr as any).tabId ? tabLabelMap.get((curr as any).tabId) : undefined;
        const tabSuffix = !groupSuffix && tabLabel ? ` on tab "${tabLabel}"` : '';
        diffs.push({
          type: 'added',
          fieldId: curr.id,
          fieldName: currName,
          fieldLabel: curr.label || currName,
          newField: curr,
          details: `Added ${entityNoun}${groupSuffix}${tabSuffix}${curr.required ? ' (required)' : ''}`,
          riskLevel: 'safe',
          riskMessage: 'Non-breaking addition.',
          suggestedSql: isContainer
            ? `-- Layout container added: ${curr.label || currName}`
            : `ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS ${col} ${mapFieldTypeToSql(curr.type)};`
        });
      } else {
        const prevAny = prev as any;
        const currAny = curr as any;
        const prevName = String(prev.name || prev.label || prev.id || 'column');
        const prevCol = prevName.toLowerCase().replace(/\s+/g, '_');

        const typeDiff = prev.type !== curr.type;
        const nameDiff = prevName !== currName;
        const labelDiff = prev.label !== curr.label;
        const requiredDiff = Boolean(prev.required) !== Boolean(curr.required);
        const readonlyDiff = Boolean(prevAny.readonly ?? prevAny.readOnly) !== Boolean(currAny.readonly ?? currAny.readOnly);
        const hiddenDiff = Boolean(prev.hidden) !== Boolean(curr.hidden);
        const optionsDiff = safeStringify(prev.options) !== safeStringify(curr.options);
        const defaultDiff = safeStringify(prev.defaultValue) !== safeStringify(curr.defaultValue);
        const placeholderDiff = (prevAny.placeholder || '') !== (currAny.placeholder || '');
        const helperTextDiff = (prevAny.helperText || '') !== (currAny.helperText || '');
        const tooltipDiff = (prevAny.tooltip || '') !== (currAny.tooltip || '');
        const formulaDiff = (prevAny.formula || prevAny.expression || '') !== (currAny.formula || currAny.expression || '');
        const groupDiff = (prev._parentGroupLabel || '') !== (curr._parentGroupLabel || '');
        const tabDiff = (prevAny.tabId || '') !== (currAny.tabId || '');
        const widthDiff = (prevAny.colSpan ?? prevAny.width ?? '') !== (currAny.colSpan ?? currAny.width ?? '');
        const posDiff =
          (prevAny.rowIndex ?? null) !== (currAny.rowIndex ?? null) ||
          (prevAny.startCol ?? null) !== (currAny.startCol ?? null);
        const visibilityDiff =
          safeStringify(prevAny.visibilityRules ?? prevAny.conditions) !==
          safeStringify(currAny.visibilityRules ?? currAny.conditions);
        const lookupDiff =
          (prevAny.lookupModuleId || prevAny.targetModuleId || '') !==
            (currAny.lookupModuleId || currAny.targetModuleId || '') ||
          (prevAny.displayField || '') !== (currAny.displayField || '');
        const sensitiveDiff = Boolean(prevAny.isSensitive) !== Boolean(currAny.isSensitive);
        const collapsibleDiff =
          Boolean(prevAny.collapsible) !== Boolean(currAny.collapsible) ||
          Boolean(prevAny.defaultCollapsed) !== Boolean(currAny.defaultCollapsed);
        const validationDiff = safeStringify(prevAny.validation) !== safeStringify(currAny.validation);
        const formatDiff =
          safeStringify([prevAny.min, prevAny.max, prevAny.step, prevAny.currency, prevAny.format, prevAny.precision]) !==
          safeStringify([currAny.min, currAny.max, currAny.step, currAny.currency, currAny.format, currAny.precision]);
        const styleDiff =
          (prevAny.iconName || '') !== (currAny.iconName || '') ||
          (prevAny.variant || '') !== (currAny.variant || '') ||
          (prevAny.density || '') !== (currAny.density || '');

        const changeReasons: string[] = [];
        if (typeDiff) changeReasons.push(`Type: ${prev.type} → ${curr.type}`);
        if (nameDiff) changeReasons.push(`Key: ${prevName} → ${currName}`);
        if (labelDiff) changeReasons.push(`Label: "${prev.label}" → "${curr.label}"`);
        if (requiredDiff) changeReasons.push(curr.required ? 'Made required' : 'Made optional');
        if (readonlyDiff) changeReasons.push((currAny.readonly ?? currAny.readOnly) ? 'Made read-only' : 'Made editable');
        if (hiddenDiff) changeReasons.push(curr.hidden ? 'Hidden by default' : 'Shown by default');
        if (optionsDiff) {
          const prevOpts = Array.isArray(prev.options) ? prev.options : [];
          const currOpts = Array.isArray(curr.options) ? curr.options : [];
          const prevStrs = new Set(prevOpts.map((o: any) => (typeof o === 'string' ? o : o?.label || o?.value || safeStringify(o))));
          const currStrs = new Set(currOpts.map((o: any) => (typeof o === 'string' ? o : o?.label || o?.value || safeStringify(o))));
          const addedOpts = [...currStrs].filter(x => !prevStrs.has(x));
          const removedOpts = [...prevStrs].filter(x => !currStrs.has(x));
          const parts: string[] = [];
          if (addedOpts.length > 0) parts.push(`added ${addedOpts.slice(0, 3).map(o => `"${o}"`).join(', ')}`);
          if (removedOpts.length > 0) parts.push(`removed ${removedOpts.slice(0, 3).map(o => `"${o}"`).join(', ')}`);
          changeReasons.push(parts.length > 0 ? `Options updated (${parts.join('; ')})` : 'Options updated');
        }
        if (defaultDiff) changeReasons.push(`Default value: ${shortVal(prev.defaultValue)} → ${shortVal(curr.defaultValue)}`);
        if (placeholderDiff) changeReasons.push(`Placeholder: ${shortVal(currAny.placeholder)}`);
        if (helperTextDiff) changeReasons.push(`Helper text: ${shortVal(currAny.helperText)}`);
        if (tooltipDiff) changeReasons.push(`Tooltip updated`);
        if (formulaDiff) changeReasons.push(`Formula updated`);
        if (groupDiff) {
          changeReasons.push(curr._parentGroupLabel ? `Moved into "${curr._parentGroupLabel}"` : `Moved out of "${prev._parentGroupLabel}"`);
        }
        if (tabDiff) {
          const nextTab = tabLabelMap.get(currAny.tabId) || currAny.tabId || 'default';
          changeReasons.push(`Moved to tab "${nextTab}"`);
        }
        if (widthDiff) changeReasons.push(`Width: ${prevAny.colSpan ?? prevAny.width ?? 'auto'} → ${currAny.colSpan ?? currAny.width ?? 'auto'}`);
        if (posDiff && !groupDiff && !tabDiff) changeReasons.push('Repositioned in layout');
        if (visibilityDiff) changeReasons.push('Conditional visibility rules updated');
        if (lookupDiff) changeReasons.push('Lookup / reference configuration updated');
        if (sensitiveDiff) changeReasons.push(currAny.isSensitive ? 'Marked sensitive' : 'Unmarked sensitive');
        if (collapsibleDiff) changeReasons.push('Collapsible behavior updated');
        if (validationDiff) changeReasons.push('Validation constraints updated');
        if (formatDiff) changeReasons.push('Format / range settings updated');
        if (styleDiff) changeReasons.push('Appearance / icon settings updated');

        // Catch-all for any other property changed on the field
        if (changeReasons.length === 0) {
          const allKeys = new Set([...Object.keys(prevAny), ...Object.keys(currAny)]);
          const otherChangedKeys: string[] = [];
          allKeys.forEach(k => {
            if (INTERNAL_DIFF_KEYS.has(k)) return;
            if (safeStringify(prevAny[k]) !== safeStringify(currAny[k])) {
              otherChangedKeys.push(k);
            }
          });
          if (otherChangedKeys.length > 0) {
            changeReasons.push(`Updated ${otherChangedKeys.slice(0, 4).join(', ')}`);
          }
        }

        if (changeReasons.length > 0) {
          let riskLevel: 'safe' | 'warning' | 'critical' = 'safe';
          let riskMessage = 'Safe configuration update.';
          let suggestedSql = `-- Metadata update for ${col}`;

          if (!isContainer && typeDiff) {
            riskLevel = 'critical';
            riskMessage = `Data type changed from ${prev.type} to ${curr.type}. Existing values may need conversion.`;
            const sqlType = mapFieldTypeToSql(curr.type);
            suggestedSql = `ALTER TABLE ${tbl} ALTER COLUMN ${col} TYPE ${sqlType} USING ${col}::${sqlType.split(' ')[0]};`;
          } else if (!isContainer && nameDiff) {
            riskLevel = 'warning';
            riskMessage = `Column key renamed from ${prevName} to ${currName}.`;
            suggestedSql = `ALTER TABLE ${tbl} RENAME COLUMN ${prevCol} TO ${col};`;
          } else if (!isContainer && requiredDiff && curr.required) {
            riskLevel = 'warning';
            riskMessage = 'Field made required. Existing empty records should be reviewed.';
            suggestedSql = `ALTER TABLE ${tbl} ALTER COLUMN ${col} SET NOT NULL;`;
          }

          diffs.push({
            type: nameDiff ? 'renamed' : 'modified',
            fieldId: curr.id,
            fieldName: currName,
            fieldLabel: curr.label || currName,
            oldField: prev,
            newField: curr,
            details: changeReasons.join(', '),
            riskLevel,
            riskMessage,
            suggestedSql
          });
        }
      }
    });

    baseList.forEach(prev => {
      if (!compareMap.has(prev.id)) {
        const prevName = String(prev.name || prev.label || prev.id || 'column');
        const col = prevName.toLowerCase().replace(/\s+/g, '_');
        const isContainer = Boolean(prev._isContainer);
        diffs.push({
          type: 'removed',
          fieldId: prev.id,
          fieldName: prevName,
          fieldLabel: prev.label || prevName,
          oldField: prev,
          details: `Removed ${isContainer ? (prev.type || 'container') : `${prev.type} field`}${prev._parentGroupLabel ? ` from "${prev._parentGroupLabel}"` : ''}`,
          riskLevel: isContainer ? 'safe' : (softDelete ? 'warning' : 'critical'),
          riskMessage: isContainer
            ? 'Layout container removed.'
            : softDelete
            ? 'Data will be safely archived (_deprecated_*) without permanent loss.'
            : 'Column and its stored data will be permanently dropped.',
          suggestedSql: isContainer
            ? `-- Layout container removed: ${prev.label || prevName}`
            : softDelete
            ? `ALTER TABLE ${tbl} RENAME COLUMN ${col} TO _deprecated_${col}_${Date.now().toString(36)};`
            : `ALTER TABLE ${tbl} DROP COLUMN IF EXISTS ${col} CASCADE;`
        });
      }
    });

    return diffs;
  },

  computeSectionChanges(
    prevState: Partial<ModuleVersionSnapshotState> | null | undefined,
    nextState: Partial<ModuleVersionSnapshotState> | null | undefined
  ): string[] {
    if (!prevState || !nextState) return [];
    const changes: string[] = [];
    const pushUnique = (msg: string) => {
      if (msg && !changes.includes(msg)) changes.push(msg);
    };

    // 1. Tabs diff (specific)
    if (Array.isArray(prevState.tabs) && Array.isArray(nextState.tabs)) {
      const prevMap = new Map(prevState.tabs.map((t: any) => [t.id, t]));
      const nextMap = new Map(nextState.tabs.map((t: any) => [t.id, t]));
      nextState.tabs.forEach((t: any, idx: number) => {
        const p = prevMap.get(t.id);
        const label = t.label || t.name || t.id;
        if (!p) {
          pushUnique(`Added tab "${label}"`);
        } else {
          const prevLabel = p.label || p.name || p.id;
          if (prevLabel !== label) {
            pushUnique(`Renamed tab "${prevLabel}" to "${label}"`);
          }
          if ((p.iconName || '') !== (t.iconName || '')) {
            pushUnique(`Changed icon on tab "${label}"`);
          }
          if (Boolean(p.hidden) !== Boolean(t.hidden)) {
            pushUnique(t.hidden ? `Hid tab "${label}"` : `Made tab "${label}" visible`);
          }
          if (canonicalStringify(p.visibilityRules ?? null) !== canonicalStringify(t.visibilityRules ?? null)) {
            pushUnique(`Updated visibility rules on tab "${label}"`);
          }
          const prevIdx = prevState.tabs!.findIndex((x: any) => x.id === t.id);
          if (prevIdx !== -1 && prevIdx !== idx && prevState.tabs!.length === nextState.tabs!.length) {
            pushUnique(`Reordered tabs (moved "${label}")`);
          }
        }
      });
      prevState.tabs.forEach((t: any) => {
        if (!nextMap.has(t.id)) pushUnique(`Removed tab "${t.label || t.name || t.id}"`);
      });
    }

    // 2. Forms diff (specific — compare only user-editable form content, ignoring timestamps/versions/key order)
    if (Array.isArray(prevState.forms) && Array.isArray(nextState.forms)) {
      const prevMap = new Map(prevState.forms.map((f: any) => [f.id, f]));
      const nextMap = new Map(nextState.forms.map((f: any) => [f.id, f]));
      nextState.forms.forEach((f: any) => {
        const p = prevMap.get(f.id);
        const formName = f.name || f.title || 'Untitled Form';
        if (!p) {
          pushUnique(`Added form "${formName}"`);
        } else if (canonicalStringify(pickFormContent(p)) !== canonicalStringify(pickFormContent(f))) {
          const details: string[] = [];
          if ((p.name || p.title) !== formName) {
            details.push(`renamed from "${p.name || p.title}"`);
          }
          if ((p.description || '') !== (f.description || '')) {
            details.push('updated description');
          }
          if (Boolean(p.isMultistep) !== Boolean(f.isMultistep)) {
            details.push(f.isMultistep ? 'enabled multistep' : 'disabled multistep');
          }
          if (Boolean(p.isPublic) !== Boolean(f.isPublic)) {
            details.push(f.isPublic ? 'made public' : 'made private');
          }
          if (canonicalStringify(p.fields ?? []) !== canonicalStringify(f.fields ?? [])) {
            const pFields: any[] = Array.isArray(p.fields) ? p.fields : [];
            const nFields: any[] = Array.isArray(f.fields) ? f.fields : [];
            const pIds = new Set(pFields.map((x: any) => x?.id || x?.fieldId));
            const nIds = new Set(nFields.map((x: any) => x?.id || x?.fieldId));
            const addedF = nFields.filter((x: any) => !pIds.has(x?.id || x?.fieldId)).map((x: any) => x?.label || x?.name).filter(Boolean);
            const removedF = pFields.filter((x: any) => !nIds.has(x?.id || x?.fieldId)).map((x: any) => x?.label || x?.name).filter(Boolean);
            if (addedF.length > 0) details.push(`added ${addedF.slice(0, 3).join(', ')}`);
            if (removedF.length > 0) details.push(`removed ${removedF.slice(0, 3).join(', ')}`);
            if (addedF.length === 0 && removedF.length === 0) details.push('updated form fields/layout');
          }
          if (canonicalStringify(p.steps ?? []) !== canonicalStringify(f.steps ?? [])) {
            details.push('updated form steps');
          }
          if (canonicalStringify(p.settings ?? null) !== canonicalStringify(f.settings ?? null)) {
            details.push('updated form settings');
          }
          if (details.length > 0) {
            pushUnique(`Updated form "${formName}" (${details.join('; ')})`);
          }
        }
      });
      prevState.forms.forEach((f: any) => {
        if (!nextMap.has(f.id)) pushUnique(`Removed form "${f.name || f.title || f.id}"`);
      });
    }

    // 3. Validation rules diff (specific)
    if (Array.isArray(prevState.validationRules) && Array.isArray(nextState.validationRules)) {
      const prevMap = new Map(prevState.validationRules.map((r: any) => [r.id, r]));
      const nextMap = new Map(nextState.validationRules.map((r: any) => [r.id, r]));
      nextState.validationRules.forEach((r: any) => {
        const p = prevMap.get(r.id);
        const rName = r.name || r.title || 'Rule';
        if (!p) {
          pushUnique(`Added validation rule "${rName}"`);
        } else if (canonicalStringify(p) !== canonicalStringify(r)) {
          const details: string[] = [];
          if (Boolean(p.enabled ?? true) !== Boolean(r.enabled ?? true)) {
            details.push((r.enabled ?? true) ? 'enabled' : 'disabled');
          }
          if ((p.severity || '') !== (r.severity || '')) {
            details.push(`severity set to ${r.severity}`);
          }
          if ((p.message || p.errorMessage || '') !== (r.message || r.errorMessage || '')) {
            details.push('updated message');
          }
          if (canonicalStringify(p.conditions ?? p.expression) !== canonicalStringify(r.conditions ?? r.expression)) {
            details.push('updated condition');
          }
          pushUnique(
            details.length > 0
              ? `Updated validation rule "${rName}" (${details.join(', ')})`
              : `Updated validation rule "${rName}"`
          );
        }
      });
      prevState.validationRules.forEach((r: any) => {
        if (!nextMap.has(r.id)) pushUnique(`Removed validation rule "${r.name || r.title || r.id}"`);
      });
    }

    // 4. Workflows diff (compare only user-editable workflow content, ignoring timestamps/versions/key order)
    if (Array.isArray(prevState.workflows) && Array.isArray(nextState.workflows)) {
      const prevWf = prevState.workflows[0];
      const nextWf = nextState.workflows[0];
      if (canonicalStringify(pickWorkflowContent(prevWf)) !== canonicalStringify(pickWorkflowContent(nextWf))) {
        const prevNodes: any[] = prevWf?.nodes || [];
        const nextNodes: any[] = nextWf?.nodes || [];
        const prevNodeMap = new Map(prevNodes.map((n: any) => [n.id, n]));
        const nextNodeMap = new Map(nextNodes.map((n: any) => [n.id, n]));
        const addedStages = nextNodes.filter((n: any) => !prevNodeMap.has(n.id)).map((n: any) => n.name || n.label || n.data?.label).filter(Boolean);
        const removedStages = prevNodes.filter((n: any) => !nextNodeMap.has(n.id)).map((n: any) => n.name || n.label || n.data?.label).filter(Boolean);
        if (addedStages.length > 0) pushUnique(`Added workflow stage${addedStages.length > 1 ? 's' : ''}: ${addedStages.join(', ')}`);
        if (removedStages.length > 0) pushUnique(`Removed workflow stage${removedStages.length > 1 ? 's' : ''}: ${removedStages.join(', ')}`);
        let stageConfigChanged = false;
        nextNodes.forEach((n: any) => {
          const p = prevNodeMap.get(n.id);
          if (!p) return;
          const pLabel = p.name || p.label || p.data?.label || '';
          const nLabel = n.name || n.label || n.data?.label || '';
          if (pLabel && nLabel && pLabel !== nLabel) {
            pushUnique(`Renamed workflow stage "${pLabel}" to "${nLabel}"`);
          } else if (canonicalStringify(p) !== canonicalStringify(n)) {
            stageConfigChanged = true;
          }
        });
        const prevEdges: any[] = prevWf?.edges || [];
        const nextEdges: any[] = nextWf?.edges || [];
        if (canonicalStringify(prevEdges) !== canonicalStringify(nextEdges)) {
          const delta = nextEdges.length - prevEdges.length;
          if (delta > 0) pushUnique(`Added ${delta} workflow transition${delta > 1 ? 's' : ''}`);
          else if (delta < 0) pushUnique(`Removed ${Math.abs(delta)} workflow transition${Math.abs(delta) > 1 ? 's' : ''}`);
          else pushUnique('Updated workflow transition rules');
        } else if (stageConfigChanged && addedStages.length === 0 && removedStages.length === 0) {
          pushUnique('Updated workflow stage configuration');
        } else if ((prevWf?.name || '') !== (nextWf?.name || '')) {
          pushUnique(`Renamed workflow to "${nextWf?.name}"`);
        }
      }
    }

    // 5. Module settings diff
    if (prevState.moduleSettings && nextState.moduleSettings) {
      const p: any = prevState.moduleSettings;
      const n: any = nextState.moduleSettings;
      if (p.name !== n.name) pushUnique(`Renamed module from "${p.name}" to "${n.name}"`);
      if ((p.description || '') !== (n.description || '')) pushUnique('Updated module description');
      if ((p.iconName || '') !== (n.iconName || '')) pushUnique(`Changed module icon to "${n.iconName}"`);
      if ((p.category || '') !== (n.category || '')) pushUnique(`Changed module category to "${n.category}"`);
      if ((p.recordKeyPrefix || '') !== (n.recordKeyPrefix || '')) {
        pushUnique(`Changed record key prefix to "${n.recordKeyPrefix || 'none'}"`);
      }
      if ((p.recordKeySuffix || '') !== (n.recordKeySuffix || '')) {
        pushUnique(`Changed record key suffix to "${n.recordKeySuffix || 'none'}"`);
      }
      if ((p.titleFieldId || '') !== (n.titleFieldId || '')) pushUnique('Changed record title field');
      if (canonicalStringify(p.subtitleFieldIds ?? []) !== canonicalStringify(n.subtitleFieldIds ?? [])) pushUnique('Updated record subtitle fields');
      if ((p.type || '') !== (n.type || '')) pushUnique(`Changed module classification to ${n.type}`);
      if ((p.status || '') !== (n.status || '')) pushUnique(`Changed module status to ${n.status}`);
      if (canonicalStringify(p.headerMetrics ?? []) !== canonicalStringify(n.headerMetrics ?? [])) pushUnique('Updated list header KPI metrics');
      if (canonicalStringify(p.recordHeaderMetrics ?? []) !== canonicalStringify(n.recordHeaderMetrics ?? [])) pushUnique('Updated record header KPI metrics');
      if ((p.schedulingRole || '') !== (n.schedulingRole || '')) pushUnique(`Changed scheduling role to ${n.schedulingRole || 'none'}`);
    }

    // 6. Interface settings diff (master & detail views)
    if (prevState.interfaceSettings && nextState.interfaceSettings) {
      const pm: any = prevState.interfaceSettings.master || {};
      const nm: any = prevState.interfaceSettings.master || {};
      const pd: any = prevState.interfaceSettings.detail || {};
      const nd: any = prevState.interfaceSettings.detail || {};
      if (pm.layoutType !== nm.layoutType) pushUnique(`Changed list view layout from ${pm.layoutType} to ${nm.layoutType}`);
      if (pd.layoutType !== nd.layoutType) pushUnique(`Changed detail view layout from ${pd.layoutType} to ${nd.layoutType}`);
      if (canonicalStringify(pm.columns ?? []) !== canonicalStringify(nm.columns ?? [])) pushUnique('Updated list view columns');
      if (canonicalStringify(pm.formattingRules ?? []) !== canonicalStringify(nm.formattingRules ?? [])) {
        pushUnique('Updated conditional formatting rules');
      }
      if ((pm.density || '') !== (nm.density || '')) pushUnique(`Changed list density to ${nm.density}`);
      if ((pd.density || '') !== (nd.density || '')) pushUnique(`Changed detail view density to ${nd.density}`);
      if (Boolean(pd.showTabIcons) !== Boolean(nd.showTabIcons)) {
        pushUnique(nd.showTabIcons ? 'Enabled tab icons' : 'Disabled tab icons');
      }
    }

    // 7. Field security diff
    if (prevState.fieldSecurity && nextState.fieldSecurity) {
      if (canonicalStringify(prevState.fieldSecurity) !== canonicalStringify(nextState.fieldSecurity)) {
        const changedFields = new Set<string>();
        const allKeys = new Set([...Object.keys(prevState.fieldSecurity), ...Object.keys(nextState.fieldSecurity)]);
        allKeys.forEach(k => {
          if (canonicalStringify((prevState.fieldSecurity as any)[k]) !== canonicalStringify((nextState.fieldSecurity as any)[k])) {
            changedFields.add(k);
          }
        });
        pushUnique(
          changedFields.size > 0
            ? `Updated field-level permissions & masking on ${changedFields.size} field${changedFields.size === 1 ? '' : 's'}`
            : 'Updated field-level permissions & masking'
        );
      }
    }

    // 8. Connector mappings & data population rules
    if (prevState.connectorMappings || nextState.connectorMappings) {
      if (canonicalStringify(prevState.connectorMappings || []) !== canonicalStringify(nextState.connectorMappings || [])) {
        pushUnique('Updated connector mappings');
      }
    }
    if (prevState.dataPopulationRules || nextState.dataPopulationRules) {
      if (canonicalStringify(prevState.dataPopulationRules || []) !== canonicalStringify(nextState.dataPopulationRules || [])) {
        pushUnique('Updated data population rules');
      }
    }

    // 9. Access control
    if (prevState.accessControl || nextState.accessControl) {
      if (canonicalStringify(prevState.accessControl || null) !== canonicalStringify(nextState.accessControl || null)) {
        pushUnique('Updated module access control permissions');
      }
    }

    return changes;
  },

  generateForwardMigrationSql(
    baseFields: Field[],
    targetFields: Field[],
    moduleName: string,
    moduleId: string,
    fromVersion: string,
    toVersion: string,
    softDeleteDropped = true
  ): string {
    const diffs = this.computeDiff(baseFields, targetFields, { moduleName, softDeleteDropped });
    const lines: string[] = [
      `-- AURORA SCHEMA MIGRATION: ${moduleName} (${fromVersion} -> ${toVersion})`,
      `-- Generated: ${new Date().toISOString()}`,
      `-- Changes: ${diffs.length}`,
      ``,
      `BEGIN;`,
      ``,
      `INSERT INTO _aurora_schema_versions (module_id, version_tag, applied_at)`,
      `VALUES ('${moduleId}', '${toVersion}', NOW())`,
      `ON CONFLICT (module_id, version_tag) DO NOTHING;`,
      ``
    ];

    if (diffs.length === 0) {
      lines.push(`-- No structural table alterations required (metadata/UI update only).`);
    } else {
      diffs.forEach((d: VersionFieldDiff) => {
        if (d.suggestedSql) {
          lines.push(`-- [${d.type.toUpperCase()}] ${d.fieldLabel} (${d.fieldName})`);
          lines.push(d.suggestedSql);
          lines.push(``);
        }
      });
    }

    lines.push(`COMMIT;`);
    return lines.join('\n');
  },

  generateDownMigrationSql(currentFields: Field[], targetFields: Field[], moduleName: string): string {
    const diffs = this.computeDiff(currentFields, targetFields, { moduleName, softDeleteDropped: true });
    const tbl = String(moduleName || 'module').toLowerCase().replace(/\s+/g, '_') + '_tbl';
    const lines: string[] = [
      `-- AURORA ROLLBACK MIGRATION: ${moduleName}`,
      `-- Generated: ${new Date().toISOString()}`,
      `-- Restorations: ${diffs.length}`,
      ``,
      `BEGIN;`,
      ``
    ];

    if (diffs.length === 0) {
      lines.push('-- No physical database schema changes required for rollback.');
    } else {
      diffs.forEach((d: VersionFieldDiff) => {
        const col = (d.newField?.name || d.oldField?.name || d.fieldName || 'field')
          .toLowerCase()
          .replace(/\s+/g, '_');
        if (d.type === 'added') {
          lines.push(`-- Restore '${d.fieldLabel}'`);
          lines.push(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS ${col} ${mapFieldTypeToSql(d.newField?.type)};`);
        } else if (d.type === 'removed') {
          lines.push(`-- Archive newer column '${d.fieldLabel}'`);
          lines.push(`ALTER TABLE ${tbl} RENAME COLUMN ${col} TO _deprecated_${col}_${Date.now().toString(36)};`);
        } else if (d.type === 'modified' && d.oldField?.type !== d.newField?.type && d.newField?.type) {
          const sqlColType = mapFieldTypeToSql(d.newField.type);
          lines.push(`-- Revert '${col}' type to ${d.newField.type}`);
          lines.push(`ALTER TABLE ${tbl} ALTER COLUMN ${col} TYPE ${sqlColType} USING ${col}::${sqlColType.split(' ')[0]};`);
        }
        lines.push('');
      });
    }

    lines.push('COMMIT;');
    return lines.join('\n');
  },

  buildLocalCommitSummary(params: {
    moduleName: string;
    diffs: VersionFieldDiff[];
    sectionChanges?: string[];
    isRollback?: boolean;
    rollbackTargetVersion?: string;
  }): AICommitResult {
    const { moduleName, diffs, sectionChanges = [], isRollback, rollbackTargetVersion } = params;
    if (isRollback && rollbackTargetVersion) {
      return {
        title: `Rollback to ${rollbackTargetVersion}`,
        summary: [`Restored ${moduleName} to snapshot ${rollbackTargetVersion}.`],
        releaseNotes: `Rolled back ${moduleName} to ${rollbackTargetVersion}.`,
        aiGenerated: false
      };
    }

    const added = diffs.filter(d => d.type === 'added');
    const modified = diffs.filter(d => d.type === 'modified' || d.type === 'renamed');
    const removed = diffs.filter(d => d.type === 'removed');

    const titleParts: string[] = [];
    if (added.length === 1) titleParts.push(`Add ${added[0].fieldLabel}`);
    else if (added.length > 1) titleParts.push(`Add ${added.length} fields`);
    if (modified.length === 1) titleParts.push(`update ${modified[0].fieldLabel}`);
    else if (modified.length > 1) titleParts.push(`update ${modified.length} fields`);
    if (removed.length === 1) titleParts.push(`remove ${removed[0].fieldLabel}`);
    else if (removed.length > 1) titleParts.push(`remove ${removed.length} fields`);
    if (titleParts.length === 0 && sectionChanges.length > 0) {
      titleParts.push(`Update ${sectionChanges.slice(0, 2).join(' & ')}`);
    }

    const rawTitle = titleParts.length > 0 ? titleParts.join(', ') : `Update ${moduleName}`;
    const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);

    const summary: string[] = [];
    if (added.length > 0) {
      summary.push(`Added ${added.map(d => d.fieldLabel).slice(0, 4).join(', ')}${added.length > 4 ? ` and ${added.length - 4} more` : ''}.`);
    }
    if (modified.length > 0) {
      summary.push(`Updated ${modified.map(d => d.fieldLabel).slice(0, 4).join(', ')}.`);
    }
    if (removed.length > 0) {
      summary.push(`Removed ${removed.map(d => d.fieldLabel).slice(0, 4).join(', ')}.`);
    }
    if (sectionChanges.length > 0) {
      summary.push(`Updated ${sectionChanges.join(', ').toLowerCase()}.`);
    }
    if (summary.length === 0) {
      summary.push(`Saved current ${moduleName} layout and configuration.`);
    }

    return {
      title: title.slice(0, 72),
      summary,
      releaseNotes: summary.join(' '),
      aiGenerated: false
    };
  },

  async generateAICommit(params: {
    moduleId: string;
    moduleName: string;
    fromVersion: string;
    toVersion: string;
    mode?: 'commit' | 'release';
    diffs: VersionFieldDiff[];
    sectionChanges?: string[];
    isRollback?: boolean;
    rollbackTargetVersion?: string;
  }): Promise<AICommitResult> {
    const fallback = this.buildLocalCommitSummary(params);
    try {
      const headers = await resolveAuthHeaders();
      if (!headers['x-tenant-id'] || !headers['Authorization']) {
        return fallback;
      }
      const res = await fetch(`${API_BASE_URL}/api/data/modules/${params.moduleId}/generate-commit`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          moduleName: params.moduleName,
          fromVersion: params.fromVersion,
          toVersion: params.toVersion,
          mode: params.mode || 'commit',
          diffs: params.diffs.map(d => ({
            type: d.type,
            fieldName: d.fieldName,
            fieldLabel: d.fieldLabel,
            details: d.details
          })),
          sectionChanges: params.sectionChanges || [],
          isRollback: params.isRollback || false,
          rollbackTargetVersion: params.rollbackTargetVersion || ''
        })
      });
      if (!res.ok) return fallback;
      const data = await res.json();
      if (data && data.title) {
        return {
          title: data.title,
          summary: Array.isArray(data.summary) ? data.summary : fallback.summary,
          releaseNotes: data.releaseNotes || fallback.releaseNotes,
          aiGenerated: Boolean(data.aiGenerated)
        };
      }
      return fallback;
    } catch {
      return fallback;
    }
  },

  async saveDraftToBackend(params: {
    moduleId: string;
    draftConfig: ModuleVersionSnapshotState;
    versionId?: string;
    versionTag?: string;
  }): Promise<boolean> {
    try {
      const headers = await resolveAuthHeaders();
      if (!headers['x-tenant-id'] || !headers['Authorization']) return false;
      const res = await fetch(`${API_BASE_URL}/api/data/modules/${params.moduleId}/draft`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          draftConfig: params.draftConfig,
          versionId: params.versionId,
          versionTag: params.versionTag
        })
      });
      return res.ok;
    } catch (err) {
      console.warn('[versionControlService] saveDraftToBackend error:', err);
      return false;
    }
  },

  async promoteVersionToBackend(params: {
    moduleId: string;
    snapshot: ModuleVersionSnapshotState;
    versionId: string;
    versionTag: string;
    syncDraft?: boolean;
  }): Promise<{ success: boolean; module?: any; error?: string }> {
    try {
      const headers = await resolveAuthHeaders();
      const res = await fetch(`${API_BASE_URL}/api/data/modules/${params.moduleId}/promote`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          snapshot: params.snapshot,
          versionId: params.versionId,
          versionTag: params.versionTag,
          syncDraft: params.syncDraft ?? true
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return { success: false, error: errData.error || 'Failed to promote version' };
      }
      const data = await res.json();
      return { success: true, module: data.module };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error promoting version' };
    }
  },

  createSnapshot(params: {
    moduleId: string;
    moduleName: string;
    versionTag: string;
    name: string;
    description?: string;
    commitSummary?: string[];
    aiGenerated?: boolean;
    isGeneratingAI?: boolean;
    author?: string;
    authorId?: string;
    isDeployed?: boolean;
    isRollback?: boolean;
    rollbackFromVersion?: string;
    rollbackTargetVersion?: string;
    state: ModuleVersionSnapshotState;
    migrationSql?: string;
    downMigrationSql?: string;
    previousFields?: Field[];
    sectionChanges?: string[];
  }): ModuleVersionSnapshot {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    const diffs: VersionFieldDiff[] = params.previousFields
      ? this.computeDiff(params.previousFields, params.state.layout)
      : [];

    const isDeployed = params.isDeployed ?? false;
    const now = new Date().toISOString();

    const newSnapshot: ModuleVersionSnapshot = {
      id: 'ver_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36),
      moduleId: params.moduleId,
      moduleName: params.moduleName,
      versionTag: params.versionTag.startsWith('v') ? params.versionTag : 'v' + params.versionTag,
      name: params.name,
      description: params.description || '',
      commitSummary: params.commitSummary || [],
      aiGenerated: params.aiGenerated ?? false,
      isGeneratingAI: params.isGeneratingAI ?? false,
      author: params.author || 'Admin',
      authorId: params.authorId,
      createdAt: now,
      isDeployed,
      deployedAt: isDeployed ? now : undefined,
      isRollback: params.isRollback ?? false,
      rollbackFromVersion: params.rollbackFromVersion,
      rollbackTargetVersion: params.rollbackTargetVersion,
      snapshot: JSON.parse(JSON.stringify(params.state)),
      migrationSql: params.migrationSql,
      downMigrationSql: params.downMigrationSql,
      sectionChanges: params.sectionChanges || [],
      changesSummary: {
        added: diffs.filter((d: VersionFieldDiff) => d.type === 'added').length,
        removed: diffs.filter((d: VersionFieldDiff) => d.type === 'removed').length,
        modified: diffs.filter((d: VersionFieldDiff) => d.type === 'modified' || d.type === 'renamed').length,
        total: diffs.length
      }
    };

    const normalizedList = isDeployed
      ? list.map(v => (v.moduleId === params.moduleId && v.isDeployed ? { ...v, isDeployed: false } : v))
      : list;

    const updated = [newSnapshot, ...normalizedList];
    this.saveAll(updated);
    return newSnapshot;
  },

  seedInitialVersionIfEmpty(
    moduleId: string,
    moduleName: string,
    state: ModuleVersionSnapshotState,
    initialTag = 'v1.0'
  ): ModuleVersionSnapshot {
    const existing = this.getVersions(moduleId);
    if (existing.length > 0) {
      return existing[0];
    }

    return this.createSnapshot({
      moduleId,
      moduleName,
      versionTag: initialTag,
      name: 'Initial module baseline',
      description: 'Initial live module schema and configuration.',
      commitSummary: [`Captured initial baseline for ${moduleName}.`],
      aiGenerated: false,
      author: 'System',
      isDeployed: true,
      state
    });
  },

  deleteVersion(versionId: string): boolean {
    const list: ModuleVersionSnapshot[] = this.getAllVersions();
    const updated = list.filter((v: ModuleVersionSnapshot) => v.id !== versionId);
    this.saveAll(updated);
    return true;
  },

  subscribe(callback: Listener): () => void {
    listeners.add(callback);
    return () => {
      listeners.delete(callback);
    };
  }
};
