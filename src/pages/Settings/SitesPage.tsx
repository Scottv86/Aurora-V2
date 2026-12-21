import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { NewSiteModal } from '../../components/Modals/NewSiteModal';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import {
  Network,
  Globe,
  Plus,
  Search,
  Trash2,
  RefreshCw,
  Headphones,
  BookOpen,
  X,
  Copy,
  Power,
  ExternalLink
} from 'lucide-react';
import { EmptyState } from '../../components/UI/EmptyState';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import { SiteService, Site, SiteDependencies } from '../../services/siteService';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { builderCache } from '../../utils/builderCache';
import { cn } from '../../lib/utils';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';

export const SitesPage = () => {
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const cacheKey = `sites_${tenant?.id || 'default'}`;
  const [sites, setSites] = useState<Site[]>(() => builderCache.get<Site[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [activeTab, setActiveTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [siteToDelete, setSiteToDelete] = useState<Site | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<SiteDependencies | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchSites = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const data = await SiteService.getSites('all', 'all', tenant?.id);
      setSites(data);
      builderCache.set(cacheKey, data);
    } catch (err: any) {
      toast.error(err.message || 'Unable to load sites.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = builderCache.get<Site[]>(cacheKey);
    if (cached) {
      setSites(cached);
    }
    fetchSites();
  }, [tenant?.id, cacheKey]);

  const handleDeleteClick = async (e: React.MouseEvent, site: Site) => {
    e.stopPropagation();
    setDeleteDeps(null);
    setSiteToDelete(site);
    try {
      const deps = await SiteService.getSiteDependencies(site.id);
      setDeleteDeps(deps);
    } catch {
      // Proceed with standard confirmation if dependency check is unavailable
    }
  };

  const confirmDeleteSite = async () => {
    if (!siteToDelete) return;
    const site = siteToDelete;
    setIsDeleting(true);
    try {
      await SiteService.deleteSite(site.id);
      setSites(prev => {
        const next = prev.filter(s => s.id !== site.id);
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`"${site.name}" moved to the Recycling Bin.`);
      setSiteToDelete(null);
      setDeleteDeps(null);
    } catch (err: any) {
      toast.error(err.message || 'Could not delete site. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicate = async (e: React.MouseEvent, site: Site) => {
    e.stopPropagation();
    try {
      const copy = await SiteService.duplicateSite(site.id);
      setSites(prev => {
        const next = [copy, ...prev];
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`Duplicated "${site.name}" as a draft.`);
    } catch (err: any) {
      toast.error(err.message || 'Could not duplicate site.');
    }
  };

  const handleTogglePublish = async (e: React.MouseEvent, site: Site) => {
    e.stopPropagation();
    try {
      const updated = site.status === 'active'
        ? await SiteService.unpublishSite(site.id)
        : await SiteService.publishSite(site.id);
      setSites(prev => {
        const next = prev.map(s => (s.id === site.id ? updated : s));
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(updated.status === 'active' ? `"${site.name}" is now live.` : `"${site.name}" is now offline.`);
    } catch (err: any) {
      toast.error(err.message || 'Could not update site status.');
    }
  };

  const handleOpenBuilder = (siteId: string) => {
    navigate(`/workspace/settings/builder/site/${siteId}`);
  };

  const hasActiveFilters = activeTab !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '';

  const filteredSites = sites.filter(site => {
    const q = searchQuery.trim().toLowerCase();
    const matchesCategory = activeTab === 'all' || site.category === activeTab;
    const matchesSearch =
      q === '' ||
      (site.name || '').toLowerCase().includes(q) ||
      (site.description || '').toLowerCase().includes(q) ||
      (site.domain || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || site.status === statusFilter;
    return matchesCategory && matchesSearch && matchesStatus;
  });

  const getSiteIcon = (type: string, category: string) => {
    if (type.includes('Customer') || type.includes('Support')) return Headphones;
    if (type.includes('Knowledge') || type.includes('Docs')) return BookOpen;
    if (category === 'public') return Globe;
    return Network;
  };

  const deleteWarningText = (() => {
    const parts: string[] = ['This site will be moved to the Recycling Bin and taken offline immediately.'];
    if (deleteDeps) {
      if (deleteDeps.isLive) parts.push('This site is currently live.');
      if (deleteDeps.activeChatSessions > 0) {
        parts.push(`${deleteDeps.activeChatSessions} active customer chat session(s) are connected to this site.`);
      }
      if (deleteDeps.embeddedFormIds.length > 0) {
        parts.push(`${deleteDeps.embeddedFormIds.length} form(s) are embedded on its pages.`);
      }
    }
    return parts.join(' ');
  })();

  return (
    <StudioAccessGuard studioName="Sites Studio" requiredCapability="manage:sites">
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50">
        <PageHeader
          title="Sites Studio"
          description="Build and publish workspace portals, customer self-service hubs, and public websites."
          actions={
            <div className="flex items-center gap-2">
              <button
                onClick={fetchSites}
                className="p-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl transition-all cursor-pointer"
                title="Refresh sites"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              <Button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
              >
                <Plus size={16} />
                <span>New Site</span>
              </Button>
            </div>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Search & Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Search sites by name or domain..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'all', label: 'All Sites' },
                  { id: 'internal', label: 'Internal' },
                  { id: 'external', label: 'Customer Portals' },
                  { id: 'public', label: 'Public Web' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap',
                      activeTab === tab.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 px-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="active">Live</option>
                <option value="draft">Draft</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          {loading ? (
            <BuilderLibraryLoader icon={Globe} label="Loading sites..." />
          ) : filteredSites.length === 0 ? (
            sites.length > 0 && hasActiveFilters ? (
              <EmptyState
                icon={Search}
                title="No sites match your filters"
                description="Try adjusting your search query, category, or status filter."
                action={{
                  label: 'Clear filters',
                  onClick: () => {
                    setSearchQuery('');
                    setActiveTab('all');
                    setStatusFilter('all');
                  }
                }}
              />
            ) : (
              <EmptyState
                icon={Globe}
                title="No sites yet"
                description="Create your first customer portal, help center, or public website."
                action={{
                  label: 'New Site',
                  onClick: () => setIsModalOpen(true)
                }}
              />
            )
          ) : (
            <BuilderLibraryGrid>
              {filteredSites.map((site) => {
                const SiteIcon = getSiteIcon(site.type || '', site.category);
                const pageCount = Array.isArray(site.pagesConfig)
                  ? site.pagesConfig.length
                  : Array.isArray(site.pages)
                  ? site.pages.length
                  : 1;

                return (
                  <BuilderLibraryCard
                    key={site.id}
                    onClick={() => handleOpenBuilder(site.id)}
                    icon={<SiteIcon size={16} />}
                    title={site.name}
                    description={site.description || 'No description provided.'}
                    badge={
                      <span
                        className={cn(
                          'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                          site.status === 'active'
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20'
                            : site.status === 'offline'
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                            : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                        )}
                      >
                        {site.status === 'active' ? 'Live' : site.status === 'offline' ? 'Offline' : 'Draft'}
                      </span>
                    }
                    meta={
                      site.domain ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800/80 px-2 py-0.5 rounded-md max-w-full truncate">
                          <Globe size={10} className="text-indigo-500 shrink-0" />
                          <span className="truncate">{site.domain}</span>
                        </span>
                      ) : undefined
                    }
                    actions={
                      <div className="flex items-center gap-0.5">
                        {site.status === 'active' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(`/portal/${site.id}`, '_blank', 'noopener,noreferrer');
                            }}
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                            title="Open live site"
                          >
                            <ExternalLink size={14} />
                          </button>
                        )}
                        <button
                          onClick={(e) => handleTogglePublish(e, site)}
                          className="p-1 rounded-md text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          title={site.status === 'active' ? 'Take offline' : 'Publish live'}
                        >
                          <Power size={14} />
                        </button>
                        <button
                          onClick={(e) => handleDuplicate(e, site)}
                          className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="Duplicate site"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          onClick={(e) => handleDeleteClick(e, site)}
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Delete site"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    }
                    footerLeft={`${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`}
                    footerRight={site.access ? <span>{site.access}</span> : undefined}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>
      </div>

      <NewSiteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(siteToDelete)}
        onClose={() => {
          setSiteToDelete(null);
          setDeleteDeps(null);
        }}
        onConfirm={confirmDeleteSite}
        title="Delete Site"
        description={deleteWarningText}
        itemName={siteToDelete?.name}
        isDeleting={isDeleting}
      />
    </StudioAccessGuard>
  );
};
