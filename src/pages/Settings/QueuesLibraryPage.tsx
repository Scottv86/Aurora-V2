import React, { useState, useEffect, useMemo } from 'react';
import {
  ListOrdered, Plus, Search, Trash2, Eye, Layers,
  Filter, MapPin, X, Copy, Clock, GitBranch,
} from 'lucide-react';
import { toast } from 'sonner';
import { QueueEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { EmptyState } from '../../components/UI/EmptyState';
import { BuilderOverlayShell } from '../../components/Builders/Common/BuilderOverlayShell';
import { UnsavedChangesModal } from '../../components/Common/UnsavedChangesModal';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import { StudioAccessGuard } from '../../components/Builders/Common/StudioAccessGuard';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { DependencyDrawer, DependencyItem } from '../../components/Builders/Common/DependencyDrawer';
import { Modal } from '../../components/UI/TabsAndModal';
import { QueueBuilder } from '../../components/Builders/QueueBuilder/QueueBuilder';
import { QueueRenderer } from '../../components/Builders/QueueBuilder/QueueRenderer';
import { DynamicIcon } from '../../components/UI/DynamicIcon';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { slugify } from '../../lib/utils';
import { builderCache } from '../../utils/builderCache';
import { useLocation, useSearchParams } from 'react-router-dom';

function normalizeDraftConditions(raw: any) {
  if (!raw) return { type: 'group', logicalOperator: 'AND', rules: [] };
  if (Array.isArray(raw)) return { type: 'group', logicalOperator: 'AND', rules: raw };
  return {
    type: 'group',
    logicalOperator: String(raw.logicalOperator || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND',
    rules: Array.isArray(raw.rules) ? raw.rules : [],
  };
}

export const QueuesLibraryPage: React.FC = () => {
  const { tenant, modules, menuConfig, updateMenuConfig } = usePlatform();
  const { session } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const cacheKey = `queues_${tenant?.id || 'default'}`;

  const [queues, setQueues] = useState<QueueEntity[]>(() => builderCache.get<QueueEntity[]>(cacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unified' | 'single'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED'>('all');

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isQueueDirty, setIsQueueDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const saveActionRef = React.useRef<(() => void) | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<QueueEntity | null>(null);
  const [previewQueue, setPreviewQueue] = useState<QueueEntity | null>(null);
  const [depQueue, setDepQueue] = useState<QueueEntity | null>(null);
  const [depItems, setDepItems] = useState<DependencyItem[]>([]);
  const [queueToDelete, setQueueToDelete] = useState<QueueEntity | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<DependencyItem[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  // Import draft queue from Solution Blueprint if navigated with state
  useEffect(() => {
    const draftArtifact = (location.state as any)?.draftArtifact;
    if (draftArtifact) {
      const content = draftArtifact.content || {};
      const qCfg = content.queueConfig || {};
      const newQueue: QueueEntity = {
        id: `queue-${Date.now()}`,
        tenantId: tenant?.id || '',
        name: draftArtifact.name || 'New Queue',
        slug: slugify(draftArtifact.name || 'new-queue'),
        description: draftArtifact.description || content.description || 'Imported from Solution Blueprint',
        moduleId: content.moduleId || modules[0]?.id || '',
        moduleIds: Array.isArray(content.moduleIds) ? content.moduleIds : (content.moduleId ? [content.moduleId] : []),
        isGlobal: true,
        isUnifiedQueue: Boolean(content.isUnifiedQueue || content.isUnified),
        routingStrategy: content.routingStrategy || 'MANUAL',
        assignedTeamIds: Array.isArray(content.assignedTeamIds) ? content.assignedTeamIds : [],
        allowedRoleIds: Array.isArray(content.allowedRoleIds) ? content.allowedRoleIds : [],
        includeRoutedRecords: content.includeRoutedRecords !== undefined ? Boolean(content.includeRoutedRecords) : true,
        status: 'DRAFT',
        queueConfig: {
          conditions: normalizeDraftConditions(qCfg.conditions || content.conditions || content.criteria),
          columns: qCfg.columns || content.columns || ['id', 'status', 'title', 'createdAt'],
          slaMinutes: qCfg.slaMinutes || content.slaMinutes || (content.slaHours ? content.slaHours * 60 : undefined),
          slaWarningPercent: qCfg.slaWarningPercent || 75,
          listLayout: qCfg.listLayout || content.listLayout || 'table',
          defaultSort: qCfg.defaultSort || { key: 'createdAt', direction: 'desc' },
          formattingRules: qCfg.formattingRules || [],
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setSelectedQueue(newQueue);
      setIsBuilderOpen(true);
      toast.success(`Loaded draft queue "${draftArtifact.name}"`);
    }
  }, [location.state, tenant?.id, modules]);

  const fetchQueues = async () => {
    if (!tenant?.id) return;
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/queues`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setQueues(next);
        builderCache.set(cacheKey, next);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Unable to load queues');
      }
    } catch (err) {
      console.error('Failed to fetch queues:', err);
      toast.error('Network error while loading queues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueues();
  }, [tenant?.id, session?.access_token]);

  // Combine persisted queues with navigation/page queues
  const allQueues = useMemo(() => {
    const extractedQueues: QueueEntity[] = [];

    const processSectionItems = (sectionsList: any[]) => {
      if (!Array.isArray(sectionsList)) return;

      const walk = (items: any[]) => {
        if (!Array.isArray(items)) return;
        for (const item of items) {
          const isGenericPersonalInbox =
            (item.to === '/workspace/my-work' || item.to === '/workspace/queue') &&
            !item.queueConfig &&
            !item.moduleId &&
            (!item.moduleIds || item.moduleIds.length === 0);

          const isQueue =
            !isGenericPersonalInbox &&
            Boolean(
              item.queueConfig ||
                item.isUnifiedQueue ||
                (item.moduleIds && item.moduleIds.length > 0) ||
                item.to?.startsWith('/workspace/queues/') ||
                item.to?.includes('queueId=')
            );

          if (isQueue) {
            const isUnified = Boolean(
              item.isUnifiedQueue ||
                item.to?.startsWith('/workspace/queues/') ||
                (item.moduleIds && item.moduleIds.length > 1)
            );

            let targetModId = item.moduleId;
            let targetModIds = item.moduleIds || [];

            if (!targetModId && item.to?.includes('/workspace/modules/')) {
              try {
                const parts = item.to.split('?')[0].split('/');
                const slugOrId = parts[parts.length - 1];
                const matched = (modules || []).find(
                  (m: any) => m.id === slugOrId || slugify(m.name) === slugOrId
                );
                if (matched) targetModId = matched.id;
              } catch {
                // ignore
              }
            }

            if (targetModId && targetModIds.length === 0) {
              targetModIds = [targetModId];
            }

            const targetMod = targetModId
              ? (modules || []).find((m: any) => m.id === targetModId)
              : undefined;
            const qSlug = item.to?.startsWith('/workspace/queues/')
              ? item.to.replace('/workspace/queues/', '')
              : item.to?.includes('queueId=')
                ? item.to.split('queueId=')[1]?.split('&')[0]
                : slugify(item.label || item.id || 'queue');

            extractedQueues.push({
              id: item.id || `queue_${qSlug}`,
              tenantId: tenant?.id || '',
              name: item.label || 'Work Queue',
              slug: qSlug,
              description:
                item.description ||
                (isUnified
                  ? 'Combined queue across multiple modules'
                  : targetMod
                    ? `Queue for ${targetMod.name}`
                    : 'Custom workspace queue'),
              iconName: item.iconName || (isUnified ? 'Inbox' : 'ListOrdered'),
              isGlobal: true,
              isUnifiedQueue: isUnified,
              moduleId: isUnified ? undefined : targetModId,
              moduleName: targetMod?.name,
              moduleIds:
                targetModIds.length > 0
                  ? targetModIds
                  : (modules || [])[0]?.id
                    ? [(modules || [])[0].id]
                    : [],
              queueConfig: item.queueConfig || {
                conditions: { type: 'group', logicalOperator: 'AND', rules: [] },
                columns: ['id', 'moduleId', 'title', 'status', 'priority', 'assigneeId', 'createdAt'],
                defaultSort: { key: 'createdAt', direction: 'desc' },
              },
              status: 'PUBLISHED',
            });
          }

          if (item.children) {
            walk(item.children);
          }
        }
      };

      for (const sec of sectionsList) {
        if (sec.items) walk(sec.items);
      }
    };

    if (menuConfig?.sections) processSectionItems(menuConfig.sections);
    if ((menuConfig as any)?.default?.sections) processSectionItems((menuConfig as any).default.sections);
    if ((tenant?.menuConfig as any)?.sections) processSectionItems((tenant.menuConfig as any).sections);
    if ((tenant?.menuConfig as any)?.default?.sections)
      processSectionItems((tenant.menuConfig as any).default.sections);

    const map = new Map<string, QueueEntity>();
    const knownSlugs = new Set<string>();

    queues.forEach((q) => {
      map.set(q.id, q);
      if (q.slug) knownSlugs.add(q.slug);
    });

    extractedQueues.forEach((q) => {
      if (!map.has(q.id) && (!q.slug || !knownSlugs.has(q.slug))) {
        map.set(q.id, q);
        if (q.slug) knownSlugs.add(q.slug);
      }
    });

    return Array.from(map.values());
  }, [queues, menuConfig, tenant?.menuConfig, modules, tenant?.id]);

  // Open Queue Studio automatically when navigated via ?edit=<queueId> from QueueView
  useEffect(() => {
    const editParam = searchParams.get('edit');
    if (!editParam || loading || isBuilderOpen) return;
    const match = allQueues.find((q) => q.id === editParam || q.slug === editParam);
    if (match) {
      setSelectedQueue(match);
      setIsBuilderOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('edit');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, allQueues, loading, isBuilderOpen]);

  // Compute local dependencies + fetch server-side dependencies (Workflows, Automations)
  const getLocalDependencies = (queue: QueueEntity): DependencyItem[] => {
    const deps: DependencyItem[] = [];

    const checkMenuItems = (items: any[], pathPrefix = '') => {
      for (const it of items || []) {
        const matches =
          it.id === queue.id ||
          it.queueId === queue.id ||
          (queue.slug && it.to === `/workspace/queues/${queue.slug}`) ||
          (queue.slug && it.to?.includes(`queueId=${queue.slug}`)) ||
          (queue.id && it.to?.includes(`queueId=${queue.id}`));

        if (matches && !deps.some((d) => d.id === `nav_${it.id}`)) {
          deps.push({
            id: `nav_${it.id}`,
            name: `${pathPrefix ? `${pathPrefix} > ` : ''}${it.label || queue.name} (Sidebar)`,
            type: 'workspace',
            url: it.to || `/workspace/queues/${queue.slug}`,
          });
        }
        if (it.children) checkMenuItems(it.children, it.label);
      }
    };

    if (menuConfig?.sections) {
      for (const sec of menuConfig.sections) checkMenuItems(sec.items || [], sec.title || 'Navigation');
    }

    (modules || []).forEach((m: any) => {
      if (m.type === 'PAGE' && m.config?.widgets) {
        const found = m.config.widgets.some(
          (w: any) =>
            (w.type === 'work-queue' || w.type === 'queue') &&
            (w.properties?.queueId === queue.id || w.properties?.queueId === queue.slug || w.id === queue.id)
        );
        if (found && !deps.some((d) => d.id === `page_${m.id}`)) {
          deps.push({
            id: `page_${m.id}`,
            name: `${m.name} (Page)`,
            type: 'workspace',
            url: `/workspace/pages/${slugify(m.name)}`,
          });
        }
      }
    });

    const targetIds = queue.isUnifiedQueue
      ? queue.moduleIds || []
      : queue.moduleId
        ? [queue.moduleId]
        : [];
    targetIds.forEach((mId) => {
      const mod = (modules || []).find((m: any) => m.id === mId);
      if (mod && !deps.some((d) => d.id === `mod_${mod.id}`)) {
        deps.push({
          id: `mod_${mod.id}`,
          name: `${mod.name} (Module)`,
          type: 'module',
          url: `/workspace/modules/${slugify(mod.name)}`,
        });
      }
    });

    if (deps.length === 0) {
      deps.push({
        id: `direct_${queue.id}`,
        name: `Direct Workspace Link`,
        type: 'workspace',
        url: `/workspace/queues/${queue.slug || queue.id}`,
      });
    }

    return deps;
  };

  const fetchServerDependencies = async (queue: QueueEntity): Promise<DependencyItem[]> => {
    const local = getLocalDependencies(queue);
    if (!tenant?.id) return local;
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/queues/${encodeURIComponent(queue.id)}/dependencies`, {
        headers: {
          'x-tenant-id': tenant.id,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) return local;
      const data = await res.json();
      const serverDeps: DependencyItem[] = Array.isArray(data?.dependencies) ? data.dependencies : [];
      const merged = [...serverDeps];
      local.forEach((d) => {
        if (!merged.some((m) => m.id === d.id)) merged.push(d);
      });
      return merged;
    } catch {
      return local;
    }
  };

  const handleOpenDependencies = async (queue: QueueEntity) => {
    setDepQueue(queue);
    setDepItems(getLocalDependencies(queue));
    const full = await fetchServerDependencies(queue);
    setDepItems(full);
  };

  const handleDeleteClick = async (queue: QueueEntity) => {
    setQueueToDelete(queue);
    setDeleteDeps([]);
    const deps = await fetchServerDependencies(queue);
    setDeleteDeps(deps.filter((d) => d.type !== 'module' && !d.id.startsWith('direct_')));
  };

  const handleDuplicateQueue = (queue: QueueEntity) => {
    const copy: QueueEntity = {
      ...queue,
      id: '',
      name: `${queue.name} (Copy)`,
      slug: slugify(`${queue.name}-copy`),
      status: 'DRAFT',
      version: 1,
    };
    setSelectedQueue(copy);
    setIsBuilderOpen(true);
  };

  const filteredQueues = allQueues.filter((q) => {
    const matchesSearch =
      q.name.toLowerCase().includes(search.toLowerCase()) ||
      (q.description && q.description.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;

    if (filter === 'unified' && !q.isUnifiedQueue) return false;
    if (filter === 'single' && q.isUnifiedQueue) return false;
    if (statusFilter !== 'all' && (q.status || 'PUBLISHED') !== statusFilter) return false;
    return true;
  });

  // Handle Save with rollback on error
  const handleSaveQueue = async (queueData: QueueEntity) => {
    const previousQueues = queues;
    try {
      const targetId = selectedQueue?.id || queueData.id;
      const targetSlug = selectedQueue?.slug || queueData.slug;
      const newSlug = slugify(queueData.name);

      // 1. Persist to API store first
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const apiRes = await fetch(`${API_BASE_URL}/api/queues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...queueData, slug: newSlug }),
      });

      if (!apiRes.ok) {
        const errJson = await apiRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with ${apiRes.status}`);
      }

      const savedRecord = await apiRes.json();

      // 2. Sync Navigation Menu if referenced
      if (menuConfig?.sections) {
        let menuUpdated = false;
        const updateItems = (items: any[]): any[] =>
          (items || []).map((item) => {
            const isMatch =
              item.id === targetId ||
              item.id === queueData.id ||
              item.queueId === targetId ||
              item.queueId === queueData.id ||
              (targetSlug && item.to === `/workspace/queues/${targetSlug}`) ||
              (targetSlug && item.to?.includes(`queueId=${targetSlug}`)) ||
              (targetId && item.to?.includes(`queueId=${targetId}`));

            if (isMatch) {
              menuUpdated = true;
              let updatedTo = item.to;
              if (queueData.isUnifiedQueue) {
                updatedTo = `/workspace/queues/${savedRecord.slug || newSlug}`;
              } else if (queueData.moduleId) {
                const mod = modules.find((m: any) => m.id === queueData.moduleId);
                const modSlug = mod ? slugify(mod.name) : queueData.moduleId;
                updatedTo = `/workspace/modules/${modSlug}?queueId=${savedRecord.slug || newSlug}`;
              }

              return {
                ...item,
                label: queueData.name,
                iconName: queueData.iconName || item.iconName,
                description: queueData.description,
                to: updatedTo || item.to,
                isUnifiedQueue: queueData.isUnifiedQueue,
                moduleId: queueData.moduleId,
                moduleIds: queueData.moduleIds,
                queueConfig: queueData.queueConfig,
              };
            }
            if (item.children) {
              return { ...item, children: updateItems(item.children) };
            }
            return item;
          });

        const updatedSections = menuConfig.sections.map((sec: any) => ({
          ...sec,
          items: updateItems(sec.items || []),
        }));

        if (menuUpdated) {
          await updateMenuConfig({ ...menuConfig, sections: updatedSections }, 'tenant').catch(() => {});
        }
      }

      toast.success(`Queue "${queueData.name}" saved`);
      setIsBuilderOpen(false);
      setSelectedQueue(null);
      await fetchQueues();
    } catch (err: any) {
      setQueues(previousQueues);
      toast.error(err.message || 'Failed to save queue');
    }
  };

  // Handle Delete with res.ok verification and QUEUE trash itemType
  const confirmDeleteQueue = async () => {
    if (!queueToDelete) return;
    const queue = queueToDelete;
    setIsDeleting(true);

    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const res = await fetch(`${API_BASE_URL}/api/queues/${encodeURIComponent(queue.id)}?force=true`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete queue');
      }

      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          token,
          itemType: 'QUEUE',
          itemId: queue.id,
          title: queue.name,
          subtitle: queue.description || `Work Queue: ${queue.name}`,
          payload: queue,
        });
      }

      toast.success('Queue moved to Recycling Bin');
      setQueues((prev) => {
        const next = prev.filter((q) => q.id !== queue.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete queue');
    } finally {
      setIsDeleting(false);
      setQueueToDelete(null);
      setDeleteDeps([]);
    }
  };

  return (
    <StudioAccessGuard studioName="Queue Studio">
      <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
        <PageHeader
          title="Queues"
          description="Build and manage work queues, SLA targets, assignment routing, and multi-module triage views."
          actions={
            <Button
              onClick={() => {
                setSelectedQueue(null);
                setIsBuilderOpen(true);
              }}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus size={15} />
              <span>New Queue</span>
            </Button>
          }
        />

        <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
          {/* Search, Scope & Status Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                <input
                  type="text"
                  placeholder="Search queues..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="h-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:border-indigo-500"
              >
                <option value="all">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg w-full md:w-auto">
              {[
                { id: 'all', label: 'All' },
                { id: 'single', label: 'Single Module' },
                { id: 'unified', label: 'Multiple Modules' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setFilter(mode.id as any)}
                  className={`flex-1 md:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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

          {loading ? (
            <BuilderLibraryLoader icon={ListOrdered} label="Loading queues..." />
          ) : filteredQueues.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title="No queues found"
              description="Create work queues with matching rules, SLA targets, assignment routing, and custom views."
              action={{
                label: 'New Queue',
                onClick: () => {
                  setSelectedQueue(null);
                  setIsBuilderOpen(true);
                },
              }}
            />
          ) : (
            <BuilderLibraryGrid>
              {filteredQueues.map((queue) => {
                const ruleCount = queue.queueConfig?.conditions?.rules?.length || 0;
                const moduleCount = queue.isUnifiedQueue ? queue.moduleIds?.length || 0 : 1;
                const deps = getLocalDependencies(queue);
                const slaMins = Number(queue.queueConfig?.slaMinutes) || 0;
                const routingLabel =
                  queue.routingStrategy === 'ROUND_ROBIN'
                    ? 'Round Robin'
                    : queue.routingStrategy === 'LEAST_LOADED'
                      ? 'Least Loaded'
                      : null;

                return (
                  <BuilderLibraryCard
                    key={queue.id}
                    icon={<DynamicIcon name={queue.iconName || 'ListOrdered'} size={16} />}
                    title={queue.name}
                    subtitle={!queue.isUnifiedQueue ? queue.moduleName : `${moduleCount} modules`}
                    description={
                      queue.description || 'Dynamic work queue for organizing and prioritizing records.'
                    }
                    badge={
                      <div className="flex items-center gap-1">
                        {queue.status && queue.status !== 'PUBLISHED' && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                            {queue.status === 'DRAFT' ? 'Draft' : 'Archived'}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                            queue.isUnifiedQueue
                              ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                              : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                          }`}
                        >
                          {queue.isUnifiedQueue ? 'Multi-Module' : 'Single'}
                        </span>
                      </div>
                    }
                    actions={
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenDependencies(queue)}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Where Used"
                        >
                          <Layers size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewQueue(queue)}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Preview Queue"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQueue(queue)}
                          className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                          title="Duplicate Queue"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(queue)}
                          className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                          title="Delete Queue"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    }
                    meta={
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 min-w-0 max-w-full">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin size={11} className="text-indigo-500 shrink-0" />
                          <span className="truncate">{deps[0]?.name || 'Direct Workspace Link'}</span>
                        </span>
                        {routingLabel && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 shrink-0">
                            <GitBranch size={10} /> {routingLabel}
                          </span>
                        )}
                      </div>
                    }
                    footerLeft={
                      <span className="inline-flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1">
                          <Filter size={11} /> {ruleCount} {ruleCount === 1 ? 'rule' : 'rules'}
                        </span>
                        {slaMins > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Clock size={11} /> {slaMins >= 60 ? `${Math.round(slaMins / 60)}h SLA` : `${slaMins}m SLA`}
                          </span>
                        )}
                      </span>
                    }
                    footerRight={
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDependencies(queue);
                        }}
                        className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        title="View Where Used"
                      >
                        <Layers size={11} /> {deps.length}
                      </button>
                    }
                    onClick={() => {
                      setSelectedQueue(queue);
                      setIsBuilderOpen(true);
                    }}
                  />
                );
              })}
            </BuilderLibraryGrid>
          )}
        </div>

        {/* Standalone Queue Studio Overlay — Single Top Bar via BuilderOverlayShell */}
        <BuilderOverlayShell
          isOpen={isBuilderOpen}
          onBackdropClick={() => {
            if (isQueueDirty) {
              setShowUnsavedModal(true);
            } else {
              setIsBuilderOpen(false);
              setSelectedQueue(null);
            }
          }}
          onEscape={() => {
            if (isQueueDirty) {
              setShowUnsavedModal(true);
            } else {
              setIsBuilderOpen(false);
              setSelectedQueue(null);
            }
          }}
          loaderLabel="Loading Queue Studio..."
          loaderIcon={ListOrdered}
        >
          {isBuilderOpen && (
            <QueueBuilder
              key={selectedQueue?.id || 'new-queue'}
              initialQueue={selectedQueue}
              hostManagedDetails={false}
              onDirtyChange={setIsQueueDirty}
              onNameChange={(nextName) =>
                setSelectedQueue((prev) =>
                  prev ? { ...prev, name: nextName } : ({ name: nextName } as any)
                )
              }
              onSave={handleSaveQueue}
              registerSaveAction={(fn) => {
                saveActionRef.current = fn;
              }}
              onCancel={() => {
                if (isQueueDirty) {
                  setShowUnsavedModal(true);
                } else {
                  setIsBuilderOpen(false);
                  setIsQueueDirty(false);
                  setSelectedQueue(null);
                }
              }}
            />
          )}
        </BuilderOverlayShell>

        <UnsavedChangesModal
          isOpen={showUnsavedModal}
          entityName="queue"
          onCancel={() => setShowUnsavedModal(false)}
          onDiscardAndExit={() => {
            setShowUnsavedModal(false);
            setIsQueueDirty(false);
            setIsBuilderOpen(false);
            setSelectedQueue(null);
          }}
          onSaveAndExit={() => {
            setShowUnsavedModal(false);
            if (saveActionRef.current) {
              saveActionRef.current();
            } else {
              setIsQueueDirty(false);
              setIsBuilderOpen(false);
              setSelectedQueue(null);
            }
          }}
        />

        {/* Live Preview Modal */}
        {previewQueue && (
          <Modal
            isOpen={!!previewQueue}
            onClose={() => setPreviewQueue(null)}
            title={`Queue Preview: ${previewQueue.name}`}
            size="xl"
          >
            <div className="p-4 space-y-4">
              <QueueRenderer queue={previewQueue} showHeader={false} readOnly={false} />
              <div className="flex justify-end pt-2">
                <Button onClick={() => setPreviewQueue(null)} variant="secondary" size="sm">
                  Close Preview
                </Button>
              </div>
            </div>
          </Modal>
        )}

        {/* Where Used / Dependency Lineage Drawer */}
        {depQueue && (
          <DependencyDrawer
            isOpen={Boolean(depQueue)}
            onClose={() => setDepQueue(null)}
            entityName={depQueue.name}
            entityType="Queue"
            dependencies={depItems}
          />
        )}

        {/* Impact-Aware Delete Confirmation Modal */}
        <DeleteConfirmationModal
          isOpen={!!queueToDelete}
          onClose={() => {
            setQueueToDelete(null);
            setDeleteDeps([]);
          }}
          onConfirm={confirmDeleteQueue}
          title="Delete Queue"
          itemName={queueToDelete?.name}
          description={
            deleteDeps.length > 0
              ? `Warning: This queue is currently used in ${deleteDeps.length} place(s) (${deleteDeps
                  .slice(0, 3)
                  .map((d) => d.name)
                  .join(', ')}${deleteDeps.length > 3 ? ', ...' : ''}). Deleting it will move it to the Recycling Bin and disconnect those references.`
              : 'Are you sure you want to delete this queue? It will be moved to the Recycling Bin.'
          }
          isDeleting={isDeleting}
        />
      </div>
    </StudioAccessGuard>
  );
};
