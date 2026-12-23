import React from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Trash2,
  Plus,
  Filter,
  Shield,
  Layers,
  X,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  ContextRailConfig,
  SiderailCardConfig,
  SiderailTabConfig,
  SIDERAIL_TAB_ICONS,
  BUILT_IN_QUICK_ACTIONS,
  SIDERAIL_ACTION_ICONS,
} from '../../types/siderail';

export type SiderailSelection =
  | { kind: 'root' }
  | { kind: 'tab'; tabId: string }
  | { kind: 'card'; tabId: string; cardId: string };

interface SiderailInspectorProps {
  config: ContextRailConfig;
  selection: SiderailSelection;
  onSelect: (sel: SiderailSelection) => void;
  onChange: (updater: (prev: ContextRailConfig) => ContextRailConfig) => void;
  allFields: any[];
  availableRoles?: Array<{ id: string; name: string }>;
  automations?: Array<{ id: string; name: string }>;
}

export const SiderailInspector: React.FC<SiderailInspectorProps> = ({
  config,
  selection,
  onSelect,
  onChange,
  allFields,
  availableRoles = [],
  automations = [],
}) => {
  const tabs = config.tabs || [];
  const dataFields = allFields.filter(
    (f) => f && !['heading', 'divider', 'spacer', 'alert', 'group', 'fieldGroup', 'card'].includes(f.type)
  );

  // 1. CARD INSPECTOR
  if (selection.kind === 'card') {
    const isOverview = selection.tabId === 'overview';
    const targetTab = tabs.find((t) => t.id === selection.tabId);
    const cardsList = isOverview ? config.overviewCards || [] : targetTab?.cards || [];
    const card = cardsList.find((c) => c.id === selection.cardId);

    if (!card) {
      return (
        <div className="p-4 text-xs text-zinc-400">
          Select a card or tab on the Siderail canvas to configure it.
        </div>
      );
    }

    const patchCard = (patch: Partial<SiderailCardConfig>) => {
      onChange((prev) => {
        if (isOverview) {
          return {
            ...prev,
            overviewCards: (prev.overviewCards || []).map((c) =>
              c.id === card.id ? { ...c, ...patch } : c
            ),
          };
        }
        return {
          ...prev,
          tabs: (prev.tabs || []).map((t) =>
            t.id === selection.tabId
              ? {
                  ...t,
                  cards: (t.cards || []).map((c) => (c.id === card.id ? { ...c, ...patch } : c)),
                }
              : t
          ),
        };
      });
    };

    const removeOrHideCard = () => {
      onChange((prev) => {
        const isBuiltIn = card.id.startsWith('card_');
        if (isOverview) {
          return {
            ...prev,
            overviewCards: isBuiltIn
              ? (prev.overviewCards || []).map((c) => (c.id === card.id ? { ...c, visible: false } : c))
              : (prev.overviewCards || []).filter((c) => c.id !== card.id),
          };
        }
        return {
          ...prev,
          tabs: (prev.tabs || []).map((t) =>
            t.id === selection.tabId
              ? { ...t, cards: (t.cards || []).filter((c) => c.id !== card.id) }
              : t
          ),
        };
      });
      onSelect({ kind: 'root' });
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Siderail Card</h4>
            <p className="text-[11px] text-zinc-400 capitalize">{card.type.replace(/_/g, ' ')}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelect({ kind: 'root' })}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            title="Back to Siderail Settings"
          >
            <X size={14} />
          </button>
        </div>

        {/* Card Label */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Card Heading</label>
          <input
            type="text"
            value={card.label}
            onChange={(e) => patchCard({ label: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* Collapsible Options */}
        <div className="space-y-2">
          <label className="flex items-center justify-between p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 cursor-pointer">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">Collapsible</span>
            <input
              type="checkbox"
              checked={Boolean(card.collapsible)}
              onChange={(e) => patchCard({ collapsible: e.target.checked })}
              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer"
            />
          </label>
          {card.collapsible && (
            <label className="flex items-center justify-between p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 cursor-pointer">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">Collapsed by default</span>
              <input
                type="checkbox"
                checked={Boolean(card.defaultCollapsed)}
                onChange={(e) => patchCard({ defaultCollapsed: e.target.checked })}
                className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer"
              />
            </label>
          )}
        </div>

        {/* Card-Specific: Field Group */}
        {card.type === 'field_group' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Included Fields</label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(card.allowInlineEdit)}
                  onChange={(e) => patchCard({ allowInlineEdit: e.target.checked })}
                  className="w-3 h-3 rounded text-indigo-600"
                />
                <span>Inline edit</span>
              </label>
            </div>
            <div className="max-h-44 overflow-y-auto custom-scrollbar border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800">
              {dataFields.map((f) => {
                const checked = (card.fieldIds || []).includes(f.id);
                return (
                  <label
                    key={f.id}
                    className="flex items-center justify-between px-3 py-2 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer"
                  >
                    <span className="text-zinc-700 dark:text-zinc-200 truncate">{f.label || f.id}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const prevIds = card.fieldIds || [];
                        patchCard({
                          fieldIds: checked ? prevIds.filter((id) => id !== f.id) : [...prevIds, f.id],
                        });
                      }}
                      className="w-3.5 h-3.5 rounded text-indigo-600 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Card-Specific: Party Card */}
        {card.type === 'party_card' && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Contact / Party Field</label>
            <select
              value={card.partyFieldId || ''}
              onChange={(e) => patchCard({ partyFieldId: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
            >
              <option value="">Auto-detect first Party field</option>
              {dataFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label || f.id}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Card-Specific: SLA Card */}
        {card.type === 'sla_card' && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Deadline Date Field</label>
            <select
              value={card.slaFieldId || 'dueDate'}
              onChange={(e) => patchCard({ slaFieldId: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
            >
              <option value="dueDate">System Due Date</option>
              {dataFields
                .filter((f) => f.type === 'date' || f.type === 'datetime')
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label || f.id}
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Card-Specific: Built-In & Custom Action Buttons on Quick Actions */}
        {card.type === 'quick_actions' && (() => {
          const allBuiltInIds = BUILT_IN_QUICK_ACTIONS.map((a) => a.id);
          const enabledActionIds = Array.isArray(config.enabledActions)
            ? config.enabledActions
            : allBuiltInIds;
          const orderedIds = Array.isArray(card.actionOrder) && card.actionOrder.length > 0
            ? [
                ...card.actionOrder.filter((id) => allBuiltInIds.includes(id)),
                ...allBuiltInIds.filter((id) => !card.actionOrder!.includes(id)),
              ]
            : allBuiltInIds;

          const toggleBuiltInAction = (actionId: string) => {
            const nextEnabled = enabledActionIds.includes(actionId)
              ? enabledActionIds.filter((id) => id !== actionId)
              : [...enabledActionIds, actionId];
            onChange((prev) => ({ ...prev, enabledActions: nextEnabled }));
          };

          const moveBuiltInAction = (idx: number, delta: number) => {
            const targetIdx = idx + delta;
            if (targetIdx < 0 || targetIdx >= orderedIds.length) return;
            const nextOrder = [...orderedIds];
            const [moved] = nextOrder.splice(idx, 1);
            nextOrder.splice(targetIdx, 0, moved);
            patchCard({ actionOrder: nextOrder });
          };

          return (
            <div className="space-y-4">
              {/* Built-in Actions (Toggle + Reorder) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Built-In Quick Actions
                  </label>
                  <span className="text-[10px] text-zinc-400">
                    {enabledActionIds.length}/{allBuiltInIds.length} active
                  </span>
                </div>
                <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                  {orderedIds.map((actId, idx) => {
                    const meta = BUILT_IN_QUICK_ACTIONS.find((a) => a.id === actId);
                    if (!meta) return null;
                    const IconComp = (LucideIcons as Record<string, any>)[meta.iconName] || LucideIcons.Zap;
                    const isChecked = enabledActionIds.includes(actId);
                    return (
                      <div
                        key={actId}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                      >
                        <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleBuiltInAction(actId)}
                            className="w-3.5 h-3.5 rounded text-indigo-600 shrink-0 cursor-pointer"
                          />
                          <IconComp size={13} className={isChecked ? 'text-indigo-500 shrink-0' : 'text-zinc-400 shrink-0'} />
                          <span className={cn('text-xs truncate', isChecked ? 'text-zinc-800 dark:text-zinc-200 font-medium' : 'text-zinc-400')}>
                            {meta.label}
                          </span>
                        </label>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBuiltInAction(idx, -1)}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedIds.length - 1}
                            onClick={() => moveBuiltInAction(idx, 1)}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Automation Actions */}
              <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Custom Automation Actions
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [
                        ...(card.customActions || []),
                        {
                          id: `act_${Date.now().toString(36)}`,
                          label: 'Run Automation',
                          iconName: 'Zap',
                          variant: 'primary' as const,
                          confirmBeforeRun: false,
                        },
                      ];
                      patchCard({ customActions: next });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Plus size={11} />
                    <span>Add Action</span>
                  </button>
                </div>

                {(card.customActions || []).length === 0 ? (
                  <p className="text-[11px] text-zinc-400 leading-relaxed bg-zinc-50 dark:bg-zinc-900/50 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
                    Add custom buttons to trigger module automations directly from this record's siderail.
                  </p>
                ) : (
                  (card.customActions || []).map((act, idx) => {
                    const updateAct = (patch: Partial<typeof act>) => {
                      const next = [...(card.customActions || [])];
                      next[idx] = { ...act, ...patch };
                      patchCard({ customActions: next });
                    };
                    return (
                      <div
                        key={act.id}
                        className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-50/50 dark:bg-zinc-950/40"
                      >
                        {/* Label + Delete */}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={act.label}
                            placeholder="Button label..."
                            onChange={(e) => updateAct({ label: e.target.value })}
                            className="flex-1 px-2 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchCard({
                                customActions: (card.customActions || []).filter((a) => a.id !== act.id),
                              })
                            }
                            className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                            title="Remove action"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        {/* Tone / Variant */}
                        <div className="grid grid-cols-3 gap-1">
                          {(['default', 'primary', 'danger'] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => updateAct({ variant: v })}
                              className={cn(
                                'px-2 py-1 rounded-md text-[10px] font-medium capitalize border transition-colors cursor-pointer',
                                (act.variant || 'default') === v
                                  ? v === 'primary'
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : v === 'danger'
                                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-500/40'
                                      : 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-900 dark:border-white'
                                  : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50'
                              )}
                            >
                              {v}
                            </button>
                          ))}
                        </div>

                        {/* Compact Icon Picker */}
                        <div className="flex flex-wrap gap-1">
                          {SIDERAIL_ACTION_ICONS.map((iconName) => {
                            const IconComp = (LucideIcons as Record<string, any>)[iconName] || LucideIcons.Zap;
                            const selected = (act.iconName || 'Zap') === iconName;
                            return (
                              <button
                                key={iconName}
                                type="button"
                                onClick={() => updateAct({ iconName })}
                                className={cn(
                                  'w-6 h-6 rounded-md flex items-center justify-center border transition-colors cursor-pointer',
                                  selected
                                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 text-indigo-600 dark:text-indigo-400'
                                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-zinc-700'
                                )}
                                title={iconName}
                              >
                                <IconComp size={12} />
                              </button>
                            );
                          })}
                        </div>

                        {/* Automation Selector */}
                        {automations.length > 0 ? (
                          <select
                            value={act.automationId || ''}
                            onChange={(e) => updateAct({ automationId: e.target.value || undefined })}
                            className="w-full px-2 py-1.5 text-[11px] rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
                          >
                            <option value="">Select automation to trigger...</option>
                            {automations.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 rounded-lg px-2 py-1.5">
                            No automations on this module yet. Add one in the <strong>Connected</strong> tab, then link it here.
                          </p>
                        )}

                        {/* Confirm before running */}
                        <div className="space-y-1.5 pt-1">
                          <label className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400 cursor-pointer">
                            <span>Confirm before running</span>
                            <input
                              type="checkbox"
                              checked={Boolean(act.confirmBeforeRun)}
                              onChange={(e) => updateAct({ confirmBeforeRun: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-indigo-600 cursor-pointer"
                            />
                          </label>
                          {act.confirmBeforeRun && (
                            <input
                              type="text"
                              value={act.confirmMessage || ''}
                              placeholder={`Are you sure you want to run "${act.label}"?`}
                              onChange={(e) => updateAct({ confirmMessage: e.target.value })}
                              className="w-full px-2 py-1 text-[11px] rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {/* Conditional Visibility */}
        <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
              <Filter size={12} className="text-amber-500" />
              <span>Conditional Visibility</span>
            </label>
            {card.visibilityCondition?.fieldId && (
              <button
                type="button"
                onClick={() => patchCard({ visibilityCondition: null })}
                className="text-[11px] text-rose-500 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <select
            value={card.visibilityCondition?.fieldId || ''}
            onChange={(e) => {
              const fid = e.target.value;
              patchCard({
                visibilityCondition: fid
                  ? {
                      fieldId: fid,
                      operator: card.visibilityCondition?.operator || 'equals',
                      value: card.visibilityCondition?.value || '',
                    }
                  : null,
              });
            }}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
          >
            <option value="">Always show</option>
            <option value="status">Workflow Status</option>
            <option value="priority">Priority</option>
            {dataFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label || f.id}
              </option>
            ))}
          </select>
          {card.visibilityCondition?.fieldId && (
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={card.visibilityCondition.operator}
                onChange={(e) =>
                  patchCard({
                    visibilityCondition: {
                      ...card.visibilityCondition!,
                      operator: e.target.value as any,
                    },
                  })
                }
                className="px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
              >
                <option value="equals">Equals</option>
                <option value="not_equals">Not equals</option>
                <option value="contains">Contains</option>
                <option value="is_not_empty">Is not empty</option>
                <option value="is_empty">Is empty</option>
              </select>
              {!['is_not_empty', 'is_empty'].includes(card.visibilityCondition.operator) && (
                <input
                  type="text"
                  value={card.visibilityCondition.value || ''}
                  onChange={(e) =>
                    patchCard({
                      visibilityCondition: {
                        ...card.visibilityCondition!,
                        value: e.target.value,
                      },
                    })
                  }
                  placeholder="Value..."
                  className="px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
              )}
            </div>
          )}
        </div>

        {/* Remove / Hide Card */}
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={removeOrHideCard}
            className="w-full py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 size={13} />
            <span>{card.id.startsWith('card_') ? 'Hide Card from Siderail' : 'Delete Custom Card'}</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. TAB INSPECTOR
  if (selection.kind === 'tab') {
    const tab = tabs.find((t) => t.id === selection.tabId);
    if (!tab) return null;

    const patchTab = (patch: Partial<SiderailTabConfig>) => {
      onChange((prev) => {
        const nextTabs = (prev.tabs || []).map((t) => (t.id === tab.id ? { ...t, ...patch } : t));
        return {
          ...prev,
          tabs: nextTabs,
          enabledTabs: nextTabs.filter((t) => t.enabled).map((t) => t.id),
        };
      });
    };

    const deleteCustomTab = () => {
      if (!tab.isCustom) return;
      onChange((prev) => {
        const nextTabs = (prev.tabs || []).filter((t) => t.id !== tab.id);
        return {
          ...prev,
          tabs: nextTabs,
          enabledTabs: nextTabs.filter((t) => t.enabled).map((t) => t.id),
          defaultTab: prev.defaultTab === tab.id ? 'overview' : prev.defaultTab,
        };
      });
      onSelect({ kind: 'root' });
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
              {tab.isCustom ? 'Custom Siderail Tab' : 'Built-in Siderail Tab'}
            </h4>
            <p className="text-[11px] text-zinc-400">{tab.label}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelect({ kind: 'root' })}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Tab Label</label>
          <input
            type="text"
            value={tab.label}
            onChange={(e) => patchTab({ label: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white"
          />
        </div>

        {/* Icon Picker */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Tab Icon</label>
          <div className="grid grid-cols-6 gap-1.5 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40">
            {SIDERAIL_TAB_ICONS.map((iconName) => {
              const IconComp = (LucideIcons as any)[iconName] || Layers;
              const isSelected = tab.iconName === iconName;
              return (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => patchTab({ iconName })}
                  className={cn(
                    'h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                  )}
                  title={iconName}
                >
                  <IconComp size={14} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Role Visibility */}
        {availableRoles.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
              <Shield size={12} className="text-indigo-500" />
              <span>Visible to Roles (empty = all)</span>
            </label>
            <div className="max-h-32 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800">
              {availableRoles.map((role) => {
                const checked = (tab.allowedRoles || []).includes(role.id);
                return (
                  <label key={role.id} className="flex items-center justify-between px-3 py-1.5 text-xs cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-200 truncate">{role.name}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const prev = tab.allowedRoles || [];
                        patchTab({
                          allowedRoles: checked ? prev.filter((r) => r !== role.id) : [...prev, role.id],
                        });
                      }}
                      className="w-3.5 h-3.5 rounded text-indigo-600"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab Conditional Visibility */}
        <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
              <Filter size={12} className="text-amber-500" />
              <span>Conditional Visibility</span>
            </label>
            {tab.visibilityCondition?.fieldId && (
              <button
                type="button"
                onClick={() => patchTab({ visibilityCondition: null })}
                className="text-[11px] text-rose-500 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <select
            value={tab.visibilityCondition?.fieldId || ''}
            onChange={(e) => {
              const fid = e.target.value;
              patchTab({
                visibilityCondition: fid
                  ? { fieldId: fid, operator: tab.visibilityCondition?.operator || 'equals', value: tab.visibilityCondition?.value || '' }
                  : null,
              });
            }}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
          >
            <option value="">Always show tab</option>
            <option value="status">Workflow Status</option>
            <option value="priority">Priority</option>
            {dataFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label || f.id}
              </option>
            ))}
          </select>
          {tab.visibilityCondition?.fieldId && (
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={tab.visibilityCondition.operator}
                onChange={(e) =>
                  patchTab({
                    visibilityCondition: { ...tab.visibilityCondition!, operator: e.target.value as any },
                  })
                }
                className="px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
              >
                <option value="equals">Equals</option>
                <option value="not_equals">Not equals</option>
                <option value="contains">Contains</option>
                <option value="is_not_empty">Is not empty</option>
                <option value="is_empty">Is empty</option>
              </select>
              {!['is_not_empty', 'is_empty'].includes(tab.visibilityCondition.operator) && (
                <input
                  type="text"
                  value={tab.visibilityCondition.value || ''}
                  onChange={(e) =>
                    patchTab({
                      visibilityCondition: { ...tab.visibilityCondition!, value: e.target.value },
                    })
                  }
                  placeholder="Value..."
                  className="px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
              )}
            </div>
          )}
        </div>

        {tab.isCustom && (
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={deleteCustomTab}
              className="w-full py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Delete Custom Tab</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // 3. ROOT SIDERAIL INSPECTOR
  return (
    <div className="space-y-5">
      <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-[11px] text-indigo-800 dark:text-indigo-200 leading-relaxed">
        Click any card on the Siderail canvas to rename, reorder, add conditional visibility, or customize its fields.
      </div>

      {/* Enable Siderail */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-white">Enable Siderail</div>
          <div className="text-[11px] text-zinc-500">Show the right-hand contextual rail on records</div>
        </div>
        <button
          type="button"
          onClick={() => onChange((prev) => ({ ...prev, enabled: !prev.enabled }))}
          className={cn(
            'w-10 h-5 rounded-full p-0.5 transition-colors flex items-center cursor-pointer',
            config.enabled ? 'bg-indigo-600 justify-end' : 'bg-zinc-300 dark:bg-zinc-700 justify-start'
          )}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
        </button>
      </div>

      {/* Default Rail State */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Default Rail State</label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { collapsed: false, label: 'Expanded (320px)' },
            { collapsed: true, label: 'Collapsed (48px)' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, defaultCollapsed: opt.collapsed }))}
              className={cn(
                'py-2 px-2.5 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer',
                config.defaultCollapsed === opt.collapsed
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Default Active Tab */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Default Active Tab</label>
        <select
          value={config.defaultTab || 'overview'}
          onChange={(e) => onChange((prev) => ({ ...prev, defaultTab: e.target.value }))}
          className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white"
        >
          {tabs
            .filter((t) => t.enabled)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
        </select>
      </div>
    </div>
  );
};
