import React, { useState, useEffect, useMemo } from 'react';
import {
  useParams,
  useNavigate,
  Link,
  useLocation } from 'react-router-dom';
import * as Icons from 'lucide-react';
import { 
  Layout,
  Database,
  Cpu,
  ShieldCheck,
  Globe,
  Workflow,
  SlidersHorizontal,
} from 'lucide-react';
import ReactGridLayout from 'react-grid-layout';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { useCapabilities } from '../../hooks/useCapabilities';
import { Button } from '../../components/UI/Primitives';
import { PageWrapper } from '../../components/Common/PageWrapper';
import { Breadcrumbs } from '../../components/Navigation/Breadcrumbs';
import { WorkQueue } from '../../components/WorkQueue';
import { fetchModule, fetchRecords } from '../../services/dataService';
import { API_BASE_URL, DATA_API_URL } from '../../config';
import { cn, slugify, getFieldValue } from '../../lib/utils';
import { toast } from 'sonner';
import { builderCache } from '../../utils/builderCache';
import { motion } from 'motion/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell, Legend } from 'recharts';
import { FormRenderer } from '../../components/Builders/FormBuilder/FormRenderer';
import { GlobalMetricEmbed } from '../../components/UI/GlobalMetricEmbed';
import { KpiRibbon } from '../../components/UI/KpiRibbon';
import { GlobalMetricEmbedConfig } from '../../types/kpi';
import { QueueRenderer } from '../../components/Builders/QueueBuilder/QueueRenderer';
import { SearchRenderer } from '../../components/Search/SearchRenderer';
import { Table, Column } from '../../components/UI/Table';
import { isUserAuthorizedForModule } from '../../utils/fieldSecurity';
import { createFormulaContext } from '../../lib/formulaEngine';
import { PageLoader } from '../../components/UI/PageLoader';

export const getWidgetDefaultDimensions = (type: string) => {
  switch (type) {
    case 'stats-grid': return { w: 12, h: 2, minW: 6, minH: 2 };
    case 'global-metric': return { w: 3, h: 3, minW: 2, minH: 2 };
    case 'global-metric-strip': return { w: 12, h: 3, minW: 4, minH: 2 };
    case 'active-workflows': return { w: 6, h: 5, minW: 4, minH: 3 };
    case 'work-queue':
    case 'queue': return { w: 12, h: 6, minW: 6, minH: 4 };
    case 'module-table': return { w: 6, h: 6, minW: 4, minH: 3 };
    case 'module-creator': return { w: 6, h: 6, minW: 4, minH: 3 };
    case 'accessible-modules':
    case 'module-directory': return { w: 12, h: 6, minW: 6, minH: 3 };
    case 'rich-text': return { w: 12, h: 4, minW: 4, minH: 2 };
    case 'chart': return { w: 6, h: 5, minW: 4, minH: 3 };
    case 'report': return { w: 12, h: 8, minW: 6, minH: 4 };
    case 'standalone-form': return { w: 6, h: 6, minW: 4, minH: 4 };
    case 'search-view':
    case 'search-widget':
    case 'advanced-search': return { w: 12, h: 7, minW: 6, minH: 4 };
    default: return { w: 6, h: 5, minW: 4, minH: 3 };
  }
};


const useMyContainerWidth = () => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => (typeof window !== 'undefined' ? Math.max(window.innerWidth - 320, 800) : 1280));
  const [mounted] = useState(true);

  useEffect(() => {
    const updateWidth = () => {
      const node = containerRef.current;
      if (node) {
        const clientWidth = node.clientWidth;
        if (clientWidth > 0) {
          setWidth(clientWidth);
        }
      }
    };

    updateWidth();

    const node = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && node) {
      observer = new ResizeObserver(() => {
        updateWidth();
      });
      observer.observe(node);
    }

    window.addEventListener('resize', updateWidth);

    return () => {
      window.removeEventListener('resize', updateWidth);
      if (observer) {
        observer.disconnect();
      }
    };
  }, []);

  return { width, containerRef, mounted };
};

export const VisualSkeleton: React.FC<{ type: string }> = () => {
  return <div className="w-full h-full flex items-center justify-center" />;
};

export const WorkspacePageView = () => {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { tenant, modules, setBreadcrumbOverride, isLoading: platformLoading, user: platformUser, isDeveloper } = usePlatform();
  const { session } = useAuth();

  const isTenantAdmin = isDeveloper || 
    platformUser?.role === 'TENANT_ADMIN' || 
    platformUser?.role?.toLowerCase() === 'tenant admin' || 
    platformUser?.role?.toLowerCase() === 'admin' || 
    platformUser?.isSuperAdmin === true || 
    platformUser?.licenceType === 'Developer';

  const pageCacheKey = `workspace_page_${tenant?.id || 't1'}_${pageId}`;
  const [freshPageData, setFreshPageData] = useState<any>(null);

  // Synchronously resolve matching page from already-loaded platform modules
  const matchedPage = useMemo(() => {
    if (!pageId) return null;
    return modules.find(
      (m: any) => m.type === 'PAGE' && (slugify(m.name) === pageId || m.name?.toLowerCase() === pageId.toLowerCase() || m.id === pageId)
    ) || null;
  }, [pageId, modules]);

  // Synchronously resolve activePage: use fresh data if matches current page, else cached, else matchedPage
  const activePage = useMemo(() => {
    if (freshPageData && (freshPageData.id === pageId || slugify(freshPageData.name || '') === pageId || freshPageData.name?.toLowerCase() === pageId?.toLowerCase() || freshPageData.id === matchedPage?.id)) {
      return freshPageData;
    }
    const cached = pageId ? builderCache.get<any>(pageCacheKey) : null;
    if (cached) return cached;
    return matchedPage;
  }, [freshPageData, pageCacheKey, matchedPage, pageId]);

  // Sync breadcrumbs immediately
  useEffect(() => {
    const title = activePage?.name || matchedPage?.name;
    if (pageId && title) {
      setBreadcrumbOverride(pageId, title);
    }
  }, [pageId, activePage?.name, matchedPage?.name, setBreadcrumbOverride]);

  // Background fetch for fresh / complete page data
  useEffect(() => {
    let isSubscribed = true;
    const getPageConfig = async () => {
      if (!pageId || !tenant?.id) return;
      const targetId = matchedPage?.id || pageId;
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      
      try {
        const pageMod = await fetchModule(targetId, tenant.id, token, modules);
        if (isSubscribed && pageMod) {
          setFreshPageData(pageMod);
          builderCache.set(pageCacheKey, pageMod);
        }
      } catch (err) {
        console.error('Failed to load page config', err);
      }
    };
    getPageConfig();
    return () => {
      isSubscribed = false;
    };
  }, [pageId, tenant?.id, session?.access_token, matchedPage?.id, pageCacheKey, modules]);

  const widgets = useMemo(() => {
    const rawWidgets = 
      activePage?.config?.widgets || 
      activePage?.config?.config?.widgets || 
      activePage?.widgets || 
      [];

    return rawWidgets.map((w: any, index: number) => {
      const dims = getWidgetDefaultDimensions(w.type);
      return {
        ...w,
        x: (w.x !== undefined && w.x !== null) ? w.x : (index % 2 === 0 ? 0 : 6),
        y: (w.y !== undefined && w.y !== null) ? w.y : Math.floor(index / 2) * dims.h,
        w: (w.w !== undefined && w.w !== null) ? w.w : dims.w,
        h: (w.h !== undefined && w.h !== null) ? w.h : dims.h
      };
    });
  }, [activePage]);

  const { width, containerRef, mounted } = useMyContainerWidth();

  const layout = useMemo(() => {
    return widgets.map((w: any) => ({
      i: w.id,
      x: w.x,
      y: w.y,
      w: w.w,
      h: w.h
    }));
  }, [widgets]);

  if (!activePage) {
    if (platformLoading) {
      return null;
    }
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4 text-center">
        <Layout size={48} className="text-zinc-300 dark:text-zinc-700" />
        <div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-white">Page Not Found</h2>
          <p className="text-zinc-500 max-w-sm mt-1">The page you are looking for does not exist or has been deleted.</p>
        </div>
        <Button onClick={() => navigate('/workspace')} variant="secondary">
          Go to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <PageWrapper className="flex flex-col w-full flex-1 min-h-0 h-full bg-transparent overflow-hidden relative">
      {/* Tier 1: Consistent Breadcrumbs & Context Action Bar */}
      <div className="sticky top-0 z-30 h-10 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between px-6 shrink-0">
        <Breadcrumbs />

        {/* Right: Configure Page Context Action */}
        {isTenantAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                const currentPath = location.pathname + location.search;
                const targetId = activePage?.id || matchedPage?.id || pageId;
                const targetUrl = `/workspace/settings/builder/page/${targetId}`;
                navigate(`${targetUrl}?returnUrl=${encodeURIComponent(currentPath)}`, { state: { returnUrl: currentPath } });
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 bg-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 border border-transparent hover:border-zinc-200/80 dark:hover:border-zinc-700/80 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-md text-xs font-medium transition-colors group shrink-0 cursor-pointer select-none"
              title="Configure Page in Studio"
            >
              <SlidersHorizontal size={13} className="text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors shrink-0" />
              <span>Configure</span>
            </button>
          </div>
        )}
      </div>

      {/* Widgets Grid / Viewport */}
      <div 
        ref={containerRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar relative z-10"
      >
        {widgets.length === 0 ? (
          <div className="p-6">
            <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl text-center space-y-3 shadow-2xs">
              <Layout size={32} className="text-zinc-400" />
              <div>
                <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">This page has no widgets</p>
                <p className="text-xs text-zinc-400">Click &quot;Configure Page&quot; on the top right to start adding components.</p>
              </div>
            </div>
          </div>
        ) : widgets.length === 1 ? (
          <div className="w-full h-full p-6 flex-1 min-h-0 flex flex-col">
            <WidgetRenderer widget={widgets[0]} tenant={tenant} session={session} />
          </div>
        ) : (
          mounted && (
            <ReactGridLayout
              className="layout read-only-layout"
              layout={layout}
              width={width}
              gridConfig={{
                cols: 12,
                rowHeight: 50,
                margin: [24, 24],
                containerPadding: [24, 24]
              }}
              dragConfig={{
                enabled: false
              }}
              resizeConfig={{
                enabled: false
              }}
            >
              {widgets.map((widget: any) => (
                <div 
                  key={widget.id} 
                  className="w-full h-full [&>div]:h-full"
                >
                  <WidgetRenderer widget={widget} tenant={tenant} session={session} />
                </div>
              ))}
            </ReactGridLayout>
          )
        )}
      </div>
    </PageWrapper>
  );

};

// --- WIDGET RENDERER CONTROLLER ---
const WidgetRenderer = React.memo(({ widget, tenant, session }: { widget: any, tenant: any, session: any }) => {
  const navigate = useNavigate();
  const statsCacheKey = `stats_${tenant?.id || 'default'}`;
  const defaultStats = { activeRecords: 12, totalRecords: 48, aiAutomations: 128, health: '99.9%' };
  const [stats, setStats] = useState<any>(() => builderCache.get(statsCacheKey) || defaultStats);

  // Stats Grid Widget Fetcher
  useEffect(() => {
    if (widget.type !== 'stats-grid' || !tenant?.id) return;
    const fetchStats = async () => {
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const res = await fetch(`${API_BASE_URL}/api/data/stats`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenant.id
          }
        });
        if (res.ok) {
          const json = await res.json();
          setStats(json);
          builderCache.set(statsCacheKey, json);
        }
      } catch (err) {
        console.error('Failed to fetch widget stats', err);
      }
    };
    fetchStats();
  }, [widget.type, tenant?.id, session?.access_token, statsCacheKey]);

  switch (widget.type) {
    case 'stats-grid': {
      const currentStats = stats || defaultStats;
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { label: 'Active Cases', value: currentStats.activeRecords?.toString() || '0', icon: <Database size={20} />, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
            { label: 'Portal Submissions', value: currentStats.totalRecords?.toString() || '0', icon: <Globe size={20} />, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
            { label: 'AI Automations', value: currentStats.aiAutomations?.toString() || '0', icon: <Cpu size={20} />, color: 'text-purple-400', bg: 'bg-purple-500/10' },
            { label: 'System Health', value: currentStats.health || '99.9%', icon: <ShieldCheck size={20} />, color: 'text-amber-400', bg: 'bg-amber-500/10' },
          ].map((stat, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: i * 0.02, ease: 'easeOut' }}
              className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl group shadow-2xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{stat.label}</span>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${stat.bg} ${stat.color}`}>
                  {stat.icon}
                </div>
              </div>
              <p className="text-2xl font-black text-zinc-950 dark:text-white">{stat.value}</p>
            </motion.div>
          ))}
        </div>
      );
    }

    case 'active-workflows':
      return (
        <div className="h-full flex flex-col p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs overflow-hidden">
          <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-3 shrink-0">
            <Workflow size={18} className="text-indigo-500" />
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase tracking-wider">{widget.title || 'Active Workflows'}</h3>
          </div>
          <div className="space-y-3 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {[
              { name: 'Customer Onboarding', status: 'Running', health: 'Healthy', items: 42 },
              { name: 'Invoice Approval', status: 'Running', health: 'Healthy', items: 128 },
              { name: 'Support Triage', status: 'Paused', health: 'Warning', items: 15 },
            ].map((wf, i) => (
              <div key={i} className="flex items-center justify-between p-3 bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-100 dark:border-zinc-800/80 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                    <Workflow size={16} className="text-zinc-400 dark:text-zinc-500" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-zinc-900 dark:text-white">{wf.name}</p>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{wf.items} items in queue</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest">Status</p>
                    <p className={cn("text-[10px] font-medium", wf.status === 'Running' ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>{wf.status}</p>
                  </div>
                  <div>
                    <p className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest">Health</p>
                    <p className={cn("text-[10px] font-medium", wf.health === 'Healthy' ? "text-indigo-600 dark:text-indigo-400" : "text-rose-600 dark:text-rose-400")}>{wf.health}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case 'work-queue':
    case 'queue':
      return (
        <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden">
          {widget.properties?.queueId || widget.properties?.queueConfig ? (
            <QueueRenderer
              name={widget.title}
              queueId={widget.properties.queueId}
              queueConfig={widget.properties.queueConfig}
              moduleId={widget.properties?.moduleId}
              moduleIds={widget.properties?.moduleIds}
              isUnifiedQueue={widget.properties?.isUnifiedQueue}
              showHeader={widget.properties?.showHeader ?? true}
              pageSize={widget.properties?.pageSize || 15}
              className="w-full h-full flex-1"
            />
          ) : (
            <WorkQueue
              isWidget={true}
              widgetTitle={widget.title}
              widgetProperties={widget.properties}
              className="w-full h-full"
            />
          )}
        </div>
      );

    case 'module-table':
      return <ModuleTableWidget widget={widget} tenant={tenant} session={session} />;

    case 'module-creator':
      return <ModuleCreatorWidget widget={widget} tenant={tenant} session={session} />;

    case 'rich-text':
      return (
        <div className="h-full flex flex-col p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs overflow-hidden">
          {widget.title && (
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase tracking-wider mb-3 border-b border-zinc-200 dark:border-zinc-800 pb-2 shrink-0">
              {widget.title}
            </h3>
          )}
          <div 
            className="flex-1 min-h-0 overflow-y-auto custom-scrollbar prose dark:prose-invert max-w-none text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed"
            dangerouslySetInnerHTML={{ __html: widget.properties?.content || '<p className="italic text-zinc-400">No content configured.</p>' }}
          />
        </div>
      );

    case 'chart':
      return <ChartWidget widget={widget} tenant={tenant} session={session} />;

    case 'global-metric': {
      const metricConfig: GlobalMetricEmbedConfig = widget.properties?.metricConfig || {
        kpiId: widget.properties?.kpiId || '',
        variant: widget.properties?.variant || 'standard'
      };
      return (
        <div className="h-full w-full">
          <GlobalMetricEmbed
            config={metricConfig}
            onDrillDown={(kpi) => {
              const targetModId = kpi.sourceConfig?.moduleId;
              if (targetModId) navigate(`/module/${targetModId}`);
            }}
          />
        </div>
      );
    }

    case 'global-metric-strip': {
      const metrics: GlobalMetricEmbedConfig[] = Array.isArray(widget.properties?.metrics)
        ? widget.properties.metrics
        : [];
      const layoutMode = widget.properties?.layoutMode || 'grid';
      if (layoutMode === 'ribbon') {
        return (
          <KpiRibbon
            metrics={metrics}
            variant="strip"
            onDrillDown={(kpi) => {
              const targetModId = kpi.sourceConfig?.moduleId;
              if (targetModId) navigate(`/module/${targetModId}`);
            }}
          />
        );
      }
      const cols = Math.min(4, Math.max(1, metrics.length || 3));
      return (
        <div
          className={cn(
            'grid gap-4 h-full w-full',
            cols === 1
              ? 'grid-cols-1'
              : cols === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : cols === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          )}
        >
          {metrics.length > 0 ? (
            metrics.map((cfg, idx) => (
              <GlobalMetricEmbed
                key={`${cfg.kpiId || 'm'}_${idx}`}
                config={{ ...cfg, variant: cfg.variant || 'compact' }}
                onDrillDown={(kpi) => {
                  const targetModId = kpi.sourceConfig?.moduleId;
                  if (targetModId) navigate(`/module/${targetModId}`);
                }}
              />
            ))
          ) : (
            <GlobalMetricEmbed config={{ kpiId: '', variant: 'compact' }} />
          )}
        </div>
      );
    }

    case 'report':
      return <ReportWidgetEmbed widget={widget} tenant={tenant} session={session} />;

    case 'standalone-form':
      return (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs p-6 overflow-hidden">
          <FormRenderer
            formId={widget.properties?.formId || widget.formId}
            form={widget.properties?.form}
            title={widget.title}
            subtitle={widget.properties?.subtitle}
            fields={widget.properties?.fields || [
              { id: 'name', label: 'Full Name', type: 'text', required: true, colSpan: 6 },
              { id: 'email', label: 'Email Address', type: 'email', required: true, colSpan: 6 },
              { id: 'comments', label: 'Comments / Notes', type: 'textarea', required: false, colSpan: 12 }
            ]}
            context={{
              user: platformUser,
              source: `Workspace Page (${activePage?.name || 'Dashboard'})`,
            }}
            onSubmit={(_vals, resp) => {
              toast.success(
                resp?.customerRef
                  ? `Form submitted! Reference: ${resp.customerRef}`
                  : 'Form response submitted!'
              );
            }}
          />
        </div>
      );

    case 'search-view':
    case 'search-widget':
    case 'advanced-search':
      return (
        <div className="w-full h-full flex flex-col p-1 overflow-hidden">
          <SearchRenderer
            searchId={widget.properties?.searchId}
            title={widget.title}
            displayMode={widget.properties?.displayMode || 'full'}
            layout={widget.properties?.layout || 'table'}
            presetParameters={widget.properties?.presetParameters}
            lockedParameters={widget.properties?.lockedParameters}
            className="w-full h-full flex-1"
          />
        </div>
      );

    case 'accessible-modules':
    case 'module-directory':
      return <AccessibleModulesWidget widget={widget} tenant={tenant} session={session} />;

    default:
      return (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-3xl text-xs font-bold">
          Unknown Widget Type: {widget.type}
        </div>
      );
  }
});

// --- WIDGET: ACCESSIBLE MODULES DIRECTORY ---
const AccessibleModulesWidget: React.FC<{ widget: any; tenant: any; session: any }> = ({ widget }) => {
  const navigate = useNavigate();
  const { modules, user, isDeveloper } = usePlatform();
  const { isSuperAdmin } = useAuth();
  const { hasCapability } = useCapabilities();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const displayStyle = widget.properties?.displayStyle || 'cards';
  const columns = Number(widget.properties?.columns) || 3;
  const showDescription = widget.properties?.showDescription !== false;
  const showCategory = widget.properties?.showCategory !== false;
  const showSearch = widget.properties?.showSearch !== false;
  const scope = widget.properties?.scope || 'all';
  const selectedModuleIds: string[] = widget.properties?.selectedModuleIds || [];
  const emptyMessage = widget.properties?.emptyMessage || "No accessible modules found.";

  // Filter accessible modules for this user
  const accessibleModules = useMemo(() => {
    return (modules || []).filter((m: any) => {
      // 1. Exclude pages and internal triage modules
      if (m.type === 'PAGE' || m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
      // 2. Must be enabled
      if (m.enabled === false) return false;
      // 3. Scope filter (if curated)
      if (scope === 'curated' && selectedModuleIds.length > 0) {
        if (!selectedModuleIds.includes(m.id)) return false;
      }
      // 4. Permission check
      const isAdminOrDev = isDeveloper || isSuperAdmin || 
        user?.role === 'SUPER_ADMIN' || user?.role === 'TENANT_ADMIN' || 
        user?.role?.toLowerCase() === 'admin' || user?.isSuperAdmin === true;
      if (!isAdminOrDev) {
        if (!isUserAuthorizedForModule(user, m)) {
          return false;
        }
      }
      return true;
    });
  }, [modules, scope, selectedModuleIds, isDeveloper, isSuperAdmin, user, hasCapability]);

  // Extract distinct categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    accessibleModules.forEach((m: any) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set).sort();
  }, [accessibleModules]);

  // Filter by search and selected category
  const filteredModules = useMemo(() => {
    return accessibleModules.filter((m: any) => {
      if (selectedCategory !== 'all' && (m.category || 'Uncategorized') !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const nameMatch = m.name?.toLowerCase().includes(query);
        const descMatch = m.description?.toLowerCase().includes(query);
        const catMatch = m.category?.toLowerCase().includes(query);
        if (!nameMatch && !descMatch && !catMatch) return false;
      }
      return true;
    });
  }, [accessibleModules, selectedCategory, searchQuery]);

  // Group modules by category if displayStyle === 'grouped'
  const groupedModules = useMemo(() => {
    const groups: Record<string, any[]> = {};
    filteredModules.forEach((m: any) => {
      const cat = m.category || 'General';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(m);
    });
    return groups;
  }, [filteredModules]);

  const gridColClass = useMemo(() => {
    if (columns === 2) return 'grid-cols-1 md:grid-cols-2';
    if (columns === 4) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  }, [columns]);

  const resolveIcon = (iconName: any) => {
    if (!iconName) return Icons.Box;
    if (typeof iconName === 'object' && iconName.render) return iconName;
    const LucideIcon = (Icons as any)[iconName];
    return LucideIcon || Icons.Box;
  };

  const getModuleColor = (cat: string = '') => {
    const c = cat.toLowerCase();
    if (c.includes('finan') || c.includes('bill') || c.includes('pay')) return { bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20', hover: 'hover:border-emerald-500/40 dark:hover:border-emerald-500/40' };
    if (c.includes('hr') || c.includes('people') || c.includes('staff')) return { bg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20', hover: 'hover:border-purple-500/40 dark:hover:border-purple-500/40' };
    if (c.includes('case') || c.includes('ticket') || c.includes('support')) return { bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20', hover: 'hover:border-amber-500/40 dark:hover:border-amber-500/40' };
    if (c.includes('tech') || c.includes('dev') || c.includes('system')) return { bg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20', hover: 'hover:border-cyan-500/40 dark:hover:border-cyan-500/40' };
    return { bg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20', hover: 'hover:border-indigo-500/40 dark:hover:border-indigo-500/40' };
  };

  return (
    <div className="h-full flex flex-col p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs overflow-hidden">
      {/* Header & Optional Title / Search */}
      <div className="shrink-0 space-y-3 pb-3 border-b border-zinc-100 dark:border-zinc-800/80 mb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Icons.Boxes size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase tracking-wider">
                {widget.title || 'Accessible Modules'}
              </h3>
              {widget.properties?.subtitle && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{widget.properties.subtitle}</p>
              )}
            </div>
          </div>

          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
            {filteredModules.length} {filteredModules.length === 1 ? 'Module' : 'Modules'}
          </span>
        </div>

        {/* Search & Category Filter Pills */}
        {showSearch && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="relative flex-1 min-w-[160px]">
              <Icons.Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search modules..."
                className="w-full pl-8 pr-3 py-1 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/60 rounded-xl text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 outline-none focus:ring-1 focus:ring-indigo-500/40"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <Icons.X size={12} />
                </button>
              )}
            </div>

            {categories.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar py-0.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    "px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer",
                    selectedCategory === 'all'
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  )}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer",
                      selectedCategory === cat
                        ? "bg-indigo-600 text-white shadow-2xs"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {filteredModules.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center p-6 text-center text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950/40 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
            <Icons.Boxes size={28} className="text-zinc-300 dark:text-zinc-700 mb-2" />
            <p className="text-xs font-semibold">{emptyMessage}</p>
            {searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                className="mt-2 text-[11px] font-bold text-indigo-500 hover:underline cursor-pointer"
              >
                Clear search filters
              </button>
            )}
          </div>
        ) : displayStyle === 'tiles' ? (
          /* COMPACT APP TILES */
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              const colors = getModuleColor(mod.category);
              return (
                <button
                  key={mod.id}
                  onClick={() => navigate(`/workspace/modules/${mod.id}`)}
                  className="flex flex-col items-center justify-center p-3 rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs transition-all text-center group cursor-pointer"
                >
                  <div className={cn("p-2.5 rounded-xl mb-2 transition-transform group-hover:scale-110", colors.bg)}>
                    <IconComp size={20} />
                  </div>
                  <span className="text-xs font-bold text-zinc-850 dark:text-white line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {mod.name}
                  </span>
                  {showCategory && mod.category && (
                    <span className="text-[9px] text-zinc-400 truncate mt-0.5">
                      {mod.category}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : displayStyle === 'list' ? (
          /* DETAILED LIST */
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              const colors = getModuleColor(mod.category);
              return (
                <div
                  key={mod.id}
                  onClick={() => navigate(`/workspace/modules/${mod.id}`)}
                  className="flex items-center justify-between p-3 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/50 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn("p-2 rounded-xl shrink-0 transition-transform group-hover:scale-105", colors.bg)}>
                      <IconComp size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          {mod.name}
                        </span>
                        {showCategory && mod.category && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 shrink-0">
                            {mod.category}
                          </span>
                        )}
                      </div>
                      {showDescription && mod.description && (
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500 line-clamp-1 mt-0.5">
                          {mod.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors shrink-0 ml-2">
                    <span className="text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline">Open</span>
                    <Icons.ChevronRight size={14} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : displayStyle === 'compact-list' ? (
          /* COMPACT LIST */
          <div className="space-y-1">
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              const colors = getModuleColor(mod.category);
              return (
                <div
                  key={mod.id}
                  onClick={() => navigate(`/workspace/modules/${mod.id}`)}
                  className="flex items-center justify-between px-2.5 py-1.5 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/50 rounded-lg transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={cn("p-1 rounded-md shrink-0", colors.bg)}>
                      <IconComp size={12} />
                    </div>
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                      {mod.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-zinc-400 group-hover:text-indigo-500 shrink-0">
                    {showCategory && mod.category && (
                      <span className="text-[9px] text-zinc-400 mr-1 hidden sm:inline">{mod.category}</span>
                    )}
                    <Icons.ChevronRight size={12} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : displayStyle === 'grouped' ? (
          /* GROUPED BY CATEGORY */
          <div className="space-y-5">
            {Object.entries(groupedModules).map(([cat, mods]) => (
              <div key={cat} className="space-y-2">
                <div className="flex items-center gap-2 pb-1 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">{cat}</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 rounded">
                    {mods.length}
                  </span>
                </div>
                <div className={cn("grid gap-3", gridColClass)}>
                  {mods.map((mod: any) => {
                    const IconComp = resolveIcon(mod.icon || mod.iconName);
                    const colors = getModuleColor(mod.category);
                    return (
                      <div
                        key={mod.id}
                        onClick={() => navigate(`/workspace/modules/${mod.id}`)}
                        className={cn(
                          "p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between",
                          colors.hover
                        )}
                      >
                        <div className="flex items-start gap-2.5 mb-2">
                          <div className={cn("p-2 rounded-xl shrink-0 transition-transform group-hover:scale-105", colors.bg)}>
                            <IconComp size={15} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs font-bold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                              {mod.name}
                            </h4>
                            {showDescription && mod.description && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                                {mod.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* DEFAULT: BENTO CARDS */
          <div className={cn("grid gap-3", gridColClass)}>
            {filteredModules.map((mod: any) => {
              const IconComp = resolveIcon(mod.icon || mod.iconName);
              const colors = getModuleColor(mod.category);
              return (
                <div
                  key={mod.id}
                  onClick={() => navigate(`/workspace/modules/${mod.id}`)}
                  className={cn(
                    "p-4 rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between",
                    colors.hover
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className={cn("p-2.5 rounded-xl transition-transform group-hover:scale-105", colors.bg)}>
                        <IconComp size={16} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {showCategory && mod.category && (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-600 dark:text-zinc-400">
                            {mod.category}
                          </span>
                        )}
                        <div className="w-6 h-6 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-950/60 transition-all">
                          <Icons.ArrowUpRight size={13} />
                        </div>
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                      {mod.name}
                    </h4>

                    {showDescription && mod.description && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1 leading-snug">
                        {mod.description}
                      </p>
                    )}
                  </div>

                  {mod.type && (
                    <div className="pt-3 mt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-400">
                      <span className="font-mono uppercase tracking-wider text-[9px]">{mod.type}</span>
                      <span className="font-semibold text-indigo-500 group-hover:underline">Launch &rarr;</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// --- WIDGET: MODULE TABLE ---
const ModuleTableWidget: React.FC<{ widget: any, tenant: any, session: any }> = ({ widget, tenant, session }) => {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const { modules } = usePlatform();
  const moduleId = widget.properties?.moduleId;
  const recordsCacheKey = `records_${tenant?.id || 'default'}_${moduleId || 'none'}`;
  const [records, setRecords] = useState<any[]>(() => builderCache.get(recordsCacheKey) || []);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const targetModule = useMemo(() => {
    return modules.find((m: any) => m.id === moduleId);
  }, [modules, moduleId]);

  const filterFields = useMemo(() => {
    if (!targetModule) {
      return [
        { id: 'id', label: 'Record ID', type: 'text' as const },
        { id: 'title', label: 'Summary', type: 'text' as const },
        { id: 'createdAt', label: 'Created At', type: 'date' as const }
      ];
    }
    const rawFields = targetModule.fields || targetModule.config?.fields || targetModule.tabs?.flatMap((t: any) => t.fields || []) || [];
    return [
      { id: 'id', label: 'Record ID', type: 'text' as const },
      ...rawFields.map((f: any) => ({
        id: f.id,
        label: f.label || f.name || f.id,
        type: f.type || 'text',
        options: f.options
      })),
      { id: 'createdAt', label: 'Created At', type: 'date' as const }
    ];
  }, [targetModule]);

  useEffect(() => {
    const loadRecords = async () => {
      if (!tenant?.id || !moduleId) return;
      if (!builderCache.has(recordsCacheKey)) setLoading(true);
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token');
        if (!token || token === 'undefined') return;
        const res = await fetchRecords(moduleId, tenant.id, token, 1, 50);
        const data = res.records || [];
        setRecords(data);
        builderCache.set(recordsCacheKey, data);
      } catch (err) {
        console.error('Failed to fetch widget records', err);
      } finally {
        setLoading(false);
      }
    };
    loadRecords();
  }, [moduleId, tenant?.id, session?.access_token, recordsCacheKey]);

  const columns: Column<any>[] = useMemo(() => [
    {
      header: 'Record ID',
      accessor: (record: any) => (
        <span className="font-mono text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">
          {String(record.id || '').slice(-6)}
        </span>
      ),
      sortable: true,
      sortKey: 'id',
      filterKey: 'id',
      width: '85px'
    },
    {
      header: 'Summary',
      accessor: (record: any) => {
        const dataObj = record.data || record;
        const targetField = targetModule?.fields?.[0]?.id || targetModule?.fields?.[0]?.name;
        let summaryVal = record.title || record.name;
        if (!summaryVal && targetField) {
          summaryVal = getFieldValue(dataObj, targetField);
        }
        if (!summaryVal && record.data) {
          const keys = Object.keys(record.data).filter(k => !k.startsWith('_') && record.data[k]);
          if (keys.length > 0) summaryVal = record.data[keys[0]];
        }
        if (!summaryVal) {
          summaryVal = record._record_key || `Record ${String(record.id || '').slice(-6)}`;
        }
        return <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 line-clamp-1">{String(summaryVal)}</span>;
      },
      sortable: true,
      filterKey: 'title'
    },
    {
      header: 'Created At',
      accessor: (record: any) => (
        <span className="text-[11px] text-zinc-400 whitespace-nowrap">
          {new Date(record.createdAt || Date.now()).toLocaleDateString()}
        </span>
      ),
      sortable: true,
      sortKey: 'createdAt',
      filterKey: 'createdAt',
      width: '95px'
    },
    {
      header: 'Actions',
      align: 'right',
      filterable: false,
      accessor: (record: any) => (
        <Link 
          to={pageId ? `/workspace/pages/${pageId}/modules/${moduleId}/records/${record.id}` : `/workspace/modules/${moduleId}/records/${record.id}`}
          onClick={(e) => e.stopPropagation()}
          className="text-[10px] font-bold text-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 uppercase tracking-wider"
        >
          View
        </Link>
      ),
      width: '55px'
    }
  ], [moduleId, pageId, targetModule]);

  if (!moduleId) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-white/50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/5 rounded-2xl">
        <p className="text-xs text-zinc-400 italic">No module selected. Please configure in settings.</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <Table
        key={`module_table_widget_${moduleId || widget.id}`}
        filterScopeId={moduleId || widget.id}
        enableSavedViews={false}
        enableGrouping={false}
        enableChartToggle={false}
        enableSelection={false}
        enableSpreadsheetMode={false}
        scopeType="MODULE"
        scopeId={moduleId}
        tenantId={tenant?.id}
        token={(session as any)?.access_token}
        data={records}
        columns={columns}
        loading={loading && records.length === 0}
        title={widget.title || 'Record List'}
        searchable={true}
        searchValue={search}
        onSearchChange={setSearch}
        enableFilters={false}
        filterFields={filterFields}
        onRowClick={(record) => {
          if (pageId) {
            navigate(`/workspace/pages/${pageId}/modules/${moduleId}/records/${record.id}`);
          } else {
            navigate(`/workspace/modules/${moduleId}/records/${record.id}`);
          }
        }}
        pageSize={5}
        pageSizeOptions={[5, 10, 25]}
        density="compact"
        className="h-full"
      />
    </div>
  );
};

// --- WIDGET: MODULE RECORD CREATOR ---
const ModuleCreatorWidget: React.FC<{ widget: any, tenant: any, session: any }> = ({ widget, tenant, session }) => {
  const { modules } = usePlatform();
  const [fields, setFields] = useState<any[]>([]);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const moduleId = widget.properties?.moduleId;

  useEffect(() => {
    const loadModule = async () => {
      if (!tenant?.id || !moduleId) return;
      setLoading(true);
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
        const mod = await fetchModule(moduleId, tenant.id, token, modules);
        const layout = mod?.config?.layout || [];
        // Flatten layout to find actual inputs
        const inputs = layout.filter((item: any) => item && item.id && !['heading', 'divider', 'spacer'].includes(item.type));
        setFields(inputs);
        // Pre-fill initial defaults
        const defaults: Record<string, any> = {};
        inputs.forEach((f: any) => {
          if (f.type === 'checkbox') defaults[f.name] = false;
        });
        setFormData(defaults);
      } catch (err) {
        console.error('Failed to fetch creator widget module config', err);
      } finally {
        setLoading(false);
      }
    };
    loadModule();
  }, [moduleId, tenant?.id, session?.access_token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !moduleId) return;

    setSubmitting(true);
    try {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      
      const res = await fetch(`${DATA_API_URL}/records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({
          moduleId,
          ...formData
        })
      });

      if (!res.ok) {
        throw new Error('Failed to submit record');
      }

      toast.success('Record submitted successfully!');
      
      // Reset form
      const reset: Record<string, any> = {};
      fields.forEach((f: any) => {
        reset[f.name] = f.type === 'checkbox' ? false : '';
      });
      setFormData(reset);
    } catch (err: any) {
      toast.error(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFieldChange = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div className="h-full flex flex-col p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs overflow-hidden">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-3 shrink-0">
        <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase tracking-wider">{widget.title || 'Submit New Item'}</h3>
      </div>

      {!moduleId ? (
        <p className="text-xs text-zinc-400 italic">No module selected. Please configure in settings.</p>
      ) : loading && fields.length === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[100px]" />
      ) : fields.length === 0 ? (
        <p className="text-xs text-zinc-400 italic text-center">Module has no fields to input.</p>
      ) : (
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto space-y-4 text-xs pr-1 custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map((field) => {
              const val = formData[field.name] || '';
              return (
                <div key={field.id} className={cn("space-y-1.5 relative", field.colSpan === 12 ? "col-span-2" : "col-span-1")}>
                  <label className="font-medium text-zinc-500">{field.label} {field.required && <span className="text-red-500">*</span>}</label>
                  
                  {field.type === 'checkbox' ? (
                    <div className="flex items-center gap-2 py-1">
                      <input
                        type="checkbox"
                        checked={!!val}
                        onChange={(e) => handleFieldChange(field.name, e.target.checked)}
                        className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-zinc-800"
                      />
                      <span className="text-zinc-500 text-xs">Yes / Enabled</span>
                    </div>
                  ) : field.type === 'select' ? (
                    <select
                      required={field.required}
                      value={val}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-1.5 focus:border-indigo-500/50 outline-none text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="">Select option...</option>
                      {(field.options || []).map((o: string) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : field.type === 'longText' ? (
                    <textarea
                      required={field.required}
                      placeholder={field.placeholder || `Enter ${field.label}...`}
                      value={val}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-1.5 focus:border-indigo-500/50 outline-none resize-none h-20 text-zinc-900 dark:text-zinc-100"
                    />
                  ) : field.type === 'date' ? (
                    <input
                      type="date"
                      required={field.required}
                      value={val}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-1.5 focus:border-indigo-500/50 outline-none text-zinc-900 dark:text-zinc-100"
                    />
                  ) : (
                    <input
                      type={field.type === 'number' || field.type === 'currency' ? 'number' : field.type === 'email' ? 'email' : 'text'}
                      required={field.required}
                      placeholder={field.placeholder || `Enter ${field.label}...`}
                      value={val}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-1.5 focus:border-indigo-500/50 outline-none text-zinc-900 dark:text-zinc-100"
                    />
                  )}

                  {field.helperText && <p className="text-[10px] text-zinc-400 leading-normal absolute top-full left-0 z-10 pointer-events-none truncate max-w-full">{field.helperText}</p>}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end border-t border-zinc-200 dark:border-zinc-800 pt-3">
            <Button type="submit" loading={submitting} size="sm" className="w-full md:w-auto">
              Submit Form
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};

// --- WIDGET: CHART ---
const ChartWidget: React.FC<{ widget: any, tenant: any, session: any }> = ({ widget, tenant, session }) => {
  const moduleId = widget.properties?.moduleId;
  const chartType = widget.properties?.chartType || 'bar';
  const chartCacheKey = `chart_data_${tenant?.id || 'default'}_${moduleId || 'none'}`;
  const [chartData, setChartData] = useState<any[]>(() => builderCache.get(chartCacheKey) || []);
  const [loading, setLoading] = useState(() => !builderCache.has(chartCacheKey));

  useEffect(() => {
    const loadChartData = async () => {
      if (!tenant?.id || !moduleId) return;
      if (!builderCache.has(chartCacheKey)) setLoading(true);
      try {
        const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token');
        if (!token || token === 'undefined') return;
        const res = await fetchRecords(moduleId, tenant.id, token, 1, 100);
        const recs = res.records || [];
        
        // Group by creation date
        const grouped: Record<string, number> = {};
        recs.forEach((r: any) => {
          const dateStr = new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          grouped[dateStr] = (grouped[dateStr] || 0) + 1;
        });

        const formatted = Object.entries(grouped).map(([date, count]) => ({
          date,
          volume: count
        })).reverse(); // Oldest first

        setChartData(formatted);
        builderCache.set(chartCacheKey, formatted);
      } catch (err) {
        console.error('Failed to load chart records', err);
      } finally {
        setLoading(false);
      }
    };
    loadChartData();
  }, [moduleId, tenant?.id, session?.access_token, chartCacheKey]);

  return (
    <div className="h-full flex flex-col p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xs overflow-hidden">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-3 shrink-0">
        <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase tracking-wider">{widget.title || 'Volume Chart'}</h3>
      </div>

      {!moduleId ? (
        <p className="text-xs text-zinc-400 italic">No module selected for chart. Please configure in settings.</p>
      ) : loading && chartData.length === 0 ? (
        <PageLoader variant="compact" label="Loading chart..." className="flex-1 py-4" />
      ) : chartData.length === 0 ? (
        <p className="text-xs text-zinc-400 italic py-10 text-center">No record data found to display.</p>
      ) : (
        <div className="flex-1 w-full h-full min-h-[160px] min-w-0 text-xs">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={160} initialDimension={{ width: 100, height: 160 }}>
            {chartType === 'line' ? (
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={10} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={10} tickLine={false} />
                <Tooltip 
                  cursor={{ stroke: '#3f3f46', strokeWidth: 1 }}
                  contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', color: '#fff', fontSize: '11px' }} 
                />
                <Line type="monotone" dataKey="volume" stroke="#6366f1" strokeWidth={2.5} activeDot={{ r: 6 }} animationDuration={300} />
              </LineChart>
            ) : (
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={10} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={10} tickLine={false} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                  contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', color: '#fff', fontSize: '11px' }} 
                />
                <Bar dataKey="volume" fill="#6366f1" radius={[4, 4, 0, 0]} animationDuration={300} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const COLORS_PALETTE = ['#6366f1', '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'];

export interface ReportEmbedWidget {
  id: string;
  type: 'bar' | 'line' | 'area' | 'pie' | 'kpi' | 'table';
  title: string;
  w: number;
  properties: {
    xAxisKey: string;
    yAxisKey: string;
    aggregate: 'count' | 'sum' | 'avg' | 'min' | 'max';
    color?: string;
  };
}

export const ReportWidgetEmbed: React.FC<{ widget: any, tenant: any, session: any }> = ({ widget, tenant, session }) => {
  const { modules, members: contextMembers, teams: contextTeams } = usePlatform();
  const reportId = widget.properties?.reportId;
  const reportCacheKey = `report_${tenant?.id || 'default'}_${reportId || 'none'}`;
  const sourcesCacheKey = `sources_recs_${tenant?.id || 'default'}`;

  const [report, setReport] = useState<any>(() => builderCache.get(reportCacheKey) || null);
  const [loading, setLoading] = useState(() => !builderCache.has(reportCacheKey));
  const [sourcesLoading, setSourcesLoading] = useState(() => !builderCache.has(sourcesCacheKey));
  
  // Database datasets cache
  const [records, setRecords] = useState<any[]>(() => builderCache.get(sourcesCacheKey) || []);
  const [members, setMembers] = useState<any[]>(contextMembers || []);
  const [teams, setTeams] = useState<any[]>(contextTeams || []);
  const [automations, setAutomations] = useState<any[]>(() => builderCache.get(`automations_${tenant?.id || 'default'}`) || []);
  const [catalogItems, setCatalogItems] = useState<any[]>(() => builderCache.get(`pricing_catalog_${tenant?.id || 'default'}`) || []);

  // Filtering states
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});

  // Sync members & teams from platform context
  useEffect(() => {
    if (contextMembers?.length) setMembers(contextMembers);
  }, [contextMembers]);

  useEffect(() => {
    if (contextTeams?.length) setTeams(contextTeams);
  }, [contextTeams]);

  // Fetch report configuration and sources concurrently
  useEffect(() => {
    if (!tenant?.id || !reportId) {
      setLoading(false);
      setSourcesLoading(false);
      return;
    }
    let isSubscribed = true;
    const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
    const headers = { 'Authorization': `Bearer ${token}`, 'x-tenant-id': tenant.id };

    if (!builderCache.has(reportCacheKey)) {
      setLoading(true);
      setSourcesLoading(true);
    }

    const loadAll = async () => {
      try {
        const [reportRes, recsRes, autosRes, catalogRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/reports/${reportId}`, { headers }).then((r: Response): Promise<any> | null => r.ok ? r.json() : null).catch((): null => null),
          fetch(`${DATA_API_URL}/records`, { headers }).then(r => r.ok ? r.json() : ({ records: [] as any[] })).catch((): { records: any[] } => ({ records: [] })),
          fetch(`${API_BASE_URL}/api/automations`, { headers }).then(r => r.ok ? r.json() : ([] as any[])).catch((): any[] => []),
          fetch(`${API_BASE_URL}/api/pricing-catalog`, { headers }).then(r => r.ok ? r.json() : ([] as any[])).catch((): any[] => [])
        ]);

        if (isSubscribed) {
          if (reportRes) {
            setReport(reportRes);
            builderCache.set(reportCacheKey, reportRes);
          }
          if (recsRes?.records) {
            setRecords(recsRes.records);
            builderCache.set(sourcesCacheKey, recsRes.records);
          }
          if (autosRes) {
            setAutomations(autosRes);
            builderCache.set(`automations_${tenant?.id || 'default'}`, autosRes);
          }
          if (catalogRes) {
            setCatalogItems(catalogRes);
            builderCache.set(`pricing_catalog_${tenant?.id || 'default'}`, catalogRes);
          }
        }
      } catch (err) {
        console.error('Failed to load report and sources', err);
      } finally {
        if (isSubscribed) {
          setLoading(false);
          setSourcesLoading(false);
        }
      }
    };

    loadAll();
    return () => {
      isSubscribed = false;
    };
  }, [reportId, tenant?.id, session?.access_token, reportCacheKey, sourcesCacheKey]);

  // Formula evaluation engine
  const evaluateFormulaOnRow = (formula: string, row: any): any => {
    try {
      const expression = formula.replace(/\{([\w\.\:-]+)\}/g, (_, fieldId) => {
        const val = row[fieldId];
        if (val === undefined || val === null) return '""';
        if (typeof val === 'number' || typeof val === 'boolean') return String(val);
        return `"${String(val).replace(/"/g, '\\"')}"`;
      });

      const formulaContext = createFormulaContext();
      const func = new Function(...Object.keys(formulaContext), `return ${expression}`);
      const result = func(...Object.values(formulaContext));
      
      if (typeof result === 'number') {
        return Number.isInteger(result) ? result : Number(result.toFixed(2));
      }
      return result ?? '';
    } catch (err) {
      return '#ERROR!';
    }
  };

  // 3. Compile full relational dataset
  const getRawDataset = (tables: string[]): any[] => {
    if (!tables || tables.length === 0) return [];
    const t = tables[0];
    
    const rawData = (() => {
      if (t === 'records') return records;
      if (t.startsWith('module:')) {
        const moduleId = t.split(':')[1];
        return records.filter(r => r.moduleId === moduleId).map(r => {
          return {
            id: r.id,
            status: r.status,
            created_at: r.createdAt || r.created_at,
            ...(r.data || {})
          };
        });
      }
      if (t === 'tenant_members') return members;
      if (t === 'teams') return teams;
      if (t === 'automations') return automations;
      if (t === 'catalog_items') return catalogItems;
      
      if (report?.config?.dataSource?.type === 'external') {
        return [
          { id: '1', status: 'Prospecting', source: 'Webinar', value: 12000, date: 'Jul 1' },
          { id: '2', status: 'Qualification', source: 'Cold Outbound', value: 18000, date: 'Jul 3' },
          { id: '3', status: 'Closed Won', source: 'Webinar', value: 45000, date: 'Jul 5' },
          { id: '4', status: 'Negotiation', source: 'Partner Referral', value: 25000, date: 'Jul 8' },
          { id: '5', status: 'Closed Won', source: 'Google Ads', value: 30000, date: 'Jul 10' }
        ];
      }
      return [];
    })();

    const relationships = report?.config?.dataSource?.relationships || [];
    if (relationships.length === 0 || rawData.length === 0) {
      return rawData;
    }

    const getJoinDataset = (joinTable: string): any[] => {
      if (joinTable === 'records') return records;
      if (joinTable.startsWith('module:')) {
        const moduleId = joinTable.split(':')[1];
        return records.filter(r => r.moduleId === moduleId).map(r => {
          return {
            id: r.id,
            status: r.status,
            created_at: r.createdAt || r.created_at,
            ...(r.data || {})
          };
        });
      }
      if (joinTable === 'tenant_members') return members;
      if (joinTable === 'teams') return teams;
      if (joinTable === 'automations') return automations;
      if (joinTable === 'catalog_items') return catalogItems;
      return [];
    };

    let joinedData = [...rawData];

    relationships.forEach((rel: any) => {
      const joinDataset = getJoinDataset(rel.joinTable);
      let tableKey = rel.joinTable;
      if (tableKey.startsWith('module:')) {
        const moduleId = tableKey.split(':')[1];
        const m = modules.find((mod: any) => mod.id === moduleId);
        tableKey = m ? m.name.toLowerCase().replace(/\s+/g, '_') : moduleId;
      }

      joinedData = joinedData.map(primaryRow => {
        const primaryVal = primaryRow[rel.primaryKey];
        const matchingRecord = joinDataset.find(joinRow => {
          const joinVal = joinRow[rel.foreignKey];
          if (primaryVal === undefined || primaryVal === null || joinVal === undefined || joinVal === null) return false;
          return String(primaryVal).trim() === String(joinVal).trim();
        });

        const mergedFields: Record<string, any> = {};
        if (matchingRecord) {
          Object.entries(matchingRecord).forEach(([k, v]) => {
            mergedFields[`${tableKey}.${k}`] = v;
          });
        }
        return {
          ...primaryRow,
          ...mergedFields,
          __hadMatch: !!matchingRecord
        };
      });

      if (rel.type === 'inner') {
        joinedData = joinedData.filter(row => (row as any).__hadMatch);
      }
    });

    // Evaluate calculated fields
    const calculatedFields = report?.config?.calculatedFields || [];
    if (calculatedFields.length > 0) {
      joinedData = joinedData.map(row => {
        const evaluatedRow = { ...row };
        calculatedFields.forEach((cf: any) => {
          evaluatedRow[cf.name] = evaluateFormulaOnRow(cf.formula, row);
        });
        return evaluatedRow;
      });
    }

    return joinedData;
  };

  const getUniqueValuesForField = (field: string): any[] => {
    if (!report) return [];
    const rawData = getRawDataset(report.config.dataSource.tables);
    const values = rawData.map(row => row[field]).filter(val => val !== undefined && val !== null && val !== '');
    return Array.from(new Set(values));
  };

  // Compile visual metric aggregates (including filters)
  const getAggregatedData = (widget: any): any[] => {
    const rawData = getRawDataset(report?.config?.dataSource?.tables || []);
    if (!rawData || rawData.length === 0) return [];

    // Apply active global filters
    const filteredData = rawData.filter(row => {
      return Object.entries(activeFilters).every(([field, selectedValue]) => {
        if (selectedValue === undefined || selectedValue === null || selectedValue === '') return true;
        return String(row[field]) === String(selectedValue);
      });
    });

    const xAxisKey = widget.properties.xAxisKey || 'id';
    const { yAxisKey, aggregate } = widget.properties;

    const groupMap: Record<string, any[]> = {};
    filteredData.forEach(item => {
      let keyVal = item[xAxisKey];
      if (keyVal === undefined || keyVal === null) keyVal = 'Unspecified';
      if (typeof keyVal === 'boolean') keyVal = keyVal ? 'True' : 'False';
      
      if (!groupMap[keyVal]) groupMap[keyVal] = [];
      groupMap[keyVal].push(item);
    });

    return Object.entries(groupMap).map(([key, items]) => {
      let metricValue = 0;
      if (aggregate === 'count') {
        metricValue = items.length;
      } else {
        const numericValues = items
          .map(item => {
            const val = parseFloat(item[yAxisKey]);
            return isNaN(val) ? 0 : val;
          });

        if (aggregate === 'sum') {
          metricValue = numericValues.reduce((acc, v) => acc + v, 0);
        } else if (aggregate === 'avg') {
          metricValue = numericValues.length > 0 
            ? numericValues.reduce((acc, v) => acc + v, 0) / numericValues.length 
            : 0;
        } else if (aggregate === 'min') {
          metricValue = numericValues.length > 0 ? Math.min(...numericValues) : 0;
        } else if (aggregate === 'max') {
          metricValue = numericValues.length > 0 ? Math.max(...numericValues) : 0;
        }
      }

      return { name: key, value: metricValue };
    });
  };

  const handleChartElementClick = (field: string, value: any) => {
    setActiveFilters(prev => {
      if (prev[field] === value) {
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return { ...prev, [field]: value };
    });
  };

  if (!reportId) {
    return (
      <div className="p-8 border border-dashed border-zinc-250 dark:border-zinc-800 rounded-3xl text-center space-y-2 bg-white/20 dark:bg-white/[0.005]">
        <Icons.TrendingUp size={24} className="text-zinc-400 mx-auto" />
        <p className="text-xs font-bold text-zinc-650 dark:text-zinc-300">BI Report Widget</p>
        <p className="text-[10px] text-zinc-550">No report configured or target report was deleted.</p>
      </div>
    );
  }

  if (loading && !report) {
    return null;
  }

  if (!report) {
    return (
      <div className="p-8 border border-dashed border-zinc-250 dark:border-zinc-800 rounded-3xl text-center space-y-2 bg-white/20 dark:bg-white/[0.005]">
        <Icons.TrendingUp size={24} className="text-zinc-400 mx-auto" />
        <p className="text-xs font-bold text-zinc-650 dark:text-zinc-300">BI Report Widget</p>
        <p className="text-[10px] text-zinc-550">Target report was not found or deleted.</p>
      </div>
    );
  }

  const widgetsList = report.config?.widgets || [];
  const activeSlicers = report.config?.slicers || [];

  return (
    <div className="col-span-12 space-y-6">
      <div className="border-b border-zinc-200/50 dark:border-zinc-800/50 pb-2">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider">{report.name}</h2>
        {report.description && <p className="text-[10px] text-zinc-550 dark:text-zinc-500 mt-0.5">{report.description}</p>}
      </div>

      {/* Global Slicers Toolbar inside Embed */}
      {activeSlicers.length > 0 && (
        <div className="p-4 bg-white/50 dark:bg-zinc-955/20 border border-zinc-200/30 dark:border-white/5 rounded-3xl flex flex-wrap gap-4 items-center justify-between shadow-sm">
          <div className="flex flex-wrap gap-4 items-center">
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Filters:</span>
            {activeSlicers.map((field: string) => {
              const uniqueValues = getUniqueValuesForField(field);
              const activeVal = activeFilters[field];

              return (
                <div key={field} className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-zinc-550 dark:text-zinc-450 capitalize">
                    {field.split('.').pop()?.replace('_', ' ')}:
                  </span>
                  <select
                    value={activeVal || ''}
                    onChange={(e) => setActiveFilters(prev => {
                      const next = { ...prev };
                      if (!e.target.value) {
                        delete next[field];
                      } else {
                        next[field] = e.target.value;
                      }
                      return next;
                    })}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1 text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:ring-1 focus:ring-indigo-500/30"
                  >
                    <option value="">All</option>
                    {uniqueValues.map(val => (
                      <option key={val} value={val}>{String(val)}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          {Object.keys(activeFilters).length > 0 && (
            <button
              onClick={() => setActiveFilters({})}
              className="text-[10px] text-red-550 hover:text-red-450 dark:text-red-400 dark:hover:text-red-300 font-bold px-3 py-1 bg-red-500/5 hover:bg-red-500/10 border border-red-500/10 rounded-xl cursor-pointer transition-colors"
            >
              Clear Filters
            </button>
          )}
        </div>
      )}

      {widgetsList.length === 0 ? (
        <p className="text-xs text-zinc-500 italic py-6 text-center">This published report has no configured visuals.</p>
      ) : (
        <div className="grid grid-cols-12 gap-6">
          {widgetsList.map((w: any) => {
            const widthClass = w.w === 4 ? 'col-span-12 md:col-span-4' :
                               w.w === 6 ? 'col-span-12 md:col-span-6' :
                               w.w === 8 ? 'col-span-12 md:col-span-8' :
                               'col-span-12';
            const aggData = getAggregatedData(w);

            return (
              <div 
                key={w.id} 
                className={cn(
                  "p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 h-80 flex flex-col justify-between bg-white dark:bg-zinc-900 shadow-2xs", 
                  widthClass
                )}
              >
                <div className="border-b border-zinc-200 dark:border-zinc-800 pb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{w.title}</span>
                </div>

                <div className="flex-1 w-full flex items-center justify-center min-h-0 pt-4 text-xs">
                  {w.type === 'global_metric' ? (
                    <div className="w-full h-full">
                      <GlobalMetricEmbed
                        config={w.properties?.metricConfig || { kpiId: '', variant: 'compact' }}
                      />
                    </div>
                  ) : sourcesLoading ? null : aggData.length === 0 ? (
                    <span className="text-[10px] text-zinc-400 italic">No dataset rows found.</span>
                  ) : w.type === 'kpi' ? (
                    <div className="text-center">
                      <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Total Count</p>
                      <p className="text-4xl font-black text-zinc-950 dark:text-white mt-1">
                        {aggData.reduce((acc, d) => acc + d.value, 0).toLocaleString()}
                      </p>
                    </div>
                  ) : w.type === 'table' ? (
                    <div className="w-full h-full overflow-y-auto text-[10px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-400 uppercase font-bold">
                            <th className="py-1 pl-1">Dimension</th>
                            <th className="py-1 text-right pr-1">Aggregated Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {aggData.map(d => (
                            <tr key={d.name} className="border-b border-zinc-100 dark:border-zinc-800/60 text-zinc-700 dark:text-zinc-300">
                              <td className="py-2 pl-1 font-medium">{d.name}</td>
                              <td className="py-2 text-right pr-1 font-mono">{d.value.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="w-full h-full min-h-[160px] min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={160} initialDimension={{ width: 100, height: 160 }}>
                        {w.type === 'bar' ? (
                          <BarChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(w.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                            <XAxis dataKey="name" stroke="#71717a" fontSize={9} tickLine={false} />
                            <YAxis stroke="#71717a" fontSize={9} tickLine={false} />
                            <Tooltip 
                              cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                              contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', color: '#fff', fontSize: '10px' }} 
                            />
                            {(w.properties?.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Bar dataKey="value" fill={w.properties.color || '#6366f1'} radius={[4, 4, 0, 0]} animationDuration={300} />
                          </BarChart>
                        ) : w.type === 'line' ? (
                          <LineChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(w.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                            <XAxis dataKey="name" stroke="#71717a" fontSize={9} tickLine={false} />
                            <YAxis stroke="#71717a" fontSize={9} tickLine={false} />
                            <Tooltip 
                              cursor={{ stroke: '#3f3f46', strokeWidth: 1 }}
                              contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', color: '#fff', fontSize: '10px' }} 
                            />
                            {(w.properties?.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Line type="monotone" dataKey="value" stroke={w.properties.color || '#6366f1'} strokeWidth={2} animationDuration={300} />
                          </LineChart>
                        ) : w.type === 'area' ? (
                          <AreaChart 
                            data={aggData}
                            className="cursor-pointer"
                            onClick={(state) => {
                              if (state && state.activeLabel) {
                                handleChartElementClick(w.properties.xAxisKey, state.activeLabel);
                              }
                            }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                            <XAxis dataKey="name" stroke="#71717a" fontSize={9} tickLine={false} />
                            <YAxis stroke="#71717a" fontSize={9} tickLine={false} />
                            <Tooltip 
                              cursor={{ stroke: '#3f3f46', strokeWidth: 1 }}
                              contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', color: '#fff', fontSize: '10px' }} 
                            />
                            {(w.properties?.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                            <Area type="monotone" dataKey="value" fill={w.properties.color || '#6366f1'} stroke={w.properties.color || '#6366f1'} fillOpacity={0.15} animationDuration={300} />
                          </AreaChart>
                        ) : (
                          <PieChart>
                            <Pie
                              data={aggData}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={65}
                              paddingAngle={3}
                              dataKey="value"
                              className="cursor-pointer"
                              onClick={(data) => {
                                if (data && data.name) {
                                  handleChartElementClick(w.properties.xAxisKey, data.name);
                                }
                              }}
                              animationDuration={300}
                            >
                              {aggData.map((_, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS_PALETTE[index % COLORS_PALETTE.length]} />
                              ))}
                            </Pie>
                            <Tooltip contentStyle={{ background: '#18181b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }} />
                            {(w.properties?.showLegend ?? false) && <Legend wrapperStyle={{ fontSize: '9px' }} />}
                          </PieChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

