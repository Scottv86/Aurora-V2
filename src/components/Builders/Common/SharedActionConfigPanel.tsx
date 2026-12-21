import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { normalizeActionType } from '../../../lib/actionLibrary';
import { getDocumentTemplates } from '../../../services/documentService';
import { ActionPickerData } from '../../../hooks/useActionPickerData';
import {
  SearchableAutomationPicker,
  SearchableWorkflowPicker,
  VariablePillBar,
} from './SharedActionPickers';

export interface SharedActionConfigPanelProps {
  actionType: string;
  config: Record<string, any>;
  onChange: (patch: Record<string, any>) => void;
  flatFields: any[];
  pickerData: ActionPickerData;
  scope?: 'workflow' | 'automation';
}

const INPUT_CLS =
  'w-full h-8 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500';
const TEXTAREA_CLS =
  'w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-y';
const LABEL_CLS = 'text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block';

/**
 * Single source of truth for action configuration UI shared across
 * Workflow Studio and Automations Studio.
 */
export const SharedActionConfigPanel: React.FC<SharedActionConfigPanelProps> = ({
  actionType,
  config = {},
  onChange,
  flatFields,
  pickerData,
}) => {
  const {
    modules,
    automations,
    workflows,
    agents,
    connectors,
    queues,
    docTemplates,
    members,
    teams,
    positions,
  } = pickerData;

  const [tempFieldKey, setTempFieldKey] = useState('');
  const [tempFieldValue, setTempFieldValue] = useState('');
  const [tempParamKey, setTempParamKey] = useState('');
  const [tempParamValue, setTempParamValue] = useState('');

  const handleAddParam = () => {
    if (!tempParamKey.trim()) return;
    onChange({
      inputs: {
        ...(config.inputs || {}),
        [tempParamKey.trim()]: tempParamValue,
      },
    });
    setTempParamKey('');
    setTempParamValue('');
  };

  const handleRemoveParam = (key: string) => {
    const next = { ...(config.inputs || {}) };
    delete next[key];
    onChange({ inputs: next });
  };

  const handleAddFieldUpdate = () => {
    if (!tempFieldKey) return;
    onChange({
      fields: {
        ...(config.fields || {}),
        [tempFieldKey]: tempFieldValue,
      },
    });
    setTempFieldKey('');
    setTempFieldValue('');
  };

  const handleRemoveFieldUpdate = (key: string) => {
    const next = { ...(config.fields || {}) };
    delete next[key];
    onChange({ fields: next });
  };

  const insertVariable = (targetField: string, variableName: string) => {
    const currentVal = config[targetField] || '';
    onChange({ [targetField]: currentVal + `{{${variableName}}}` });
  };

  const canonical = normalizeActionType(actionType);
  const customModules = (modules || []).filter((m: any) => m.type !== 'PAGE');

  switch (canonical) {
    case 'RUN_TEST_SUITE': {
      return (
        <div className="space-y-3">
          <div>
            <label className={LABEL_CLS}>Test Suite ID</label>
            <input
              type="text"
              value={config.suiteId || ''}
              onChange={(e) => onChange({ suiteId: e.target.value })}
              placeholder="Paste Test Suite ID from Test Studio..."
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Target Environment</label>
            <select
              value={config.environment || 'QA'}
              onChange={(e) => onChange({ environment: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
            >
              <option value="DEV">DEV</option>
              <option value="QA">QA</option>
              <option value="UAT">UAT</option>
              <option value="PROD">PROD (requires Safe for Production)</option>
            </select>
          </div>
        </div>
      );
    }

    case 'RUN_AUTOMATION': {
      const mappedParams = config.inputs || {};
      return (
        <div className="space-y-3">
          <SearchableAutomationPicker
            automations={automations}
            modules={modules}
            value={config.automationId || ''}
            onChange={(automationId) => onChange({ automationId, inputs: {} })}
          />

          {config.automationId && (
            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
              <label className={LABEL_CLS}>Input Parameters</label>

              {Object.keys(mappedParams).length > 0 ? (
                <div className="space-y-1.5">
                  {Object.entries(mappedParams).map(([key, val]: [string, any]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between p-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg"
                    >
                      <div className="truncate pr-2 text-xs">
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">{key}</span>
                        <span className="mx-1.5 text-zinc-400">→</span>
                        <span className="font-mono text-indigo-600 dark:text-indigo-400">{String(val)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveParam(key)}
                        className="text-rose-500 hover:text-rose-600 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500">No input parameters mapped yet.</p>
              )}

              <div className="p-2.5 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-lg space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="Key (e.g. email)"
                    value={tempParamKey}
                    onChange={(e) => setTempParamKey(e.target.value)}
                    className="h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={tempParamValue}
                    onChange={(e) => setTempParamValue(e.target.value)}
                    className="h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <VariablePillBar
                  fields={flatFields}
                  onInsert={(v) => setTempParamValue((prev) => prev + `{{${v}}}`)}
                />
                <button
                  type="button"
                  onClick={handleAddParam}
                  disabled={!tempParamKey}
                  className="w-full h-8 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  Add Parameter
                </button>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'START_WORKFLOW':
      return (
        <div className="space-y-3">
          <SearchableWorkflowPicker
            workflows={workflows}
            modules={modules}
            value={config.workflowId || ''}
            onChange={(workflowId) => onChange({ workflowId })}
          />
        </div>
      );

    case 'TRANSITION_WORKFLOW': {
      const selectedWf = workflows.find((w: any) => w.id === config.workflowId);
      const stageNodes = Array.isArray(selectedWf?.nodes)
        ? selectedWf.nodes.filter((n: any) => n.type === 'STATUS' || n.type === 'END' || n.type === 'APPROVAL')
        : [];
      return (
        <div className="space-y-3">
          <SearchableWorkflowPicker
            workflows={workflows}
            modules={modules}
            value={config.workflowId || ''}
            onChange={(workflowId) => onChange({ workflowId, targetStage: '' })}
          />
          <div className="space-y-1">
            <label className={LABEL_CLS}>Target Stage</label>
            {stageNodes.length > 0 ? (
              <select
                value={config.targetStage || ''}
                onChange={(e) => onChange({ targetStage: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">Choose a stage...</option>
                {stageNodes.map((n: any) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="Stage name or ID (e.g. Approved)"
                value={config.targetStage || ''}
                onChange={(e) => onChange({ targetStage: e.target.value })}
                className={INPUT_CLS}
              />
            )}
          </div>
        </div>
      );
    }

    case 'SEND_EMAIL': {
      const emailTemplates = docTemplates.filter((t: any) => !t.type || t.type === 'email');
      return (
        <div className="space-y-3">
          {emailTemplates.length > 0 && (
            <div className="space-y-1">
              <label className={LABEL_CLS}>Content Studio Email Template (Optional)</label>
              <select
                value={config.templateId || ''}
                onChange={(e) => {
                  const chosen = emailTemplates.find((t: any) => t.id === e.target.value);
                  onChange({
                    templateId: e.target.value || undefined,
                    ...(chosen?.metadata?.subject && !config.subject ? { subject: chosen.metadata.subject } : {}),
                  });
                }}
                className={INPUT_CLS}
              >
                <option value="">Custom email (write below)</option>
                {emailTemplates.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label className={LABEL_CLS}>Recipient Email</label>
            <input
              type="text"
              placeholder="e.g. {{email}} or finance@company.com"
              value={config.to || ''}
              onChange={(e) => onChange({ to: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Subject {config.templateId ? '(Optional Override)' : ''}</label>
            <input
              type="text"
              placeholder={config.templateId ? 'Leave blank to use template subject' : 'e.g. Action Required: {{title}}'}
              value={config.subject || ''}
              onChange={(e) => onChange({ subject: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          {!config.templateId && (
            <>
              <div className="space-y-1">
                <label className={LABEL_CLS}>Email Body</label>
                <textarea
                  rows={4}
                  placeholder="Write your message using {{field}} placeholders..."
                  value={config.body || ''}
                  onChange={(e) => onChange({ body: e.target.value })}
                  className={TEXTAREA_CLS}
                />
              </div>
              <VariablePillBar fields={flatFields} onInsert={(v) => insertVariable('body', v)} />
            </>
          )}
        </div>
      );
    }

    case 'UPDATE_RECORD': {
      const mappedFields = config.fields || {};
      return (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className={LABEL_CLS}>Fields to Update</label>
            {Object.keys(mappedFields).length > 0 ? (
              <div className="space-y-1.5">
                {Object.entries(mappedFields).map(([k, v]: [string, any]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between p-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg"
                  >
                    <div className="truncate pr-2 text-xs">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">{k}</span>
                      <span className="mx-1.5 text-zinc-400">=</span>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400">{String(v)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFieldUpdate(k)}
                      className="text-rose-500 hover:text-rose-600 p-1 rounded cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">No field updates configured yet.</p>
            )}
          </div>

          <div className="p-2.5 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-lg space-y-2">
            <select
              value={tempFieldKey}
              onChange={(e) => setTempFieldKey(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Choose field...</option>
              {flatFields.map((f) => (
                <option key={f.id} value={f.name || f.id}>
                  {f.label || f.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="New value or {{variable}}"
              value={tempFieldValue}
              onChange={(e) => setTempFieldValue(e.target.value)}
              className={INPUT_CLS}
            />
            <button
              type="button"
              onClick={handleAddFieldUpdate}
              disabled={!tempFieldKey}
              className="w-full h-8 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              Add Field Update
            </button>
          </div>
        </div>
      );
    }

    case 'CREATE_RECORD':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Destination Module</label>
            <select
              value={config.targetModuleId || config.targetModule || ''}
              onChange={(e) => onChange({ targetModuleId: e.target.value, targetModule: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Current Module</option>
              {customModules.map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Initial Field Values (JSON)</label>
            <textarea
              rows={4}
              placeholder={'{\n  "title": "{{title}}",\n  "status": "New"\n}'}
              value={config.payloadJson || (config.fields ? JSON.stringify(config.fields, null, 2) : '')}
              onChange={(e) => {
                const raw = e.target.value;
                try {
                  const parsed = JSON.parse(raw);
                  onChange({ payloadJson: raw, fields: parsed });
                } catch {
                  onChange({ payloadJson: raw });
                }
              }}
              className={`${TEXTAREA_CLS} font-mono`}
            />
          </div>
        </div>
      );

    case 'GET_RECORD':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Module to Search</label>
            <select
              value={config.targetModuleId || ''}
              onChange={(e) => onChange({ targetModuleId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a Module...</option>
              {customModules.map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className={LABEL_CLS}>Match Field</label>
              <input
                type="text"
                placeholder="e.g. email"
                value={config.queryField || ''}
                onChange={(e) => onChange({ queryField: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className={LABEL_CLS}>Match Value</label>
              <input
                type="text"
                placeholder="e.g. {{email}}"
                value={config.queryValue || ''}
                onChange={(e) => onChange({ queryValue: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>
      );

    case 'GENERATE_PDF': {
      const mergedTemplates = docTemplates.length > 0 ? docTemplates : getDocumentTemplates();
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Document Template</label>
            <select
              value={config.templateId || ''}
              onChange={(e) => onChange({ templateId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a template...</option>
              {mergedTemplates.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.type ? ` (${t.type})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Or Custom Template ID / Variable</label>
            <input
              type="text"
              placeholder="e.g. {{templateId}}"
              value={config.templateId || ''}
              onChange={(e) => onChange({ templateId: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>
      );
    }

    case 'WEBHOOK':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Webhook URL</label>
            <input
              type="text"
              placeholder="https://api.example.com/webhook"
              value={config.url || ''}
              onChange={(e) => onChange({ url: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>HTTP Method</label>
            <select
              value={config.method || 'POST'}
              onChange={(e) => onChange({ method: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="GET">GET</option>
            </select>
          </div>
        </div>
      );

    case 'CALL_CONNECTOR':
    case 'EXECUTE_CONNECTOR':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Installed Connector</label>
            <select
              value={config.connectorId || ''}
              onChange={(e) => onChange({ connectorId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Select a Connector...</option>
              {connectors.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Action / Operation ID (optional)</label>
            <input
              type="text"
              placeholder="e.g. create_invoice or lookup_customer"
              value={config.actionId || ''}
              onChange={(e) => onChange({ actionId: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Input Data (JSON with &#123;&#123;field&#125;&#125;)</label>
            <textarea
              rows={3}
              placeholder={'{\n  "email": "{{email}}"\n}'}
              value={typeof config.payload === 'string' ? config.payload : JSON.stringify(config.payload || {}, null, 2)}
              onChange={(e) => {
                try {
                  onChange({ payload: JSON.parse(e.target.value) });
                } catch {
                  onChange({ payload: e.target.value });
                }
              }}
              className={`${TEXTAREA_CLS} font-mono`}
            />
          </div>
        </div>
      );

    case 'AI_SUMMARIZE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Source Field to Summarize</label>
            <select
              value={config.sourceField || ''}
              onChange={(e) => onChange({ sourceField: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Entire record</option>
              {flatFields.map((f) => (
                <option key={f.id} value={f.name || f.id}>
                  {f.label || f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Save Summary To Field</label>
            <select
              value={config.targetField || ''}
              onChange={(e) => onChange({ targetField: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Output only (use in later steps)</option>
              {flatFields.map((f) => (
                <option key={f.id} value={f.name || f.id}>
                  {f.label || f.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'GEMINI_PROMPT':
    case 'AI_PROMPT':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>AI Prompt</label>
            <textarea
              rows={4}
              placeholder="e.g. Categorize this request and summarize next steps: {{description}}"
              value={config.prompt || ''}
              onChange={(e) => onChange({ prompt: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Save Response To Field (optional)</label>
            <select
              value={config.targetField || ''}
              onChange={(e) => onChange({ targetField: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Output only</option>
              {flatFields.map((f) => (
                <option key={f.id} value={f.name || f.id}>
                  {f.label || f.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'AI_AGENT':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>AI Agent</label>
            <select
              value={config.agentId || ''}
              onChange={(e) => {
                const selected = agents.find((a: any) => a.id === e.target.value);
                onChange({
                  agentId: e.target.value,
                  agentName: selected?.name || '',
                  agentRole: selected?.roleTitle || '',
                });
              }}
              className={INPUT_CLS}
            >
              <option value="">Default Operations Agent</option>
              {agents.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.roleTitle || 'AI Agent'})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Instructions for Agent</label>
            <textarea
              rows={4}
              placeholder="e.g. Review this record for policy exceptions and recommend next steps..."
              value={config.task || ''}
              onChange={(e) => onChange({ task: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Save Result To Field (optional)</label>
            <select
              value={config.targetField || ''}
              onChange={(e) => onChange({ targetField: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Output only</option>
              {flatFields.map((f) => (
                <option key={f.id} value={f.name || f.id}>
                  {f.label || f.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'ROUTE_TO_QUEUE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Destination Queue</label>
            <select
              value={config.queueId || ''}
              onChange={(e) => {
                const q = queues.find((item: any) => item.id === e.target.value);
                onChange({ queueId: e.target.value, queueName: q?.name || '' });
              }}
              className={INPUT_CLS}
            >
              <option value="">Select a Queue...</option>
              {queues.map((q: any) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Priority Override (optional)</label>
            <select
              value={config.priority || ''}
              onChange={(e) => onChange({ priority: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Keep current priority</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>
      );

    case 'REQUEST_APPROVAL':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Approval Title</label>
            <input
              type="text"
              placeholder="e.g. Finance Sign-Off Required"
              value={config.title || ''}
              onChange={(e) => onChange({ title: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Approver Role or Group</label>
            <input
              type="text"
              placeholder="e.g. Finance Manager"
              value={config.approverRole || ''}
              onChange={(e) => onChange({ approverRole: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className={LABEL_CLS}>Approvals Required</label>
              <input
                type="number"
                min={1}
                value={config.quorumRequired ?? 1}
                onChange={(e) => onChange({ quorumRequired: Math.max(1, Number(e.target.value) || 1) })}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className={LABEL_CLS}>SLA (hours)</label>
              <input
                type="number"
                min={1}
                value={config.slaHours ?? 24}
                onChange={(e) => onChange({ slaHours: Math.max(1, Number(e.target.value) || 24) })}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>
      );

    case 'SEND_INTERNAL_PING':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Channel</label>
            <input
              type="text"
              placeholder="e.g. #general or #operations"
              value={config.channel || ''}
              onChange={(e) => onChange({ channel: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Message</label>
            <textarea
              rows={3}
              placeholder="e.g. New record {{title}} needs attention"
              value={config.message || ''}
              onChange={(e) => onChange({ message: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
        </div>
      );

    case 'SLACK':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Slack Channel</label>
            <input
              type="text"
              placeholder="#ops-alerts"
              value={config.channel || ''}
              onChange={(e) => onChange({ channel: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Message</label>
            <textarea
              rows={3}
              placeholder="Slack alert text..."
              value={config.message || ''}
              onChange={(e) => onChange({ message: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Incoming Webhook URL (optional)</label>
            <input
              type="text"
              placeholder="https://hooks.slack.com/services/..."
              value={config.webhookUrl || ''}
              onChange={(e) => onChange({ webhookUrl: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      );

    case 'CREATE_NOTE':
    case 'PIN_RECORD_NOTE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Note Content</label>
            <textarea
              rows={3}
              placeholder="Add a timeline note using {{field}} placeholders..."
              value={config.content || config.note || ''}
              onChange={(e) => onChange({ content: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
        </div>
      );

    case 'CREATE_REMINDER':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Reminder Title</label>
            <input
              type="text"
              placeholder="e.g. Follow up on {{title}}"
              value={config.title || ''}
              onChange={(e) => onChange({ title: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className={LABEL_CLS}>Due In</label>
              <input
                type="text"
                placeholder="e.g. +2 days at 09:00"
                value={config.dueOffset ?? config.dueDate ?? ''}
                onChange={(e) => onChange({ dueOffset: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className={LABEL_CLS}>Priority</label>
              <select
                value={config.priority || 'MEDIUM'}
                onChange={(e) => onChange({ priority: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
        </div>
      );

    case 'COMPLETE_REMINDER':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Match Mode</label>
            <select
              value={config.match || 'ALL_ON_RECORD'}
              onChange={(e) => onChange({ match: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="ALL_ON_RECORD">All pending reminders on record</option>
              <option value="BY_TITLE">Match by title keyword</option>
            </select>
          </div>
          {config.match === 'BY_TITLE' && (
            <div className="space-y-1">
              <label className={LABEL_CLS}>Title Contains</label>
              <input
                type="text"
                placeholder="e.g. Follow up"
                value={config.titleContains || ''}
                onChange={(e) => onChange({ titleContains: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          )}
        </div>
      );

    case 'STRIPE_PAYMENT_LINK':
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className={LABEL_CLS}>Amount (cents)</label>
              <input
                type="number"
                min={0}
                placeholder="1000"
                value={config.amount ?? ''}
                onChange={(e) => onChange({ amount: e.target.value ? Number(e.target.value) : '' })}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className={LABEL_CLS}>Currency</label>
              <input
                type="text"
                placeholder="AUD"
                value={config.currency || 'AUD'}
                onChange={(e) => onChange({ currency: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Description</label>
            <input
              type="text"
              placeholder="Payment for {{title}}"
              value={config.description || ''}
              onChange={(e) => onChange({ description: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      );

    case 'GOOGLE_SHEETS_SYNC':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Spreadsheet ID</label>
            <input
              type="text"
              placeholder="Google Sheet ID"
              value={config.sheetId ?? config.spreadsheetId ?? ''}
              onChange={(e) => onChange({ sheetId: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Range</label>
            <input
              type="text"
              placeholder="Sheet1!A1"
              value={config.range || ''}
              onChange={(e) => onChange({ range: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Sync Webhook URL</label>
            <input
              type="text"
              placeholder="https://..."
              value={config.webhookUrl || ''}
              onChange={(e) => onChange({ webhookUrl: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      );

    case 'ROUTE_TO_MODULE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Destination Module</label>
            <select
              value={config.targetModuleId || ''}
              onChange={(e) => onChange({ targetModuleId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a Module...</option>
              {customModules.map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <span>Archive source record after routing</span>
            <input
              type="checkbox"
              checked={Boolean(config.archiveSource)}
              onChange={(e) => onChange({ archiveSource: e.target.checked })}
              className="w-4 h-4 rounded text-indigo-600"
            />
          </label>
        </div>
      );

    case 'SET_ASSIGNEE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Assignment Mode</label>
            <select
              value={config.assignmentType || 'USER'}
              onChange={(e) => onChange({ assignmentType: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="USER">Specific Person</option>
              <option value="TEAM">Team (Round-Robin)</option>
              <option value="POSITION">Position (Round-Robin)</option>
            </select>
          </div>
          {(config.assignmentType || 'USER') === 'USER' && (
            <div className="space-y-1.5">
              <label className={LABEL_CLS}>Assignee</label>
              {members.length > 0 && (
                <select
                  value={members.some((m: any) => m.id === config.assigneeId) ? config.assigneeId : ''}
                  onChange={(e) => e.target.value && onChange({ assigneeId: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">Choose a team member...</option>
                  {members.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {`${m.firstName || ''} ${m.familyName || ''}`.trim() || m.workEmail || m.email || m.id}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Or variable e.g. {{ownerId}}"
                value={config.assigneeId || ''}
                onChange={(e) => onChange({ assigneeId: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          )}
          {config.assignmentType === 'TEAM' && (
            <div className="space-y-1.5">
              <label className={LABEL_CLS}>Team</label>
              {teams.length > 0 ? (
                <select
                  value={config.teamId || ''}
                  onChange={(e) => onChange({ teamId: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">Choose a team...</option>
                  {teams.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Enter team ID or variable"
                  value={config.teamId || ''}
                  onChange={(e) => onChange({ teamId: e.target.value })}
                  className={INPUT_CLS}
                />
              )}
            </div>
          )}
          {config.assignmentType === 'POSITION' && (
            <div className="space-y-1.5">
              <label className={LABEL_CLS}>Position</label>
              {positions.length > 0 ? (
                <select
                  value={config.positionId || ''}
                  onChange={(e) => onChange({ positionId: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">Choose a position...</option>
                  {positions.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.title || p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Enter position ID or variable"
                  value={config.positionId || ''}
                  onChange={(e) => onChange({ positionId: e.target.value })}
                  className={INPUT_CLS}
                />
              )}
            </div>
          )}
        </div>
      );

    case 'ADD_PARTICIPANT':
    case 'REMOVE_PARTICIPANT':
      return (
        <div className="space-y-2">
          <label className={LABEL_CLS}>Participant</label>
          {members.length > 0 && (
            <select
              value={members.some((m: any) => m.id === config.participantId) ? config.participantId : ''}
              onChange={(e) => e.target.value && onChange({ participantId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a team member...</option>
              {members.map((m: any) => (
                <option key={m.id} value={m.id}>
                  {`${m.firstName || ''} ${m.familyName || ''}`.trim() || m.workEmail || m.email || m.id}
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            placeholder="Or variable e.g. {{reviewerId}}"
            value={config.participantId || ''}
            onChange={(e) => onChange({ participantId: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
      );

    case 'ALLOCATE_SERVICE_DESK_SESSION':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Session ID (optional — defaults to triggering record)</label>
            <input
              type="text"
              placeholder="e.g. {{sessionId}}"
              value={config.sessionId || ''}
              onChange={(e) => onChange({ sessionId: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Owner Type</label>
            <select
              value={config.ownerType || 'AI_AGENT'}
              onChange={(e) => onChange({ ownerType: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="AI_AGENT">AI Agent</option>
              <option value="HUMAN">Human Agent</option>
              <option value="QUEUE">Queue</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Owner Name</label>
            <input
              type="text"
              placeholder="e.g. Tier 1 Support"
              value={config.ownerName || ''}
              onChange={(e) => onChange({ ownerName: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      );

    case 'SEND_SERVICE_DESK_MESSAGE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Session ID (optional — defaults to triggering record)</label>
            <input
              type="text"
              placeholder="e.g. {{sessionId}}"
              value={config.sessionId || ''}
              onChange={(e) => onChange({ sessionId: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="space-y-1">
            <label className={LABEL_CLS}>Message</label>
            <textarea
              rows={3}
              placeholder="Reply text sent to the Service Desk session..."
              value={config.message || ''}
              onChange={(e) => onChange({ message: e.target.value })}
              className={TEXTAREA_CLS}
            />
          </div>
        </div>
      );

    case 'EVALUATE_RULE':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Rules Studio Rule or Decision Table</label>
            <select
              value={config.validationRulesetId || config.ruleId || ''}
              onChange={(e) => onChange({ validationRulesetId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a Rule...</option>
              {(pickerData.rulesets || []).map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.ruleType || 'VALIDATION'})
                </option>
              ))}
            </select>
          </div>
          <p className="text-[11px] text-zinc-500">
            Exposes <code>&#123;&#123;rule.valid&#125;&#125;</code> and <code>&#123;&#123;rule.outputs.*&#125;&#125;</code> to subsequent steps and conditions.
          </p>
        </div>
      );

    case 'RUN_SAVED_QUERY':
      return (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className={LABEL_CLS}>Saved Query</label>
            <select
              value={config.savedQueryId || ''}
              onChange={(e) => onChange({ savedQueryId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Choose a Saved Query...</option>
              {(pickerData.savedQueries || []).map((q: any) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className={LABEL_CLS}>Max Rows</label>
              <input
                type="number"
                min={1}
                max={500}
                value={config.maxRows ?? 100}
                onChange={(e) => onChange({ maxRows: Math.min(500, Math.max(1, Number(e.target.value) || 100)) })}
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label className={LABEL_CLS}>Output Variable</label>
              <input
                type="text"
                placeholder="query_rows"
                value={config.outputVariable || ''}
                onChange={(e) => onChange({ outputVariable: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>
      );

    default:
      return (
        <div className="text-[11px] text-zinc-500 py-2">
          No additional parameters required for <strong>{actionType}</strong>.
        </div>
      );
  }
};
