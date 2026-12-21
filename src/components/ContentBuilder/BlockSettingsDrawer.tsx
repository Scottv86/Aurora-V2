import React, { useState } from 'react';
import {
  X,
  Sliders,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Palette,
  Maximize,
  Zap,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ContentBlock,
  ContentBlockCondition,
  ContentBlockRule,
  ConditionOperator,
} from '../../types/platform';
import { FONT_FAMILIES, CONTENT_BLOCK_REGISTRY } from './contentCompiler';
import { cn } from '../../lib/utils';

interface BlockSettingsDrawerProps {
  block: ContentBlock | null;
  onClose: () => void;
  onUpdateStyles: (newStyles: Record<string, any>) => void;
  onUpdateConditions?: (newConditions: ContentBlockCondition) => void;
}

const OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: 'equals', label: 'Equals' },
  { value: 'not_equals', label: 'Does not equal' },
  { value: 'contains', label: 'Contains text' },
  { value: 'not_contains', label: 'Does not contain' },
  { value: 'greater_than', label: 'Greater than' },
  { value: 'less_than', label: 'Less than' },
  { value: 'is_empty', label: 'Is empty' },
  { value: 'is_not_empty', label: 'Is not empty' },
];

export const BlockSettingsDrawer: React.FC<BlockSettingsDrawerProps> = ({
  block,
  onClose,
  onUpdateStyles,
  onUpdateConditions,
}) => {
  const [activeTab, setActiveTab] = useState<'styles' | 'conditions'>('styles');

  if (!block) return null;

  const styles = block.styles || {};
  const conditions: ContentBlockCondition = block.conditions || {
    enabled: false,
    conjunction: 'AND',
    rules: [],
  };
  const blockMeta = CONTENT_BLOCK_REGISTRY.find((b) => b.type === block.type);

  const isConditionActive =
    conditions.enabled && ((conditions.rules && conditions.rules.length > 0) || !!conditions.field);

  const handleToggleConditions = (enabled: boolean) => {
    if (!onUpdateConditions) return;
    const existingRules = conditions.rules || [];
    if (enabled && existingRules.length === 0 && !conditions.field) {
      onUpdateConditions({
        enabled: true,
        conjunction: 'AND',
        rules: [
          {
            id: `rule_${Date.now()}`,
            field: 'account.tier',
            operator: 'equals',
            value: 'Enterprise',
          },
        ],
      });
    } else {
      onUpdateConditions({ ...conditions, enabled });
    }
  };

  const handleSetConjunction = (conjunction: 'AND' | 'OR') => {
    if (!onUpdateConditions) return;
    onUpdateConditions({ ...conditions, conjunction });
  };

  const handleAddRule = () => {
    if (!onUpdateConditions) return;
    const newRule: ContentBlockRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      field: 'deal.amount',
      operator: 'greater_than',
      value: '10000',
    };
    onUpdateConditions({
      ...conditions,
      enabled: true,
      rules: [...(conditions.rules || []), newRule],
    });
  };

  const handleUpdateRule = (ruleId: string, updates: Partial<ContentBlockRule>) => {
    if (!onUpdateConditions) return;
    onUpdateConditions({
      ...conditions,
      rules: (conditions.rules || []).map((r) => (r.id === ruleId ? { ...r, ...updates } : r)),
    });
  };

  const handleRemoveRule = (ruleId: string) => {
    if (!onUpdateConditions) return;
    const updatedRules = (conditions.rules || []).filter((r) => r.id !== ruleId);
    onUpdateConditions({
      ...conditions,
      rules: updatedRules,
      enabled: updatedRules.length > 0,
    });
  };

  const handleApplyPreset = (field: string, operator: ConditionOperator, value: string) => {
    if (!onUpdateConditions) return;
    onUpdateConditions({
      ...conditions,
      enabled: true,
      rules: [
        ...(conditions.rules || []),
        { id: `rule_${Date.now()}`, field, operator, value },
      ],
    });
  };

  return (
    <aside className="w-80 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0 z-30 h-full overflow-hidden">
      {/* Header (h-11 matching Module Studio Properties panel) */}
      <div className="h-11 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sliders size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
              {blockMeta?.label || 'Block Properties'}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close properties"
        >
          <X size={14} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Segmented Tabs */}
        <div className="grid grid-cols-2 p-0.5 bg-zinc-100 dark:bg-zinc-800/80 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('styles')}
            className={cn(
              'py-1.5 px-2.5 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer',
              activeTab === 'styles'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            )}
          >
            <Type size={12} className="text-indigo-600 dark:text-indigo-400" />
            <span>Appearance</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('conditions')}
            className={cn(
              'py-1.5 px-2.5 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer relative',
              activeTab === 'conditions'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            )}
          >
            <Zap size={12} className={cn(isConditionActive ? 'text-amber-500' : 'text-zinc-400')} />
            <span>Visibility</span>
            {isConditionActive && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            )}
          </button>
        </div>

        {/* TAB 1: APPEARANCE */}
        {activeTab === 'styles' && (
          <div className="space-y-5">
            {/* Typography */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                <Type size={12} className="text-indigo-600 dark:text-indigo-400" />
                <span>Typography</span>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                  Font family
                </label>
                <select
                  value={styles.fontFamily || ''}
                  onChange={(e) => onUpdateStyles({ fontFamily: e.target.value || undefined })}
                  className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2.5 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="">Use template default</option>
                  {FONT_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Size
                  </label>
                  <select
                    value={styles.fontSize || '14px'}
                    onChange={(e) => onUpdateStyles({ fontSize: e.target.value })}
                    className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {['11px', '12px', '13px', '14px', '16px', '18px', '20px', '24px', '28px', '32px'].map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Weight
                  </label>
                  <select
                    value={styles.fontWeight || '400'}
                    onChange={(e) => onUpdateStyles({ fontWeight: e.target.value })}
                    className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="400">Regular</option>
                    <option value="500">Medium</option>
                    <option value="600">Semibold</option>
                    <option value="700">Bold</option>
                    <option value="800">Extra Bold</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                  Alignment
                </label>
                <div className="grid grid-cols-4 gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60">
                  {[
                    { id: 'left', icon: AlignLeft, label: 'Align left' },
                    { id: 'center', icon: AlignCenter, label: 'Align center' },
                    { id: 'right', icon: AlignRight, label: 'Align right' },
                    { id: 'justify', icon: AlignJustify, label: 'Justify' },
                  ].map((a) => {
                    const Icon = a.icon;
                    const isActive = (styles.align || 'left') === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        title={a.label}
                        onClick={() => onUpdateStyles({ align: a.id })}
                        className={cn(
                          'p-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                          isActive
                            ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        )}
                      >
                        <Icon size={14} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Colors */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                <Palette size={12} className="text-indigo-600 dark:text-indigo-400" />
                <span>Colors</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Text
                  </label>
                  <div className="flex items-center gap-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-1.5 rounded-lg">
                    <input
                      type="color"
                      value={styles.textColor || '#18181b'}
                      onChange={(e) => onUpdateStyles({ textColor: e.target.value })}
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent shrink-0"
                    />
                    <span className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                      {styles.textColor || '#18181b'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Background
                  </label>
                  <div className="flex items-center gap-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-1.5 rounded-lg">
                    <input
                      type="color"
                      value={styles.bgColor && styles.bgColor !== 'None' ? styles.bgColor : '#ffffff'}
                      onChange={(e) => onUpdateStyles({ bgColor: e.target.value })}
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent shrink-0"
                    />
                    <span className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 truncate">
                      {styles.bgColor || 'None'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Spacing & Corners */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                <Maximize size={12} className="text-indigo-600 dark:text-indigo-400" />
                <span>Spacing & Corners</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Padding
                  </label>
                  <select
                    value={styles.padding || 'default'}
                    onChange={(e) => onUpdateStyles({ padding: e.target.value })}
                    className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="default">Default</option>
                    <option value="0px">None (0px)</option>
                    <option value="8px">Compact (8px)</option>
                    <option value="16px">Normal (16px)</option>
                    <option value="24px">Spacious (24px)</option>
                    <option value="36px">Large (36px)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300 block mb-1">
                    Corners
                  </label>
                  <select
                    value={styles.borderRadius || 'default'}
                    onChange={(e) => onUpdateStyles({ borderRadius: e.target.value })}
                    className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="default">Default</option>
                    <option value="0px">Square (0px)</option>
                    <option value="8px">Small (8px)</option>
                    <option value="12px">Medium (12px)</option>
                    <option value="16px">Large (16px)</option>
                    <option value="9999px">Pill</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: VISIBILITY RULES */}
        {activeTab === 'conditions' && (
          <div className="space-y-4">
            <div className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap size={14} className={cn(conditions.enabled ? 'text-amber-500' : 'text-zinc-400')} />
                  <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Show block conditionally
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={conditions.enabled || false}
                  onChange={(e) => handleToggleConditions(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Show or hide this block based on record values when this template is generated.
              </p>
            </div>

            {conditions.enabled && (
              <div className="space-y-3">
                {(conditions.rules || []).length > 1 && (
                  <div className="flex items-center justify-between bg-zinc-50 dark:bg-zinc-950 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Match when
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSetConjunction('AND')}
                        className={cn(
                          'px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                          conditions.conjunction !== 'OR'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        All match
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetConjunction('OR')}
                        className={cn(
                          'px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                          conditions.conjunction === 'OR'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        Any matches
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {(conditions.rules || []).map((rule, idx) => (
                    <div
                      key={rule.id}
                      className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          Rule {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(rule.id)}
                          className="p-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                          title="Remove rule"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block mb-0.5">
                          Field
                        </label>
                        <input
                          type="text"
                          value={rule.field}
                          onChange={(e) => handleUpdateRule(rule.id, { field: e.target.value })}
                          placeholder="e.g. account.tier or deal.amount"
                          className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block mb-0.5">
                          Condition
                        </label>
                        <select
                          value={rule.operator}
                          onChange={(e) =>
                            handleUpdateRule(rule.id, { operator: e.target.value as ConditionOperator })
                          }
                          className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {OPERATORS.map((op) => (
                            <option key={op.value} value={op.value}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {rule.operator !== 'is_empty' && rule.operator !== 'is_not_empty' && (
                        <div>
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block mb-0.5">
                            Value
                          </label>
                          <input
                            type="text"
                            value={rule.value}
                            onChange={(e) => handleUpdateRule(rule.id, { value: e.target.value })}
                            placeholder="e.g. Enterprise or 10000"
                            className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleAddRule}
                  className="w-full py-2 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 text-zinc-700 dark:text-zinc-300 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus size={13} className="text-indigo-600 dark:text-indigo-400" />
                  <span>Add Rule</span>
                </button>

                <div className="pt-2">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1.5">
                    Quick presets
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('account.tier', 'equals', 'Enterprise')}
                      className="px-2 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 rounded-md text-[11px] text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      Tier is Enterprise
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('deal.amount', 'greater_than', '10000')}
                      className="px-2 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 rounded-md text-[11px] text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      Amount &gt; 10,000
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('status', 'equals', 'Active')}
                      className="px-2 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 rounded-md text-[11px] text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      Status is Active
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
