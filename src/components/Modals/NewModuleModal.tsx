import React, { useState } from 'react';
import {
  X,
  Database,
  LayoutGrid,
  Cpu,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Layers
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useNewModuleModal } from '../../context/NewModuleModalContext';
import { MODULES } from '../../constants/modules';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { queryTemplateCatalog, getTemplateById, getCachedTemplateCatalog } from '../../services/templateService';
import { AuroraModal } from '../UI/AuroraModal';

export const NewModuleModal: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isOpen, closeNewModuleModal, view, setView } = useNewModuleModal();
  const { tenant } = usePlatform();
  const { session } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [dbTemplates, setDbTemplates] = useState<any[]>(() => {
    const cached = getCachedTemplateCatalog({ builderType: 'MODULE', includePayload: true }, tenant?.id);
    if (cached?.templates && cached.templates.length > 0) {
      return cached.templates
        .filter((t: any) => t.slug !== 'mod-people_org')
        .map((t: any) => {
          const payload = (t.payload || t.schemaPayload || {}) as any;
          const fields = payload.layout || payload.fields || [];
          return {
            id: t.slug.replace(/^mod-/, ''),
            slug: t.slug,
            name: t.name,
            description: t.description,
            category: t.category || payload.category || 'General',
            fields: fields,
            layout: fields,
            icon: payload.icon || undefined,
            schemaPayload: payload,
            payload: payload
          };
        });
    }
    return [];
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => dbTemplates.length === 0);

  // Auto-close modal once target route has mounted
  React.useEffect(() => {
    if (isOpen && (location.pathname.includes('/builder/') || location.pathname.includes('/ai-builder'))) {
      closeNewModuleModal();
    }
  }, [location.pathname, isOpen, closeNewModuleModal]);

  // Dynamically load module templates from database
  React.useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    const loadDbTemplates = async () => {
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await queryTemplateCatalog({ builderType: 'MODULE', includePayload: true }, token, tenant?.id);
        if (isMounted && res.templates && res.templates.length > 0) {
          const mapped = res.templates
            .filter((t: any) => t.slug !== 'mod-people_org')
            .map((t: any) => {
              const payload = (t.payload || t.schemaPayload || {}) as any;
              const fields = payload.layout || payload.fields || [];
              return {
                id: t.slug.replace(/^mod-/, ''),
                slug: t.slug,
                name: t.name,
                description: t.description,
                category: t.category || payload.category || 'General',
                fields: fields,
                layout: fields,
                icon: payload.icon || undefined,
                schemaPayload: payload,
                payload: payload
              };
            });
          setDbTemplates(mapped);
        }
      } catch (err) {
        console.error('Failed to load module templates from DB catalog:', err);
        if (isMounted && dbTemplates.length === 0) {
          const fallback = MODULES.filter(t => t.id !== 'people_org');
          setDbTemplates(fallback);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadDbTemplates();
    return () => {
      isMounted = false;
    };
  }, [isOpen, session?.access_token, tenant?.id]);

  const filteredTemplates = dbTemplates.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.category?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectTemplate = async (template: any) => {
    let payload = template.payload || template.schemaPayload;
    if (!payload || (!payload.layout?.length && !payload.fields?.length)) {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const full = await getTemplateById(template.slug || template.id, token, tenant?.id);
      if (full?.payload) {
        payload = full.payload;
      }
    }
    const { icon, isEnabled, ...serializableMod } = template;
    const modData = payload || serializableMod;
    const resolvedFields = (modData.layout?.length > 0 ? modData.layout : (modData.fields || []));
    
    closeNewModuleModal();
    navigate('/workspace/settings/builder/new', {
      state: {
        templateData: {
          name: template.name,
          description: template.description || '',
          category: template.category || modData.category || 'Custom',
          iconName: template.icon?.name || modData.iconName || 'Layers',
          type: modData.type || 'REGISTRY',
          fields: resolvedFields,
          layout: resolvedFields,
          tabs: modData.tabs || [],
          forms: modData.forms || [],
          connectorMappings: modData.connectorMappings || [],
          dataPopulationRules: modData.dataPopulationRules || [],
          workflows: modData.workflows || [],
          recordKeyPrefix: modData.recordKeyPrefix || '',
          recordKeySuffix: modData.recordKeySuffix || '',
          nextKeyNumber: modData.nextKeyNumber || 1,
          config: modData.config || {}
        }
      }
    });
    toast.success(`Loaded "${template.name}" template into builder draft`);
  };

  const handleStartBlank = () => {
    navigate('/workspace/settings/builder/new');
  };

  const handleStartAI = () => {
    closeNewModuleModal();
    navigate('/workspace/settings/platform-modules/solutions?mode=studio');
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={closeNewModuleModal}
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
              {view === 'templates' ? 'Module Templates' : 'Create New Module'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {view === 'templates'
                ? 'Choose a ready-to-use template to add to your workspace.'
                : 'Choose how you want to create your new module.'}
            </p>
          </div>
        </div>

        <button
          onClick={closeNewModuleModal}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body content */}
      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {view === 'choices' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Blank Canvas */}
            <div
              onClick={handleStartBlank}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Database size={20} />
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25 text-[11px] font-medium">
                    Manual
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    Start Blank
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Take total control. Build custom fields, schemas, and automation triggers step-by-step.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Start Blank Canvas</span>
                <ArrowRight size={14} className="ml-1" />
              </div>
            </div>

            {/* 2. Template Library */}
            <div
              onClick={() => setView('templates')}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <LayoutGrid size={20} />
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25 text-[11px] font-medium">
                    Prebuilt
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    Start from Template
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Select from industry blueprints (CRM, Support Tickets, Assets) and customize instantly.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Browse Templates</span>
                <ArrowRight size={14} className="ml-1" />
              </div>
            </div>

            {/* 3. AI Architect */}
            <div
              onClick={handleStartAI}
              className="group rounded-xl p-5 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Cpu size={20} />
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 text-[11px] font-medium">
                    AI Powered
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    Build with AI
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1">
                    Describe your workflow in plain English and let Aurora AI generate schema and forms for you.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Generate with AI</span>
                <ArrowRight size={14} className="ml-1" />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={() => setView('choices')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Back to Options</span>
              </button>

              {/* Search filter */}
              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                <input
                  type="text"
                  placeholder="Search templates..."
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

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="p-4 bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col justify-between gap-4 animate-pulse"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-2/3" />
                        <div className="h-3 bg-zinc-200/60 dark:bg-zinc-800/60 rounded w-full" />
                        <div className="h-3 bg-zinc-200/60 dark:bg-zinc-800/60 rounded w-4/5" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800">
                      <div className="h-3 bg-zinc-200/60 dark:bg-zinc-800/60 rounded w-24" />
                      <div className="h-7 bg-zinc-200 dark:bg-zinc-800 rounded-lg w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
                {filteredTemplates.map((template) => {
                  const TemplateIcon = template.icon || Layers;

                  return (
                    <div
                      key={template.id}
                      className="p-4 bg-zinc-50/70 dark:bg-zinc-950/50 hover:bg-white dark:hover:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm rounded-xl flex flex-col justify-between gap-4 transition-all"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <TemplateIcon size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{template.name}</h4>
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70">
                              {template.category || 'General'}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                            {template.description || 'Pre-configured module template with fields and actions.'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                          {(template as any).fields?.length || 0} fields preconfigured
                        </span>
                        <button
                          onClick={() => handleSelectTemplate(template)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Use Template</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {filteredTemplates.length === 0 && (
                  <div className="col-span-2 text-center py-8 text-zinc-500 dark:text-zinc-400 text-xs">
                    No templates match "{searchQuery}"
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AuroraModal>
  );
};
