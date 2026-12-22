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
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

interface ModuleSchemaGridViewProps {
  fields: any[];
  validationRules?: any[];
  forms?: any[];
  workflow?: any;
  lockedFieldIds?: string[];
  coreExtensionOnly?: boolean;
  onUpdateField: (fieldId: string, updates: Record<string, any>) => void;
  onDeleteField: (fieldId: string) => void;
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

export const ModuleSchemaGridView: React.FC<ModuleSchemaGridViewProps> = ({
  fields,
  validationRules = [],
  forms = [],
  workflow,
  lockedFieldIds = [],
  coreExtensionOnly = false,
  onUpdateField,
  onDeleteField,
  onOpenCsvImporter,
  onOpenRelationshipMap,
}) => {
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const dataFields = useMemo(
    () => fields.filter((f) => f && !NON_DATA_TYPES.has(f.type)),
    [fields]
  );

  // Compute where each field is referenced across validations, formulas, forms, and workflows (8.1)
  const fieldReferences = useMemo(() => {
    const map = new Map<string, string[]>();
    const rulesStr = JSON.stringify(validationRules || []);
    const wfStr = JSON.stringify(workflow || {});
    for (const f of dataFields) {
      const refs: string[] = [];
      const key = f.id;
      const slug = f.name;
      if (rulesStr.includes(key) || (slug && rulesStr.includes(slug))) {
        refs.push('Rules');
      }
      if (wfStr.includes(key) || (slug && wfStr.includes(slug))) {
        refs.push('Workflow');
      }
      const inFormCount = (forms || []).filter((fm: any) =>
        JSON.stringify(fm.fields || fm.steps || []).includes(key)
      ).length;
      if (inFormCount > 0) {
        refs.push(`${inFormCount} ${inFormCount === 1 ? 'Form' : 'Forms'}`);
      }
      const usedInFormula = dataFields.some(
        (other) =>
          other.id !== key &&
          typeof other.formula === 'string' &&
          (other.formula.includes(key) || (slug && other.formula.includes(slug)))
      );
      if (usedInFormula) {
        refs.push('Formula');
      }
      map.set(key, refs);
    }
    return map;
  }, [dataFields, validationRules, forms, workflow]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dataFields;
    return dataFields.filter(
      (f) =>
        String(f.label || '').toLowerCase().includes(q) ||
        String(f.id || '').toLowerCase().includes(q) ||
        String(f.type || '').toLowerCase().includes(q) ||
        String(f.description || f.helpText || '').toLowerCase().includes(q)
    );
  }, [dataFields, query]);

  const handleCopyId = (fieldId: string) => {
    navigator.clipboard.writeText(fieldId);
    setCopiedId(fieldId);
    toast.success(`Copied field ID "${fieldId}"`);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fields, types, or API IDs..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {onOpenCsvImporter && (
            <button
              type="button"
              onClick={onOpenCsvImporter}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Upload size={13} className="text-indigo-500" />
              <span>Import from CSV</span>
            </button>
          )}
          {onOpenRelationshipMap && (
            <button
              type="button"
              onClick={onOpenRelationshipMap}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Network size={13} className="text-indigo-500" />
              <span>Relationship Map</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="py-2.5 px-4">Field Label</th>
                <th className="py-2.5 px-3">API Field ID</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Help Text</th>
                <th className="py-2.5 px-3 text-center">Required</th>
                <th className="py-2.5 px-3">Where Used</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-zinc-400">
                    <Database size={20} className="mx-auto mb-2 opacity-50" />
                    No fields match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((f) => {
                  const isLocked = coreExtensionOnly && lockedFieldIds.includes(f.id);
                  const refs = fieldReferences.get(f.id) || [];
                  return (
                    <tr key={f.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1.5">
                          {isLocked && <span title="Core baseline field"><Lock size={12} className="text-zinc-400 shrink-0" /></span>}
                          <input
                            type="text"
                            value={f.label || ''}
                            disabled={isLocked}
                            onChange={(e) => onUpdateField(f.id, { label: e.target.value })}
                            className="w-full min-w-[140px] bg-transparent font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:ring-1 focus:ring-indigo-500/40 rounded px-1.5 py-0.5 disabled:opacity-60"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleCopyId(f.id)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                          title="Copy API field ID"
                        >
                          <span className="max-w-[120px] truncate">{f.id}</span>
                          {copiedId === f.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium">
                          {f.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={f.helpText || f.description || ''}
                          disabled={isLocked}
                          placeholder="Add help text..."
                          onChange={(e) => onUpdateField(f.id, { helpText: e.target.value })}
                          className="w-full min-w-[150px] bg-transparent text-zinc-600 dark:text-zinc-400 placeholder:text-zinc-400/70 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:ring-1 focus:ring-indigo-500/40 rounded px-1.5 py-0.5 disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(f.required)}
                          disabled={isLocked}
                          onChange={(e) => onUpdateField(f.id, { required: e.target.checked })}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        {refs.length === 0 ? (
                          <span className="text-zinc-400 text-[11px]">None</span>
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
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            if (refs.length > 0) {
                              const ok = window.confirm(
                                `"${f.label || f.id}" is referenced by ${refs.join(', ')}. Removing it may affect those items. Continue?`
                              );
                              if (!ok) return;
                            }
                            onDeleteField(f.id);
                          }}
                          className={cn(
                            'p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                            refs.length > 0
                              ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                              : 'text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                          )}
                          title={refs.length > 0 ? `Referenced by ${refs.join(', ')} — click to review removal` : 'Delete field'}
                        >
                          {refs.length > 0 ? <AlertTriangle size={14} /> : <Trash2 size={14} />}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
