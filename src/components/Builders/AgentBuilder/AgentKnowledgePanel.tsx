import React, { useState, useRef } from 'react';
import {
  BookOpen,
  Wrench,
  ShieldAlert,
  Trash2,
  FileText,
  UploadCloud,
  Search,
  Database,
  GitFork,
  Plug,
  MessageSquare,
  Lock,
  Globe,
  HardDrive,
  BarChart2,
  Plus,
  FileCheck,
  Image as ImageIcon,
  Bot,
  ListOrdered,
  Brain,
  Bookmark,
  X,
} from 'lucide-react';
import {
  AgentBlueprint,
  AgentGuardrails,
  AgentToolBinding,
  AgentMemoryEntry,
  AgentMemoryConfig,
} from '../../../types/agent';
import { ContextSource } from '../../../types/solutions';
import {
  AgentWorkspaceResources,
  discoverMcpServerTools,
} from '../../../services/agentBuilderService';
import { AddContextSourceModal } from '../../Modals/AddContextSourceModal';
import { AddCustomToolModal } from '../../Modals/AddCustomToolModal';
import { useUsers } from '../../../hooks/useUsers';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { RuleGuardPicker } from '../../Builder/RuleGuardPicker';
import { toast } from 'sonner';

export interface AgentKnowledgePanelProps {
  blueprint: AgentBlueprint;
  resources: AgentWorkspaceResources;
  onChange: (updated: Partial<AgentBlueprint>) => void;
  onToggleCollapse?: () => void;
}

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (checked: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
      checked ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
    }`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
        checked ? 'translate-x-4.5' : 'translate-x-1'
      }`}
    />
  </button>
);

export const AgentKnowledgePanel: React.FC<AgentKnowledgePanelProps> = ({
  blueprint,
  resources,
  onChange,
}) => {
  const [activeTab, setActiveTab] = useState<'knowledge' | 'tools' | 'safety' | 'queues' | 'memory'>('knowledge');
  const [toolSearch, setToolSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCustomToolModalOpen, setIsCustomToolModalOpen] = useState(false);
  const [isNewMemoryOpen, setIsNewMemoryOpen] = useState(false);
  const [newMemKey, setNewMemKey] = useState('');
  const [newMemVal, setNewMemVal] = useState('');
  const [newMemScope, setNewMemScope] = useState('Workspace');
  const [newMemCategory, setNewMemCategory] = useState<'PREFERENCE' | 'FACT' | 'ACCOUNT_STATE'>('FACT');
  const [domainInput, setDomainInput] = useState('');
  const [isMcpOpen, setIsMcpOpen] = useState(false);
  const [mcpUrl, setMcpUrl] = useState('');
  const [isDiscoveringMcp, setIsDiscoveringMcp] = useState(false);
  const [discoveredMcpTools, setDiscoveredMcpTools] = useState<
    { name: string; description: string; inputSchema?: Record<string, any>; serverUrl: string }[]
  >([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { members } = useUsers();
  const { tenant } = usePlatform();
  const { session } = useAuth();

  const handleDiscoverMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpUrl.trim()) {
      toast.error('Enter an MCP server URL');
      return;
    }
    setIsDiscoveringMcp(true);
    setDiscoveredMcpTools([]);
    try {
      const found = await discoverMcpServerTools(
        mcpUrl.trim(),
        blueprint.guardrails.allowedDomains,
        session?.access_token,
        tenant?.id
      );
      setDiscoveredMcpTools(found);
      if (found.length === 0) {
        toast.info('No tools returned by that MCP endpoint');
      } else {
        toast.success(`Discovered ${found.length} MCP tool(s)`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'MCP discovery failed');
    } finally {
      setIsDiscoveringMcp(false);
    }
  };

  const handleImportMcpTool = (tool: {
    name: string;
    description: string;
    inputSchema?: Record<string, any>;
    serverUrl: string;
  }) => {
    const toolId = `tool_mcp_${tool.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`;
    const newBinding: AgentToolBinding = {
      id: toolId,
      name: tool.name,
      type: 'MCP',
      description: tool.description,
      enabled: true,
      requiresApproval: true,
      endpoint: tool.serverUrl,
      icon: 'Plug',
      mcpConfig: {
        serverUrl: tool.serverUrl,
        toolName: tool.name,
        inputSchema: tool.inputSchema,
      },
    };
    onChange({ tools: [...blueprint.tools, newBinding] });
    toast.success(`Added MCP tool "${tool.name}"`);
  };

  const memory: AgentMemoryConfig = blueprint.memory || {
    enabled: false,
    memoryType: 'FULL_HYBRID',
    retentionDays: 90,
    autoExtractEntities: true,
    maxMemoriesInjected: 5,
    entries: [],
  };

  // Real file upload reader (extracts real text for text-based formats)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const readTextIfPlain = (file: File): Promise<string> =>
      new Promise((resolve) => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        if (['txt', 'md', 'json', 'csv', 'xml', 'html'].includes(ext)) {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').slice(0, 40000));
          reader.onerror = () => resolve('');
          reader.readAsText(file);
        } else {
          resolve('');
        }
      });

    const newSources: ContextSource[] = await Promise.all(
      Array.from(files).map(async (file, i) => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        let type: ContextSource['type'] = 'other';
        if (ext === 'docx' || ext === 'doc') type = 'docx';
        else if (ext === 'pdf') type = 'pdf';
        else if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') type = 'png';
        else if (ext === 'txt' || ext === 'md') type = 'txt';
        else if (ext === 'json') type = 'json';

        const extractedText = await readTextIfPlain(file);
        return {
          id: `src_${Date.now()}_${i}`,
          name: file.name,
          type,
          size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          uploadedAt: new Date().toLocaleDateString(),
          status: 'PROCESSED',
          rawText: extractedText || undefined,
          contentSummary: extractedText
            ? extractedText.slice(0, 280)
            : `Attached file: ${file.name}`,
          sourceOrigin: 'LOCAL_FILE',
        };
      })
    );

    onChange({
      knowledgeSources: [...blueprint.knowledgeSources, ...newSources],
    });
    toast.success(`Added ${newSources.length} knowledge source(s)`);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddContextSource = (source: ContextSource) => {
    onChange({
      knowledgeSources: [...blueprint.knowledgeSources, source],
    });
  };

  const handleAddCustomTool = (tool: AgentToolBinding) => {
    onChange({
      tools: [...blueprint.tools, tool],
    });
  };

  const removeKnowledgeSource = (id: string) => {
    onChange({
      knowledgeSources: blueprint.knowledgeSources.filter((s) => s.id !== id),
    });
  };

  const updateTool = (toolId: string, delta: Partial<AgentToolBinding>) => {
    onChange({
      tools: blueprint.tools.map((t) => (t.id === toolId ? { ...t, ...delta } : t)),
    });
  };

  const toggleConnectorTool = (conn: { id: string; name: string; provider?: string }) => {
    const toolId = `tool_conn_${conn.id}`;
    const existing = blueprint.tools.find((t) => t.id === toolId);
    if (existing) {
      updateTool(toolId, { enabled: !existing.enabled });
    } else {
      const newTool: AgentToolBinding = {
        id: toolId,
        name: conn.name,
        type: 'CONNECTOR',
        description: `Use workspace Connector "${conn.name}" (${conn.provider || 'API'}).`,
        enabled: true,
        requiresApproval: true,
        icon: 'Plug',
        config: { connectorId: conn.id, provider: conn.provider },
      };
      onChange({ tools: [...blueprint.tools, newTool] });
      toast.success(`Connected "${conn.name}" to this agent`);
    }
  };

  const otherAgents = (members || []).filter(
    (m) => m.isSynthetic && m.name !== blueprint.name && m.id !== blueprint.id
  );

  const toggleSubAgentTool = (coworker: any) => {
    const subToolId = `tool_sub_${coworker.agentId || coworker.id}`;
    const existing = blueprint.tools.find((t) => t.id === subToolId);
    if (existing) {
      updateTool(subToolId, { enabled: !existing.enabled });
    } else {
      const newSubTool: AgentToolBinding = {
        id: subToolId,
        name: `Delegate to ${coworker.name}`,
        type: 'SUB_AGENT',
        description: `Hand off specialist tasks to ${coworker.name}.`,
        enabled: true,
        requiresApproval: false,
        icon: 'Bot',
        subAgentConfig: {
          targetAgentId: coworker.agentId || coworker.id,
          targetAgentName: coworker.name,
          targetAgentRole: coworker.role,
        },
      };
      onChange({ tools: [...blueprint.tools, newSubTool] });
    }
  };

  const updateGuardrails = (delta: Partial<AgentGuardrails>) => {
    onChange({
      guardrails: {
        ...blueprint.guardrails,
        ...delta,
      },
    });
  };

  const updateMemory = (delta: Partial<AgentMemoryConfig>) => {
    onChange({
      memory: {
        ...memory,
        ...delta,
      },
    });
  };

  const handleAddMemoryEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemKey.trim() || !newMemVal.trim()) {
      toast.error('Please enter both a title and details');
      return;
    }
    const newEntry: AgentMemoryEntry = {
      id: `mem_${Date.now()}`,
      userName: newMemScope.trim() || 'Workspace',
      category: newMemCategory,
      key: newMemKey.trim(),
      value: newMemVal.trim(),
      confidence: 1.0,
      createdAt: new Date().toISOString(),
    };
    updateMemory({ entries: [newEntry, ...memory.entries] });
    setNewMemKey('');
    setNewMemVal('');
    setIsNewMemoryOpen(false);
  };

  const handleAddAllowedDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = domainInput.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!cleaned) return;
    const current = blueprint.guardrails.allowedDomains || [];
    if (!current.includes(cleaned)) {
      updateGuardrails({ allowedDomains: [...current, cleaned] });
    }
    setDomainInput('');
  };

  const getSourceIcon = (src: ContextSource) => {
    if (src.sourceOrigin === 'WEBSITE') return <Globe size={14} className="text-sky-500 shrink-0" />;
    if (src.sourceOrigin === 'KNOWLEDGE_BASE') return <BookOpen size={14} className="text-purple-500 shrink-0" />;
    if (src.sourceOrigin === 'DRIVE') return <HardDrive size={14} className="text-teal-500 shrink-0" />;
    if (src.sourceOrigin === 'APP' || src.sourceOrigin === 'REPORT') return <BarChart2 size={14} className="text-amber-500 shrink-0" />;
    if (src.type === 'pdf') return <FileCheck size={14} className="text-rose-500 shrink-0" />;
    if (src.type === 'png') return <ImageIcon size={14} className="text-emerald-500 shrink-0" />;
    return <FileText size={14} className="text-indigo-500 shrink-0" />;
  };

  const getToolIcon = (iconName?: string) => {
    switch (iconName) {
      case 'Database': return <Database size={14} className="text-blue-500" />;
      case 'FileText': return <FileText size={14} className="text-emerald-500" />;
      case 'GitFork': return <GitFork size={14} className="text-purple-500" />;
      case 'Plug': return <Plug size={14} className="text-indigo-500" />;
      case 'MessageSquare': return <MessageSquare size={14} className="text-pink-500" />;
      case 'Bot': return <Bot size={14} className="text-indigo-500" />;
      default: return <Wrench size={14} className="text-zinc-400" />;
    }
  };

  const filteredTools = blueprint.tools.filter((t) => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  });

  const tabs: { id: typeof activeTab; label: string; icon: React.ReactNode }[] = [
    { id: 'knowledge', label: 'Knowledge', icon: <BookOpen size={12} /> },
    { id: 'tools', label: 'Tools', icon: <Wrench size={12} /> },
    { id: 'safety', label: 'Safety', icon: <ShieldAlert size={12} /> },
    { id: 'queues', label: 'Queues', icon: <ListOrdered size={12} /> },
    { id: 'memory', label: 'Memory', icon: <Brain size={12} /> },
  ];

  return (
    <div className="h-full flex flex-col bg-white dark:bg-zinc-900">
      <input
        type="file"
        ref={fileInputRef}
        multiple
        onChange={handleFileUpload}
        className="hidden"
        accept=".pdf,.docx,.doc,.txt,.md,.json,.csv"
      />

      <AddContextSourceModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddLocalFiles={(files) => {
          void handleFileUpload({ target: { files } } as any);
        }}
        onAddContextSource={handleAddContextSource}
      />

      <AddCustomToolModal
        isOpen={isCustomToolModalOpen}
        onClose={() => setIsCustomToolModalOpen(false)}
        onAddTool={handleAddCustomTool}
      />

      {/* Clean Header & Tab Bar */}
      <div className="px-4 pt-3.5 pb-3 border-b border-zinc-200 dark:border-zinc-800 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-900 dark:text-white">
            Capabilities
          </span>
          <span className="text-[11px] text-zinc-500">
            {blueprint.knowledgeSources.length} sources • {blueprint.tools.filter((t) => t.enabled).length} tools
          </span>
        </div>

        <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 1. Knowledge */}
        {activeTab === 'knowledge' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="w-full border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-indigo-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20"
            >
              <UploadCloud size={18} className="mx-auto text-indigo-500 mb-1.5" />
              <div className="text-xs font-medium text-zinc-900 dark:text-white">
                Add Knowledge Source
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Upload files, link web pages, or attach Knowledge Base articles
              </p>
            </button>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Attached Sources</span>
                <span>{blueprint.knowledgeSources.length}</span>
              </div>

              {blueprint.knowledgeSources.length === 0 ? (
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-400">
                  No knowledge sources added yet.
                </div>
              ) : (
                blueprint.knowledgeSources.map((source) => (
                  <div
                    key={source.id}
                    className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {getSourceIcon(source)}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {source.name}
                        </p>
                        <p className="text-[10px] text-zinc-400 truncate">
                          {source.size || source.sourceOrigin || 'Ready'}
                          {source.rawText ? ' • Searchable' : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeKnowledgeSource(source.id)}
                      className="p-1 rounded text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Remove source"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 2. Tools & Connectors */}
        {activeTab === 'tools' && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search tools..."
                  value={toolSearch}
                  onChange={(e) => setToolSearch(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                {toolSearch && (
                  <button
                    type="button"
                    onClick={() => setToolSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsCustomToolModalOpen(true)}
                className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus size={13} />
                <span>Custom API</span>
              </button>
            </div>

            {/* MCP Server Tool Discovery (P2-3) */}
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 overflow-hidden">
              <button
                type="button"
                onClick={() => setIsMcpOpen((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plug size={13} className="text-indigo-500" />
                  <span>Import MCP Server Tools</span>
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400">
                  {isMcpOpen ? 'Hide' : 'Discover'}
                </span>
              </button>

              {isMcpOpen && (
                <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <form onSubmit={handleDiscoverMcp} className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="https://mcp.example.com/sse or manifest URL"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px]"
                    />
                    <button
                      type="submit"
                      disabled={isDiscoveringMcp}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-medium disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isDiscoveringMcp ? 'Scanning...' : 'Scan'}
                    </button>
                  </form>

                  {discoveredMcpTools.length > 0 && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {discoveredMcpTools.map((mt, idx) => (
                        <div
                          key={`${mt.name}_${idx}`}
                          className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-zinc-900 dark:text-white truncate">
                              {mt.name}
                            </p>
                            <p className="text-[10px] text-zinc-500 truncate">{mt.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleImportMcpTool(mt)}
                            className="px-2 py-1 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-medium hover:bg-indigo-100 shrink-0 cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Built-in & Custom Tools */}
            <div className="space-y-2.5">
              {filteredTools.map((tool) => (
                <div
                  key={tool.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    tool.enabled
                      ? 'bg-white dark:bg-zinc-900 border-indigo-200 dark:border-indigo-500/30'
                      : 'bg-zinc-50/70 dark:bg-zinc-950/50 border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 shrink-0 mt-0.5">
                        {getToolIcon(tool.icon)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                          {tool.name}
                        </h4>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          {tool.description}
                        </p>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={tool.enabled}
                      onChange={(enabled) => updateTool(tool.id, { enabled })}
                    />
                  </div>

                  {/* Module scope selector for DATABASE_QUERY */}
                  {tool.enabled && tool.type === 'DATABASE_QUERY' && resources.modules.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                        Limit to Module (optional)
                      </label>
                      <select
                        value={tool.config?.moduleId || ''}
                        onChange={(e) =>
                          updateTool(tool.id, {
                            config: { ...(tool.config || {}), moduleId: e.target.value || undefined },
                          })
                        }
                        className="w-full px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md text-[11px] text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="">All workspace Modules</option>
                        {resources.modules.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Workflow picker for WORKFLOW_TRIGGER */}
                  {tool.enabled && tool.type === 'WORKFLOW_TRIGGER' && resources.workflows.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                        Target Workflow
                      </label>
                      <select
                        value={tool.config?.workflowId || ''}
                        onChange={(e) =>
                          updateTool(tool.id, {
                            config: { ...(tool.config || {}), workflowId: e.target.value || undefined },
                          })
                        }
                        className="w-full px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md text-[11px] text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="">Select a Workflow...</option>
                        {resources.workflows.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {tool.enabled && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500">
                      <span>Require human approval</span>
                      <ToggleSwitch
                        checked={Boolean(tool.requiresApproval)}
                        onChange={(requiresApproval) => updateTool(tool.id, { requiresApproval })}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Real Workspace Connectors */}
            {resources.connectors.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-[11px] font-medium text-zinc-500 block">
                  Workspace Connectors
                </span>
                {resources.connectors.map((conn) => {
                  const isEnabled = blueprint.tools.some(
                    (t) => t.id === `tool_conn_${conn.id}` && t.enabled
                  );
                  return (
                    <div
                      key={conn.id}
                      className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Plug size={13} className="text-indigo-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                            {conn.name}
                          </p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {conn.provider || 'Connector'}
                          </p>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={isEnabled}
                        onChange={() => toggleConnectorTool(conn)}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Sub-Agent Delegation */}
            {otherAgents.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-[11px] font-medium text-zinc-500 block">
                  Delegate to Other Agents
                </span>
                {otherAgents.map((coworker) => {
                  const subId = `tool_sub_${(coworker as any).agentId || coworker.id}`;
                  const isEnabled = blueprint.tools.some((t) => t.id === subId && t.enabled);
                  return (
                    <div
                      key={coworker.id}
                      className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Bot size={13} className="text-indigo-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                            {coworker.name}
                          </p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {coworker.role || 'Agent'}
                          </p>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={isEnabled}
                        onChange={() => toggleSubAgentTool(coworker)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. Safety & Rules */}
        {activeTab === 'safety' && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Minimum Confidence
                </span>
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {Math.round((blueprint.guardrails.confidenceThreshold ?? 0.85) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="0.99"
                step="0.01"
                value={blueprint.guardrails.confidenceThreshold ?? 0.85}
                onChange={(e) =>
                  updateGuardrails({ confidenceThreshold: parseFloat(e.target.value) })
                }
                className="w-full accent-indigo-600"
              />
              <p className="text-[11px] text-zinc-400">
                Responses below this threshold are flagged for review.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Require Human Approval
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Pause high-impact or destructive actions for review
                </p>
              </div>
              <ToggleSwitch
                checked={blueprint.guardrails.requireHumanApproval}
                onChange={(requireHumanApproval) => updateGuardrails({ requireHumanApproval })}
              />
            </div>

            {blueprint.guardrails.requireHumanApproval && (
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    Send Paused Actions to Approvals Hub
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Let supervisors approve in Approvals Hub and auto-resume this agent
                  </p>
                </div>
                <ToggleSwitch
                  checked={blueprint.guardrails.routeToApprovalsHub !== false}
                  onChange={(routeToApprovalsHub) => updateGuardrails({ routeToApprovalsHub })}
                />
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Lock size={12} className="text-amber-500" />
                  Read-Only Mode
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Block record edits, workflow triggers, and write API calls
                </p>
              </div>
              <ToggleSwitch
                checked={blueprint.guardrails.readOnlyMode}
                onChange={(readOnlyMode) => updateGuardrails({ readOnlyMode })}
              />
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Redact Sensitive Data
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Automatically mask card numbers and IDs in outputs
                </p>
              </div>
              <ToggleSwitch
                checked={blueprint.guardrails.sensitiveDataFilter}
                onChange={(sensitiveDataFilter) => updateGuardrails({ sensitiveDataFilter })}
              />
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              <RuleGuardPicker
                value={(blueprint.guardrails as any).validationRulesetId || ''}
                onChange={(rulesetId) =>
                  updateGuardrails({ validationRulesetId: rulesetId || undefined } as any)
                }
                label="Policy Rule (Rules Studio)"
                helperText="Check a Rules Studio policy before this agent runs actions."
              />
            </div>

            {/* Allowed External Domains */}
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 block">
                Allowed External Domains
              </span>
              <p className="text-[11px] text-zinc-500">
                Optional allowlist for Custom API &amp; Webhook tools.
              </p>
              <form onSubmit={handleAddAllowedDomain} className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="e.g. api.stripe.com"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  className="flex-1 px-2.5 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Add
                </button>
              </form>
              {(blueprint.guardrails.allowedDomains || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {blueprint.guardrails.allowedDomains.map((dom) => (
                    <span
                      key={dom}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300"
                    >
                      {dom}
                      <button
                        type="button"
                        onClick={() =>
                          updateGuardrails({
                            allowedDomains: blueprint.guardrails.allowedDomains.filter((d) => d !== dom),
                          })
                        }
                        className="text-zinc-400 hover:text-red-500 cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. Queues Auto-Pilot (Real Queues from /api/queues) */}
        {activeTab === 'queues' && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-medium text-zinc-900 dark:text-white">Queue Auto-Processing</h4>
                  <p className="text-[11px] text-zinc-500">
                    Automatically triage new items arriving in a workspace Queue
                  </p>
                </div>
                <ToggleSwitch
                  checked={Boolean(blueprint.queueAutoPilot?.enabled)}
                  onChange={(enabled) =>
                    onChange({
                      queueAutoPilot: {
                        autoProcessNewItems: true,
                        pollingIntervalMinutes: 5,
                        autoResolveConfidenceThreshold: 0.9,
                        ...blueprint.queueAutoPilot,
                        enabled,
                      },
                    })
                  }
                />
              </div>

              {blueprint.queueAutoPilot?.enabled && (
                <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Target Queue
                    </label>
                    {resources.queues.length === 0 ? (
                      <p className="text-[11px] text-zinc-400 p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                        No Queues found in this workspace yet. Create one in Queue Studio first.
                      </p>
                    ) : (
                      <select
                        value={blueprint.queueAutoPilot?.queueId || ''}
                        onChange={(e) => {
                          const q = resources.queues.find((item) => item.id === e.target.value);
                          onChange({
                            queueAutoPilot: {
                              ...blueprint.queueAutoPilot!,
                              queueId: e.target.value || undefined,
                              queueName: q?.name || '',
                            },
                          });
                        }}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                      >
                        <option value="">Select a Queue...</option>
                        {resources.queues.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Check Frequency
                    </label>
                    <select
                      value={blueprint.queueAutoPilot?.pollingIntervalMinutes || 5}
                      onChange={(e) =>
                        onChange({
                          queueAutoPilot: {
                            ...blueprint.queueAutoPilot!,
                            pollingIntervalMinutes: parseInt(e.target.value, 10),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                    >
                      <option value="1">Every 1 minute</option>
                      <option value="5">Every 5 minutes</option>
                      <option value="15">Every 15 minutes</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. Memory */}
        {activeTab === 'memory' && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-medium text-zinc-900 dark:text-white">Saved Memory</h4>
                  <p className="text-[11px] text-zinc-500">
                    Keep key workspace facts and preferences available across runs
                  </p>
                </div>
                <ToggleSwitch
                  checked={memory.enabled}
                  onChange={(enabled) => updateMemory({ enabled })}
                />
              </div>

              {memory.enabled && (
                <div className="space-y-2.5 pt-2.5 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Memory Mode
                    </label>
                    <select
                      value={memory.memoryType}
                      onChange={(e) => updateMemory({ memoryType: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                    >
                      <option value="FULL_HYBRID">Workspace Facts &amp; User Preferences</option>
                      <option value="SEMANTIC_USER_PROFILES">User Preferences Only</option>
                      <option value="EPISODIC">Past Conversations Only</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {memory.enabled && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Saved Facts ({memory.entries.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsNewMemoryOpen(true)}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Plus size={12} /> Add Fact
                  </button>
                </div>

                {isNewMemoryOpen && (
                  <form
                    onSubmit={handleAddMemoryEntry}
                    className="p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2"
                  >
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Title (e.g. Refund Policy)"
                        value={newMemKey}
                        onChange={(e) => setNewMemKey(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                      />
                      <select
                        value={newMemCategory}
                        onChange={(e) => setNewMemCategory(e.target.value as any)}
                        className="px-2 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                      >
                        <option value="FACT">Fact</option>
                        <option value="PREFERENCE">Preference</option>
                        <option value="ACCOUNT_STATE">Account</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="Scope (e.g. Workspace or Team name)"
                      value={newMemScope}
                      onChange={(e) => setNewMemScope(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                    />
                    <textarea
                      rows={2}
                      placeholder="Details the agent should remember..."
                      value={newMemVal}
                      onChange={(e) => setNewMemVal(e.target.value)}
                      className="w-full p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsNewMemoryOpen(false)}
                        className="px-2.5 py-1 rounded-lg text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}

                {memory.entries.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center text-zinc-400">
                    No saved facts yet.
                  </div>
                ) : (
                  memory.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-2 group"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Bookmark size={11} className="text-indigo-500 shrink-0" />
                          <span className="font-medium text-zinc-900 dark:text-white truncate">
                            {entry.key}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400">{entry.value}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateMemory({
                            entries: memory.entries.filter((m) => m.id !== entry.id),
                          })
                        }
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-opacity cursor-pointer"
                        title="Remove fact"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
