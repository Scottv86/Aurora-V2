import * as Icons from 'lucide-react';

export type WidgetCategoryId = 'metrics' | 'modules' | 'work' | 'content' | 'integrations';

export interface WidgetVisibilityConfig {
  mode: 'all' | 'restricted';
  allowedRoles?: string[];
  allowedTeams?: string[];
}

export interface PageWidget {
  id: string;
  type: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  properties?: Record<string, any>;
}

export interface PageGlobalFilterState {
  search: string;
  dateRange: 'all' | '7d' | '30d' | '90d';
  status: string;
}

export interface WidgetCatalogItem {
  type: string;
  label: string;
  shortLabel: string;
  description: string;
  category: WidgetCategoryId;
  icon: any;
  defaultTitle: string;
  defaultDims: { w: number; h: number; minW: number; minH: number };
  defaultProperties: Record<string, any>;
}

export const WIDGET_CATEGORIES: { id: WidgetCategoryId; label: string }[] = [
  { id: 'metrics', label: 'Metrics & Analytics' },
  { id: 'modules', label: 'Modules & Forms' },
  { id: 'work', label: 'Work, Queues & Search' },
  { id: 'content', label: 'Content & Layout' },
  { id: 'integrations', label: 'People & Connectors' },
];

export const WIDGET_CATALOG: WidgetCatalogItem[] = [
  // Metrics & Analytics
  {
    type: 'global-metric',
    label: 'Metric Card',
    shortLabel: 'Metric',
    description: 'Embed a governed KPI card from Metrics Studio.',
    category: 'metrics',
    icon: Icons.Target,
    defaultTitle: 'Key Metric',
    defaultDims: { w: 3, h: 3, minW: 2, minH: 2 },
    defaultProperties: {
      metricConfig: { kpiId: '', variant: 'standard', showSparkline: true, showTargetBar: true, showTrend: true },
    },
  },
  {
    type: 'global-metric-strip',
    label: 'Metric Strip',
    shortLabel: 'Metric Strip',
    description: 'Display a clean row or grid of governed Metrics.',
    category: 'metrics',
    icon: Icons.Activity,
    defaultTitle: 'Key Metrics',
    defaultDims: { w: 12, h: 3, minW: 4, minH: 2 },
    defaultProperties: { layoutMode: 'grid', metrics: [] },
  },
  {
    type: 'stats-grid',
    label: 'Workspace Summary',
    shortLabel: 'Summary',
    description: 'Show key workspace record, automation, and health totals.',
    category: 'metrics',
    icon: Icons.BarChart2,
    defaultTitle: 'Workspace Summary',
    defaultDims: { w: 12, h: 2, minW: 6, minH: 2 },
    defaultProperties: {},
  },
  {
    type: 'chart',
    label: 'Chart',
    shortLabel: 'Chart',
    description: 'Visualize record trends or breakdowns by field.',
    category: 'metrics',
    icon: Icons.BarChart,
    defaultTitle: 'Record Trends',
    defaultDims: { w: 6, h: 5, minW: 4, minH: 3 },
    defaultProperties: { moduleId: '', chartType: 'bar', groupBy: 'createdAt' },
  },
  {
    type: 'report',
    label: 'Report Dashboard',
    shortLabel: 'Report',
    description: 'Embed a published report with interactive filters.',
    category: 'metrics',
    icon: Icons.PieChart,
    defaultTitle: 'Report',
    defaultDims: { w: 12, h: 8, minW: 6, minH: 4 },
    defaultProperties: { reportId: '' },
  },

  // Modules & Forms
  {
    type: 'accessible-modules',
    label: 'Module Directory',
    shortLabel: 'Modules',
    description: 'Launchpad of modules the current user can access.',
    category: 'modules',
    icon: Icons.Boxes,
    defaultTitle: 'Modules',
    defaultDims: { w: 12, h: 6, minW: 6, minH: 3 },
    defaultProperties: {
      displayStyle: 'cards',
      columns: 3,
      showDescription: true,
      showCategory: true,
      showSearch: true,
      scope: 'all',
      selectedModuleIds: [],
      subtitle: 'Quickly open modules available to you',
      emptyMessage: 'No modules available for your role.',
    },
  },
  {
    type: 'module-table',
    label: 'Module Records Table',
    shortLabel: 'Table',
    description: 'Display searchable records from any Module.',
    category: 'modules',
    icon: Icons.Table2,
    defaultTitle: 'Recent Records',
    defaultDims: { w: 6, h: 6, minW: 4, minH: 3 },
    defaultProperties: { moduleId: '', pageSize: 8, visibleColumns: [] },
  },
  {
    type: 'module-creator',
    label: 'Module Submission Form',
    shortLabel: 'Module Form',
    description: 'Let users submit a new record directly into a Module.',
    category: 'modules',
    icon: Icons.FilePlus2,
    defaultTitle: 'New Submission',
    defaultDims: { w: 6, h: 6, minW: 4, minH: 3 },
    defaultProperties: { moduleId: '' },
  },
  {
    type: 'standalone-form',
    label: 'Form',
    shortLabel: 'Form',
    description: 'Embed a reusable Form from Form Studio.',
    category: 'modules',
    icon: Icons.FileText,
    defaultTitle: 'Form',
    defaultDims: { w: 6, h: 6, minW: 4, minH: 4 },
    defaultProperties: { subtitle: 'Complete the details below.' },
  },

  // Work, Queues & Search
  {
    type: 'work-queue',
    label: 'My Work Inbox',
    shortLabel: 'My Work',
    description: 'Personal actionable queue for assigned items.',
    category: 'work',
    icon: Icons.ClipboardList,
    defaultTitle: 'My Work',
    defaultDims: { w: 12, h: 6, minW: 6, minH: 4 },
    defaultProperties: {
      viewMode: 'split',
      defaultFilter: 'mine',
      showKpiRibbon: true,
      density: 'comfortable',
      pageSize: 25,
      moduleId: 'all',
    },
  },
  {
    type: 'queue',
    label: 'Work Queue',
    shortLabel: 'Queue',
    description: 'Embed a shared or unified Queue from Queue Studio.',
    category: 'work',
    icon: Icons.ListOrdered,
    defaultTitle: 'Work Queue',
    defaultDims: { w: 12, h: 6, minW: 6, minH: 4 },
    defaultProperties: {
      viewMode: 'split',
      defaultFilter: 'mine',
      showKpiRibbon: true,
      pageSize: 15,
    },
  },
  {
    type: 'search-widget',
    label: 'Saved Search',
    shortLabel: 'Search',
    description: 'Embed a cross-module Saved Search with filters and export.',
    category: 'work',
    icon: Icons.Search,
    defaultTitle: 'Saved Search',
    defaultDims: { w: 12, h: 7, minW: 6, minH: 4 },
    defaultProperties: {
      searchId: '',
      displayMode: 'full',
      layout: 'table',
      showKpis: true,
      allowExport: true,
    },
  },
  {
    type: 'active-workflows',
    label: 'Active Workflows',
    shortLabel: 'Workflows',
    description: 'Monitor live Workflows configured in your workspace.',
    category: 'work',
    icon: Icons.Workflow,
    defaultTitle: 'Active Workflows',
    defaultDims: { w: 6, h: 5, minW: 4, minH: 3 },
    defaultProperties: {},
  },

  // Content & Layout
  {
    type: 'quick-actions',
    label: 'Quick Actions',
    shortLabel: 'Actions',
    description: 'Action buttons that open Modules, links, or trigger Automations.',
    category: 'content',
    icon: Icons.Zap,
    defaultTitle: 'Quick Actions',
    defaultDims: { w: 12, h: 2, minW: 4, minH: 2 },
    defaultProperties: {
      actions: [
        { id: 'act-1', label: 'Open Dashboard', icon: 'LayoutDashboard', actionType: 'route', target: '/workspace', tone: 'primary' },
      ],
    },
  },
  {
    type: 'hero',
    label: 'Welcome Banner',
    shortLabel: 'Banner',
    description: 'Clean header banner with title, subtitle, and optional action button.',
    category: 'content',
    icon: Icons.Sparkles,
    defaultTitle: 'Welcome to your workspace',
    defaultDims: { w: 12, h: 3, minW: 6, minH: 2 },
    defaultProperties: {
      subtitle: 'Track key priorities, review updates, and launch your most-used tools.',
      buttonLabel: '',
      buttonTarget: '',
      tone: 'indigo',
    },
  },
  {
    type: 'rich-text',
    label: 'Noticeboard',
    shortLabel: 'Noticeboard',
    description: 'Share formatted announcements, guides, or team updates.',
    category: 'content',
    icon: Icons.AlignLeft,
    defaultTitle: 'Noticeboard',
    defaultDims: { w: 12, h: 4, minW: 4, minH: 2 },
    defaultProperties: { content: '<p>Share important team updates or workspace guidance here.</p>' },
  },
  {
    type: 'faq',
    label: 'FAQ Accordion',
    shortLabel: 'FAQ',
    description: 'Collapsible questions and answers for self-service help.',
    category: 'content',
    icon: Icons.HelpCircle,
    defaultTitle: 'Frequently Asked Questions',
    defaultDims: { w: 6, h: 5, minW: 4, minH: 3 },
    defaultProperties: {
      items: [
        { id: 'faq-1', question: 'How do I submit a new request?', answer: 'Use the form or Quick Actions button on this page to submit a new item.' },
        { id: 'faq-2', question: 'Who can I contact for help?', answer: 'Reach out to your workspace administrator or check the People & Organisations directory.' },
      ],
    },
  },
  {
    type: 'tabs-container',
    label: 'Tabbed Section',
    shortLabel: 'Tabs',
    description: 'Organize rich notes, links, and reference info into clean tabs.',
    category: 'content',
    icon: Icons.FolderKanban,
    defaultTitle: 'Workspace Guide',
    defaultDims: { w: 12, h: 5, minW: 4, minH: 3 },
    defaultProperties: {
      tabs: [
        { id: 'tab-1', label: 'Overview', content: '<p>Add an overview of team processes or goals here.</p>' },
        { id: 'tab-2', label: 'Resources', content: '<p>List helpful links, policies, or templates here.</p>' },
      ],
    },
  },

  // People & Connectors
  {
    type: 'people-directory',
    label: 'People & Teams',
    shortLabel: 'People',
    description: 'Searchable directory of People & Organisations and workspace teams.',
    category: 'integrations',
    icon: Icons.Users,
    defaultTitle: 'People & Teams',
    defaultDims: { w: 6, h: 5, minW: 4, minH: 3 },
    defaultProperties: { mode: 'members', showSearch: true, teamFilter: '' },
  },
  {
    type: 'connector-data',
    label: 'Query & Connector Data',
    shortLabel: 'Query Data',
    description: 'Display live rows from a Saved Query or connected data source.',
    category: 'integrations',
    icon: Icons.Plug,
    defaultTitle: 'Live Data Feed',
    defaultDims: { w: 6, h: 5, minW: 4, minH: 3 },
    defaultProperties: { savedQueryId: '', connectorId: '', maxRows: 10 },
  },
];

export const getWidgetCatalogItem = (type: string): WidgetCatalogItem | undefined => {
  const normalized =
    type === 'module-directory'
      ? 'accessible-modules'
      : type === 'search-view' || type === 'advanced-search'
      ? 'search-widget'
      : type;
  return WIDGET_CATALOG.find((item) => item.type === normalized);
};

export const getWidgetLabel = (type: string): string => {
  return getWidgetCatalogItem(type)?.shortLabel || type.replace(/-/g, ' ');
};

export const getWidgetDefaultDimensions = (type: string) => {
  const item = getWidgetCatalogItem(type);
  if (item) return item.defaultDims;
  return { w: 6, h: 5, minW: 4, minH: 3 };
};

export const normalizeWidgetLayout = (w: any, index: number): PageWidget => {
  const dims = getWidgetDefaultDimensions(w.type);
  const x = w.x ?? w.layout?.x ?? (index % 2 === 0 ? 0 : 6);
  const y = w.y ?? w.layout?.y ?? Math.floor(index / 2) * dims.h;
  const width = w.w ?? w.layout?.w ?? dims.w;
  const height = w.h ?? w.layout?.h ?? dims.h;
  const { layout: _legacyLayout, ...rest } = w;
  return {
    ...rest,
    id: w.id || `${w.type || 'widget'}-${Date.now()}-${index}`,
    type: w.type || 'rich-text',
    title: w.title ?? w.name ?? '',
    x: Number(x) || 0,
    y: Number(y) || 0,
    w: Math.max(dims.minW, Math.min(12, Number(width) || dims.w)),
    h: Math.max(dims.minH, Number(height) || dims.h),
    properties: w.properties && typeof w.properties === 'object' ? w.properties : {},
  };
};

export const isWidgetVisibleToUser = (widget: any, user: any, isAdminOrDev: boolean): boolean => {
  if (isAdminOrDev) return true;
  const vis: WidgetVisibilityConfig | undefined = widget?.properties?.visibility;
  if (!vis || vis.mode !== 'restricted') return true;

  const allowedRoles = (vis.allowedRoles || []).map((r) => String(r).toLowerCase());
  const allowedTeams = (vis.allowedTeams || []).map((t) => String(t));

  if (allowedRoles.length === 0 && allowedTeams.length === 0) return true;

  const userRoles = new Set<string>(
    [
      user?.role,
      user?.roleId,
      ...(Array.isArray(user?.roleIds) ? user.roleIds : []),
      ...(Array.isArray(user?.permissionGroupIds) ? user.permissionGroupIds : []),
    ]
      .filter(Boolean)
      .map((r) => String(r).toLowerCase())
  );

  if (allowedRoles.some((r) => userRoles.has(r))) return true;

  const userTeams = new Set<string>(
    (Array.isArray(user?.teamIds) ? user.teamIds : []).map((t: any) => String(t))
  );
  if (allowedTeams.some((t) => userTeams.has(t))) return true;

  return false;
};

export interface PageStarterTemplate {
  id: 'blank' | 'executive' | 'operations' | 'my-work' | 'launchpad';
  label: string;
  description: string;
  icon: string;
  buildWidgets: () => PageWidget[];
}

export const PAGE_STARTER_TEMPLATES: PageStarterTemplate[] = [
  {
    id: 'blank',
    label: 'Blank Page',
    description: 'Start from an empty canvas.',
    icon: 'Layout',
    buildWidgets: () => [],
  },
  {
    id: 'executive',
    label: 'Executive Dashboard',
    description: 'Welcome banner, summary metrics, and active workflows.',
    icon: 'LayoutDashboard',
    buildWidgets: () => {
      const ts = Date.now();
      return [
        {
          id: `hero-${ts}`,
          type: 'hero',
          title: 'Executive Overview',
          x: 0,
          y: 0,
          w: 12,
          h: 3,
          properties: {
            subtitle: 'Monitor workspace performance, active workflows, and key priorities.',
            tone: 'indigo',
          },
        },
        {
          id: `stats-grid-${ts + 1}`,
          type: 'stats-grid',
          title: 'Workspace Summary',
          x: 0,
          y: 3,
          w: 12,
          h: 2,
          properties: {},
        },
        {
          id: `active-workflows-${ts + 2}`,
          type: 'active-workflows',
          title: 'Active Workflows',
          x: 0,
          y: 5,
          w: 6,
          h: 5,
          properties: {},
        },
        {
          id: `people-directory-${ts + 3}`,
          type: 'people-directory',
          title: 'Team Directory',
          x: 6,
          y: 5,
          w: 6,
          h: 5,
          properties: { mode: 'members', showSearch: true },
        },
      ];
    },
  },
  {
    id: 'operations',
    label: 'Operations Hub',
    description: 'Quick actions, metrics summary, and team work queue.',
    icon: 'Activity',
    buildWidgets: () => {
      const ts = Date.now();
      return [
        {
          id: `quick-actions-${ts}`,
          type: 'quick-actions',
          title: 'Quick Actions',
          x: 0,
          y: 0,
          w: 12,
          h: 2,
          properties: {
            actions: [
              { id: 'qa-1', label: 'My Work', icon: 'ClipboardList', actionType: 'route', target: '/workspace/my-work', tone: 'primary' },
              { id: 'qa-2', label: 'Approvals', icon: 'CheckCircle2', actionType: 'route', target: '/workspace/approvals', tone: 'neutral' },
            ],
          },
        },
        {
          id: `stats-grid-${ts + 1}`,
          type: 'stats-grid',
          title: 'Workspace Summary',
          x: 0,
          y: 2,
          w: 12,
          h: 2,
          properties: {},
        },
        {
          id: `work-queue-${ts + 2}`,
          type: 'work-queue',
          title: 'Operations Queue',
          x: 0,
          y: 4,
          w: 12,
          h: 6,
          properties: { viewMode: 'split', defaultFilter: 'all', showKpiRibbon: true },
        },
      ];
    },
  },
  {
    id: 'my-work',
    label: 'My Work',
    description: 'Focused personal inbox with team noticeboard.',
    icon: 'ClipboardList',
    buildWidgets: () => {
      const ts = Date.now();
      return [
        {
          id: `work-queue-${ts}`,
          type: 'work-queue',
          title: 'My Work Inbox',
          x: 0,
          y: 0,
          w: 12,
          h: 7,
          properties: { viewMode: 'split', defaultFilter: 'mine', showKpiRibbon: true },
        },
      ];
    },
  },
  {
    id: 'launchpad',
    label: 'Module Launchpad',
    description: 'Welcome banner and searchable directory of accessible Modules.',
    icon: 'Boxes',
    buildWidgets: () => {
      const ts = Date.now();
      return [
        {
          id: `hero-${ts}`,
          type: 'hero',
          title: 'Workspace Launchpad',
          x: 0,
          y: 0,
          w: 12,
          h: 3,
          properties: {
            subtitle: 'Find and open the modules and tools assigned to your team.',
            tone: 'slate',
          },
        },
        {
          id: `accessible-modules-${ts + 1}`,
          type: 'accessible-modules',
          title: 'Your Modules',
          x: 0,
          y: 3,
          w: 12,
          h: 6,
          properties: { displayStyle: 'cards', columns: 3, showDescription: true, showCategory: true, showSearch: true, scope: 'all' },
        },
      ];
    },
  },
];
