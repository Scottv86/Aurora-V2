import { useState, useEffect } from 'react';
import { usePlatform } from '../../../hooks/usePlatform';
import { Search, Plus, BookOpen, Trash2, Edit2, CheckCircle, Tag, FileText, ArrowRight, X } from 'lucide-react';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../../../components/UI/AuroraModal';
import { PageLoader } from '../../../components/UI/PageLoader';
import { cn } from '../../../lib/utils';
import { toast } from 'sonner';

export interface KBArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  lastUpdated: string;
}

const DEFAULT_ARTICLES: KBArticle[] = [
  {
    id: 'kb-1',
    title: 'HR Operations & Employee Handbook',
    category: 'Operations',
    content: `Aurora Operations & Employee Policy Guidelines:
1. Working Hours: Core operational hours are 9:00 AM to 5:00 PM local time. Remote work is fully supported based on role arrangement.
2. Benefits & Paid Time Off: Standard employees receive 20 days of annual leave and 10 days of sick leave. Leave requests must be submitted through the Workforce hub at least 5 business days in advance.
3. Payroll: Processed monthly on the 25th. If the 25th falls on a weekend, payment is disbursed on the preceding Friday.
4. Business Expense Reimbursement: All business-related expenses must be submitted via the Finance module with matching receipts within 30 days of the transaction.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-2',
    title: 'Aurora Platform API & Schema Specifications',
    category: 'Engineering',
    content: `Technical documentation for the Aurora Operating Platform:
1. REST API Base URL: http://localhost:3001/api
2. Authentication: Calls must contain the "Authorization: Bearer <token>" header. Developers should generate API keys in Settings > API.
3. Tenant Context: All tenant-specific data operations require the "x-tenant-id" header.
4. Record Schemas: Modules define data collections. Every record contains a JSON "data" object matching the module fields layout. System triggers automatically execute calculation rules and SLA deadline timers upon record creation or updates.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-3',
    title: 'Customer Support Escalation SOP',
    category: 'Customer Success',
    content: `Standard Operating Procedures (SOP) for Customer Care:
1. SLA Tiers: Response times are graded by priority:
   - Priority 1 (System Outage): 2 hours.
   - Priority 2 (Severe Degradation): 8 hours.
   - Priority 3 (General Query): 24 hours.
2. Escalation Matrix: If a ticket is unresolved within 50% of its SLA timeframe, automatically escalate to the Team Lead.
3. Refunds and Billing adjustments: Support staff can approve refunds up to $50. Adjustments above $50 require written authorization from the Finance Manager.`,
    lastUpdated: new Date().toLocaleDateString()
  },
  {
    id: 'kb-4',
    title: 'Business Development & Pricing Playbook',
    category: 'Sales',
    content: `Aurora Product Offering & Licensing structures:
1. Subscription Tiers:
   - Standard Seat: $29/user/month. Access to basic modules and personal assistant features.
   - Developer Seat: $79/user/month. Access to custom module builder, formula engine, and workflow designer.
   - AI Agent Seat: $19/agent/month. Provisioning rate for digital coworkers.
2. Value Proposition: Aurora unifies CRM, project tracking, custom logic builder, and AI automations in a single secure environment, reducing software spend by up to 40%.`,
    lastUpdated: new Date().toLocaleDateString()
  }
];

const CUSTOM_CATEGORY_VALUE = '__custom__';

export const KnowledgeBaseSettings = () => {
  const { tenant } = usePlatform();
  const [articles, setArticles] = useState<KBArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeTab, setActiveTab] = useState('index');

  // Editor State
  const [activeArticle, setActiveArticle] = useState<KBArticle | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [editContent, setEditContent] = useState('');

  // Delete confirmation modal state
  const [articleToDelete, setArticleToDelete] = useState<KBArticle | null>(null);

  // Load articles from PostgreSQL API on mount/tenant change
  useEffect(() => {
    if (!tenant?.id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const fetchArticles = async () => {
      setLoading(true);
      try {
        const token = (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
        const res = await fetch(`http://127.0.0.1:3001/api/data/knowledge`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant.id
          }
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data) && data.length > 0) {
            setArticles(data);
            return;
          }
        }
      } catch (e) {
        console.warn('Failed to load KB articles from server, falling back to local cache:', e);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }

      if (cancelled) return;

      // Offline fallback
      const storageKey = `aurora_kb_articles_${tenant.id}`;
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        try {
          setArticles(JSON.parse(stored));
        } catch {
          setArticles(DEFAULT_ARTICLES);
        }
      } else {
        setArticles(DEFAULT_ARTICLES);
      }
    };
    fetchArticles();
    return () => {
      cancelled = true;
    };
  }, [tenant?.id]);

  const saveArticlesToStorage = async (newArticles: KBArticle[]) => {
    if (!tenant?.id) return;
    setArticles(newArticles);

    // Save to PostgreSQL backend
    try {
      const token = (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
      await fetch(`http://127.0.0.1:3001/api/data/knowledge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({ articles: newArticles })
      });
    } catch (e) {
      console.warn('Failed to save KB articles to backend, saving locally:', e);
    }

    // Local cache update
    const storageKey = `aurora_kb_articles_${tenant.id}`;
    localStorage.setItem(storageKey, JSON.stringify(newArticles));
  };

  const existingCategories = Array.from(new Set(articles.map(a => a.category).filter(Boolean)));
  const categories = ['All', ...existingCategories];

  const filteredArticles = articles.filter(art => {
    const matchesSearch = art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          art.content.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || art.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleSelectArticle = (art: KBArticle) => {
    setActiveArticle(art);
    setEditTitle(art.title);
    setEditCategory(art.category);
    setUseCustomCategory(false);
    setEditContent(art.content);
    setIsEditing(false);
  };

  const handleStartCreate = (presetCategory?: string) => {
    setActiveArticle(null);
    setEditTitle('');
    const initialCategory = presetCategory || existingCategories[0] || '';
    setEditCategory(initialCategory);
    setUseCustomCategory(!initialCategory);
    setEditContent('');
    setIsEditing(true);
  };

  const handleStartEdit = (art: KBArticle) => {
    setActiveArticle(art);
    setEditTitle(art.title);
    setEditCategory(art.category);
    setUseCustomCategory(!existingCategories.includes(art.category));
    setEditContent(art.content);
    setIsEditing(true);
  };

  const handleSave = () => {
    if (!editTitle.trim()) {
      toast.error('Article Title is required.');
      return;
    }
    if (!editCategory.trim()) {
      toast.error('Article Category is required.');
      return;
    }
    if (!editContent.trim()) {
      toast.error('Article Content is required.');
      return;
    }

    let newArticles = [...articles];
    if (activeArticle) {
      const updatedArticle: KBArticle = {
        ...activeArticle,
        title: editTitle.trim(),
        category: editCategory.trim(),
        content: editContent,
        lastUpdated: new Date().toLocaleDateString()
      };
      newArticles = articles.map(a => a.id === activeArticle.id ? updatedArticle : a);
      setActiveArticle(updatedArticle);
      toast.success('Article updated successfully.');
    } else {
      const newArt: KBArticle = {
        id: `kb-${Date.now()}`,
        title: editTitle.trim(),
        category: editCategory.trim(),
        content: editContent,
        lastUpdated: new Date().toLocaleDateString()
      };
      newArticles.push(newArt);
      setActiveArticle(newArt);
      toast.success('Article created successfully.');
    }

    saveArticlesToStorage(newArticles);
    setIsEditing(false);
  };

  const handleConfirmDelete = () => {
    if (!articleToDelete) return;
    const newArticles = articles.filter(a => a.id !== articleToDelete.id);
    saveArticlesToStorage(newArticles);
    if (activeArticle?.id === articleToDelete.id) {
      setActiveArticle(null);
    }
    setIsEditing(false);
    setArticleToDelete(null);
    toast.success('Article deleted successfully.');
  };

  const subNavItems: SettingsSubNavItem[] = [
    {
      id: 'index',
      label: 'Knowledge index',
      icon: BookOpen,
      description: 'Documentation & SOPs',
      badge: articles.length,
    },
    {
      id: 'categories',
      label: 'Categories & tags',
      icon: Tag,
      description: 'Taxonomy grouping',
      badge: existingCategories.length,
    },
  ];

  return (
    <SettingsSubNavLayout
      title="Knowledge Base"
      description="Central repository for institutional knowledge, documentation, training materials, and AI agent reference context."
      icon={BookOpen}
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleStartCreate()}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <Plus size={14} /> Create article
          </button>
        </div>
      }
    >
      {loading ? (
        <PageLoader
          variant="panel"
          icon={BookOpen}
          label="Loading knowledge base..."
          className="rounded-xl border border-zinc-200/80 dark:border-zinc-800"
        />
      ) : activeTab === 'categories' ? (
        <div className="w-full space-y-5 text-left">
          <div className={cn(CONFIGURE_CARD, 'p-5')}>
            <ConfigureCardHeader
              icon={<Tag size={16} />}
              tone="indigo"
              title="Knowledge categories"
              description="Organize articles into logical collections for faster discovery and scoped AI context retrieval."
              actions={
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {existingCategories.length} {existingCategories.length === 1 ? 'category' : 'categories'} · {articles.length} {articles.length === 1 ? 'article' : 'articles'}
                </span>
              }
            />
          </div>

          {existingCategories.length === 0 ? (
            <div className={cn(CONFIGURE_CARD, 'p-10 flex flex-col items-center justify-center text-center space-y-3')}>
              <div className="w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 flex items-center justify-center text-zinc-400">
                <Tag size={18} />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No categories yet</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Create your first knowledge article to automatically establish its category.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleStartCreate()}
                className={CONFIGURE_PRIMARY_BTN}
              >
                <Plus size={14} /> Create article
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {existingCategories.map(cat => {
                const catArticles = articles.filter(a => a.category === cat);
                return (
                  <div
                    key={cat}
                    className={cn(CONFIGURE_CARD, 'p-5 flex flex-col justify-between gap-4')}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg border border-indigo-200/70 dark:border-indigo-500/25 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <Tag size={14} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                              {cat}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {catArticles.length} {catArticles.length === 1 ? 'article' : 'articles'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStartCreate(cat)}
                          className={CONFIGURE_SECONDARY_BTN}
                        >
                          <Plus size={13} /> Add
                        </button>
                      </div>

                      <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                        {catArticles.slice(0, 3).map(art => (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => {
                              setSelectedCategory(cat);
                              handleSelectArticle(art);
                              setActiveTab('index');
                            }}
                            className="w-full flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <FileText size={13} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200 truncate">
                                {art.title}
                              </span>
                            </span>
                            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                              {art.lastUpdated}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat);
                          setActiveTab('index');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                      >
                        Browse in index <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-5 min-h-[60vh]">
          {/* Sidebar List */}
          <div className="w-full lg:w-88 flex flex-col gap-4 shrink-0">
            <div className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Knowledge index</h3>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {filteredArticles.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartCreate()}
                  className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                  title="Create article"
                  aria-label="Create article"
                >
                  <Plus size={14} />
                </button>
              </div>

              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 pointer-events-none"
                  size={14}
                />
                <input
                  type="text"
                  placeholder="Search articles..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'pl-8 pr-8')}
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

              {/* Category filter pills */}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {categories.map(cat => {
                  const isSelected = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer border',
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-zinc-50 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Article List Card */}
            <div className={cn(CONFIGURE_CARD, 'flex-1 p-3 overflow-y-auto max-h-[540px] custom-scrollbar')}>
              <div className="space-y-2">
                {filteredArticles.length === 0 ? (
                  <div className="text-center py-10 px-4 space-y-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      No articles match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                      }}
                      className={CONFIGURE_SECONDARY_BTN}
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  filteredArticles.map(art => {
                    const isActive = activeArticle?.id === art.id;
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => handleSelectArticle(art)}
                        className={cn(
                          'w-full p-3.5 rounded-xl border text-left transition-colors cursor-pointer',
                          isActive
                            ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-500/40'
                            : 'bg-white dark:bg-zinc-900/60 border-zinc-200/70 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/60 dark:border-indigo-500/20 px-2 py-0.5 rounded-full truncate">
                            {art.category}
                          </span>
                          <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                            {art.lastUpdated}
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-2 truncate">
                          {art.title}
                        </h4>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                          {art.content}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Article Viewer */}
          <div className="flex-1 flex flex-col min-w-0">
            {!activeArticle ? (
              <div
                className={cn(
                  CONFIGURE_CARD,
                  'flex-1 p-10 flex flex-col items-center justify-center text-center space-y-4 min-h-[450px]'
                )}
              >
                <div className="w-12 h-12 rounded-xl border border-indigo-200/70 dark:border-indigo-500/25 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <BookOpen size={22} />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No article selected</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Select an article from the index on the left to read or edit it, or create a new article to build your knowledge base.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartCreate()}
                  className={CONFIGURE_PRIMARY_BTN}
                >
                  <Plus size={14} /> Create article
                </button>
              </div>
            ) : (
              <div
                className={cn(
                  CONFIGURE_CARD,
                  'flex-1 p-6 min-h-[450px] flex flex-col space-y-5 text-left'
                )}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-zinc-200/80 dark:border-zinc-800">
                  <div className="min-w-0 space-y-2">
                    <span className="inline-flex items-center text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/60 dark:border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                      {activeArticle.category}
                    </span>
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-white tracking-tight">
                      {activeArticle.title}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Last updated on {activeArticle.lastUpdated}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(activeArticle)}
                      className={CONFIGURE_SECONDARY_BTN}
                    >
                      <Edit2 size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setArticleToDelete(activeArticle)}
                      className="h-8 px-3.5 rounded-full bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>

                {/* Article Content */}
                <div className="flex-1 whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed font-sans">
                  {activeArticle.content}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Article Modal */}
      <AuroraModal
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        className="max-w-2xl"
      >
        <AuroraModalHeader
          title={activeArticle ? 'Edit article' : 'Create article'}
          subtitle={
            activeArticle
              ? 'Update documentation content and category metadata.'
              : 'Add a new SOP, policy guide, or technical reference to your knowledge base.'
          }
          icon={activeArticle ? <Edit2 size={16} /> : <BookOpen size={16} />}
          tone="indigo"
          onClose={() => setIsEditing(false)}
        />

        <div className="p-6 space-y-4 overflow-y-auto max-h-[70vh] text-left">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Article title
              </label>
              <input
                type="text"
                placeholder="e.g. Server Access SOP"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className={CONFIGURE_INPUT}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Category
              </label>
              {existingCategories.length > 0 && !useCustomCategory ? (
                <select
                  value={existingCategories.includes(editCategory) ? editCategory : CUSTOM_CATEGORY_VALUE}
                  onChange={(e) => {
                    if (e.target.value === CUSTOM_CATEGORY_VALUE) {
                      setUseCustomCategory(true);
                      setEditCategory('');
                    } else {
                      setEditCategory(e.target.value);
                    }
                  }}
                  className={CONFIGURE_SELECT}
                >
                  {existingCategories.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value={CUSTOM_CATEGORY_VALUE}>+ New category...</option>
                </select>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Operations"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className={CONFIGURE_INPUT}
                  />
                  {existingCategories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomCategory(false);
                        setEditCategory(existingCategories[0] || '');
                      }}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Existing
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
              Content body
            </label>
            <textarea
              className="w-full min-h-[240px] p-3.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors resize-y leading-relaxed"
              placeholder="Write structured guidelines, procedures, or schema specifications here..."
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
            />
          </div>
        </div>

        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={AURORA_MODAL_PRIMARY_BTN}
          >
            <CheckCircle size={14} /> Save article
          </button>
        </AuroraModalFooter>
      </AuroraModal>

      {/* Delete Article Confirmation Modal */}
      <AuroraModal
        isOpen={Boolean(articleToDelete)}
        onClose={() => setArticleToDelete(null)}
        className="max-w-md"
      >
        <AuroraModalHeader
          title="Delete article"
          subtitle="This action cannot be undone."
          icon={<Trash2 size={16} />}
          tone="rose"
          onClose={() => setArticleToDelete(null)}
        />
        <div className="p-6 text-left">
          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            Are you sure you want to permanently delete{' '}
            <span className="font-semibold text-zinc-900 dark:text-white">
              {articleToDelete?.title}
            </span>
            ? It will be removed from both your workspace knowledge base and AI reference context.
          </p>
        </div>
        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setArticleToDelete(null)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            className={AURORA_MODAL_DANGER_BTN}
          >
            <Trash2 size={14} /> Delete article
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </SettingsSubNavLayout>
  );
};
