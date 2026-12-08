import React, { useState, useEffect, useMemo } from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Database,
  Plus,
  Search,
  Trash2,
  Eye,
  Layers,
  Sliders,
  X,
  Link2,
  Sparkles,
  Users,
  Headphones,
  BarChart3,
  Clock,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLocation } from 'react-router-dom';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button, AuroraSpinner } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import {
  BuilderLibraryGrid,
  BuilderLibraryCard,
  BuilderLibraryLoader,
} from '../../components/Builders/Common/BuilderLibraryCard';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { QueryBuilder } from '../../components/Builders/QueryBuilder/QueryBuilder';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';
import { API_BASE_URL } from '../../config';
import { supabase } from '../../lib/supabase';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { builderCache } from '../../utils/builderCache';
import { SavedQueryEntity } from '../../types/queryBuilder';

interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  iconName: string;
  sql: string;
  parameters: SavedQueryEntity['parameters'];
}

const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'recent_records',
    name: 'Recent Module Records',
    description: 'Latest active records across your workspace modules, filterable by status.',
    category: 'Operations',
    iconName: 'Layers',
    sql: `SELECT\n  id,\n  module_id,\n  status,\n  created_at,\n  updated_at\nFROM records\nWHERE (:status IS NULL OR status = :status)\nORDER BY created_at DESC\nLIMIT 50;`,
    parameters: [
      { id: 'p_status', name: 'status', label: 'Record Status', type: 'string', defaultValue: 'active', required: false },
    ],
  },
  {
    id: 'people_orgs',
    name: 'People & Organisations Directory',
    description: 'Combined directory of registered individuals and organisations.',
    category: 'Workforce',
    iconName: 'Users',
    sql: `SELECT\n  p.id,\n  p.party_type,\n  p.status,\n  COALESCE(per.first_name || ' ' || per.last_name, org.legal_name) AS display_name,\n  p.created_at\nFROM parties p\nLEFT JOIN persons per ON per.party_id = p.id\nLEFT JOIN organizations org ON org.party_id = p.id\nORDER BY p.created_at DESC\nLIMIT 100;`,
    parameters: [],
  },
  {
    id: 'service_desk_wrapups',
    name: 'Service Desk Outcomes',
    description: 'Summary of Service Desk sessions grouped by wrap-up outcome and sentiment.',
    category: 'Customer Support',
    iconName: 'Headphones',
    sql: `SELECT\n  outcome,\n  sentiment,\n  COUNT(*) AS total_sessions,\n  ROUND(AVG(csat_score)::numeric, 2) AS avg_csat\nFROM service_desk_wrap_ups\nGROUP BY outcome, sentiment\nORDER BY total_sessions DESC\nLIMIT 50;`,
    parameters: [],
  },
  {
    id: 'records_by_status',
    name: 'Records by Status Summary',
    description: 'Executive count of workspace records grouped by current status.',
    category: 'Executive KPI',
    iconName: 'BarChart3',
    sql: `SELECT\n  status,\n  COUNT(*) AS record_count\nFROM records\nGROUP BY status\nORDER BY record_count DESC\nLIMIT 25;`,
    parameters: [],
  },
];

export const QueriesLibraryPage: React.FC = () => {
  const location = useLocation();
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const tenantId = tenant?.id || '';

  const cacheKey = `queries_${tenantId || 'default'}`;
  const [queries, setQueries] = useState<SavedQueryEntity[]>(() => {
    return builderCache.get<SavedQueryEntity[]>(cacheKey) || [];
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedQuery, setSelectedQuery] = useState<SavedQueryEntity | null>(null);
  const [previewQuery, setPreviewQuery] = useState<SavedQueryEntity | null>(null);
  const [previewParamValues, setPreviewParamValues] = useState<Record<string, any>>({});
  const [queryToDelete, setQueryToDelete] = useState<SavedQueryEntity | null>(null);
  const [deleteDepsCount, setDeleteDepsCount] = useState<number>(0);
  const [isDeleting, setIsDeleting] = useState(false);

  // Dependency ("Where Used") Drawer
  const [depDrawerQuery, setDepDrawerQuery] = useState<SavedQueryEntity | null>(null);
  const [depItems, setDepItems] = useState<DependencyItem[]>([]);
  const [depLoading, setDepLoading] = useState(false);

  // Quick Preview Results State
  const [previewResults, setPreviewResults] = useState<any[]>([]);
  const [previewDurationMs, setPreviewDurationMs] = useState<number>(0);
  const [previewCached, setPreviewCached] = useState<boolean>(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const getAuthToken = async () => {
    const { data: sessData } = await supabase.auth.getSession();
    return sessData?.session?.access_token || session?.access_token || localStorage.getItem('aurora_token') || '';
  };

  const fetchQueries = async () => {
    if (!tenantId) return;
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries`, {
        headers: {
          'x-tenant-id': tenantId,
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setQueries(next);
        builderCache.set(cacheKey, next);
      } else if (!builderCache.has(cacheKey)) {
        setQueries([]);
      }
    } catch (err) {
      console.error('Failed to fetch queries:', err);
      if (!builderCache.has(cacheKey)) setQueries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenantId) fetchQueries();
  }, [tenantId, session?.access_token]);

  useEffect(() => {
    const draftArtifact = (location.state as any)?.draftArtifact;
    if (draftArtifact) {
      const content = draftArtifact.content || {};
      const newQuery: SavedQueryEntity = {
        id: `query_${Date.now()}`,
        tenantId,
        name: draftArtifact.name || 'Untitled Query',
        slug: (draftArtifact.name || 'untitled-query').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: draftArtifact.description || content.description || 'Imported from Solution Studio',
        sql: content.sql || 'SELECT id, status, created_at FROM records ORDER BY created_at DESC LIMIT 50;',
        parameters: content.parameters || [],
        columnsConfig: content.columnsConfig || [],
        status: 'DRAFT',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setSelectedQuery(newQuery);
      setIsBuilderOpen(true);
      toast.success(`Loaded "${draftArtifact.name}" in Queries Studio`);
    }
  }, [location.state, tenantId]);

  useEffect(() => {
    const prefill = (location.state as any)?.prefillSql;
    if (prefill && typeof prefill === 'string') {
      setSelectedQuery({
        id: '',
        tenantId,
        name: 'Untitled Query',
        slug: 'untitled-query',
        description: 'Imported from SQL Explorer',
        sql: prefill,
        parameters: [],
        columnsConfig: [],
        status: 'DRAFT',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setIsBuilderOpen(true);
      toast.info('Opened SQL in Queries Studio');
    }
  }, [location.state, tenantId]);

  const handleOpenDependencies = async (e: React.MouseEvent, query: SavedQueryEntity) => {
    e.stopPropagation();
    setDepDrawerQuery(query);
    setDepItems([]);
    setDepLoading(true);
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${query.id}/dependencies`, {
        headers: { 'x-tenant-id': tenantId, Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDepItems(Array.isArray(data.dependencies) ? data.dependencies : []);
      }
    } catch {
      toast.error('Could not load references for this query.');
    } finally {
      setDepLoading(false);
    }
  };

  const handleDeleteClick = async (e: React.MouseEvent, query: SavedQueryEntity) => {
    e.stopPropagation();
    setQueryToDelete(query);
    setDeleteDepsCount(0);
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${query.id}/dependencies`, {
        headers: { 'x-tenant-id': tenantId, Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setDeleteDepsCount(Number(data.count || 0));
      }
    } catch {
      // Non-blocking
    }
  };

  const confirmDeleteQuery = async () => {
    if (!queryToDelete || !tenantId) return;
    const q = queryToDelete;
    setIsDeleting(true);
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${q.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenantId,
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to delete query');
      }

      await TrashService.softDelete({
        tenantId,
        itemType: 'QUERY',
        itemId: q.id,
        title: q.name,
        subtitle: q.description || `Query: ${q.name}`,
        payload: q,
      }).catch(() => {});

      toast.success(`"${q.name}" moved to Recycling Bin`);
      setQueries((prev) => {
        const next = prev.filter((item) => item.id !== q.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || 'Could not delete query');
    } finally {
      setIsDeleting(false);
      setQueryToDelete(null);
    }
  };

  const runPreview = async (query: SavedQueryEntity, paramsObj: Record<string, any>) => {
    setPreviewResults([]);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${query.id}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ parameters: paramsObj, maxRows: 50 }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Query execution failed');
      setPreviewResults(Array.isArray(data.rows) ? data.rows : []);
      setPreviewDurationMs(Number(data.durationMs || 0));
      setPreviewCached(Boolean(data.cached));
    } catch (err: any) {
      setPreviewError(err.message || 'Could not run this query.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePreviewClick = async (e: React.MouseEvent, query: SavedQueryEntity) => {
    e.stopPropagation();
    const defaults: Record<string, any> = {};
    (query.parameters || []).forEach((p) => {
      defaults[p.name] = p.defaultValue ?? '';
    });
    setPreviewParamValues(defaults);
    setPreviewQuery(query);
    await runPreview(query, defaults);
  };

  const handleCreateNew = (template?: StarterTemplate) => {
    setSelectedQuery({
      id: '',
      tenantId,
      name: template ? template.name : 'Untitled Query',
      slug: template ? template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'untitled-query',
      description: template ? template.description : '',
      category: template ? template.category : 'General',
      iconName: template ? template.iconName : 'Database',
      sql:
        template?.sql ||
        `-- Write a read-only SQL query or switch to Visual Builder\nSELECT id, status, created_at\nFROM records\nORDER BY created_at DESC\nLIMIT 50;`,
      parameters: template ? template.parameters : [],
      columnsConfig: [],
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setIsBuilderOpen(true);
  };

  const filteredQueries = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return queries.filter((q) => {
      const matchesSearch =
        !qLower ||
        q.name.toLowerCase().includes(qLower) ||
        (q.description && q.description.toLowerCase().includes(qLower)) ||
        (q.category && q.category.toLowerCase().includes(qLower)) ||
        (Array.isArray(q.tags) && q.tags.some((t) => t.toLowerCase().includes(qLower)));
      if (filter === 'published') return matchesSearch && q.status === 'PUBLISHED';
      if (filter === 'draft') return matchesSearch && q.status === 'DRAFT';
      return matchesSearch;
    });
  }, [queries, search, filter]);

  const renderQueryIcon = (iconName?: string) => {
    const IconComp = (iconName && (LucideIcons as any)[iconName]) || Database;
    return <IconComp size={15} />;
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Queries"
        description="Build reusable SQL, visual, and Connector datasets that power Searches, Reports, KPIs, and Automations."
        actions={
          <Button
            onClick={() => handleCreateNew()}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Create Query</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-6">
        {/* Search & Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search queries by name, category, or tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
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
              { id: 'draft', label: 'Drafts' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setFilter(mode.id as any)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filter === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-Click Starter Templates Strip */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
            <Sparkles size={12} className="text-indigo-500" />
            <span>Quick-Start Templates</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {STARTER_TEMPLATES.map((tpl) => {
              const IconComp = (LucideIcons as any)[tpl.iconName] || Database;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleCreateNew(tpl)}
                  className="text-left p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:shadow-xs transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <IconComp size={13} />
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {tpl.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Query Cards Grid or Empty State */}
        {loading ? (
          <BuilderLibraryLoader icon={Database} label="Loading queries..." />
        ) : filteredQueries.length === 0 ? (
          <EmptyState
            icon={Database}
            title={search ? 'No queries match your search' : 'No queries created yet'}
            description={
              search
                ? 'Try a different keyword or clear your search filter.'
                : 'Start from a quick-start template above or create a blank query using the Visual Builder or SQL Editor.'
            }
            action={{
              label: 'Create Query',
              onClick: () => handleCreateNew(),
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredQueries.map((query) => (
              <BuilderLibraryCard
                key={query.id}
                onClick={() => {
                  setSelectedQuery(query);
                  setIsBuilderOpen(true);
                }}
                icon={renderQueryIcon(query.iconName)}
                title={query.name}
                subtitle={query.category || (query.slug ? `/${query.slug}` : undefined)}
                description={query.description || 'No description provided.'}
                badge={
                  query.status === 'PUBLISHED' ? (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20">
                      Published
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20">
                      Draft
                    </span>
                  )
                }
                actions={
                  <>
                    <button
                      type="button"
                      onClick={(e) => handleOpenDependencies(e, query)}
                      className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                      title="Where Used"
                    >
                      <Link2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handlePreviewClick(e, query)}
                      className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                      title="Run Preview"
                    >
                      <Eye size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(e, query)}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Query"
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                }
                footerLeft={
                  <span className="inline-flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1">
                      <Sliders size={11} className="text-zinc-400" />
                      {query.parameters?.length || 0} {query.parameters?.length === 1 ? 'param' : 'params'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers size={11} className="text-zinc-400" />
                      {query.columnsConfig?.length || 0} {query.columnsConfig?.length === 1 ? 'col' : 'cols'}
                    </span>
                  </span>
                }
                footerRight={
                  query.updatedAt
                    ? new Date(query.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    : undefined
                }
              />
            ))}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Full Screen Queries Studio */}
      {isBuilderOpen && (
        <QueryBuilder
          initialQuery={selectedQuery}
          onClose={() => {
            setIsBuilderOpen(false);
            setSelectedQuery(null);
            fetchQueries();
          }}
          onSaveSuccess={() => {
            fetchQueries();
          }}
        />
      )}

      {/* Clean Light/Dark Quick Preview Modal */}
      {previewQuery && (
        <AuroraModal
          isOpen={Boolean(previewQuery)}
          onClose={() => setPreviewQuery(null)}
          className="max-w-4xl max-h-[85vh]"
        >
          <AuroraModalHeader
            title={previewQuery.name}
            subtitle="Read-only preview using live workspace data"
            badge={previewDurationMs > 0 ? `${previewDurationMs}ms${previewCached ? ' · Cached' : ''}` : undefined}
            icon={<Database size={16} />}
            tone="indigo"
            onClose={() => setPreviewQuery(null)}
          />

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* Parameter Inputs if any */}
            {previewQuery.parameters && previewQuery.parameters.length > 0 && (
              <div className="flex flex-wrap items-end gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {previewQuery.parameters.map((p) => (
                  <div key={p.id || p.name} className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                      {p.label || p.name}
                    </label>
                    <input
                      type={p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text'}
                      value={previewParamValues[p.name] ?? ''}
                      onChange={(e) =>
                        setPreviewParamValues((prev) => ({ ...prev, [p.name]: e.target.value }))
                      }
                      className="h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => runPreview(previewQuery, previewParamValues)}
                  disabled={previewLoading}
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Play size={12} className="fill-current" />
                  <span>Re-run</span>
                </button>
              </div>
            )}

            {previewLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-zinc-500 dark:text-zinc-400 text-xs">
                <AuroraSpinner size={16} />
                <span>Running query...</span>
              </div>
            ) : previewError ? (
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                <p className="font-semibold">Unable to run query</p>
                <p className="mt-1">{previewError}</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <span>Showing {previewResults.length} records</span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <Clock size={11} />
                    {previewDurationMs}ms
                  </span>
                </div>
                {previewResults.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-8 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                    No records matched the current parameters.
                  </p>
                ) : (
                  <div className="max-h-80 overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold">
                        <tr>
                          {Object.keys(previewResults[0]).map((col) => (
                            <th key={col} className="px-3 py-2 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                        {previewResults.map((r, i) => (
                          <tr key={i} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                            {Object.keys(previewResults[0]).map((col) => (
                              <td
                                key={col}
                                className="px-3 py-2 whitespace-nowrap text-zinc-700 dark:text-zinc-300 font-mono text-[11px] max-w-[240px] truncate"
                              >
                                {r[col] === null || r[col] === undefined
                                  ? '—'
                                  : typeof r[col] === 'object'
                                    ? JSON.stringify(r[col])
                                    : String(r[col])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <AuroraModalFooter>
            <button type="button" onClick={() => setPreviewQuery(null)} className={AURORA_MODAL_CANCEL_BTN}>
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                const q = previewQuery;
                setPreviewQuery(null);
                setSelectedQuery(q);
                setIsBuilderOpen(true);
              }}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              Open in Queries Studio
            </button>
          </AuroraModalFooter>
        </AuroraModal>
      )}

      {/* Where Used Dependency Drawer */}
      {depDrawerQuery && (
        <DependencyDrawer
          isOpen={Boolean(depDrawerQuery)}
          onClose={() => setDepDrawerQuery(null)}
          entityName={depDrawerQuery.name}
          entityType="Query"
          dependencies={depLoading ? [] : depItems}
        />
      )}

      {/* Impact-Aware Delete Confirmation Modal */}
      {queryToDelete && (
        <DeleteConfirmationModal
          isOpen={Boolean(queryToDelete)}
          onClose={() => setQueryToDelete(null)}
          onConfirm={confirmDeleteQuery}
          title={`Delete "${queryToDelete.name}"`}
          description={
            deleteDepsCount > 0
              ? `Warning: This query is actively referenced in ${deleteDepsCount} ${deleteDepsCount === 1 ? 'place' : 'places'} (KPIs, Reports, Pages, Automations, or Agents). Deleting it may break those assets.`
              : 'Are you sure you want to delete this saved query? You can restore it from the Recycling Bin if needed.'
          }
          isDeleting={isDeleting}
        />
      )}
    </div>
  );
};

export default QueriesLibraryPage;
