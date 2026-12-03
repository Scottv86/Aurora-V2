import React, { useState } from 'react';
import {
  X,
  Bot,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Search
} from 'lucide-react';
import { AgentBlueprint } from '../../types/agent';
import { usePlatform } from '../../hooks/usePlatform';
import { queryTemplateCatalog, getTemplateById, getCachedTemplateCatalog } from '../../services/templateService';
import { AuroraModal } from '../UI/AuroraModal';

import { TEMPLATE_AGENTS } from '../../constants/agentTemplates';

export interface NewAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBlank: () => void;
  onSelectTemplate: (template: AgentBlueprint) => void;
}

export const NewAgentModal: React.FC<NewAgentModalProps> = ({
  isOpen,
  onClose,
  onSelectBlank,
  onSelectTemplate
}) => {
  const { tenant } = usePlatform();
  const [view, setView] = useState<'choices' | 'templates'>('choices');
  const [searchQuery, setSearchQuery] = useState('');
  const [templates, setTemplates] = useState<AgentBlueprint[]>(() => {
    const cached = getCachedTemplateCatalog({ builderType: 'AGENT', includePayload: true }, tenant?.id);
    if (cached?.templates && cached.templates.length > 0) {
      return cached.templates.map((t: any) => {
        const payload = (t.payload || t.schemaPayload) || {};
        return {
          id: t.id,
          name: t.name,
          roleTitle: t.category || payload.roleTitle || 'Specialist',
          description: t.description,
          status: 'ACTIVE' as const,
          version: t.version || 'v1.0.0',
          updatedAt: new Date().toISOString(),
          modelConfig: payload.modelConfig || { model: 'gemini-2.5-flash', temperature: 0.2 },
          systemInstructions: payload.systemInstructions || `You are ${t.name}.`,
          tools: payload.tools || [],
          guardrails: payload.guardrails || {},
          fewShotExamples: payload.fewShotExamples || [],
          knowledgeSources: payload.knowledgeSources || [],
          workforceMapping: payload.workforceMapping || { teamName: 'Operations', isAutonomous: true }
        };
      });
    }
    return TEMPLATE_AGENTS;
  });

  React.useEffect(() => {
    if (isOpen) {
      setView('choices');
      setSearchQuery('');

      queryTemplateCatalog({ builderType: 'AGENT', includePayload: true }, undefined, tenant?.id)
        .then(async (res) => {
          if (res.templates && res.templates.length > 0) {
            const loaded: AgentBlueprint[] = await Promise.all(
              res.templates.map(async (t) => {
                const full = await getTemplateById(t.id, undefined, tenant?.id);
                const payload = (full?.payload as any) || {};
                return {
                  id: t.id,
                  name: t.name,
                  roleTitle: t.category || payload.roleTitle || 'Specialist',
                  description: t.description,
                  status: 'ACTIVE' as const,
                  version: t.version || 'v1.0.0',
                  updatedAt: new Date().toISOString(),
                  modelConfig: payload.modelConfig || { model: 'gemini-2.5-flash', temperature: 0.2 },
                  systemInstructions: payload.systemInstructions || `You are ${t.name}.`,
                  tools: payload.tools || [],
                  guardrails: payload.guardrails || {},
                  fewShotExamples: payload.fewShotExamples || [],
                  knowledgeSources: payload.knowledgeSources || [],
                  workforceMapping: payload.workforceMapping || { teamName: 'Operations', isAutonomous: true }
                };
              })
            );
            setTemplates(loaded);
          }
        })
        .catch((err) => {
          console.warn('[NewAgentModal] Failed to load remote agent templates, using local fallback:', err);
        });
    }
  }, [isOpen, tenant?.id]);

  const filteredTemplates = templates.filter(t =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.roleTitle || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Bot size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              {view === 'templates' ? 'Agent Template Library' : 'Create Autonomous Agent'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {view === 'templates'
                ? 'Select a pre-configured AI coworker archetype to customize in the studio.'
                : 'Choose how you want to initiate your new digital coworker.'}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {view === 'choices' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Start Blank Agent */}
            <div
              onClick={onSelectBlank}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3.5">
                  <Sparkles size={20} />
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  Build with Agent Architect
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Start with a blank canvas and use conversational AI co-pilot in the 3-pane Studio to construct persona, tools, and guardrails.
                </p>
              </div>

              <div className="mt-5 flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Launch Studio</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Choose Template */}
            <div
              onClick={() => setView('templates')}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3.5">
                  <Bot size={20} />
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  Choose Pre-Built Template
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Pick a specialized agent archetype (Financial Disputes, Support Triage, SOP Compliance) with pre-wired tools and safety rules.
                </p>
              </div>

              <div className="mt-5 flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Browse Templates</span>
                <ArrowRight size={14} />
              </div>
            </div>
          </div>
        ) : (
          /* Templates View */
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={() => setView('choices')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>
              <div className="relative w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search agent templates..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 max-h-96 overflow-y-auto pr-1 custom-scrollbar">
              {filteredTemplates.map((template) => (
                <div
                  key={template.id}
                  onClick={() => onSelectTemplate(template)}
                  className="p-4 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer group flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {template.name}
                        </h4>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70">
                          {template.modelConfig.model}
                        </span>
                      </div>
                      <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">
                        {template.roleTitle}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                        {template.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium opacity-0 group-hover:opacity-100 transition-all shrink-0 cursor-pointer"
                  >
                    Use Template
                  </button>
                </div>
              ))}

              {filteredTemplates.length === 0 && (
                <div className="text-center py-8 text-zinc-500 dark:text-zinc-400 text-xs">
                  No agent templates match "{searchQuery}"
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
