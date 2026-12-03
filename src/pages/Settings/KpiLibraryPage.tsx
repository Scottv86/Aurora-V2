import React, { useState, useEffect, useMemo } from 'react';
import { 
  Target, Plus, Search, Trash2, Edit2, Copy, Link2, Share2, X 
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { BuilderLibraryGrid, BuilderLibraryCard } from '../../components/Builders/Common/BuilderLibraryCard';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { ShareEmbedModal } from '../../components/Builders/Common/ShareEmbedModal';
import { KpiBuilder } from '../../components/Builders/KpiBuilder/KpiBuilder';
import { KpiDefinition, KpiEvaluationResult } from '../../types/kpi';
import { KpiService } from '../../services/kpiService';
import { usePlatform } from '../../hooks/usePlatform';
import { TrashService } from '../../services/trashService';

export const KpiLibraryPage: React.FC = () => {
  const { tenant } = usePlatform();
  const tenantId = tenant?.id || 't1';

  const [kpis, setKpis] = useState<KpiDefinition[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, KpiEvaluationResult>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'DRAFT'>('all');

  // Studio & Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedKpi, setSelectedKpi] = useState<KpiDefinition | null>(null);
  const [kpiToDelete, setKpiToDelete] = useState<KpiDefinition | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [shareKpi, setShareKpi] = useState<KpiDefinition | null>(null);
  const [dependencyKpi, setDependencyKpi] = useState<KpiDefinition | null>(null);
  const [dependencyItems, setDependencyItems] = useState<DependencyItem[]>([]);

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

  // Fetch KPIs
  const loadKpis = async () => {
    setLoading(true);
    try {
      const data = await KpiService.getKpis(tenantId);
      
      // If none found in DB yet, provide realistic sample default KPIs
      if (data.length === 0) {
        const seedSamples: Partial<KpiDefinition>[] = [
          {
            name: 'Monthly Revenue',
            slug: 'monthly-revenue',
            description: 'Total revenue closed in the current calendar month.',
            category: 'Sales',
            iconName: 'DollarSign',
            sourceType: 'module_record',
            sourceConfig: {
              aggregateType: 'sum',
              aggregateField: 'amount',
              filters: [{ id: '1', fieldId: 'stage', operator: 'equals', value: 'Closed Won' }]
            },
            format: 'currency',
            formatOptions: { currencyCode: 'USD', decimalPrecision: 0, compactNotation: true },
            trendDirection: 'higher_is_better',
            targetValue: 125000,
            thresholds: [
              { condition: 'gte', value: 125000, color: 'emerald', label: 'Target Met' },
              { condition: 'lt', value: 80000, color: 'rose', label: 'Below Target' }
            ],
            timeHorizon: 'mtd',
            status: 'ACTIVE'
          },
          {
            name: 'Urgent Backlog Tickets',
            slug: 'urgent-backlog-tickets',
            description: 'Open support tickets with High or Urgent SLA priority.',
            category: 'Support',
            iconName: 'Flame',
            sourceType: 'module_record',
            sourceConfig: {
              aggregateType: 'count',
              filters: [{ id: '1', fieldId: 'priority', operator: 'equals', value: 'urgent' }]
            },
            format: 'number',
            trendDirection: 'lower_is_better',
            targetValue: 10,
            thresholds: [
              { condition: 'gt', value: 15, color: 'rose', label: 'Critical Backlog' },
              { condition: 'lte', value: 5, color: 'emerald', label: 'Healthy' }
            ],
            timeHorizon: 'all_time',
            status: 'ACTIVE'
          },
          {
            name: 'Lead Conversion Rate',
            slug: 'lead-conversion-rate',
            description: 'Percentage of inbound leads converted to active opportunities.',
            category: 'Marketing',
            iconName: 'Percent',
            sourceType: 'formula',
            format: 'percentage',
            formatOptions: { decimalPrecision: 1 },
            trendDirection: 'higher_is_better',
            targetValue: 25,
            thresholds: [
              { condition: 'gte', value: 25, color: 'emerald', label: 'High Velocity' },
              { condition: 'lt', value: 15, color: 'amber', label: 'Needs Optimization' }
            ],
            timeHorizon: 'mtd',
            status: 'ACTIVE'
          }
        ];

        // Save seed samples
        const createdSeed = await Promise.all(seedSamples.map(s => KpiService.saveKpi(tenantId, s)));
        setKpis(createdSeed);
        evaluateBatch(createdSeed);
      } else {
        setKpis(data);
        evaluateBatch(data);
      }
    } catch (err) {
      console.error('Failed to load KPIs:', err);
      toast.error('Failed to load KPI metrics');
    } finally {
      setLoading(false);
    }
  };

  const evaluateBatch = async (list: KpiDefinition[]) => {
    const results: Record<string, KpiEvaluationResult> = {};
    await Promise.all(
      list.map(async (k) => {
        try {
          const res = await KpiService.evaluateKpi(tenantId, k.id);
          results[k.id] = res;
        } catch (e) {
          console.warn(`Evaluation failed for KPI ${k.id}:`, e);
        }
      })
    );
    setEvaluations(results);
  };

  useEffect(() => {
    loadKpis();
  }, [tenantId]);

  // Filtered list
  const filteredKpis = useMemo(() => {
    return kpis.filter(k => {
      const matchSearch = !search || 
        k.name.toLowerCase().includes(search.toLowerCase()) ||
        k.description?.toLowerCase().includes(search.toLowerCase()) ||
        k.category?.toLowerCase().includes(search.toLowerCase());
      
      const matchStatus = statusFilter === 'all' || k.status === statusFilter;

      return matchSearch && matchStatus;
    });
  }, [kpis, search, statusFilter]);

  // Delete Action
  const handleDeleteConfirm = async () => {
    if (!kpiToDelete) return;
    setIsDeleting(true);
    try {
      const delRes = await KpiService.deleteKpi(tenantId, kpiToDelete.id);
      if (!delRes.success) {
        toast.error(delRes.error || 'Metric is actively embedded and cannot be deleted yet.');
        setIsDeleting(false);
        return;
      }
      
      // Log in Trash
      await TrashService.softDelete({
        tenantId,
        itemType: 'KPI',
        itemId: kpiToDelete.id,
        title: kpiToDelete.name,
        payload: kpiToDelete
      });

      toast.success(`KPI "${kpiToDelete.name}" deleted`);
      setKpis(kpis.filter(k => k.id !== kpiToDelete.id));
      setKpiToDelete(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete KPI');
    } finally {
      setIsDeleting(false);
    }
  };

  // Duplicate / Clone Action
  const handleClone = async (kpi: KpiDefinition) => {
    try {
      const cloned = await KpiService.saveKpi(tenantId, {
        ...kpi,
        id: undefined,
        name: `${kpi.name} (Copy)`,
        slug: `${kpi.slug}-copy-${Date.now().toString().slice(-4)}`,
        status: 'DRAFT'
      });
      toast.success('KPI cloned as draft');
      setKpis([cloned, ...kpis]);
    } catch (err: any) {
      toast.error('Failed to clone KPI');
    }
  };

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      {/* Standardized PageHeader matching Queries, Forms, Queues, Workflows */}
      <PageHeader
        title="Metrics"
        description="Centralized studio for defining semantic business metrics, formula aggregations, target goals, and alert thresholds."
        actions={
          <Button
            onClick={() => {
              setSelectedKpi(null);
              setIsBuilderOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create</span>
          </Button>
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
              placeholder="Search metrics..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500 transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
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
              { id: 'ACTIVE', label: 'Active' },
              { id: 'DRAFT', label: 'Drafts' }
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setStatusFilter(mode.id as any)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  statusFilter === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading Skeletons */}
        {loading ? (
          <BuilderLibraryGrid>
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-[136px] rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </BuilderLibraryGrid>
        ) : filteredKpis.length === 0 ? (
          <EmptyState
            icon={Target}
            title={search ? "No metrics match your search" : "No metrics created yet"}
            description={
              search 
                ? "Try searching for a different keyword or clear your search query." 
                : "Define semantic business metrics, formula aggregations, target goals, and alert thresholds."
            }
            action={{
              label: "Create Metric",
              onClick: () => {
                setSelectedKpi(null);
                setIsBuilderOpen(true);
              }
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredKpis.map((kpi) => {
              const evalRes = evaluations[kpi.id];
              const sourceLabel =
                kpi.sourceType === 'module_record'
                  ? 'Module'
                  : kpi.sourceType === 'saved_query'
                    ? 'Query'
                    : kpi.sourceType === 'service_desk'
                      ? 'Service Desk'
                      : kpi.sourceType === 'formula'
                        ? 'Formula'
                        : 'System';
              const horizonLabel = (kpi.timeHorizon || 'all_time').replace(/_/g, ' ');
              const evalToneClass =
                evalRes?.statusColor === 'emerald'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : evalRes?.statusColor === 'rose'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : evalRes?.statusColor === 'amber'
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300';

              return (
                <BuilderLibraryCard
                  key={kpi.id}
                  icon={
                    kpi.iconName ? (
                      <DynamicIcon name={kpi.iconName} size={16} />
                    ) : (
                      <Target size={16} />
                    )
                  }
                  title={kpi.name}
                  subtitle={kpi.category || kpi.format}
                  description={kpi.description || 'No description provided.'}
                  onClick={() => {
                    setSelectedKpi(kpi);
                    setIsBuilderOpen(true);
                  }}
                  badge={
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        kpi.status === 'ACTIVE'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : kpi.status === 'DRAFT'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {kpi.status === 'ACTIVE' ? 'Active' : kpi.status === 'DRAFT' ? 'Draft' : 'Archived'}
                    </span>
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenUsages(kpi);
                        }}
                        title={`Where Used (${kpi.downstreamUsagesCount ?? 0} surfaces)`}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center gap-0.5"
                      >
                        <Link2 size={13} />
                        {(kpi.downstreamUsagesCount ?? 0) > 0 && (
                          <span className="text-[10px] font-bold">{kpi.downstreamUsagesCount}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShareKpi(kpi);
                        }}
                        title="Share & Embed"
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Share2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedKpi(kpi);
                          setIsBuilderOpen(true);
                        }}
                        title="Edit Metric"
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClone(kpi);
                        }}
                        title="Duplicate Metric"
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setKpiToDelete(kpi);
                        }}
                        title="Delete Metric"
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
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
                  footerLeft={
                    <span className="capitalize">
                      {sourceLabel} · {horizonLabel}
                    </span>
                  }
                  footerRight={
                    kpi.targetValue !== undefined && kpi.targetValue !== null ? (
                      <span className="tabular-nums">Target {kpi.targetValue.toLocaleString()}</span>
                    ) : (
                      <span className="capitalize">{kpi.format}</span>
                    )
                  }
                />
              );
            })}
          </BuilderLibraryGrid>
        )}

      </div>

      {/* KPI Builder Studio Modal */}
      {isBuilderOpen && (
        <KpiBuilder
          initialKpi={selectedKpi}
          onClose={() => setIsBuilderOpen(false)}
          onSaveSuccess={() => {
            loadKpis();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={!!kpiToDelete}
        title="Delete Metric"
        description={`Are you sure you want to delete the metric "${kpiToDelete?.name}"? Any dashboards, reports, or ribbons referencing this metric will be affected.`}
        itemName={kpiToDelete?.name}
        isDeleting={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setKpiToDelete(null)}
      />

      {/* Where Used Dependency Lineage Drawer */}
      <DependencyDrawer
        isOpen={!!dependencyKpi}
        onClose={() => setDependencyKpi(null)}
        entityName={dependencyKpi?.name || 'Global Metric'}
        entityType="Global Metric"
        dependencies={dependencyItems}
      />

      {/* Share & External Embed Modal */}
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
