import React, { useState } from 'react';
import {
  X,
  FileText,
  LayoutGrid,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Database,
  Wand2,
  Cpu,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { generateFormWithAI } from '../../services/aiService';
import { queryTemplateCatalog, getCachedTemplateCatalog } from '../../services/templateService';
import { toast } from 'sonner';
import { AuroraModal } from '../UI/AuroraModal';

import { FormTemplateItem, FORM_TEMPLATES } from '../../constants/formTemplates';
import { AuroraSpinner } from '../UI/Primitives';
export type { FormTemplateItem };

export interface NewFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBlank: () => void;
  onSelectTemplate: (template: FormTemplateItem) => void;
  onSelectModule: (module: any) => void;
  onSelectAIGenerated: (form: any) => void;
}

export const NewFormModal: React.FC<NewFormModalProps> = ({
  isOpen,
  onClose,
  onSelectBlank,
  onSelectTemplate,
  onSelectModule,
  onSelectAIGenerated
}) => {
  const { modules, tenant } = usePlatform();
  const [view, setView] = useState<'choices' | 'templates' | 'modules' | 'ai_prompt'>('choices');
  const [searchQuery, setSearchQuery] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [templates, setTemplates] = useState<FormTemplateItem[]>(() => {
    const cached = getCachedTemplateCatalog({ builderType: 'FORM', includePayload: true });
    if (cached?.templates && cached.templates.length > 0) {
      return cached.templates.map(t => {
        const payload = (t.payload || t.schemaPayload) || {};
        return {
          id: t.id,
          name: t.name,
          category: t.category,
          description: t.description,
          icon: FileText,
          fieldsCount: payload.layout?.length || 4,
          schema: payload
        };
      });
    }
    return FORM_TEMPLATES;
  });

  React.useEffect(() => {
    if (isOpen) {
      setView('choices');
      setSearchQuery('');
      setAiPrompt('');
      setIsGeneratingAI(false);

      // Load form templates dynamically from DB catalog with fallback (payload already included)
      queryTemplateCatalog({ builderType: 'FORM', includePayload: true }, undefined, tenant?.id)
        .then((res) => {
          if (res.templates && res.templates.length > 0) {
            const loaded: FormTemplateItem[] = res.templates.map((t: any) => {
              const payload = t.payload || { layout: [] };
              const count =
                Array.isArray(payload.fields) && payload.fields.length > 0
                  ? payload.fields.length
                  : Array.isArray(payload.layout)
                    ? payload.layout.length
                    : 4;
              return {
                id: t.id,
                name: t.name,
                category: t.category,
                description: t.description,
                icon: FileText,
                fieldsCount: count,
                schema: payload,
              };
            });
            setTemplates(loaded);
          }
        })
        .catch((err) => {
          console.warn('[NewFormModal] Failed to fetch remote templates, using local fallback:', err);
        });
    }
  }, [isOpen, tenant?.id]);

  const filteredTemplates = templates.filter(t =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const availableModules = (modules || []).filter((m: any) => {
    if (!m || !m.name) return false;
    if (m.type === 'PAGE' || m.type === 'SYSTEM' || m.category === 'Workspace Pages') return false;
    if (m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
    if (m.enabled === false) return false;
    return true;
  });

  const filteredModules = availableModules.filter((m: any) =>
    (m.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.category || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleGenerateWithAI = async () => {
    if (!aiPrompt.trim()) {
      toast.error('Please enter a description for your form.');
      return;
    }

    setIsGeneratingAI(true);
    try {
      toast.info('Building your form with AI...');
      const generated = await generateFormWithAI(aiPrompt);
      toast.success(`Form "${generated.name}" created with ${generated.schema.layout.length} fields!`);
      onSelectAIGenerated(generated);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate form with AI');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Modal Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              {view === 'templates' && 'Form Template Library'}
              {view === 'modules' && 'Generate Form from Module'}
              {view === 'ai_prompt' && 'Generate Form with AI'}
              {view === 'choices' && 'Create Form'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {view === 'templates' && 'Pick a ready-to-use template and customize it in Form Studio.'}
              {view === 'modules' && 'Choose an active Module to create an intake form using its fields.'}
              {view === 'ai_prompt' && 'Describe what you want to collect in plain English and let AI build the form.'}
              {view === 'choices' && 'Choose how you want to start your new form.'}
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

      {/* Modal Content Views */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {view === 'choices' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Choice 1: Blank Form */}
            <div
              onClick={onSelectBlank}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-700 dark:text-zinc-200 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 transition-colors">
                  <FileText size={20} />
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mt-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  Blank Form
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Start with an empty canvas and build custom fields and layouts step-by-step.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-5 group-hover:translate-x-0.5 transition-transform">
                <span>Start blank</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Choice 2: Pre-built Templates */}
            <div
              onClick={() => setView('templates')}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/25 flex items-center justify-center text-violet-600 dark:text-violet-400">
                    <LayoutGrid size={20} />
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-500/25">
                    {templates.length}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mt-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  From Template
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Choose from ready-to-use templates for contacts, support requests, and surveys.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-5 group-hover:translate-x-0.5 transition-transform">
                <span>Templates</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Choice 3: Generate from Module */}
            <div
              onClick={() => setView('modules')}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Database size={20} />
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                    {availableModules.length}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mt-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  From Module
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Import fields and intake layout automatically from an existing workspace module.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-5 group-hover:translate-x-0.5 transition-transform">
                <span>Pick module</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Choice 4: Generate with AI */}
            <div
              onClick={() => setView('ai_prompt')}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Cpu size={20} />
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                    AI
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white mt-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  Build with AI
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Describe your form in plain English and let Aurora AI generate the schema and fields for you.
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-5 group-hover:translate-x-0.5 transition-transform">
                <span>Generate AI</span>
                <ArrowRight size={14} />
              </div>
            </div>
          </div>
        ) : view === 'templates' ? (
          <div>
            {/* Top Bar for Templates view */}
            <div className="flex items-center justify-between gap-4 mb-5">
              <button
                onClick={() => setView('choices')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>

              {/* Search box */}
              <div className="relative w-full max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search form templates..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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

            {/* Templates Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTemplates.map((template) => {
                const IconComp = template.icon || FileText;
                return (
                  <div
                    key={template.id}
                    onClick={() => onSelectTemplate(template)}
                    className="group p-4 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                          <IconComp size={18} />
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70">
                          {template.fieldsCount} Fields
                        </span>
                      </div>

                      <div className="mt-3">
                        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                          {template.category}
                        </span>
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mt-0.5">
                          {template.name}
                        </h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          {template.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-4 group-hover:translate-x-0.5 transition-transform">
                      <span>Use this template</span>
                      <ArrowRight size={13} />
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredTemplates.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">No templates match "{searchQuery}"</p>
              </div>
            )}
          </div>
        ) : view === 'modules' ? (
          <div>
            {/* Top Bar for Modules view */}
            <div className="flex items-center justify-between gap-4 mb-5">
              <button
                onClick={() => setView('choices')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>

              {/* Search box */}
              <div className="relative w-full max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search workspace modules..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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

            {/* Modules Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredModules.map((mod: any) => {
                const layout = mod.layout || mod.config?.layout || [];
                const fieldCount = Array.isArray(layout) ? layout.length : 0;
                return (
                  <div
                    key={mod.id}
                    onClick={() => onSelectModule(mod)}
                    className="group p-4 rounded-xl bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                          <Database size={18} />
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70">
                          {fieldCount} Module Fields
                        </span>
                      </div>

                      <div className="mt-3">
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          {mod.category || 'Custom Module'}
                        </span>
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mt-0.5">
                          {mod.name}
                        </h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          {mod.description || `Generate a form intake layout bound to the ${mod.name} module schema.`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-4 group-hover:translate-x-0.5 transition-transform">
                      <span>Generate form from {mod.name}</span>
                      <ArrowRight size={13} />
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredModules.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {availableModules.length === 0 ? 'No active custom modules found in workspace.' : `No modules match "${searchQuery}"`}
                </p>
              </div>
            )}
          </div>
        ) : (
          /* VIEW 4: AI PROMPT */
          <div className="space-y-4">
            <button
              onClick={() => setView('choices')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Back to Options</span>
            </button>

            <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold">
                <Wand2 size={15} />
                <span>Describe Your Form Requirements</span>
              </div>

              <textarea
                rows={4}
                placeholder="e.g. Create a vendor onboarding form with banking details, tax ID, company registration, primary contact, and service category..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="w-full p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
              />

              {/* Example Suggestion Chips */}
              <div className="space-y-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Example prompts:</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Vendor Onboarding & Tax Details Form',
                    'IT Equipment Checkout & Asset Tagging',
                    'Job Candidate Interview Evaluation Form',
                    'Patient Intake & Medical History Survey',
                    'Event Sponsorship Application'
                  ].map((prompt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setAiPrompt(prompt)}
                      className="px-3 py-1 bg-white dark:bg-zinc-900 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-zinc-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleGenerateWithAI}
                  disabled={isGeneratingAI || !aiPrompt.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isGeneratingAI ? <AuroraSpinner size={15} /> : <Sparkles size={15} />}
                  <span>{isGeneratingAI ? 'Generating Form with AI...' : 'Generate Form with AI'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
