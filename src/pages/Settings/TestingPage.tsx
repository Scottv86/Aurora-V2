import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FlaskConical,
  Plus,
  Search,
  Trash2,
  X,
  Globe,
  Layers,
  Boxes,
  ListChecks,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';
import { TestStudio } from '../../components/Builders/TestStudio/TestStudio';
import { CONFIGURE_INPUT } from '../../components/Settings/ConfigurePrimitives';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { testingApi } from '../../services/testingService';
import { builderCache } from '../../utils/builderCache';
import type { TestSuite } from '../../types/testing';

export const TestingPage: React.FC = () => {
  const { session } = useAuth();
  const { tenant, environment } = usePlatform();
  const token = session?.access_token || '';
  const tenantId = tenant?.id || '';
  const cacheKey = `test_suites_${tenantId || 'default'}`;

  const [suites, setSuites] = useState<TestSuite[]>(() => builderCache.get<TestSuite[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'aurora' | 'external' | 'gates'>('all');

  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [selectedSuite, setSelectedSuite] = useState<TestSuite | null>(null);
  const [suiteDraftDetails, setSuiteDraftDetails] = useState<{ name: string; description: string }>({
    name: '',
    description: '',
  });

  useEffect(() => {
    if (selectedSuite) {
      setSuiteDraftDetails({
        name: selectedSuite.name || '',
        description: selectedSuite.description || '',
      });
    } else {
      setSuiteDraftDetails({ name: '', description: '' });
    }
  }, [selectedSuite?.id, isStudioOpen]);

  const [suiteToDelete, setSuiteToDelete] = useState<TestSuite | null>(null);
  const [suiteDeleteWarnings, setSuiteDeleteWarnings] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const openDeleteSuiteModal = async (suite: TestSuite) => {
    setSuiteToDelete(suite);
    setSuiteDeleteWarnings([]);
    if (!token || !tenantId) return;
    try {
      const impact = await testingApi.getSuiteImpact(token, tenantId, suite.id);
      setSuiteDeleteWarnings(impact.warnings || []);
    } catch {
      // Fallback to default confirmation text
    }
  };

  // Scaffold from Solution modal
  const [solutions, setSolutions] = useState<Array<{ id: string; name: string; category: string; status: string; artifactCount: number }>>([]);
  const [showScaffoldModal, setShowScaffoldModal] = useState(false);
  const [selectedSolutionId, setSelectedSolutionId] = useState('');
  const [scaffolding, setScaffolding] = useState(false);

  const fetchSuites = useCallback(async () => {
    if (!token || !tenantId) return;
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const [suitesData, solData] = await Promise.all([
        testingApi.listSuites(token, tenantId),
        testingApi.listSolutions(token, tenantId).catch((): Array<{ id: string; name: string; category: string; status: string; artifactCount: number }> => []),
      ]);
      setSuites(suitesData);
      builderCache.set(cacheKey, suitesData);
      setSolutions(solData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load test suites');
    } finally {
      setLoading(false);
    }
  }, [token, tenantId, cacheKey]);

  useEffect(() => {
    fetchSuites();
  }, [fetchSuites]);

  const confirmDeleteSuite = async () => {
    if (!suiteToDelete || !token || !tenantId) return;
    setIsDeleting(true);
    try {
      await testingApi.deleteSuite(token, tenantId, suiteToDelete.id);
      toast.success(`Deleted "${suiteToDelete.name}"`);
      setSuites((prev) => {
        const next = prev.filter((s) => s.id !== suiteToDelete.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete test suite');
    } finally {
      setIsDeleting(false);
      setSuiteToDelete(null);
    }
  };

  const handleScaffoldFromSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSolutionId || !token || !tenantId) return;
    setScaffolding(true);
    try {
      const created = await testingApi.scaffoldFromSolution(
        token,
        tenantId,
        selectedSolutionId,
        environment || 'DEV'
      );
      toast.success(`Generated "${created.name}"`);
      setShowScaffoldModal(false);
      setSelectedSolutionId('');
      await fetchSuites();
      setSelectedSuite(created);
      setIsStudioOpen(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to scaffold test suite');
    } finally {
      setScaffolding(false);
    }
  };

  const filteredSuites = useMemo(() => {
    return suites.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q)) ||
        (s.category && s.category.toLowerCase().includes(q)) ||
        (s.baseUrl && s.baseUrl.toLowerCase().includes(q));
      if (!matchesSearch) return false;
      if (filterTab === 'aurora') return s.targetType === 'AURORA_APP';
      if (filterTab === 'external') return s.targetType === 'EXTERNAL_URL';
      if (filterTab === 'gates') return s.isDeployGate;
      return true;
    });
  }, [suites, search, filterTab]);

  const testLifecycle = useStudioLifecycle({
    studioType: 'test',
    artifactId: isStudioOpen && selectedSuite?.id ? String(selectedSuite.id) : null,
    artifactName: suiteDraftDetails.name || selectedSuite?.name || 'New Test Suite',
    isDirty,
    solutionId: selectedSuite?.solutionId || null,
    getSnapshot: () => ({ ...(selectedSuite || {}), ...suiteDraftDetails }),
  });

  return (
    <StudioAccessGuard studioName="Test Studio">
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized Studio PageHeader matching Workflows, Forms, Queries, etc. */}
      <PageHeader
        title="Tests"
        description="Build automated test suites, record business processes, run guided UAT checks, and enforce deployment gates across Aurora and external websites."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowScaffoldModal(true)}
              className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs px-3.5 py-2.5 rounded-xl transition-all cursor-pointer"
            >
              <Boxes size={15} />
              <span>Generate from Solution</span>
            </button>
            <Button
              onClick={() => {
                setSelectedSuite(null);
                setIsStudioOpen(true);
              }}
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
        {/* Compact Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search tests..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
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

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg w-full sm:w-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'aurora', label: 'Aurora Apps' },
              { id: 'external', label: 'External URLs' },
              { id: 'gates', label: 'Deploy Gates' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as any)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Standardized Google-Style Studio Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={FlaskConical} label="Loading tests..." />
        ) : filteredSuites.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="No test suites found"
            description="Create automated test suites, record process steps, and set up UAT checklists across Aurora and external websites."
            action={{
              label: 'Create',
              onClick: () => {
                setSelectedSuite(null);
                setIsStudioOpen(true);
              },
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredSuites.map((suite) => (
              <BuilderLibraryCard
                key={suite.id}
                icon={suite.targetType === 'EXTERNAL_URL' ? <Globe size={16} /> : <FlaskConical size={16} />}
                title={suite.name}
                subtitle={suite.baseUrl || suite.category}
                description={suite.description || 'No description provided.'}
                badge={
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      suite.targetType === 'EXTERNAL_URL'
                        ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {suite.targetType === 'EXTERNAL_URL' ? 'External' : 'Aurora'}
                  </span>
                }
                actions={
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteSuiteModal(suite);
                    }}
                    className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Delete Test Suite"
                  >
                    <Trash2 size={13} />
                  </button>
                }
                footerLeft={
                  <span className="inline-flex items-center gap-1">
                    <ListChecks size={12} />
                    {suite._count?.testCases ?? 0} {(suite._count?.testCases ?? 0) === 1 ? 'case' : 'cases'}
                  </span>
                }
                footerRight={
                  suite.isDeployGate ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      <ShieldCheck size={11} />
                      Gate
                    </span>
                  ) : suite.latestRun ? (
                    <span
                      className={`text-[10px] font-semibold ${
                        suite.latestRun.status === 'PASSED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : suite.latestRun.status === 'FAILED'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-zinc-500'
                      }`}
                    >
                      {suite.latestRun.status}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                      <Layers size={11} />
                      {suite.environment}
                    </span>
                  )
                }
                onClick={() => {
                  setSelectedSuite(suite);
                  setIsStudioOpen(true);
                }}
              />
            ))}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Standardized Full-Screen Test Studio Modal (identical to Workflow Studio, Form Studio, etc.) */}
      <InContextBuilderModal
        isOpen={isStudioOpen}
        onClose={() => {
          setIsStudioOpen(false);
          setIsDirty(false);
          setSelectedSuite(null);
          fetchSuites();
        }}
        isDirty={isDirty}
        onDiscardAndExit={() => {
          setIsDirty(false);
          setIsStudioOpen(false);
          setSelectedSuite(null);
        }}
        title={suiteDraftDetails.name || selectedSuite?.name || 'New Test Suite'}
        builderName="Test Studio"
        builderIcon={FlaskConical}
        backLabel="Back to Tests"
        builderContext={{ mode: 'global' }}
        lifecycle={isStudioOpen ? testLifecycle : undefined}
        artifactDetails={{
          artifactType: 'Test Suite',
          name: suiteDraftDetails.name,
          description: suiteDraftDetails.description,
          placeholder: 'Untitled Test Suite',
          promptOnLaunch: Boolean(isStudioOpen && !selectedSuite?.id),
          onCancelCreate: () => {
            setIsStudioOpen(false);
            setIsDirty(false);
            setSelectedSuite(null);
          },
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setSuiteDraftDetails({ name: nextName, description: nextDesc });
            setIsDirty(true);
          },
        }}
        siblings={suites.map((s) => ({
          id: s.id,
          name: s.name,
          badge: s.targetType === 'EXTERNAL_URL' ? 'External' : 'Aurora',
        }))}
        activeSiblingId={selectedSuite?.id}
        onSelectSibling={(id) => {
          const next = suites.find((s) => s.id === id) || null;
          setSelectedSuite(next);
          setIsDirty(false);
        }}
      >
        <TestStudio
          initialSuiteId={selectedSuite?.id || null}
          externalName={suiteDraftDetails.name}
          externalDescription={suiteDraftDetails.description}
          onDetailsChange={(details) => setSuiteDraftDetails(details)}
          onDirtyChange={setIsDirty}
          onSuiteSaved={(saved) => {
            setSelectedSuite(saved);
            setSuiteDraftDetails({ name: saved.name, description: saved.description || '' });
            fetchSuites();
          }}
        />
      </InContextBuilderModal>

      {/* Delete Confirmation with Impact Awareness */}
      <DeleteConfirmationModal
        isOpen={Boolean(suiteToDelete)}
        onClose={() => {
          setSuiteToDelete(null);
          setSuiteDeleteWarnings([]);
        }}
        onConfirm={confirmDeleteSuite}
        title="Delete Test Suite"
        description={
          suiteDeleteWarnings.length > 0
            ? `Deleting this suite has the following impact:\n• ${suiteDeleteWarnings.join('\n• ')}`
            : 'Are you sure you want to delete this test suite and all its test cases and run history?'
        }
        itemName={suiteToDelete?.name}
        isDeleting={isDeleting}
      />

      {/* Generate from Solution Modal */}
      <AuroraModal
        isOpen={showScaffoldModal}
        onClose={() => setShowScaffoldModal(false)}
        size="md"
      >
        <form onSubmit={handleScaffoldFromSolution}>
          <AuroraModalHeader
            title="Generate Test Suite from Solution"
            subtitle="Creates a Deployment Gate suite with starter UI, workflow, validation, and UAT checks for every item in the selected Solution."
            icon={<Boxes size={18} />}
            onClose={() => setShowScaffoldModal(false)}
          />
          <div className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Solution
              </label>
              <select
                required
                value={selectedSolutionId}
                onChange={(e) => setSelectedSolutionId(e.target.value)}
                className={CONFIGURE_INPUT}
              >
                <option value="">Choose a Solution...</option>
                {solutions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.artifactCount} items · {s.status})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setShowScaffoldModal(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={scaffolding || !selectedSolutionId}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              {scaffolding ? 'Generating...' : 'Generate Test Suite'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
    </StudioAccessGuard>
  );
};
