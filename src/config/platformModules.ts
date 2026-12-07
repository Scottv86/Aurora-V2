export interface PlatformModule {
  id: string;
  name: string;
  slug: string;
  iconName: string;
  isCore: boolean;
  description: string;
  path: string;
}

export const PLATFORM_MODULES: PlatformModule[] = [
  {
    id: 'people-organisations',
    name: 'Directory',
    slug: 'people-organisations',
    iconName: 'Users',
    isCore: true,
    description: 'Manage core entity taxonomies, people, organisations, and global relationship rules.',
    path: '/workspace/apps/directory'
  },
  {
    id: 'work-distribution',
    name: 'Triage',
    slug: 'work-distribution',
    iconName: 'ListFilter',
    isCore: true,
    description: 'Configure routing rules to automatically intake, prioritize, and distribute work across modules.',
    path: '/workspace/apps/triage'
  },
  {
    id: 'knowledge-base',
    name: 'Knowledge Base',
    slug: 'knowledge-base',
    iconName: 'BookOpen',
    isCore: true,
    description: 'Central repository for institutional knowledge, documentation, training materials, and AI agent reference context.',
    path: '/workspace/platform/knowledge-base'
  },
  {
    id: 'pricing-catalog',
    name: 'Pricing Catalog',
    slug: 'pricing-catalog',
    iconName: 'Tag',
    isCore: true,
    description: 'Centralized registry of products, service rates, application fees, subscriptions, and penalties.',
    path: '/workspace/platform/pricing-catalog'
  },
  {
    id: 'inventory-manager',
    name: 'Inventory Manager',
    slug: 'inventory-manager',
    iconName: 'Boxes',
    isCore: true,
    description: 'Real-time stock tracking, alert thresholds, and quantity adjustments for catalog products.',
    path: '/workspace/platform/inventory-manager'
  },
  {
    id: 'transactions',
    name: 'Transactions',
    slug: 'transactions',
    iconName: 'ArrowLeftRight',
    isCore: true,
    description: 'Omnichannel payment ledger, authorizations, settlements, and refund management.',
    path: '/workspace/platform/transactions'
  },
  {
    id: 'payment-gateways',
    name: 'Payment Gateways & Hardware',
    slug: 'payment-gateways',
    iconName: 'CreditCard',
    isCore: true,
    description: 'Omnichannel payment channels (POS, online, invoices, forms) and merchant gateway connections.',
    path: '/workspace/settings/platform-modules/payment-gateways'
  },
  {
    id: 'pos',
    name: 'Point of Sale & Terminals',
    slug: 'pos',
    iconName: 'Store',
    isCore: true,
    description: 'Register terminals, EFTPOS hardware pairing, receipt printing, and cash drawer settings.',
    path: '/workspace/settings/platform-modules/payment-gateways?tab=pos'
  },
  {
    id: 'global-lists',
    name: 'Global Lists',
    slug: 'global-lists',
    iconName: 'ListTodo',
    isCore: true,
    description: 'Enterprise-grade lookup tables with full SCD Type 2 versioning.',
    path: '/workspace/platform/global-lists'
  },
  {
    id: 'workforce-management',
    name: 'Workforce Management',
    slug: 'workforce-management',
    iconName: 'Users',
    isCore: true,
    description: 'Organize workspace members, teams, positions, and control access permissions.',
    path: '/workspace/platform/workforce'
  },
  {
    id: 'integration-management',
    name: 'Integration Management',
    slug: 'integration-management',
    iconName: 'Plug',
    isCore: true,
    description: 'Connect and sync data with third-party tools, APIs, and databases.',
    path: '/workspace/platform/integrations'
  },
  {
    id: 'sites',
    name: 'Sites',
    slug: 'sites',
    iconName: 'Globe',
    isCore: true,
    description: 'Manage external pages, citizen portals, and public forms.',
    path: '/workspace/platform/sites'
  },
  {
    id: 'automation-management',
    name: 'Automation Management',
    slug: 'automation-management',
    iconName: 'Zap',
    isCore: true,
    description: 'Build automated workflow rules, triggers, actions, and audit logs.',
    path: '/workspace/platform/automations'
  },
  {
    id: 'document-generation',
    name: 'Content',
    slug: 'document-generation',
    iconName: 'FileText',
    isCore: true,
    description: 'Configure reusable document templates, email merging, and automated output content.',
    path: '/workspace/platform/content'
  },
  {
    id: 'report-management',
    name: 'Report Management',
    slug: 'report-management',
    iconName: 'BarChart2',
    isCore: true,
    description: 'Create custom data visualizations, scheduled reports, and export dashboards.',
    path: '/workspace/platform/reports'
  },
  {
    id: 'api-management',
    name: 'API',
    slug: 'api-management',
    iconName: 'Key',
    isCore: true,
    description: 'Manage programmatic API keys, endpoints, and developer access logs.',
    path: '/workspace/platform/api'
  },
  {
    id: 'financial-management',
    name: 'Accounting',
    slug: 'accounting',
    iconName: 'Banknote',
    isCore: true,
    description: 'Double-entry general ledger, invoicing (AR), supplier bills (AP), bank reconciliation, and real-time financial reporting.',
    path: '/workspace/platform/finance'
  },
  {
    id: 'records-management',
    name: 'Records Management',
    slug: 'records-management',
    iconName: 'Archive',
    isCore: true,
    description: 'Configure compliance retention schedules, legal holds, and auto-disposition policies.',
    path: '/workspace/platform/records-management'
  },
  {
    id: 'queries-library',
    name: 'Queries',
    slug: 'queries-library',
    iconName: 'Database',
    isCore: true,
    description: 'Author, parameterize, and save reusable multi-table queries and virtual datasets.',
    path: '/workspace/settings/platform-modules/queries-library'
  },
  {
    id: 'searches-library',
    name: 'Searches',
    slug: 'searches-library',
    iconName: 'Search',
    isCore: true,
    description: 'Design and manage self-service, cross-module searches with dynamic filters for business users.',
    path: '/workspace/settings/platform-modules/searches-library'
  },
  {
    id: 'kpi-management',
    name: 'Metrics',
    slug: 'kpi-management',
    iconName: 'Target',
    isCore: true,
    description: 'Define semantic metrics, calculation formulas, targets, and alert thresholds.',
    path: '/workspace/settings/platform-modules/kpi-management'
  },
  {
    id: 'scheduling',
    name: 'Bookings & Scheduling',
    slug: 'scheduling',
    iconName: 'CalendarClock',
    isCore: true,
    description: 'Manage bookable resources, appointment rules, rental date policies, availability, and capacity.',
    path: '/workspace/platform/scheduling'
  },
  {
    id: 'hr-management',
    name: 'People & HR',
    slug: 'hr-management',
    iconName: 'HeartHandshake',
    isCore: true,
    description: 'Enterprise HR hub for training compliance, performance reviews, WHS safety incidents, and confidential ethics cases.',
    path: '/workspace/settings/platform-modules/hr-management'
  }
];
