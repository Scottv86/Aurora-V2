import React, { useState } from 'react';
import { 
  X, 
  Wrench, 
  Plus, 
  Trash2, 
  Play, 
  CheckCircle2 
} from 'lucide-react';
import { AgentToolBinding, AgentCustomToolParameter } from '../../types/agent';
import { testCustomToolEndpoint } from '../../services/agentBuilderService';
import { AuroraModal } from '../UI/AuroraModal';
import { toast } from 'sonner';

export interface AddCustomToolModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTool: (tool: AgentToolBinding) => void;
}

export const AddCustomToolModal: React.FC<AddCustomToolModalProps> = ({
  isOpen,
  onClose,
  onAddTool
}) => {
  const [toolName, setToolName] = useState('');
  const [toolDescription, setToolDescription] = useState('');
  const [toolType, setToolType] = useState<'REST_API' | 'WEBHOOK'>('REST_API');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('POST');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [headers, setHeaders] = useState<{ key: string; value: string }[]>([
    { key: 'Content-Type', value: 'application/json' }
  ]);
  const [parameters, setParameters] = useState<AgentCustomToolParameter[]>([
    { name: 'query', type: 'string', description: 'Search term or record identifier', required: true }
  ]);
  const [bodyTemplate, setBodyTemplate] = useState('{\n  "query": "{{query}}",\n  "timestamp": "{{timestamp}}"\n}');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const handleAddHeader = () => {
    setHeaders([...headers, { key: '', value: '' }]);
  };

  const handleRemoveHeader = (index: number) => {
    setHeaders(headers.filter((_, i) => i !== index));
  };

  const handleAddParameter = () => {
    setParameters([
      ...parameters,
      { name: `param_${parameters.length + 1}`, type: 'string', description: '', required: false }
    ]);
  };

  const handleRemoveParameter = (index: number) => {
    setParameters(parameters.filter((_, i) => i !== index));
  };

  const handleTestExecution = async () => {
    if (!endpointUrl.trim()) {
      toast.error('Please enter an endpoint URL to test');
      return;
    }
    setIsTesting(true);
    setTestResult(null);

    try {
      const headersMap: Record<string, string> = {};
      headers.forEach((h) => {
        if (h.key.trim()) headersMap[h.key.trim()] = h.value;
      });
      const result = await testCustomToolEndpoint({
        url: endpointUrl.trim(),
        method: httpMethod,
        headers: headersMap,
        bodyTemplate,
      });
      setTestResult(JSON.stringify(result, null, 2));
      if (result.ok) {
        toast.success(`Endpoint responded with HTTP ${result.status} (${result.latencyMs ?? 0}ms)`);
      } else {
        toast.error(result.error || `Endpoint returned HTTP ${result.status}`);
      }
    } catch (e: any) {
      setTestResult(JSON.stringify({ ok: false, error: e.message || 'Connection failed' }, null, 2));
      toast.error(e.message || 'Endpoint test failed');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!toolName.trim()) {
      toast.error('Please provide a tool name');
      return;
    }
    if (!endpointUrl.trim()) {
      toast.error('Please provide an endpoint URL');
      return;
    }

    const headersMap: Record<string, string> = {};
    headers.forEach(h => {
      if (h.key.trim()) headersMap[h.key.trim()] = h.value;
    });

    const newTool: AgentToolBinding = {
      id: `tool_custom_${Date.now()}`,
      name: toolName.trim(),
      type: toolType,
      description: toolDescription.trim() || `Custom ${toolType} skill calling ${endpointUrl}`,
      enabled: true,
      requiresApproval,
      endpoint: endpointUrl.trim(),
      method: httpMethod,
      icon: toolType === 'WEBHOOK' ? 'MessageSquare' : 'Globe',
      customConfig: {
        url: endpointUrl.trim(),
        method: httpMethod,
        headers: headersMap,
        bodyTemplate,
        parameterSchema: parameters.filter(p => p.name.trim() !== '')
      }
    };

    onAddTool(newTool);
    toast.success(`Custom tool "${newTool.name}" created!`);
    onClose();
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/20 shrink-0">
            <Wrench size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight truncate">
              Add Custom API Tool
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              Connect an external REST endpoint or webhook. For credentials, prefer workspace Connectors.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-xs">
        {/* Tool Name & Type */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Tool Name
            </label>
            <input
              type="text"
              placeholder="e.g. GitHub Issue Creator"
              value={toolName}
              onChange={(e) => setToolName(e.target.value)}
              className="w-full px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Type
            </label>
            <select
              value={toolType}
              onChange={(e) => setToolType(e.target.value as any)}
              className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="REST_API">REST API</option>
              <option value="WEBHOOK">Webhook</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Description (Helps the Agent determine when to use this tool)
          </label>
          <input
            type="text"
            placeholder="e.g. Call this tool when the user requests creating a bug ticket..."
            value={toolDescription}
            onChange={(e) => setToolDescription(e.target.value)}
            className="w-full px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* HTTP Method & Endpoint URL */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Endpoint URL &amp; Method
          </label>
          <div className="flex gap-2">
            <select
              value={httpMethod}
              onChange={(e) => setHttpMethod(e.target.value as any)}
              className="w-24 px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              type="text"
              placeholder="https://api.example.com/v1/action"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              className="flex-1 px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Custom Headers */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Headers ({headers.length})
            </label>
            <button
              type="button"
              onClick={handleAddHeader}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> Add Header
            </button>
          </div>

          {headers.map((h, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input
                type="text"
                placeholder="Header Key (e.g. Authorization)"
                value={h.key}
                onChange={(e) => {
                  const next = [...headers];
                  next[idx].key = e.target.value;
                  setHeaders(next);
                }}
                className="w-1/2 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                placeholder="Value (e.g. Bearer {{token}})"
                value={h.value}
                onChange={(e) => {
                  const next = [...headers];
                  next[idx].value = e.target.value;
                  setHeaders(next);
                }}
                className="w-1/2 px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => handleRemoveHeader(idx)}
                className="p-1.5 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        {/* Parameters Schema */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Tool Parameters Schema ({parameters.length})
            </label>
            <button
              type="button"
              onClick={handleAddParameter}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> Add Parameter
            </button>
          </div>

          {parameters.map((p, idx) => (
            <div key={idx} className="p-3 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="Parameter Name"
                  value={p.name}
                  onChange={(e) => {
                    const next = [...parameters];
                    next[idx].name = e.target.value;
                    setParameters(next);
                  }}
                  className="w-1/3 px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                />
                <select
                  value={p.type}
                  onChange={(e) => {
                    const next = [...parameters];
                    next[idx].type = e.target.value as any;
                    setParameters(next);
                  }}
                  className="w-24 px-2 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="boolean">boolean</option>
                  <option value="object">object</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.required}
                    onChange={(e) => {
                      const next = [...parameters];
                      next[idx].required = e.target.checked;
                      setParameters(next);
                    }}
                    className="accent-indigo-600"
                  />
                  Required
                </label>
                <button
                  type="button"
                  onClick={() => handleRemoveParameter(idx)}
                  className="ml-auto p-1 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <input
                type="text"
                placeholder="Description for LLM..."
                value={p.description}
                onChange={(e) => {
                  const next = [...parameters];
                  next[idx].description = e.target.value;
                  setParameters(next);
                }}
                className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          ))}
        </div>

        {/* Request Body Template */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
            Payload Body Template (JSON)
          </label>
          <textarea
            rows={3}
            value={bodyTemplate}
            onChange={(e) => setBodyTemplate(e.target.value)}
            className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] rounded-xl border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* Human in the loop toggle */}
        <div className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 rounded-xl">
          <div>
            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 block">
              Require Human Confirmation
            </span>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Prompt supervisor before this tool executes
            </p>
          </div>
          <input
            type="checkbox"
            checked={requiresApproval}
            onChange={(e) => setRequiresApproval(e.target.checked)}
            className="w-4 h-4 accent-indigo-600 cursor-pointer"
          />
        </div>

        {/* Test & Save Actions */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTestExecution}
            disabled={isTesting}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Play size={13} />
            <span>{isTesting ? 'Testing...' : 'Test Tool Endpoint'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-medium shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 size={14} />
              <span>Save Custom Tool</span>
            </button>
          </div>
        </div>

        {testResult && (
          <pre className="p-3 bg-zinc-50 dark:bg-zinc-950 text-emerald-700 dark:text-emerald-400 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] rounded-xl overflow-x-auto">
            {testResult}
          </pre>
        )}
      </form>
    </AuroraModal>
  );
};
