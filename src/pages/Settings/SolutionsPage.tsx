import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Boxes, Plus, Search, Trash2, Sparkles, FileText, Upload, X
} from 'lucide-react';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { toast } from 'sonner';
import { SolutionBlueprint } from '../../types/solutions';
import { NewSolutionModal, TEMPLATE_SOLUTIONS } from '../../components/Modals/NewSolutionModal';
import { SolutionBuilderStudio } from '../../components/Builders/SolutionBuilder/SolutionBuilderStudio';
import { EmptyState } from '../../components/UI/EmptyState';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../context/PlatformContext';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { supabase } from '../../lib/supabase';
import { builderCache } from '../../utils/builderCache';

const getAuthToken = async (): Promise<string> => {
  const authDataStr = localStorage.getItem('aurora_auth');
  if (authDataStr) {
    try {
      const authData = JSON.parse(authDataStr);
      if (authData?.access_token || authData?.token) return authData.access_token || authData.token;
    } catch (e) {}
  }
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) return session.access_token;
  } catch (e) {}
  return '';
};

export const SolutionsPage: React.FC = () => {
  const { tenant } = usePlatform();
  const cacheKey = `solutions_${tenant?.id || 'default'}`;
  const [searchParams, setSearchParams] = useSearchParams();
  const [solutions, setSolutions] = useState<SolutionBlueprint[]>(() => builderCache.get<SolutionBlueprint[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'ACTIVE' | 'DRAFTS'>('ALL');

  const fetchSolutions = React.useCallback(async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const token = await getAuthToken();

      const res = await fetch(`${API_BASE_URL}/api/solutions`, {
        headers: {
          'x-tenant-id': tenant?.id || 'default-tenant',
          ...(token && { 'Authorization': `Bearer ${token}` })
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.solutions)) {
          setSolutions(data.solutions);
          builderCache.set(cacheKey, data.solutions);
        }
      }
    } catch (err) {
      console.error('Failed to fetch solutions:', err);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, cacheKey]);

  useEffect(() => {
    fetchSolutions();
  }, [fetchSolutions, searchParams]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Derived Studio States directly from searchParams
  const isStudioActive = searchParams.get('mode') === 'studio' || searchParams.get('mode') === 'builder' || searchParams.has('id');
  const solutionParamId = searchParams.get('id');

  const activeSolution = useMemo(() => {
    if (!solutionParamId) return null;
    return solutions.find(s => s.id === solutionParamId) || TEMPLATE_SOLUTIONS.find(s => s.id === solutionParamId) || null;
  }, [solutionParamId, solutions]);

  const filteredSolutions = useMemo(() => {
    return solutions.filter(sol => {
      const name = sol.name || '';
      const description = sol.description || '';
      const category = sol.category || '';
      const matchesSearch = name.toLowerCase().includes(search.toLowerCase()) || 
                            description.toLowerCase().includes(search.toLowerCase()) ||
                            category.toLowerCase().includes(search.toLowerCase());
      if (activeTab === 'ACTIVE') return matchesSearch && sol.status === 'ACTIVE';
      if (activeTab === 'DRAFTS') return matchesSearch && sol.status === 'DRAFT';
      return matchesSearch;
    });
  }, [solutions, search, activeTab]);

  const handleCreateNewClick = () => {
    setIsModalOpen(true);
  };

  const handleSelectBlank = () => {
    setIsModalOpen(false);
    setSearchParams({ mode: 'studio' });
  };

  const handleSelectTemplate = (template: SolutionBlueprint) => {
    setIsModalOpen(false);
    setSearchParams({ mode: 'studio', id: template.id });
  };

  const handleEditSolutionCard = (sol: SolutionBlueprint) => {
    setSearchParams({ mode: 'studio', id: sol.id });
  };

  const handleCloseStudio = () => {
    setSearchParams({});
    fetchSolutions();
  };

  const [solutionToDelete, setSolutionToDelete] = useState<SolutionBlueprint | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent, sol: SolutionBlueprint) => {
    e.stopPropagation();
    setSolutionToDelete(sol);
  };

  const confirmDeleteSolution = async () => {
    if (!solutionToDelete) return;
    const sol = solutionToDelete;
    setIsDeleting(true);
    setSolutions(prev => {
      const next = prev.filter(s => s.id !== sol.id);
      builderCache.set(cacheKey, next);
      return next;
    });
    try {
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'SOLUTION',
          itemId: sol.id,
          title: sol.name,
          subtitle: sol.description || `Solution Blueprint`,
          payload: sol
        });
      }
      const token = await getAuthToken();

      await fetch(`${API_BASE_URL}/api/solutions/${sol.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || 'default-tenant',
          ...(token && { 'Authorization': `Bearer ${token}` })
        }
      }).catch(() => {});
      toast.success('Solution blueprint moved to Recycling Bin');
    } catch (err) {
      console.error('Failed to delete solution from API:', err);
      toast.error('Failed to delete solution');
    } finally {
      setIsDeleting(false);
      setSolutionToDelete(null);
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* New Solution Modal */}
      <NewSolutionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSelectBlank={handleSelectBlank}
        onSelectTemplate={handleSelectTemplate}
      />

      {/* Page Header */}
      <PageHeader
        title="Solutions"
        description="Package, deploy, and manage end-to-end solution blueprints, application bundles, and multi-module configurations."
        actions={
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-medium text-xs px-3.5 py-2.5 rounded-xl transition-all cursor-pointer">
              <Upload size={14} />
              <span>Import JSON</span>
              <input
                type="file"
                accept=".json,.aurora-solution.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const parsed = JSON.parse(String(reader.result || '{}'));
                      if (!Array.isArray(parsed.artifacts)) {
                        throw new Error('Invalid Solution package (missing artifacts array).');
                      }
                      const importedSol = {
                        id: `sol_import_${Date.now()}`,
                        name: parsed.name || file.name.replace(/\.json$/i, ''),
                        description: parsed.description || 'Imported Solution package',
                        category: parsed.category || 'Operations',
                        version: parsed.version || '1.0.0',
                        status: 'DRAFT',
                        artifacts: parsed.artifacts,
                        connectedModules: [],
                        chatMessages: [],
                      } as unknown as SolutionBlueprint;
                      setSolutions((prev) => [importedSol, ...prev]);
                      setSearchParams({ mode: 'studio', id: importedSol.id });
                      toast.success(`Imported "${importedSol.name}" into Solution Studio.`);
                    } catch (err: any) {
                      toast.error(err?.message || 'Failed to import Solution JSON.');
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </label>
            <Button
              onClick={handleCreateNewClick}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span>Create</span>
            </Button>
          </div>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {/* Compact Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search solutions..."
              className="w-full h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'ACTIVE', label: 'Active' },
              { id: 'DRAFTS', label: 'Drafts' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <BuilderLibraryLoader icon={Boxes} label="Loading solutions..." />
        ) : filteredSolutions.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No solutions found"
            description="Create a new solution blueprint to bundle modules, workflows, and form layouts into a deployable package."
            action={{
              label: "Create",
              onClick: handleCreateNewClick
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredSolutions.map((sol) => {
              const artifactCount = Array.isArray(sol.artifacts) ? sol.artifacts.length : (sol.artifactsCount ?? 0);
              const sourceCount = Array.isArray(sol.contextSources) ? sol.contextSources.length : 0;

              return (
                <BuilderLibraryCard
                  key={sol.id}
                  onClick={() => handleEditSolutionCard(sol)}
                  icon={<Boxes size={15} />}
                  title={sol.name}
                  subtitle={sol.category || undefined}
                  description={sol.description}
                  badge={
                    sol.status === 'ACTIVE' ? (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20">
                        Active
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                        Draft
                      </span>
                    )
                  }
                  actions={
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(e, sol)}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Solution"
                    >
                      <Trash2 size={13} />
                    </button>
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles size={11} className="text-indigo-500" />
                        {artifactCount} {artifactCount === 1 ? 'artifact' : 'artifacts'}
                      </span>
                      {sourceCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          · <FileText size={11} className="text-zinc-400" /> {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
                        </span>
                      )}
                    </span>
                  }
                  footerRight={
                    sol.version ? (
                      <span className="font-mono text-[10px] text-zinc-400">{sol.version}</span>
                    ) : undefined
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}

        <DeleteConfirmationModal
          isOpen={Boolean(solutionToDelete)}
          onClose={() => setSolutionToDelete(null)}
          onConfirm={confirmDeleteSolution}
          title="Delete Solution Blueprint"
          description="Are you sure you want to delete this solution blueprint? It will be moved to the Recycling Bin."
          itemName={solutionToDelete?.name}
          isDeleting={isDeleting}
        />
      </div>

      {isStudioActive && (
        <SolutionBuilderStudio
          initialSolution={activeSolution}
          onClose={handleCloseStudio}
          onSaveSuccess={fetchSolutions}
        />
      )}
    </div>
  );
};
