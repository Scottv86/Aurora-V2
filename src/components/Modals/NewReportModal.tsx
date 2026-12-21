import React, { useState } from 'react';
import {
  X,
  FileText,
  LayoutGrid,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Info,
  Layers,
  BarChart3,
} from 'lucide-react';
import { AuroraModal } from '../UI/AuroraModal';
import { AuroraSpinner } from '../UI/Primitives';

export interface ReportTemplateOption {
  id: string;
  name: string;
  description: string;
  config: any;
}

export interface NewReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBlank: () => void;
  onSelectTemplate: (template: ReportTemplateOption) => void;
  onGenerateAI: (prompt: string) => void;
  templates?: ReportTemplateOption[];
  generatingAI?: boolean;
}

export const NewReportModal: React.FC<NewReportModalProps> = ({
  isOpen,
  onClose,
  onSelectBlank,
  onSelectTemplate,
  onGenerateAI,
  templates = [],
  generatingAI = false,
}) => {
  const [view, setView] = useState<'choices' | 'templates' | 'ai'>('choices');
  const [searchQuery, setSearchQuery] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setView('choices');
      setSearchQuery('');
      setAiPrompt('');
    }
  }, [isOpen]);

  const filteredTemplates = templates.filter(t =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={onClose}
      className="max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[88vh]"
    >
      {/* Modal Header */}
      <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
              {view === 'templates'
                ? 'Report Templates'
                : view === 'ai'
                  ? 'Build with Aurora AI'
                  : 'Create New Report'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {view === 'templates'
                ? 'Start from a ready-made report layout and customize it in Report Studio.'
                : view === 'ai'
                  ? 'Describe what you want to measure and Aurora AI will build the report for you.'
                  : 'Choose how you would like to start your report.'}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body Content */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {view === 'choices' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Start Blank */}
            <div
              onClick={onSelectBlank}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between min-h-[210px]"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <FileText size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25 text-[11px] font-medium">
                    Blank Canvas
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Start Blank</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Begin with a clean canvas, connect any Aurora Module, Saved Query, or Connector, and design your visuals.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-emerald-600 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                <span>Open Report Studio</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>

            {/* 2. Choose from Template */}
            <div
              onClick={() => setView('templates')}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between min-h-[210px]"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <LayoutGrid size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/25 text-[11px] font-medium">
                    Prebuilt
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Use a Template</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Start with a prebuilt report for workforce overview, service desk performance, records activity, or automations.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-amber-600 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform">
                <span>Browse Templates</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>

            {/* 3. AI Dashboard Builder */}
            <div
              onClick={() => setView('ai')}
              className="group relative rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between min-h-[210px]"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Sparkles size={18} />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25 text-[11px] font-medium">
                    AI Powered
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Build with Aurora AI</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Describe what you want to track (e.g. "active cases by status this month") and Aurora AI will configure the data and visuals.
                  </p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Generate with AI</span>
                <ArrowRight size={14} className="ml-1.5" />
              </div>
            </div>
          </div>
        ) : view === 'templates' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={() => setView('choices')}
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>

              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                <input
                  type="text"
                  placeholder="Search report templates..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[52vh] overflow-y-auto pr-1 custom-scrollbar">
              {filteredTemplates.map((template) => (
                <div
                  key={template.id}
                  onClick={() => onSelectTemplate(template)}
                  className="rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm flex flex-col justify-between gap-4 transition-all cursor-pointer group"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <BarChart3 size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {template.name}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                        {template.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span className="flex items-center gap-1.5">
                      <Layers size={13} className="text-indigo-500 dark:text-indigo-400" />
                      {template.config?.widgets?.length || 0} Widgets
                    </span>
                    <div className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium group-hover:translate-x-0.5 transition-transform">
                      <span>Use Template</span>
                      <ArrowRight size={14} />
                    </div>
                  </div>
                </div>
              ))}

              {filteredTemplates.length === 0 && (
                <div className="col-span-2 text-center py-8 text-zinc-500 dark:text-zinc-400 text-xs">
                  No report templates match "{searchQuery}"
                </div>
              )}
            </div>
          </div>
        ) : (
          /* AI Architect View */
          <div className="space-y-4">
            <button
              onClick={() => setView('choices')}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Back to Options</span>
            </button>

            <div className="p-5 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Describe what you want to analyse
                </label>
                <textarea
                  placeholder="e.g. Create a workforce overview dashboard showing staff role distributions, team memberships, and active status..."
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 h-32 resize-none"
                  autoFocus
                />
              </div>

              <div className="p-3 bg-indigo-50/70 dark:bg-indigo-500/10 rounded-xl border border-indigo-200/70 dark:border-indigo-500/20 text-xs text-zinc-600 dark:text-zinc-300 leading-normal flex gap-2.5 items-start">
                <Info size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <span>Aurora AI will inspect your workspace Modules, People &amp; Organisations, and Saved Queries to configure the right visuals and filters automatically.</span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setView('choices')}
                  className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onGenerateAI(aiPrompt)}
                  disabled={generatingAI || !aiPrompt.trim()}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-semibold text-xs shadow-sm transition-colors cursor-pointer"
                >
                  {generatingAI ? (
                    <>
                      <AuroraSpinner size={15} />
                      <span>Building Report...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      <span>Generate Report</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
