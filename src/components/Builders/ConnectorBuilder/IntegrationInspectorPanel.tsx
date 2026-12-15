import React, { useState } from 'react';
import {
  SlidersHorizontal,
  Play,
  CheckCircle2,
  X,
  Wand2,
  Plus,
  Lock,
  Globe,
  Box,
} from 'lucide-react';
import { clsx } from 'clsx';
import { AuroraSpinner } from '../../UI/Primitives';
import { PipelineStageId } from './IntegrationPipelineCanvas';

export interface IntegrationInspectorDraft {
  authType: string;
  secrets: Record<string, string>;
  maxRetries: number;
  timeoutMs: number;
  method: string;
  url: string;
  version: string;
  bodyTemplate: string;
  inputs: Array<{ name: string; label?: string; type?: string; required?: boolean; description?: string }>;
  outputs: Array<{ name: string; label?: string; type?: string; description?: string }>;
}

export interface IntegrationInspectorPanelProps {
  connector: any;
  activeConnector?: any;
  selectedStage: PipelineStageId;
  inspectorTab: 'properties' | 'test';
  onChangeInspectorTab: (tab: 'properties' | 'test') => void;
  draft: IntegrationInspectorDraft;
  onUpdateDraft: (patch: Partial<IntegrationInspectorDraft>) => void;
  onRevokeSecret: (secretKey: string) => Promise<void>;
  revokingKey: string | null;
  // Test console props
  testInputs: Record<string, string>;
  onChangeTestInputs: (next: Record<string, string>) => void;
  onRunTest: () => Promise<void>;
  isTesting: boolean;
  lastTestResult: any;
  onInferOutputs: () => Promise<void>;
  inferringOutputs: boolean;
  // Auth config fields helper
  configFields: Array<{ name: string; label: string; type?: string; description?: string }>;
}

export const IntegrationInspectorPanel: React.FC<IntegrationInspectorPanelProps> = ({
  connector,
  activeConnector,
  selectedStage,
  inspectorTab,
  onChangeInspectorTab,
  draft,
  onUpdateDraft,
  onRevokeSecret,
  revokingKey,
  testInputs,
  onChangeTestInputs,
  onRunTest,
  isTesting,
  lastTestResult,
  onInferOutputs,
  inferringOutputs,
  configFields,
}) => {
  const readOnlySchema = false;
  const isOfficialConnector = !connector?.isCustom;
  const [newInputKey, setNewInputKey] = useState('');
  const [newOutputKey, setNewOutputKey] = useState('');

  const stageTitle =
    selectedStage === 'inputs'
      ? 'Inputs & Parameters'
      : selectedStage === 'auth'
        ? 'Auth & Credentials'
        : selectedStage === 'endpoint'
          ? 'HTTP Endpoint'
          : 'Output Schema & Mapping';

  const StageIcon =
    selectedStage === 'inputs'
      ? SlidersHorizontal
      : selectedStage === 'auth'
        ? Lock
        : selectedStage === 'endpoint'
          ? Globe
          : Box;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 overflow-hidden">
      {/* Top 2-Tab Switcher */}
      <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onChangeInspectorTab('properties')}
          className={clsx(
            'flex-1 h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
            inspectorTab === 'properties'
              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white'
              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
          )}
        >
          <SlidersHorizontal size={13} />
          <span>Properties</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeInspectorTab('test')}
          className={clsx(
            'flex-1 h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
            inspectorTab === 'test'
              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white'
              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
          )}
        >
          <Play size={13} />
          <span>Test Console</span>
        </button>
      </div>

      {/* Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
        {inspectorTab === 'properties' ? (
          <>
            <div className="flex items-center gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <StageIcon size={14} />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                  {stageTitle}
                </h3>
                <p className="text-[11px] text-zinc-500 truncate">
                  {isOfficialConnector
                    ? 'Workspace override — changes apply only to this tenant'
                    : 'Changes save via the top bar Save button'}
                </p>
              </div>
            </div>

            {/* STAGE: AUTH & CREDENTIALS */}
            {selectedStage === 'auth' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Authentication Mode
                  </label>
                  <select
                    value={draft.authType}
                    onChange={(e) => onUpdateDraft({ authType: e.target.value })}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                  >
                    <option value="none">No Authentication</option>
                    <option value="bearer">Bearer Token</option>
                    <option value="apikey">API Key</option>
                    <option value="basic">Basic Auth</option>
                    <option value="oauth2_client_credentials">OAuth 2.0 (Client Credentials)</option>
                  </select>
                </div>

                <div className="space-y-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Encrypted Credentials
                  </div>
                  {configFields.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      No credentials required for this authentication mode.
                    </p>
                  ) : (
                    configFields.map((field) => {
                      const vaulted = activeConnector?.secrets?.find(
                        (s: any) => s.secretKey === field.name
                      );
                      return (
                        <div key={field.name} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                              {field.label}
                            </label>
                            {vaulted && (
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 size={11} />
                                  Saved
                                </span>
                                <button
                                  type="button"
                                  disabled={revokingKey === field.name}
                                  onClick={() => onRevokeSecret(field.name)}
                                  className="text-[10px] text-rose-500 hover:underline cursor-pointer"
                                >
                                  {revokingKey === field.name ? '...' : 'Revoke'}
                                </button>
                              </div>
                            )}
                          </div>
                          <input
                            type={field.type === 'password' ? 'password' : 'text'}
                            placeholder={vaulted ? '•••••••• (enter to rotate)' : field.description || `Enter ${field.label}`}
                            value={draft.secrets[field.name] || ''}
                            onChange={(e) =>
                              onUpdateDraft({
                                secrets: { ...draft.secrets, [field.name]: e.target.value },
                              })
                            }
                            className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                          />
                          {field.description && (
                            <p className="text-[11px] text-zinc-400 leading-snug">{field.description}</p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Resilience &amp; Retry Policy
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                        Max Retries (0–5)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5}
                        value={draft.maxRetries}
                        onChange={(e) => onUpdateDraft({ maxRetries: Number(e.target.value) })}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                        Timeout (ms)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        max={60000}
                        step={1000}
                        value={draft.timeoutMs}
                        onChange={(e) => onUpdateDraft({ timeoutMs: Number(e.target.value) })}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE: HTTP ENDPOINT */}
            {selectedStage === 'endpoint' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Method</label>
                    <select
                      disabled={readOnlySchema}
                      value={draft.method}
                      onChange={(e) => onUpdateDraft({ method: e.target.value })}
                      className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                    >
                      {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      Version (SemVer)
                    </label>
                    <input
                      type="text"
                      disabled={readOnlySchema}
                      value={draft.version}
                      onChange={(e) => onUpdateDraft({ version: e.target.value })}
                      placeholder="1.0.0"
                      className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                    Target URL
                  </label>
                  <input
                    type="url"
                    disabled={readOnlySchema}
                    value={draft.url}
                    onChange={(e) => onUpdateDraft({ url: e.target.value })}
                    placeholder="https://api.example.com/v1/resource/{{query}}"
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                  />
                  <p className="text-[11px] text-zinc-400">
                    Use <code className="font-mono">{'{{param}}'}</code> tokens to inject runtime inputs.
                  </p>
                </div>

                {draft.method !== 'GET' && draft.method !== 'HEAD' && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      JSON Body Template
                    </label>
                    <textarea
                      rows={5}
                      disabled={readOnlySchema}
                      value={draft.bodyTemplate}
                      onChange={(e) => onUpdateDraft({ bodyTemplate: e.target.value })}
                      placeholder='{"query": "{{query}}"}'
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                    />
                  </div>
                )}
              </div>
            )}

            {/* STAGE: INPUTS */}
            {selectedStage === 'inputs' && (
              <div className="space-y-3">
                <div className="space-y-2">
                  {draft.inputs.length === 0 ? (
                    <p className="text-xs text-zinc-400">No input parameters defined.</p>
                  ) : (
                    draft.inputs.map((inp, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          disabled={readOnlySchema}
                          value={inp.name}
                          onChange={(e) => {
                            const next = [...draft.inputs];
                            next[idx] = { ...next[idx], name: e.target.value, label: next[idx].label || e.target.value };
                            onUpdateDraft({ inputs: next });
                          }}
                          className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                        />
                        <select
                          disabled={readOnlySchema}
                          value={inp.type || 'string'}
                          onChange={(e) => {
                            const next = [...draft.inputs];
                            next[idx] = { ...next[idx], type: e.target.value };
                            onUpdateDraft({ inputs: next });
                          }}
                          className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-700 dark:text-zinc-300 disabled:opacity-60"
                        >
                          <option value="string">string</option>
                          <option value="number">number</option>
                          <option value="boolean">boolean</option>
                          <option value="object">object</option>
                        </select>
                        {!readOnlySchema && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDraft({ inputs: draft.inputs.filter((_, i) => i !== idx) })
                            }
                            className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {!readOnlySchema && (
                  <div className="flex items-center gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <input
                      type="text"
                      value={newInputKey}
                      onChange={(e) => setNewInputKey(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newInputKey.trim()) {
                          onUpdateDraft({
                            inputs: [
                              ...draft.inputs,
                              {
                                name: newInputKey.trim(),
                                label: newInputKey.trim().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                                type: 'string',
                                required: false,
                              },
                            ],
                          });
                          setNewInputKey('');
                        }
                      }}
                      placeholder="Add input key..."
                      className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={!newInputKey.trim()}
                      onClick={() => {
                        if (!newInputKey.trim()) return;
                        onUpdateDraft({
                          inputs: [
                            ...draft.inputs,
                            {
                              name: newInputKey.trim(),
                              label: newInputKey.trim().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                              type: 'string',
                              required: false,
                            },
                          ],
                        });
                        setNewInputKey('');
                      }}
                      className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus size={12} />
                      Add
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STAGE: OUTPUTS & MAPPING */}
            {selectedStage === 'mapping' && (
              <div className="space-y-3">
                <p className="text-xs text-zinc-500">
                  Manage the connector's output fields below, or wire them visually on the center canvas.
                </p>
                <div className="space-y-2">
                  {draft.outputs.map((out, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={readOnlySchema}
                        value={out.name}
                        onChange={(e) => {
                          const next = [...draft.outputs];
                          next[idx] = { ...next[idx], name: e.target.value, label: next[idx].label || e.target.value };
                          onUpdateDraft({ outputs: next });
                        }}
                        className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                      />
                      <select
                        disabled={readOnlySchema}
                        value={out.type || 'string'}
                        onChange={(e) => {
                          const next = [...draft.outputs];
                          next[idx] = { ...next[idx], type: e.target.value };
                          onUpdateDraft({ outputs: next });
                        }}
                        className="h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs text-zinc-700 dark:text-zinc-300 disabled:opacity-60"
                      >
                        <option value="string">string</option>
                        <option value="number">number</option>
                        <option value="boolean">boolean</option>
                        <option value="array">array</option>
                        <option value="object">object</option>
                      </select>
                      {!readOnlySchema && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDraft({ outputs: draft.outputs.filter((_, i) => i !== idx) })
                          }
                          className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!readOnlySchema && (
                  <div className="flex items-center gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <input
                      type="text"
                      value={newOutputKey}
                      onChange={(e) => setNewOutputKey(e.target.value)}
                      placeholder="Add output key..."
                      className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={!newOutputKey.trim()}
                      onClick={() => {
                        if (!newOutputKey.trim()) return;
                        onUpdateDraft({
                          outputs: [
                            ...draft.outputs,
                            {
                              name: newOutputKey.trim(),
                              label: newOutputKey.trim().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                              type: 'string',
                            },
                          ],
                        });
                        setNewOutputKey('');
                      }}
                      className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus size={12} />
                      Add
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* TEST CONSOLE TAB */
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Test Inputs
              </div>
              {draft.inputs.length === 0 ? (
                <p className="text-xs text-zinc-400">No input parameters required.</p>
              ) : (
                draft.inputs.map((inp) => (
                  <div key={inp.name} className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      {inp.label || inp.name}
                    </label>
                    <input
                      type="text"
                      value={testInputs[inp.name] || ''}
                      onChange={(e) =>
                        onChangeTestInputs({ ...testInputs, [inp.name]: e.target.value })
                      }
                      placeholder={inp.description || `Enter ${inp.name}`}
                      className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                ))
              )}

              <button
                type="button"
                disabled={isTesting}
                onClick={onRunTest}
                className="w-full h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isTesting ? <AuroraSpinner className="w-3.5 h-3.5" /> : <Play size={13} />}
                <span>{isTesting ? 'Sending request...' : 'Send Test Request'}</span>
              </button>
            </div>

            {/* Response Output */}
            {lastTestResult && (
              <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Response
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={clsx(
                        'px-2 py-0.5 rounded-full text-[10px] font-mono font-medium',
                        lastTestResult._ok
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      )}
                    >
                      {lastTestResult._status ? `HTTP ${lastTestResult._status}` : 'Error'}
                    </span>
                    {lastTestResult.durationMs != null && (
                      <span className="text-[10px] font-mono text-zinc-500">
                        {lastTestResult.durationMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {lastTestResult._ok && lastTestResult.data && (
                  <button
                    type="button"
                    disabled={inferringOutputs}
                    onClick={onInferOutputs}
                    className="w-full h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-indigo-100 cursor-pointer"
                  >
                    <Wand2 size={12} />
                    <span>{inferringOutputs ? 'Inferring...' : 'Infer Output Schema from Response'}</span>
                  </button>
                )}

                {lastTestResult.requestPreview && (
                  <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 break-all">
                    {lastTestResult.requestPreview.method} {lastTestResult.requestPreview.url}
                  </div>
                )}

                <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-800 dark:text-zinc-200 overflow-auto max-h-72 whitespace-pre-wrap break-words">
                  {JSON.stringify(
                    lastTestResult.error ? { error: lastTestResult.error } : lastTestResult.data,
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
