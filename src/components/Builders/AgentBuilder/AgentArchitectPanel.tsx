import React, { useState } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Cpu,
  Users,
  MessageSquareText,
  Layers,
  Globe,
  Mail,
  Code,
  Copy,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { AgentBlueprint, AgentFewShotExample, AgentTopic } from '../../../types/agent';
import { API_BASE_URL } from '../../../config';
import { toast } from 'sonner';

export interface AgentArchitectPanelProps {
  blueprint: AgentBlueprint;
  teams?: { id: string; name: string }[];
  onChange: (updated: Partial<AgentBlueprint>) => void;
  onOpenAiAssistant?: () => void;
}

const RESPONSE_STYLE_PRESETS = [
  { label: 'Precise', value: 0.1, hint: 'Consistent, factual answers' },
  { label: 'Balanced', value: 0.4, hint: 'Clear and natural tone' },
  { label: 'Creative', value: 0.8, hint: 'More varied phrasing' },
];

export const AgentArchitectPanel: React.FC<AgentArchitectPanelProps> = ({
  blueprint,
  teams = [],
  onChange,
  onOpenAiAssistant,
}) => {
  const [centerTab, setCenterTab] = useState<'instructions' | 'topics' | 'channels'>('instructions');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const topics = blueprint.topics || [];
  const channels = blueprint.channels || {
    portalWidget: { enabled: false, title: blueprint.name, welcomeMessage: 'Hi! How can I help you today?', allowedOrigins: [] },
    inboxAutoReply: { enabled: false, autoSendAboveConfidence: 0.92 },
    apiAccess: { enabled: true },
  };

  const addExample = () => {
    const newEx: AgentFewShotExample = {
      id: `ex_${Date.now()}`,
      userInput: '',
      expectedOutput: '',
    };
    onChange({ fewShotExamples: [...(blueprint.fewShotExamples || []), newEx] });
  };

  const updateExample = (id: string, delta: Partial<AgentFewShotExample>) => {
    onChange({
      fewShotExamples: (blueprint.fewShotExamples || []).map((ex) =>
        ex.id === id ? { ...ex, ...delta } : ex
      ),
    });
  };

  const removeExample = (id: string) => {
    onChange({
      fewShotExamples: (blueprint.fewShotExamples || []).filter((ex) => ex.id !== id),
    });
  };

  const addTopic = () => {
    const newTopic: AgentTopic = {
      id: `topic_${Date.now()}`,
      name: `Topic ${topics.length + 1}`,
      description: '',
      scope: '',
      instructions: '',
      allowedToolIds: [],
      escalationCondition: '',
      enabled: true,
    };
    onChange({ topics: [...topics, newTopic] });
  };

  const updateTopic = (id: string, delta: Partial<AgentTopic>) => {
    onChange({
      topics: topics.map((t) => (t.id === id ? { ...t, ...delta } : t)),
    });
  };

  const removeTopic = (id: string) => {
    onChange({ topics: topics.filter((t) => t.id !== id) });
  };

  const toggleTopicTool = (topic: AgentTopic, toolId: string) => {
    const exists = topic.allowedToolIds.includes(toolId);
    updateTopic(topic.id, {
      allowedToolIds: exists
        ? topic.allowedToolIds.filter((id) => id !== toolId)
        : [...topic.allowedToolIds, toolId],
    });
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const publicWidgetSnippet = `<script>
  async function askAuroraAgent(prompt) {
    const res = await fetch('${API_BASE_URL}/api/public/agents/${blueprint.id}/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    return res.json();
  }
</script>`;

  const apiRunSnippet = `curl -X POST "${API_BASE_URL}/api/agents/${blueprint.id}/run" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "x-tenant-id: YOUR_WORKSPACE_ID" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt": "Summarize open high-priority cases"}'`;

  return (
    <div className="h-full flex flex-col bg-zinc-50/60 dark:bg-zinc-950">
      {/* Clean Sub-Header with Segmented Center Tabs */}
      <div className="px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg text-xs font-medium">
          <button
            type="button"
            onClick={() => setCenterTab('instructions')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              centerTab === 'instructions'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            Instructions
          </button>
          <button
            type="button"
            onClick={() => setCenterTab('topics')}
            className={`px-3 py-1.5 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              centerTab === 'topics'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Layers size={12} />
            <span>Topics</span>
            {topics.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                {topics.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCenterTab('channels')}
            className={`px-3 py-1.5 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              centerTab === 'channels'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Globe size={12} />
            <span>Channels</span>
          </button>
        </div>

        {onOpenAiAssistant && (
          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <Sparkles size={13} />
            <span>Draft with Aurora AI</span>
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* TAB 1: INSTRUCTIONS & BEHAVIOUR */}
          {centerTab === 'instructions' && (
            <>
              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <Users size={14} className="text-indigo-500" />
                  <span>Role &amp; Workspace Placement</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Role Title
                    </label>
                    <input
                      type="text"
                      value={blueprint.roleTitle || ''}
                      onChange={(e) => onChange({ roleTitle: e.target.value })}
                      placeholder="e.g. Support Triage Assistant"
                      className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Assigned Team
                    </label>
                    <select
                      value={blueprint.workforceMapping?.teamId || ''}
                      onChange={(e) => {
                        const selectedTeam = teams.find((t) => t.id === e.target.value);
                        onChange({
                          workforceMapping: {
                            ...blueprint.workforceMapping,
                            teamId: e.target.value || undefined,
                            teamName: selectedTeam?.name || '',
                          },
                        });
                      }}
                      className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      <option value="">No specific team</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Tone &amp; Communication Style
                  </label>
                  <input
                    type="text"
                    value={blueprint.modelConfig?.systemPersona || ''}
                    onChange={(e) =>
                      onChange({
                        modelConfig: { ...blueprint.modelConfig, systemPersona: e.target.value },
                      })
                    }
                    placeholder="e.g. Clear, concise, professional, and helpful"
                    className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <Cpu size={14} className="text-indigo-500" />
                    <span>AI Model</span>
                  </div>
                  <select
                    value={blueprint.modelConfig.model}
                    onChange={(e) =>
                      onChange({
                        modelConfig: { ...blueprint.modelConfig, model: e.target.value },
                      })
                    }
                    className="px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast &amp; Cost-Effective)</option>
                    <option value="gemini-2.5-pro">Gemini 2.5 Pro (Complex Reasoning)</option>
                    <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
                    <option value="gpt-4o">OpenAI GPT-4o</option>
                  </select>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">Response Style</span>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {blueprint.modelConfig.temperature.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {RESPONSE_STYLE_PRESETS.map((preset) => {
                      const isActive = Math.abs(blueprint.modelConfig.temperature - preset.value) < 0.15;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            onChange({
                              modelConfig: { ...blueprint.modelConfig, temperature: preset.value },
                            })
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-500/40'
                              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="text-xs font-medium text-zinc-900 dark:text-white">
                            {preset.label}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {preset.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Instructions
                    </label>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Explain what this agent should do, what to check first, and when to ask a human.
                    </p>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {(blueprint.systemInstructions || '').length} chars
                  </span>
                </div>

                <textarea
                  rows={8}
                  value={blueprint.systemInstructions}
                  onChange={(e) => onChange({ systemInstructions: e.target.value })}
                  className="w-full p-3.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 leading-relaxed"
                  placeholder="Write clear instructions for this agent..."
                />
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquareText size={14} className="text-indigo-500" />
                    <div>
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Example Conversations ({(blueprint.fewShotExamples || []).length})
                      </span>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Show the agent sample questions and ideal replies.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addExample}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add Example</span>
                  </button>
                </div>

                {(blueprint.fewShotExamples || []).length === 0 ? (
                  <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
                    No examples added yet. Add 1–3 examples to guide tone and formatting.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {blueprint.fewShotExamples.map((ex, index) => (
                      <div
                        key={ex.id}
                        className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-zinc-500">Example {index + 1}</span>
                          <button
                            type="button"
                            onClick={() => removeExample(ex.id)}
                            className="p-1 rounded text-zinc-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={ex.userInput}
                          onChange={(e) => updateExample(ex.id, { userInput: e.target.value })}
                          placeholder="When a user asks..."
                          className="w-full px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                        />
                        <textarea
                          rows={2}
                          value={ex.expectedOutput}
                          onChange={(e) => updateExample(ex.id, { expectedOutput: e.target.value })}
                          placeholder="Ideal reply..."
                          className="w-full p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* TAB 2: STRUCTURED TOPICS & GUARDRAIL ROUTING (P2-1) */}
          {centerTab === 'topics' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Structured Topics
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Split complex behaviour into focused topics—each with its own instructions, allowed tools, and escalation rules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addTopic}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus size={13} />
                  <span>Add Topic</span>
                </button>
              </div>

              {topics.length === 0 ? (
                <div className="p-8 rounded-xl bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2">
                  <Layers size={22} className="mx-auto text-zinc-400" />
                  <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    No topics configured yet
                  </p>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Create topics like &ldquo;Billing &amp; Refunds&rdquo;, &ldquo;Order Status&rdquo;, or &ldquo;Policy Questions&rdquo; to keep instructions focused and limit which tools can run for each request.
                  </p>
                  <button
                    type="button"
                    onClick={addTopic}
                    className="mt-2 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                  >
                    Create First Topic
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {topics.map((topic) => (
                    <div
                      key={topic.id}
                      className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <input
                          type="text"
                          value={topic.name}
                          onChange={(e) => updateTopic(topic.id, { name: e.target.value })}
                          placeholder="Topic name (e.g. Billing & Refunds)"
                          className="flex-1 text-sm font-semibold text-zinc-900 dark:text-white bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none pb-0.5"
                        />
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-500 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={topic.enabled}
                              onChange={(e) => updateTopic(topic.id, { enabled: e.target.checked })}
                              className="accent-indigo-600"
                            />
                            <span>Active</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => removeTopic(topic.id)}
                            className="p-1 text-zinc-400 hover:text-red-500 cursor-pointer"
                            title="Delete topic"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                            When to use this topic (keywords &amp; scope)
                          </label>
                          <input
                            type="text"
                            value={topic.scope}
                            onChange={(e) => updateTopic(topic.id, { scope: e.target.value })}
                            placeholder="e.g. invoice, refund, billing, payment dispute"
                            className="w-full px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-500 mb-1 flex items-center gap-1">
                            <ShieldAlert size={11} className="text-amber-500" />
                            <span>Escalate to human when prompt mentions</span>
                          </label>
                          <input
                            type="text"
                            value={topic.escalationCondition || ''}
                            onChange={(e) =>
                              updateTopic(topic.id, { escalationCondition: e.target.value })
                            }
                            placeholder="e.g. legal, chargeback, over $1000"
                            className="w-full px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          Topic Instructions
                        </label>
                        <textarea
                          rows={3}
                          value={topic.instructions}
                          onChange={(e) => updateTopic(topic.id, { instructions: e.target.value })}
                          placeholder="Specific steps and boundaries for this topic..."
                          className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">
                          Allowed Tools for this Topic (leave unchecked to allow all enabled tools)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {blueprint.tools
                            .filter((t) => t.enabled)
                            .map((tool) => {
                              const checked = topic.allowedToolIds.includes(tool.id);
                              return (
                                <button
                                  key={tool.id}
                                  type="button"
                                  onClick={() => toggleTopicTool(topic, tool.id)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                                    checked
                                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                                      : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                                  }`}
                                >
                                  {tool.name}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MULTI-CHANNEL PUBLISHING (P2-3) */}
          {centerTab === 'channels' && (
            <div className="space-y-5">
              {/* Portal / Site Chat Widget */}
              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                      <Globe size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Portal &amp; Website Chat Widget
                      </h4>
                      <p className="text-[11px] text-zinc-500">
                        Allow external visitors on your Aurora Site or website to chat with this published agent.
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(channels.portalWidget?.enabled)}
                    onChange={(e) =>
                      onChange({
                        channels: {
                          ...channels,
                          portalWidget: { ...channels.portalWidget, enabled: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                </div>

                {channels.portalWidget?.enabled && (
                  <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          Widget Title
                        </label>
                        <input
                          type="text"
                          value={channels.portalWidget.title || ''}
                          onChange={(e) =>
                            onChange({
                              channels: {
                                ...channels,
                                portalWidget: { ...channels.portalWidget, title: e.target.value },
                              },
                            })
                          }
                          className="w-full px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          Allowed Origins (comma-separated, optional)
                        </label>
                        <input
                          type="text"
                          value={(channels.portalWidget.allowedOrigins || []).join(', ')}
                          onChange={(e) =>
                            onChange({
                              channels: {
                                ...channels,
                                portalWidget: {
                                  ...channels.portalWidget,
                                  allowedOrigins: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              },
                            })
                          }
                          placeholder="https://portal.example.com"
                          className="w-full px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                        Welcome Message
                      </label>
                      <input
                        type="text"
                        value={channels.portalWidget.welcomeMessage || ''}
                        onChange={(e) =>
                          onChange({
                            channels: {
                              ...channels,
                              portalWidget: {
                                ...channels.portalWidget,
                                welcomeMessage: e.target.value,
                              },
                            },
                          })
                        }
                        className="w-full px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-500">
                          Embed Snippet (requires agent status: Active)
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText('widget', publicWidgetSnippet)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          {copiedKey === 'widget' ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedKey === 'widget' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] text-zinc-700 dark:text-zinc-300 overflow-x-auto">
                        {publicWidgetSnippet}
                      </pre>
                    </div>
                  </div>
                )}
              </section>

              {/* Inbox & Service Desk Auto-Reply */}
              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Mail size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Inbox &amp; Service Desk Auto-Responder
                      </h4>
                      <p className="text-[11px] text-zinc-500">
                        Draft or auto-send replies when new messages arrive in Inbox or Service Desk.
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(channels.inboxAutoReply?.enabled)}
                    onChange={(e) =>
                      onChange({
                        channels: {
                          ...channels,
                          inboxAutoReply: {
                            ...channels.inboxAutoReply,
                            enabled: e.target.checked,
                          },
                        },
                      })
                    }
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                </div>

                {channels.inboxAutoReply?.enabled && (
                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Auto-send replies only when confidence is at least:
                      </span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {Math.round((channels.inboxAutoReply.autoSendAboveConfidence ?? 0.92) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="0.99"
                      step="0.01"
                      value={channels.inboxAutoReply.autoSendAboveConfidence ?? 0.92}
                      onChange={(e) =>
                        onChange({
                          channels: {
                            ...channels,
                            inboxAutoReply: {
                              ...channels.inboxAutoReply,
                              autoSendAboveConfidence: parseFloat(e.target.value),
                            },
                          },
                        })
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
              </section>

              {/* Developer API Snippet */}
              <section className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Code size={15} className="text-indigo-500" />
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                      Developer API Endpoint
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('api', apiRunSnippet)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {copiedKey === 'api' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedKey === 'api' ? 'Copied' : 'Copy cURL'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] text-zinc-700 dark:text-zinc-300 overflow-x-auto">
                  {apiRunSnippet}
                </pre>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
