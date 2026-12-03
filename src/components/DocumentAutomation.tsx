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
  X
} from 'lucide-react';
import { DocumentTemplate, ContentType } from '../types/platform';
import { DocumentService } from '../services/documentService';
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
import { BuilderLibraryGrid, BuilderLibraryCard } from './Builders/Common/BuilderLibraryCard';

const TYPE_CONFIG: Record<ContentType, { label: string; icon: any; color: string; bg: string; border: string; desc: string }> = {
  email: {
    label: 'Email',
    icon: Mail,
    color: 'text-indigo-400',
    bg: 'bg-indigo-500/10',
    border: 'border-indigo-500/20',
    desc: 'Automated notification emails, welcome sequences, and newsletters.'
  },
  letter: {
    label: 'Letter & PDF',
    icon: FileText,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    desc: 'Formal printable contracts, non-disclosure agreements, and invoices.'
  },
  page: {
    label: 'Site Page',
    icon: Globe,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    desc: 'Portal announcement layouts, knowledge snippets, and terms pages.'
  },
  message: {
    label: 'SMS & Message',
    icon: MessageSquare,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    desc: 'Short-form transactional SMS reminders and urgent system alerts.'
  }
};

export const DocumentAutomation = () => {
  const { tenant, isLoading: platformLoading } = usePlatform();
  const cacheKey = `templates_${tenant?.id || 'default'}`;
  const [templates, setTemplates] = useState<DocumentTemplate[]>(() => builderCache.get<DocumentTemplate[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | undefined>(undefined);
  const [selectedType, setSelectedType] = useState<ContentType>('letter');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTypeFilter, setActiveTypeFilter] = useState<'all' | ContentType>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'published' | 'drafts'>('all');
  const [templateToDelete, setTemplateToDelete] = useState<DocumentTemplate | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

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
    } catch (error) {
      console.error("Failed to load content", error);
      toast.error("Failed to load content items");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTypePicker = () => {
    setIsTypePickerOpen(true);
  };

  const handleSelectTypeToCreate = (type: ContentType) => {
    setSelectedType(type);
    setSelectedTemplate(undefined);
    setIsTypePickerOpen(false);
    setIsBuilderOpen(true);
  };

  const handleEdit = (template: DocumentTemplate) => {
    setSelectedTemplate(template);
    setSelectedType(template.type || 'letter');
    setIsBuilderOpen(true);
  };

  const handleDeleteClick = (tmpl: DocumentTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    setTemplateToDelete(tmpl);
  };

  const confirmDeleteTemplate = async () => {
    if (!templateToDelete) return;
    const tmpl = templateToDelete;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'DOCUMENT_TEMPLATE',
          itemId: tmpl.id,
          title: tmpl.name,
          subtitle: tmpl.description || `Content Item`,
          payload: tmpl
        });
      }
      await DocumentService.deleteTemplate(tenant?.id || 'default', tmpl.id).catch(() => {});
      toast.success('Content moved to Recycling Bin');
      setTemplates(prev => {
        const next = prev.filter(t => t.id !== tmpl.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (error) {
      console.error('Error deleting content:', error);
      toast.error('Failed to delete content');
    } finally {
      setIsDeleting(false);
      setTemplateToDelete(null);
    }
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter(t => {
      const itemType = t.type || 'letter';
      const matchesType = activeTypeFilter === 'all' || itemType === activeTypeFilter;
      if (!matchesType) return false;

      const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (t.metadata?.subject && t.metadata.subject.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;

      if (activeTab === 'published') return t.status === 'Published';
      if (activeTab === 'drafts') return t.status === 'Draft';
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
            You don't seem to be associated with a workspace. Please contact your administrator.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Content"
        description="Create and manage reusable emails, formal PDF letters, portal pages, and SMS notifications across Aurora."
        actions={
          <Button 
            onClick={handleOpenTypePicker} 
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Type & Search Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search content..."
              className="h-8 w-full sm:w-64 pl-8 pr-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 transition-all"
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
            {/* Content Type Filter Tabs */}
            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg overflow-x-auto no-scrollbar">
              <button
                onClick={() => setActiveTypeFilter('all')}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer',
                  activeTypeFilter === 'all'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                All Content
              </button>
              {(['email', 'letter', 'page', 'message'] as ContentType[]).map(type => {
                const cfg = TYPE_CONFIG[type];
                const Icon = cfg.icon;
                return (
                  <button
                    key={type}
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

            {/* Status Filter Tabs */}
            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              {(['all', 'published', 'drafts'] as const).map(tab => (
                <button
                  key={tab}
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

        {/* Loading State */}
        {loading ? (
          <BuilderLibraryGrid>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="h-[136px] rounded-xl bg-zinc-100 dark:bg-zinc-900/50 animate-pulse border border-zinc-200/60 dark:border-zinc-800/60"
              />
            ))}
          </BuilderLibraryGrid>
        ) : filteredTemplates.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={searchQuery || activeTypeFilter !== 'all' ? "No matching content found" : "No content items yet"}
            description={
              searchQuery || activeTypeFilter !== 'all' 
                ? "Try adjusting your search criteria or type filters." 
                : "Create your first email template, formal letter agreement, site page snippet, or SMS notification."
            }
            action={{
              label: 'Create',
              onClick: handleOpenTypePicker,
              icon: Plus
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredTemplates.map((tmpl) => {
              const itemType: ContentType = tmpl.type || 'letter';
              const cfg = TYPE_CONFIG[itemType] || TYPE_CONFIG.letter;
              const Icon = cfg.icon;

              return (
                <BuilderLibraryCard
                  key={tmpl.id}
                  onClick={() => handleEdit(tmpl)}
                  icon={<Icon size={16} className={cfg.color} />}
                  title={tmpl.name}
                  subtitle={cfg.label}
                  description={
                    tmpl.metadata?.subject
                      ? `Subj: ${tmpl.metadata.subject}`
                      : tmpl.description || `Configured ${cfg.label.toLowerCase()} template for automated dispatch.`
                  }
                  badge={
                    <span
                      className={cn(
                        'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                        tmpl.status === 'Published'
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20'
                          : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                      )}
                    >
                      {tmpl.status || 'Draft'}
                    </span>
                  }
                  actions={
                    <button
                      onClick={(e) => handleDeleteClick(tmpl, e)}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Content"
                    >
                      <Trash2 size={14} />
                    </button>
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

        {/* Content Type Selector Modal */}
        <NewContentModal
          isOpen={isTypePickerOpen}
          onClose={() => setIsTypePickerOpen(false)}
          onSelectType={handleSelectTypeToCreate}
        />

        {/* Delete Confirmation Modal */}
        <DeleteConfirmationModal
          isOpen={Boolean(templateToDelete)}
          onClose={() => setTemplateToDelete(null)}
          onConfirm={confirmDeleteTemplate}
          title="Delete Content"
          description="Are you sure you want to delete this content item? It will be moved to the Recycling Bin."
          itemName={templateToDelete?.name}
          isDeleting={isDeleting}
        />
      </div>
    </div>
  );
};
