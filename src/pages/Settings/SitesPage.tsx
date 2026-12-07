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
  X
} from 'lucide-react';
import { EmptyState } from '../../components/UI/EmptyState';
import { LicenseGate, LicenseRestrictedPlaceholder } from '../../components/Auth/LicenseGate';
import { SiteService, Site } from '../../services/siteService';
import { toast } from 'sonner';
import { usePlatform } from '../../hooks/usePlatform';
import { TrashService } from '../../services/trashService';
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

  const fetchSites = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const data = await SiteService.getSites('all', 'all', tenant?.id);
      setSites(data);
      builderCache.set(cacheKey, data);
    } catch (err: any) {
      toast.error(err.message || 'Failed to fetch sites.');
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

  const [siteToDelete, setSiteToDelete] = useState<Site | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent, site: Site) => {
    e.stopPropagation();
    setSiteToDelete(site);
  };

  const confirmDeleteSite = async () => {
    if (!siteToDelete) return;
    const site = siteToDelete;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'SITE',
          itemId: site.id,
          title: site.name,
          subtitle: site.description || `Site: ${site.domain || site.name}`,
          payload: site
        });
      }
      await SiteService.deleteSite(site.id).catch(() => {});
      setSites(prev => {
        const next = prev.filter(s => s.id !== site.id);
        builderCache.set(cacheKey, next);
        return next;
      });
      toast.success(`Site "${site.name}" moved to Recycling Bin.`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete site.');
    } finally {
      setIsDeleting(false);
      setSiteToDelete(null);
    }
  };

  const handleOpenBuilder = (siteId: string) => {
    navigate(`/workspace/settings/builder/site/${siteId}`);
  };

  // Filter logic
  const filteredSites = sites.filter(site => {
    const matchesCategory = activeTab === 'all' || site.category === activeTab;
    const matchesSearch = searchQuery === '' || 
      site.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      site.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      site.domain.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || site.status === statusFilter;
    return matchesCategory && matchesSearch && matchesStatus;
  });

  const getSiteIcon = (type: string, category: string) => {
    if (type.includes('Customer') || type.includes('Support')) return Headphones;
    if (type.includes('Knowledge') || type.includes('Docs')) return BookOpen;
    if (category === 'public') return Globe;
    return Network;
  };

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50">
        
        {/* Page Header matching Custom Modules Page */}
        <PageHeader 
          title="Sites"
          description="Build, manage, and extend tenant-specific intranet hubs, client-facing submission portals, and public marketing sites."

          actions={
            <div className="flex items-center gap-2">
              <button
                onClick={fetchSites}
                className="p-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl transition-all cursor-pointer"
                title="Refresh Sites"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              <Button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Plus size={16} />
                <span>Create</span>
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
                placeholder="Search sites..."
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
              {/* Category Pills */}
              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'all', label: 'All Sites' },
                  { id: 'internal', label: 'Internal' },
                  { id: 'external', label: 'External' },
                  { id: 'public', label: 'Public' }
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
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          {loading ? (
            <BuilderLibraryLoader icon={Globe} label="Loading sites..." />
          ) : filteredSites.length === 0 ? (
            <EmptyState
              icon={Globe}
              title="No sites deployed"
              description="Build, manage, and deploy tenant intranet hubs, client portals, and public web applications."
              action={{
                label: "Create",
                onClick: () => setIsModalOpen(true)
              }}
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredSites.map((site) => {
                const SiteIcon = getSiteIcon(site.type || '', site.category);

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
                          'text-[10px] font-medium px-2 py-0.5 rounded-full capitalize border',
                          site.status === 'active'
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20'
                            : site.status === 'offline'
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                            : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-500/20'
                        )}
                      >
                        {site.status || 'Active'}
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
                      <button
                        onClick={(e) => handleDeleteClick(e, site)}
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete Site"
                      >
                        <Trash2 size={14} />
                      </button>
                    }
                    footerLeft={`${site.pages?.length || 1} ${site.pages?.length === 1 ? 'page' : 'pages'}`}
                    footerRight={site.category ? <span className="capitalize">{site.category}</span> : undefined}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>
      </div>

      {/* New Site Creation Modal (Choices, Templates & AI) */}
      <NewSiteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSiteCreated={() => fetchSites()}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(siteToDelete)}
        onClose={() => setSiteToDelete(null)}
        onConfirm={confirmDeleteSite}
        title="Delete Site"
        description="Are you sure you want to delete this site? It will be moved to the Recycling Bin."
        itemName={siteToDelete?.name}
        isDeleting={isDeleting}
      />
    </LicenseGate>
  );
};
