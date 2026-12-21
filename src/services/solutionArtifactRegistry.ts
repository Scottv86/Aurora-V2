import React from 'react';
import { SolutionArtifact, SolutionArtifactType } from '../types/solutions';

export interface SolutionArtifactPlugin {
  type: SolutionArtifactType | string;
  label: string;
  description: string;
  iconName: string;
  targetBuilderRoute?: string;
  renderPreview: (artifact: SolutionArtifact) => React.ReactNode;
}

class SolutionArtifactRegistryManager {
  private plugins: Map<string, SolutionArtifactPlugin> = new Map();

  constructor() {
    this.registerBuiltInPlugins();
  }

  public registerPlugin(plugin: SolutionArtifactPlugin) {
    this.plugins.set(plugin.type, plugin);
  }

  public getPlugin(type: string): SolutionArtifactPlugin | undefined {
    return this.plugins.get(type);
  }

  public getAllPlugins(): SolutionArtifactPlugin[] {
    return Array.from(this.plugins.values());
  }

  private registerBuiltInPlugins() {
    // 1. MODULE
    this.registerPlugin({
      type: 'MODULE',
      label: 'Data Record Module',
      description: 'Data collections and record schema definitions',
      iconName: 'Database',
      targetBuilderRoute: '/workspace/settings/platform-modules',
      renderPreview: (_artifact) => null
    });

    // 2. FORM
    this.registerPlugin({
      type: 'FORM',
      label: 'Interactive Form',
      description: '12-column grid interactive user form',
      iconName: 'FileText',
      targetBuilderRoute: '/workspace/settings/platform-modules/forms-library',
      renderPreview: (_artifact) => null
    });

    // 3. WORKFLOW
    this.registerPlugin({
      type: 'WORKFLOW',
      label: 'Process Graph Workflow',
      description: 'Step-by-step visual execution flow graph',
      iconName: 'GitBranch',
      targetBuilderRoute: '/workspace/settings/platform-modules/workflows-library',
      renderPreview: (_artifact) => null
    });

    // 4. NAVIGATION
    this.registerPlugin({
      type: 'NAVIGATION',
      label: 'Portal Navigation Menu',
      description: 'Sidebar and header portal navigation tree',
      iconName: 'Menu',
      targetBuilderRoute: '/workspace/settings/platform-modules/navigation',
      renderPreview: (_artifact) => null
    });

    // 5. SITE / PAGE
    this.registerPlugin({
      type: 'SITE',
      label: 'Web Site & Pages',
      description: 'Client portal web layout and pages list',
      iconName: 'Globe',
      targetBuilderRoute: '/workspace/settings/platform-modules/sites',
      renderPreview: (_artifact) => null
    });

    this.registerPlugin({
      type: 'PAGE',
      label: 'Workspace Page',
      description: 'Interactive workspace dashboard, launchpad, or operations page',
      iconName: 'Layout',
      targetBuilderRoute: '/workspace/settings/pages',
      renderPreview: (_artifact) => null
    });

    // 6. GLOBAL_LIST
    this.registerPlugin({
      type: 'GLOBAL_LIST',
      label: 'Global Picklist',
      description: 'Shared picklist dropdown options and enum keys',
      iconName: 'ListFilter',
      targetBuilderRoute: '/workspace/settings/platform-modules/global-lists',
      renderPreview: (_artifact) => null
    });

    // 7. AUTOMATION
    this.registerPlugin({
      type: 'AUTOMATION',
      label: 'Event Automation Rule',
      description: 'Triggers, SLA escalations, and automated webhooks',
      iconName: 'Zap',
      targetBuilderRoute: '/workspace/settings/platform-modules/automation-management',
      renderPreview: (_artifact) => null
    });

    // 8. VALIDATION
    this.registerPlugin({
      type: 'VALIDATION',
      label: 'Validation Rules',
      description: 'Field constraints and business validation criteria',
      iconName: 'ShieldCheck',
      targetBuilderRoute: '/workspace/settings/platform-modules/validations',
      renderPreview: (_artifact) => null
    });

    // 9. INTEGRATION / API
    this.registerPlugin({
      type: 'API',
      label: 'REST Endpoint API',
      description: 'OpenAPI endpoints, webhooks, and request schemas',
      iconName: 'Webhook',
      targetBuilderRoute: '/workspace/settings/platform-modules/api-gateway',
      renderPreview: (_artifact) => null
    });

    this.registerPlugin({
      type: 'INTEGRATION',
      label: 'External Integration',
      description: 'Third-party API connectors and authentication rules',
      iconName: 'Plug',
      targetBuilderRoute: '/workspace/settings/platform-modules/integrations',
      renderPreview: (_artifact) => null
    });

    // 10. REPORT
    this.registerPlugin({
      type: 'REPORT',
      label: 'Reports',
      description: 'Interactive executive reports with KPI cards, charts, slicers, and drill-down',
      iconName: 'BarChart3',
      targetBuilderRoute: '/workspace/settings/platform-modules/report-management',
      renderPreview: (artifact) => {
        const cfg = (artifact.content?.config || artifact.content || {}) as any;
        const widgets: any[] = Array.isArray(cfg.widgets) ? cfg.widgets : [];
        const slicers: string[] = Array.isArray(cfg.slicers) ? cfg.slicers : [];
        const sourceLabel =
          cfg.dataSource?.type === 'saved_query'
            ? 'Saved Query'
            : cfg.dataSource?.type === 'external'
              ? 'Connected App'
              : (cfg.dataSource?.tables?.[0] || 'Aurora Data').replace(/^module:/, 'Module: ');

        return React.createElement(
          'div',
          {
            className:
              'rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3',
          },
          React.createElement(
            'div',
            { className: 'flex items-center justify-between gap-2' },
            React.createElement(
              'div',
              { className: 'min-w-0' },
              React.createElement(
                'h4',
                { className: 'text-sm font-semibold text-zinc-900 dark:text-white truncate' },
                artifact.name || 'Untitled Report'
              ),
              React.createElement(
                'p',
                { className: 'text-xs text-zinc-500 dark:text-zinc-400 truncate' },
                `${sourceLabel} · ${widgets.length} ${widgets.length === 1 ? 'visual' : 'visuals'}`
              )
            ),
            slicers.length > 0
              ? React.createElement(
                  'span',
                  {
                    className:
                      'px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 shrink-0',
                  },
                  `${slicers.length} ${slicers.length === 1 ? 'filter' : 'filters'}`
                )
              : null
          ),
          widgets.length > 0
            ? React.createElement(
                'div',
                { className: 'grid grid-cols-12 gap-2' },
                ...widgets.slice(0, 6).map((w: any, idx: number) =>
                  React.createElement(
                    'div',
                    {
                      key: w.id || idx,
                      className: `${
                        (w.w || 6) <= 4 ? 'col-span-4' : (w.w || 6) <= 6 ? 'col-span-6' : 'col-span-12'
                      } rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5`,
                    },
                    React.createElement(
                      'div',
                      { className: 'text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 truncate' },
                      w.title || 'Visual'
                    ),
                    React.createElement(
                      'div',
                      { className: 'text-[10px] text-zinc-500 dark:text-zinc-400 uppercase mt-0.5' },
                      `${w.type || 'bar'} · ${w.properties?.aggregate || 'count'}`
                    )
                  )
                )
              )
            : React.createElement(
                'div',
                { className: 'text-xs text-zinc-400 italic py-2' },
                'No visuals configured yet.'
              )
        );
      },
    });

    // 11. METRIC (KPI Builder)
    this.registerPlugin({
      type: 'METRIC',
      label: 'Semantic Business Metric / KPI',
      description: 'Calculated metrics, aggregation formulas, target thresholds and trend indicators',
      iconName: 'Target',
      targetBuilderRoute: '/workspace/settings/platform-modules/kpi-management',
      renderPreview: (_artifact) => null
    });

    // 12. CONTENT & TEMPLATE (Content / Document Template Builder)
    this.registerPlugin({
      type: 'CONTENT',
      label: 'Content & Document Template',
      description: 'Block-based document, email, letter, and notification templates with dynamic merge tokens',
      iconName: 'FileText',
      targetBuilderRoute: '/workspace/settings/platform-modules/document-generation',
      renderPreview: (_artifact) => null
    });

    this.registerPlugin({
      type: 'TEMPLATE',
      label: 'Content & Document Template',
      description: 'Dynamic body templates with mustache variable pills',
      iconName: 'Mail',
      targetBuilderRoute: '/workspace/settings/platform-modules/document-generation',
      renderPreview: (_artifact) => null
    });

    // 13. AGENT
    this.registerPlugin({
      type: 'AGENT',
      label: 'Autonomous AI Copilot',
      description: 'Autonomous digital coworker configured for automated triage, execution & safety guardrails',
      iconName: 'Bot',
      targetBuilderRoute: '/workspace/settings/platform-modules/agents-library',
      renderPreview: (_artifact) => null
    });

    // 14. BRAND (Brand Builder & Corporate Identity)
    this.registerPlugin({
      type: 'BRAND',
      label: 'Brand Kit & Design System',
      description: 'Corporate visual identity, color palettes, typography scale, UI styling, and voice & tone guidelines',
      iconName: 'Palette',
      targetBuilderRoute: '/workspace/settings/brand-builder',
      renderPreview: (_artifact) => null
    });

    // 15. SEARCH (Federated Saved Searches & Query Studio)
    this.registerPlugin({
      type: 'SEARCH',
      label: 'Federated Saved Search & Discovery',
      description: 'Multi-module & single-module parameterized search queries, exposed filter controls, and interactive result views',
      iconName: 'Search',
      targetBuilderRoute: '/workspace/settings/platform-modules/searches-library',
      renderPreview: (_artifact) => null
    });

    // 16. KPI (Alias for METRIC)
    this.registerPlugin({
      type: 'KPI',
      label: 'Semantic Business Metric / KPI',
      description: 'Calculated metrics, aggregation formulas, target thresholds and trend indicators',
      iconName: 'Target',
      targetBuilderRoute: '/workspace/settings/platform-modules/kpi-management',
      renderPreview: (_artifact) => null
    });

    // 17. QUEUE (Work Queues & Triage)
    this.registerPlugin({
      type: 'QUEUE',
      label: 'Work Queue & Routing',
      description: 'Dynamic work queues with AND/OR rules, SLA tracking, push routing (Round-Robin / Least-Loaded), team ownership, and role access',
      iconName: 'ListOrdered',
      targetBuilderRoute: '/workspace/settings/platform-modules/queues-management',
      renderPreview: (_artifact) => null
    });

    // 18. QUERY (Database Queries & Analytics)
    this.registerPlugin({
      type: 'QUERY',
      label: 'Database Query & Dataset',
      description: 'Visual SQL queries, aggregations, relational joins, and reusable analytical datasets',
      iconName: 'Database',
      targetBuilderRoute: '/workspace/settings/platform-modules/queries-library',
      renderPreview: (_artifact) => null
    });

    // 19. PERMISSION (Roles & Permissions Builder)
    this.registerPlugin({
      type: 'PERMISSION',
      label: 'Role & Permission Policy',
      description: 'Reusable RBAC/ABAC access blueprint covering capabilities, module CRUD, row scope, field masking, and AI guardrails',
      iconName: 'Shield',
      targetBuilderRoute: '/workspace/settings/platform-modules/roles-library',
      renderPreview: (_artifact) => null
    });

    // 20. TEST_SUITE (Test Studio & QA Hub)
    this.registerPlugin({
      type: 'TEST_SUITE',
      label: 'Automated Test Suite & Deploy Gate',
      description: 'End-to-end UI, workflow, validation, and UAT test cases bundled with the solution across DEV → QA → UAT → PROD',
      iconName: 'FlaskConical',
      targetBuilderRoute: '/workspace/settings/testing',
      renderPreview: (_artifact) => null
    });
  }
}

export const solutionArtifactRegistry = new SolutionArtifactRegistryManager();
