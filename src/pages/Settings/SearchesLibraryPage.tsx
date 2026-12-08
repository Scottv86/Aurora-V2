import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search, Plus, Trash2, Eye, Layers, 
  Sliders, Database, X, Copy, AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { SearchBuilder } from '../../components/Builders/SearchBuilder/SearchBuilder';
import { QueryBuilder } from '../../components/Builders/QueryBuilder/QueryBuilder';
import { SearchRenderer } from '../../components/Search/SearchRenderer';
import { Modal } from '../../components/UI/TabsAndModal';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { SavedSearchEntity } from '../../types/searchBuilder';
import {
  fetchSavedSearches,
  deleteSavedSearch,
  saveSavedSearch,
  fetchSearchDependencies,
} from '../../services/searchService';
import { TrashService } from '../../services/trashService';

export const SearchesLibraryPage: React.FC = () => {
  const navigate = useNavigate();
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token') || '';
  const tenantId = tenant?.id || '';

  const [searches, setSearches] = useState<SavedSearchEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');

  // Modals & Drawers
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedSearch, setSelectedSearch] = useState<SavedSearchEntity | null>(null);
  const [previewSearch, setPreviewSearch] = useState<SavedSearchEntity | null>(null);
  const [searchToDelete, setSearchToDelete] = useState<SavedSearchEntity | null>(null);
  const [deleteDepsCount, setDeleteDepsCount] = useState<number>(0);
  const [isDeleting, setIsDeleting] = useState(false);

  // Query Builder Bridge State
  const [isQueryBuilderOpen, setIsQueryBuilderOpen] = useState(false);
  const [queryBuilderPrefill, setQueryBuilderPrefill] = useState<{ sql: string; search: SavedSearchEntity } | null>(null);

  const loadSearches = async () => {
    if (!tenantId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSavedSearches(tenantId, token, { includeDrafts: true });
      setSearches(data || []);
    } catch (err: any) {
      console.error('Failed to load searches:', err);
      setLoadError(err.message || 'Unable to load searches. Please try again.');
      setSearches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSearches();
  }, [tenantId, token]);

  const handleCreateNew = () => {
    setSelectedSearch(null);
    setIsBuilderOpen(true);
  };

  const handlePreviewClick = (e: React.MouseEvent, search: SavedSearchEntity) => {
    e.stopPropagation();
    setPreviewSearch(search);
  };

  const handleDuplicateClick = async (e: React.MouseEvent, search: SavedSearchEntity) => {
    e.stopPropagation();
    try {
      const copyPayload: Partial<SavedSearchEntity> = {
        name: `${search.name} (Copy)`,
        description: search.description,
        category: search.category,
        tags: search.tags,
        iconName: search.iconName,
        isSearchEnabled: true,
        scopeType: search.scopeType,
        targetModuleIds: search.targetModuleIds,
        searchConfig: search.searchConfig,
        columnsConfig: search.columnsConfig,
        allowedRoleIds: search.allowedRoleIds,
        status: 'DRAFT',
      };
      await saveSavedSearch(copyPayload, tenantId, token);
      toast.success(`Duplicated "${search.name}" as a draft`);
      loadSearches();
    } catch (err: any) {
      toast.error(err.message || 'Failed to duplicate search');
    }
  };

  const handleDeleteClick = (e: React.MouseEvent, search: SavedSearchEntity) => {
    e.stopPropagation();
    setSearchToDelete(search);
    setDeleteDepsCount(0);
    fetchSearchDependencies(search.id, tenantId, token)
      .then((res) => setDeleteDepsCount(res.count || 0))
      .catch(() => setDeleteDepsCount(0));
  };

  const confirmDelete = async () => {
    if (!searchToDelete) return;
    setIsDeleting(true);
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'QUERY',
          itemId: searchToDelete.id,
          title: searchToDelete.name,
          subtitle: searchToDelete.description || `Search: ${searchToDelete.name}`,
          payload: searchToDelete
        });
      }
      await deleteSavedSearch(searchToDelete.id, tenantId, token);
      toast.success('Search moved to Recycling Bin');
      setSearches(prev => prev.filter(s => s.id !== searchToDelete.id));
      setSearchToDelete(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete search');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredSearches = useMemo(() => {
    return searches.filter(s => {
      const matchesText = !keyword || 
        s.name.toLowerCase().includes(keyword.toLowerCase()) || 
        (s.description || '').toLowerCase().includes(keyword.toLowerCase()) ||
        (s.category || '').toLowerCase().includes(keyword.toLowerCase());
      const matchesFilter = filter === 'all' || 
        (filter === 'published' && s.status === 'PUBLISHED') || 
        (filter === 'draft' && s.status === 'DRAFT');
      return matchesText && matchesFilter;
    });
  }, [searches, keyword, filter]);

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized Full-Width PageHeader matching Queries, Forms, Queues, Sites */}
      <PageHeader
        title="Searches"
        description="Design visual end-user search pages with drag-and-drop filters, presets, and alerts—powered by Modules or Query Studio datasets."
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => navigate('/workspace/settings/platform-modules/queries-library')}
              className="flex items-center gap-2 text-xs"
            >
              <Database size={15} />
              <span>Query Studio</span>
            </Button>

            <Button
              onClick={handleCreateNew}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span>Create</span>
            </Button>
          </div>
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              placeholder="Search searches..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Drafts' }
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setFilter(mode.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filter === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Error Banner */}
        {loadError && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle size={15} />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadSearches}
              className="px-3 py-1 rounded-lg text-xs font-medium bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Searches Cards Grid or Empty State */}
        {loading ? (
          <BuilderLibraryLoader icon={Search} label="Loading searches..." />
        ) : filteredSearches.length === 0 ? (
          <EmptyState
            icon={Search}
            title={keyword ? "No searches match your keyword" : "No searches yet"}
            description={
              keyword 
                ? "Try a different keyword or reset your filters." 
                : "Create your first search so team members can find and filter records across Modules without writing queries."
            }
            action={{
              label: "Create Search",
              onClick: handleCreateNew
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredSearches.map((search) => {
              const controlsCount = search.searchConfig?.exposedControls?.length || 0;
              const modulesCount = search.targetModuleIds?.length || 0;
              const isPublished = search.status === 'PUBLISHED';

              return (
                <BuilderLibraryCard
                  key={search.id}
                  icon={<Search size={16} />}
                  title={search.name}
                  subtitle={search.category || 'General'}
                  description={search.description || 'No description provided.'}
                  onClick={() => {
                    setSelectedSearch(search);
                    setIsBuilderOpen(true);
                  }}
                  badge={
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        isPublished
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isPublished ? 'Published' : 'Draft'}
                    </span>
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={(e) => handlePreviewClick(e, search)}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Preview Search"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDuplicateClick(e, search)}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Duplicate Search"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(e, search)}
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Delete Search"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1" title="Scoped Modules">
                        <Layers size={11} className="text-zinc-400" />
                        {search.scopeType === 'PLATFORM'
                          ? 'All modules'
                          : `${modulesCount} ${modulesCount === 1 ? 'module' : 'modules'}`}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Active Filter Parameters">
                        <Sliders size={11} className="text-zinc-400" />
                        {controlsCount} {controlsCount === 1 ? 'filter' : 'filters'}
                      </span>
                    </span>
                  }
                  footerRight={
                    <span className="capitalize">
                      {search.searchConfig?.defaultLayout || 'table'}
                    </span>
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Full Screen Search Builder Studio */}
      {isBuilderOpen && (
        <SearchBuilder
          initialSearch={selectedSearch}
          onClose={() => {
            setIsBuilderOpen(false);
            setSelectedSearch(null);
            loadSearches();
          }}
          onSaveSuccess={() => {
            loadSearches();
            setIsBuilderOpen(false);
          }}
          onOpenInQueryBuilder={(sql, draft) => {
            setIsBuilderOpen(false);
            setQueryBuilderPrefill({ sql, search: draft });
            setIsQueryBuilderOpen(true);
          }}
        />
      )}

      {/* Full Screen Query Builder Bridge Studio */}
      {isQueryBuilderOpen && (
        <QueryBuilder
          initialQuery={queryBuilderPrefill ? {
            id: queryBuilderPrefill.search.id,
            tenantId: queryBuilderPrefill.search.tenantId,
            name: `${queryBuilderPrefill.search.name} (SQL View)`,
            slug: `${queryBuilderPrefill.search.slug}-sql`,
            description: queryBuilderPrefill.search.description,
            category: queryBuilderPrefill.search.category,
            tags: queryBuilderPrefill.search.tags || [],
            iconName: 'Database',
            sql: queryBuilderPrefill.sql,
            parameters: queryBuilderPrefill.search.parameters || [],
            columnsConfig: queryBuilderPrefill.search.columnsConfig || [],
            status: 'PUBLISHED',
            createdAt: queryBuilderPrefill.search.createdAt,
            updatedAt: queryBuilderPrefill.search.updatedAt
          } : null}
          onClose={() => setIsQueryBuilderOpen(false)}
          onSaveSuccess={() => {
            setIsQueryBuilderOpen(false);
            loadSearches();
          }}
        />
      )}

      {/* Consumer Preview Modal */}
      {previewSearch && (
        <Modal
          isOpen={Boolean(previewSearch)}
          onClose={() => setPreviewSearch(null)}
          size="xl"
          title={`Search Preview: ${previewSearch.name}`}
        >
          <div className="h-[80vh] p-2">
            <SearchRenderer
              initialSearch={previewSearch}
              className="h-full"
            />
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal with Where-Used Impact Awareness */}
      {searchToDelete && (
        <DeleteConfirmationModal
          isOpen={Boolean(searchToDelete)}
          onClose={() => setSearchToDelete(null)}
          onConfirm={confirmDelete}
          title={`Delete "${searchToDelete.name}"`}
          description={
            deleteDepsCount > 0
              ? `Warning: This search is currently referenced in ${deleteDepsCount} live ${deleteDepsCount === 1 ? 'location' : 'locations'} (Workspace Pages, Reports, KPIs, or Automations). Deleting it will break those views.`
              : 'Are you sure you want to delete this search? You can restore it from the Recycling Bin if needed.'
          }
          isDeleting={isDeleting}
        />
      )}
    </div>
  );
};

export default SearchesLibraryPage;
