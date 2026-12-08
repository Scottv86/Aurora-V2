import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Copy, Check } from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { DriveService } from '../../services/driveService';
import { cn, slugify } from '../../lib/utils';

export interface BreadcrumbsProps {
  trailingCrumb?: {
    label: string;
    copyValue?: string;
    mono?: boolean;
  } | null;
}

const PATH_MAP: Record<string, string> = {
  workspace: 'Workspace',
  settings: 'Settings',
  admin: 'Administration',
  tenants: 'Tenants',
  users: 'Users',
  organization: 'Organisation',
  'ai-services': 'AI Services',
  branding: 'Branding',
  'brand-builder': 'Brands',
  navigation: 'Menus',
  'roles-access': 'Roles & Permissions',
  subscriptions: 'Subscriptions',
  revenue: 'Revenue Analytics',
  provisioning: 'Cloud Resources',
  'server-loads': 'Server Usage',
  storage: 'Storage Usage',
  health: 'System Health',
  'ai-monitoring': 'AI Usage & Costs',
  'system-monitoring': 'Performance Metrics',
  logs: 'Audit Logs',
  bugs: 'Support Tickets',
  development: 'Platform Updates',
  fleet: 'Infrastructure',
  compute: 'Server Clusters',
  modules: 'Modules',
  appearance: 'Appearance & Navigation',
  workforce: 'Workforce',
  billing: 'Billing & Plans',
  usage: 'Model Usage',
  subscription: 'Subscription',
  'platform-modules': 'Modules',
  pages: 'Pages',
  apps: 'Apps',
  docs: 'Documents',
  drive: 'Drive',
  query: 'Query',
  messaging: 'Messaging',
  database: 'Database',
  lists: 'Lists',
  content: 'Content',
  templates: 'Content',
  automations: 'Automations',
  logic: 'Logic',
  security: 'Security',
  sites: 'Sites',
  reports: 'Reports',
  knowledge: 'Knowledge Base',
  testing: 'Tests',
  deploy: 'Deployments',
  api: 'API',
  data: 'Data',
  'fees-products': 'Fees & Products',
  finance: 'Finance',
  intake: 'Triage',
  'work-distribution': 'Triage',
  triage: 'Triage',
  scheduling: 'Bookings & Scheduling',
  bookings: 'Bookings & Scheduling',
  'people-organisations': 'Directory',
  directory: 'Directory',
  migration: 'Migration',
  connectors: 'Integrations',
  'workforce-management': 'Workforce Management',
  'integration-management': 'Integrations',
  'automation-management': 'Automations',
  'document-generation': 'Content',
  'report-management': 'Reports',
  'api-management': 'API',
  'financial-management': 'Financial Management',
  'global-lists': 'Lists',
  'records-management': 'Records Management',
  'forms-library': 'Forms',
  'workflows-library': 'Workflows',
  'validations-library': 'Rules',
  'roles-library': 'Roles',
  roles: 'Roles',
  queues: 'Queues',
  'queues-management': 'Queues',
  'queries-library': 'Queries',
  'searches-library': 'Searches',
  searches: 'Searches',
  'kpi-management': 'Metrics',
  'kpi-library': 'Metrics',
  agents: 'Agents',
};



export const Breadcrumbs = ({ trailingCrumb }: BreadcrumbsProps = {}) => {
  const location = useLocation();
  const { modules, breadcrumbOverrides, menuConfig } = usePlatform();
  const [copiedTrailing, setCopiedTrailing] = useState(false);
  
  const pathnames = location.pathname.split('/').filter(x => x);
  
  // Custom label resolver
  const getLabel = (segment: string, index: number) => {
    // 1. Check for context-driven overrides first (e.g. from RecordDetailView)
    if (breadcrumbOverrides[segment]) return breadcrumbOverrides[segment];

    // 2. Check DriveService for files/documents or folders
    const driveItem = DriveService.getItemById(segment);
    if (driveItem) return driveItem.name;

    // 3. Check static PATH_MAP mapping next
    if (PATH_MAP[segment]) return PATH_MAP[segment];

    // 4. Check if it's a queue view (via query parameter, segment, or menu item)
    const searchParams = new URLSearchParams(location.search);
    const queueParam = searchParams.get('queueId') || searchParams.get('queue');
    const isQueueContext = pathnames[index - 1] === 'queues' || segment.startsWith('queue_');
    const queueTarget = isQueueContext ? segment : queueParam;

    if (queueTarget && menuConfig) {
      let foundQueueLabel = '';
      const searchQueue = (items: any[]) => {
        for (const item of items) {
          if (
            item.id === queueTarget ||
            item.queueId === queueTarget ||
            (item.label && slugify(item.label) === queueTarget) ||
            (item.label && item.label.toLowerCase() === queueTarget.toLowerCase())
          ) {
            foundQueueLabel = item.label;
            return;
          }
          if (item.children) {
            searchQueue(item.children);
          }
        }
      };
      for (const sec of menuConfig.sections || []) {
        searchQueue(sec.items || []);
      }
      if (foundQueueLabel) return foundQueueLabel;
    }

    // 5. Check modules or workspace custom pages (matching by id, slugified name, or exact name)
    const mod = modules?.find(
      (m: any) =>
        m.id === segment ||
        (m.name && slugify(m.name) === segment) ||
        (m.name && m.name.toLowerCase() === segment.toLowerCase()) ||
        (m.slug && m.slug === segment)
    );
    if (mod) return mod.name;

    // 6. Handle technical IDs (UUIDs, MongoDB ObjectIDs, or system prefixed IDs) that haven't been overridden yet
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment);
    const isMongoOrHexId = /^[0-9a-f]{24}$/i.test(segment);
    const isPrefixedId = /^(rec_|usr_|tenant_|ws_|sec_|col_|row_)[a-zA-Z0-9_-]+$/i.test(segment);
    const isRawHash = segment.length > 20 && /^[a-zA-Z0-9]+$/.test(segment);

    if (isUuid || isMongoOrHexId || isPrefixedId || isRawHash) {
      return '...';
    }

    // 7. Default to formatted segment
    return segment.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const isSettings = pathnames.includes('settings') || pathnames.includes('admin');
  const isWorkspace = pathnames[0] === 'workspace';
  const isPageContext = pathnames.includes('pages');
  const isQueueContext = pathnames.includes('queues');

  let breadcrumbItems = pathnames.map((segment, index) => {
    let to = `/${pathnames.slice(0, index + 1).join('/')}`;
    // If it's a nested module segment following 'sub', link to the standalone module view instead
    if (index > 0 && pathnames[index - 1] === 'sub') {
      to = `/workspace/modules/${segment}`;
    }
    return {
      segment,
      to,
      label: getLabel(segment, index)
    };
  }).filter((item, idx, _arr) => {
    // In Settings / Admin routes, hide "Workspace" root
    if (isSettings && item.segment === 'workspace') return false;

    // In Workspace routes, hide intermediate structural route folders: 'pages', 'queues', 'modules', 'platform', 'platform-modules'
    if (isWorkspace && !isSettings) {
      if (item.segment === 'pages') return false;
      if (item.segment === 'queues') return false;
      if (item.segment === 'modules') return false;
      if (item.segment === 'platform' || item.segment === 'platform-modules') return false;
    }

    // Always strip structural keyword 'platform' if present as intermediate prefix
    if (item.segment === 'platform' || item.segment === 'platform-modules') {
      if (idx < _arr.length - 1) return false;
    }

    // When inside embedded page or queue context, hide intermediate child module segments
    if ((isPageContext || isQueueContext) && item.segment === 'modules') return false;
    if ((isPageContext || isQueueContext) && idx > 0 && pathnames[idx - 1] === 'modules') return false;

    // Technical internal keywords to never show in breadcrumb trails
    return !['records', 'sub', 'member', 'teams', 'positions', 'page'].includes(item.segment);
  });

  // When a record was opened in Full Page mode from a Search, reflect the Search trail in breadcrumbs
  const navState = (location.state as any) || {};
  if (
    isWorkspace &&
    !isSettings &&
    pathnames.includes('records') &&
    typeof navState.returnUrl === 'string' &&
    navState.returnUrl.startsWith('/workspace/searches')
  ) {
    const recordCrumb = breadcrumbItems[breadcrumbItems.length - 1];
    const searchSlugOrId = navState.returnUrl.replace(/^\/workspace\/searches\/?/, '').split(/[/?#]/)[0];
    const searchLabel =
      navState.fromSearchName ||
      (searchSlugOrId && breadcrumbOverrides[searchSlugOrId]) ||
      'Search';

    const resolvedRecordCrumb =
      recordCrumb && recordCrumb.segment !== 'workspace'
        ? {
            ...recordCrumb,
            label:
              recordCrumb.label && recordCrumb.label !== '...'
                ? recordCrumb.label
                : navState.fromRecordTitle || recordCrumb.label,
          }
        : null;

    breadcrumbItems = [
      { segment: 'workspace', to: '/workspace', label: 'Workspace' },
      { segment: 'searches', to: '/workspace/searches', label: 'Searches' },
      ...(searchSlugOrId
        ? [{ segment: searchSlugOrId, to: navState.returnUrl, label: searchLabel }]
        : []),
      ...(resolvedRecordCrumb ? [resolvedRecordCrumb] : []),
    ];
  }

  // For /workspace/settings index route, display "Settings > Overview"
  if (isSettings && breadcrumbItems.length === 1 && breadcrumbItems[0].segment === 'settings') {
    breadcrumbItems.push({
      segment: 'overview',
      to: '/workspace/settings',
      label: 'Overview'
    });
  }


  const searchParams = new URLSearchParams(location.search);
  const isReportBuilder = location.pathname.includes('/report-management') && searchParams.get('mode') === 'builder';
  
  if (isReportBuilder) {
    const reportName = breadcrumbOverrides['active-report'] || 'Edit Report';
    breadcrumbItems.push({
      segment: 'active-report',
      to: `${location.pathname}${location.search}`,
      label: reportName
    });
  }

  if (breadcrumbItems.length === 0) return null;

  return (
    <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
      {breadcrumbItems.map((item, index) => {
        const isLast = !trailingCrumb && index === breadcrumbItems.length - 1;
        
        // Check if we should use the indigo "active mode" style
        // This is typically for "Workspace", "Admin", "Settings", or anything that isn't the final leaf
        const isMode = (index < breadcrumbItems.length - 1);
        
        return (
          <div key={`${item.to}-${index}`} className="flex items-center gap-1.5 shrink-0">
            {index > 0 && (
              <ChevronRight size={12} className="text-zinc-300 dark:text-zinc-700" />
            )}
            {isLast ? (
              <span className={cn(
                "text-xs font-semibold",
                isMode 
                  ? "text-indigo-600 dark:text-indigo-400" 
                  : "text-zinc-900 dark:text-white"
              )}>
                {item.label}
              </span>
            ) : (
              <Link
                to={item.to}
                className={cn(
                  "text-xs transition-colors hover:text-indigo-600 dark:hover:text-indigo-400",
                  isMode 
                    ? "text-zinc-500 dark:text-zinc-400 font-medium" 
                    : "text-zinc-600 dark:text-zinc-300 font-medium"
                )}
              >
                {item.label}
              </Link>
            )}
          </div>
        );
      })}
      {trailingCrumb && (
        <div className="flex items-center gap-1.5 shrink-0">
          <ChevronRight size={12} className="text-zinc-300 dark:text-zinc-700" />
          {trailingCrumb.copyValue ? (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(trailingCrumb.copyValue!);
                setCopiedTrailing(true);
                window.setTimeout(() => setCopiedTrailing(false), 1500);
              }}
              className={cn(
                "group inline-flex items-center gap-1.5 px-1.5 py-0.5 -mx-1 rounded-md text-xs font-semibold text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer",
                trailingCrumb.mono && "font-mono tracking-tight"
              )}
              title={`Copy ${trailingCrumb.copyValue}`}
            >
              <span>{trailingCrumb.label}</span>
              {copiedTrailing ? (
                <Check size={11} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Copy size={11} className="text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              )}
            </button>
          ) : (
            <span className={cn(
              "text-xs font-semibold text-zinc-900 dark:text-white",
              trailingCrumb.mono && "font-mono tracking-tight"
            )}>
              {trailingCrumb.label}
            </span>
          )}
        </div>
      )}
    </nav>
  );
};
