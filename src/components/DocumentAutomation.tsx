import { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Trash2,
  Database,
  Mail,
  Globe,
  MessageSquare,
  Layers,
  X,
  Copy,
} from 'lucide-react';
import { DocumentTemplate, ContentType } from '../types/platform';
import { DocumentService, TemplateDependenciesResponse } from '../services/documentService';
import { TrashService } from '../services/trashService';
import { usePlatform } from '../hooks/usePlatform';
import { DocumentTemplateBuilder } from './DocumentTemplateBuilder';
import { Button } from './UI/Primitives';
import { toast } from 'sonner';
import { PageHeader } from './UI/PageHeader';
import { EmptyState } from './UI/EmptyState';
import { DeleteConfirmationModal } from './Common/DeleteConfirmationModal';
import { NewContentModal } from './Modals/NewContentModal';
import { builderCache } from '../utils/builderCache';
import { cn } from '../lib/utils';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from './Builders/Common/BuilderLibraryCard';

const TYPE_CONFIG: Record<
  ContentType,
  { label: string; icon: any; color: string; bg: string; border: string; desc: string }
> = {
  email: {
    label: 'Email',
    icon: Mail,
    color: 'text-indigo-500 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-500/10',
    border: 'border-indigo-200 dark:border-indigo-500/20',
    desc: 'Automated notification emails, welcome messages, and updates.',
  },
  letter: {
    label: 'Letter & PDF',
    icon: FileText,
    color: 'text-blue-500 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-500/10',
    border: 'border-blue-200 dark:border-blue-500/20',
    desc: 'Printable contracts, agreements, offer letters, and invoices.',
  },
  page: {
    label: 'Portal Page',
    icon: Globe,
    color: 'text-emerald-500 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-500/10',
    border: 'border-emerald-200 dark:border-emerald-500/20',
    desc: 'Portal announcements, knowledge articles, and terms pages.',
  },
  message: {
    label: 'SMS & Message',
    icon: MessageSquare,
    color: 'text-amber-500 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/10',
    border: 'border-amber-200 dark:border-amber-500/20',
    desc: 'Short transactional SMS reminders, push notifications, and alerts.',
  },
};

export const DocumentAutomation = () => {
  const { tenant, isLoading: platformLoading } = usePlatform();
  const cacheKey = `templates_${tenant?.id || 'default'}`;
  const [templates, setTemplates] = useState<DocumentTemplate[]>(
    () => builderCache.get<DocumentTemplate[]>(cacheKey) || []
  );
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | undefined>(undefined);
  const [selectedType, setSelectedType] = useState<ContentType>('letter');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTypeFilter, setActiveTypeFilter] = useState<'all' | ContentType>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'published' | 'drafts'>('all');
  const [templateToDelete, setTemplateToDelete] = useState<DocumentTemplate | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<TemplateDependenciesResponse | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  useEffect(() => {
    if (tenant) {
      loadTemplates();
    }
  }, [tenant]);

  const loadTemplates = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      if (tenant) {
        const tmpls = await DocumentService.getTemplates(tenant.id);
        setTemplates(tmpls);
        builderCache.set(cacheKey, tmpls);
      }
    } catch (error: any) {
      console.error('Failed to load templates', error);
      toast.error(error?.message || 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTypePicker = () => {
    setIsTypePickerOpen(true);
  };

  const handleSelectTypeToCreate = (type: ContentType, starter?: Partial<DocumentTemplate>) => {
    setSelectedType(type);
    setSelectedTemplate(starter ? (starter as DocumentTemplate) : undefined);
    setIsTypePickerOpen(false);
    setIsBuilderOpen(true);
  };

  const handleEdit = (template: DocumentTemplate) => {
    setSelectedTemplate(template);
    setSelectedType(template.type || 'letter');
    setIsBuilderOpen(true);
  };

  const handleDuplicate = async (tmpl: DocumentTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.id || duplicatingId) return;
    setDuplicatingId(tmpl.id);
    try {
      const copy = await DocumentService.duplicateTemplate(tenant.id, tmpl.id);
      toast.success(`Duplicated "${tmpl.name}"`);
      setTemplates((prev) => {
        const next = [copy, ...prev];
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (error: any) {
      console.error('Error duplicating template:', error);
      toast.error(error?.message || 'Failed to duplicate template');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDeleteClick = async (tmpl: DocumentTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    setTemplateToDelete(tmpl);
    setDeleteDeps(null);
    if (tenant?.id) {
      const deps = await DocumentService.getTemplateDependencies(tenant.id, tmpl.id);
      setDeleteDeps(deps);
    }
  };

  const confirmDeleteTemplate = async () => {
    if (!templateToDelete || !tenant?.id) return;
    const tmpl = templateToDelete;
    setIsDeleting(true);
    try {
      await DocumentService.deleteTemplate(tenant.id, tmpl.id);
      await TrashService.softDelete({
        tenantId: tenant.id,
        itemType: 'DOCUMENT_TEMPLATE',
        itemId: tmpl.id,
        title: tmpl.name,
        subtitle: tmpl.description || 'Content Template',
        payload: tmpl,
      }).catch(() => {});
      toast.success('Template moved to Recycling Bin');
      setTemplates((prev) => {
        const next = prev.filter((t) => t.id !== tmpl.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (error: any) {
      console.error('Error deleting template:', error);
      toast.error(error?.message || 'Failed to delete template');
    } finally {
      setIsDeleting(false);
      setTemplateToDelete(null);
      setDeleteDeps(null);
    }
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const itemType = t.type || 'letter';
      if (activeTypeFilter !== 'all' && itemType !== activeTypeFilter) return false;

      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q)) ||
        (t.metadata?.subject && t.metadata.subject.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      const statusLower = String(t.status || 'Draft').toLowerCase();
      if (activeTab === 'published') return statusLower === 'published';
      if (activeTab === 'drafts') return statusLower !== 'published';
      return true;
    });
  }, [templates, searchQuery, activeTypeFilter, activeTab]);

  if (isBuilderOpen) {
    return (
      <DocumentTemplateBuilder
        template={selectedTemplate}
        initialType={selectedType}
        onSave={() => {
          setIsBuilderOpen(false);
          loadTemplates();
        }}
        onCancel={() => setIsBuilderOpen(false)}
      />
    );
  }

  if (!tenant && !platformLoading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center space-y-4">
        <div className="p-6 bg-zinc-50 dark:bg-zinc-900/50 rounded-full">
          <Database className="text-zinc-300 dark:text-zinc-700" size={48} />
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-white">No Workspace Selected</h2>
          <p className="text-zinc-500 dark:text-zinc-400 max-w-sm mt-2">
            You are not associated with a workspace. Please contact your administrator.
          </p>
        </div>
      </div>
    );
  }

  const deleteWarningText =
    deleteDeps && (deleteDeps.totalDependencies > 0 || deleteDeps.generatedDocumentCount > 0)
      ? `This template is referenced by ${deleteDeps.totalDependencies} live asset(s)${
          deleteDeps.dependencies.length > 0
            ? ` (${deleteDeps.dependencies.map((d) => `${d.kind}: ${d.name}`).slice(0, 3).join(', ')})`
            : ''
        } and has ${deleteDeps.generatedDocumentCount} generated document(s). Deleting it may affect automated flows.`
      : 'Are you sure you want to delete this template? It will be moved to the Recycling Bin.';

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Content Studio"
        description="Create and manage reusable email, letter, portal page, and SMS templates across Aurora."
        actions={
          <Button
            onClick={handleOpenTypePicker}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>New Template</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates..."
              className="h-8 w-full sm:w-64 pl-8 pr-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 transition-all"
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTypeFilter('all')}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer',
                  activeTypeFilter === 'all'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                All Types
              </button>
              {(['email', 'letter', 'page', 'message'] as ContentType[]).map((type) => {
                const cfg = TYPE_CONFIG[type];
                const Icon = cfg.icon;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setActiveTypeFilter(type)}
                    className={cn(
                      'flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer',
                      activeTypeFilter === type
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    <Icon size={12} className={cfg.color} />
                    <span>{cfg.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              {(['all', 'published', 'drafts'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-all cursor-pointer',
                    activeTab === tab
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={FileText} label="Loading templates..." />
        ) : filteredTemplates.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={searchQuery || activeTypeFilter !== 'all' ? 'No matching templates' : 'No templates yet'}
            description={
              searchQuery || activeTypeFilter !== 'all'
                ? 'Try adjusting your search or filter selection.'
                : 'Create your first email, printable letter, portal page, or SMS template.'
            }
            action={{
              label: 'New Template',
              onClick: handleOpenTypePicker,
              icon: Plus,
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredTemplates.map((tmpl) => {
              const itemType: ContentType = tmpl.type || 'letter';
              const cfg = TYPE_CONFIG[itemType] || TYPE_CONFIG.letter;
              const Icon = cfg.icon;
              const isPublished = String(tmpl.status || 'Draft').toLowerCase() === 'published';

              return (
                <BuilderLibraryCard
                  key={tmpl.id}
                  onClick={() => handleEdit(tmpl)}
                  icon={<Icon size={16} className={cfg.color} />}
                  title={tmpl.name}
                  subtitle={cfg.label}
                  description={
                    tmpl.metadata?.subject
                      ? `Subject: ${tmpl.metadata.subject}`
                      : tmpl.description || `Reusable ${cfg.label.toLowerCase()} template.`
                  }
                  badge={
                    <span
                      className={cn(
                        'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                        isPublished
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20'
                          : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                      )}
                    >
                      {isPublished ? 'Published' : 'Draft'}
                    </span>
                  }
                  actions={
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => handleDuplicate(tmpl, e)}
                        disabled={duplicatingId === tmpl.id}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer disabled:opacity-40"
                        title="Duplicate template"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(tmpl, e)}
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete template"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  }
                  footerLeft={
                    <span className="font-mono">
                      v{tmpl.version || 1}
                      {tmpl.blocks && tmpl.blocks.length > 0 ? ` · ${tmpl.blocks.length} blocks` : ''}
                    </span>
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}

        <NewContentModal
          isOpen={isTypePickerOpen}
          onClose={() => setIsTypePickerOpen(false)}
          onSelectType={handleSelectTypeToCreate}
        />

        <DeleteConfirmationModal
          isOpen={Boolean(templateToDelete)}
          onClose={() => {
            setTemplateToDelete(null);
            setDeleteDeps(null);
          }}
          onConfirm={confirmDeleteTemplate}
          title="Delete Template"
          description={deleteWarningText}
          itemName={templateToDelete?.name}
          isDeleting={isDeleting}
        />
      </div>
    </div>
  );
};
