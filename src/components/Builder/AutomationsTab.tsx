import React, { useState, useEffect, useMemo } from 'react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { usePositions } from '../../hooks/usePositions';
import { useGlobalLists } from '../../hooks/useGlobalList';
import { API_BASE_URL } from '../../config';
import { RuleGuardPicker } from './RuleGuardPicker';
import { ConnectorActionConfigForm } from '../Builders/ConnectorBuilder/ConnectorActionConfigForm';
import { 
  Zap, Plus, Trash2, CheckCircle2, XCircle, 
  ChevronDown, ChevronUp, RefreshCw,
  ArrowRight, ToggleLeft, ToggleRight, Clock, HelpCircle, Search, Sparkles, Code, Play,
  Copy, GripVertical, ChevronLeft, ChevronRight, X, Filter
} from 'lucide-react';
import { toast } from 'sonner';
import { cn, flattenFields } from '../../lib/utils';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { DeleteConfirmationModal } from '../Common/DeleteConfirmationModal';
import { AuroraModal, AuroraModalHeader } from '../UI/AuroraModal';
import {
  ACTION_COLOR_CLASSES,
  getActionCategoriesForScope,
  getActionDefaultConfig,
  getActionsForScope,
  normalizeActionType,
  resolveActionDefinition,
} from '../../lib/actionLibrary';
import { SharedActionConfigPanel } from '../Builders/Common/SharedActionConfigPanel';
import { BuilderSaveButton } from '../Builders/Common/BuilderSaveButton';
import { useActionPickerData } from '../../hooks/useActionPickerData';

interface VisualConditionRow {
  id: string;
  fieldId: string;
  operator: string;
  value: string;
}

const getFieldOperators = (field: any) => {
  if (!field) return [
    { value: 'equals', label: 'equals' },
    { value: 'not_equals', label: 'does not equal' }
  ];
  const type = field.type;
  if (type === 'number' || type === 'currency') {
    return [
      { value: 'equals', label: 'equals' },
      { value: 'not_equals', label: 'does not equal' },
      { value: 'greater_than', label: 'is greater than' },
      { value: 'less_than', label: 'is less than' },
      { value: 'is_empty', label: 'is empty' },
      { value: 'is_not_empty', label: 'is not empty' }
    ];
  }
  if (type === 'checkbox' || type === 'boolean') {
    return [
      { value: 'equals', label: 'is' },
      { value: 'not_equals', label: 'is not' }
    ];
  }
  return [
    { value: 'equals', label: 'equals' },
    { value: 'not_equals', label: 'does not equal' },
    { value: 'contains', label: 'contains' },
    { value: 'is_empty', label: 'is empty' },
    { value: 'is_not_empty', label: 'is not empty' }
  ];
};

const compileVisualConditions = (rows: VisualConditionRow[], matchType: 'AND' | 'OR', fields: any[]): string => {
  if (!rows || rows.length === 0) return '';
  
  const compiledRows = rows
    .map(row => {
      if (!row.fieldId) return null;
      
      const fieldDef = fields.find(f => f.id === row.fieldId || f.name === row.fieldId);
      if (!fieldDef) return null;

      const variableName = fieldDef.name || fieldDef.id;
      let val = row.value ?? '';
      
      const isNumber = !isNaN(Number(val)) && val.trim() !== '';
      const formattedValue = (val === 'true' || val === 'false') 
        ? val 
        : (isNumber ? val : `'${val.replace(/'/g, "\\'")}'`);
      
      switch (row.operator) {
        case 'equals':
          return `${variableName} === ${formattedValue}`;
        case 'not_equals':
          return `${variableName} !== ${formattedValue}`;
        case 'greater_than':
          return `${variableName} > ${isNumber ? val : formattedValue}`;
        case 'less_than':
          return `${variableName} < ${isNumber ? val : formattedValue}`;
        case 'contains':
          return `String(${variableName}).includes(${formattedValue})`;
        case 'is_empty':
          return `(!${variableName} || ${variableName} === '')`;
        case 'is_not_empty':
          return `(!!${variableName} && ${variableName} !== '')`;
        default:
          return `${variableName} === ${formattedValue}`;
      }
    })
    .filter(Boolean);
    
  if (compiledRows.length === 0) return '';
  const delimiter = matchType === 'OR' ? ' || ' : ' && ';
  return compiledRows.join(delimiter);
};

const renderVariablePreviews = (
  value: string,
  triggerModuleId: string | undefined,
  triggerFields: any[],
  modules: any[],
  actions: any[]
) => {
  if (!value) return null;

  const regex = /\{\{\s*([^}]+)\s*\}\}/g;
  const parts: { type: 'text' | 'var'; content: string; key?: string }[] = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(value)) !== null) {
    if (match.index > lastIndex) {
      parts.push({
        type: 'text',
        content: value.substring(lastIndex, match.index),
      });
    }
    parts.push({
      type: 'var',
      content: match[0],
      key: match[1].trim(),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < value.length) {
    parts.push({
      type: 'text',
      content: value.substring(lastIndex),
    });
  }

  const triggerModule = triggerModuleId ? modules.find(m => m.id === triggerModuleId) : null;
  const triggerModuleName = triggerModule ? triggerModule.name : 'Trigger';

  return (
    <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-50/50 dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/60 rounded-lg text-[9px] w-full mt-1.5">
      <span className="text-[8px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-wider select-none px-1">Display:</span>
      <div className="flex flex-wrap items-center gap-1 flex-1">
        {parts.map((part, idx) => {
          if (part.type === 'text') {
            return (
              <span key={idx} className="text-zinc-700 dark:text-zinc-300 font-medium px-0.5 whitespace-pre-wrap break-all max-w-full">
                {part.content}
              </span>
            );
          }

          const varKey = part.key || '';
          
          // Case 1: trigger.user
          if (varKey.startsWith('trigger.user.')) {
            const sub = varKey.replace('trigger.user.', '');
            const label = sub === 'email' ? 'Triggering User Email' : sub === 'id' ? 'Triggering User ID' : sub;
            return (
              <span 
                key={idx} 
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-900/60 font-semibold select-none cursor-help text-[8px]" 
                title={part.content}
              >
                <span>👤</span>
                <span>{label}</span>
              </span>
            );
          }

          // Case 2: trigger.record
          if (varKey.startsWith('trigger.record.')) {
            const fieldKey = varKey.replace('trigger.record.', '');
            if (fieldKey === 'id') {
              return (
                <span 
                  key={idx} 
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-900/60 font-semibold select-none cursor-help text-[8px]" 
                  title={part.content}
                >
                  <span>⚡</span>
                  <span>{triggerModuleName} → Record ID</span>
                </span>
              );
            }
            const fieldDef = triggerFields.find(f => f.id === fieldKey || f.name === fieldKey);
            const fieldLabel = fieldDef ? (fieldDef.label || fieldDef.name || fieldDef.id) : fieldKey;
            return (
              <span 
                key={idx} 
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-900/60 font-semibold select-none cursor-help text-[8px]" 
                title={part.content}
              >
                <span>⚡</span>
                <span>{triggerModuleName} → {fieldLabel}</span>
              </span>
            );
          }

          // Case 3: steps
          if (varKey.startsWith('steps.')) {
            const stepMatch = varKey.match(/^steps\.(\d+)\.output\.(.*)$/);
            if (stepMatch) {
              const stepIdx = parseInt(stepMatch[1], 10);
              const fieldKey = stepMatch[2];
              const stepAction = actions[stepIdx];
              
              if (stepAction) {
                let stepModName = `Step ${stepIdx + 1} (${stepAction.type.replace(/_/g, ' ')})`;
                let fieldLabel = fieldKey;

                if (stepAction.config.targetModuleId) {
                  const m = modules.find(x => x.id === stepAction.config.targetModuleId);
                  if (m) {
                    stepModName = m.name;
                    const fs = flattenFields(m.layout || []);
                    const fd = fs.find(f => f.id === fieldKey || f.name === fieldKey);
                    if (fd) {
                      fieldLabel = fd.label || fd.name || fd.id;
                    }
                  }
                } else if (stepAction.config.targetType === 'TRIGGERING') {
                  stepModName = triggerModuleName;
                  const fd = triggerFields.find(f => f.id === fieldKey || f.name === fieldKey);
                  if (fd) {
                    fieldLabel = fd.label || fd.name || fd.id;
                  }
                }

                if (fieldKey === 'id') {
                  fieldLabel = 'Record ID';
                }

                return (
                  <span 
                    key={idx} 
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200/60 dark:border-purple-900/60 font-semibold select-none cursor-help text-[8px]" 
                    title={part.content}
                  >
                    <span>🔄</span>
                    <span>{stepModName} → {fieldLabel}</span>
                  </span>
                );
              }
            }
          }

          // Case 4: kpi token preview
          if (varKey.startsWith('kpi.')) {
            const kpiSub = varKey.replace('kpi.', '');
            return (
              <span 
                key={idx} 
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/60 font-semibold select-none cursor-help text-[8px]" 
                title={part.content}
              >
                <span>🎯</span>
                <span>KPI → {kpiSub}</span>
              </span>
            );
          }

          // Fallback
          return (
            <span 
              key={idx} 
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 font-semibold font-mono select-none text-[8px]" 
              title={part.content}
            >
              {varKey}
            </span>
          );
        })}
      </div>
    </div>
  );
};

interface VisualFieldsMapperProps {
  fieldsObj: Record<string, string>;
  onChange: (updated: Record<string, string>) => void;
  targetModuleId?: string;
  triggerModuleId?: string;
  actionIdx: number;
  triggerFields: any[];
  modules: any[];
  actions: any[];
}

const VisualFieldsMapper: React.FC<VisualFieldsMapperProps> = ({
  fieldsObj,
  onChange,
  targetModuleId,
  triggerModuleId,
  actionIdx,
  triggerFields,
  modules,
  actions
}) => {
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  // Resolve target fields if targetModuleId is provided
  const targetModule = useMemo(() => {
    return modules?.find(m => m.id === targetModuleId);
  }, [modules, targetModuleId]);

  const targetFields = useMemo(() => {
    return targetModule ? flattenFields(targetModule.layout || []) : [];
  }, [targetModule]);

  // entries array representing the active mappings
  const entries = useMemo(() => {
    return Object.entries(fieldsObj || {}).map(([key, value]) => ({ key, value }));
  }, [fieldsObj]);

  const handleAddRow = () => {
    const unmapped = targetFields.find(tf => tf.id && !fieldsObj[tf.id]);
    const newKey = unmapped ? unmapped.id : `custom_field_${Object.keys(fieldsObj || {}).length + 1}`;
    onChange({ ...fieldsObj, [newKey]: '' });
  };

  const handleRemoveRow = (keyToRemove: string) => {
    const updated = { ...fieldsObj };
    delete updated[keyToRemove];
    onChange(updated);
  };

  const handleKeyChange = (oldKey: string, newKey: string) => {
    if (oldKey === newKey) return;
    const updated = { ...fieldsObj };
    updated[newKey] = updated[oldKey];
    delete updated[oldKey];
    onChange(updated);
  };

  const handleValueChange = (key: string, value: string) => {
    onChange({ ...fieldsObj, [key]: value });
  };

  // Build variable suggestions list
  const variableGroups = useMemo(() => {
    const groups: { label: string; items: { label: string; value: string }[] }[] = [];

    // Trigger details
    groups.push({
      label: 'Trigger Event Details',
      items: [
        { label: 'Triggering User ID', value: '{{ trigger.user.id }}' },
        { label: 'Triggering User Email', value: '{{ trigger.user.email }}' },
        { label: 'Triggering Record ID', value: '{{ trigger.record.id }}' }
      ]
    });

    // Trigger Record Fields
    if (triggerFields && triggerFields.length > 0) {
      groups.push({
        label: 'Trigger Record Fields',
        items: triggerFields
          .filter(f => f.id)
          .map(f => ({
            label: `${f.label || f.name || f.id} (${f.id})`,
            value: `{{ trigger.record.${f.id} }}`
          }))
      });
    }

    // Preceding Step Outputs
    actions.slice(0, actionIdx).forEach((prevAction, prevIdx) => {
      const stepItems: { label: string; value: string }[] = [];
      stepItems.push({
        label: `Step ${prevIdx + 1} (${prevAction.type}) Record ID`,
        value: `{{ steps.${prevIdx}.output.id }}`
      });

      if (prevAction.config.targetModuleId) {
        const prevMod = modules?.find(m => m.id === prevAction.config.targetModuleId);
        const prevFields = prevMod ? flattenFields(prevMod.layout || []) : [];
        prevFields.filter(f => f.id).forEach(f => {
          stepItems.push({
            label: `${f.label || f.name || f.id} (${f.id})`,
            value: `{{ steps.${prevIdx}.output.${f.id} }}`
          });
        });
      }

      groups.push({
        label: `Step ${prevIdx + 1} Outputs (${prevAction.type.replace(/_/g, ' ')})`,
        items: stepItems
      });
    });

    return groups;
  }, [triggerFields, actions, actionIdx, modules]);

  return (
    <div className="space-y-3">
      {entries.length > 0 ? (
        <div className="space-y-2">
          {/* Header Row explaining what the fields are */}
          <div className="flex gap-2 items-start px-2 py-1.5 border-b border-zinc-200/60 dark:border-zinc-800/80 mb-1 select-none">
            <div className="w-1/3 min-w-[120px]">
              <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 block uppercase tracking-wider">Field to Populate</span>
              <span className="text-[8px] font-normal text-zinc-400 dark:text-zinc-400 block leading-tight">The field to fill in the record.</span>
            </div>
            <div className="w-[10px]" /> {/* Spacer matching arrow right */}
            <div className="flex-1">
              <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 block uppercase tracking-wider">Value / Source Data</span>
              <span className="text-[8px] font-normal text-zinc-400 dark:text-zinc-400 block leading-tight">Static text or dynamic trigger fields (⚡).</span>
            </div>
            <div className="w-[19px]" /> {/* Spacer matching trash icon */}
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
            {entries.map(({ key, value }) => {
              const fieldId = `val-input-${actionIdx}-${key}`;
               const targetFieldDef = targetFields.find(tf => tf.id === key || tf.name === key);
              const isStandard = targetFields.some(tf => tf.id === key || tf.name === key);

              return (
                <div key={key} className="flex gap-2 items-start bg-zinc-50/30 dark:bg-zinc-950/20 p-2 border border-zinc-200/80 dark:border-zinc-800/85 rounded-xl animate-in fade-in duration-100 w-full">
                  {/* Field Selection / Key Input */}
                  <div className="w-1/3 min-w-[120px] space-y-1.5">
                    {targetFields.length > 0 && (
                      <select
                        value={isStandard ? (targetFields.find(tf => tf.id === key)?.id || targetFields.find(tf => tf.name === key)?.id || key) : '__custom__'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            handleKeyChange(key, `custom_field_${Date.now()}`);
                          } else {
                            handleKeyChange(key, val);
                          }
                        }}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-zinc-900 dark:text-white cursor-pointer focus:outline-none"
                      >
                        {targetFields.filter(f => f.id).map(f => (
                          <option key={f.id} value={f.id}>{f.label || f.name || f.id}</option>
                        ))}
                        <option value="__custom__">+ Custom Field Key...</option>
                      </select>
                    )}
                    
                    {(!isStandard || targetFields.length === 0) && (
                      <input
                        type="text"
                        value={key}
                        onChange={(e) => handleKeyChange(key, e.target.value)}
                        placeholder="field_key"
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono"
                      />
                    )}

                    {targetFieldDef && (
                      <span className="text-[8px] text-zinc-400 block px-1 truncate">{targetFieldDef.type}</span>
                    )}
                  </div>

                  {/* Arrow indicator */}
                  <div className="pt-1 text-zinc-300 dark:text-zinc-700 flex items-center justify-center">
                    <ArrowRight size={10} />
                  </div>

                  {/* Value Input and Variable Helper */}
                  <div className="flex-1 relative space-y-1">
                    <div className="flex items-center relative">
                      <input
                        id={fieldId}
                        type="text"
                        value={value}
                        onChange={(e) => handleValueChange(key, e.target.value)}
                        placeholder="Enter value or use ⚡"
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-2 pr-7 py-1 text-[10px] text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                      
                      <button
                        type="button"
                        onClick={() => setActiveDropdown(activeDropdown === key ? null : key)}
                        className={cn(
                          "absolute right-1 p-1 text-zinc-400 hover:text-indigo-500 rounded-md transition-all",
                          activeDropdown === key && "text-indigo-500 bg-indigo-500/10"
                        )}
                        title="Insert dynamic value"
                      >
                        <Sparkles size={10} />
                      </button>
                    </div>

                    {value && value.includes('{{') && (
                      <div className="mt-1">
                        {renderVariablePreviews(value, triggerModuleId, triggerFields, modules, actions)}
                      </div>
                    )}

                    {activeDropdown === key && (
                      <div className="relative w-full mt-1.5 bg-zinc-50/50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-inner max-h-40 overflow-y-auto custom-scrollbar p-1 text-[10px] animate-in fade-in duration-100 z-10">
                        <div className="px-2 py-1 text-[8.5px] font-bold text-zinc-400 border-b border-zinc-200/50 dark:border-zinc-800/50 uppercase tracking-wider mb-1 flex items-center justify-between">
                          <span>Insert Variable</span>
                          <button 
                            type="button"
                            onClick={() => setActiveDropdown(null)} 
                            className="hover:text-zinc-600 dark:hover:text-white bg-transparent border-0 cursor-pointer text-[9px]"
                          >
                            Close
                          </button>
                        </div>
                        
                        {variableGroups.map((group, gIdx) => (
                          <div key={gIdx} className="space-y-0.5 mt-1.5 first:mt-0">
                            <div className="px-2 py-0.5 text-[8px] font-bold text-indigo-500 dark:text-indigo-400 uppercase tracking-widest bg-zinc-100 dark:bg-zinc-800/40 rounded">{group.label}</div>
                            {group.items.map((item, iIdx) => (
                              <button
                                key={iIdx}
                                type="button"
                                onClick={() => {
                                  const currentValue = value || '';
                                  const inputElement = document.getElementById(fieldId) as HTMLInputElement;
                                  let newValue = currentValue + item.value;
                                  let insertPos = currentValue.length;

                                  if (inputElement) {
                                    const start = inputElement.selectionStart || 0;
                                    const end = inputElement.selectionEnd || 0;
                                    newValue = currentValue.substring(0, start) + item.value + currentValue.substring(end);
                                    insertPos = start + item.value.length;
                                  }

                                  handleValueChange(key, newValue);
                                  setActiveDropdown(null);

                                  if (inputElement) {
                                    setTimeout(() => {
                                      inputElement.focus();
                                      inputElement.setSelectionRange(insertPos, insertPos);
                                    }, 50);
                                  }
                                }}
                                className="w-full text-left px-2.5 py-1 hover:bg-indigo-500/10 dark:hover:bg-indigo-500/20 hover:text-indigo-600 dark:hover:text-indigo-400 rounded transition-all text-zinc-600 dark:text-zinc-300 font-mono text-[9px] truncate bg-transparent border-0 cursor-pointer block"
                                title={item.value}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveRow(key)}
                    className="p-1 text-zinc-400 hover:text-red-500 hover:bg-red-500/5 rounded transition-all mt-0.5 shrink-0"
                    title="Remove property"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="py-4 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-center">
          <p className="text-[10px] text-zinc-400 italic">No field mappings configured. Record will be created empty.</p>
        </div>
      )}

      <div className="flex justify-between items-center">
        <button
          type="button"
          onClick={handleAddRow}
          className="flex items-center gap-1 px-2.5 py-1 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/30 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg text-[9px] font-bold text-zinc-500 transition-all cursor-pointer bg-transparent"
        >
          <Plus size={10} />
          Add Field to Populate
        </button>
      </div>
    </div>
  );
};

interface AssigneeSelectProps {
  value: string;
  onChange: (val: string) => void;
  members: any[];
}

const AssigneeSelect: React.FC<AssigneeSelectProps> = ({ value, onChange, members }) => {
  const [isOpen, setIsOpen] = useState(false);
  
  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClose = () => setIsOpen(false);
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, [isOpen]);

  const selectedMember = members.find(m => m.id === value);
  const displayName = selectedMember
    ? (selectedMember.name || selectedMember.email.split('@')[0])
    : 'Select Member...';
    
  const getInitials = (nameStr: string) => {
    if (!nameStr || nameStr === 'Select Member...') return '?';
    const parts = nameStr.split(/[\s._-]+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return nameStr.substring(0, 2).toUpperCase();
  };

  const selectedInitials = getInitials(displayName);

  return (
    <div className="relative w-full" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-700 focus:outline-none transition-all"
      >
        <div className="flex items-center gap-2">
          {selectedMember && selectedMember.avatarUrl ? (
            <img 
              src={selectedMember.avatarUrl} 
              alt={displayName} 
              className="w-5 h-5 rounded-full object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
            />
          ) : selectedMember ? (
            <div className="w-5 h-5 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-[8px] font-black text-indigo-600">
              {selectedInitials}
            </div>
          ) : (
            <div className="w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-[8px] font-black text-zinc-400">
              ?
            </div>
          )}
          <span className="font-medium text-zinc-900 dark:text-white">{displayName}</span>
        </div>
        <ChevronDown size={14} className={cn("text-zinc-400 transition-transform", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg max-h-48 overflow-y-auto custom-scrollbar py-1">
          {members.length === 0 ? (
            <div className="px-3 py-2 text-[10px] text-zinc-400">No members found</div>
          ) : (
            members.map((m: any) => {
              const mName = m.name || m.email.split('@')[0];
              const initials = getInitials(mName);
              const isSelected = m.id === value;
              
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChange(m.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                    isSelected 
                      ? "bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-zinc-700 dark:text-zinc-300"
                  )}
                >
                  {m.avatarUrl ? (
                    <img 
                      src={m.avatarUrl} 
                      alt={mName} 
                      className="w-5 h-5 rounded-full object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
                    />
                  ) : (
                    <div className={cn(
                      "w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-black shrink-0",
                      isSelected
                        ? "bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                        : "bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-500"
                    )}>
                      {initials}
                    </div>
                  )}
                  <div className="flex flex-col">
                    <span className="font-bold">{mName}</span>
                    <span className="text-[9px] text-zinc-400 dark:text-zinc-500">{m.email}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

const TRIGGER_CATALOG = [
  { id: 'RECORD_CREATED', label: 'Record Created', category: 'Record Events', desc: 'When a new record is added to this module' },
  { id: 'RECORD_UPDATED', label: 'Record Updated', category: 'Record Events', desc: 'When any field on a record changes' },
  { id: 'STATUS_CHANGED', label: 'Status Changed', category: 'Record Events', desc: 'When a record transitions between statuses' },
  { id: 'ASSIGNEE_CHANGED', label: 'Assignee Changed', category: 'Record Events', desc: 'When record ownership is reassigned' },
  { id: 'PARTICIPANTS_CHANGED', label: 'Participants Changed', category: 'Record Events', desc: 'When record participants are updated' },
  { id: 'RELATION_LINKED', label: 'Relation Linked', category: 'Record Events', desc: 'When a related record is linked' },
  { id: 'USER_MENTIONED', label: 'User Mentioned', category: 'Collaboration', desc: 'When a user is @mentioned in comments' },
  { id: 'FORM_SUBMITTED', label: 'Form Submitted', category: 'Intake & Schedules', desc: 'When a public or internal form is submitted' },
  { id: 'CRON', label: 'Scheduled (Cron)', category: 'Intake & Schedules', desc: 'Run automatically on a recurring time schedule' },
  { id: 'SLA_AGE', label: 'SLA Age Limit', category: 'Intake & Schedules', desc: 'When an open record exceeds an age threshold' },
  { id: 'QUICK_ACTION', label: 'Quick Action Button', category: 'Manual & API', desc: 'Triggered manually from a record detail button' },
  { id: 'CALL_ONLY', label: 'Callable / Workflow Only', category: 'Manual & API', desc: 'Invoked from another workflow or API call' },
  { id: 'SERVICE_DESK_SESSION_STARTED', label: 'Service Desk Started', category: 'Service Desk', desc: 'When a new chat or call session begins' },
  { id: 'SERVICE_DESK_ALLOCATED', label: 'Service Desk Allocated', category: 'Service Desk', desc: 'When a session is assigned to AI or Human' },
  { id: 'SERVICE_DESK_ESCALATED', label: 'Service Desk Escalated', category: 'Service Desk', desc: 'When a session is handed off to a human queue' },
  { id: 'SERVICE_DESK_RESOLVED', label: 'Service Desk Resolved', category: 'Service Desk', desc: 'When a chat or call session is closed' },
  { id: 'LIST_ROW_CREATED', label: 'List Row Added', category: 'Lists & Reference Data', desc: 'When a new row is added to a Global List' },
  { id: 'LIST_ROW_UPDATED', label: 'List Row Updated', category: 'Lists & Reference Data', desc: 'When an existing row in a Global List is modified' },
  { id: 'LIST_ROW_RETIRED', label: 'List Row Retired / Hidden', category: 'Lists & Reference Data', desc: 'When a row is retired or hidden from active selections' },
  { id: 'LIST_REPLACEMENT_SCHEDULED', label: 'List Replacement Scheduled', category: 'Lists & Reference Data', desc: 'When a future effective-dated replacement is scheduled for a list row' },
  { id: 'LIST_REPLACEMENT_ACTIVATED', label: 'List Replacement Went Live', category: 'Lists & Reference Data', desc: 'When a scheduled effective-dated replacement cuts over and becomes active' },
  { id: 'LIST_CONNECTOR_SYNCED', label: 'List Synced from Connector', category: 'Lists & Reference Data', desc: 'When a connector-bound list completes syncing external data' },
  { id: 'KPI_THRESHOLD_BREACH', label: 'Metric Threshold Breached', category: 'Metrics & Governance', desc: 'When a KPI crosses its warning or critical threshold' },
  { id: 'TEST_RUN_FAILED', label: 'Test Suite Run Failed', category: 'Metrics & Governance', desc: 'When an automated Test Studio run fails (ideal for alerts & defect routing)' },
  { id: 'TEST_RUN_PASSED', label: 'Test Suite Run Passed', category: 'Metrics & Governance', desc: 'When an automated Test Studio run passes all checks' },
  { id: 'INBOUND_WEBHOOK', label: 'Inbound Webhook', category: 'Manual & API', desc: 'Triggered by an external HTTP POST with HMAC-SHA256 signature' },
];

const ACTION_CATALOG = getActionsForScope('automation');
const AUTOMATION_ACTION_CATEGORIES = getActionCategoriesForScope('automation');

interface AutomationsTabProps {
  moduleId: string | undefined;
  fields?: any[];
  automations: any[];
  setAutomations: React.Dispatch<React.SetStateAction<any[]>>;
  deletedAutomationIds: string[];
  setDeletedAutomationIds: React.Dispatch<React.SetStateAction<string[]>>;
  mode?: 'module' | 'global';
  initialSelectedRuleId?: string | null;
  onSaveRule?: (rule: any) => Promise<void>;
  isSaving?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  draftMode?: boolean;
  onToggleAICopilot?: () => void;
  isAICopilotOpen?: boolean;
}

export const AutomationsTab: React.FC<AutomationsTabProps> = ({
  moduleId,
  fields = [],
  automations,
  setAutomations,
  deletedAutomationIds,
  setDeletedAutomationIds,
  mode = 'module',
  initialSelectedRuleId,
  onSaveRule,
  isSaving = false,
  onDirtyChange,
  draftMode = false,
  onToggleAICopilot,
  isAICopilotOpen = false
}) => {
  const actionPickerData = useActionPickerData();
  const [simResult, setSimResult] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simInputJson, setSimInputJson] = useState('{\n  "status": "New",\n  "priority": "High",\n  "amount": 5000\n}');
  const [quarantineItems, setQuarantineItems] = useState<any[]>([]);
  const [queueJobs, setQueueJobs] = useState<any[]>([]);
  const [loadingDlq, setLoadingDlq] = useState(false);
  const [editingQuarantineId, setEditingQuarantineId] = useState<string | null>(null);
  const [editingQuarantinePayload, setEditingQuarantinePayload] = useState<string>('');
  const { tenant, modules: customModules = [], members = [], teams = [] } = usePlatform();
  const modules = useMemo(() => {
    const existingIds = new Set((customModules || []).map((m: any) => m.id));
    const platformEntries = PLATFORM_MODULES.filter(pm => !existingIds.has(pm.id)).map(pm => ({
      id: pm.id,
      name: `${pm.name} (Platform)`,
      type: 'REGISTRY',
      isPlatformModule: true,
      layout: [
        { id: 'name', name: 'name', label: 'Name / Title', type: 'text' },
        { id: 'status', name: 'status', label: 'Status', type: 'select' },
        { id: 'email', name: 'email', label: 'Email', type: 'email' },
        { id: 'amount', name: 'amount', label: 'Amount', type: 'number' },
        { id: 'assigneeId', name: 'assigneeId', label: 'Assignee', type: 'user' }
      ]
    }));
    return [...(customModules || []), ...platformEntries];
  }, [customModules]);
  const { positions } = usePositions();
  const { lists: globalLists = [] } = useGlobalLists();
  const { session } = useAuth();
  const triageModule = modules.find((m: any) => m.isIntakeTriage === true || m.config?.isIntakeTriage === true);
  if (deletedAutomationIds.length < 0) {
    console.log(deletedAutomationIds);
  }
  const loading = false; // loader state handled by parent module editor
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(initialSelectedRuleId ?? null);

  useEffect(() => {
    if (initialSelectedRuleId !== undefined) {
      setSelectedRuleId(initialSelectedRuleId);
    }
  }, [initialSelectedRuleId]);
  
  // Runs list states
  const [runs, setRuns] = useState<any[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  // Available AI Agents for invocation (hydrated from shared registry)
  const agentsList = actionPickerData.agents || [];

  // Form states for rule editing
  // Derived active rule object
  const selectedRule = useMemo(() => {
    return automations.find(a => a.id === selectedRuleId) || null;
  }, [automations, selectedRuleId]);

  // Derived properties from active selectedRule
  const name = selectedRule ? selectedRule.name : '';
  const description = selectedRule ? selectedRule.description || '' : '';
  const isActive = selectedRule ? selectedRule.isActive : true;
  const conditions = selectedRule ? selectedRule.conditions || '' : '';
  const actions = selectedRule ? selectedRule.actions || [] : [];
  
  const inputsPayload = selectedRule?.inputs || {};
  const visualConditions = inputsPayload.visualConditions || [];
  const conditionMatchType = inputsPayload.conditionMatchType || 'AND';

  const triggerConfig = selectedRule?.triggers?.[0];
  const triggerType = triggerConfig 
    ? (triggerConfig.type === 'MODULE_EVENT' ? triggerConfig.on : triggerConfig.type)
    : 'RECORD_CREATED';

  // Local UI only states
  const [expandedActionIdx, setExpandedActionIdx] = useState<number | null>(null);
  const [fieldsEditorModes, setFieldsEditorModes] = useState<Record<number, 'visual' | 'json'>>({});
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isAdvancedCondition, setIsAdvancedCondition] = useState(false);
  const [rightSidebarTab, setRightSidebarTab] = useState<'properties' | 'dryrun' | 'runs' | 'dlq'>('properties');
  const [searchQuery, setSearchQuery] = useState('');
  const [leftSidebarCollapsed, setLeftSidebarCollapsed] = useState(false);
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(false);
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(256);
  const [rightSidebarWidth, setRightSidebarWidth] = useState(320);

  const startSidebarResize = (side: 'left' | 'right', e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = side === 'left' ? leftSidebarWidth : rightSidebarWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      if (side === 'left') {
        setLeftSidebarWidth(Math.max(220, Math.min(380, startWidth + delta)));
      } else {
        setRightSidebarWidth(Math.max(260, Math.min(460, startWidth - delta)));
      }
    };

    const onMouseUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };
  const [isTestingRun, setIsTestingRun] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<any | null>(null);
  const [showTriggerModal, setShowTriggerModal] = useState(false);
  const [triggerSearch, setTriggerSearch] = useState('');
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionSearch, setActionSearch] = useState('');
  const [actionCategory, setActionCategory] = useState('All');
  const preconditionsRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showTriggerModal && !showActionModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowTriggerModal(false);
        setShowActionModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showTriggerModal, showActionModal]);

  // Reactive property update helpers
  const handleUpdateRuleProperty = (updates: Partial<any>) => {
    if (!selectedRuleId) return;
    onDirtyChange?.(true);
    setAutomations(prev => prev.map(a => a.id === selectedRuleId ? { ...a, ...updates } : a));
  };

  const handleUpdateInputs = (updates: Partial<any>) => {
    handleUpdateRuleProperty({
      inputs: {
        ...inputsPayload,
        ...updates
      }
    });
  };

  // State wrappers for full compatibility with nested card fields
  const setName = (val: string) => handleUpdateRuleProperty({ name: val });
  const setDescription = (val: string) => handleUpdateRuleProperty({ description: val });
  const setConditions = (val: string) => handleUpdateRuleProperty({ conditions: val });

  const setActions = (newActionsOrFn: any[] | ((prev: any[]) => any[])) => {
    if (typeof newActionsOrFn === 'function') {
      const nextActions = newActionsOrFn(actions);
      handleUpdateRuleProperty({ actions: nextActions });
    } else {
      handleUpdateRuleProperty({ actions: newActionsOrFn });
    }
  };

  const setVisualConditions = (newValOrFn: any[] | ((prev: any[]) => any[])) => {
    if (typeof newValOrFn === 'function') {
      const nextVal = newValOrFn(visualConditions);
      handleUpdateInputs({ visualConditions: nextVal });
    } else {
      handleUpdateInputs({ visualConditions: newValOrFn });
    }
  };

  const setConditionMatchType = (newValOrFn: 'AND' | 'OR' | ((prev: 'AND' | 'OR') => 'AND' | 'OR')) => {
    if (typeof newValOrFn === 'function') {
      const nextVal = newValOrFn(conditionMatchType);
      handleUpdateInputs({ conditionMatchType: nextVal });
    } else {
      handleUpdateInputs({ conditionMatchType: newValOrFn });
    }
  };

  const setTriggerType = (newType: string) => {
    let triggersPayload = [];
    if (newType === 'RECORD_CREATED' || newType === 'RECORD_UPDATED') {
      triggersPayload.push({
        type: 'MODULE_EVENT',
        on: newType,
        moduleId: moduleId
      });
    } else if (newType === 'QUICK_ACTION') {
      triggersPayload.push({
        type: 'QUICK_ACTION',
        label: selectedRule?.name || '',
        icon: 'Play'
      });
    } else if (newType === 'STATUS_CHANGED') {
      triggersPayload.push({
        type: 'STATUS_CHANGED',
        fromStatus: '',
        toStatus: ''
      });
    } else if (newType === 'ASSIGNEE_CHANGED') {
      triggersPayload.push({
        type: 'ASSIGNEE_CHANGED'
      });
    } else if (newType === 'PARTICIPANTS_CHANGED') {
      triggersPayload.push({
        type: 'PARTICIPANTS_CHANGED'
      });
    } else if (newType === 'RELATION_LINKED') {
      triggersPayload.push({
        type: 'RELATION_LINKED',
        linkedModuleId: ''
      });
    } else if (newType === 'USER_MENTIONED') {
      triggersPayload.push({
        type: 'USER_MENTIONED'
      });
    } else if (newType === 'FORM_SUBMITTED') {
      triggersPayload.push({
        type: 'FORM_SUBMITTED',
        formId: 'public_form'
      });
    } else if (newType === 'CALL_ONLY') {
      triggersPayload.push({
        type: 'CALL_ONLY'
      });
    } else if (newType === 'CRON') {
      triggersPayload.push({
        type: 'CRON',
        cronExpression: '*/5 * * * *',
        moduleId: moduleId
      });
    } else if (newType === 'SLA_AGE') {
      triggersPayload.push({
        type: 'SLA_AGE',
        ageLimitHours: 24,
        moduleId: moduleId
      });
    } else if (
      newType === 'LIST_ROW_CREATED' ||
      newType === 'LIST_ROW_UPDATED' ||
      newType === 'LIST_ROW_RETIRED' ||
      newType === 'LIST_REPLACEMENT_SCHEDULED' ||
      newType === 'LIST_REPLACEMENT_ACTIVATED' ||
      newType === 'LIST_CONNECTOR_SYNCED'
    ) {
      triggersPayload.push({
        type: newType,
        listId: 'ANY'
      });
    } else if (
      newType === 'SERVICE_DESK_SESSION_STARTED' ||
      newType === 'SERVICE_DESK_ALLOCATED' ||
      newType === 'SERVICE_DESK_ESCALATED' ||
      newType === 'SERVICE_DESK_RESOLVED'
    ) {
      triggersPayload.push({
        type: newType
      });
    } else if (newType === 'KPI_THRESHOLD_BREACH') {
      triggersPayload.push({
        type: 'KPI_THRESHOLD_BREACH',
        kpiId: ''
      });
    } else if (newType === 'TEST_RUN_FAILED' || newType === 'TEST_RUN_PASSED') {
      triggersPayload.push({
        type: newType,
        suiteId: 'ANY'
      });
    } else if (newType === 'INBOUND_WEBHOOK') {
      triggersPayload.push({
        type: 'INBOUND_WEBHOOK',
        secret: ''
      });
    }
    handleUpdateRuleProperty({ triggers: triggersPayload });
  };

  const handleToggleAdvanced = () => {
    const nextVal = !isAdvancedCondition;
    setIsAdvancedCondition(nextVal);
    if (nextVal) {
      const compiled = compileVisualConditions(visualConditions, conditionMatchType, fields);
      handleUpdateRuleProperty({ conditions: compiled });
    } else {
      handleUpdateRuleProperty({ conditions: null });
    }
  };

  // Auto-selection of first rule on load
  useEffect(() => {
    if (selectedRuleId === null && automations.length > 0) {
      setSelectedRuleId(automations[0].id);
    }
  }, [automations, selectedRuleId]);

  // Selection initialization effect (load runs and advanced condition toggle)
  useEffect(() => {
    if (selectedRule) {
      if (!draftMode && selectedRule.id && !String(selectedRule.id).startsWith('temp-')) {
        viewRuns(selectedRule);
      } else {
        setRuns([]);
      }
      setSimResult(null);
      
      const inputsPayload = selectedRule.inputs || {};
      if (inputsPayload.visualConditions && Array.isArray(inputsPayload.visualConditions)) {
        setIsAdvancedCondition(false);
      } else {
        setIsAdvancedCondition(!!selectedRule.conditions);
      }
      setExpandedActionIdx(null);
      setFieldsEditorModes({});
    }
  }, [selectedRuleId]);

  // fetchAutomations is handled by the parent ModuleEditor

  const handleToggleActive = (rule: any, event: React.MouseEvent) => {
    event.stopPropagation();
    const updatedActive = !rule.isActive;
    const updated = automations.map(a => a.id === rule.id ? { ...a, isActive: updatedActive } : a);
    setAutomations(updated);
    toast.success(`Automation is now ${updatedActive ? 'active' : 'inactive'} (click Save to persist)`);
  };

  const handleDeleteRule = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const target = automations.find(a => a.id === id) || { id, name: 'this automation' };
    setRuleToDelete(target);
  };

  const confirmDeleteRule = () => {
    if (!ruleToDelete) return;
    const id = ruleToDelete.id;
    if (!String(id).startsWith('temp-')) {
      setDeletedAutomationIds(prev => [...prev, id]);
    }
    setAutomations(prev => prev.filter(a => a.id !== id));
    if (selectedRuleId === id) setSelectedRuleId(null);
    setRuleToDelete(null);
    toast.success('Automation marked for deletion (click Save to persist)');
  };

  const handleCreateRule = () => {
    const tempId = `temp-${Date.now()}`;
    const newRule = {
      id: tempId,
      name: 'New Automation',
      description: '',
      moduleId,
      inputs: {} as any,
      actions: [] as any[],
      triggers: [
        {
          type: 'MODULE_EVENT',
          on: 'RECORD_CREATED',
          moduleId
        }
      ],
      isActive: true,
      conditions: null as string | null
    };
    setAutomations([...automations, newRule]);
    setSelectedRuleId(tempId);
  };

  const handleAddAction = (type: string) => {
    const canonicalType = normalizeActionType(type);
    const newActions = [...actions, { type: canonicalType, config: getActionDefaultConfig(canonicalType) }];
    setActions(newActions);
    setExpandedActionIdx(newActions.length - 1);
  };

  const handleRemoveAction = (idx: number) => {
    const newActions = [...actions];
    newActions.splice(idx, 1);
    setActions(newActions);
    setExpandedActionIdx(null);
  };

  const handleDuplicateAction = (idx: number) => {
    const cloned = JSON.parse(JSON.stringify(actions[idx]));
    const newActions = [...actions];
    newActions.splice(idx + 1, 0, cloned);
    setActions(newActions);
    setExpandedActionIdx(idx + 1);
    toast.success('Step duplicated');
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
      const reordered = [...actions];
      const [dragged] = reordered.splice(draggedIndex, 1);
      reordered.splice(dragOverIndex, 0, dragged);
      setActions(reordered);
      
      if (expandedActionIdx !== null) {
        const target = actions[expandedActionIdx];
        const newIdx = reordered.indexOf(target);
        setExpandedActionIdx(newIdx !== -1 ? newIdx : null);
      }
      toast.success('Steps reordered');
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // handleSaveRule removed, changes are bound reactively

  const getAuthToken = () => session?.access_token || (import.meta as any).env.VITE_DEV_TOKEN || '';

  const viewRuns = async (rule: any) => {
    if (draftMode || !rule || rule.id === 'new' || String(rule.id).startsWith('temp-')) return;
    setLoadingRuns(true);
    setRuns([]);
    setExpandedRunId(null);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/${rule.id}/runs`, {
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setRuns(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load execution logs');
    } finally {
      setLoadingRuns(false);
    }
  };

  const handleDryRun = async () => {
    if (!selectedRule) return;
    let parsedInput: Record<string, any> = {};
    try {
      parsedInput = simInputJson.trim() ? JSON.parse(simInputJson) : {};
    } catch {
      toast.error('Sample input must be valid JSON.');
      return;
    }
    setIsSimulating(true);
    setSimResult(null);
    try {
      const token = getAuthToken();
      const targetId = selectedRule.id && !String(selectedRule.id).startsWith('temp-') ? selectedRule.id : 'draft';
      const res = await fetch(`${API_BASE_URL}/api/automations/${targetId}/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          input: parsedInput,
          automation: selectedRule
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Dry-run simulation failed');
      setSimResult(data);
      toast.success('Dry-run completed (no live data modified)');
    } catch (err: any) {
      toast.error(err?.message || 'Dry-run failed');
    } finally {
      setIsSimulating(false);
    }
  };

  const handleReplayRun = async (runId: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/runs/${runId}/replay`, {
        method: 'POST',
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to replay run');
      toast.success('Run replayed');
      if (selectedRule) setTimeout(() => viewRuns(selectedRule), 400);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to replay run');
    }
  };

  const fetchDlq = async () => {
    if (draftMode) return;
    setLoadingDlq(true);
    try {
      const token = getAuthToken();
      const headers = {
        'x-tenant-id': tenant.id || '',
        'Authorization': `Bearer ${token}`
      };
      const [qRes, jRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/automations/quarantine`, { headers }),
        fetch(`${API_BASE_URL}/api/automations/queue`, { headers })
      ]);
      if (qRes.ok) {
        const qData = await qRes.json();
        setQuarantineItems(Array.isArray(qData) ? qData : []);
      }
      if (jRes.ok) {
        const jData = await jRes.json();
        setQueueJobs(Array.isArray(jData) ? jData : []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load dead-letter queue');
    } finally {
      setLoadingDlq(false);
    }
  };

  const handleReleaseQuarantine = async (itemId: string) => {
    try {
      let editedPayload: any = undefined;
      if (editingQuarantineId === itemId && editingQuarantinePayload.trim()) {
        try {
          editedPayload = JSON.parse(editingQuarantinePayload);
        } catch {
          toast.error('Edited payload must be valid JSON.');
          return;
        }
      }
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine/${itemId}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(editedPayload !== undefined ? { payload: editedPayload } : {})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to release quarantined item');
      toast.success('Quarantined item released and executed');
      setEditingQuarantineId(null);
      setEditingQuarantinePayload('');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to release quarantined item');
    }
  };

  const handleRejectQuarantine = async (itemId: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/quarantine/${itemId}/reject`, {
        method: 'POST',
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to reject quarantined item');
      toast.success('Quarantined item rejected');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject item');
    }
  };

  const handleReplayQueueJob = async (jobId: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/queue/${jobId}/replay`, {
        method: 'POST',
        headers: {
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to replay job');
      toast.success('Job queued for retry');
      fetchDlq();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to replay job');
    }
  };

  const handleTestRun = async () => {
    if (!selectedRule) return;
    if (draftMode || String(selectedRule.id).startsWith('temp-')) {
      toast.info('Save this automation before running a live test, or use Dry Run to simulate safely.');
      return;
    }
    if (!selectedRule.isActive) {
      toast.info('Enable this automation before running a live test.');
      return;
    }
    setIsTestingRun(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/automations/${selectedRule.id}/trigger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ inputs: {} })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to trigger test run');
      }
      toast.success('Live test run triggered');
      setRightSidebarCollapsed(false);
      setRightSidebarTab('runs');
      setTimeout(() => viewRuns(selectedRule), 500);
    } catch (err: any) {
      toast.error(err?.message || 'Test run failed');
    } finally {
      setIsTestingRun(false);
    }
  };

  const handleAddConditionRow = () => {
    const defaultField = fields[0]?.id || '';
    setVisualConditions(prev => [
      ...prev,
      {
        id: `cond-${Math.random().toString(36).substring(2, 9)}`,
        fieldId: defaultField,
        operator: 'equals',
        value: ''
      }
    ]);
  };

  const handleUpdateConditionRow = (id: string, updates: Partial<VisualConditionRow>) => {
    setVisualConditions(prev => prev.map(row => {
      if (row.id === id) {
        const updated = { ...row, ...updates };
        if (updates.fieldId !== undefined) {
          const newField = fields.find(f => f.id === updates.fieldId || f.name === updates.fieldId);
          const ops = getFieldOperators(newField);
          updated.operator = ops[0]?.value || 'equals';
          updated.value = newField?.type === 'checkbox' || newField?.type === 'boolean' ? 'true' : '';
        }
        return updated;
      }
      return row;
    }));
  };

  const handleRemoveConditionRow = (id: string) => {
    setVisualConditions(prev => prev.filter(row => row.id !== id));
  };

  const filteredAutomations = useMemo(() => {
    return automations.filter(rule => 
      rule.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (rule.description || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [automations, searchQuery]);

  return (
    <div className="flex h-full w-full bg-zinc-50/40 dark:bg-zinc-950 overflow-hidden">
      
      {/* COLUMN 1: Rules Directory Sidebar */}
      {!leftSidebarCollapsed && (
      <aside
        style={{ width: leftSidebarWidth }}
        className="relative flex-shrink-0 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col"
      >
        <div
          onMouseDown={(e) => startSidebarResize('left', e)}
          className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
          title="Drag to resize automations panel"
        />
        <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Zap size={14} className="text-indigo-500 shrink-0" />
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">Automations</span>
            <span className="px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-500">
              {automations.length}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCreateRule}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium transition-colors cursor-pointer"
              title="New automation"
            >
              <Plus size={12} />
              New
            </button>
            <button
              type="button"
              onClick={() => setLeftSidebarCollapsed(true)}
              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Collapse automations list"
            >
              <ChevronLeft size={14} />
            </button>
          </div>
        </div>
        
        {/* Search */}
        <div className="p-3 pb-2 shrink-0">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search automations..."
              className="w-full h-8 bg-zinc-100/80 dark:bg-zinc-800/80 border border-transparent rounded-lg pl-8 pr-8 text-xs focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 transition-all dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5 custom-scrollbar">
          {loading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="animate-spin text-indigo-500 w-4 h-4" />
              <p className="text-[11px] text-zinc-400">Loading...</p>
            </div>
          ) : filteredAutomations.map((rule) => {
            const isSelected = selectedRuleId === rule.id;
            const triggers = rule.triggers || [];
            const isQuickAction = triggers.some((t: any) => t.type === 'QUICK_ACTION');
            
            return (
              <button
                key={rule.id}
                onClick={() => setSelectedRuleId(rule.id)}
                className={cn(
                  "w-full text-left p-3 rounded-xl border transition-all flex flex-col gap-1.5 group select-none relative cursor-pointer",
                  isSelected
                    ? "bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-zinc-900 dark:text-white"
                    : "bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                )}
              >
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="text-xs font-medium truncate">{rule.name}</span>
                  <span className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px] font-medium shrink-0",
                    rule.isActive
                      ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                  )}>
                    {rule.isActive ? 'Active' : 'Paused'}
                  </span>
                </div>
                
                <div className="flex items-center justify-between w-full pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className="text-[10px] text-zinc-400">
                    {isQuickAction ? 'Quick Action' : `${(rule.actions || []).length} steps`}
                  </span>
                  
                  <div className="flex items-center gap-1">
                    <div 
                      onClick={(e) => handleToggleActive(rule, e)}
                      className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors"
                      title={rule.isActive ? 'Deactivate' : 'Activate'}
                    >
                      {rule.isActive ? <ToggleRight size={13} className="text-emerald-500" /> : <ToggleLeft size={13} />}
                    </div>
                    <div 
                      onClick={(e) => handleDeleteRule(rule.id, e)}
                      className="p-0.5 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={11} />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
          {!loading && filteredAutomations.length === 0 && (
            <p className="text-xs text-zinc-400 text-center py-8">No automations found</p>
          )}
        </div>
      </aside>
      )}

      {selectedRuleId !== null ? (
        <>
          {/* COLUMN 2 (Center): Zapier/Jira-Style Vertical Flow Pipeline */}
          <main className="flex-1 bg-zinc-50/70 dark:bg-zinc-950 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] flex flex-col min-w-0 overflow-hidden">
            {/* Aligned h-11 Top Bar */}
            <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {leftSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setLeftSidebarCollapsed(false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronRight size={13} />
                    <span>Automations</span>
                  </button>
                )}
                <Zap size={14} className="text-indigo-500 shrink-0" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {name || 'Untitled Automation'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                  {actions.length} {actions.length === 1 ? 'action' : 'actions'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActionSearch('');
                    setActionCategory('All');
                    setShowActionModal(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Action</span>
                </button>
                {!draftMode && (
                  <button
                    type="button"
                    onClick={handleTestRun}
                    disabled={isTestingRun}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer"
                    title="Execute a live test run of this automation"
                  >
                    <Play size={12} className="text-indigo-500" />
                    <span>{isTestingRun ? 'Running...' : 'Live Run'}</span>
                  </button>
                )}
                {onToggleAICopilot && (
                  <button
                    type="button"
                    onClick={onToggleAICopilot}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                      isAICopilotOpen
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    )}
                    title="Open Aurora AI Copilot"
                  >
                    <Sparkles size={13} className="text-indigo-500" />
                    <span>AI</span>
                  </button>
                )}
                {onSaveRule && selectedRule && (
                  <BuilderSaveButton
                    onClick={() => onSaveRule(selectedRule)}
                    isSaving={isSaving}
                    hasChanges
                    title="Save Automation"
                  />
                )}
                {rightSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setRightSidebarCollapsed(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={13} />
                    <span>Settings</span>
                  </button>
                )}
              </div>
            </div>

            {/* Vertical Pipeline Canvas */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-7 custom-scrollbar">
              <div className="max-w-2xl mx-auto flex flex-col items-center">
                {/* 1. WHEN — Trigger Card */}
                {(() => {
                  const activeTrigger = TRIGGER_CATALOG.find(t => t.id === triggerType) || {
                    id: triggerType,
                    label: triggerType,
                    category: 'Event',
                    desc: 'Triggers this automation flow'
                  };
                  return (
                    <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Zap size={17} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold uppercase tracking-wide">
                              When
                            </span>
                            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {activeTrigger.label}
                            </h3>
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                            {activeTrigger.desc}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTriggerSearch('');
                          setShowTriggerModal(true);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    </div>
                  );
                })()}

                <div className="w-px h-5 bg-zinc-300 dark:bg-zinc-700" />

                {/* 2. IF — Filter Conditions Card */}
                <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs px-4 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Filter size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-semibold uppercase tracking-wide">
                          If
                        </span>
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {isAdvancedCondition && conditions
                            ? 'Custom expression filter'
                            : visualConditions.length > 0
                              ? `Match ${conditionMatchType === 'OR' ? 'ANY' : 'ALL'} of ${visualConditions.length} condition${visualConditions.length === 1 ? '' : 's'}`
                              : 'All matching records (no filter)'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (visualConditions.length === 0 && !isAdvancedCondition) {
                        handleAddConditionRow();
                      }
                      setRightSidebarCollapsed(false);
                      setRightSidebarTab('properties');
                      setTimeout(() => {
                        preconditionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 60);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer shrink-0"
                  >
                    {visualConditions.length > 0 || conditions ? 'Edit' : '+ Filter'}
                  </button>
                </div>

                <div className="w-px h-5 bg-zinc-300 dark:bg-zinc-700" />

                {/* 3. THEN — Action Steps */}
                <div className="w-full space-y-3">
              {actions.map((action: any, idx: number) => (
                <div 
                  key={idx}
                  draggable
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={cn(
                    "bg-white dark:bg-zinc-900 border rounded-2xl shadow-sm transition-all duration-200",
                    draggedIndex === idx ? "opacity-35 border-dashed border-indigo-400" : "border-zinc-200 dark:border-zinc-800",
                    dragOverIndex === idx && draggedIndex !== idx ? "border-t-4 border-t-indigo-500 scale-[0.99] translate-y-1" : ""
                  )}
                >
                  <div 
                    onClick={() => setExpandedActionIdx(expandedActionIdx === idx ? null : idx)}
                    className="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors select-none rounded-t-2xl"
                  >
                    <div className="flex items-center gap-3">
                      <GripVertical size={14} className="text-zinc-400 cursor-grab active:cursor-grabbing shrink-0" />
                      <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center text-[10px] font-bold">{idx + 1}</span>
                      <div>
                        <p className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                          {action.config?.stepName || resolveActionDefinition(action.type)?.label || action.type.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[8px] text-zinc-400 mt-0.5">
                          {action.config?.stepName ? (resolveActionDefinition(action.type)?.label || action.type.replace(/_/g, ' ')) : 'Configure step details'}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateAction(idx);
                        }}
                        className="p-1.5 text-zinc-400 hover:text-indigo-500 hover:bg-indigo-500/5 rounded-lg transition-all cursor-pointer"
                        title="Duplicate Step"
                      >
                        <Copy size={12} />
                      </button>
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveAction(idx);
                        }}
                        className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/5 rounded-lg transition-all cursor-pointer"
                        title="Remove Step"
                      >
                        <Trash2 size={12} />
                      </button>
                      {expandedActionIdx === idx ? <ChevronUp size={14} className="text-zinc-400" /> : <ChevronDown size={14} className="text-zinc-400" />}
                    </div>
                  </div>

                  {expandedActionIdx === idx && (
                    <div className="px-6 pb-6 pt-4 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/20 space-y-4">
                      {/* Step Name / Label Input */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-zinc-400">Step Custom Label</label>
                        <input
                          type="text"
                          placeholder="e.g. Send manager approval alert"
                          value={action.config?.stepName || ''}
                          onChange={(e) => {
                            const updated = [...actions];
                            if (!updated[idx].config) updated[idx].config = {};
                            updated[idx].config.stepName = e.target.value;
                            setActions(updated);
                          }}
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                                           {/* Shared Action Config Panel (Single Source of Truth with Workflow Studio) */}
                      {!['IF_CONDITION', 'SWITCH_CASE', 'LOOP_FOREACH', 'DELAY'].includes(action.type) && (
                        <SharedActionConfigPanel
                          actionType={action.type}
                          config={action.config || {}}
                          onChange={(patch) => {
                            const updated = [...actions];
                            updated[idx] = {
                              ...updated[idx],
                              config: { ...(updated[idx].config || {}), ...patch },
                            };
                            setActions(updated);
                            onDirtyChange?.(true);
                          }}
                          flatFields={fields}
                          pickerData={actionPickerData}
                          scope="automation"
                        />
                      )}

                      {action.type === 'IF_CONDITION' && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Condition Expression</label>
                          <input
                            type="text"
                            placeholder="e.g. amount > 5000 && priority == 'High'"
                            value={action.config?.condition || ''}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = { ...updated[idx], config: { ...(updated[idx].config || {}), condition: e.target.value } };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-white"
                          />
                          <p className="text-[11px] text-zinc-500">Evaluates against record fields, prior step outputs, KPIs, and rule outputs.</p>
                        </div>
                      )}

                      {action.type === 'SWITCH_CASE' && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Value to Match</label>
                          <input
                            type="text"
                            placeholder="e.g. {{trigger.record.category}}"
                            value={action.config?.switchValue || ''}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = { ...updated[idx], config: { ...(updated[idx].config || {}), switchValue: e.target.value } };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                      )}

                      {action.type === 'LOOP_FOREACH' && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">List / Array Path (max 100 items)</label>
                          <input
                            type="text"
                            placeholder="e.g. steps.0.output.rows"
                            value={action.config?.arrayPath || ''}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = { ...updated[idx], config: { ...(updated[idx].config || {}), arrayPath: e.target.value } };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                      )}

                      {action.type === 'DELAY' && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Pause Duration (seconds, max 30s inline)</label>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={action.config?.delaySeconds ?? 5}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = { ...updated[idx], config: { ...(updated[idx].config || {}), delaySeconds: Math.min(30, Math.max(1, Number(e.target.value) || 1)) } };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white"
                          />
                        </div>
                      )}

                      {/* Step Reliability: Error Policy, Retries & Idempotency */}
                      <div className="pt-3 mt-2 border-t border-zinc-200/70 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500 block">On step failure</label>
                          <select
                            value={action.onError || 'stop'}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = { ...updated[idx], onError: e.target.value };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer"
                          >
                            <option value="stop">Stop automation</option>
                            <option value="continue">Continue to next step</option>
                            <option value="dead_letter">Send to Dead-Letter Queue</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500 block">Auto-retries (backoff)</label>
                          <select
                            value={action.config?.maxRetries ?? 0}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = {
                                ...updated[idx],
                                config: { ...(updated[idx].config || {}), maxRetries: Number(e.target.value) }
                              };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer"
                          >
                            <option value={0}>No retries</option>
                            <option value={1}>1 retry</option>
                            <option value={2}>2 retries</option>
                            <option value={3}>3 retries (recommended)</option>
                            <option value={5}>5 retries</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500 block">Idempotency Key (optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. {{trigger.record.id}}"
                            value={action.config?.idempotencyKey || ''}
                            onChange={(e) => {
                              const updated = [...actions];
                              updated[idx] = {
                                ...updated[idx],
                                config: { ...(updated[idx].config || {}), idempotencyKey: e.target.value }
                              };
                              setActions(updated);
                              onDirtyChange?.(true);
                            }}
                            className="w-full h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] font-mono text-zinc-700 dark:text-zinc-300"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
                </div>

                {actions.length > 0 && <div className="w-px h-5 bg-zinc-300 dark:bg-zinc-700" />}

                {/* Add Action CTA */}
                <button
                  type="button"
                  onClick={() => {
                    setActionSearch('');
                    setActionCategory('All');
                    setShowActionModal(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-2xs transition-colors cursor-pointer"
                >
                  <Plus size={14} className="text-indigo-500" />
                  <span>{actions.length === 0 ? 'Add first action' : 'Add action'}</span>
                </button>
              </div>
            </div>
          </main>

          {/* COLUMN 4: Properties Sidebar & Logs History */}
          {!rightSidebarCollapsed && (
          <aside
            style={{ width: rightSidebarWidth }}
            className="relative flex-shrink-0 bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col"
          >
            <div
              onMouseDown={(e) => startSidebarResize('right', e)}
              className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
              title="Drag to resize properties panel"
            />
            
            {/* Aligned h-11 Header: Settings | Dry Run | Runs | DLQ */}
            <div className="h-11 px-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1 shrink-0">
              <div className={cn("flex-1 grid gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg", draftMode ? "grid-cols-2" : "grid-cols-4")}>
                <button
                  type="button"
                  onClick={() => setRightSidebarTab('properties')}
                  className={cn(
                    "py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate",
                    rightSidebarTab === 'properties'
                      ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  )}
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => setRightSidebarTab('dryrun')}
                  className={cn(
                    "py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate",
                    rightSidebarTab === 'dryrun'
                      ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  )}
                >
                  Dry Run
                </button>
                {!draftMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRightSidebarTab('runs');
                        viewRuns(selectedRule);
                      }}
                      className={cn(
                        "py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate",
                        rightSidebarTab === 'runs'
                          ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                      )}
                    >
                      Runs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRightSidebarTab('dlq');
                        fetchDlq();
                      }}
                      className={cn(
                        "py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate",
                        rightSidebarTab === 'dlq'
                          ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                      )}
                    >
                      DLQ
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRightSidebarCollapsed(true)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                title="Collapse settings"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="flex-1 p-4 flex flex-col gap-5 overflow-y-auto custom-scrollbar">

            {rightSidebarTab === 'properties' ? (
              <div className="space-y-6 flex-1">
                
                {/* Properties form */}
                <div className="space-y-3.5">
                  <h4 className="text-[9px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest px-1">Properties</h4>
                  
                  <div className="space-y-3 bg-zinc-50/35 dark:bg-zinc-900/10 p-4 border border-zinc-200 dark:border-zinc-800/80 rounded-2xl">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-500">Automation Name</label>
                      <input 
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        placeholder="Automation Name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-500">Description</label>
                      <input 
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        placeholder="Description"
                      />
                    </div>
                    {mode === 'global' && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Target Module</label>
                        <select
                          value={selectedRule?.moduleId || ''}
                          onChange={(e) => {
                            const nextModId = e.target.value || null;
                            const nextTriggers = Array.isArray(selectedRule?.triggers) && selectedRule.triggers.length > 0
                              ? [{ ...selectedRule.triggers[0], moduleId: nextModId }, ...selectedRule.triggers.slice(1)]
                              : selectedRule?.triggers;
                            handleUpdateRuleProperty({ moduleId: nextModId, ...(nextTriggers ? { triggers: nextTriggers } : {}) });
                          }}
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">Global (Workspace-wide)</option>
                          {modules.map((m: any) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer select-none" htmlFor="activeToggle">Enabled</label>
                      <button
                        id="activeToggle"
                        type="button"
                        onClick={(e) => {
                          if (selectedRule) handleToggleActive(selectedRule, e);
                        }}
                        className="text-zinc-400 hover:text-zinc-600 transition-colors"
                      >
                        {isActive ? (
                          <ToggleRight className="w-8 h-8 text-indigo-500" />
                        ) : (
                          <ToggleLeft className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Trigger configuration details */}
                {selectedRule && (
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 px-1">Trigger Settings</h4>
                    <div className="space-y-3 bg-zinc-50/40 dark:bg-zinc-900/20 p-3.5 border border-zinc-200 dark:border-zinc-800/80 rounded-xl">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-zinc-500">When</label>
                        <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 px-2.5 py-1 rounded-lg max-w-max">
                          {TRIGGER_CATALOG.find((t) => t.id === triggerType)?.label || triggerType.replace(/_/g, ' ')}
                        </div>
                      </div>

                      {triggerType === 'STATUS_CHANGED' && (
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500 block">From Stage (optional)</label>
                            <input
                              type="text"
                              placeholder="Any stage"
                              value={triggerConfig?.fromStatus || ''}
                              onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'STATUS_CHANGED', fromStatus: e.target.value }] })}
                              className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500 block">To Stage</label>
                            <input
                              type="text"
                              placeholder="e.g. Approved"
                              value={triggerConfig?.toStatus || ''}
                              onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'STATUS_CHANGED', toStatus: e.target.value }] })}
                              className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {triggerType === 'SLA_AGE' && (
                        <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">Age Threshold (hours)</label>
                          <input
                            type="number"
                            min={1}
                            value={triggerConfig?.ageLimitHours ?? 24}
                            onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'SLA_AGE', ageLimitHours: Math.max(1, Number(e.target.value) || 24) }] })}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs"
                          />
                        </div>
                      )}

                      {triggerType === 'FORM_SUBMITTED' && (
                        <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">Target Form</label>
                          <select
                            value={triggerConfig?.formId || ''}
                            onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'FORM_SUBMITTED', formId: e.target.value }] })}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs"
                          >
                            <option value="">Any Form</option>
                            {(actionPickerData.forms || []).map((f: any) => (
                              <option key={f.id} value={f.id}>{f.name || f.title}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {triggerType === 'KPI_THRESHOLD_BREACH' && (
                        <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">Monitored Metric (KPI)</label>
                          <select
                            value={triggerConfig?.kpiId || ''}
                            onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'KPI_THRESHOLD_BREACH', kpiId: e.target.value }] })}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs"
                          >
                            <option value="">Choose a Metric...</option>
                            {(actionPickerData.kpis || []).map((k: any) => (
                              <option key={k.id} value={k.id}>{k.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {triggerType === 'RELATION_LINKED' && (
                        <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">Related Module</label>
                          <select
                            value={triggerConfig?.linkedModuleId || ''}
                            onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'RELATION_LINKED', linkedModuleId: e.target.value }] })}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs"
                          >
                            <option value="">Any Module</option>
                            {modules.map((m: any) => (
                              <option key={m.id} value={m.id}>{m.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {(triggerType === 'TEST_RUN_FAILED' || triggerType === 'TEST_RUN_PASSED') && (
                        <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">
                            Test Suite ID (leave &quot;ANY&quot; to listen to all suites)
                          </label>
                          <input
                            type="text"
                            value={triggerConfig?.suiteId || 'ANY'}
                            onChange={(e) =>
                              handleUpdateRuleProperty({
                                triggers: [{ ...triggerConfig, type: triggerType, suiteId: e.target.value || 'ANY' }],
                              })
                            }
                            placeholder="ANY or specific Test Suite ID"
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono"
                          />
                        </div>
                      )}

                      {triggerType === 'INBOUND_WEBHOOK' && (
                        <div className="space-y-1.5 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                          <label className="text-[11px] font-medium text-zinc-500 block">Webhook Endpoint</label>
                          <code className="block px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-950 text-[10px] font-mono text-zinc-700 dark:text-zinc-300 break-all">
                            POST {API_BASE_URL}/api/public/webhooks/{selectedRule?.id || '<id>'}
                          </code>
                          <label className="text-[11px] font-medium text-zinc-500 block pt-1">HMAC Signing Secret</label>
                          <input
                            type="password"
                            placeholder="Enter signing secret (sent via x-aurora-signature)"
                            value={triggerConfig?.secret || ''}
                            onChange={(e) => handleUpdateRuleProperty({ triggers: [{ ...triggerConfig, type: 'INBOUND_WEBHOOK', secret: e.target.value }] })}
                            className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono"
                          />
                        </div>
                      )}

                      {triggerType.startsWith('LIST_') && (
                        <div className="space-y-1.5 pt-1.5 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                          <label className="text-[10px] font-bold text-zinc-500 dark:text-zinc-500">Target Global List</label>
                          <select
                            value={triggerConfig?.listId || 'ANY'}
                            onChange={(e) => {
                              const updatedTrigger = {
                                ...triggerConfig,
                                type: triggerType,
                                listId: e.target.value,
                              };
                              handleUpdateRuleProperty({ triggers: [updatedTrigger] });
                            }}
                            className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white cursor-pointer focus:outline-none focus:border-indigo-500"
                          >
                            <option value="ANY">Any Global List</option>
                            {globalLists.map((lst) => (
                              <option key={lst.id} value={lst.id}>
                                {lst.name}
                              </option>
                            ))}
                          </select>
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                            Payload includes list name, row ID, row data, and sync summary for notifications or downstream actions.
                          </p>
                        </div>
                      )}

                      {/* If triggerType is FORM_SUBMITTED or CRON (Scheduled Interval) */}
                      {((moduleId && triageModule && moduleId === triageModule.id) || triggerType === 'FORM_SUBMITTED' || triggerType === 'CRON') && (
                        <div className="space-y-3 pt-1.5 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-zinc-500 dark:text-zinc-500">Trigger Mode</label>
                            <select
                              value={
                                triggerType === 'CRON'
                                  ? (triggerConfig?.cronExpression === 'GLOBAL' ? 'GLOBAL_SCHEDULE' : 'CUSTOM_SCHEDULE')
                                  : 'IMMEDIATE'
                              }
                              onChange={(e) => {
                                const mode = e.target.value;
                                if (mode === 'IMMEDIATE') {
                                  setTriggerType('FORM_SUBMITTED');
                                } else if (mode === 'GLOBAL_SCHEDULE') {
                                  const updatedTrigger = {
                                    type: 'CRON',
                                    cronExpression: 'GLOBAL',
                                    moduleId: moduleId
                                  };
                                  handleUpdateRuleProperty({ triggers: [updatedTrigger] });
                                } else {
                                  const updatedTrigger = {
                                    type: 'CRON',
                                    cronExpression: '*/5 * * * *',
                                    moduleId: moduleId
                                  };
                                  handleUpdateRuleProperty({ triggers: [updatedTrigger] });
                                }
                              }}
                              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white cursor-pointer focus:outline-none focus:border-indigo-500"
                            >
                              <option value="IMMEDIATE">Immediately (On Form Submission)</option>
                              <option value="GLOBAL_SCHEDULE">Use Global Queue Schedule</option>
                              <option value="CUSTOM_SCHEDULE">Custom Schedule</option>
                            </select>
                          </div>

                          {triggerType === 'CRON' && triggerConfig?.cronExpression !== 'GLOBAL' && (
                            <div className="space-y-3">
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-zinc-500 dark:text-zinc-500">Distribution Schedule</label>
                                <select
                                  value={
                                    ['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 0 * * *'].includes(triggerConfig?.cronExpression || '')
                                      ? (triggerConfig?.cronExpression || '*/5 * * * *')
                                      : 'CUSTOM'
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const updatedTrigger = { ...triggerConfig, type: 'CRON', moduleId: moduleId };
                                    if (val !== 'CUSTOM') {
                                      updatedTrigger.cronExpression = val;
                                    } else {
                                      updatedTrigger.cronExpression = '*/5 9-17 * * 1-5'; // Default custom cron
                                    }
                                    handleUpdateRuleProperty({ triggers: [updatedTrigger] });
                                  }}
                                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white cursor-pointer focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="*/5 * * * *">Every 5 Minutes</option>
                                  <option value="*/15 * * * *">Every 15 Minutes</option>
                                  <option value="0 * * * *">Hourly</option>
                                  <option value="0 0 * * *">Daily at Midnight</option>
                                  <option value="CUSTOM">Custom Cron Expression</option>
                                </select>
                              </div>

                              {(!['*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 0 * * *'].includes(triggerConfig?.cronExpression || '') || triggerConfig?.cronExpression === 'CUSTOM') && (
                                <div className="space-y-1 animate-in fade-in duration-100">
                                  <label className="text-[10px] font-bold text-zinc-500 dark:text-zinc-500">Cron Expression</label>
                                  <input
                                    type="text"
                                    value={triggerConfig?.cronExpression || ''}
                                    onChange={(e) => {
                                      const updatedTrigger = {
                                        ...triggerConfig,
                                        type: 'CRON',
                                        cronExpression: e.target.value,
                                        moduleId: moduleId
                                      };
                                      handleUpdateRuleProperty({ triggers: [updatedTrigger] });
                                    }}
                                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 font-mono text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                    placeholder="e.g. */5 9-17 * * 1-5"
                                  />
                                  <p className="text-[8px] text-zinc-400 leading-normal px-1">Five space-separated values: minute hour day-of-month month day-of-week.</p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Preconditions visual editor */}
                <div ref={preconditionsRef} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80 pb-1.5">
                    <h4 className="text-[9px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest px-1">Precondition Gates</h4>
                    <button
                      type="button"
                      onClick={handleToggleAdvanced}
                      className="text-[8px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      {isAdvancedCondition ? <Sparkles size={8} /> : <Code size={8} />}
                      <span>{isAdvancedCondition ? "Visual" : "Developer"}</span>
                    </button>
                  </div>

                  {isAdvancedCondition ? (
                    <div className="space-y-2">
                      <textarea 
                        value={conditions}
                        onChange={(e) => setConditions(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 font-mono text-[9.5px] text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 h-20"
                        placeholder="e.g. amount &gt; 5000"
                      />
                      <p className="text-[8px] text-zinc-400 leading-normal px-1">Write Javascript logical criteria. E.g. `amount &gt; 5000`.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visualConditions.length > 0 && (
                        <div className="flex items-center gap-1 p-1 text-[9px] text-zinc-500 font-bold uppercase tracking-wider">
                          <span>Match</span>
                          <select
                            value={conditionMatchType}
                            onChange={(e) => setConditionMatchType(e.target.value as any)}
                            className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-1.5 py-0.5 text-[9px] text-indigo-600 cursor-pointer"
                          >
                            <option value="AND">ALL (AND)</option>
                            <option value="OR">ANY (OR)</option>
                          </select>
                          <span>of:</span>
                        </div>
                      )}
                      
                      <div className="space-y-2">
                        {visualConditions.map((row: any) => {
                          const selectedField = fields.find(f => f.id === row.fieldId || f.name === row.fieldId);
                          const operators = getFieldOperators(selectedField);
                          
                          return (
                            <div key={row.id} className="p-3 bg-zinc-50/40 dark:bg-zinc-900/10 border border-zinc-200 dark:border-zinc-800/80 rounded-xl flex flex-col gap-2 relative group animate-in fade-in duration-100">
                              <select
                                value={selectedField?.id || row.fieldId}
                                onChange={(e) => handleUpdateConditionRow(row.id, { fieldId: e.target.value })}
                                className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10.5px] text-zinc-900 dark:text-white cursor-pointer"
                              >
                                <option value="">Select Field...</option>
                                {fields.filter(f => f.id).map(f => (
                                  <option key={f.id} value={f.id}>{f.label || f.name || f.id}</option>
                                ))}
                              </select>
                              
                              <div className="flex gap-2">
                                <select
                                  value={row.operator}
                                  onChange={(e) => handleUpdateConditionRow(row.id, { operator: e.target.value })}
                                  className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10.5px] text-zinc-900 dark:text-white cursor-pointer"
                                >
                                  {operators.map(op => (
                                    <option key={op.value} value={op.value}>{op.label}</option>
                                  ))}
                                </select>
                                
                                <button
                                  type="button"
                                  onClick={() => handleRemoveConditionRow(row.id)}
                                  className="p-1 text-zinc-400 hover:text-red-500 hover:bg-red-500/5 rounded transition-all shrink-0 cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                              
                              {!['is_empty', 'is_not_empty'].includes(row.operator) && (
                                <div>
                                  {(selectedField?.type === 'checkbox' || selectedField?.type === 'boolean') ? (
                                    <select
                                      value={row.value}
                                      onChange={(e) => handleUpdateConditionRow(row.id, { value: e.target.value })}
                                      className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10.5px] text-zinc-900 dark:text-white cursor-pointer"
                                    >
                                      <option value="true">True</option>
                                      <option value="false">False</option>
                                    </select>
                                  ) : (
                                    <input
                                      type={(selectedField?.type === 'number' || selectedField?.type === 'currency') ? 'number' : 'text'}
                                      value={row.value}
                                      onChange={(e) => handleUpdateConditionRow(row.id, { value: e.target.value })}
                                      className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[10.5px] text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                      placeholder="Match value..."
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {visualConditions.length === 0 && (
                          <p className="text-[9px] text-zinc-400 italic text-center py-2">Automation will run unconditionally.</p>
                        )}
                        
                        <button
                          type="button"
                          onClick={handleAddConditionRow}
                          className="flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/50 text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl text-[10px] font-bold transition-all w-full justify-center cursor-pointer"
                        >
                          <Plus size={11} />
                          Add Condition Row
                        </button>

                        <div className="pt-3 mt-2 border-t border-zinc-200/80 dark:border-zinc-800">
                          <RuleGuardPicker
                            value={inputsPayload.validationRulesetId || ''}
                            onChange={(rulesetId) =>
                              handleUpdateRuleProperty({
                                inputs: { ...inputsPayload, validationRulesetId: rulesetId || undefined },
                              })
                            }
                            label="Require Rule to Pass (Precondition Guard)"
                            helperText="Only run this automation if the selected Rules Studio rule passes on the record."
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Variable tags helper */}
                <div className="bg-gradient-to-br from-indigo-500/5 via-violet-500/5 to-transparent border border-indigo-500/10 rounded-2xl p-4 flex-shrink-0 mt-auto">
                  <h5 className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
                    <HelpCircle size={10} />
                    Context Variables
                  </h5>
                  <p className="text-[8px] text-zinc-500 leading-relaxed mt-1">
                    Reference properties with double curly braces `{"{{ ... }}"}`:
                  </p>
                  <ul className="text-[7.5px] text-zinc-400 mt-1.5 space-y-1 list-disc list-inside">
                    <li>`{"{{ trigger.record.field }}"}` - Trigger field</li>
                    <li>`{"{{ trigger.record.id }}"}` - Trigger ID</li>
                    <li>`{"{{ steps.0.output.id }}"}` - Action ID output</li>
                  </ul>
                </div>
              </div>
            ) : rightSidebarTab === 'dryrun' ? (
              /* Safe Server-Side Dry-Run Simulator */
              <div className="flex-grow flex flex-col gap-3 min-h-0">
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  <strong>Dry-Run Simulator:</strong> Tests preconditions and every action step safely without writing to records, sending emails, or calling external webhooks.
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">Sample Record / Input JSON</label>
                  <textarea
                    value={simInputJson}
                    onChange={(e) => setSimInputJson(e.target.value)}
                    rows={5}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                    placeholder='{"status": "New", "amount": 5000}'
                  />
                </div>

                <button
                  type="button"
                  onClick={handleDryRun}
                  disabled={isSimulating}
                  className="w-full h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isSimulating ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
                  <span>{isSimulating ? 'Simulating...' : 'Run Dry-Run Simulation'}</span>
                </button>

                {simResult && (
                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar pt-1">
                    <div className={cn(
                      "p-2.5 rounded-xl border text-xs flex items-center justify-between",
                      simResult.status === 'SUCCESS'
                        ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                        : simResult.status === 'SKIPPED'
                        ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                        : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                    )}>
                      <span className="font-semibold">[DRY RUN] {simResult.status || 'COMPLETED'}</span>
                      {typeof simResult.durationMs === 'number' && (
                        <span className="text-[10px] font-mono">{simResult.durationMs}ms</span>
                      )}
                    </div>
                    {simResult.reason && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">{simResult.reason}</p>
                    )}
                    <div className="space-y-1.5">
                      {((simResult.stepLogs as any[]) || []).map((step, sIdx) => {
                        const def = resolveActionDefinition(step.actionType);
                        return (
                          <div key={sIdx} className="p-2.5 bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-zinc-800 dark:text-zinc-200">{sIdx + 1}. {def?.label || step.actionType}</span>
                              <span className={cn(
                                "text-[10px] font-semibold uppercase",
                                ['SUCCESS', 'SIMULATED', 'PASSED', 'SIMULATED_WRITE'].includes(String(step.status || '').toUpperCase())
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                : ['SKIPPED', 'WAITING'].includes(String(step.status || '').toUpperCase())
                                  ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                              )}>{step.status}</span>
                            </div>
                            {step.output && (
                              <pre className="p-1.5 bg-white dark:bg-zinc-950 rounded-lg text-[10px] font-mono text-zinc-600 dark:text-zinc-300 max-h-24 overflow-y-auto whitespace-pre-wrap break-all">
                                {JSON.stringify(step.output, null, 2)}
                              </pre>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : rightSidebarTab === 'runs' ? (
              /* Diagnostic Runs Log list */
              <div className="flex-grow flex flex-col gap-4 min-h-0">
                <div className="flex items-center justify-between flex-shrink-0">
                  <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Execution History</h4>
                  <button 
                    type="button"
                    onClick={() => viewRuns(selectedRule)}
                    className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                    title="Refresh logs"
                  >
                    <RefreshCw size={12} className={loadingRuns ? 'animate-spin' : ''} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  {loadingRuns ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="animate-spin text-indigo-500 w-4 h-4" />
                      <span className="text-xs text-zinc-400">Loading runs...</span>
                    </div>
                  ) : runs.length === 0 ? (
                    <p className="text-xs text-zinc-400 italic text-center py-8">No execution history yet.</p>
                  ) : (
                    runs.map((run) => {
                      const st = String(run.status || '').toUpperCase();
                      const isSuccess = st === 'SUCCESS' || st === 'COMPLETED';
                      const isPending = st === 'RUNNING' || st === 'PENDING' || st === 'SKIPPED';
                      return (
                        <div 
                          key={run.id}
                          className="bg-zinc-50/20 dark:bg-zinc-900/10 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
                        >
                          <div 
                            onClick={() => setExpandedRunId(expandedRunId === run.id ? null : run.id)}
                            className="p-3 flex items-center justify-between cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50 select-none"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isSuccess ? (
                                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                              ) : isPending ? (
                                <Clock size={13} className="text-amber-500 shrink-0" />
                              ) : (
                                <XCircle size={13} className="text-red-500 shrink-0" />
                              )}
                              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200 truncate">
                                {run.id.substring(0, 8)} · {st}
                              </span>
                            </div>
                            
                            <div className="flex items-center gap-2 shrink-0">
                              {run.completedAt && (
                                <span className="text-[10px] text-zinc-400 font-mono">
                                  {Math.max(0, new Date(run.completedAt).getTime() - new Date(run.startedAt).getTime())}ms
                                </span>
                              )}
                              {expandedRunId === run.id ? <ChevronUp size={13} className="text-zinc-400" /> : <ChevronDown size={13} className="text-zinc-400" />}
                            </div>
                          </div>

                          {expandedRunId === run.id && (
                            <div className="px-3 pb-3 pt-2 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/20 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[10px] text-zinc-500">
                                  {run.triggerSource || 'EVENT'} · {new Date(run.startedAt).toLocaleTimeString()}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleReplayRun(run.id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                                >
                                  <RefreshCw size={10} />
                                  Replay
                                </button>
                              </div>
                              
                              {run.errorMessage && (
                                <div className="p-2 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-lg text-[10px] font-mono leading-normal break-all">
                                  {run.errorMessage}
                                </div>
                              )}

                              <div className="space-y-1.5">
                                {((run.stepLogs as any[]) || []).map((step, sIdx) => {
                                  const def = resolveActionDefinition(step.actionType);
                                  const stepSt = String(step.status || '').toUpperCase();
                                  return (
                                    <div key={sIdx} className="p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg flex flex-col gap-1">
                                      <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-medium text-zinc-700 dark:text-zinc-200">{sIdx + 1}. {def?.label || step.actionType}</span>
                                        <span className={cn(
                                          "font-semibold uppercase text-[9px]",
                                          stepSt === 'SUCCESS' ? 'text-emerald-600 dark:text-emerald-400'
                                          : stepSt === 'SKIPPED' ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-red-600 dark:text-red-400'
                                        )}>{stepSt}</span>
                                      </div>
                                      {step.output && (
                                        <pre className="p-1.5 bg-zinc-50 dark:bg-zinc-950 rounded text-[9.5px] font-mono text-zinc-500 max-h-20 overflow-y-auto whitespace-pre-wrap break-all">
                                          {JSON.stringify(step.output)}
                                        </pre>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* Quarantine & Dead-Letter Queue Tab */
              <div className="flex-grow flex flex-col gap-4 min-h-0">
                <div className="flex items-center justify-between flex-shrink-0">
                  <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Quarantine & Dead-Letter Queue</h4>
                  <button
                    type="button"
                    onClick={fetchDlq}
                    className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                    title="Refresh queue"
                  >
                    <RefreshCw size={12} className={loadingDlq ? 'animate-spin' : ''} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
                  {loadingDlq ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="animate-spin text-indigo-500 w-4 h-4" />
                      <span className="text-xs text-zinc-400">Loading queue...</span>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                          Quarantined Webhooks ({quarantineItems.length})
                        </div>
                        {quarantineItems.length === 0 ? (
                          <p className="text-[11px] text-zinc-400 italic py-2">No quarantined payloads.</p>
                        ) : (
                          quarantineItems.map((item) => {
                            const isEditing = editingQuarantineId === item.id;
                            const isActionable = item.status === 'QUARANTINED' || item.status === 'PENDING';
                            const reasonText = Array.isArray(item.reasons) && item.reasons.length > 0
                              ? item.reasons.join('; ')
                              : (item.reason || '');
                            return (
                              <div key={item.id} className="p-2.5 bg-zinc-50/60 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                                <div className="flex items-center justify-between text-[11px] gap-2">
                                  <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                    {item.sourceName || item.sourceChannel || 'Webhook'}
                                  </span>
                                  <span className={cn(
                                    "text-[10px] font-semibold uppercase shrink-0",
                                    item.status === 'RELEASED' ? 'text-emerald-600 dark:text-emerald-400'
                                    : item.status === 'REJECTED' ? 'text-zinc-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                  )}>{item.status}</span>
                                </div>
                                {reasonText && (
                                  <p className="text-[10px] text-red-600 dark:text-red-400 break-words">{reasonText}</p>
                                )}
                                {isEditing ? (
                                  <textarea
                                    value={editingQuarantinePayload}
                                    onChange={(e) => setEditingQuarantinePayload(e.target.value)}
                                    rows={4}
                                    className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2 font-mono text-[10px]"
                                  />
                                ) : (
                                  <pre className="p-1.5 bg-white dark:bg-zinc-950 rounded-lg text-[9.5px] font-mono text-zinc-500 max-h-20 overflow-y-auto whitespace-pre-wrap break-all">
                                    {JSON.stringify(item.payload, null, 2)}
                                  </pre>
                                )}
                                {isActionable && (
                                  <div className="flex items-center gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isEditing) {
                                          setEditingQuarantineId(null);
                                          setEditingQuarantinePayload('');
                                        } else {
                                          setEditingQuarantineId(item.id);
                                          setEditingQuarantinePayload(JSON.stringify(item.payload || {}, null, 2));
                                        }
                                      }}
                                      className="px-2 py-1 rounded-md text-[10px] font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                    >
                                      {isEditing ? 'Cancel Edit' : 'Edit JSON'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleReleaseQuarantine(item.id)}
                                      className="px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                    >
                                      Release
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRejectQuarantine(item.id)}
                                      className="px-2 py-1 rounded-md text-[10px] font-semibold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                          Durable / Dead-Letter Jobs ({queueJobs.length})
                        </div>
                        {queueJobs.length === 0 ? (
                          <p className="text-[11px] text-zinc-400 italic py-2">No queued or dead-letter jobs.</p>
                        ) : (
                          queueJobs.map((job) => (
                            <div key={job.id} className="p-2.5 bg-zinc-50/60 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] gap-2">
                                <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                  {job.name || job.actionType || 'Scheduled Job'}
                                </span>
                                <span className={cn(
                                  "text-[10px] font-semibold uppercase shrink-0",
                                  job.status === 'COMPLETED' ? 'text-emerald-600' : job.status === 'DEAD_LETTER' || job.status === 'FAILED' ? 'text-red-600' : 'text-amber-600'
                                )}>{job.status}</span>
                              </div>
                              {job.lastError && (
                                <p className="text-[10px] text-red-600 dark:text-red-400 break-words">{job.lastError}</p>
                              )}
                              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                                <span>Retries: {job.retryCount ?? 0}/{job.maxRetries ?? 3}</span>
                                {job.status !== 'COMPLETED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleReplayQueueJob(job.id)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer"
                                  >
                                    <RefreshCw size={10} />
                                    Replay
                                  </button>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
            </div>
          </aside>
          )}
        </>
      ) : (
        /* Empty Workspace State */
        <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50/40 dark:bg-zinc-950">
          <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-2 shrink-0">
            {leftSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setLeftSidebarCollapsed(false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors cursor-pointer"
              >
                <ChevronRight size={13} />
                <span>Automations</span>
              </button>
            )}
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Automation Workspace</span>
          </div>
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-sm text-center space-y-4">
              <div className="w-12 h-12 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                <Zap size={22} className="text-indigo-500" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Automation Workspace</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">
                  Select an automation from the left sidebar or create a new one to design event-driven background flows.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateRule}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Plus size={14} />
                New Automation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trigger Picker Modal */}
      <AuroraModal
        isOpen={Boolean(showTriggerModal)}
        onClose={() => setShowTriggerModal(false)}
        className="max-w-3xl max-h-[82vh]"
      >
        <AuroraModalHeader
          title="Choose Trigger"
          subtitle="Select the event that starts this automation."
          icon={<Zap size={18} />}
          tone="indigo"
          onClose={() => setShowTriggerModal(false)}
        />
        <div className="px-6 py-3 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              autoFocus
              value={triggerSearch}
              onChange={(e) => setTriggerSearch(e.target.value)}
              placeholder="Search triggers (e.g. Created, Status, Cron, SLA...)"
              className="w-full h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-9 pr-8 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
            {triggerSearch && (
              <button
                type="button"
                onClick={() => setTriggerSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TRIGGER_CATALOG.filter(t => {
              const q = triggerSearch.trim().toLowerCase();
              return !q || t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
            }).map(trig => {
              const active = triggerType === trig.id;
              return (
                <button
                  key={trig.id}
                  type="button"
                  onClick={() => {
                    setTriggerType(trig.id);
                    setShowTriggerModal(false);
                  }}
                  className={cn(
                    'p-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer',
                    active
                      ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400 dark:border-indigo-500/50 ring-1 ring-indigo-500/30'
                      : 'bg-white dark:bg-zinc-900/60 border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Zap size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{trig.label}</span>
                      <span className="text-[10px] text-zinc-400 shrink-0">{trig.category}</span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">{trig.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </AuroraModal>

      {/* Action Picker Modal */}
      <AuroraModal
        isOpen={Boolean(showActionModal)}
        onClose={() => setShowActionModal(false)}
        className="max-w-4xl max-h-[84vh]"
      >
        <AuroraModalHeader
          title="Add Automation Action"
          subtitle="Choose an action step to append to this automation."
          icon={<Plus size={18} />}
          tone="indigo"
          onClose={() => setShowActionModal(false)}
        />
        <div className="px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-3 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              autoFocus
              value={actionSearch}
              onChange={(e) => setActionSearch(e.target.value)}
              placeholder="Search actions (e.g. Create record, Email, Webhook, AI...)"
              className="w-full h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-9 pr-8 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
            {actionSearch && (
              <button
                type="button"
                onClick={() => setActionSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {AUTOMATION_ACTION_CATEGORIES.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setActionCategory(cat)}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                  actionCategory === cat
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ACTION_CATALOG.filter(a => {
              const matchesCat = actionCategory === 'All' || a.category === actionCategory;
              const q = actionSearch.trim().toLowerCase();
              const matchesQ = !q || a.label.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q) || a.category.toLowerCase().includes(q);
              return matchesCat && matchesQ;
            }).map(act => {
              const Icon = act.icon;
              const badgeClasses = ACTION_COLOR_CLASSES[act.color] || ACTION_COLOR_CLASSES.indigo;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    handleAddAction(act.id);
                    setShowActionModal(false);
                  }}
                  className="group p-4 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-zinc-50/60 dark:hover:bg-zinc-900 text-left transition-all flex flex-col gap-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', badgeClasses)}>
                      <Icon size={16} />
                    </div>
                    <span className="text-[10px] font-medium text-zinc-400">{act.category}</span>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {act.label}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed line-clamp-2">
                      {act.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </AuroraModal>

      <DeleteConfirmationModal
        isOpen={Boolean(ruleToDelete)}
        onClose={() => setRuleToDelete(null)}
        onConfirm={confirmDeleteRule}
        title="Delete Automation"
        description="Are you sure you want to remove this automation rule? Changes take effect when you save the module."
        itemName={ruleToDelete?.name}
      />

    </div>
  );
};
