import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  PenLine,
  UserCheck,
  Inbox,
  FileCheck,
  Bell,
  Zap,
  Bot,
  Sparkles,
} from 'lucide-react';
import { RuleOutcomeAction, RuleOutcomeActionType } from '../../lib/validationEngine';

interface OutcomeActionsEditorProps {
  branch: 'pass' | 'fail';
  actions: RuleOutcomeAction[];
  onChange: (next: RuleOutcomeAction[]) => void;
  outputs?: Record<string, any>;
  onOutputsChange?: (next: Record<string, any>) => void;
  fields: any[];
  availableRoles?: Array<{ id: string; name: string }>;
}

const ACTION_OPTIONS: Array<{
  type: RuleOutcomeActionType;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { type: 'set_field_values', label: 'Set field values', desc: 'Auto-populate or classify record fields', icon: <PenLine size={12} /> },
  { type: 'require_approval', label: 'Require approval', desc: 'Route to manager / role approval gate', icon: <UserCheck size={12} /> },
  { type: 'route_to_queue', label: 'Route to queue', desc: 'Send record to a Review or Compliance queue', icon: <Inbox size={12} /> },
  { type: 'flag_compliance_audit', label: 'Flag compliance audit', desc: 'Write an immutable compliance audit tag', icon: <FileCheck size={12} /> },
  { type: 'notify_users', label: 'Notify team or user', desc: 'Alert Assignee, Role, or email list', icon: <Bell size={12} /> },
  { type: 'trigger_automation', label: 'Trigger automation', desc: 'Launch a saved Aurora automation', icon: <Zap size={12} /> },
  { type: 'invoke_agent', label: 'Invoke AI Agent', desc: 'Ask a digital coworker to investigate', icon: <Bot size={12} /> },
];

export const OutcomeActionsEditor: React.FC<OutcomeActionsEditorProps> = ({
  branch,
  actions,
  onChange,
  outputs = {},
  onOutputsChange,
  fields,
  availableRoles = [],
}) => {
  const [newOutputKey, setNewOutputKey] = useState('');
  const [newOutputVal, setNewOutputVal] = useState('');

  const addAction = (type: RuleOutcomeActionType) => {
    const meta = ACTION_OPTIONS.find((a) => a.type === type);
    const nextAction: RuleOutcomeAction = {
      id: `act_${Date.now()}`,
      type,
      label: meta?.label,
      ...(type === 'set_field_values' ? { fieldUpdates: [{ fieldId: fields[0]?.id || '', value: '' }] } : {}),
      ...(type === 'require_approval' ? { approverRole: availableRoles[0]?.name || 'Manager', approvalNote: '' } : {}),
      ...(type === 'flag_compliance_audit' ? { auditTag: 'POLICY_EXCEPTION', auditSeverity: 'medium' } : {}),
      ...(type === 'notify_users' ? { notifyTarget: 'role', notifyRole: availableRoles[0]?.name || 'Manager' } : {}),
    };
    onChange([...actions, nextAction]);
  };

  const updateAction = (id: string, patch: Partial<RuleOutcomeAction>) => {
    onChange(actions.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const removeAction = (id: string) => {
    onChange(actions.filter((a) => a.id !== id));
  };

  const outputEntries = Object.entries(outputs || {});

  return (
    <div className="space-y-4">
      {/* Composable Actions List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            {branch === 'pass' ? 'Actions When Rule Passes' : 'Additional Actions When Rule Fails'}
          </span>
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) addAction(e.target.value as RuleOutcomeActionType);
            }}
            className="h-7 px-2 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/60 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-400 focus:outline-none cursor-pointer"
          >
            <option value="">+ Add action...</option>
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.type} value={opt.type}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {actions.length === 0 ? (
          <p className="text-[11px] text-zinc-400 py-2.5 px-3 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
            No extra actions configured. Add field updates, approval routing, compliance flags, or notifications.
          </p>
        ) : (
          <div className="space-y-2">
            {actions.map((act) => {
              const meta = ACTION_OPTIONS.find((a) => a.type === act.type);
              return (
                <div
                  key={act.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span className="text-indigo-500">{meta?.icon || <Sparkles size={12} />}</span>
                      <span>{meta?.label || act.type}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAction(act.id)}
                      className="p-1 text-zinc-400 hover:text-rose-500 rounded cursor-pointer"
                      title="Remove action"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {act.type === 'set_field_values' && (
                    <div className="space-y-1.5">
                      {(act.fieldUpdates || []).map((upd, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <select
                            value={upd.fieldId}
                            onChange={(e) => {
                              const next = [...(act.fieldUpdates || [])];
                              next[idx] = { ...upd, fieldId: e.target.value };
                              updateAction(act.id, { fieldUpdates: next });
                            }}
                            className="h-7 flex-1 min-w-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                          >
                            <option value="">Select field...</option>
                            {fields.map((f) => (
                              <option key={f.id} value={f.name || f.id}>
                                {f.label || f.name || f.id}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={upd.value ?? ''}
                            onChange={(e) => {
                              const next = [...(act.fieldUpdates || [])];
                              next[idx] = { ...upd, value: e.target.value };
                              updateAction(act.id, { fieldUpdates: next });
                            }}
                            placeholder="New value..."
                            className="h-7 flex-1 min-w-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateAction(act.id, {
                            fieldUpdates: [...(act.fieldUpdates || []), { fieldId: '', value: '' }],
                          })
                        }
                        className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={11} /> Add another field
                      </button>
                    </div>
                  )}

                  {act.type === 'require_approval' && (
                    <div className="grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        value={act.approverRole || ''}
                        onChange={(e) => updateAction(act.id, { approverRole: e.target.value })}
                        placeholder="Approver role (e.g. Finance Manager)"
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      />
                      <input
                        type="text"
                        value={act.approvalNote || ''}
                        onChange={(e) => updateAction(act.id, { approvalNote: e.target.value })}
                        placeholder="Approval reason / note..."
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      />
                    </div>
                  )}

                  {act.type === 'route_to_queue' && (
                    <input
                      type="text"
                      value={act.queueId || ''}
                      onChange={(e) => updateAction(act.id, { queueId: e.target.value })}
                      placeholder="Queue ID or name (e.g. Compliance Review)"
                      className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                    />
                  )}

                  {act.type === 'flag_compliance_audit' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={act.auditTag || ''}
                        onChange={(e) => updateAction(act.id, { auditTag: e.target.value })}
                        placeholder="Audit tag (e.g. HIGH_RISK)"
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      />
                      <select
                        value={act.auditSeverity || 'medium'}
                        onChange={(e) => updateAction(act.id, { auditSeverity: e.target.value as any })}
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      >
                        <option value="low">Low severity</option>
                        <option value="medium">Medium severity</option>
                        <option value="high">High severity</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                  )}

                  {act.type === 'notify_users' && (
                    <div className="grid grid-cols-1 gap-1.5">
                      <select
                        value={act.notifyTarget || 'role'}
                        onChange={(e) => updateAction(act.id, { notifyTarget: e.target.value as any })}
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      >
                        <option value="assignee">Notify Record Assignee</option>
                        <option value="role">Notify Role / Team</option>
                        <option value="emails">Notify Email Addresses</option>
                      </select>
                      {act.notifyTarget !== 'assignee' && (
                        <input
                          type="text"
                          value={act.notifyTarget === 'emails' ? act.notifyEmails || '' : act.notifyRole || ''}
                          onChange={(e) =>
                            updateAction(
                              act.id,
                              act.notifyTarget === 'emails'
                                ? { notifyEmails: e.target.value }
                                : { notifyRole: e.target.value }
                            )
                          }
                          placeholder={act.notifyTarget === 'emails' ? 'ops@company.com, risk@company.com' : 'Role name...'}
                          className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                        />
                      )}
                    </div>
                  )}

                  {act.type === 'trigger_automation' && (
                    <input
                      type="text"
                      value={act.automationId || ''}
                      onChange={(e) => updateAction(act.id, { automationId: e.target.value })}
                      placeholder="Automation ID to trigger..."
                      className="w-full h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                    />
                  )}

                  {act.type === 'invoke_agent' && (
                    <div className="grid grid-cols-1 gap-1.5">
                      <input
                        type="text"
                        value={act.agentId || ''}
                        onChange={(e) => updateAction(act.id, { agentId: e.target.value })}
                        placeholder="AI Agent ID..."
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      />
                      <input
                        type="text"
                        value={act.agentPrompt || ''}
                        onChange={(e) => updateAction(act.id, { agentPrompt: e.target.value })}
                        placeholder="Instructions for the agent..."
                        className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Decision Outputs (Key = Value returned to Workflows, Automations & API) */}
      {onOutputsChange && (
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <div>
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Decision Outputs (Optional)
            </span>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Return structured values to Workflows, Automations, and API callers.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newOutputKey}
              onChange={(e) => setNewOutputKey(e.target.value)}
              placeholder="key (e.g. risk_tier)"
              className="h-7 flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] font-mono"
            />
            <input
              type="text"
              value={newOutputVal}
              onChange={(e) => setNewOutputVal(e.target.value)}
              placeholder="value (e.g. High)"
              className="h-7 flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
            />
            <button
              type="button"
              disabled={!newOutputKey.trim()}
              onClick={() => {
                onOutputsChange({ ...outputs, [newOutputKey.trim()]: newOutputVal });
                setNewOutputKey('');
                setNewOutputVal('');
              }}
              className="h-7 px-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 disabled:opacity-40 rounded-md text-[11px] font-medium cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
          {outputEntries.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {outputEntries.map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-[11px] font-mono text-indigo-700 dark:text-indigo-300"
                >
                  <span>
                    {k} = {String(v)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...outputs };
                      delete next[k];
                      onOutputsChange(next);
                    }}
                    className="text-indigo-400 hover:text-rose-500 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
