import React, { useState } from 'react';
import {
  Play,
  RotateCcw,
  AlertTriangle,
  Activity,
  Cpu,
  Wrench,
  BookOpen,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Code,
  Clock,
  Bot,
  Layers,
  ArrowRight,
  BarChart2,
  Brain,
  CheckCircle2,
  FlaskConical,
  ExternalLink,
} from 'lucide-react';
import { AgentBlueprint, AgentSandboxMessage } from '../../../types/agent';
import {
  runAgentInSandbox,
  resumeAgentApproval,
  sanitizeBlueprintForExport,
} from '../../../services/agentBuilderService';
import { AgentAnalyticsView } from './AgentAnalyticsView';
import { AgentEvalSuiteView } from './AgentEvalSuiteView';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { toast } from 'sonner';
import { AuroraSpinner } from '../../UI/Primitives';

export interface AgentSandboxStudioProps {
  blueprint: AgentBlueprint;
  onChange: (updated: Partial<AgentBlueprint>) => void;
}

export const AgentSandboxStudio: React.FC<AgentSandboxStudioProps> = ({
  blueprint,
  onChange,
}) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<'sandbox' | 'evals' | 'runs' | 'overview'>('sandbox');
  const [testInput, setTestInput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [approvedMessageIds, setApprovedMessageIds] = useState<Set<string>>(new Set());

  const messages: AgentSandboxMessage[] = blueprint.sandboxMessages || [];

  const handleSendTestMessage = async (customPrompt?: string, approvedAction = false) => {
    const prompt = customPrompt || testInput;
    if (!prompt.trim() || isRunning) return;

    const userMsg: AgentSandboxMessage = {
      id: `msg_user_${Date.now()}`,
      role: 'user',
      content: approvedAction ? `[Approved] ${prompt}` : prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...messages, userMsg];
    onChange({ sandboxMessages: newHistory });
    if (!customPrompt) setTestInput('');
    setIsRunning(true);

    try {
      const agentResponse = await runAgentInSandbox(blueprint, prompt, messages, {
        approvedAction,
        token: session?.access_token,
        tenantId: tenant?.id,
      });
      onChange({
        sandboxMessages: [...newHistory, agentResponse],
      });
      if (agentResponse.traces && agentResponse.traces.length > 0) {
        setExpandedTraceId(agentResponse.id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Test run failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleApproveMessage = async (msg: AgentSandboxMessage, msgIndex: number) => {
    setApprovedMessageIds((prev) => new Set(prev).add(msg.id));
    if (msg.approvalRequestId) {
      setIsRunning(true);
      try {
        const resumed = await resumeAgentApproval(
          blueprint,
          msg.approvalRequestId,
          session?.access_token,
          tenant?.id
        );
        onChange({ sandboxMessages: [...messages, resumed] });
        if (resumed.traces && resumed.traces.length > 0) {
          setExpandedTraceId(resumed.id);
        }
        toast.success('Approved in Approvals Hub and resumed agent run');
      } catch (err: any) {
        toast.error(err?.message || 'Failed to resume approved action');
      } finally {
        setIsRunning(false);
      }
      return;
    }

    // Fallback: re-run preceding user prompt with approvedAction=true
    let lastUserPrompt = '';
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserPrompt = messages[i].content.replace(/^\[Approved\]\s*/, '');
        break;
      }
    }
    if (!lastUserPrompt) return;
    await handleSendTestMessage(lastUserPrompt, true);
  };

  const handleClearSandbox = () => {
    onChange({ sandboxMessages: [] });
    setApprovedMessageIds(new Set());
  };

  const quickPrompts = [
    'What tasks can you help me with?',
    'Search recent workspace records and summarize them',
    'Summarize the key rules in your attached knowledge',
  ];

  return (
    <div className="h-full flex flex-col bg-white dark:bg-zinc-900">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
            Test &amp; Inspect
          </h3>
          <p className="text-[11px] text-zinc-500 truncate">
            Live workspace AI execution
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-800/80 rounded-lg text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('sandbox')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                activeTab === 'sandbox'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('evals')}
              className={`px-2 py-1 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer ${
                activeTab === 'evals'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <FlaskConical size={11} />
              <span>Evals</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('runs')}
              className={`px-2 py-1 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer ${
                activeTab === 'runs'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <BarChart2 size={11} />
              <span>Runs</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Info
            </button>
          </div>

          {activeTab === 'sandbox' && messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearSandbox}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Clear test chat"
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {activeTab === 'sandbox' ? (
        <div className="flex-1 flex flex-col min-h-0 bg-zinc-50/50 dark:bg-zinc-950">
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Bot size={20} />
                </div>
                <div className="max-w-xs space-y-1">
                  <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Test {blueprint.name}
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Send a message to test instructions, knowledge lookup, tools, and safety rules using your workspace AI engine.
                  </p>
                </div>

                <div className="w-full max-w-sm space-y-1.5 pt-2">
                  {quickPrompts.map((prompt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSendTestMessage(prompt)}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 text-zinc-700 dark:text-zinc-300 text-xs text-left transition-colors flex items-center justify-between group cursor-pointer"
                    >
                      <span className="truncate">{prompt}</span>
                      <ArrowRight
                        size={12}
                        className="opacity-0 group-hover:opacity-100 text-indigo-500 transition-opacity shrink-0 ml-2"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1.5 ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[94%] rounded-xl p-3.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 w-full'
                    }`}
                  >
                    {msg.role === 'agent' && (
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-100 dark:border-zinc-800 text-[10px] gap-2">
                        <div className="flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400 min-w-0">
                          <Bot size={12} className="shrink-0" />
                          <span className="truncate">{blueprint.name}</span>
                          {msg.matchedTopicName && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9px] shrink-0">
                              {msg.matchedTopicName}
                            </span>
                          )}
                        </div>
                        {msg.confidenceScore !== undefined && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                            {Math.round(msg.confidenceScore * 100)}% confidence
                          </span>
                        )}
                      </div>
                    )}

                    {/* Execution Trace */}
                    {msg.traces && msg.traces.length > 0 && (
                      <div className="mb-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTraceId(expandedTraceId === msg.id ? null : msg.id)
                          }
                          className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <Activity size={12} className="text-indigo-500" />
                            <span>Execution Steps ({msg.traces.length})</span>
                          </span>
                          {expandedTraceId === msg.id ? (
                            <ChevronUp size={13} />
                          ) : (
                            <ChevronDown size={13} />
                          )}
                        </button>

                        {expandedTraceId === msg.id && (
                          <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2 text-[11px]">
                            {msg.traces.map((trace) => (
                              <div
                                key={trace.id}
                                className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-1"
                              >
                                <div className="flex items-center justify-between font-medium">
                                  <div className="flex items-center gap-1.5">
                                    {trace.type === 'thought' && <Cpu size={11} className="text-blue-500" />}
                                    {trace.type === 'memory_retrieval' && <Brain size={11} className="text-purple-500" />}
                                    {trace.type === 'tool_call' && <Wrench size={11} className="text-amber-500" />}
                                    {trace.type === 'context_retrieval' && <BookOpen size={11} className="text-emerald-500" />}
                                    {trace.type === 'guardrail_check' && <ShieldCheck size={11} className="text-indigo-500" />}
                                    {trace.type === 'sub_agent_call' && <Bot size={11} className="text-pink-500" />}
                                    <span className="text-zinc-800 dark:text-zinc-200">{trace.title}</span>
                                  </div>
                                  {trace.latencyMs !== undefined && (
                                    <span className="text-zinc-400 text-[10px] inline-flex items-center gap-0.5">
                                      <Clock size={9} />
                                      {trace.latencyMs}ms
                                    </span>
                                  )}
                                </div>
                                <p className="text-zinc-500 dark:text-zinc-400 whitespace-pre-wrap text-[11px]">
                                  {trace.content}
                                </p>
                                {trace.toolOutput && (
                                  <pre className="p-1.5 rounded bg-zinc-50 dark:bg-zinc-950 text-[10px] font-mono text-zinc-600 dark:text-zinc-400 overflow-x-auto max-h-28">
                                    {JSON.stringify(trace.toolOutput, null, 2)}
                                  </pre>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.requiresApproval && !approvedMessageIds.has(msg.id) && (
                      <div className="mt-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2 text-xs text-amber-800 dark:text-amber-300">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <AlertTriangle size={14} className="shrink-0" />
                            <span>
                              {msg.approvalRequestId
                                ? 'Paused & sent to Approvals Hub'
                                : 'Awaiting human approval'}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => handleApproveMessage(msg, idx)}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[11px] font-medium shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            Approve &amp; Resume
                          </button>
                        </div>
                        {msg.approvalRequestId && (
                          <a
                            href="/workspace/approvals"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300 hover:underline"
                          >
                            <span>Open in Approvals Hub</span>
                            <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                    )}

                    {msg.requiresApproval && approvedMessageIds.has(msg.id) && (
                      <div className="mt-2 inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 size={12} />
                        <span>Approved and executed below</span>
                      </div>
                    )}

                    <div className="mt-2 text-[10px] opacity-60 flex items-center justify-between">
                      <span>{msg.timestamp}</span>
                      {msg.tokensUsed && <span>{msg.tokensUsed} tokens</span>}
                    </div>
                  </div>
                </div>
              ))
            )}

            {isRunning && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
                <AuroraSpinner size={16} />
                <div className="text-xs">
                  <p className="font-medium text-zinc-900 dark:text-white">Running agent...</p>
                  <p className="text-[11px] text-zinc-400">Checking knowledge, tools, and safety rules</p>
                </div>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendTestMessage();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                placeholder="Ask a test question..."
                className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!testInput.trim() || isRunning}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play size={12} />
                <span>Run</span>
              </button>
            </form>
          </div>
        </div>
      ) : activeTab === 'evals' ? (
        <AgentEvalSuiteView blueprint={blueprint} onChange={onChange} />
      ) : activeTab === 'runs' ? (
        <AgentAnalyticsView blueprint={blueprint} />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50/50 dark:bg-zinc-950 text-xs">
          <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
            <h4 className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
              <Layers size={14} className="text-indigo-500" />
              <span>Agent Summary</span>
            </h4>

            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="min-w-0">
                <p className="font-medium text-zinc-900 dark:text-white truncate">{blueprint.name}</p>
                <p className="text-[11px] text-zinc-500 truncate">{blueprint.roleTitle}</p>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                {blueprint.modelConfig.model}
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-zinc-500">Enabled Tools</span>
              {blueprint.tools.filter((t) => t.enabled).length === 0 ? (
                <p className="text-[11px] text-zinc-400">No tools enabled.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {blueprint.tools
                    .filter((t) => t.enabled)
                    .map((tool) => (
                      <span
                        key={tool.id}
                        className="px-2 py-1 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-300"
                      >
                        {tool.name}
                      </span>
                    ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-zinc-500">Knowledge Sources</span>
              {blueprint.knowledgeSources.length === 0 ? (
                <p className="text-[11px] text-zinc-400">No knowledge sources attached.</p>
              ) : (
                <div className="space-y-1">
                  {blueprint.knowledgeSources.map((src) => (
                    <div
                      key={src.id}
                      className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex justify-between text-[11px]"
                    >
                      <span className="truncate text-zinc-700 dark:text-zinc-300">{src.name}</span>
                      <span className="text-zinc-400 shrink-0 ml-2">{src.size || src.sourceOrigin}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Advanced JSON View (Redacted) */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRawJson((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Code size={13} />
                <span>Advanced: View JSON (Redacted)</span>
              </span>
              {showRawJson ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            {showRawJson && (
              <pre className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 font-mono text-[10px] text-zinc-600 dark:text-zinc-400 overflow-x-auto max-h-64 whitespace-pre-wrap">
                {JSON.stringify(sanitizeBlueprintForExport(blueprint), null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
