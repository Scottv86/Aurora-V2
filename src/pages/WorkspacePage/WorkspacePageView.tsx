import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Layout, SlidersHorizontal, Search, Calendar, X, ShieldAlert } from 'lucide-react';
import ReactGridLayout from 'react-grid-layout';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/UI/Primitives';
import { PageWrapper } from '../../components/Common/PageWrapper';
import { Breadcrumbs } from '../../components/Navigation/Breadcrumbs';
import { fetchModule } from '../../services/dataService';
import { slugify } from '../../lib/utils';
import { builderCache } from '../../utils/builderCache';
import { isUserAuthorizedForModule } from '../../utils/fieldSecurity';
import {
  WorkspaceWidgetRenderer,
  ReportWidgetEmbed,
} from '../../components/Pages/WorkspaceWidgetRenderer';
import {
  getWidgetDefaultDimensions,
  normalizeWidgetLayout,
  isWidgetVisibleToUser,
  PageGlobalFilterState,
} from '../../components/Pages/widgetCatalog';

export { ReportWidgetEmbed, getWidgetDefaultDimensions };

export const VisualSkeleton: React.FC<{ type: string }> = () => {
  return <div className="w-full h-full flex items-center justify-center" />;
};

const useContainerWidth = () => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() =>
    typeof window !== 'undefined' ? Math.max(window.innerWidth - 320, 800) : 1280
  );
  const [mounted] = useState(true);

  useEffect(() => {
    const updateWidth = () => {
      const node = containerRef.current;
      if (node && node.clientWidth > 0) {
        setWidth(node.clientWidth);
      }
    };
    updateWidth();

    const node = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && node) {
      observer = new ResizeObserver(updateWidth);
      observer.observe(node);
    }
    window.addEventListener('resize', updateWidth);
    return () => {
      window.removeEventListener('resize', updateWidth);
      observer?.disconnect();
    };
  }, []);

  return { width, containerRef, mounted };
};

export const WorkspacePageView = () => {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    tenant,
    modules,
    setBreadcrumbOverride,
    isLoading: platformLoading,
    user: platformUser,
    isDeveloper,
  } = usePlatform();
  const { session, isSuperAdmin } = useAuth();

  const isTenantAdmin =
    isDeveloper ||
    isSuperAdmin ||
    platformUser?.role === 'TENANT_ADMIN' ||
    platformUser?.role?.toLowerCase() === 'tenant admin' ||
    platformUser?.role?.toLowerCase() === 'admin' ||
    platformUser?.isSuperAdmin === true ||
    platformUser?.licenceType === 'Developer';

  const pageCacheKey = `workspace_page_${tenant?.id || 't1'}_${pageId}`;
  const [freshPageData, setFreshPageData] = useState<any>(null);
  const [globalFilters, setGlobalFilters] = useState<PageGlobalFilterState>({
    search: '',
    dateRange: 'all',
    status: 'all',
  });

  const matchedPage = useMemo(() => {
    if (!pageId) return null;
    return (
      modules.find(
        (m: any) =>
          m.type === 'PAGE' &&
          (slugify(m.name) === pageId ||
            m.name?.toLowerCase() === pageId.toLowerCase() ||
            m.id === pageId)
      ) || null
    );
  }, [pageId, modules]);

  const activePage = useMemo(() => {
    if (
      freshPageData &&
      (freshPageData.id === pageId ||
        slugify(freshPageData.name || '') === pageId ||
        freshPageData.name?.toLowerCase() === pageId?.toLowerCase() ||
        freshPageData.id === matchedPage?.id)
    ) {
      return freshPageData;
    }
    const cached = pageId ? builderCache.get<any>(pageCacheKey) : null;
    if (cached) return cached;
    return matchedPage;
  }, [freshPageData, pageCacheKey, matchedPage, pageId]);

  useEffect(() => {
    const title = activePage?.name || matchedPage?.name;
    if (pageId && title) {
      setBreadcrumbOverride(pageId, title);
    }
  }, [pageId, activePage?.name, matchedPage?.name, setBreadcrumbOverride]);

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

  const isAuthorizedForPage = useMemo(() => {
    if (!activePage) return true;
    if (isTenantAdmin) return true;
    return isUserAuthorizedForModule(platformUser, activePage);
  }, [activePage, isTenantAdmin, platformUser]);

  const widgets = useMemo(() => {
    const rawWidgets =
      activePage?.config?.widgets ||
      activePage?.config?.config?.widgets ||
      activePage?.widgets ||
      [];

    return rawWidgets
      .map((w: any, index: number) => normalizeWidgetLayout(w, index))
      .filter((w: any) => isWidgetVisibleToUser(w, platformUser, isTenantAdmin));
  }, [activePage, platformUser, isTenantAdmin]);

  const enabledGlobalFilters: string[] = useMemo(() => {
    const gf = activePage?.config?.globalFilters || activePage?.globalFilters;
    return Array.isArray(gf) ? gf : [];
  }, [activePage]);

  const hasActiveFilter =
    Boolean(globalFilters.search.trim()) ||
    globalFilters.dateRange !== 'all' ||
    globalFilters.status !== 'all';

  const { width, containerRef, mounted } = useContainerWidth();

  const layout = useMemo(
    () =>
      widgets.map((w: any) => ({
        i: w.id,
        x: w.x,
        y: w.y,
        w: w.w,
        h: w.h,
      })),
    [widgets]
  );

  if (!activePage) {
    if (platformLoading) return null;
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4 text-center px-6">
        <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
          <Layout size={24} />
        </div>
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Page not found</h2>
          <p className="text-xs text-zinc-500 max-w-sm mt-1">
            This page does not exist or may have been moved to the Recycling Bin.
          </p>
        </div>
        <Button onClick={() => navigate('/workspace')} variant="secondary" size="sm">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  if (!isAuthorizedForPage) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4 text-center px-6">
        <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <ShieldAlert size={24} />
        </div>
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Access restricted</h2>
          <p className="text-xs text-zinc-500 max-w-sm mt-1">
            You don&apos;t have permission to view this workspace page. Contact your administrator if you need access.
          </p>
        </div>
        <Button onClick={() => navigate('/workspace')} variant="secondary" size="sm">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <PageWrapper className="flex flex-col w-full flex-1 min-h-0 h-full bg-zinc-50/50 dark:bg-zinc-950/50 overflow-hidden relative">
      {/* Tier 1: Consistent Breadcrumbs & Context Action Bar */}
      <div className="sticky top-0 z-30 h-11 border-b border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between px-6 shrink-0">
        <Breadcrumbs />

        {isTenantAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const currentPath = location.pathname + location.search;
                const targetId = activePage?.id || matchedPage?.id || pageId;
                const targetUrl = `/workspace/settings/builder/page/${targetId}`;
                navigate(`${targetUrl}?returnUrl=${encodeURIComponent(currentPath)}`, {
                  state: { returnUrl: currentPath },
                });
              }}
              className="inline-flex items-center gap-1.5 h-7.5 px-2.5 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer select-none"
              title="Edit this page in Page Studio"
            >
              <SlidersHorizontal size={13} />
              <span>Edit Page</span>
            </button>
          </div>
        )}
      </div>

      {/* Optional Page-Level Global Filter Bar */}
      {enabledGlobalFilters.length > 0 && (
        <div className="px-6 py-2.5 bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center gap-2.5 shrink-0">
          {enabledGlobalFilters.includes('search') && (
            <div className="relative w-56">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={globalFilters.search}
                onChange={(e) => setGlobalFilters((prev) => ({ ...prev, search: e.target.value }))}
                placeholder="Filter widgets..."
                className="w-full h-8 pl-8 pr-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {enabledGlobalFilters.includes('dateRange') && (
            <div className="inline-flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 h-8">
              <Calendar size={13} className="text-zinc-400" />
              <select
                value={globalFilters.dateRange}
                onChange={(e) =>
                  setGlobalFilters((prev) => ({
                    ...prev,
                    dateRange: e.target.value as PageGlobalFilterState['dateRange'],
                  }))
                }
                className="bg-transparent text-xs text-zinc-700 dark:text-zinc-200 outline-none cursor-pointer"
              >
                <option value="all">All dates</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="90d">Last 90 days</option>
              </select>
            </div>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => setGlobalFilters({ search: '', dateRange: 'all', status: 'all' })}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white px-2 py-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X size={12} />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      )}

      {/* Widgets Grid / Viewport */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar relative z-10"
      >
        {widgets.length === 0 ? (
          <div className="p-6 max-w-2xl mx-auto mt-8">
            <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                <Layout size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  This page has no widgets yet
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  {isTenantAdmin
                    ? 'Click "Edit Page" in the top right to start adding widgets.'
                    : 'Your administrator has not added content to this page yet.'}
                </p>
              </div>
            </div>
          </div>
        ) : widgets.length === 1 ? (
          <div className="w-full h-full p-6 flex-1 min-h-0 flex flex-col">
            <WorkspaceWidgetRenderer
              widget={widgets[0]}
              tenant={tenant}
              session={session}
              activePage={activePage}
              globalFilters={globalFilters}
            />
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
                margin: [20, 20],
                containerPadding: [24, 24],
              }}
              dragConfig={{ enabled: false }}
              resizeConfig={{ enabled: false }}
            >
              {widgets.map((widget: any) => (
                <div key={widget.id} className="w-full h-full [&>div]:h-full">
                  <WorkspaceWidgetRenderer
                    widget={widget}
                    tenant={tenant}
                    session={session}
                    activePage={activePage}
                    globalFilters={globalFilters}
                  />
                </div>
              ))}
            </ReactGridLayout>
          )
        )}
      </div>
    </PageWrapper>
  );
};
