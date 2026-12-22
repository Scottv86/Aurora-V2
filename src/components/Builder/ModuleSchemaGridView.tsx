import React, { useState, useMemo } from 'react';
import {
  Search,
  Copy,
  Check,
  Trash2,
  Upload,
  Network,
  AlertTriangle,
  Database,
  Lock,
  Plus,
  Download,
  Code2,
  Eye,
  EyeOff,
  Shield,
  ArrowRight,
  ArrowLeft,
  Key,
  Table2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../UI/AuroraModal';

interface ModuleSchemaGridViewProps {
  moduleId?: string;
  moduleName?: string;
  recordKeyPrefix?: string;
  nextKeyNumber?: number;
  fields: any[];
  tabs?: Array<{ id: string; label: string }>;
  modules?: any[];
  validationRules?: any[];
  forms?: any[];
  workflow?: any;
  lockedFieldIds?: string[];
  coreExtensionOnly?: boolean;
  onAddField?: (newField: { label: string; type: string; tabId?: string; required?: boolean }) => void;
  onUpdateField: (fieldId: string, updates: Record<string, any>) => void;
  onDeleteField: (fieldId: string) => void;
  onBulkDeleteFields?: (fieldIds: string[]) => void;
  onOpenCsvImporter?: () => void;
  onOpenRelationshipMap?: () => void;
}

const NON_DATA_TYPES = new Set([
  'heading',
  'divider',
  'spacer',
  'alert',
  'fieldGroup',
  'repeatableGroup',
  'group',
  'card',
  'accordion',
  'tabs_nested',
  'stepper',
  'timeline',
]);

const RELATIONSHIP_TYPES = new Set([
  'lookup',
  'relation',
  'sub_module',
  'submodule',
  'relationship_m2m',
  'rollup',
  'party',
  'linked_records',
  'module_link',
]);

const CALCULATED_TYPES = new Set(['calculation', 'formula', 'rollup', 'autonumber', 'ai_summary', 'global_metric']);

const FIELD_TYPE_OPTIONS = [
  { id: 'text', label: 'Short Text' },
  { id: 'longText', label: 'Long Text' },
  { id: 'textarea', label: 'Paragraph' },
  { id: 'number', label: 'Number' },
  { id: 'currency', label: 'Currency' },
  { id: 'date', label: 'Date' },
  { id: 'time', label: 'Time' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'url', label: 'URL' },
  { id: 'address', label: 'Address' },
  { id: 'select', label: 'Dropdown' },
  { id: 'radio', label: 'Radio Buttons' },
  { id: 'checkbox', label: 'Checkbox' },
  { id: 'checkboxGroup', label: 'Checkbox Group' },
  { id: 'toggle', label: 'Toggle' },
  { id: 'user', label: 'User' },
  { id: 'multi_user', label: 'Multi-User' },
  { id: 'party', label: 'People & Organisations' },
  { id: 'global_list', label: 'Global List' },
  { id: 'lookup', label: 'Record Lookup' },
  { id: 'sub_module', label: 'Sub-Module (1:N)' },
  { id: 'relationship_m2m', label: 'Related (M:M)' },
  { id: 'rollup', label: 'Rollup' },
  { id: 'calculation', label: 'Calculation' },
  { id: 'autonumber', label: 'Auto-Number' },
  { id: 'file', label: 'File Upload' },
  { id: 'signature', label: 'Signature' },
  { id: 'rating', label: 'Rating' },
  { id: 'tag', label: 'Tags' },
];

const SYSTEM_META_FIELDS = [
  { id: '_record_key', label: 'Record Key', type: 'autonumber', description: 'Auto-generated unique record identifier' },
  { id: 'status', label: 'Status', type: 'workflow', description: 'Driven automatically by the linked Lifecycle Workflow' },
  { id: 'assigneeId', label: 'Assignee', type: 'user', description: 'Primary owner assigned to this record' },
  { id: 'participantIds', label: 'Participants', type: 'multi_user', description: 'Watchers and collaborators on this record' },
  { id: 'priority', label: 'Priority', type: 'select', description: 'Low, Medium, High, or Critical' },
  { id: 'dueDate', label: 'Due Date', type: 'date', description: 'Target completion or SLA deadline' },
  { id: 'createdBy', label: 'Created By', type: 'user', description: 'User who created the record' },
  { id: 'createdAt', label: 'Created At', type: 'datetime', description: 'Timestamp when record was created' },
  { id: 'updatedAt', label: 'Updated At', type: 'datetime', description: 'Timestamp of most recent update' },
];

type SchemaSubView = 'fields' | 'relationships' | 'json_schema';
type FilterChip = 'all' | 'required' | 'relationships' | 'calculated' | 'sensitive';

export const ModuleSchemaGridView: React.FC<ModuleSchemaGridViewProps> = ({
  moduleId,
  moduleName = 'Module',
  recordKeyPrefix,
  nextKeyNumber,
  fields,
  tabs = [],
  modules = [],
  validationRules = [],
  forms = [],
  workflow,
  lockedFieldIds = [],
  coreExtensionOnly = false,
  onAddField,
  onUpdateField,
  onDeleteField,
  onBulkDeleteFields,
  onOpenCsvImporter,
  onOpenRelationshipMap,
}) => {
  const [subView, setSubView] = useState<SchemaSubView>('fields');
  const [query, setQuery] = useState('');
  const [filterChip, setFilterChip] = useState<FilterChip>('all');
  const [tabFilter, setTabFilter] = useState<string>('all');
  const [showSystemFields, setShowSystemFields] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [copiedJsonSchema, setCopiedJsonSchema] = useState(false);

  // Inline Add Field state
  const [isAddingField, setIsAddingField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState('text');
  const [newFieldTabId, setNewFieldTabId] = useState(tabs[0]?.id || 'default-tab');
  const [newFieldRequired, setNewFieldRequired] = useState(false);

  // Premium Aurora delete confirmation modal state (single or bulk)
  const [pendingDelete, setPendingDelete] = useState<{
    mode: 'single' | 'bulk';
    fieldIds: string[];
    title: string;
    description: string;
    references: string[];
  } | null>(null);

  const dataFields = useMemo(
    () => fields.filter((f) => f && !NON_DATA_TYPES.has(f.type)),
    [fields]
  );

  // Outgoing relationships from this module
  const outgoingRelationships = useMemo(
    () =>
      dataFields.filter(
        (f) =>
          RELATIONSHIP_TYPES.has(f.type) ||
          Boolean(f.targetModuleId || f.linkedModuleId || f.relationModuleId)
      ),
    [dataFields]
  );

  // Incoming relationships from other tenant modules pointing to this module
  const incomingRelationships = useMemo(() => {
    if (!moduleId || moduleId === 'new') return [];
    const results: Array<{ sourceModuleId: string; sourceModuleName: string; fieldId: string; fieldLabel: string; type: string }> = [];
    const scanFields = (list: any[], mod: any) => {
      if (!Array.isArray(list)) return;
      for (const f of list) {
        if (!f || typeof f !== 'object') continue;
        const target = f.targetModuleId || f.lookupConfig?.targetModuleId || f.relationshipConfig?.targetModuleId || f.rollupConfig?.targetModuleId;
        if (target && target === moduleId) {
          results.push({
            sourceModuleId: mod.id,
            sourceModuleName: mod.name,
            fieldId: f.id,
            fieldLabel: f.label || f.id,
            type: f.type,
          });
        }
        if (Array.isArray(f.fields)) scanFields(f.fields, mod);
      }
    };
    for (const mod of modules) {
      if (!mod || mod.id === moduleId) continue;
      scanFields(mod.layout || mod.config?.layout || [], mod);
    }
    return results;
  }, [modules, moduleId]);

  // Where each field is referenced across validations, formulas, forms, and workflows
  const fieldReferences = useMemo(() => {
    const map = new Map<string, string[]>();
    const rulesStr = JSON.stringify(validationRules || []);
    const wfStr = JSON.stringify(workflow || {});
    for (const f of dataFields) {
      const refs: string[] = [];
      const key = f.id;
      const slug = f.name;
      if (rulesStr.includes(key) || (slug && rulesStr.includes(slug))) refs.push('Rules');
      if (wfStr.includes(key) || (slug && wfStr.includes(slug))) refs.push('Workflow');
      const inFormCount = (forms || []).filter((fm: any) =>
        JSON.stringify(fm.fields || fm.steps || []).includes(key)
      ).length;
      if (inFormCount > 0) refs.push(`${inFormCount} ${inFormCount === 1 ? 'Form' : 'Forms'}`);
      const usedInFormula = dataFields.some(
        (other) =>
          other.id !== key &&
          typeof other.formula === 'string' &&
          (other.formula.includes(key) || (slug && other.formula.includes(slug)))
      );
      if (usedInFormula) refs.push('Formula');
      map.set(key, refs);
    }
    return map;
  }, [dataFields, validationRules, forms, workflow]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataFields.filter((f) => {
      if (filterChip === 'required' && !f.required) return false;
      if (filterChip === 'relationships' && !RELATIONSHIP_TYPES.has(f.type) && !f.targetModuleId) return false;
      if (filterChip === 'calculated' && !CALCULATED_TYPES.has(f.type)) return false;
      if (filterChip === 'sensitive' && !f.sensitive && !f.isSensitive) return false;
      if (tabFilter !== 'all' && (f.tabId || tabs[0]?.id || 'default-tab') !== tabFilter) return false;
      if (!q) return true;
      return (
        String(f.label || '').toLowerCase().includes(q) ||
        String(f.id || '').toLowerCase().includes(q) ||
        String(f.type || '').toLowerCase().includes(q) ||
        String(f.description || f.helpText || '').toLowerCase().includes(q)
      );
    });
  }, [dataFields, query, filterChip, tabFilter, tabs]);

  // Live Draft 2020-12 JSON Schema
  const jsonSchemaObject = useMemo(() => {
    const properties: Record<string, any> = {};
    const required: string[] = [];
    for (const f of dataFields) {
      const key = f.id || f.name;
      if (!key) continue;
      let type = 'string';
      const extra: Record<string, any> = {};
      if (['number', 'currency', 'percentage', 'rating', 'slider', 'calculation', 'rollup'].includes(f.type)) type = 'number';
      else if (['checkbox', 'toggle', 'boolean'].includes(f.type)) type = 'boolean';
      else if (['multi_select', 'tags', 'tag', 'multi_user', 'relationship_m2m', 'checkboxGroup'].includes(f.type)) {
        type = 'array';
        extra.items = { type: 'string' };
      } else if (f.type === 'date') extra.format = 'date';
      else if (f.type === 'email') extra.format = 'email';
      else if (f.type === 'url') extra.format = 'uri';
      if (Array.isArray(f.options) && f.options.length > 0 && (f.type === 'select' || f.type === 'radio')) {
        extra.enum = f.options.map((o: any) => (typeof o === 'string' ? o : o.value || o.label)).filter(Boolean);
      }
      properties[key] = {
        title: f.label || key,
        type,
        ...(f.helpText || f.description ? { description: f.helpText || f.description } : {}),
        ...extra,
      };
      if (f.required) required.push(key);
    }
    return {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $id: `aurora://modules/${moduleId || 'draft'}/schema`,
      title: moduleName,
      type: 'object',
      properties,
      required,
    };
  }, [dataFields, moduleId, moduleName]);

  const jsonSchemaString = useMemo(() => JSON.stringify(jsonSchemaObject, null, 2), [jsonSchemaObject]);
  const apiEndpoint = moduleId && moduleId !== 'new' ? `/api/data/modules/${moduleId}/records` : '/api/data/modules/{moduleId}/records';

  const handleCopyId = (fieldId: string) => {
    navigator.clipboard.writeText(fieldId);
    setCopiedId(fieldId);
    toast.success(`Copied "${fieldId}"`);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleCopyEndpoint = () => {
    navigator.clipboard.writeText(apiEndpoint);
    setCopiedEndpoint(true);
    toast.success('API endpoint copied');
    setTimeout(() => setCopiedEndpoint(false), 1500);
  };

  const handleCopyJsonSchema = () => {
    navigator.clipboard.writeText(jsonSchemaString);
    setCopiedJsonSchema(true);
    toast.success('JSON Schema copied');
    setTimeout(() => setCopiedJsonSchema(false), 1500);
  };

  const handleDownloadJsonSchema = () => {
    const blob = new Blob([jsonSchemaString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${moduleName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.schema.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON Schema downloaded');
  };

  const handleConfirmAddField = () => {
    if (!newFieldLabel.trim()) {
      toast.error('Enter a field label first.');
      return;
    }
    onAddField?.({
      label: newFieldLabel.trim(),
      type: newFieldType,
      tabId: newFieldTabId || tabs[0]?.id || 'default-tab',
      required: newFieldRequired,
    });
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldRequired(false);
    setIsAddingField(false);
  };

  const toggleSelectAll = () => {
    const selectable = filtered.filter((f) => !(coreExtensionOnly && lockedFieldIds.includes(f.id))).map((f) => f.id);
    if (selectedIds.length === selectable.length && selectable.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectable);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkToggleShowInTable = (show: boolean) => {
    selectedIds.forEach((fid) => onUpdateField(fid, { showInTable: show }));
    toast.success(`${show ? 'Shown' : 'Hidden'} ${selectedIds.length} field(s) in table view`);
    setSelectedIds([]);
  };

  const handleBulkMoveTab = (targetTabId: string) => {
    selectedIds.forEach((fid) => onUpdateField(fid, { tabId: targetTabId }));
    const tabLabel = tabs.find((t) => t.id === targetTabId)?.label || 'selected tab';
    toast.success(`Moved ${selectedIds.length} field(s) to ${tabLabel}`);
    setSelectedIds([]);
  };

  const handleBulkDelete = () => {
    const referenced = selectedIds.filter((fid) => (fieldReferences.get(fid) || []).length > 0);
    const allRefs = Array.from(
      new Set(referenced.flatMap((fid) => fieldReferences.get(fid) || []))
    );
    setPendingDelete({
      mode: 'bulk',
      fieldIds: [...selectedIds],
      title: `Delete ${selectedIds.length} ${selectedIds.length === 1 ? 'Field' : 'Fields'}?`,
      description:
        referenced.length > 0
          ? `${referenced.length} of the ${selectedIds.length} selected fields are currently referenced elsewhere in this module. Removing them may affect those items.`
          : `Remove ${selectedIds.length} selected ${selectedIds.length === 1 ? 'field' : 'fields'} from this module schema?`,
      references: allRefs,
    });
  };

  const handleConfirmPendingDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.mode === 'bulk') {
      if (onBulkDeleteFields) {
        onBulkDeleteFields(pendingDelete.fieldIds);
      } else {
        pendingDelete.fieldIds.forEach((fid) => onDeleteField(fid));
      }
      setSelectedIds([]);
    } else if (pendingDelete.fieldIds[0]) {
      onDeleteField(pendingDelete.fieldIds[0]);
    }
    setPendingDelete(null);
  };

  const requiredCount = dataFields.filter((f) => f.required).length;
  const totalRelCount = outgoingRelationships.length + incomingRelationships.length;
  const recordKeyExample = recordKeyPrefix
    ? `${recordKeyPrefix}${recordKeyPrefix.endsWith('-') ? '' : '-'}${nextKeyNumber || 1001}`
    : `REC-${nextKeyNumber || 1001}`;

  return (
    <div className="space-y-5">
      {/* 5. Compact Schema Summary Strip + Developer Quick-Copy */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Fields</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-lg font-semibold text-zinc-900 dark:text-white">{dataFields.length}</span>
            <span className="text-[11px] text-zinc-400">{requiredCount} required</span>
          </div>
        </div>
        <div className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Relationships</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-lg font-semibold text-zinc-900 dark:text-white">{totalRelCount}</span>
            <span className="text-[11px] text-zinc-400">
              {outgoingRelationships.length} out · {incomingRelationships.length} in
            </span>
          </div>
        </div>
        <div className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Record Key Format</div>
          <div className="flex items-center gap-1.5 mt-1">
            <Key size={13} className="text-indigo-500 shrink-0" />
            <span className="text-sm font-mono font-semibold text-zinc-900 dark:text-white truncate">
              {recordKeyExample}
            </span>
          </div>
        </div>
        <div className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">REST API Endpoint</span>
            <button
              type="button"
              onClick={handleCopyEndpoint}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {copiedEndpoint ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
              <span>{copiedEndpoint ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <div className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate mt-1" title={apiEndpoint}>
            {apiEndpoint}
          </div>
        </div>
      </div>

      {/* 6. Sub-View Switcher + Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
          {[
            { id: 'fields' as const, label: 'Fields', count: dataFields.length, icon: Table2 },
            { id: 'relationships' as const, label: 'Relationships', count: totalRelCount, icon: Network },
            { id: 'json_schema' as const, label: 'JSON Schema', icon: Code2 },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                subView === item.id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              )}
            >
              <item.icon size={13} className={subView === item.id ? 'text-indigo-600 dark:text-indigo-400' : ''} />
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-zinc-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-300">
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'fields' && onAddField && (
            <button
              type="button"
              onClick={() => setIsAddingField((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
            >
              <Plus size={13} />
              <span>Add Field</span>
            </button>
          )}
          {onOpenCsvImporter && (
            <button
              type="button"
              onClick={onOpenCsvImporter}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Upload size={13} className="text-indigo-500" />
              <span>Import CSV</span>
            </button>
          )}
          {onOpenRelationshipMap && (
            <button
              type="button"
              onClick={onOpenRelationshipMap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Network size={13} className="text-indigo-500" />
              <span>Relationship Map</span>
            </button>
          )}
        </div>
      </div>

      {/* SUB-VIEW 1: FIELDS SPREADSHEET */}
      {subView === 'fields' && (
        <div className="space-y-3">
          {/* Search + Filter Chips + System Fields Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search fields, types, or IDs..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'required', label: 'Required' },
                  { id: 'relationships', label: 'Relationships' },
                  { id: 'calculated', label: 'Calculated' },
                  { id: 'sensitive', label: 'Sensitive' },
                ] as const).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilterChip(chip.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                      filterChip === chip.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {tabs.length > 1 && (
                <select
                  value={tabFilter}
                  onChange={(e) => setTabFilter(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200"
                >
                  <option value="all">All Tabs</option>
                  {tabs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSystemFields((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                showSystemFields
                  ? 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
            >
              {showSystemFields ? <Eye size={13} /> : <EyeOff size={13} />}
              <span>System Fields ({SYSTEM_META_FIELDS.length})</span>
            </button>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/25 text-xs">
              <div className="flex items-center gap-2 font-medium text-indigo-900 dark:text-indigo-200">
                <span>{selectedIds.length} selected</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {tabs.length > 1 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleBulkMoveTab(e.target.value);
                      e.target.value = '';
                    }}
                    className="px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-200"
                  >
                    <option value="" disabled>
                      Move to tab...
                    </option>
                    {tabs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => handleBulkToggleShowInTable(true)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 cursor-pointer"
                >
                  Show in Table
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkToggleShowInTable(false)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 cursor-pointer"
                >
                  Hide from Table
                </button>
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline Quick Add Field Bar */}
          {isAddingField && onAddField && (
            <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-500/40 shadow-xs flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                autoFocus
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmAddField();
                  if (e.key === 'Escape') setIsAddingField(false);
                }}
                placeholder="New field label (e.g. Contract Value)"
                className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
              >
                {FIELD_TYPE_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              {tabs.length > 0 && (
                <select
                  value={newFieldTabId}
                  onChange={(e) => setNewFieldTabId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
                >
                  {tabs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-indigo-600"
                />
                <span>Required</span>
              </label>
              <button
                type="button"
                onClick={handleConfirmAddField}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setIsAddingField(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Fields Table */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={filtered.length > 0 && selectedIds.length === filtered.filter((f) => !(coreExtensionOnly && lockedFieldIds.includes(f.id))).length && selectedIds.length > 0}
                        onChange={toggleSelectAll}
                        className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">Field Label</th>
                    <th className="py-2.5 px-3">API ID</th>
                    <th className="py-2.5 px-3">Type</th>
                    {tabs.length > 1 && <th className="py-2.5 px-3">Tab</th>}
                    <th className="py-2.5 px-2 text-center" title="Required for submission">Req</th>
                    <th className="py-2.5 px-2 text-center" title="Show column in List View">Table</th>
                    <th className="py-2.5 px-2 text-center" title="Unique value constraint">Unique</th>
                    <th className="py-2.5 px-2 text-center" title="Sensitive / PII data">PII</th>
                    <th className="py-2.5 px-3">Where Used</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                  {filtered.length === 0 && !showSystemFields ? (
                    <tr>
                      <td colSpan={tabs.length > 1 ? 11 : 10} className="py-10 text-center text-zinc-400">
                        <Database size={20} className="mx-auto mb-2 opacity-50" />
                        No fields match your filter.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((f) => {
                      const isLocked = coreExtensionOnly && lockedFieldIds.includes(f.id);
                      const refs = fieldReferences.get(f.id) || [];
                      const isChecked = selectedIds.includes(f.id);
                      const hasTypeOption = FIELD_TYPE_OPTIONS.some((t) => t.id === f.type);
                      return (
                        <tr
                          key={f.id}
                          className={cn(
                            'transition-colors',
                            isChecked ? 'bg-indigo-50/40 dark:bg-indigo-500/5' : 'hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30'
                          )}
                        >
                          <td className="py-2 pl-4 pr-2">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={isChecked}
                              onChange={() => toggleSelectOne(f.id)}
                              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5">
                              {isLocked && (
                                <span title="Core baseline field">
                                  <Lock size={12} className="text-zinc-400 shrink-0" />
                                </span>
                              )}
                              <input
                                type="text"
                                value={f.label || ''}
                                disabled={isLocked}
                                onChange={(e) => onUpdateField(f.id, { label: e.target.value })}
                                className="w-full min-w-[130px] bg-transparent font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:ring-1 focus:ring-indigo-500/40 rounded px-1.5 py-0.5 disabled:opacity-60"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => handleCopyId(f.id)}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                              title="Copy API field ID"
                            >
                              <span className="max-w-[110px] truncate">{f.id}</span>
                              {copiedId === f.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                            </button>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={f.type}
                              disabled={isLocked}
                              onChange={(e) => onUpdateField(f.id, { type: e.target.value })}
                              className="px-2 py-1 rounded-md border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-60"
                            >
                              {!hasTypeOption && <option value={f.type}>{f.type}</option>}
                              {FIELD_TYPE_OPTIONS.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          {tabs.length > 1 && (
                            <td className="py-2 px-3">
                              <select
                                value={f.tabId || tabs[0]?.id || 'default-tab'}
                                disabled={isLocked}
                                onChange={(e) => onUpdateField(f.id, { tabId: e.target.value })}
                                className="px-2 py-1 rounded-md border border-zinc-200/80 dark:border-zinc-700/80 bg-transparent text-[11px] text-zinc-600 dark:text-zinc-300 max-w-[120px]"
                              >
                                {tabs.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          )}
                          <td className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(f.required)}
                              disabled={isLocked}
                              onChange={(e) => onUpdateField(f.id, { required: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer disabled:opacity-50"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={f.showInTable !== false}
                              onChange={(e) => onUpdateField(f.id, { showInTable: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(f.unique)}
                              disabled={isLocked}
                              onChange={(e) => onUpdateField(f.id, { unique: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer disabled:opacity-50"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onUpdateField(f.id, { sensitive: !(f.sensitive || f.isSensitive) })}
                              className={cn(
                                'p-1 rounded-md transition-colors cursor-pointer disabled:opacity-40',
                                f.sensitive || f.isSensitive
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                  : 'text-zinc-300 dark:text-zinc-600 hover:text-zinc-500'
                              )}
                              title={f.sensitive || f.isSensitive ? 'Marked as Sensitive / PII' : 'Mark as Sensitive / PII'}
                            >
                              <Shield size={13} />
                            </button>
                          </td>
                          <td className="py-2 px-3">
                            {refs.length === 0 ? (
                              <span className="text-zinc-400 text-[11px]">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {refs.map((r) => (
                                  <span
                                    key={r}
                                    className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-medium"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => {
                                if (refs.length > 0) {
                                  setPendingDelete({
                                    mode: 'single',
                                    fieldIds: [f.id],
                                    title: `Delete "${f.label || f.id}"?`,
                                    description: `This field is currently referenced elsewhere in ${moduleName}. Removing it may affect the items listed below.`,
                                    references: refs,
                                  });
                                } else {
                                  onDeleteField(f.id);
                                }
                              }}
                              className={cn(
                                'p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                                refs.length > 0
                                  ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                                  : 'text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                              )}
                              title={refs.length > 0 ? `Referenced by ${refs.join(', ')}` : 'Delete field'}
                            >
                              {refs.length > 0 ? <AlertTriangle size={13} /> : <Trash2 size={13} />}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {/* Built-in System Fields (Read-Only) */}
                  {showSystemFields &&
                    SYSTEM_META_FIELDS.map((sf) => (
                      <tr key={sf.id} className="bg-zinc-50/60 dark:bg-zinc-950/40 text-zinc-500 dark:text-zinc-400">
                        <td className="py-2 pl-4 pr-2">
                          <span title="Built-in system field">
                            <Lock size={12} className="text-zinc-400" />
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-700 dark:text-zinc-300">{sf.label}</span>
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                              System
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => handleCopyId(sf.id)}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-200/60 dark:bg-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:text-indigo-600 cursor-pointer"
                            title="Copy system field ID"
                          >
                            <span>{sf.id}</span>
                            {copiedId === sf.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                          </button>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-[11px] font-mono">{sf.type}</span>
                        </td>
                        {tabs.length > 1 && <td className="py-2 px-3 text-[11px]">Overview</td>}
                        <td colSpan={6} className="py-2 px-3 text-[11px] text-zinc-400">
                          {sf.description}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: RELATIONSHIPS */}
      {subView === 'relationships' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowRight size={14} className="text-indigo-500" />
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Outgoing Links ({outgoingRelationships.length})
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400">Fields on this module</span>
            </div>
            {outgoingRelationships.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No outgoing lookup, sub-module, or relationship fields yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {outgoingRelationships.map((f) => {
                  const targetId = f.targetModuleId || f.lookupConfig?.targetModuleId || f.relationshipConfig?.targetModuleId || f.rollupConfig?.targetModuleId;
                  const targetMod = modules.find((m) => m.id === targetId);
                  const cardinality = f.relationshipConfig?.cardinality || (f.type === 'relationship_m2m' ? 'N:N' : f.type === 'sub_module' ? '1:N' : 'Lookup');
                  return (
                    <div key={f.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-900 dark:text-white truncate">{f.label || f.id}</div>
                        <div className="text-[11px] text-zinc-400 font-mono">{f.id}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium">
                          {cardinality}
                        </span>
                        <span className="text-zinc-600 dark:text-zinc-300 font-medium">
                          → {targetMod?.name || (f.type === 'party' ? 'People & Organisations' : targetId || 'Unassigned')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeft size={14} className="text-emerald-500" />
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Incoming Links ({incomingRelationships.length})
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400">Other modules pointing here</span>
            </div>
            {incomingRelationships.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No other modules currently reference this module.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {incomingRelationships.map((rel) => (
                  <div key={`${rel.sourceModuleId}:${rel.fieldId}`} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 dark:text-white truncate">{rel.sourceModuleName}</div>
                      <div className="text-[11px] text-zinc-400">via {rel.fieldLabel}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium shrink-0">
                      {rel.type}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-VIEW 3: JSON SCHEMA (DEVELOPER VIEW) */}
      {subView === 'json_schema' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                JSON Schema (Draft 2020-12)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Live API contract matching <code className="font-mono">GET /api/data/modules/{moduleId || ':id'}/schema</code>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyJsonSchema}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {copiedJsonSchema ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                <span>{copiedJsonSchema ? 'Copied' : 'Copy JSON'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonSchema}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Download size={12} />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs font-mono bg-zinc-950 text-indigo-200 overflow-x-auto max-h-[520px] custom-scrollbar leading-relaxed">
            {jsonSchemaString}
          </pre>
        </div>
      )}

      {/* Premium Aurora Field Deletion Confirmation Modal */}
      <AuroraModal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        className="max-w-md"
      >
        <AuroraModalHeader
          title={pendingDelete?.title || 'Delete Field?'}
          subtitle="Review field impact before removing"
          icon={<AlertTriangle size={18} />}
          tone="rose"
          onClose={() => setPendingDelete(null)}
        />
        <div className="p-6 space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {pendingDelete?.description}
          </p>
          {pendingDelete && pendingDelete.references.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 space-y-2">
              <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Referenced in
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pendingDelete.references.map((ref) => (
                  <span
                    key={ref}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-500/30 text-[11px] font-medium text-amber-800 dark:text-amber-300"
                  >
                    {ref}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setPendingDelete(null)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmPendingDelete}
            className={AURORA_MODAL_DANGER_BTN}
          >
            <Trash2 size={14} />
            <span>
              {pendingDelete?.mode === 'bulk'
                ? `Delete ${pendingDelete.fieldIds.length} Fields`
                : 'Delete Field'}
            </span>
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </div>
  );
};
