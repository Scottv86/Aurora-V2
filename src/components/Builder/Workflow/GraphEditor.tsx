import React, { useCallback, useMemo, useRef } from 'react';
import {
  ReactFlow,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  PanOnScrollMode,
  type Edge as FlowEdge,
  type Node as FlowNode,
} from '@xyflow/react';
import { motion, AnimatePresence } from 'motion/react';
import '@xyflow/react/dist/style.css';
import {
  Zap, Clock, Play, Settings2, Trash2, ChevronLeft, ChevronRight,
  Search, Sparkles as SparklesIcon, X as CloseIcon,
  CheckSquare, Plus, ChevronUp, ChevronDown, Workflow as WorkflowIcon,
  CheckCircle2, Undo2, Redo2, ZoomIn, ZoomOut, Maximize2, Map as MapIcon, Crosshair,
} from 'lucide-react';
import { Workflow, WorkflowNodeType, WorkflowSubstep } from '../../../types/platform';
import { WorkflowDebugger } from './WorkflowDebugger';
import { CustomWorkflowNode } from './CustomNode';
import { CustomWorkflowEdge } from './CustomEdge';
import { CustomWorkflowZone } from './CustomZone';
import { StepPickerPopover, StepPickerSelection } from './StepPickerPopover';
import { RuleGuardPicker } from '../RuleGuardPicker';
import {
  ACTION_CATEGORIES,
  ACTION_COLOR_CLASSES,
  ACTION_LIBRARY,
  PALETTE_NODE_ITEMS,
} from './workflowConstants';
import {
  getActionDefaultConfig,
  normalizeActionType,
  resolveActionDefinition,
} from '../../../lib/actionLibrary';
import {
  DropTarget,
  NODE_HEIGHT,
  NODE_WIDTH,
  appendNodeAfter,
  createWorkflowNode,
  deleteNodeAndHeal,
  findNearestDropTarget,
  insertNodeOnEdge,
  layoutWorkflowGraph,
  moveNodeAfter,
  moveNodeToEdge,
} from './workflowLayout';
import { cn } from '../../../lib/utils';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { builderCache } from '../../../utils/builderCache';
import { API_BASE_URL } from '@/src/config';
import { getDocumentTemplates } from '../../../services/documentService';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';

interface GraphEditorProps {
  workflow?: Workflow;
  onChange: (workflow: Workflow) => void;
  showDebugger: boolean;
  setShowDebugger: (show: boolean) => void;
  selectedNodeId: string | null;
  onNodeSelect: (id: string | null) => void;
  selectedEdgeId: string | null;
  onEdgeSelect: (id: string | null) => void;
  rightSidebarTab: 'inspector' | 'debugger' | 'architect';
  setRightSidebarTab: (tab: 'inspector' | 'debugger' | 'architect') => void;
  showGridlines?: boolean;
  fields?: any[];
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

const nodeTypes = {
  workflowNode: CustomWorkflowNode,
  workflowZone: CustomWorkflowZone,
};

const edgeTypes = {
  workflowEdge: CustomWorkflowEdge,
};

interface ActionConfigPanelProps {
  nodeId: string;
  actionType: string;
  config: Record<string, any>;
  updateNodeConfig: (nodeId: string, updated: Record<string, any>) => void;
  automations: any[];
  flatFields: any[];
}

const ActionConfigPanel: React.FC<ActionConfigPanelProps> = ({
  nodeId,
  actionType,
  config,
  updateNodeConfig,
  automations,
  flatFields
}) => {
  const [tempFieldKey, setTempFieldKey] = React.useState('');
  const [tempFieldValue, setTempFieldValue] = React.useState('');
  const [tempParamKey, setTempParamKey] = React.useState('');
  const [tempParamValue, setTempParamValue] = React.useState('');

  const handleAddParam = () => {
    if (!tempParamKey.trim()) return;
    const currentInputs = config.inputs || {};
    updateNodeConfig(nodeId, {
      inputs: {
        ...currentInputs,
        [tempParamKey.trim()]: tempParamValue
      }
    });
    setTempParamKey('');
    setTempParamValue('');
  };

  const handleRemoveParam = (key: string) => {
    const currentInputs = { ...(config.inputs || {}) };
    delete currentInputs[key];
    updateNodeConfig(nodeId, { inputs: currentInputs });
  };

  const insertParamVariable = (variableName: string) => {
    setTempParamValue(prev => prev + `{{${variableName}}}`);
  };

  const handleAddFieldUpdate = () => {
    if (!tempFieldKey) return;
    const currentFields = config.fields || {};
    updateNodeConfig(nodeId, {
      fields: {
        ...currentFields,
        [tempFieldKey]: tempFieldValue
      }
    });
    setTempFieldKey('');
    setTempFieldValue('');
  };

  const handleRemoveFieldUpdate = (key: string) => {
    const currentFields = { ...(config.fields || {}) };
    delete currentFields[key];
    updateNodeConfig(nodeId, { fields: currentFields });
  };

  const insertVariable = (targetField: string, variableName: string) => {
    const currentVal = config[targetField] || '';
    const newVal = currentVal + `{{${variableName}}}`;
    updateNodeConfig(nodeId, { [targetField]: newVal });
  };

  const canonicalActionType = normalizeActionType(actionType);

  switch (canonicalActionType) {
    case 'RUN_AUTOMATION':
      const mappedParams = config.inputs || {};
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Select Automation</label>
            <select
              value={config.automationId || ''}
              onChange={(e) => updateNodeConfig(nodeId, { automationId: e.target.value, inputs: {} })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="">-- Choose Automation --</option>
              {automations.map((aut: any) => (
                <option key={aut.id} value={aut.id}>
                  {aut.name} {aut.description ? `(${aut.description})` : ''}
                </option>
              ))}
            </select>
            {automations.length === 0 && (
              <p className="text-[10px] text-zinc-500 italic px-1">No automations found.</p>
            )}
          </div>

          {config.automationId && (
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
              <label className="text-xs font-medium text-zinc-400 px-1">Input Parameters</label>

              {Object.keys(mappedParams).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(mappedParams).map(([key, val]: [string, any]) => (
                    <div key={key} className="flex items-center justify-between p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                      <div className="truncate pr-2">
                        <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">{key}</span>
                        <span className="mx-1 text-zinc-400">→</span>
                        <span className="text-xs font-mono text-indigo-500">{String(val)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveParam(key)}
                        className="text-rose-500 hover:text-rose-600 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-zinc-500 italic px-1">No input parameters mapped.</p>
              )}

              <div className="p-3 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Key (e.g. email)"
                    value={tempParamKey}
                    onChange={(e) => setTempParamKey(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={tempParamValue}
                    onChange={(e) => setTempParamValue(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {flatFields.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-400 block">Insert record variable</label>
                    <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto p-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                      {flatFields.map(f => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => insertParamVariable(f.name)}
                          className="px-1.5 py-0.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 rounded text-[8px] font-mono hover:border-indigo-500 transition-colors"
                        >
                          {f.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddParam}
                  disabled={!tempParamKey}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg py-1.5 text-xs font-bold transition-colors"
                >
                  Add Parameter
                </button>
              </div>
            </div>
          )}
        </div>
      );

    case 'SEND_EMAIL':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Recipient (To)</label>
            <input
              type="text"
              placeholder="e.g. customer@example.com or {{email}}"
              value={config.to || ''}
              onChange={(e) => updateNodeConfig(nodeId, { to: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Subject</label>
            <input
              type="text"
              placeholder="e.g. Action Required: {{title}}"
              value={config.subject || ''}
              onChange={(e) => updateNodeConfig(nodeId, { subject: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Body</label>
            <textarea
              rows={4}
              placeholder="Write email contents..."
              value={config.body || ''}
              onChange={(e) => updateNodeConfig(nodeId, { body: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-sans resize-y"
            />
          </div>

          {flatFields.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Insert variable into Body</label>
              <div className="flex flex-wrap gap-1.5 p-2 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800/80 rounded-xl">
                {flatFields.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => insertVariable('body', f.name)}
                    className="px-2 py-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 rounded text-[9px] font-mono hover:border-indigo-500 transition-colors"
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      );

    case 'SLACK':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Slack Channel</label>
            <input
              type="text"
              placeholder="#general"
              value={config.channel || ''}
              onChange={(e) => updateNodeConfig(nodeId, { channel: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Message Template</label>
            <textarea
              rows={3}
              placeholder="e.g. New record: {{name}}"
              value={config.message || ''}
              onChange={(e) => updateNodeConfig(nodeId, { message: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-sans resize-y"
            />
          </div>

          {flatFields.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Insert variable</label>
              <div className="flex flex-wrap gap-1.5 p-2 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800/80 rounded-xl">
                {flatFields.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => insertVariable('message', f.name)}
                    className="px-2 py-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 rounded text-[9px] font-mono hover:border-indigo-500 transition-colors"
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      );

    case 'UPDATE_RECORD':
      return (
        <div className="space-y-4">
          <label className="text-xs font-medium text-zinc-400 px-1">Field Updates</label>

          {Object.keys(config.fields || {}).length > 0 ? (
            <div className="space-y-2">
              {Object.entries(config.fields || {}).map(([key, val]: [string, any]) => {
                const fieldDef = flatFields.find(f => f.name === key || f.id === key);
                const fieldLabel = fieldDef?.label || key;
                return (
                  <div key={key} className="flex items-center justify-between p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                    <div className="truncate pr-2">
                      <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">{fieldLabel}</span>
                      <span className="mx-1 text-zinc-400">→</span>
                      <span className="text-xs font-mono text-indigo-500">{String(val)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFieldUpdate(key)}
                      className="text-rose-500 hover:text-rose-600 p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[10px] text-zinc-500 italic px-1">No field updates defined.</p>
          )}

          <div className="p-3 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tempFieldKey}
                onChange={(e) => setTempFieldKey(e.target.value)}
                className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white focus:outline-none"
              >
                <option value="">-- Field --</option>
                {flatFields.map(f => (
                  <option key={f.id} value={f.name || f.id}>{f.label}</option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Value"
                value={tempFieldValue}
                onChange={(e) => setTempFieldValue(e.target.value)}
                className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleAddFieldUpdate}
              disabled={!tempFieldKey}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg py-1.5 text-xs font-bold transition-colors"
            >
              Add Field Update
            </button>
          </div>
        </div>
      );

    case 'GENERATE_PDF': {
      const docTemplates = getDocumentTemplates();
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Document Template</label>
            <select
              value={config.templateId || ''}
              onChange={(e) => updateNodeConfig(nodeId, { templateId: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-semibold"
            >
              <option value="">-- Choose Template --</option>
              {docTemplates.map(t => (
                <option key={t.id} value={t.id}>{t.name} ({t.type})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-400 px-1">Or Direct Template ID</label>
            <input
              type="text"
              placeholder="e.g. tmpl_nda_standard"
              value={config.templateId || ''}
              onChange={(e) => updateNodeConfig(nodeId, { templateId: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-mono"
            />
          </div>
        </div>
      );
    }

    case 'WEBHOOK':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Webhook URL</label>
            <input
              type="text"
              placeholder="https://api.example.com/webhook"
              value={config.url || ''}
              onChange={(e) => updateNodeConfig(nodeId, { url: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Method</label>
            <select
              value={config.method || 'POST'}
              onChange={(e) => updateNodeConfig(nodeId, { method: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
            </select>
          </div>
        </div>
      );

    case 'AI_SUMMARIZE':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Source Field</label>
            <select
              value={config.sourceField || ''}
              onChange={(e) => updateNodeConfig(nodeId, { sourceField: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="">-- Choose Field --</option>
              {flatFields.map(f => (
                <option key={f.id} value={f.name || f.id}>{f.label}</option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'AI_AGENT': {
      const savedAgents = builderCache.get<any[]>('agents_default') || [];
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Assigned Autonomous Agent</label>
            <select
              value={config.agentId || ''}
              onChange={(e) => {
                const selected = savedAgents.find(a => a.id === e.target.value);
                updateNodeConfig(nodeId, { 
                  agentId: e.target.value,
                  agentName: selected?.name || '',
                  agentRole: selected?.roleTitle || ''
                });
              }}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-semibold"
            >
              <option value="">-- General Autonomous Agent --</option>
              {savedAgents.map(a => (
                <option key={a.id} value={a.id}>{a.name} ({a.roleTitle || 'Digital Coworker'})</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Task / Step Directives</label>
            <textarea
              rows={4}
              placeholder="e.g. Evaluate this record for payment discrepancies, check Stripe status, and flag for supervisor review..."
              value={config.task || ''}
              onChange={(e) => updateNodeConfig(nodeId, { task: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all font-sans resize-y"
            />
          </div>
        </div>
      );
    }

    case 'CREATE_RECORD':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Target Module (ID, slug, or name)</label>
            <input
              type="text"
              placeholder="Leave blank for current module, or enter module slug/ID"
              value={config.targetModule || ''}
              onChange={(e) => updateNodeConfig(nodeId, { targetModule: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Initial Field Values (JSON)</label>
            <textarea
              rows={4}
              placeholder={'{\n  "title": "{{title}}",\n  "status": "New"\n}'}
              value={config.payloadJson || ''}
              onChange={(e) => updateNodeConfig(nodeId, { payloadJson: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all resize-y"
            />
          </div>
        </div>
      );

    case 'SEND_INTERNAL_PING':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Channel</label>
            <input
              type="text"
              placeholder="general"
              value={config.channel || ''}
              onChange={(e) => updateNodeConfig(nodeId, { channel: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Notification Message</label>
            <textarea
              rows={3}
              placeholder="e.g. {{title}} requires attention."
              value={config.message || ''}
              onChange={(e) => updateNodeConfig(nodeId, { message: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all resize-y"
            />
          </div>
        </div>
      );

    case 'CREATE_NOTE':
    case 'PIN_RECORD_NOTE':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Note Title</label>
            <input
              type="text"
              placeholder={canonicalActionType === 'PIN_RECORD_NOTE' ? 'Important Alert' : 'Operational Note'}
              value={config.title || ''}
              onChange={(e) => updateNodeConfig(nodeId, { title: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Note Content</label>
            <textarea
              rows={3}
              placeholder="e.g. Escalated automatically for {{title}}"
              value={config.body ?? config.content ?? ''}
              onChange={(e) => updateNodeConfig(nodeId, { body: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all resize-y"
            />
          </div>
        </div>
      );

    case 'CREATE_REMINDER':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Reminder Title</label>
            <input
              type="text"
              placeholder="e.g. Follow up on {{title}}"
              value={config.title || ''}
              onChange={(e) => updateNodeConfig(nodeId, { title: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400 px-1">Due Expression</label>
              <input
                type="text"
                placeholder="e.g. +2 days at 09:00"
                value={config.dueOffset ?? config.dueDate ?? ''}
                onChange={(e) => updateNodeConfig(nodeId, { dueOffset: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400 px-1">Priority</label>
              <select
                value={config.priority || 'MEDIUM'}
                onChange={(e) => updateNodeConfig(nodeId, { priority: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
            </div>
          </div>
        </div>
      );

    case 'GEMINI_PROMPT':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Prompt Template</label>
            <textarea
              rows={4}
              placeholder="e.g. Categorize this request: {{description}}"
              value={config.prompt || ''}
              onChange={(e) => updateNodeConfig(nodeId, { prompt: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all resize-y"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Target Field</label>
            <select
              value={config.targetField || ''}
              onChange={(e) => updateNodeConfig(nodeId, { targetField: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="">-- Optional: Store in field --</option>
              {flatFields.map(f => (
                <option key={f.id} value={f.name || f.id}>{f.label}</option>
              ))}
            </select>
          </div>
        </div>
      );

    case 'STRIPE_PAYMENT_LINK':
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400 px-1">Amount</label>
              <input
                type="number"
                min={0}
                placeholder="100"
                value={config.amount ?? ''}
                onChange={(e) => updateNodeConfig(nodeId, { amount: e.target.value ? Number(e.target.value) : '' })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400 px-1">Currency</label>
              <input
                type="text"
                placeholder="USD"
                value={config.currency || 'USD'}
                onChange={(e) => updateNodeConfig(nodeId, { currency: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Description</label>
            <input
              type="text"
              placeholder="Payment for {{title}}"
              value={config.description || ''}
              onChange={(e) => updateNodeConfig(nodeId, { description: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      );

    case 'GOOGLE_SHEETS_SYNC':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Spreadsheet ID</label>
            <input
              type="text"
              placeholder="Google Sheet ID"
              value={config.sheetId ?? config.spreadsheetId ?? ''}
              onChange={(e) => updateNodeConfig(nodeId, { sheetId: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Range</label>
            <input
              type="text"
              placeholder="Sheet1!A1"
              value={config.range || ''}
              onChange={(e) => updateNodeConfig(nodeId, { range: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      );

    case 'ROUTE_TO_MODULE':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Target Module ID</label>
            <input
              type="text"
              placeholder="Target module UUID"
              value={config.targetModuleId || ''}
              onChange={(e) => updateNodeConfig(nodeId, { targetModuleId: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      );

    case 'SET_ASSIGNEE':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Assignment Mode</label>
            <select
              value={config.assignmentType || 'USER'}
              onChange={(e) => updateNodeConfig(nodeId, { assignmentType: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="USER">Specific User</option>
              <option value="TEAM">Team (Round-Robin)</option>
              <option value="POSITION">Position (Round-Robin)</option>
            </select>
          </div>
          {(config.assignmentType || 'USER') === 'USER' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Assignee User ID or Variable</label>
              <input
                type="text"
                placeholder="e.g. member_id or {{ownerId}}"
                value={config.assigneeId || ''}
                onChange={(e) => updateNodeConfig(nodeId, { assigneeId: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
          )}
          {config.assignmentType === 'TEAM' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Team ID</label>
              <input
                type="text"
                placeholder="Team UUID"
                value={config.teamId || ''}
                onChange={(e) => updateNodeConfig(nodeId, { teamId: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
          )}
          {config.assignmentType === 'POSITION' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Position ID</label>
              <input
                type="text"
                placeholder="Position UUID"
                value={config.positionId || ''}
                onChange={(e) => updateNodeConfig(nodeId, { positionId: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
          )}
        </div>
      );

    case 'ADD_PARTICIPANT':
    case 'REMOVE_PARTICIPANT':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Participant User ID or Variable</label>
            <input
              type="text"
              placeholder="e.g. member_id or {{reviewerId}}"
              value={config.participantId || ''}
              onChange={(e) => updateNodeConfig(nodeId, { participantId: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      );

    case 'COMPLETE_REMINDER':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Match Mode</label>
            <select
              value={config.match || 'ALL_ON_RECORD'}
              onChange={(e) => updateNodeConfig(nodeId, { match: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="ALL_ON_RECORD">All Pending Reminders on Record</option>
              <option value="BY_TITLE">Match by Title Keyword</option>
            </select>
          </div>
          {config.match === 'BY_TITLE' && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400 px-1">Title Contains</label>
              <input
                type="text"
                placeholder="e.g. Follow up"
                value={config.titleContains || ''}
                onChange={(e) => updateNodeConfig(nodeId, { titleContains: e.target.value })}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
          )}
        </div>
      );

    case 'ALLOCATE_SERVICE_DESK_SESSION':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Owner Type</label>
            <select
              value={config.ownerType || 'AI_AGENT'}
              onChange={(e) => updateNodeConfig(nodeId, { ownerType: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            >
              <option value="AI_AGENT">AI Agent</option>
              <option value="HUMAN">Human Specialist</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Owner Name</label>
            <input
              type="text"
              placeholder="e.g. Tier 2 Support"
              value={config.ownerName || ''}
              onChange={(e) => updateNodeConfig(nodeId, { ownerName: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>
      );

    case 'SEND_SERVICE_DESK_MESSAGE':
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-400 px-1">Message Content</label>
            <textarea
              rows={3}
              placeholder="e.g. Your ticket {{title}} has been escalated."
              value={config.message || ''}
              onChange={(e) => updateNodeConfig(nodeId, { message: e.target.value })}
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all resize-y"
            />
          </div>
        </div>
      );

    default:
      return (
        <div className="p-4 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-center text-xs text-zinc-500">
          No configuration required.
        </div>
      );
  }
};

export const WorkflowGraphEditorContent: React.FC<GraphEditorProps> = ({ 
  workflow, 
  onChange, 
  showDebugger, 
  setShowDebugger,
  selectedNodeId,
  onNodeSelect,
  selectedEdgeId,
  onEdgeSelect,
  rightSidebarTab,
  setRightSidebarTab,
  showGridlines,
  fields,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false
}) => {
  const {
    screenToFlowPosition,
    getNodes,
    getEdges,
    setViewport,
    zoomIn,
    zoomOut,
    fitView,
  } = useReactFlow();
  const { zoom } = useViewport();
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [leftPanelWidth, setLeftPanelWidth] = React.useState(248);
  const [leftPanelCollapsed, setLeftPanelCollapsed] = React.useState(true);
  const [rightPanelWidth, setRightPanelWidth] = React.useState(320);
  const [resizingPanel, setResizingPanel] = React.useState<'left' | 'right' | null>(null);
  const [showMiniMap, setShowMiniMap] = React.useState(false);
  const [activeDropTarget, setActiveDropTarget] = React.useState<DropTarget | null>(null);
  const [pickerState, setPickerState] = React.useState<{
    mode: 'edge' | 'append' | 'branch';
    targetId: string;
    position: { x: number; y: number };
  } | null>(null);

  const startPanelResize = React.useCallback((panel: 'left' | 'right', e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panel === 'left' ? leftPanelWidth : rightPanelWidth;
    setResizingPanel(panel);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      if (panel === 'left') {
        setLeftPanelWidth(Math.max(200, Math.min(400, startWidth + delta)));
      } else {
        setRightPanelWidth(Math.max(260, Math.min(500, startWidth - delta)));
      }
    };

    const onMouseUp = () => {
      setResizingPanel(null);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }, [leftPanelWidth, rightPanelWidth]);
  const [actionSearchQuery, setActionSearchQuery] = React.useState('');
  const [actionCategory, setActionCategory] = React.useState<string>('All');
  const [showActionModal, setShowActionModal] = React.useState(false);

  React.useEffect(() => {
    if (!showActionModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowActionModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showActionModal]);

  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [automations, setAutomations] = React.useState<any[]>([]);
  const [newSubstepText, setNewSubstepText] = React.useState('');
  const [isNewSubstepRequired, setIsNewSubstepRequired] = React.useState(true);

  const handleAddSubstep = (nodeId: string) => {
    if (!newSubstepText.trim()) return;
    const newStep: WorkflowSubstep = {
      id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      label: newSubstepText.trim(),
      required: isNewSubstepRequired,
      allowOverride: true
    };

    setNodes(nds => nds.map(node => {
      if (node.id !== nodeId) return node;
      const existing = (node.data.substeps as WorkflowSubstep[]) || [];
      return {
        ...node,
        data: {
          ...node.data,
          substeps: [...existing, newStep]
        }
      };
    }));

    setNewSubstepText('');
  };

  const handleUpdateSubstep = (nodeId: string, substepId: string, updates: Partial<WorkflowSubstep>) => {
    setNodes(nds => nds.map(node => {
      if (node.id !== nodeId) return node;
      const existing = (node.data.substeps as WorkflowSubstep[]) || [];
      return {
        ...node,
        data: {
          ...node.data,
          substeps: existing.map(s => s.id === substepId ? { ...s, ...updates } : s)
        }
      };
    }));
  };

  const handleDeleteSubstep = (nodeId: string, substepId: string) => {
    setNodes(nds => nds.map(node => {
      if (node.id !== nodeId) return node;
      const existing = (node.data.substeps as WorkflowSubstep[]) || [];
      return {
        ...node,
        data: {
          ...node.data,
          substeps: existing.filter(s => s.id !== substepId)
        }
      };
    }));
  };

  const handleReorderSubstep = (nodeId: string, index: number, direction: 'up' | 'down') => {
    setNodes(nds => nds.map(node => {
      if (node.id !== nodeId) return node;
      const existing = [...((node.data.substeps as WorkflowSubstep[]) || [])];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= existing.length) return node;
      const [moved] = existing.splice(index, 1);
      existing.splice(targetIndex, 0, moved);
      return {
        ...node,
        data: {
          ...node.data,
          substeps: existing
        }
      };
    }));
  };

  React.useEffect(() => {
    const loadAutomations = async () => {
      if (!tenant?.id) return;
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || '';
        const res = await fetch(`${API_BASE_URL}/api/automations`, {
          headers: {
            'x-tenant-id': tenant.id,
            'Authorization': `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          setAutomations(data);
        }
      } catch (err) {
        console.error('Failed to fetch automations:', err);
      }
    };
    loadAutomations();
  }, [tenant?.id, session?.access_token]);

  const flatFields = React.useMemo(() => {
    const flatten = (items: any[]): any[] => {
      const res: any[] = [];
      (items || []).forEach(item => {
        if (item.id && item.name) {
          res.push(item);
        }
        if (item.fields && Array.isArray(item.fields)) {
          res.push(...flatten(item.fields));
        }
      });
      return res;
    };
    return flatten(fields || []);
  }, [fields]);

  const buildGraphFromWorkflow = useCallback((wf?: Workflow) => {
    const rawNodes =
      wf?.nodes.map((n) => ({
        id: n.id,
        type: n.type === 'ZONE' ? 'workflowZone' : 'workflowNode',
        draggable: n.type !== 'START',
        data: {
          label: n.name,
          type: n.type,
          actionType: (n as any).actionType || n.config?.actionType,
          color: (n as any).color || n.config?.color,
          config: n.config || {},
          isStage: n.isStage,
          stageDescription: n.stageDescription,
          stageOrder: n.stageOrder,
          substeps: n.substeps || [],
        },
        position: n.position || { x: 0, y: 0 },
        ...(n.type === 'ZONE' ? { width: 600, height: 400 } : {}),
      })) || [];

    const rawEdges =
      wf?.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label || e.condition,
        type: 'workflowEdge',
        animated: true,
        className: 'stroke-zinc-400 dark:stroke-zinc-600',
        data: {
          isPrimary: e.isPrimary,
          actionButtonLabel: e.actionButtonLabel,
          buttonVariant: e.buttonVariant,
          requiredFieldIds: e.requiredFieldIds,
          validationRulesetId: (e as any).validationRulesetId,
        },
      })) || [];

    return layoutWorkflowGraph(rawNodes, rawEdges);
  }, []);

  const initialGraph = useMemo(() => buildGraphFromWorkflow(workflow), [workflow?.id]);

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode<Record<string, any>>>(initialGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge<Record<string, any>>>(initialGraph.edges);

  const centerAtTop = useCallback(
    (targetNodes?: any[]) => {
      const list = targetNodes || getNodes();
      const rect = canvasWrapperRef.current?.getBoundingClientRect();
      const width = rect?.width || 800;
      const startNode =
        list.find((n: any) => n.data?.type === 'START') ||
        list.find((n: any) => n.type !== 'workflowZone');
      const anchorX = startNode ? startNode.position.x + NODE_WIDTH / 2 : 0;
      const anchorY = startNode ? startNode.position.y : 40;
      setViewport(
        {
          x: Math.round(width / 2 - anchorX),
          y: Math.round(48 - anchorY),
          zoom: 1,
        },
        { duration: 240 }
      );
    },
    [getNodes, setViewport]
  );

  // Center at readable 100% scale on initial mount and workflow switch
  React.useEffect(() => {
    const raf = requestAnimationFrame(() => {
      centerAtTop(initialGraph.nodes);
    });
    return () => cancelAnimationFrame(raf);
  }, [workflow?.id]);

  const updateNodeConfig = useCallback((nodeId: string, updatedConfig: Record<string, any>) => {
    setNodes(nds => nds.map(node => {
      if (node.id === nodeId) {
        return {
          ...node,
          data: {
            ...node.data,
            config: {
              ...(node.data.config || {}),
              ...updatedConfig
            }
          }
        };
      }
      return node;
    }));
  }, [setNodes]);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      const currentNodes = getNodes();
      const target = currentNodes.find((n) => n.id === nodeId);
      if ((target?.data as any)?.type === 'START') return;
      const currentEdges = getEdges();
      const { nodes: nextNodes, edges: nextEdges } = deleteNodeAndHeal(currentNodes, currentEdges, nodeId);
      setNodes(nextNodes as any);
      setEdges(nextEdges as any);
      if (selectedNodeId === nodeId) {
        onNodeSelect(null);
      }
    },
    [getNodes, getEdges, setNodes, setEdges, selectedNodeId, onNodeSelect]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const currentNodes = getNodes();
      const currentEdges = getEdges().filter((e) => e.id !== edgeId);
      const { nodes: nextNodes, edges: nextEdges } = layoutWorkflowGraph(currentNodes, currentEdges);
      setNodes(nextNodes as any);
      setEdges(nextEdges as any);
      if (selectedEdgeId === edgeId) {
        onEdgeSelect(null);
      }
    },
    [getNodes, getEdges, setNodes, setEdges, selectedEdgeId, onEdgeSelect]
  );

  // Keyboard Backspace/Delete support (smart delete with auto-heal, ignoring active inputs)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (selectedNodeId) {
        e.preventDefault();
        handleDeleteNode(selectedNodeId);
      } else if (selectedEdgeId) {
        e.preventDefault();
        handleDeleteEdge(selectedEdgeId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, selectedEdgeId, handleDeleteNode, handleDeleteEdge]);

  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target || params.source === params.target) return;
      const currentNodes = getNodes();
      const currentEdges = getEdges();
      const alreadyExists = currentEdges.some(
        (e) => e.source === params.source && e.target === params.target
      );
      if (alreadyExists) return;
      const nextEdges = addEdge(
        {
          ...params,
          type: 'workflowEdge',
          animated: true,
          className: 'stroke-zinc-400 dark:stroke-zinc-600',
        },
        currentEdges
      );
      const laidOut = layoutWorkflowGraph(currentNodes, nextEdges);
      setNodes(laidOut.nodes as any);
      setEdges(laidOut.edges as any);
    },
    [getNodes, getEdges, setNodes, setEdges]
  );

  const selectNewNode = useCallback(
    (nodeId: string) => {
      onNodeSelect(nodeId);
      onEdgeSelect(null);
      setRightSidebarTab('inspector');
      setShowDebugger(true);
    },
    [onNodeSelect, onEdgeSelect, setRightSidebarTab, setShowDebugger]
  );

  const handleStepPickerSelect = useCallback(
    (selection: StepPickerSelection) => {
      if (!pickerState) return;
      const currentNodes = getNodes();
      const currentEdges = getEdges();
      const newNode = createWorkflowNode(selection.type, {
        actionType: selection.actionType,
        label: selection.label,
      });

      let result: { nodes: any[]; edges: any[] };
      if (pickerState.mode === 'edge') {
        result = insertNodeOnEdge(currentNodes, currentEdges, pickerState.targetId, newNode);
      } else if (pickerState.mode === 'branch') {
        result = appendNodeAfter(currentNodes, currentEdges, pickerState.targetId, newNode, {
          asBranch: true,
        });
      } else {
        result = appendNodeAfter(currentNodes, currentEdges, pickerState.targetId, newNode, {
          asBranch: false,
        });
      }

      setNodes(result.nodes);
      setEdges(result.edges);
      setPickerState(null);
      selectNewNode(newNode.id);
    },
    [pickerState, getNodes, getEdges, setNodes, setEdges, selectNewNode]
  );

  // Clicking a node in the left library inserts it cleanly into the flow (no stacking at 100,100)
  const addNodeFromLibrary = useCallback(
    (type: WorkflowNodeType) => {
      const currentNodes = getNodes();
      const currentEdges = getEdges();
      const newNode = createWorkflowNode(type);

      // Pick anchor: selected non-END node -> or last non-END node -> or START
      const selectedNode = currentNodes.find((n) => n.id === selectedNodeId);
      const anchorNode =
        (selectedNode && (selectedNode.data as any)?.type !== 'END' && selectedNode.type !== 'workflowZone'
          ? selectedNode
          : null) ||
        [...currentNodes]
          .reverse()
          .find((n) => n.type !== 'workflowZone' && (n.data as any)?.type !== 'END') ||
        currentNodes.find((n) => (n.data as any)?.type === 'START');

      const result = anchorNode
        ? appendNodeAfter(currentNodes, currentEdges, anchorNode.id, newNode)
        : layoutWorkflowGraph([...currentNodes, newNode], currentEdges);

      setNodes(result.nodes as any);
      setEdges(result.edges as any);
      selectNewNode(newNode.id);
    },
    [getNodes, getEdges, selectedNodeId, setNodes, setEdges, selectNewNode]
  );

  const onDragStart = (event: React.DragEvent, nodeType: string) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDragOver = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const nearest = findNearestDropTarget(flowPos, getNodes(), getEdges(), undefined, 110);
      setActiveDropTarget((prev) =>
        prev?.id === nearest?.id && prev?.type === nearest?.type ? prev : nearest
      );
    },
    [screenToFlowPosition, getNodes, getEdges]
  );

  const onDragLeave = useCallback((event: React.DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
      setActiveDropTarget(null);
    }
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/reactflow') as WorkflowNodeType;
      const dropTarget = activeDropTarget;
      setActiveDropTarget(null);

      if (!type) return;

      const currentNodes = getNodes();
      const currentEdges = getEdges();
      const newNode = createWorkflowNode(type);

      let result: { nodes: any[]; edges: any[] };
      if (dropTarget?.type === 'edge') {
        result = insertNodeOnEdge(currentNodes, currentEdges, dropTarget.id, newNode);
      } else if (dropTarget?.type === 'node') {
        result = appendNodeAfter(currentNodes, currentEdges, dropTarget.id, newNode);
      } else {
        // Fallback: snap cleanly into the flow at the end (never leave an orphan floating node)
        const fallbackAnchor =
          [...currentNodes]
            .reverse()
            .find((n) => n.type !== 'workflowZone' && (n.data as any)?.type !== 'END') ||
          currentNodes.find((n) => (n.data as any)?.type === 'START');
        result = fallbackAnchor
          ? appendNodeAfter(currentNodes, currentEdges, fallbackAnchor.id, newNode)
          : layoutWorkflowGraph([...currentNodes, newNode], currentEdges);
      }

      setNodes(result.nodes);
      setEdges(result.edges);
      selectNewNode(newNode.id);
    },
    [activeDropTarget, getNodes, getEdges, setNodes, setEdges, selectNewNode]
  );

  const onNodeDrag = useCallback(
    (_: any, node: any) => {
      if (node.type === 'workflowZone' || node.data?.type === 'START') return;
      const center = {
        x: node.position.x + NODE_WIDTH / 2,
        y: node.position.y + NODE_HEIGHT / 2,
      };
      const nearest = findNearestDropTarget(center, getNodes(), getEdges(), node.id, 100);
      setActiveDropTarget((prev) =>
        prev?.id === nearest?.id && prev?.type === nearest?.type ? prev : nearest
      );
    },
    [getNodes, getEdges]
  );

  const onNodeDragStop = useCallback(
    (_: any, node: any) => {
      const dropTarget = activeDropTarget;
      setActiveDropTarget(null);
      if (node.type === 'workflowZone') return;

      const currentNodes = getNodes();
      const currentEdges = getEdges();

      let result: { nodes: any[]; edges: any[] };
      if (dropTarget?.type === 'edge') {
        result = moveNodeToEdge(currentNodes, currentEdges, node.id, dropTarget.id);
      } else if (dropTarget?.type === 'node') {
        result = moveNodeAfter(currentNodes, currentEdges, node.id, dropTarget.id);
      } else {
        // Snap right back to its structured slot
        result = layoutWorkflowGraph(currentNodes, currentEdges);
      }

      setNodes(result.nodes);
      setEdges(result.edges);
    },
    [activeDropTarget, getNodes, getEdges, setNodes, setEdges]
  );

  const handleOpenInsertPicker = useCallback((edgeId: string, x: number, y: number) => {
    setPickerState({ mode: 'edge', targetId: edgeId, position: { x, y } });
  }, []);

  const handleOpenAppendPicker = useCallback((nodeId: string, x: number, y: number) => {
    setPickerState({ mode: 'append', targetId: nodeId, position: { x, y } });
  }, []);

  const handleOpenBranchPicker = useCallback((nodeId: string, x: number, y: number) => {
    setPickerState({ mode: 'branch', targetId: nodeId, position: { x, y } });
  }, []);

  const handleSelectEdge = useCallback(
    (edgeId: string) => {
      onEdgeSelect(edgeId);
      onNodeSelect(null);
      setRightSidebarTab('inspector');
      setShowDebugger(true);
    },
    [onEdgeSelect, onNodeSelect, setRightSidebarTab, setShowDebugger]
  );

  // Decorate nodes/edges for rendering without polluting persisted state
  const displayNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        draggable: (n.data as any)?.type !== 'START' && n.type !== 'workflowZone',
        data: {
          ...n.data,
          isDropTarget: activeDropTarget?.type === 'node' && activeDropTarget.id === n.id,
          onDelete: handleDeleteNode,
          onOpenAppendPicker: handleOpenAppendPicker,
          onOpenBranchPicker: handleOpenBranchPicker,
        },
      })),
    [nodes, activeDropTarget, handleDeleteNode, handleOpenAppendPicker, handleOpenBranchPicker]
  );

  const displayEdges = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        selected: e.id === selectedEdgeId,
        data: {
          ...((e.data as Record<string, any>) || {}),
          isDropTarget: activeDropTarget?.type === 'edge' && activeDropTarget.id === e.id,
          onOpenInsertPicker: handleOpenInsertPicker,
          onSelectEdge: handleSelectEdge,
        },
      })),
    [edges, selectedEdgeId, activeDropTarget, handleOpenInsertPicker, handleSelectEdge]
  );

  // Track the last hydrated/synced graph serialization so initial normalization & auto-layout
  // never falsely trigger parent onChange / dirty state.
  const lastSyncedGraphJsonRef = React.useRef<string | null>(null);
  const isHydratingGraphRef = React.useRef<boolean>(true);

  // Sync changes back to parent
  React.useEffect(() => {
    const updatedWorkflow: Workflow = {
      id: workflow?.id || `wf-${Date.now()}`,
      name: workflow?.name || 'New Workflow',
      nodes: nodes.map(n => ({
        id: n.id,
        name: n.data.label as string,
        type: n.data.type as WorkflowNodeType,
        position: n.position,
        isStage: n.data.isStage,
        stageDescription: n.data.stageDescription,
        stageOrder: n.data.stageOrder,
        substeps: n.data.substeps || [],
        config: {
          ...(n.data.config || {}),
          actionType: n.data.actionType,
          color: n.data.color
        }
      })),
      edges: edges.map(e => {
        const edgeLabel = typeof e.label === 'string' ? e.label : (e.label as any)?.props?.children || '';
        const edgeData = (e as any).data || {};
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: edgeLabel,
          condition: edgeLabel,
          isPrimary: edgeData.isPrimary,
          actionButtonLabel: edgeData.actionButtonLabel,
          buttonVariant: edgeData.buttonVariant,
          requiredFieldIds: edgeData.requiredFieldIds
        };
      })
    };

    const currentSerialized = JSON.stringify(updatedWorkflow);
    if (isHydratingGraphRef.current || lastSyncedGraphJsonRef.current === null) {
      lastSyncedGraphJsonRef.current = currentSerialized;
      isHydratingGraphRef.current = false;
      return;
    }

    if (currentSerialized !== lastSyncedGraphJsonRef.current) {
      lastSyncedGraphJsonRef.current = currentSerialized;
      onChange(updatedWorkflow);
    }
  }, [nodes, edges, onChange, workflow?.id, workflow?.name]);

  // Re-initialize and auto-layout when switching workflows
  React.useEffect(() => {
    if (workflow) {
      isHydratingGraphRef.current = true;
      lastSyncedGraphJsonRef.current = null;
      const laidOut = buildGraphFromWorkflow(workflow);
      setNodes(laidOut.nodes as any);
      setEdges(laidOut.edges as any);
    }
  }, [workflow?.id]);

  return (
    <div className="h-full w-full bg-transparent flex flex-col relative overflow-hidden">

      {/* 3-Column Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Compact Resizable & Collapsible Node Library */}
        <motion.div
          initial={false}
          animate={{
            width: leftPanelCollapsed ? 0 : leftPanelWidth,
            opacity: leftPanelCollapsed ? 0 : 1,
          }}
          transition={resizingPanel === 'left' ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          className={cn(
            "relative shrink-0 bg-white dark:bg-zinc-900 flex flex-col overflow-hidden",
            !leftPanelCollapsed && "border-r border-zinc-200 dark:border-zinc-800"
          )}
        >
          {!leftPanelCollapsed && (
            <div
              onMouseDown={(e) => startPanelResize('left', e)}
              className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
              title="Drag to resize node library"
            />
          )}
          <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 shrink-0">
            <div className="relative flex-1 min-w-0">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input 
                type="text" 
                placeholder="Search nodes..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 bg-zinc-100/80 dark:bg-zinc-800/80 border border-transparent rounded-lg pl-8 pr-8 text-xs text-zinc-900 dark:text-white focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 transition-colors placeholder-zinc-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <CloseIcon size={13} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLeftPanelCollapsed(true)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
              title="Collapse node library"
            >
              <ChevronLeft size={14} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
            <div className="px-1.5 pt-0.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">Nodes</span>
              <span className="text-[10px] text-zinc-400">Drag or click</span>
            </div>
            
            <div className="space-y-1">
            {PALETTE_NODE_ITEMS.filter(item => 
              item.label.toLowerCase().includes(searchQuery.toLowerCase()) || 
              item.desc.toLowerCase().includes(searchQuery.toLowerCase())
            ).map((item) => (
              <button
                key={item.type}
                draggable
                onDragStart={(event) => onDragStart(event, item.type)}
                onClick={() => addNodeFromLibrary(item.type)}
                className="w-full group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 cursor-pointer"
              >
                <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors", `bg-${item.color}-500/10 text-${item.color}-500 group-hover:bg-${item.color}-500 group-hover:text-white`)}>
                  <item.icon size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-900 dark:text-white truncate">{item.label}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{item.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Action Selection Modal */}
      <AuroraModal
        isOpen={Boolean(showActionModal)}
        onClose={() => setShowActionModal(false)}
        className="max-w-4xl max-h-[84vh]"
      >
        <AuroraModalHeader
          title="Automation Library"
          subtitle="Choose an action to execute when this workflow step is reached."
          icon={<Zap size={18} />}
          tone="indigo"
          onClose={() => setShowActionModal(false)}
        />

        {/* Search & Category Filter Bar */}
        <div className="px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-3 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input 
              type="text"
              autoFocus
              placeholder="Search actions (e.g. Create record, Email, Slack, Approval, AI...)"
              value={actionSearchQuery}
              onChange={(e) => setActionSearchQuery(e.target.value)}
              className="w-full h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-9 pr-8 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            />
            {actionSearchQuery && (
              <button
                type="button"
                onClick={() => setActionSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                title="Clear search"
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ACTION_CATEGORIES.map((cat) => {
              const active = actionCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActionCategory(cat)}
                  className={cn(
                    'px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer border',
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Grid */}
        <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar">
                {(() => {
                  const q = actionSearchQuery.trim().toLowerCase();
                  const filteredActions = ACTION_LIBRARY.filter((action) => {
                    const matchesCategory = actionCategory === 'All' || action.category === actionCategory;
                    const matchesSearch =
                      !q ||
                      action.label.toLowerCase().includes(q) ||
                      action.desc.toLowerCase().includes(q) ||
                      action.category.toLowerCase().includes(q);
                    return matchesCategory && matchesSearch;
                  });
                  const rawActionType = nodes.find(n => n.id === selectedNodeId)?.data.actionType;
                  const currentActionType = rawActionType ? normalizeActionType(rawActionType) : undefined;

                  if (filteredActions.length === 0) {
                    return (
                      <div className="py-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                        <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">No matching actions found</p>
                        <p className="text-[11px] text-zinc-400 mt-1">Try a different search term or clear the category filter.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredActions.map((action) => {
                        const isSelected = currentActionType === action.id;
                        const badgeClasses = ACTION_COLOR_CLASSES[action.color] || ACTION_COLOR_CLASSES.indigo;
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onClick={() => {
                              setNodes(nds => nds.map(node => 
                                node.id === selectedNodeId 
                                  ? {
                                      ...node,
                                      data: {
                                        ...node.data,
                                        actionType: action.id,
                                        config:
                                          normalizeActionType(node.data.actionType || '') === action.id
                                            ? node.data.config
                                            : getActionDefaultConfig(action.id),
                                      },
                                    }
                                  : node
                              ));
                              setShowActionModal(false);
                            }}
                            className={cn(
                              "group flex flex-col gap-2.5 p-4 rounded-xl border text-left transition-all cursor-pointer",
                              isSelected
                                ? "bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400 dark:border-indigo-500/60 ring-1 ring-indigo-500/30"
                                : "bg-white dark:bg-zinc-900/60 border-zinc-200/90 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-zinc-50/60 dark:hover:bg-zinc-900"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", badgeClasses)}>
                                <action.icon size={16} />
                              </div>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-medium">
                                  <CheckCircle2 size={10} />
                                  Active
                                </span>
                              ) : (
                                <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
                                  {action.category}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {action.label}
                              </h3>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed line-clamp-2">
                                {action.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

        <AuroraModalFooter
          left={
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {ACTION_LIBRARY.length} actions available
            </p>
          }
        >
          <button
            type="button"
            onClick={() => setShowActionModal(false)}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            Done
          </button>
        </AuroraModalFooter>
      </AuroraModal>


        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Center Top Bar (aligned with h-11 sidebars) */}
          <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {leftPanelCollapsed && (
                <button
                  type="button"
                  onClick={() => setLeftPanelCollapsed(false)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors shrink-0 cursor-pointer"
                  title="Expand node library"
                >
                  <ChevronRight size={13} />
                  <span>Nodes</span>
                </button>
              )}
              <div className="flex items-center gap-2 min-w-0">
                <WorkflowIcon size={14} className="text-indigo-500 shrink-0" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {workflow?.name || 'Workflow'}
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                  {nodes.length} {nodes.length === 1 ? 'node' : 'nodes'} · {edges.length} {edges.length === 1 ? 'edge' : 'edges'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(onUndo || onRedo) && (
                <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={onUndo}
                    disabled={!canUndo}
                    className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    title="Undo (Ctrl+Z)"
                  >
                    <Undo2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={onRedo}
                    disabled={!canRedo}
                    className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                    title="Redo (Ctrl+Y)"
                  >
                    <Redo2 size={14} />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => centerAtTop()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                title="Re-center workflow at 100% scale"
              >
                <Crosshair size={13} className="text-indigo-500" />
                <span>Re-center</span>
              </button>

              {!showDebugger && (
                <button
                  type="button"
                  onClick={() => setShowDebugger(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 transition-colors cursor-pointer"
                  title="Expand properties & test panel"
                >
                  <ChevronLeft size={13} />
                  <span>Properties</span>
                </button>
              )}
            </div>
          </div>

          <div
            ref={canvasWrapperRef}
            className={cn(
              "flex-1 relative bg-zinc-100/70 dark:bg-zinc-950 aurora-snap-flow",
              showGridlines !== false &&
                "bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px]"
            )}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
          >
            <style>{`
              .aurora-snap-flow .react-flow__node:not(.dragging) {
                transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
              }
            `}</style>
            <ReactFlow
              nodes={displayNodes}
              edges={displayEdges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeDrag={onNodeDrag}
              onNodeDragStop={onNodeDragStop}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              panOnScroll
              panOnScrollMode={PanOnScrollMode.Free}
              zoomOnScroll={false}
              zoomOnPinch
              zoomOnDoubleClick={false}
              minZoom={0.35}
              maxZoom={1.5}
              deleteKeyCode={null}
              onSelectionChange={({ nodes: selNodes, edges: selEdges }) => {
                if (selNodes.length > 0) {
                  onNodeSelect(selNodes[0].id);
                  onEdgeSelect(null);
                  setRightSidebarTab('inspector');
                  setShowDebugger(true);
                } else if (selEdges.length > 0) {
                  onEdgeSelect(selEdges[0].id);
                  onNodeSelect(null);
                  setRightSidebarTab('inspector');
                  setShowDebugger(true);
                }
              }}
              onPaneClick={() => {
                onNodeSelect(null);
                onEdgeSelect(null);
                setPickerState(null);
              }}
            >
              {showMiniMap && (
                <MiniMap
                  className="!bg-white/95 dark:!bg-zinc-900 !border !border-zinc-200 dark:!border-zinc-800 !rounded-xl !shadow-sm overflow-hidden"
                  nodeStrokeColor={() => 'transparent'}
                  nodeColor={(n: any) => {
                    if (n.data?.type === 'STATUS') return '#4f46e5';
                    if (n.data?.type === 'DECISION') return '#f59e0b';
                    if (n.data?.type === 'ACTION') return '#10b981';
                    if (n.data?.type === 'END') return '#f43f5e';
                    return '#a1a1aa';
                  }}
                  maskColor="rgba(113, 113, 122, 0.12)"
                />
              )}
            </ReactFlow>

            {/* Compact Floating Bottom-Center Zoom & View Pill */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1.5 py-1 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 rounded-full shadow-md">
              <button
                type="button"
                onClick={() => zoomOut({ duration: 180 })}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                onClick={() => centerAtTop()}
                className="px-2 py-1 rounded-full text-[11px] font-semibold tabular-nums text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer min-w-[44px]"
                title="Reset to 100% scale"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomIn({ duration: 180 })}
                className="p-1.5 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn size={13} />
              </button>
              <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
              <button
                type="button"
                onClick={() => fitView({ padding: 0.25, maxZoom: 1, duration: 240 })}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Fit entire workflow in view"
              >
                <Maximize2 size={12} />
                <span>Fit</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMiniMap((v) => !v)}
                className={cn(
                  'p-1.5 rounded-full transition-colors cursor-pointer',
                  showMiniMap
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
                )}
                title="Toggle overview minimap"
              >
                <MapIcon size={13} />
              </button>
            </div>

            {/* Inline Step Picker Popover */}
            {pickerState && (
              <StepPickerPopover
                title={
                  pickerState.mode === 'branch'
                    ? 'Add parallel branch'
                    : pickerState.mode === 'append'
                      ? 'Add next step'
                      : 'Insert step'
                }
                position={pickerState.position}
                onSelect={handleStepPickerSelect}
                onClose={() => setPickerState(null)}
              />
            )}
          </div>
        </div>

        {/* Right Sidebar: Resizable & Collapsible Properties / Test & Runs */}
        <AnimatePresence initial={false}>
          {showDebugger && workflow && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: rightPanelWidth, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={resizingPanel === 'right' ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
              className="relative shrink-0 h-full z-20 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col overflow-hidden"
            >
              <div
                onMouseDown={(e) => startPanelResize('right', e)}
                className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-indigo-500/40 active:bg-indigo-500/60 transition-colors z-30"
                title="Drag to resize properties panel"
              />
              {/* Tab Switcher */}
              <div className="h-11 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 px-2 bg-zinc-50/50 dark:bg-transparent shrink-0">
                <div className="flex-1 grid grid-cols-2 gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                  {[
                    { id: 'inspector', label: 'Properties', icon: Settings2 },
                    { id: 'debugger', label: 'Test & Runs', icon: Play },
                  ].map((tab) => (
                    <button 
                      key={tab.id}
                      onClick={() => setRightSidebarTab(tab.id as any)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 py-1 rounded-md text-xs font-medium transition-colors",
                        rightSidebarTab === tab.id 
                          ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs" 
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                      )}
                    >
                      <tab.icon size={13} className={rightSidebarTab === tab.id ? "text-indigo-600 dark:text-indigo-400" : ""} />
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDebugger(false)}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                  title="Collapse properties panel"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {rightSidebarTab === 'inspector' ? (
                  <div className="p-3.5 space-y-4">
                    {!selectedNodeId && !selectedEdgeId ? (
                      <div className="py-20 text-center space-y-4">
                        <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-900 rounded-full flex items-center justify-center mx-auto">
                          <Settings2 size={24} className="text-zinc-400" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-zinc-900 dark:text-white">Nothing Selected</p>
                          <p className="text-[10px] text-zinc-500">Select a node or connection on the canvas to configure properties.</p>
                        </div>
                      </div>
                    ) : selectedNodeId ? (
                      <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                        {nodes.find(n => n.id === selectedNodeId)?.type === 'workflowZone' ? (
                          /* Zone Specific Configuration */
                          <div className="space-y-6">
                            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1">Zone Configuration</h4>
                            <div className="p-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl space-y-4">
                              <div className="space-y-2">
                                <label className="text-xs font-medium text-zinc-400 ml-1">Zone Name</label>
                                <input 
                                  type="text"
                                  value={nodes.find(n => n.id === selectedNodeId)?.data.label || ''}
                                  onChange={(e) => {
                                    const newLabel = e.target.value;
                                    setNodes((nds) => nds.map((node) => {
                                      if (node.id === selectedNodeId) {
                                        return { ...node, data: { ...node.data, label: newLabel } };
                                      }
                                      return node;
                                    }));
                                  }}
                                  className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                  placeholder="e.g. Finance Team"
                                />
                              </div>

                              <div className="space-y-3">
                                <label className="text-xs font-medium text-zinc-400 ml-1">Theme Color</label>
                                <div className="grid grid-cols-6 gap-2">
                                  {['indigo', 'emerald', 'amber', 'rose', 'violet', 'zinc'].map((color) => (
                                    <button
                                      key={color}
                                      onClick={() => {
                                        setNodes((nds) => nds.map((node) => {
                                          if (node.id === selectedNodeId) {
                                            return { ...node, data: { ...node.data, color } };
                                          }
                                          return node;
                                        }));
                                      }}
                                      className={cn(
                                        "h-8 rounded-lg transition-all border-2",
                                        color === 'indigo' && "bg-indigo-500 border-indigo-400",
                                        color === 'emerald' && "bg-emerald-500 border-emerald-400",
                                        color === 'amber' && "bg-amber-500 border-amber-400",
                                        color === 'rose' && "bg-rose-500 border-rose-400",
                                        color === 'violet' && "bg-violet-500 border-violet-400",
                                        color === 'zinc' && "bg-zinc-500 border-zinc-400",
                                        nodes.find(n => n.id === selectedNodeId)?.data.color === color ? "ring-4 ring-indigo-500/20 scale-110" : "opacity-40 hover:opacity-100"
                                      )}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Standard Node Configuration */
                          <div className="space-y-4">
                            <div className="space-y-3">
                              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Node configuration</h4>
                          
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Name</label>
                            <input 
                              type="text"
                              value={nodes.find(n => n.id === selectedNodeId)?.data.label as string}
                              onChange={(e) => {
                                setNodes(nds => nds.map(node => 
                                  node.id === selectedNodeId 
                                    ? { ...node, data: { ...node.data, label: e.target.value } }
                                    : node
                                ));
                              }}
                              className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:border-indigo-500 transition-colors"
                            />
                          </div>

                          {/* Stage Progression Ribbon Settings */}
                          {(nodes.find(n => n.id === selectedNodeId)?.data.type === 'STATUS' || nodes.find(n => n.id === selectedNodeId)?.data.type === 'START') && (
                            <div className="p-3 bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-medium text-zinc-900 dark:text-white">Show in stage ribbon</p>
                                  <p className="text-[11px] text-zinc-500">Display as an official stage in the ribbon</p>
                                </div>
                                <input 
                                  type="checkbox"
                                  checked={nodes.find(n => n.id === selectedNodeId)?.data.isStage !== false}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setNodes(nds => nds.map(node => 
                                      node.id === selectedNodeId 
                                        ? { ...node, data: { ...node.data, isStage: checked } }
                                        : node
                                    ));
                                  }}
                                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 cursor-pointer shrink-0"
                                />
                              </div>

                              <div className="space-y-1 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                                <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Guidance tooltip</label>
                                <input 
                                  type="text"
                                  value={nodes.find(n => n.id === selectedNodeId)?.data.stageDescription || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setNodes(nds => nds.map(node => 
                                      node.id === selectedNodeId 
                                        ? { ...node, data: { ...node.data, stageDescription: val } }
                                        : node
                                    ));
                                  }}
                                  placeholder="e.g. Awaiting client review and signature"
                                  className="w-full h-8 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                />
                              </div>
                            </div>
                          )}

                          {/* Stage Subtasks Checklist Section */}
                          {(nodes.find(n => n.id === selectedNodeId)?.data.type === 'STATUS' || nodes.find(n => n.id === selectedNodeId)?.data.type === 'START') && (
                            <div className="p-3 bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <CheckSquare size={13} className="text-indigo-500" />
                                  <label className="text-xs font-medium text-zinc-900 dark:text-white">
                                    Stage subtasks
                                  </label>
                                </div>
                                <span className="text-[11px] text-zinc-400">
                                  {((nodes.find(n => n.id === selectedNodeId)?.data.substeps as WorkflowSubstep[]) || []).length} items
                                </span>
                              </div>
                              <p className="text-[10px] text-zinc-500 leading-relaxed">
                                Define discrete checklist tasks required within this stage before advancing.
                              </p>

                              {/* Existing Substeps List */}
                              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
                                {((nodes.find(n => n.id === selectedNodeId)?.data.substeps as WorkflowSubstep[]) || []).map((step, idx, arr) => (
                                  <div
                                    key={step.id}
                                    className="p-2.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2 shadow-2xs group"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="text-[10px] font-bold text-zinc-400 w-4 text-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <input
                                        type="text"
                                        value={step.label}
                                        onChange={(e) => handleUpdateSubstep(selectedNodeId!, step.id, { label: e.target.value })}
                                        placeholder="Subtask title..."
                                        className="flex-1 bg-transparent text-xs font-medium text-zinc-900 dark:text-white border-b border-transparent focus:border-indigo-500 focus:outline-none"
                                      />
                                      <div className="flex items-center gap-1 shrink-0">
                                        {idx > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => handleReorderSubstep(selectedNodeId!, idx, 'up')}
                                            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 rounded cursor-pointer"
                                            title="Move up"
                                          >
                                            <ChevronUp size={11} />
                                          </button>
                                        )}
                                        {idx < arr.length - 1 && (
                                          <button
                                            type="button"
                                            onClick={() => handleReorderSubstep(selectedNodeId!, idx, 'down')}
                                            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 rounded cursor-pointer"
                                            title="Move down"
                                          >
                                            <ChevronDown size={11} />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSubstep(selectedNodeId!, step.id)}
                                          className="text-zinc-400 hover:text-rose-500 p-0.5 rounded cursor-pointer transition-colors"
                                          title="Delete subtask"
                                        >
                                          <Trash2 size={11} />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-900 text-[10px]">
                                      <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={step.required !== false}
                                          onChange={(e) => handleUpdateSubstep(selectedNodeId!, step.id, { required: e.target.checked })}
                                          className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                                        />
                                        <span className={step.required !== false ? "font-bold text-rose-500 dark:text-rose-400" : ""}>
                                          Required to advance
                                        </span>
                                      </label>

                                      <label className="flex items-center gap-1.5 text-zinc-500 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={step.allowOverride !== false}
                                          onChange={(e) => handleUpdateSubstep(selectedNodeId!, step.id, { allowOverride: e.target.checked })}
                                          className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                                        />
                                        <span>Allow bypass</span>
                                      </label>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* Add New Subtask Input */}
                              <div className="pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50 space-y-2">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={newSubstepText}
                                    onChange={(e) => setNewSubstepText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddSubstep(selectedNodeId!);
                                      }
                                    }}
                                    placeholder="+ Add subtask checklist item..."
                                    className="flex-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
                                  />
                                  <button
                                    type="button"
                                    disabled={!newSubstepText.trim()}
                                    onClick={() => handleAddSubstep(selectedNodeId!)}
                                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                                  >
                                    <Plus size={12} />
                                    <span>Add</span>
                                  </button>
                                </div>

                                <div className="flex items-center gap-2 px-1">
                                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isNewSubstepRequired}
                                      onChange={(e) => setIsNewSubstepRequired(e.target.checked)}
                                      className="w-3 h-3 rounded text-indigo-600 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                                    />
                                    <span>Make required by default</span>
                                  </label>
                                </div>
                              </div>
                            </div>
                          )}

                        </div>

                        {/* Node Specific Config (only shown for ACTION nodes) */}
                        {nodes.find(n => n.id === selectedNodeId)?.data.type === 'ACTION' && (
                        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
                           <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Action configuration</h4>
                           <div className="space-y-3">
                               <div className="space-y-1.5">
                                 <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Action type</label>
                                 <button 
                                   onClick={() => setShowActionModal(true)}
                                   className="w-full flex items-center justify-between bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2.5 text-xs transition-colors hover:border-indigo-500 group"
                                 >
                                   <div className="flex items-center gap-2.5">
                                     <div className="p-1.5 bg-indigo-500/10 text-indigo-500 rounded-md group-hover:bg-indigo-500 group-hover:text-white transition-colors">
                                       {(() => {
                                         const currentAction = resolveActionDefinition(nodes.find(n => n.id === selectedNodeId)?.data.actionType);
                                         const Icon = currentAction?.icon || Zap;
                                         return <Icon size={14} />;
                                       })()}
                                     </div>
                                     <div className="text-left">
                                       <p className="text-xs font-medium text-zinc-900 dark:text-white">
                                         {resolveActionDefinition(nodes.find(n => n.id === selectedNodeId)?.data.actionType)?.label || 'Select an Action'}
                                       </p>
                                       <p className="text-[10px] text-zinc-500">Click to change</p>
                                     </div>
                                   </div>
                                   <ChevronRight size={13} className="text-zinc-400" />
                                 </button>
                               </div>

                               {nodes.find(n => n.id === selectedNodeId)?.data.actionType ? (
                                 <div className="p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5">
                                   <ActionConfigPanel
                                     nodeId={selectedNodeId!}
                                     actionType={nodes.find(n => n.id === selectedNodeId)?.data.actionType!}
                                     config={nodes.find(n => n.id === selectedNodeId)?.data.config || {}}
                                     updateNodeConfig={updateNodeConfig}
                                     automations={automations}
                                     flatFields={flatFields}
                                   />
                                 </div>
                               ) : (
                                 <div className="p-6 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col items-center justify-center text-center">
                                    <Zap size={20} className="text-zinc-300 dark:text-zinc-700 mb-2" />
                                    <p className="text-[11px] text-zinc-400">Select an action type above</p>
                                 </div>
                               )}
                             </div>
                        </div>
                        )}

                        {/* Wait / SLA Configuration (only shown for DELAY nodes) */}
                        {nodes.find(n => n.id === selectedNodeId)?.data.type === 'DELAY' && (() => {
                          const delayNode = nodes.find(n => n.id === selectedNodeId);
                          const delayConfig = (delayNode?.data.config || {}) as Record<string, any>;
                          const waitMode = delayConfig.waitMode || 'duration';
                          const duration = delayConfig.duration ?? 24;
                          const unit = delayConfig.unit || 'hours';

                          return (
                            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">Wait / SLA configuration</h4>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                                  <Clock size={10} />
                                  {waitMode === 'field'
                                    ? (delayConfig.targetDateField ? `Until ${delayConfig.targetDateField}` : 'Until date')
                                    : `${duration} ${unit}`}
                                </span>
                              </div>

                              <div className="p-3 bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Wait mode</label>
                                  <div className="grid grid-cols-2 gap-1.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                                    {[
                                      { id: 'duration', label: 'Fixed duration' },
                                      { id: 'field', label: 'Until date field' },
                                    ].map((mode) => (
                                      <button
                                        key={mode.id}
                                        type="button"
                                        onClick={() => updateNodeConfig(selectedNodeId!, { waitMode: mode.id })}
                                        className={cn(
                                          'py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer',
                                          waitMode === mode.id
                                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                        )}
                                      >
                                        {mode.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {waitMode === 'duration' ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Duration</label>
                                      <input
                                        type="number"
                                        min={1}
                                        value={duration}
                                        onChange={(e) =>
                                          updateNodeConfig(selectedNodeId!, {
                                            duration: Math.max(1, Number(e.target.value) || 1),
                                          })
                                        }
                                        className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Unit</label>
                                      <select
                                        value={unit}
                                        onChange={(e) => updateNodeConfig(selectedNodeId!, { unit: e.target.value })}
                                        className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                      >
                                        <option value="minutes">Minutes</option>
                                        <option value="hours">Hours</option>
                                        <option value="days">Days</option>
                                        <option value="weeks">Weeks</option>
                                      </select>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Target date field</label>
                                    <select
                                      value={delayConfig.targetDateField || ''}
                                      onChange={(e) => updateNodeConfig(selectedNodeId!, { targetDateField: e.target.value })}
                                      className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                    >
                                      <option value="">-- Select date field --</option>
                                      {flatFields.map((f) => (
                                        <option key={f.id} value={f.name || f.id}>
                                          {f.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                <label className="flex items-center justify-between pt-2 border-t border-zinc-200/60 dark:border-zinc-800 cursor-pointer">
                                  <div>
                                    <p className="text-xs font-medium text-zinc-900 dark:text-white">Business hours only</p>
                                    <p className="text-[10px] text-zinc-500">Pause timer outside Mon–Fri working hours</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(delayConfig.businessHoursOnly)}
                                    onChange={(e) => updateNodeConfig(selectedNodeId!, { businessHoursOnly: e.target.checked })}
                                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 cursor-pointer shrink-0"
                                  />
                                </label>

                                <label className="flex items-center justify-between pt-2 border-t border-zinc-200/60 dark:border-zinc-800 cursor-pointer">
                                  <div>
                                    <p className="text-xs font-medium text-zinc-900 dark:text-white">Enforce as SLA deadline</p>
                                    <p className="text-[10px] text-zinc-500">Track breach status and trigger escalation</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(delayConfig.isSla)}
                                    onChange={(e) => updateNodeConfig(selectedNodeId!, { isSla: e.target.checked })}
                                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 cursor-pointer shrink-0"
                                  />
                                </label>

                                {delayConfig.isSla && (
                                  <div className="space-y-2 pt-2 border-t border-zinc-200/60 dark:border-zinc-800">
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">On SLA breach</label>
                                      <select
                                        value={delayConfig.breachAction || 'notify'}
                                        onChange={(e) => updateNodeConfig(selectedNodeId!, { breachAction: e.target.value })}
                                        className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                      >
                                        <option value="notify">Send breach notification</option>
                                        <option value="escalate">Escalate & continue workflow</option>
                                        <option value="none">Mark breached only</option>
                                      </select>
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">Escalation channel / recipient</label>
                                      <input
                                        type="text"
                                        placeholder="e.g. #sla-alerts or manager@company.com"
                                        value={delayConfig.slaTarget || ''}
                                        onChange={(e) => updateNodeConfig(selectedNodeId!, { slaTarget: e.target.value })}
                                        className="w-full h-8 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                          </div>
                        )}
                      </div>
                    ) : selectedEdgeId ? (
                      /* Edge Inspector */
                      <div className="space-y-6">
                        <div className="space-y-6">
                          <div className="flex items-center justify-between px-1">
                            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Connection Path</h4>
                            <button
                              type="button"
                              onClick={() => selectedEdgeId && handleDeleteEdge(selectedEdgeId)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Remove this connection"
                            >
                              <Trash2 size={11} />
                              <span>Remove</span>
                            </button>
                          </div>
                          
                          {/* From/To Nodes Display */}
                          <div className="flex items-center gap-3 px-1">
                            <div className="flex-1 p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                              <p className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest mb-1">From Step</p>
                              <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                {nodes.find(n => n.id === edges.find(e => e.id === selectedEdgeId)?.source)?.data.label as string || 'Unknown'}
                              </p>
                            </div>
                            <ChevronRight size={16} className="text-zinc-300" />
                            <div className="flex-1 p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                              <p className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest mb-1">To Step</p>
                              <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                {nodes.find(n => n.id === edges.find(e => e.id === selectedEdgeId)?.target)?.data.label as string || 'Unknown'}
                              </p>
                            </div>
                          </div>

                          <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
                            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1">Action Button & Next Step</h4>

                            {/* Button Label */}
                            <div className="space-y-1.5">
                              <label className="text-xs font-medium text-zinc-400 px-1">Action Button Label</label>
                              <input 
                                type="text"
                                value={((edges.find(e => e.id === selectedEdgeId) as any)?.data?.actionButtonLabel) || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEdges(eds => eds.map(edge => 
                                    edge.id === selectedEdgeId 
                                      ? { ...edge, data: { ...((edge as any).data || {}), actionButtonLabel: val } }
                                      : edge
                                  ));
                                }}
                                placeholder="e.g. Submit for Approval, Mark Delivered"
                                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-all"
                              />
                              <p className="text-[10px] text-zinc-500 italic px-1">
                                Text displayed on the primary action button for this step.
                              </p>
                            </div>

                            {/* Mark as Primary Action */}
                            <div className="p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-center justify-between">
                              <div>
                                <p className="text-xs font-bold text-zinc-900 dark:text-white">Primary Action</p>
                                <p className="text-[10px] text-zinc-500">Highlight this path as the default next step.</p>
                              </div>
                              <input 
                                type="checkbox"
                                checked={Boolean(((edges.find(e => e.id === selectedEdgeId) as any)?.data?.isPrimary))}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setEdges(eds => eds.map(edge => 
                                    edge.id === selectedEdgeId 
                                      ? { ...edge, data: { ...((edge as any).data || {}), isPrimary: checked } }
                                      : edge
                                  ));
                                }}
                                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 dark:border-zinc-700 cursor-pointer"
                              />
                            </div>

                            {/* Button Style / Variant */}
                            <div className="space-y-1.5">
                              <label className="text-xs font-medium text-zinc-400 px-1">Button Color</label>
                              <div className="grid grid-cols-4 gap-1.5">
                                {[
                                  { id: 'primary', label: 'Indigo', bg: 'bg-indigo-600' },
                                  { id: 'success', label: 'Emerald', bg: 'bg-emerald-600' },
                                  { id: 'destructive', label: 'Rose', bg: 'bg-rose-600' },
                                  { id: 'outline', label: 'Outline', bg: 'bg-zinc-400' }
                                ].map(variant => {
                                  const currentVariant = ((edges.find(e => e.id === selectedEdgeId) as any)?.data?.buttonVariant) || 'primary';
                                  const isSelected = currentVariant === variant.id;
                                  return (
                                    <button
                                      key={variant.id}
                                      type="button"
                                      onClick={() => {
                                        setEdges(eds => eds.map(edge => 
                                          edge.id === selectedEdgeId 
                                            ? { ...edge, data: { ...((edge as any).data || {}), buttonVariant: variant.id as any } }
                                            : edge
                                        ));
                                      }}
                                      className={cn(
                                        "py-1.5 px-2 rounded-lg text-[10px] font-bold transition-all border flex items-center justify-center gap-1",
                                        isSelected 
                                          ? "border-indigo-500 ring-2 ring-indigo-500/20 text-zinc-900 dark:text-white" 
                                          : "border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                      )}
                                    >
                                      <span className={cn("w-2 h-2 rounded-full", variant.bg)} />
                                      <span>{variant.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Required Transition Fields Guardrail */}
                            <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-medium text-zinc-400 px-1">Required Transition Fields</label>
                                <span className="text-[10px] text-zinc-400">
                                  {(((edges.find(e => e.id === selectedEdgeId) as any)?.data?.requiredFieldIds) || []).length} required
                                </span>
                              </div>
                              <p className="text-[10px] text-zinc-500 leading-relaxed px-1">
                                Records must have values in these fields before this transition can be executed.
                              </p>

                              {/* Selected Fields Badges */}
                              {(((edges.find(e => e.id === selectedEdgeId) as any)?.data?.requiredFieldIds) || []).length > 0 && (
                                <div className="flex flex-wrap gap-1.5 p-2 bg-zinc-50 dark:bg-zinc-950/60 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                  {(((edges.find(e => e.id === selectedEdgeId) as any)?.data?.requiredFieldIds) || []).map((fId: string) => {
                                    const fieldObj = flatFields.find(f => f.id === fId || f.name === fId);
                                    const fLabel = fieldObj?.label || fieldObj?.name || fId;
                                    return (
                                      <span
                                        key={fId}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 rounded-md text-[10px] font-medium"
                                      >
                                        <span className="truncate max-w-[120px]">{fLabel}</span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEdges(eds => eds.map(edge => {
                                              if (edge.id !== selectedEdgeId) return edge;
                                              const existingIds: string[] = (edge as any).data?.requiredFieldIds || [];
                                              return {
                                                ...edge,
                                                data: {
                                                  ...((edge as any).data || {}),
                                                  requiredFieldIds: existingIds.filter(id => id !== fId)
                                                }
                                              };
                                            }));
                                          }}
                                          className="text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-200 cursor-pointer"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Add Field Dropdown */}
                              {flatFields.length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    setEdges(eds => eds.map(edge => {
                                      if (edge.id !== selectedEdgeId) return edge;
                                      const existingIds: string[] = (edge as any).data?.requiredFieldIds || [];
                                      if (existingIds.includes(val)) return edge;
                                      return {
                                        ...edge,
                                        data: {
                                          ...((edge as any).data || {}),
                                          requiredFieldIds: [...existingIds, val]
                                        }
                                      };
                                    }));
                                  }}
                                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-700 dark:text-zinc-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
                                >
                                  <option value="">+ Add required field...</option>
                                  {flatFields
                                    .filter(f => !(((edges.find(e => e.id === selectedEdgeId) as any)?.data?.requiredFieldIds) || []).includes(f.id))
                                    .map(f => (
                                      <option key={f.id} value={f.id}>
                                        {f.label || f.name} ({f.type || 'text'})
                                      </option>
                                    ))}
                                </select>
                              )}
                            </div>
                          </div>

                          <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
                            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest px-1">Branching Logic</h4>
                            
                            <div className="space-y-2">
                              <label className="text-xs font-medium text-zinc-400 px-1">Condition Expression</label>
                              <textarea 
                                value={edges.find(e => e.id === selectedEdgeId)?.label as string || ''}
                                onChange={(e) => {
                                  setEdges(eds => eds.map(edge => 
                                    edge.id === selectedEdgeId 
                                      ? { ...edge, label: e.target.value }
                                      : edge
                                  ));
                                }}
                                placeholder="e.g. amount > 5000"
                                className="w-full h-32 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 text-xs font-mono text-indigo-500 focus:outline-none focus:border-indigo-500 transition-all resize-none"
                              />
                              <p className="text-[10px] text-zinc-500 italic px-1">
                                This logic determines if a record follows this path. Leave empty for unconditional transitions.
                              </p>
                            </div>

                            <div className="pt-2">
                              <RuleGuardPicker
                                value={((edges.find(e => e.id === selectedEdgeId) as any)?.data?.validationRulesetId) || ''}
                                onChange={(rulesetId) => {
                                  setEdges((eds) =>
                                    eds.map((edge) =>
                                      edge.id === selectedEdgeId
                                        ? {
                                            ...edge,
                                            data: {
                                              ...((edge as any).data || {}),
                                              validationRulesetId: rulesetId || undefined,
                                            },
                                          }
                                        : edge
                                    )
                                  );
                                }}
                                label="Require Rule to Pass (Stage Guard)"
                                helperText="Blocks this workflow transition if the selected Rules Studio rule fails."
                              />
                            </div>

                            <div className="p-4 bg-amber-500/5 border border-amber-500/10 rounded-2xl space-y-2">
                               <div className="flex items-center gap-2 text-amber-500">
                                 <SparklesIcon size={12} />
                                 <span className="text-[10px] font-bold uppercase tracking-widest">AI Tip</span>
                               </div>
                               <p className="text-[10px] text-zinc-500 leading-relaxed">
                                 You can use any record field here. Example: <code className="text-amber-600 font-bold">priority === 'High'</code>
                               </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <WorkflowDebugger
                    workflow={workflow}
                    fields={flatFields}
                    onHighlightPath={(passedIds, failedId) => {
                      const passedSet = new Set(passedIds);
                      setNodes((nds) =>
                        nds.map((n) => ({
                          ...n,
                          data: {
                            ...n.data,
                            testStatus:
                              failedId === n.id
                                ? 'failed'
                                : passedSet.has(n.id)
                                  ? 'passed'
                                  : undefined,
                          },
                        }))
                      );
                    }}
                    onSelectNode={(nodeId) => {
                      onNodeSelect(nodeId);
                      onEdgeSelect(null);
                      setRightSidebarTab('inspector');
                    }}
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
};

export const WorkflowGraphEditor: React.FC<GraphEditorProps> = (props) => (
  <ReactFlowProvider>
    <WorkflowGraphEditorContent {...props} />
  </ReactFlowProvider>
);


