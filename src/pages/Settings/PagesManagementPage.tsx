import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Icons from 'lucide-react';
import { Trash2, Plus, Loader2, Layout, ArrowRight, Search, X } from 'lucide-react';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { AuroraModal } from '../../components/UI/AuroraModal';
import { motion } from 'motion/react';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { cn, slugify } from '../../lib/utils';
import { EmptyState } from '../../components/UI/EmptyState';
import { TrashService } from '../../services/trashService';
import { DATA_API_URL } from '../../config';

const COMMON_ICONS = [
  'LayoutDashboard', 'ClipboardList', 'Layers', 'Database', 'Globe', 'Cpu', 'ShieldCheck', 'Inbox', 'BookOpen', 'BarChart'
];

export const PagesManagementPage = () => {
  const navigate = useNavigate();
  const { tenant, modules, refreshModules, updateTenant, isLoading } = usePlatform();
  const { session } = useAuth();

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pageToDelete, setPageToDelete] = useState<any | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPageName, setNewPageName] = useState('');
  const [newPageIcon, setNewPageIcon] = useState('Layers');
  const [selectedTemplate, setSelectedTemplate] = useState<'blank' | 'dashboard' | 'my-work'>('blank');
  const [creating, setCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'custom' | 'home'>('all');

  // Filter modules to only show workspace pages (type === 'PAGE')
  const pages = modules.filter((mod: any) => {
    if (mod.type !== 'PAGE') return false;
    const isHome = tenant?.workspaceSettings?.homePageId === mod.id;
    if (activeTab === 'home' && !isHome) return false;
    if (activeTab === 'custom' && isHome) return false;
    if (searchQuery) {
      return mod.name?.toLowerCase().includes(searchQuery.toLowerCase());
    }
    return true;
  });

  const handleSetHomePage = async (pageId: string) => {
    try {
      const currentWorkspaceSettings = tenant?.workspaceSettings || {};
      await updateTenant({
        workspaceSettings: {
          ...currentWorkspaceSettings,
          homePageId: pageId || null
        }
      });
      toast.success(pageId ? 'Home page nominated successfully!' : 'Workspace home page reset to default.');
    } catch (err: any) {
      console.error('[PagesManagement] Failed to set home page:', err);
      toast.error('Failed to set home page: ' + err.message);
    }
  };

  const confirmDeletePage = async () => {
    if (!pageToDelete || !tenant?.id) return;
    const targetPage = pageToDelete;
    setPageToDelete(null);
    setDeletingId(targetPage.id);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      
      await TrashService.softDelete({
        tenantId: tenant.id,
        token,
        itemType: 'PAGE',
        itemId: targetPage.id,
        title: targetPage.name,
        subtitle: `Workspace Page`,
        payload: targetPage
      });

      const response = await fetch(`${DATA_API_URL}/modules/${targetPage.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete page');
      }

      await refreshModules();
      toast.success(`"${targetPage.name}" page moved to Recycling Bin`);
    } catch (error: any) {
      toast.error(error.message || `Failed to delete ${targetPage.name}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageName.trim()) {
      toast.error('Please enter a page name.');
      return;
    }
    if (!tenant?.id) return;

    // Enforce name uniqueness (prevent duplicate slugs)
    const newSlug = slugify(newPageName);
    const isDuplicate = pages.some((page: any) => slugify(page.name) === newSlug);
    if (isDuplicate) {
      toast.error(`A workspace page with the name "${newPageName}" (slug: "${newSlug}") already exists. Please choose a unique name.`);
      return;
    }

    setCreating(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;

      // Seed widgets depending on template
      let widgets: any[] = [];
      if (selectedTemplate === 'dashboard') {
        widgets = [
          { id: `stats-grid-${Date.now()}`, type: 'stats-grid', title: 'Stats Overview', w: 12 },
          { id: `active-workflows-${Date.now()}`, type: 'active-workflows', title: 'Active Workflows', w: 12 }
        ];
      } else if (selectedTemplate === 'my-work') {
        widgets = [
          { id: `work-queue-${Date.now()}`, type: 'work-queue', title: 'My Work Inbox', w: 12 }
        ];
      }

      const response = await fetch(`${DATA_API_URL}/modules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({
          name: newPageName,
          category: 'Workspace Pages',
          iconName: newPageIcon,
          type: 'PAGE',
          enabled: true,
          status: 'ACTIVE',
          widgets
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create workspace page');
      }

      const createdPage = await response.json();
      await refreshModules();
      toast.success(`Page "${newPageName}" created successfully!`);
      setShowCreateModal(false);
      setNewPageName('');
      
      // Navigate to the visual builder
      navigate(`/workspace/settings/builder/page/${createdPage.id || createdPage.module?.id}`);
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
        description="Design and manage responsive workspace dashboards, personal queues, or custom workflow tracking pages."
        actions={
          <Button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-12 pt-8 pb-20 relative z-10 space-y-6">
        {/* Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/60 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all text-zinc-900 dark:text-zinc-100 font-medium"
            />
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl w-full sm:w-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'custom', label: 'Workspace Pages' },
              { id: 'home', label: 'Home Page' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

      {/* Home Page Selector Section */}
      <div className="mb-8 p-6 bg-white/40 dark:bg-white/[0.03] backdrop-blur-xl border border-white/20 dark:border-white/5 rounded-3xl relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <Icons.Home size={16} className="text-indigo-500" />
            Default Workspace Home Page
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Nominate which page serves as the root/landing experience when users access the workspace.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={tenant?.workspaceSettings?.homePageId || ''}
            onChange={(e) => handleSetHomePage(e.target.value)}
            className="bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-1 focus:ring-indigo-500 outline-none min-w-[240px] text-zinc-800 dark:text-zinc-200"
          >
            <option value="">Default (Auto-detect Dashboard)</option>
            {pages.map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? null : pages.length === 0 ? (
        <EmptyState
          icon={Layout}
          title="No workspace pages found"
          description="Design and manage responsive workspace dashboards, personal queues, or custom workflow tracking pages."
          action={{
            label: "Create",
            onClick: () => setShowCreateModal(true)
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative z-10">
        {pages.map((page: any, i: number) => {
          const IconComponent = (Icons as any)[page.iconName] || (Icons as any)[page.icon] || Layout;
          const widgetsCount = page.config?.widgets?.length || 0;
          const isHomePage = tenant?.workspaceSettings?.homePageId === page.id;

          return (
            <motion.div
              key={page.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.03, ease: 'easeOut' }}
              onClick={() => navigate(`/workspace/settings/builder/page/${page.id}`)}
              className={cn(
                "group p-6 bg-white/40 dark:bg-white/[0.03] backdrop-blur-xl border rounded-3xl transition-[border-color,box-shadow,background-color] duration-200 shadow-xl shadow-black/5 dark:shadow-none cursor-pointer flex flex-col h-full relative overflow-hidden",
                isHomePage 
                  ? "border-teal-500/50 shadow-teal-550/5 dark:border-teal-500/30" 
                  : "border-white/20 dark:border-white/5 hover:border-indigo-500/50 dark:hover:border-indigo-500/50 hover:shadow-indigo-500/10"
              )}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-white/[0.1] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              
              {/* Home Page Nomination Button */}
              {!isHomePage && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSetHomePage(page.id);
                  }}
                  className="absolute top-4 right-14 p-2 rounded-xl bg-zinc-100/80 hover:bg-indigo-500/10 text-zinc-500 hover:text-indigo-500 dark:bg-zinc-800/80 dark:hover:bg-indigo-500/20 transition-colors duration-150 opacity-0 group-hover:opacity-100 z-20"
                  title="Set as Workspace Home Page"
                >
                  <Icons.Home size={14} />
                </button>
              )}

              {/* Delete page */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (isHomePage) {
                    toast.error("Cannot delete the nominated home page. Please nominate another page as home first.");
                    return;
                  }
                  setPageToDelete(page);
                }}
                disabled={deletingId === page.id}
                className={cn(
                  "absolute top-4 right-4 p-2 rounded-xl bg-zinc-100/80 text-zinc-500 transition-colors duration-150 opacity-0 group-hover:opacity-100 z-20",
                  isHomePage
                    ? "hover:bg-zinc-200/50 text-zinc-400 dark:bg-zinc-800/80 dark:text-zinc-600 cursor-not-allowed"
                    : "hover:bg-red-500/10 hover:text-red-500 dark:bg-zinc-800/80 dark:hover:bg-red-500/20"
                )}
                title={isHomePage ? "Nominated Home Page (Cannot Delete)" : "Delete Page"}
              >
                {deletingId === page.id ? <Loader2 size={14} className="animate-spin text-red-500" /> : <Trash2 size={14} />}
              </button>

              <div className="relative z-10 flex flex-col h-full justify-between">
                <div>
                  <div className="flex items-start justify-between mb-4">
                    <div className={cn(
                      "p-3 rounded-2xl border transition-colors duration-200",
                      isHomePage 
                        ? "bg-teal-500/10 border-teal-500/20 text-teal-500" 
                        : "bg-zinc-100 dark:bg-white/5 border-zinc-200 dark:border-white/10 text-zinc-500 group-hover:text-indigo-500 group-hover:border-indigo-500/30"
                    )}>
                      <IconComponent size={22} />
                    </div>
                    {isHomePage ? (
                      <span className="text-[10px] px-2.5 py-1 rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 font-extrabold uppercase tracking-wider flex items-center gap-1 border border-teal-500/20">

                        <Icons.Home size={10} />
                        Home Page
                      </span>
                    ) : null}

                  </div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white group-hover:text-indigo-500 transition-colors duration-150">
                    {page.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                    Custom page. Route: <code className="text-[11px] text-indigo-500">/workspace/pages/{slugify(page.name)}</code>
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-white/5 flex items-center justify-between">
                  <div className="text-xs text-zinc-500 font-semibold">
                    {widgetsCount} Widgets
                  </div>
                  <div className="flex items-center gap-1 text-xs font-bold text-indigo-500 group-hover:translate-x-1 transition-transform duration-150">
                    Edit in Builder <ArrowRight size={14} />

                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* Dash creator card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: pages.length * 0.03, ease: 'easeOut' }}
          onClick={() => setShowCreateModal(true)}
          className="group p-6 border-2 border-dashed border-zinc-300 dark:border-zinc-800 hover:border-indigo-500/50 rounded-3xl cursor-pointer flex flex-col items-center justify-center h-full min-h-[220px] transition-[border-color,background-color] duration-200 text-center hover:bg-indigo-500/[0.01]"
        >
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:text-indigo-500 group-hover:scale-110 transition-transform duration-200 mb-3">
            <Plus size={24} />
          </div>
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400 group-hover:text-indigo-500 transition-colors duration-150">
            Create Page
          </span>
          <p className="text-[10px] text-zinc-400 mt-1 max-w-[200px]">
            Design a responsive workspace page or custom dashboard layout.
          </p>
        </motion.div>
      </div>
      )}
      </div>

      {/* Creation Modal */}
      <AuroraModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        className="max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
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
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Page Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Executive Dashboard"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none transition-all"
                value={newPageName}
                onChange={(e) => setNewPageName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Select Icon</label>
              <div className="flex flex-wrap gap-2">
                {COMMON_ICONS.map((iconName) => {
                  const IconComponent = (Icons as any)[iconName] || Icons.HelpCircle;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setNewPageIcon(iconName)}
                      className={cn(
                        "p-2.5 rounded-xl border transition-all cursor-pointer",
                        newPageIcon === iconName
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                          : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                      )}
                    >
                      <IconComponent size={18} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">Choose Template</label>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTemplate('blank')}
                  className={cn(
                    "flex flex-col items-center justify-center p-4 rounded-xl border text-center transition-all space-y-2 cursor-pointer",
                    selectedTemplate === 'blank'
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                      : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                  )}
                >
                  <Layout size={20} />
                  <span className="text-xs font-medium">Blank Page</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTemplate('dashboard')}
                  className={cn(
                    "flex flex-col items-center justify-center p-4 rounded-xl border text-center transition-all space-y-2 cursor-pointer",
                    selectedTemplate === 'dashboard'
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                      : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                  )}
                >
                  <Icons.LayoutDashboard size={20} />
                  <span className="text-xs font-medium">Dashboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTemplate('my-work')}
                  className={cn(
                    "flex flex-col items-center justify-center p-4 rounded-xl border text-center transition-all space-y-2 cursor-pointer",
                    selectedTemplate === 'my-work'
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                      : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                  )}
                >
                  <Icons.ClipboardList size={20} />
                  <span className="text-xs font-medium">My Work</span>
                </button>
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 shrink-0">
            <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create & Customize
            </Button>
          </div>
        </form>
      </AuroraModal>

      {/* Delete Confirmation Modal */}
      <AuroraModal
        isOpen={Boolean(pageToDelete)}
        onClose={() => setPageToDelete(null)}
        className="max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex flex-col max-h-[85vh]"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
              <Trash2 size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Delete Page
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">This action cannot be undone.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPageToDelete(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Are you sure you want to delete <strong className="text-zinc-900 dark:text-white font-semibold">&quot;{pageToDelete?.name}&quot;</strong>? This will permanently delete the page configuration.
          </p>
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
            Delete Page
          </Button>
        </div>
      </AuroraModal>
    </div>
  );
};
