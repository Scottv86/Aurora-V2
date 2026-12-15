import React, { useState, useEffect, useMemo } from 'react';
import {
  Target, Plus, Search, Trash2, Edit2, Copy, Link2, Share2, X,
  ShieldCheck, FolderKanban, MessageSquarePlus, ChevronRight, Sparkles, Mail, MonitorPlay
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { ShareEmbedModal } from '../../components/Builders/Common/ShareEmbedModal';
import { KpiBuilder } from '../../components/Builders/KpiBuilder/KpiBuilder';
import {
  KpiDefinition, KpiEvaluationResult, KpiScorecard, KpiUsageReference, KpiScorecardCheckIn
} from '../../types/kpi';
import { KpiService } from '../../services/kpiService';
import { usePlatform } from '../../hooks/usePlatform';
import { TrashService } from '../../services/trashService';
import { cn } from '../../lib/utils';

export const KpiLibraryPage: React.FC = () => {
  const { tenant, currentUser, isSuperAdmin, currentRoleId } = usePlatform() as any;
  const tenantId = tenant?.id || '';

  const canManageMetrics = useMemo(() => {
    const role = String(currentRoleId || currentUser?.role || '').toLowerCase();
    return Boolean(isSuperAdmin) || ['admin', 'superadmin', 'super_admin', 'tenant_admin', 'owner', ''].includes(role);
  }, [isSuperAdmin, currentRoleId, currentUser?.role]);

  // Top-level Library View: Metrics Dictionary vs Executive Scorecards
  const [viewMode, setViewMode] = useState<'metrics' | 'scorecards'>('metrics');

  const [kpis, setKpis] = useState<KpiDefinition[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, KpiEvaluationResult>>({});
  const [scorecards, setScorecards] = useState<KpiScorecard[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'DRAFT'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [certifiedOnly, setCertifiedOnly] = useState(false);

  // Studio & Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedKpi, setSelectedKpi] = useState<KpiDefinition | null>(null);
  const [kpiToDelete, setKpiToDelete] = useState<KpiDefinition | null>(null);
  const [deleteConflictUsages, setDeleteConflictUsages] = useState<KpiUsageReference[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [shareKpi, setShareKpi] = useState<KpiDefinition | null>(null);
  const [dependencyKpi, setDependencyKpi] = useState<KpiDefinition | null>(null);
  const [dependencyItems, setDependencyItems] = useState<DependencyItem[]>([]);

  // Scorecard Editor State
  const [editingScorecard, setEditingScorecard] = useState<Partial<KpiScorecard> | null>(null);
  const [checkInTarget, setCheckInTarget] = useState<{ scorecardId: string; itemId: string } | null>(null);
  const [checkInStatus, setCheckInStatus] = useState<KpiScorecardCheckIn['status']>('on_track');
  const [checkInNote, setCheckInNote] = useState('');
  const [digestScorecard, setDigestScorecard] = useState<KpiScorecard | null>(null);
  const [digestRecipients, setDigestRecipients] = useState('');
  const [digestSchedule, setDigestSchedule] = useState('0 9 * * 1');
  const [isSchedulingDigest, setIsSchedulingDigest] = useState(false);

  const handleOpenUsages = async (kpi: KpiDefinition) => {
    setDependencyKpi(kpi);
    setDependencyItems([]);
    const usages = await KpiService.getUsages(tenantId, kpi.id);
    setDependencyItems(
      usages.map((u, idx) => ({
        id: `${u.entityId}_${idx}`,
        name: u.locationLabel ? `${u.entityName} · ${u.locationLabel}` : u.entityName,
        type: u.surface === 'site_portal' ? 'site' : u.surface === 'page_widget' ? 'workspace' : 'module',
        url: u.route
      }))
    );
  };

  // Single-round-trip batched evaluation (no N+1 requests)
  const evaluateAllInBatch = async (list: KpiDefinition[]) => {
    if (!tenantId || list.length === 0) return;
    try {
      const batch = await KpiService.evaluateBatch(
        tenantId,
        list.map((k) => ({ key: k.id, kpiId: k.id }))
      );
      setEvaluations(batch.results || {});
    } catch (err) {
      console.warn('Batch metric evaluation failed:', err);
    }
  };

  const loadData = async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const [data, cards] = await Promise.all([
        KpiService.getKpis(tenantId),
        KpiService.getScorecards(tenantId)
      ]);
      setKpis(data);
      setScorecards(cards);
      evaluateAllInBatch(data);
    } catch (err) {
      console.error('Failed to load metrics:', err);
      toast.error('Failed to load metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tenantId]);

  const handleAddStarterTemplates = async () => {
    if (!tenantId) return;
    try {
      const starters: Partial<KpiDefinition>[] = [
        {
          name: 'Total Active Records',
          slug: 'total-active-records',
          description: 'Cumulative count of records across your primary workspace module.',
          category: 'Operations',
          iconName: 'Layers',
          sourceType: 'module_record',
          sourceConfig: { aggregateType: 'count', filters: [] },
          format: 'number',
          trendDirection: 'higher_is_better',
          timeHorizon: 'mtd',
          status: 'DRAFT'
        },
        {
          name: 'Service Desk CSAT',
          slug: 'service-desk-csat',
          description: 'Average customer satisfaction score across wrapped-up Service Desk sessions.',
          category: 'Support',
          iconName: 'Headset',
          sourceType: 'service_desk',
          sourceConfig: { aggregateType: 'avg', aggregateField: 'csatScore', filters: [] },
          format: 'number',
          formatOptions: { decimalPrecision: 2, suffix: ' / 5' },
          trendDirection: 'higher_is_better',
          targetValue: 4.5,
          thresholds: [
            { condition: 'gte', value: 4.5, color: 'emerald', label: 'Excellent' },
            { condition: 'lt', value: 3.5, color: 'rose', label: 'Needs Attention' }
          ],
          timeHorizon: 'trailing_30d',
          status: 'ACTIVE'
        }
      ];
      await Promise.all(starters.map((s) => KpiService.saveKpi(tenantId, s)));
      toast.success('Starter metric templates added');
      loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not add starter templates');
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    kpis.forEach((k) => { if (k.category) set.add(k.category); });
    return Array.from(set).sort();
  }, [kpis]);

  const filteredKpis = useMemo(() => {
    return kpis.filter((k) => {
      const matchSearch = !search ||
        k.name.toLowerCase().includes(search.toLowerCase()) ||
        k.description?.toLowerCase().includes(search.toLowerCase()) ||
        k.category?.toLowerCase().includes(search.toLowerCase()) ||
        k.slug?.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === 'all' || k.status === statusFilter;
      const matchCategory = categoryFilter === 'all' || k.category === categoryFilter;
      const matchCertified = !certifiedOnly || Boolean(k.certified);
      return matchSearch && matchStatus && matchCategory && matchCertified;
    });
  }, [kpis, search, statusFilter, categoryFilter, certifiedOnly]);

  const summaryStats = useMemo(() => {
    const active = kpis.filter((k) => k.status === 'ACTIVE').length;
    const certified = kpis.filter((k) => k.certified).length;
    const alerting = Object.values(evaluations).filter((e) => e.statusColor === 'rose' || e.statusColor === 'amber').length;
    return { total: kpis.length, active, certified, alerting };
  }, [kpis, evaluations]);

  const handleOpenDelete = async (kpi: KpiDefinition) => {
    setKpiToDelete(kpi);
    setDeleteConflictUsages([]);
    const usages = await KpiService.getUsages(tenantId, kpi.id);
    setDeleteConflictUsages(usages);
  };

  const handleDeleteConfirm = async () => {
    if (!kpiToDelete) return;
    setIsDeleting(true);
    try {
      const force = deleteConflictUsages.length > 0;
      const delRes = await KpiService.deleteKpi(tenantId, kpiToDelete.id, force);
      if (!delRes.success) {
        if (delRes.conflictUsages) setDeleteConflictUsages(delRes.conflictUsages);
        toast.error(delRes.error || 'Metric is actively used and cannot be deleted yet.');
        setIsDeleting(false);
        return;
      }

      await TrashService.softDelete({
        tenantId,
        itemType: 'KPI',
        itemId: kpiToDelete.id,
        title: kpiToDelete.name,
        payload: kpiToDelete
      });

      toast.success(`Metric "${kpiToDelete.name}" deleted`);
      setKpis((prev) => prev.filter((k) => k.id !== kpiToDelete.id));
      setKpiToDelete(null);
      setDeleteConflictUsages([]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete metric');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClone = async (kpi: KpiDefinition) => {
    try {
      const cloned = await KpiService.saveKpi(tenantId, {
        ...kpi,
        id: undefined,
        name: `${kpi.name} (Copy)`,
        slug: `${kpi.slug}-copy-${Date.now().toString().slice(-4)}`,
        status: 'DRAFT'
      });
      toast.success('Metric duplicated as Draft');
      setKpis((prev) => [cloned, ...prev]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to duplicate metric');
    }
  };

  // Scorecard Handlers
  const handleSaveScorecard = async () => {
    if (!editingScorecard?.name?.trim()) {
      toast.error('Scorecard name is required');
      return;
    }
    try {
      const saved = await KpiService.saveScorecard(tenantId, editingScorecard);
      setScorecards((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
      });
      setEditingScorecard(null);
      toast.success('Scorecard saved');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save scorecard');
    }
  };

  const handleDeleteScorecard = async (id: string) => {
    const ok = await KpiService.deleteScorecard(tenantId, id);
    if (ok) {
      setScorecards((prev) => prev.filter((s) => s.id !== id));
      toast.success('Scorecard deleted');
    }
  };

  const handleAddCheckIn = async () => {
    if (!checkInTarget || !checkInNote.trim()) return;
    const sc = scorecards.find((s) => s.id === checkInTarget.scorecardId);
    if (!sc) return;
    const updatedItems = sc.items.map((item) => {
      if (item.id !== checkInTarget.itemId) return item;
      const entry: KpiScorecardCheckIn = {
        id: `ci_${Date.now()}`,
        status: checkInStatus,
        note: checkInNote.trim(),
        authorName: currentUser?.displayName || currentUser?.email || 'Team Member',
        createdAt: new Date().toISOString()
      };
      return { ...item, checkIns: [entry, ...(item.checkIns || [])] };
    });
    const saved = await KpiService.saveScorecard(tenantId, { ...sc, items: updatedItems });
    setScorecards((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    setCheckInTarget(null);
    setCheckInNote('');
    toast.success('Check-in note added');
  };

  const handleScheduleDigest = async () => {
    if (!digestScorecard || !digestRecipients.trim()) {
      toast.error('Please enter at least one recipient email');
      return;
    }
    setIsSchedulingDigest(true);
    try {
      const res = await KpiService.scheduleScorecardDigest(tenantId, digestScorecard.id, {
        recipients: digestRecipients.trim(),
        schedule: digestSchedule
      });
      toast.success(`Scheduled digest automation "${res.automationName}"`);
      setDigestScorecard(null);
      setDigestRecipients('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to schedule digest');
    } finally {
      setIsSchedulingDigest(false);
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Metrics Studio"
        description="Create and govern trusted business metrics, formulas, targets, and executive scorecards across Aurora."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('metrics')}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
                  viewMode === 'metrics'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <Target size={13} /> Metrics
              </button>
              <button
                type="button"
                onClick={() => setViewMode('scorecards')}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5',
                  viewMode === 'scorecards'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <FolderKanban size={13} /> Scorecards ({scorecards.length})
              </button>
            </div>

            {canManageMetrics ? (
              viewMode === 'metrics' ? (
                <Button
                  onClick={() => { setSelectedKpi(null); setIsBuilderOpen(true); }}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Create Metric</span>
                </Button>
              ) : (
                <Button
                  onClick={() => setEditingScorecard({ name: '', description: '', items: [] })}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Plus size={15} />
                  <span>New Scorecard</span>
                </Button>
              )
            ) : (
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                View Only
              </span>
            )}
          </div>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {viewMode === 'metrics' ? (
          <>
            {/* Compact Summary Strip */}
            {!loading && kpis.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Metrics', val: summaryStats.total, tone: 'text-zinc-900 dark:text-white' },
                  { label: 'Active', val: summaryStats.active, tone: 'text-emerald-600 dark:text-emerald-400' },
                  { label: 'Certified', val: summaryStats.certified, tone: 'text-indigo-600 dark:text-indigo-400' },
                  { label: 'Warning / Critical', val: summaryStats.alerting, tone: summaryStats.alerting > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-500' }
                ].map((s) => (
                  <div key={s.label} className="px-4 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">{s.label}</span>
                    <span className={cn('text-lg font-semibold tabular-nums', s.tone)}>{s.val}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Search metrics..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {categories.length > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-8 px-2.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setCertifiedOnly((v) => !v)}
                  className={cn(
                    'h-8 px-2.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                    certifiedOnly
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                  )}
                >
                  <ShieldCheck size={13} /> Certified Only
                </button>
              </div>

              <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'ACTIVE', label: 'Active' },
                  { id: 'DRAFT', label: 'Drafts' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setStatusFilter(mode.id as any)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer',
                      statusFilter === mode.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <BuilderLibraryLoader icon={Target} label="Loading metrics..." />
            ) : filteredKpis.length === 0 ? (
              <div className="space-y-3">
                <EmptyState
                  icon={Target}
                  title={search || categoryFilter !== 'all' || certifiedOnly ? 'No metrics match your filters' : 'No metrics created yet'}
                  description={
                    search || categoryFilter !== 'all' || certifiedOnly
                      ? 'Try clearing your search or filter selections.'
                      : 'Create your first metric to track business goals across Modules, Dashboards, Reports, and Portals.'
                  }
                  action={{
                    label: 'Create Metric',
                    onClick: () => { setSelectedKpi(null); setIsBuilderOpen(true); }
                  }}
                />
                {kpis.length === 0 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleAddStarterTemplates}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                    >
                      <Sparkles size={13} /> Or add starter metric templates
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <BuilderLibraryGrid>
                {filteredKpis.map((kpi) => {
                  const evalRes = evaluations[kpi.id];
                  const sourceLabel =
                    kpi.sourceType === 'module_record' ? 'Module'
                      : kpi.sourceType === 'saved_query' ? 'Query'
                        : kpi.sourceType === 'service_desk' ? 'Service Desk'
                          : kpi.sourceType === 'formula' ? 'Formula'
                            : 'System';
                  const horizonLabel = (kpi.timeHorizon || 'all_time').replace(/_/g, ' ');
                  const evalToneClass =
                    evalRes?.statusColor === 'emerald' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : evalRes?.statusColor === 'rose' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : evalRes?.statusColor === 'amber' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300';

                  return (
                    <BuilderLibraryCard
                      key={kpi.id}
                      icon={kpi.iconName ? <DynamicIcon name={kpi.iconName} size={16} /> : <Target size={16} />}
                      title={kpi.name}
                      subtitle={kpi.ownerName ? `${kpi.category} · ${kpi.ownerName}` : kpi.category || kpi.format}
                      description={kpi.description || 'No description provided.'}
                      onClick={() => {
                        if (!canManageMetrics) return;
                        setSelectedKpi(kpi);
                        setIsBuilderOpen(true);
                      }}
                      badge={
                        <div className="flex items-center gap-1">
                          {kpi.certified && (
                            <span title="Certified Metric" className="text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck size={13} />
                            </span>
                          )}
                          <span className={cn(
                            'text-[10px] font-medium px-2 py-0.5 rounded-full',
                            kpi.status === 'ACTIVE'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : kpi.status === 'DRAFT'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                          )}>
                            {kpi.status === 'ACTIVE' ? 'Active' : kpi.status === 'DRAFT' ? 'Draft' : 'Archived'}
                          </span>
                        </div>
                      }
                      actions={
                        <>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenUsages(kpi); }}
                            title={`Where Used (${kpi.downstreamUsagesCount ?? 0})`}
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center gap-0.5"
                          >
                            <Link2 size={13} />
                            {(kpi.downstreamUsagesCount ?? 0) > 0 && (
                              <span className="text-[10px] font-bold">{kpi.downstreamUsagesCount}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setShareKpi(kpi); }}
                            title="Share & Embed"
                            className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Share2 size={13} />
                          </button>
                          {canManageMetrics && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setSelectedKpi(kpi); setIsBuilderOpen(true); }}
                                title="Edit Metric"
                                className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleClone(kpi); }}
                                title="Duplicate Metric"
                                className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleOpenDelete(kpi); }}
                                title="Delete Metric"
                                className="p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </>
                      }
                      meta={
                        evalRes ? (
                          <>
                            <span className="text-xs font-semibold text-zinc-900 dark:text-white tabular-nums">
                              {evalRes.formattedValue}
                            </span>
                            {evalRes.statusLabel && (
                              <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${evalToneClass}`}>
                                {evalRes.statusLabel}
                              </span>
                            )}
                          </>
                        ) : undefined
                      }
                      footerLeft={<span className="capitalize">{sourceLabel} · {horizonLabel}</span>}
                      footerRight={
                        kpi.targetValue !== undefined && kpi.targetValue !== null ? (
                          <span className="tabular-nums">Goal {kpi.targetValue.toLocaleString()}</span>
                        ) : (
                          <span className="capitalize">{kpi.format}</span>
                        )
                      }
                    />
                  );
                })}
              </BuilderLibraryGrid>
            )}
          </>
        ) : (
          /* EXECUTIVE SCORECARDS VIEW */
          <div className="space-y-5">
            {scorecards.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No executive scorecards yet"
                description="Group related metrics into hierarchical scorecards with owners, progress rollups, and status check-ins."
                action={{
                  label: 'New Scorecard',
                  onClick: () => setEditingScorecard({ name: '', description: '', items: [] })
                }}
              />
            ) : (
              <div className="space-y-4">
                {scorecards.map((sc) => (
                  <div key={sc.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 overflow-hidden">
                    <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{sc.name}</h3>
                        {sc.description && <p className="text-xs text-zinc-500 mt-0.5">{sc.description}</p>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`/scorecards/${sc.id}/wallboard`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Open full-screen TV Wallboard"
                        >
                          <MonitorPlay size={13} /> Wallboard
                        </a>
                        {canManageMetrics && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDigestScorecard(sc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 cursor-pointer"
                              title="Schedule recurring email digest"
                            >
                              <Mail size={13} /> Schedule Digest
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingScorecard(sc)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteScorecard(sc.id)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {sc.items.length === 0 ? (
                        <div className="px-5 py-6 text-xs text-zinc-400 text-center">No metrics added to this scorecard yet.</div>
                      ) : (
                        sc.items.map((item) => {
                          const metric = kpis.find((k) => k.id === item.kpiId);
                          const evalRes = metric ? evaluations[metric.id] : undefined;
                          const latestCheckIn = item.checkIns?.[0];
                          const isChild = Boolean(item.parentItemId);

                          return (
                            <div key={item.id} className={cn('px-5 py-3.5 flex flex-wrap items-center justify-between gap-3', isChild && 'pl-11 bg-zinc-50/50 dark:bg-zinc-950/40')}>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  {isChild && <ChevronRight size={12} className="text-zinc-400 shrink-0" />}
                                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {metric?.name || 'Removed Metric'}
                                  </span>
                                  {metric?.certified && <ShieldCheck size={12} className="text-emerald-500 shrink-0" />}
                                  {item.ownerName && (
                                    <span className="text-[10px] text-zinc-400">· {item.ownerName}</span>
                                  )}
                                </div>
                                {latestCheckIn && (
                                  <p className="text-[11px] text-zinc-500 mt-1">
                                    <strong className="capitalize">{latestCheckIn.status.replace('_', ' ')}:</strong> {latestCheckIn.note}
                                    <span className="text-zinc-400 ml-1.5">— {latestCheckIn.authorName}</span>
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div className="text-right">
                                  <div className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">
                                    {evalRes?.formattedValue ?? '--'}
                                  </div>
                                  {evalRes?.targetProgressPercent !== undefined && (
                                    <div className="text-[10px] text-zinc-400 tabular-nums">{evalRes.targetProgressPercent}% of goal</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setCheckInTarget({ scorecardId: sc.id, itemId: item.id })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <MessageSquarePlus size={12} /> Check-in
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scorecard Create/Edit Modal */}
      {editingScorecard && (
        <div className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setEditingScorecard(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                {editingScorecard.id ? 'Edit Executive Scorecard' : 'New Executive Scorecard'}
              </h3>
              <button type="button" onClick={() => setEditingScorecard(null)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Scorecard Name</label>
                <input
                  type="text"
                  value={editingScorecard.name || ''}
                  onChange={(e) => setEditingScorecard({ ...editingScorecard, name: e.target.value })}
                  placeholder="e.g. Q4 Executive Scorecard"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
                <input
                  type="text"
                  value={editingScorecard.description || ''}
                  onChange={(e) => setEditingScorecard({ ...editingScorecard, description: e.target.value })}
                  placeholder="Optional goal summary..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Metrics in Scorecard</label>
                  <button
                    type="button"
                    onClick={() => {
                      const firstId = kpis[0]?.id || '';
                      setEditingScorecard({
                        ...editingScorecard,
                        items: [...(editingScorecard.items || []), { id: `sci_${Date.now()}`, kpiId: firstId, parentItemId: null }]
                      });
                    }}
                    className="text-xs text-indigo-600 dark:text-indigo-400 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> Add Metric
                  </button>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {(editingScorecard.items || []).map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                      <select
                        value={item.kpiId}
                        onChange={(e) => {
                          const next = [...(editingScorecard.items || [])];
                          next[idx] = { ...item, kpiId: e.target.value };
                          setEditingScorecard({ ...editingScorecard, items: next });
                        }}
                        className="flex-1 px-2 py-1.5 text-xs rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                      >
                        {kpis.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                      </select>
                      <select
                        value={item.parentItemId || ''}
                        onChange={(e) => {
                          const next = [...(editingScorecard.items || [])];
                          next[idx] = { ...item, parentItemId: e.target.value || null };
                          setEditingScorecard({ ...editingScorecard, items: next });
                        }}
                        className="w-32 px-2 py-1.5 text-[11px] rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                        title="Parent goal (optional hierarchy)"
                      >
                        <option value="">Top-level</option>
                        {(editingScorecard.items || [])
                          .filter((p) => p.id !== item.id && !p.parentItemId)
                          .map((p) => {
                            const pm = kpis.find((k) => k.id === p.kpiId);
                            return <option key={p.id} value={p.id}>Under: {pm?.name || 'Goal'}</option>;
                          })}
                      </select>
                      <button
                        type="button"
                        onClick={() => setEditingScorecard({
                          ...editingScorecard,
                          items: (editingScorecard.items || []).filter((x) => x.id !== item.id)
                        })}
                        className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingScorecard(null)} className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 rounded-lg cursor-pointer">Cancel</button>
              <button type="button" onClick={handleSaveScorecard} className="px-4 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer">Save Scorecard</button>
            </div>
          </div>
        </div>
      )}

      {/* Check-In Note Modal */}
      {checkInTarget && (
        <div className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setCheckInTarget(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Add Goal Check-In</h3>
            <select
              value={checkInStatus}
              onChange={(e) => setCheckInStatus(e.target.value as any)}
              className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
            >
              <option value="on_track">On Track</option>
              <option value="at_risk">At Risk</option>
              <option value="behind">Behind</option>
              <option value="completed">Completed</option>
            </select>
            <textarea
              value={checkInNote}
              onChange={(e) => setCheckInNote(e.target.value)}
              rows={3}
              placeholder="Share progress, blockers, or next steps..."
              className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCheckInTarget(null)} className="px-3 py-1.5 text-xs font-medium text-zinc-600 rounded-lg cursor-pointer">Cancel</button>
              <button type="button" onClick={handleAddCheckIn} className="px-4 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg cursor-pointer">Post Check-In</button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Scorecard Digest Modal */}
      {digestScorecard && (
        <div className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setDigestScorecard(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Mail size={14} className="text-indigo-500" /> Schedule Digest: {digestScorecard.name}
              </h3>
              <button type="button" onClick={() => setDigestScorecard(null)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"><X size={15} /></button>
            </div>
            <p className="text-xs text-zinc-500">
              Creates a scheduled Automation that emails live values, status badges, and latest check-ins for every metric in this scorecard.
            </p>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Recipients (comma-separated emails)</label>
              <input
                type="text"
                value={digestRecipients}
                onChange={(e) => setDigestRecipients(e.target.value)}
                placeholder="ceo@company.com, ops@company.com"
                className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Cadence</label>
              <select
                value={digestSchedule}
                onChange={(e) => setDigestSchedule(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700"
              >
                <option value="0 9 * * 1">Weekly — Mondays at 9:00 AM</option>
                <option value="0 9 * * 1-5">Weekdays at 9:00 AM</option>
                <option value="0 9 * * *">Daily at 9:00 AM</option>
                <option value="0 9 1 * *">Monthly — 1st of month at 9:00 AM</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDigestScorecard(null)} className="px-3 py-1.5 text-xs font-medium text-zinc-600 rounded-lg cursor-pointer">Cancel</button>
              <button
                type="button"
                disabled={isSchedulingDigest}
                onClick={handleScheduleDigest}
                className="px-4 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isSchedulingDigest ? 'Scheduling...' : 'Create Digest Automation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Metrics Studio Modal */}
      {isBuilderOpen && (
        <KpiBuilder
          initialKpi={selectedKpi}
          onClose={() => setIsBuilderOpen(false)}
          onSaveSuccess={() => loadData()}
        />
      )}

      {/* Impact-Aware Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={!!kpiToDelete}
        title={deleteConflictUsages.length > 0 ? 'Delete Active Metric?' : 'Delete Metric'}
        description={
          deleteConflictUsages.length > 0
            ? `Warning: "${kpiToDelete?.name}" is currently used in ${deleteConflictUsages.length} place(s): ${deleteConflictUsages.slice(0, 4).map((u) => u.entityName).join(', ')}${deleteConflictUsages.length > 4 ? '…' : ''}. Deleting it will break those references.`
            : `Are you sure you want to delete "${kpiToDelete?.name}"?`
        }
        itemName={kpiToDelete?.name}
        isDeleting={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => { setKpiToDelete(null); setDeleteConflictUsages([]); }}
      />

      {/* Where Used Drawer */}
      <DependencyDrawer
        isOpen={!!dependencyKpi}
        onClose={() => setDependencyKpi(null)}
        entityName={dependencyKpi?.name || 'Metric'}
        entityType="Metric"
        dependencies={dependencyItems}
      />

      {/* Share & Embed Modal */}
      {shareKpi && (
        <ShareEmbedModal
          isOpen={!!shareKpi}
          onClose={() => setShareKpi(null)}
          entityName={shareKpi.name}
          entityId={shareKpi.slug || shareKpi.id}
          entityType="Metric"
          tenantId={tenantId}
          variant={shareKpi.defaultVariant || 'standard'}
        />
      )}
    </div>
  );
};
