import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Icons from 'lucide-react';
import {
  Trash2,
  Plus,
  Layout,
  Search,
  X,
  Copy,
  Pin,
  AlertTriangle,
  Home,
} from 'lucide-react';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button, AuroraSpinner } from '../../components/UI/Primitives';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { cn, slugify } from '../../lib/utils';
import { EmptyState } from '../../components/UI/EmptyState';
import { API_BASE_URL } from '../../config';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { PAGE_STARTER_TEMPLATES, PageStarterTemplate } from '../../components/Pages/widgetCatalog';

const COMMON_ICONS = [
  'LayoutDashboard',
  'ClipboardList',
  'Layers',
  'Boxes',
  'Globe',
  'BarChart3',
  'ShieldCheck',
  'Inbox',
  'BookOpen',
  'Users',
];

export const PagesManagementPage = () => {
  const navigate = useNavigate();
  const { tenant, modules, refreshModules, updateTenant, isLoading, user, isDeveloper } = usePlatform();
  const { session, isSuperAdmin } = useAuth();

  const canManagePages =
    isDeveloper ||
    isSuperAdmin ||
    user?.isSuperAdmin === true ||
    user?.role === 'TENANT_ADMIN' ||
    user?.role?.toLowerCase() === 'admin' ||
    user?.licenceType === 'Developer';

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [pageToDelete, setPageToDelete] = useState<any | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<any | null>(null);
  const [loadingDeps, setLoadingDeps] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPageName, setNewPageName] = useState('');
  const [newPageDescription, setNewPageDescription] = useState('');
  const [newPageIcon, setNewPageIcon] = useState('LayoutDashboard');
  const [selectedTemplate, setSelectedTemplate] = useState<PageStarterTemplate['id']>('blank');
  const [creating, setCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'custom' | 'home'>('all');

  const getAuthHeaders = (): Record<string, string> => {
    const token = (import.meta as any).env?.VITE_DEV_TOKEN || session?.access_token;
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tenant?.id ? { 'x-tenant-id': tenant.id } : {}),
    };
  };

  // All workspace pages (unfiltered) for accurate duplicate detection & home selector
  const allPages = useMemo(
    () => (modules || []).filter((mod: any) => mod.type === 'PAGE'),
    [modules]
  );

  // Filtered workspace pages for display
  const pages = useMemo(() => {
    return allPages.filter((mod: any) => {
      const isHome = tenant?.workspaceSettings?.homePageId === mod.id;
      if (activeTab === 'home' && !isHome) return false;
      if (activeTab === 'custom' && isHome) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          mod.name?.toLowerCase().includes(q) ||
          mod.config?.description?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allPages, tenant?.workspaceSettings?.homePageId, activeTab, searchQuery]);

  const handleSetHomePage = async (pageId: string) => {
    if (!canManagePages) return;
    try {
      if (pageId) {
        const res = await fetch(`${API_BASE_URL}/api/pages/${pageId}/set-home`, {
          method: 'POST',
          headers: getAuthHeaders(),
        });
        if (!res.ok) throw new Error('Failed to update default home page');
      }
      const currentWorkspaceSettings = tenant?.workspaceSettings || {};
      await updateTenant({
        workspaceSettings: {
          ...currentWorkspaceSettings,
          homePageId: pageId || null,
        },
      });
      toast.success(
        pageId ? 'Default workspace home page updated.' : 'Workspace home page reset to default.'
      );
    } catch (err: any) {
      toast.error(err.message || 'Could not update default home page.');
    }
  };

  const handleDuplicatePage = async (page: any) => {
    if (!canManagePages || !tenant?.id) return;
    setDuplicatingId(page.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/pages/${page.id}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to duplicate page');
      }
      const cloned = await res.json();
      await refreshModules();
      toast.success(`Created copy "${cloned.name}".`);
    } catch (err: any) {
      toast.error(err.message || 'Could not duplicate page.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handlePinToNavigation = async (page: any) => {
    if (!canManagePages || !tenant) return;
    try {
      const pagePath = `/workspace/pages/${slugify(page.name)}`;
      const existingMenu: any = tenant.menuConfig ? JSON.parse(JSON.stringify(tenant.menuConfig)) : {};
      const sections: any[] = existingMenu.sections || existingMenu.default?.sections || [];

      const alreadyPinned = JSON.stringify(sections).includes(pagePath);
      if (alreadyPinned) {
        toast.info(`"${page.name}" is already pinned in workspace navigation.`);
        return;
      }

      const newItem = {
        id: `nav_page_${page.id}`,
        label: page.name,
        icon: page.iconName || page.icon || 'Layout',
        to: pagePath,
        pageId: page.id,
      };

      if (sections.length > 0) {
        sections[0].items = [...(sections[0].items || []), newItem];
      } else {
        sections.push({ id: 'workspace', title: 'Workspace', items: [newItem] });
      }

      const nextMenu = existingMenu.default
        ? { ...existingMenu, default: { ...existingMenu.default, sections } }
        : { ...existingMenu, sections };

      await updateTenant({ menuConfig: nextMenu });
      toast.success(`Pinned "${page.name}" to workspace navigation.`);
    } catch (err: any) {
      toast.error(err.message || 'Could not pin page to navigation.');
    }
  };

  const openDeleteModal = async (page: any) => {
    setPageToDelete(page);
    setDeleteDeps(null);
    setLoadingDeps(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/pages/${page.id}/dependencies`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDeleteDeps(data);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingDeps(false);
    }
  };

  const confirmDeletePage = async () => {
    if (!pageToDelete || !tenant?.id) return;
    const targetPage = pageToDelete;
    setPageToDelete(null);
    setDeleteDeps(null);
    setDeletingId(targetPage.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/pages/${targetPage.id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete page');
      }

      await refreshModules();
      toast.success(`"${targetPage.name}" moved to Recycling Bin.`);
    } catch (error: any) {
      toast.error(error.message || `Failed to delete ${targetPage.name}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newPageName.trim();
    if (!cleanName) {
      toast.error('Please enter a page name.');
      return;
    }
    if (!tenant?.id) return;

    // Check against ALL pages (not filtered list)
    const newSlug = slugify(cleanName);
    const isDuplicate = allPages.some((page: any) => slugify(page.name) === newSlug);
    if (isDuplicate) {
      toast.error(`A workspace page named "${cleanName}" already exists. Choose a different name.`);
      return;
    }

    setCreating(true);
    try {
      const tpl = PAGE_STARTER_TEMPLATES.find((t) => t.id === selectedTemplate);
      const widgets = tpl ? tpl.buildWidgets() : [];

      const response = await fetch(`${API_BASE_URL}/api/pages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          name: cleanName,
          description: newPageDescription.trim(),
          iconName: newPageIcon,
          enabled: true,
          widgets,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create workspace page');
      }

      const createdPage = await response.json();
      await refreshModules();
      toast.success(`Created "${cleanName}".`);
      setShowCreateModal(false);
      setNewPageName('');
      setNewPageDescription('');
      navigate(`/workspace/settings/builder/page/${createdPage.id}`);
    } catch (error: any) {
      toast.error(error.message || 'Failed to create page');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex flex-col w-full min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 relative">
      <PageHeader
        title="Workspace Pages"
        description="Build custom dashboards, launchpads, and team workspaces using live Aurora widgets."
        actions={
          canManagePages ? (
            <Button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-lg shadow-xs transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>New Page</span>
            </Button>
          ) : undefined
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Search & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              placeholder="Search pages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: 'All Pages' },
              { id: 'custom', label: 'Standard' },
              { id: 'home', label: 'Home Page' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer',
                  activeTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Default Workspace Home Page Selector */}
        {canManagePages && (
          <div className="px-4 py-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Home size={14} className="text-indigo-500 shrink-0" />
                Default Workspace Home Page
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Choose the default Home Page users see when they open the workspace.
              </p>
            </div>
            <div className="flex items-center shrink-0">
              <select
                value={tenant?.workspaceSettings?.homePageId || ''}
                onChange={(e) => handleSetHomePage(e.target.value)}
                className="h-8.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 text-xs font-medium focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none min-w-[220px] text-zinc-800 dark:text-zinc-200 cursor-pointer"
              >
                <option value="">Default Workspace Dashboard</option>
                {allPages.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {isLoading ? (
          <BuilderLibraryLoader icon={Layout} label="Loading pages..." />
        ) : pages.length === 0 ? (
          <EmptyState
            icon={Layout}
            title="No workspace pages yet"
            description="Create a workspace page to assemble metrics, queues, forms, and module tables in one place."
            action={
              canManagePages
                ? {
                    label: 'New Page',
                    onClick: () => setShowCreateModal(true),
                  }
                : undefined
            }
          />
        ) : (
          <BuilderLibraryGrid className="relative z-10">
            {pages.map((page: any) => {
              const IconComponent =
                (Icons as any)[page.iconName] || (Icons as any)[page.icon] || Layout;
              const widgetsCount =
                page.config?.widgets?.length || page.widgets?.length || 0;
              const isHomePage = tenant?.workspaceSettings?.homePageId === page.id;

              return (
                <BuilderLibraryCard
                  key={page.id}
                  onClick={() => navigate(`/workspace/settings/builder/page/${page.id}`)}
                  className={isHomePage ? 'border-teal-500/50 dark:border-teal-500/40' : undefined}
                  icon={<IconComponent size={16} />}
                  title={page.name}
                  subtitle={`/workspace/pages/${slugify(page.name)}`}
                  badge={
                    isHomePage ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-200/60 dark:border-teal-500/20">
                        <Home size={10} />
                        Home
                      </span>
                    ) : undefined
                  }
                  actions={
                    canManagePages ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlePinToNavigation(page);
                          }}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Pin to Workspace Navigation"
                        >
                          <Pin size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDuplicatePage(page);
                          }}
                          disabled={duplicatingId === page.id}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Duplicate Page"
                        >
                          {duplicatingId === page.id ? (
                            <AuroraSpinner size={14} className="text-indigo-500" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        {!isHomePage && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleSetHomePage(page.id);
                            }}
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                            title="Set as Default Home Page"
                          >
                            <Home size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isHomePage) {
                              toast.error(
                                'Choose another default Home Page before deleting this one.'
                              );
                              return;
                            }
                            void openDeleteModal(page);
                          }}
                          disabled={deletingId === page.id}
                          className={cn(
                            'p-1 rounded-md transition-colors',
                            isHomePage
                              ? 'text-zinc-300 dark:text-zinc-600 cursor-not-allowed'
                              : 'text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer'
                          )}
                          title={
                            isHomePage ? 'Default Home Page cannot be deleted' : 'Delete Page'
                          }
                        >
                          {deletingId === page.id ? (
                            <AuroraSpinner size={14} className="text-rose-500" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </>
                    ) : undefined
                  }
                  footerLeft={`${widgetsCount} ${widgetsCount === 1 ? 'widget' : 'widgets'}`}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Create Page Modal */}
      <AuroraModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        className="max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Layout size={16} className="text-indigo-500" />
            New Workspace Page
          </h3>
          <button
            type="button"
            onClick={() => setShowCreateModal(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleCreatePage} className="flex flex-col min-h-0 flex-1">
          <div className="px-5 py-4 space-y-4 overflow-y-auto">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Page Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Executive Dashboard"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none transition-all"
                value={newPageName}
                onChange={(e) => setNewPageName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Description (optional)
              </label>
              <input
                type="text"
                placeholder="Briefly describe what this page is for..."
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none transition-all"
                value={newPageDescription}
                onChange={(e) => setNewPageDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Icon
              </label>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_ICONS.map((ic) => {
                  const IconComp = (Icons as any)[ic] || Icons.Layout;
                  return (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setNewPageIcon(ic)}
                      className={cn(
                        'p-2 rounded-lg border transition-all cursor-pointer',
                        newPageIcon === ic
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      )}
                    >
                      <IconComp size={16} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                Starter Template
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PAGE_STARTER_TEMPLATES.map((tpl) => {
                  const TplIcon = (Icons as any)[tpl.icon] || Layout;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplate(tpl.id)}
                      className={cn(
                        'flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer',
                        selectedTemplate === tpl.id
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                      )}
                    >
                      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 shrink-0">
                        <TplIcon size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{tpl.label}</p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          {tpl.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
            <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create & Open Studio
            </Button>
          </div>
        </form>
      </AuroraModal>

      {/* Delete Confirmation Modal with Where-Used Impact Check */}
      <AuroraModal
        isOpen={Boolean(pageToDelete)}
        onClose={() => {
          setPageToDelete(null);
          setDeleteDeps(null);
        }}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
              <Trash2 size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Move Page to Recycling Bin
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                You can restore this page later from Recycling Bin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPageToDelete(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Move{' '}
            <strong className="text-zinc-900 dark:text-white font-semibold">
              &quot;{pageToDelete?.name}&quot;
            </strong>{' '}
            to the Recycling Bin? Users will no longer be able to open this page until it is restored.
          </p>

          {loadingDeps ? (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <AuroraSpinner size={13} />
              <span>Checking where this page is used...</span>
            </div>
          ) : (
            deleteDeps &&
            deleteDeps.totalReferences > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={14} />
                  <span>This page is currently referenced in {deleteDeps.totalReferences} place(s):</span>
                </div>
                <ul className="text-[11px] text-amber-700 dark:text-amber-300/90 list-disc pl-4 space-y-0.5">
                  {deleteDeps.navigationItems?.map((nav: any, idx: number) => (
                    <li key={`nav-${idx}`}>
                      Navigation ({nav.section}): {nav.label}
                    </li>
                  ))}
                  {deleteDeps.solutions?.map((sol: any) => (
                    <li key={`sol-${sol.id}`}>Solution: {sol.name}</li>
                  ))}
                  {deleteDeps.sites?.map((site: any) => (
                    <li key={`site-${site.id}`}>Site: {site.name}</li>
                  ))}
                </ul>
              </div>
            )
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="secondary" onClick={() => setPageToDelete(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={confirmDeletePage}
            className="bg-rose-600 hover:bg-rose-700 text-white border-transparent font-medium"
          >
            Move to Recycling Bin
          </Button>
        </div>
      </AuroraModal>
    </div>
  );
};
