export type SettingsCatalogGroup = 'Core' | 'Studios' | 'Platform' | 'Developer';

export interface SettingsCatalogItem {
  id: string;
  label: string;
  description: string;
  iconName: string;
  to: string;
  group: SettingsCatalogGroup;
  tags: string[];
  /** Key in GET /api/platform/settings-overview `counts` object for live inventory badges. */
  countKey?: string;
}

/**
 * Single source of truth for Aurora Settings destinations.
 * Shared between the Settings Overview Admin Home, search jump-bar, and recent-visit tracker.
 */
export const SETTINGS_CATALOG: SettingsCatalogItem[] = [
  // Core Workspace Settings
  {
    id: 'organization',
    label: 'Organisation',
    description: 'Company profile, localization, SEO metadata, and workspace defaults.',
    iconName: 'Building',
    to: '/workspace/settings/organization',
    group: 'Core',
    tags: ['branding', 'general', 'seo', 'social', 'company', 'timezone', 'currency', 'localization'],
  },
  {
    id: 'workforce-management',
    label: 'Workforce',
    description: 'Members, teams, positions, org chart, and security group access.',
    iconName: 'Users',
    to: '/workspace/settings/platform-modules/workforce-management',
    group: 'Core',
    tags: ['members', 'users', 'teams', 'positions', 'roles', 'permissions', 'access', 'security', 'hr'],
  },
  {
    id: 'subscription',
    label: 'Subscription',
    description: 'Seat licenses, plan tier, usage quotas, and billing invoices.',
    iconName: 'CreditCard',
    to: '/workspace/settings/subscription',
    group: 'Core',
    tags: ['subscription', 'billing', 'payment', 'invoices', 'licenses', 'seats', 'plan'],
  },
  {
    id: 'ai-services',
    label: 'AI Services',
    description: 'BYOK provider keys, model tier routing, usage spend, and privacy.',
    iconName: 'Sparkles',
    to: '/workspace/settings/ai-services',
    group: 'Core',
    tags: ['ai', 'byok', 'openai', 'anthropic', 'gemini', 'grok', 'deepseek', 'privacy', 'keys', 'tokens'],
  },
  {
    id: 'email-connections',
    label: 'Email',
    description: 'Connected mailboxes, shared department inboxes, OAuth apps, and SMTP.',
    iconName: 'Mail',
    to: '/workspace/settings/email-connections',
    group: 'Core',
    tags: ['email', 'inbox', 'imap', 'smtp', 'gmail', 'outlook', 'mailboxes', 'shared inbox', 'oauth'],
    countKey: 'mailboxes',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Toast layout, sound chimes, alert durations, and delivery preferences.',
    iconName: 'Bell',
    to: '/workspace/settings/notifications',
    group: 'Core',
    tags: ['notifications', 'toasts', 'alerts', 'sounds', 'popups', 'chimes'],
  },
  {
    id: 'solutions',
    label: 'Solutions',
    description: 'End-to-end solution blueprints, architecture maps, and app bundles.',
    iconName: 'Boxes',
    to: '/workspace/settings/platform-modules/solutions',
    group: 'Core',
    tags: ['solutions', 'blueprints', 'bundles', 'packages', 'deploy'],
    countKey: 'solutions',
  },

  // Studios
  {
    id: 'brand-builder',
    label: 'Brands',
    description: 'Brand kits, palettes, typography, letterheads, and AI voice.',
    iconName: 'Palette',
    to: '/workspace/settings/brand-builder',
    group: 'Studios',
    tags: ['brand', 'branding', 'brand studio', 'theme', 'tokens', 'colors', 'logos'],
    countKey: 'brands',
  },
  {
    id: 'platform-modules',
    label: 'Modules',
    description: 'Custom data modules, fields, layouts, versioning, and deployment.',
    iconName: 'Layers',
    to: '/workspace/settings/platform-modules',
    group: 'Studios',
    tags: ['modules', 'studio', 'builder', 'data models', 'entities', 'schema'],
    countKey: 'modules',
  },
  {
    id: 'global-lists',
    label: 'Lists',
    description: 'Reusable choice datasets, lookup tables, and global option sets.',
    iconName: 'ListTodo',
    to: '/workspace/settings/platform-modules/global-lists',
    group: 'Studios',
    tags: ['lists', 'lookups', 'dropdowns', 'choices', 'options'],
    countKey: 'lists',
  },
  {
    id: 'queries-library',
    label: 'Queries',
    description: 'Parameterized multi-table queries and virtual datasets.',
    iconName: 'Database',
    to: '/workspace/settings/platform-modules/queries-library',
    group: 'Studios',
    tags: ['queries', 'sql', 'datasets', 'views', 'analytics'],
    countKey: 'queries',
  },
  {
    id: 'searches-library',
    label: 'Searches',
    description: 'Cross-module self-service searches with dynamic filters.',
    iconName: 'Search',
    to: '/workspace/settings/platform-modules/searches-library',
    group: 'Studios',
    tags: ['searches', 'filter', 'views', 'explorer', 'cross-module'],
    countKey: 'searches',
  },
  {
    id: 'kpi-management',
    label: 'Metrics',
    description: 'Global KPI formulas, targets, and alert thresholds.',
    iconName: 'Target',
    to: '/workspace/settings/platform-modules/kpi-management',
    group: 'Studios',
    tags: ['metrics', 'kpi', 'targets', 'goals', 'thresholds', 'formulas'],
    countKey: 'metrics',
  },
  {
    id: 'validations-library',
    label: 'Rules',
    description: 'Reusable field and cross-entity validation rulesets.',
    iconName: 'ShieldCheck',
    to: '/workspace/settings/platform-modules/validations-library',
    group: 'Studios',
    tags: ['rules', 'validations', 'governance', 'data quality'],
    countKey: 'rules',
  },
  {
    id: 'roles-library',
    label: 'Roles',
    description: 'RBAC role definitions, capability matrices, and policy rules.',
    iconName: 'Shield',
    to: '/workspace/settings/platform-modules/roles-library',
    group: 'Studios',
    tags: ['roles', 'rbac', 'permissions', 'policies', 'access control', 'security'],
    countKey: 'roles',
  },
  {
    id: 'integration-management',
    label: 'Integrations',
    description: 'Third-party connectors, sync pipelines, and external APIs.',
    iconName: 'Plug',
    to: '/workspace/settings/platform-modules/integration-management',
    group: 'Studios',
    tags: ['connectors', 'integrations', 'third-party', 'sync', 'webhooks'],
    countKey: 'integrations',
  },
  {
    id: 'workflows-library',
    label: 'Workflows',
    description: 'Visual process graphs, stages, and approval chains.',
    iconName: 'GitBranch',
    to: '/workspace/settings/platform-modules/workflows-library',
    group: 'Studios',
    tags: ['workflows', 'process', 'graph', 'approval'],
    countKey: 'workflows',
  },
  {
    id: 'automation-management',
    label: 'Automations',
    description: 'Event triggers, automated actions, and execution logs.',
    iconName: 'Zap',
    to: '/workspace/settings/platform-modules/automation-management',
    group: 'Studios',
    tags: ['automations', 'triggers', 'actions', 'logic'],
    countKey: 'automations',
  },
  {
    id: 'queues-management',
    label: 'Queues',
    description: 'Unified work queues, filter rules, and display columns.',
    iconName: 'ListOrdered',
    to: '/workspace/settings/platform-modules/queues-management',
    group: 'Studios',
    tags: ['queues', 'work queue', 'distribution'],
  },
  {
    id: 'agents',
    label: 'Agents',
    description: 'Autonomous AI agents, digital coworkers, skills, and seats.',
    iconName: 'Bot',
    to: '/workspace/settings/platform-modules/agents',
    group: 'Studios',
    tags: ['agents', 'ai', 'digital coworkers', 'bots', 'autonomous'],
    countKey: 'agents',
  },
  {
    id: 'forms-library',
    label: 'Forms',
    description: 'Standalone multi-step forms for workspaces and portals.',
    iconName: 'FileText',
    to: '/workspace/settings/platform-modules/forms-library',
    group: 'Studios',
    tags: ['forms', 'intake', 'submissions', 'fields'],
    countKey: 'forms',
  },
  {
    id: 'pages',
    label: 'Pages',
    description: 'Custom workspace pages, dashboards, and widget layouts.',
    iconName: 'Layout',
    to: '/workspace/settings/pages',
    group: 'Studios',
    tags: ['pages', 'dashboards', 'widgets', 'layouts'],
    countKey: 'pages',
  },
  {
    id: 'navigation',
    label: 'Menus',
    description: 'Workspace layout style and navigation menu architect.',
    iconName: 'Compass',
    to: '/workspace/settings/navigation',
    group: 'Studios',
    tags: ['layout', 'menu', 'sidebar', 'top menu', 'navigation'],
  },
  {
    id: 'sites',
    label: 'Sites',
    description: 'External web portals, citizen portals, and public pages.',
    iconName: 'Globe',
    to: '/workspace/settings/platform-modules/sites',
    group: 'Studios',
    tags: ['sites', 'portals', 'public', 'external'],
    countKey: 'sites',
  },
  {
    id: 'document-generation',
    label: 'Content',
    description: 'Document templates, PDF generation, and email merge.',
    iconName: 'FileText',
    to: '/workspace/settings/platform-modules/document-generation',
    group: 'Studios',
    tags: ['content', 'documents', 'templates', 'pdf', 'email merge'],
    countKey: 'content',
  },
  {
    id: 'report-management',
    label: 'Reports',
    description: 'Custom visualizations, scheduled reports, and exports.',
    iconName: 'BarChart2',
    to: '/workspace/settings/platform-modules/report-management',
    group: 'Studios',
    tags: ['reports', 'analytics', 'charts', 'exports'],
    countKey: 'reports',
  },
  {
    id: 'testing',
    label: 'Tests',
    description: 'Automated test suites, process recordings, assertions, and deploy gates for Aurora & external apps.',
    iconName: 'FlaskConical',
    to: '/workspace/settings/testing',
    group: 'Studios',
    tags: ['tests', 'testing', 'test studio', 'qa', 'uat', 'recording', 'automation', 'suites', 'playwright', 'external'],
    countKey: 'testSuites',
  },

  // Platform Operations
  {
    id: 'scheduling',
    label: 'Bookings',
    description: 'Bookable resources, availability, appointments, and capacity.',
    iconName: 'CalendarClock',
    to: '/workspace/settings/platform-modules/scheduling',
    group: 'Platform',
    tags: ['scheduling', 'bookings', 'calendar', 'appointments', 'dispatch'],
  },
  {
    id: 'service-desk',
    label: 'Service Desk',
    description: 'Interaction routing, wrap-up codes, SLAs, and AI concierge.',
    iconName: 'Headset',
    to: '/workspace/settings/platform-modules/service-desk',
    group: 'Platform',
    tags: ['service desk', 'chat', 'voice', 'sla', 'contact center'],
  },
  {
    id: 'work-distribution',
    label: 'Triage',
    description: 'Automated intake routing and work distribution rules.',
    iconName: 'ListFilter',
    to: '/workspace/settings/platform-modules/work-distribution',
    group: 'Platform',
    tags: ['intake', 'routing', 'triage', 'work distribution'],
  },
  {
    id: 'transactions',
    label: 'Transactions',
    description: 'Omnichannel payment ledger, settlements, and refunds.',
    iconName: 'ArrowLeftRight',
    to: '/workspace/settings/platform-modules/transactions',
    group: 'Platform',
    tags: ['transactions', 'payments', 'refunds', 'settlement', 'ledger'],
  },
  {
    id: 'payment-gateways',
    label: 'Payments',
    description: 'Gateway connectors, merchant accounts, and EFTPOS terminals.',
    iconName: 'CreditCard',
    to: '/workspace/settings/platform-modules/payment-gateways',
    group: 'Platform',
    tags: ['gateways', 'stripe', 'square', 'tyro', 'cybersource', 'payments'],
    countKey: 'paymentGateways',
  },
  {
    id: 'financial-management',
    label: 'Accounting',
    description: 'Chart of accounts, tax rates, and financial policies.',
    iconName: 'Banknote',
    to: '/workspace/settings/platform-modules/financial-management',
    group: 'Platform',
    tags: ['finance', 'tax', 'accounting', 'billing'],
  },
  {
    id: 'pos-terminals',
    label: 'Point of Sale',
    description: 'In-store POS registers, terminal pairings, and receipts.',
    iconName: 'Store',
    to: '/workspace/settings/platform-modules/payment-gateways?tab=pos',
    group: 'Platform',
    tags: ['pos', 'point of sale', 'terminals', 'registers', 'receipts'],
    countKey: 'posRegisters',
  },
  {
    id: 'pricing-catalog',
    label: 'Pricing',
    description: 'Products, service rates, application fees, and subscriptions.',
    iconName: 'Tag',
    to: '/workspace/settings/platform-modules/pricing-catalog',
    group: 'Platform',
    tags: ['pricing', 'rates', 'fees', 'catalog', 'products'],
    countKey: 'pricingItems',
  },
  {
    id: 'inventory-manager',
    label: 'Inventory',
    description: 'Real-time stock tracking, locations, and alert thresholds.',
    iconName: 'Boxes',
    to: '/workspace/settings/platform-modules/inventory-manager',
    group: 'Platform',
    tags: ['inventory', 'stock', 'products', 'supplies'],
  },
  {
    id: 'people-organisations',
    label: 'Directory',
    description: 'Core entity taxonomies and global relationship rules.',
    iconName: 'Users',
    to: '/workspace/settings/platform-modules/people-organisations',
    group: 'Platform',
    tags: ['people', 'organisations', 'entities', 'taxonomies'],
  },
  {
    id: 'knowledge-base',
    label: 'Knowledge',
    description: 'Institutional documentation and AI agent reference context.',
    iconName: 'BookOpen',
    to: '/workspace/settings/platform-modules/knowledge-base',
    group: 'Platform',
    tags: ['knowledge', 'documentation', 'wiki', 'ai context'],
  },
  {
    id: 'records-management',
    label: 'Records',
    description: 'Retention schedules, legal holds, and auto-disposition.',
    iconName: 'Archive',
    to: '/workspace/settings/platform-modules/records-management',
    group: 'Platform',
    tags: ['records', 'retention', 'compliance', 'legal hold'],
  },

  // Developer
  {
    id: 'system-map',
    label: 'System Map',
    description: 'Visual architecture map of everything inside Aurora, external services, and how they link.',
    iconName: 'Network',
    to: '/workspace/settings/system-map',
    group: 'Developer',
    tags: ['system map', 'schematic', 'architecture', 'erd', 'relationships', 'diagram', 'ecosystem', 'map'],
  },
  {
    id: 'migration',
    label: 'Data Migration',
    description: 'Import and export platform data and schema definitions.',
    iconName: 'ArrowRightLeft',
    to: '/workspace/settings/migration',
    group: 'Developer',
    tags: ['import', 'export', 'transfer', 'migration'],
  },
  {
    id: 'api-management',
    label: 'API',
    description: 'Programmatic API keys, OpenAPI endpoints, and webhooks.',
    iconName: 'Key',
    to: '/workspace/settings/platform-modules/api-management',
    group: 'Developer',
    tags: ['api', 'developer', 'keys', 'endpoints', 'rest', 'webhooks'],
    countKey: 'webhooks',
  },
];

const RECENT_SETTINGS_KEY = 'aurora_recent_settings_v1';
const MAX_RECENT_SETTINGS = 6;

export interface RecentSettingVisit {
  id: string;
  label: string;
  to: string;
  iconName: string;
  group: SettingsCatalogGroup;
  visitedAt: number;
}

export function matchSettingsCatalogItem(pathname: string, search = ''): SettingsCatalogItem | undefined {
  const full = `${pathname}${search}`;
  const exact = SETTINGS_CATALOG.find((item) => item.to === full);
  if (exact) return exact;
  // Longest-prefix match on pathname (excluding the root /workspace/settings itself)
  return SETTINGS_CATALOG
    .filter((item) => {
      const base = item.to.split('?')[0];
      return pathname === base || pathname.startsWith(`${base}/`);
    })
    .sort((a, b) => b.to.length - a.to.length)[0];
}

export function recordRecentSettingVisit(pathname: string, search = ''): void {
  if (pathname === '/workspace/settings' || pathname === '/workspace/settings/') return;
  const matched = matchSettingsCatalogItem(pathname, search);
  if (!matched) return;
  try {
    const existing = getRecentSettingsVisits();
    const next: RecentSettingVisit[] = [
      {
        id: matched.id,
        label: matched.label,
        to: matched.to,
        iconName: matched.iconName,
        group: matched.group,
        visitedAt: Date.now(),
      },
      ...existing.filter((entry) => entry.id !== matched.id),
    ].slice(0, MAX_RECENT_SETTINGS);
    localStorage.setItem(RECENT_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getRecentSettingsVisits(): RecentSettingVisit[] {
  try {
    const raw = localStorage.getItem(RECENT_SETTINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === 'string' && typeof item.to === 'string');
  } catch {
    return [];
  }
}
