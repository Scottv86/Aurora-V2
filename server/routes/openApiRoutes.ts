import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';

const router = Router();

// GET /api/docs/openapi.json - Dynamically generates OpenAPI 3.1 specification for tenant custom modules
router.get('/openapi.json', async (req: TenantRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    const db = req.db || globalPrisma;

    const tenant = await db.tenant.findUnique({
      where: { id: tenantId }
    }).catch(() => null);

    const tenantName = tenant?.name || 'Aurora Enterprise Platform';
    const modules = await db.module.findMany({
      where: { tenantId }
    }).catch(() => []);

    const okResp = { '200': { description: 'Successful response' } };
    const createdResp = { '201': { description: 'Resource created' } };

    const paths: Record<string, any> = {
      // Core Data & Modules
      '/api/data/modules': {
        get: { summary: 'List Custom Modules', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Custom Module', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/modules/{id}': {
        get: { summary: 'Get Custom Module', tags: ['Core Data & Modules'], responses: okResp },
        put: { summary: 'Update Custom Module', tags: ['Core Data & Modules'], responses: okResp },
        delete: { summary: 'Delete Custom Module', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/data/modules/{id}/dependencies': {
        get: { summary: 'Analyze Module Dependencies & Record Impact', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/data/modules/{id}/schema': {
        get: { summary: 'Get Module JSON Schema (Draft 2020-12)', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/data/modules/{id}/duplicate': {
        post: { summary: 'Duplicate Custom Module', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/modules/{id}/export': {
        get: { summary: 'Export Portable Module Schema Bundle', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/data/modules/import': {
        post: { summary: 'Import Portable Module Schema Bundle', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/modules/{id}/fields': {
        post: { summary: 'Add Field to Module Schema', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/modules/{id}/fields/{fieldId}': {
        patch: { summary: 'Update Module Field Definition', tags: ['Core Data & Modules'], responses: okResp },
        delete: { summary: 'Delete Module Field (with ?force=true guard)', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/studio-lifecycle/module/{id}/preflight': {
        post: { summary: 'Run Module Preflight Diff & Test Studio Deploy Gates', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/studio-lifecycle/module/{id}/versions': {
        get: { summary: 'List Module Studio Lifecycle Versions', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Immutable Module Version Snapshot', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/studio-lifecycle/module/{id}/deploy': {
        post: { summary: 'Deploy or Schedule Module Version', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/studio-lifecycle/module/{id}/rollback': {
        post: { summary: 'Roll Back Module to Previous Version', tags: ['Core Data & Modules'], responses: okResp },
      },
      // Workspace Pages
      '/api/pages': {
        get: { summary: 'List Workspace Pages', tags: ['Workspace Pages'], responses: okResp },
        post: { summary: 'Create Workspace Page', tags: ['Workspace Pages'], responses: createdResp },
      },
      '/api/pages/{id}': {
        get: { summary: 'Get Workspace Page', tags: ['Workspace Pages'], responses: okResp },
        put: { summary: 'Update Workspace Page', tags: ['Workspace Pages'], responses: okResp },
        patch: { summary: 'Patch Workspace Page', tags: ['Workspace Pages'], responses: okResp },
        delete: { summary: 'Delete Workspace Page (Soft Delete)', tags: ['Workspace Pages'], responses: okResp },
      },
      '/api/pages/{id}/duplicate': {
        post: { summary: 'Duplicate Workspace Page', tags: ['Workspace Pages'], responses: createdResp },
      },
      '/api/pages/{id}/set-home': {
        post: { summary: 'Set Default Workspace Home Page', tags: ['Workspace Pages'], responses: okResp },
      },
      '/api/pages/{id}/dependencies': {
        get: { summary: 'Inspect Page Dependencies (Where Used)', tags: ['Workspace Pages'], responses: okResp },
      },
      // Content Studio & Document Generation
      '/api/content/templates': {
        get: {
          summary: 'List Content Templates',
          tags: ['Content Studio'],
          parameters: [
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['email', 'letter', 'page', 'message'] } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'moduleId', in: 'query', schema: { type: 'string' } },
          ],
          responses: okResp,
        },
        post: { summary: 'Create or Upsert Content Template', tags: ['Content Studio'], responses: createdResp },
      },
      '/api/content/templates/{id}': {
        get: { summary: 'Get Content Template', tags: ['Content Studio'], responses: okResp },
        patch: { summary: 'Update Content Template', tags: ['Content Studio'], responses: okResp },
        delete: { summary: 'Delete Content Template', tags: ['Content Studio'], responses: okResp },
      },
      '/api/content/templates/{id}/duplicate': {
        post: { summary: 'Duplicate Content Template', tags: ['Content Studio'], responses: createdResp },
      },
      '/api/content/templates/{id}/dependencies': {
        get: { summary: 'Inspect Content Template Dependencies (Where Used)', tags: ['Content Studio'], responses: okResp },
      },
      '/api/content/templates/{id}/render': {
        post: { summary: 'Render Content Template (Stateless HTML/Text)', tags: ['Content Studio'], responses: okResp },
      },
      '/api/content/templates/{id}/generate': {
        post: { summary: 'Render & Persist Generated Document', tags: ['Content Studio'], responses: createdResp },
      },
      '/api/content/templates/{id}/send-test': {
        post: { summary: 'Send Test Email from Content Template', tags: ['Content Studio'], responses: okResp },
      },
      '/api/content/documents': {
        get: { summary: 'List Generated Documents', tags: ['Content Studio'], responses: okResp },
      },
      '/api/content/documents/{id}': {
        get: { summary: 'Get Generated Document', tags: ['Content Studio'], responses: okResp },
        delete: { summary: 'Delete Generated Document', tags: ['Content Studio'], responses: okResp },
      },
      // Workspace Menus
      '/api/menus': {
        get: { summary: 'List All Tenant Menus, Overrides & Seat Impact Counts', tags: ['Workspace Menus'], responses: okResp },
      },
      '/api/menus/resolved': {
        get: {
          summary: 'Resolve Effective Menu for Authenticated User or Simulated Scope',
          tags: ['Workspace Menus'],
          parameters: [
            { name: 'userId', in: 'query', schema: { type: 'string' } },
            { name: 'roleId', in: 'query', schema: { type: 'string' } },
            { name: 'teamId', in: 'query', schema: { type: 'string' } },
            { name: 'positionId', in: 'query', schema: { type: 'string' } },
          ],
          responses: okResp,
        },
      },
      '/api/menus/health': {
        get: { summary: 'Audit All Menus for Broken or Orphaned Links', tags: ['Workspace Menus'], responses: okResp },
      },
      '/api/menus/apps': {
        get: { summary: 'List Switchable App Menu Profiles Accessible to Current User', tags: ['Workspace Menus'], responses: okResp },
      },
      '/api/menus/analytics': {
        get: { summary: 'Get Menu Usage Click Analytics & Zero-Click Unused Items', tags: ['Workspace Menus'], responses: okResp },
      },
      '/api/menus/analytics/track': {
        post: { summary: 'Track a Workspace Navigation Item Click Event', tags: ['Workspace Menus'], responses: okResp },
      },
      '/api/menus/{scopeType}/{scopeId}': {
        put: {
          summary: 'Update Menu for a Specific Scope (default, app, role, team, position, user)',
          tags: ['Workspace Menus'],
          parameters: [
            { name: 'scopeType', in: 'path', required: true, schema: { type: 'string', enum: ['default', 'app', 'role', 'team', 'position', 'user'] } },
            { name: 'scopeId', in: 'path', required: false, schema: { type: 'string' } },
          ],
          responses: okResp,
        },
        delete: {
          summary: 'Reset / Remove a Targeted Menu Override or App Profile',
          tags: ['Workspace Menus'],
          parameters: [
            { name: 'scopeType', in: 'path', required: true, schema: { type: 'string', enum: ['app', 'role', 'team', 'position', 'user'] } },
            { name: 'scopeId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: okResp,
        },
      },
      '/api/data/records': {
        get: {
          summary: 'List Records',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'moduleId', in: 'query', schema: { type: 'string' } }],
          responses: okResp,
        },
        post: { summary: 'Create Record', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/records/bulk': {
        post: { summary: 'Bulk Create Records (Atomic)', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/people-organisations': {
        get: {
          summary: 'List People & Organisations',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
          ],
          responses: okResp,
        },
        post: { summary: 'Create Person or Organisation', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/taxonomies': {
        get: { summary: 'List Taxonomies', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Taxonomy Item', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/global-lists': {
        get: { summary: 'List Global Lists', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Global List', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/global-lists/{id}': {
        get: {
          summary: 'Get Global List and Items (Effective Dating & History)',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'includeHistory', in: 'query', schema: { type: 'boolean' } },
            { name: 'includeScheduled', in: 'query', schema: { type: 'boolean' } },
            { name: 'asOf', in: 'query', schema: { type: 'string', format: 'date-time' } },
          ],
          responses: okResp,
        },
        delete: {
          summary: 'Delete Global List (Move to Recycling Bin)',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/global-lists/{id}/save': {
        put: {
          summary: 'Atomically Save Global List Schema, Governance Config & Rows (SCD Type 2)',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/global-lists/{id}/items/{lineageId}/timeline': {
        get: {
          summary: 'Get SCD Type 2 Row Version Timeline',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'lineageId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: okResp,
        },
      },
      '/api/global-lists/{id}/dependencies': {
        get: {
          summary: 'Get Where Used Dependencies for Global List',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/global-lists/{id}/items/{itemId}/schedule-replacement': {
        post: {
          summary: 'Schedule Future Effective-Dated Row Replacement',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: createdResp,
        },
      },
      '/api/global-lists/{id}/duplicate': {
        post: {
          summary: 'Duplicate Global List',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: createdResp,
        },
      },
      '/api/global-lists/{id}/items/{itemId}/restore': {
        post: {
          summary: 'Restore Retired Global List Row Version',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: okResp,
        },
      },
      '/api/global-lists/{id}/sync-connector': {
        post: {
          summary: 'Sync Global List from Bound Connector / JSON / CSV Feed',
          tags: ['Core Data & Modules'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/documents': {
        get: { summary: 'List Enterprise Documents', tags: ['Core Data & Modules'], responses: okResp },
      },
      '/api/documents/upload': {
        post: { summary: 'Upload Document', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/data/knowledge': {
        get: {
          summary: 'Search Knowledge Base Articles',
          tags: ['Core Data & Modules'],
          parameters: [
            { name: 'query', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
          ],
          responses: okResp,
        },
        post: { summary: 'Upsert Knowledge Base Article', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/notes': {
        get: { summary: 'List Notes', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Note', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/reminders': {
        get: { summary: 'List Reminders', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Reminder', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/calculations': {
        get: { summary: 'List Calculations', tags: ['Core Data & Modules'], responses: okResp },
        post: { summary: 'Create Calculation', tags: ['Core Data & Modules'], responses: createdResp },
      },
      '/api/trash': {
        get: { summary: 'List Recycling Bin Items', tags: ['Core Data & Modules'], responses: okResp },
      },

      // Commerce & Finance
      '/api/pricing-catalog': {
        get: {
          summary: 'List Pricing Catalog Items',
          tags: ['Commerce & Finance'],
          parameters: [
            { name: 'code', in: 'query', schema: { type: 'string' } },
            { name: 'type', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
          ],
          responses: okResp,
        },
        post: { summary: 'Create Pricing Catalog Item', tags: ['Commerce & Finance'], responses: createdResp },
      },
      '/api/finance/accounts': {
        get: { summary: 'List Chart of Accounts', tags: ['Commerce & Finance'], responses: okResp },
        post: { summary: 'Create Ledger Account', tags: ['Commerce & Finance'], responses: createdResp },
      },
      '/api/finance/journals': {
        get: { summary: 'List Journal Entries', tags: ['Commerce & Finance'], responses: okResp },
        post: { summary: 'Post Manual Journal', tags: ['Commerce & Finance'], responses: createdResp },
      },
      '/api/finance/reports/trial-balance': {
        get: { summary: 'Generate Trial Balance', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/finance/reports/profit-and-loss': {
        get: { summary: 'Generate Profit & Loss Statement', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/finance/reports/balance-sheet': {
        get: { summary: 'Generate Balance Sheet', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/invoices': {
        get: { summary: 'List Financial Invoices and Bills', tags: ['Commerce & Finance'], responses: okResp },
        post: { summary: 'Create an Invoice', tags: ['Commerce & Finance'], responses: createdResp },
      },
      '/api/invoices/wip/unbilled': {
        get: { summary: 'List Unbilled Timesheet WIP', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/transactions': {
        get: { summary: 'List Universal Transactions', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/inventory/status': {
        get: { summary: 'Perpetual Inventory Status', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/pos/registers': {
        get: { summary: 'List POS Registers', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/vouchers': {
        get: { summary: 'List Vouchers & Gift Cards', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/rma/requests': {
        get: { summary: 'List RMA Return Requests', tags: ['Commerce & Finance'], responses: okResp },
        post: { summary: 'Create RMA Return Request', tags: ['Commerce & Finance'], responses: createdResp },
      },
      '/api/reconciliation/lines': {
        get: { summary: 'List Bank Statement Lines', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/payment-gateways/connections': {
        get: { summary: 'List Payment Gateway Connections', tags: ['Commerce & Finance'], responses: okResp },
      },
      '/api/billing/usage': {
        get: { summary: 'Tenant Platform Usage & Quotas', tags: ['Commerce & Finance'], responses: okResp },
      },

      // Workforce, HR & Scheduling
      '/api/members': {
        get: { summary: 'List Workforce Personnel & AI Agents', tags: ['Workforce & HR'], responses: okResp },
      },
      '/api/teams': {
        get: { summary: 'List Teams', tags: ['Workforce & HR'], responses: okResp },
        post: { summary: 'Create Team', tags: ['Workforce & HR'], responses: createdResp },
      },
      '/api/positions': {
        get: { summary: 'List Org-Chart Positions', tags: ['Workforce & HR'], responses: okResp },
        post: { summary: 'Create Position', tags: ['Workforce & HR'], responses: createdResp },
      },
      '/api/scheduling': {
        get: { summary: 'Fetch Scheduling State & Resource Pools', tags: ['Workforce & HR'], responses: okResp },
      },
      '/api/scheduling/bookings': {
        post: { summary: 'Create Resource Booking', tags: ['Workforce & HR'], responses: createdResp },
      },
      '/api/platform/operating-calendars': {
        get: { summary: 'Fetch Operating Calendars', tags: ['Workforce & HR'], responses: okResp },
      },

      // Service Desk & Communications
      '/api/service-desk/sessions': {
        get: { summary: 'List Service Desk Sessions', tags: ['Service Desk & Comms'], responses: okResp },
        post: { summary: 'Create Service Desk Session', tags: ['Service Desk & Comms'], responses: createdResp },
      },
      '/api/inbox/threads': {
        get: { summary: 'List Unified Inbox Email Threads', tags: ['Service Desk & Comms'], responses: okResp },
      },
      '/api/inbox/send': {
        post: { summary: 'Send Outbound Email', tags: ['Service Desk & Comms'], responses: okResp },
      },
      '/api/chat/channels': {
        get: { summary: 'List Team Chat Channels & DMs', tags: ['Service Desk & Comms'], responses: okResp },
        post: { summary: 'Create Team Chat Channel', tags: ['Service Desk & Comms'], responses: createdResp },
      },

      // Automation, Workflows & Governance
      '/api/automations': {
        get: { summary: 'List Automations', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create Automation', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/automations/{id}': {
        get: { summary: 'Get Automation by ID', tags: ['Automation & Governance'], responses: okResp },
        put: { summary: 'Update Automation', tags: ['Automation & Governance'], responses: okResp },
        delete: { summary: 'Delete Automation', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/{id}/publish': {
        post: { summary: 'Publish Automation Version', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/{id}/trigger': {
        post: { summary: 'Trigger Automation Execution', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/{id}/simulate': {
        post: { summary: 'Dry-Run Simulate Automation', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/{id}/runs': {
        get: { summary: 'List Automation Runs', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/runs/{runId}': {
        get: { summary: 'Inspect Automation Run', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/runs/{runId}/replay': {
        post: { summary: 'Replay Historical Automation Run', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/automations/queue': {
        get: { summary: 'List Durable Job Queue & Dead-Letter Queue', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/quarantine': {
        get: { summary: 'List Quarantined Payloads', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/quarantine/{id}/release': {
        post: { summary: 'Release Quarantined Payload', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/automations/quarantine/{id}/reject': {
        post: { summary: 'Reject Quarantined Payload', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows': {
        get: { summary: 'List Workflows', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create Workflow', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/workflows/{id}': {
        get: { summary: 'Get Workflow by ID', tags: ['Automation & Governance'], responses: okResp },
        put: { summary: 'Update Workflow', tags: ['Automation & Governance'], responses: okResp },
        delete: { summary: 'Delete Workflow', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/{id}/publish': {
        post: { summary: 'Publish Workflow Version', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/{id}/trigger': {
        post: { summary: 'Trigger Workflow Execution', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/workflows/{id}/simulate': {
        post: { summary: 'Dry-Run Simulate Workflow', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/{id}/runs': {
        get: { summary: 'List Workflow Run History', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/runs/{runId}': {
        get: { summary: 'Inspect Workflow Run', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/runs/{runId}/transition': {
        post: { summary: 'Transition Workflow Run Stage', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/runs/{runId}/resume': {
        post: { summary: 'Resume Paused Workflow Run', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/runs/{runId}/cancel': {
        post: { summary: 'Cancel Active Workflow Run', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/workflows/runs/{runId}/replay': {
        post: { summary: 'Replay Historical Workflow Run', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/public/webhooks/workflows/{workflowId}': {
        post: { summary: 'Inbound Signed Webhook Trigger for Workflow', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/api-keys': {
        get: { summary: 'List Tenant Developer API Keys', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create Scoped Developer API Key', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/approvals': {
        get: {
          summary: 'List Pending Executive Approvals',
          description: 'Fetches unified approval items across Workflows, Invoices, Leave Requests, and RMAs.',
          tags: ['Automation & Governance'],
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', default: 'PENDING' } },
            { name: 'category', in: 'query', schema: { type: 'string', default: 'ALL' } },
          ],
          responses: okResp,
        },
      },
      '/api/queues': {
        get: { summary: 'List Work Distribution Queues (supports ?status, ?moduleId, ?search)', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create or Upsert Work Queue (Admin / Developer)', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/queues/{id}': {
        get: { summary: 'Get Work Queue by ID or Slug', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        put: { summary: 'Update Work Queue & Snapshot Version (Admin / Developer)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        delete: { summary: 'Delete Work Queue with Dependency Guard (Admin / Developer)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/status': {
        patch: { summary: 'Update Work Queue Status (DRAFT, PUBLISHED, ARCHIVED)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/items': {
        get: { summary: 'Evaluate & Paginate Queue Records with Live SLA Status', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/metrics': {
        get: { summary: 'Get Real-Time Queue Telemetry (Depth, SLA Breaches, Avg Wait)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/enqueue': {
        post: { summary: 'Route a Record into a Work Queue & Apply Push Routing', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/claim-next': {
        post: { summary: 'Atomically Claim Next Highest-Priority Unassigned Queue Item', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/dependencies': {
        get: { summary: 'Inspect Where-Used Dependencies for Work Queue', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/versions': {
        get: { summary: 'List Version History for Work Queue', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/queues/{id}/rollback': {
        post: { summary: 'Restore Work Queue to a Previous Version (Admin / Developer)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/validations': {
        get: { summary: 'List Rules (supports ?moduleId, ?status, ?scope)', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create Rule (Admin)', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/validations/{id}': {
        get: { summary: 'Get Rule by ID', tags: ['Automation & Governance'], responses: okResp },
        put: { summary: 'Update Rule & Snapshot Version (Admin)', tags: ['Automation & Governance'], responses: okResp },
        delete: { summary: 'Delete Rule with Dependency Guard (Admin)', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/dependencies': {
        get: { summary: 'Inspect Where-Used Dependencies for Rule', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/evaluate': {
        post: { summary: 'Headlessly Evaluate JSON Payload Against Rule (with Trace)', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/evaluate-module/{moduleId}': {
        post: { summary: 'Dry-Run Validate Payload Against All Active Module + Global Rules', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/versions': {
        get: { summary: 'List Version History for Rule', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/rollback': {
        post: { summary: 'Restore Rule to a Previous Version (Admin)', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/scan-records': {
        post: { summary: 'Bulk Dry-Run Scan Existing Module Records Against Rule', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/analytics': {
        get: { summary: 'Get Rule Violation Analytics & Recent Activity Feed', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/call/{slug}': {
        post: { summary: 'Invoke a Reusable Callable Rule (UDF) by Slug', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/validations/{id}/sweep': {
        post: { summary: 'Run Scheduled Compliance Sweep Across Module Records (Admin)', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/connectors': {
        get: { summary: 'List Connector Registry & Tenant Activations', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/connectors/custom': {
        post: { summary: 'Create Custom Declarative HTTP Connector', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/connectors/parse-curl': {
        post: { summary: 'Parse cURL Command into Declarative Connector Draft', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/connectors/import-openapi': {
        post: { summary: 'Import OpenAPI 3.x / Swagger 2.0 Specification', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/connectors/{id}': {
        get: { summary: 'Get Connector Details & Activation', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        put: { summary: 'Update Custom Connector Endpoint, Auth, Retry Policy & Schema', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        delete: { summary: 'Delete Custom Connector or Disconnect Official Connector', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/activate': {
        post: { summary: 'Activate Connector for Tenant', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/deactivate': {
        post: { summary: 'Deactivate Connector for Tenant', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/toggle': {
        post: { summary: 'Toggle Connector Activation Status', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/config': {
        put: { summary: 'Store or Rotate Encrypted Connector Credentials', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/secrets/{secretKey}': {
        delete: { summary: 'Revoke Single Encrypted Credential Key', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'secretKey', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/dependencies': {
        get: { summary: 'Inspect Where Used Dependencies for Connector', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/connectors/{id}/logs': {
        get: { summary: 'Fetch Redacted Connector Execution Logs (Admin)', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'status', in: 'query', schema: { type: 'string', enum: ['SUCCESS', 'ERROR'] } }], responses: okResp },
      },
      '/api/nexus-proxy/execute': {
        post: { summary: 'Execute Authenticated External Call via Aurora Server Proxy', tags: ['Automation & Governance'], responses: okResp },
      },
      '/api/webhooks': {
        get: { summary: 'List Outbound Webhook Subscriptions', tags: ['Automation & Governance'], responses: okResp },
        post: { summary: 'Create Outbound Webhook Subscription (HMAC-SHA256)', tags: ['Automation & Governance'], responses: createdResp },
      },
      '/api/webhooks/{id}': {
        put: { summary: 'Update Outbound Webhook Subscription', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        delete: { summary: 'Delete Outbound Webhook Subscription', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/webhooks/{id}/rotate-secret': {
        post: { summary: 'Rotate HMAC-SHA256 Webhook Signing Secret', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/webhooks/{id}/test': {
        post: { summary: 'Send Live Signed Test Webhook Event', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/webhooks/{id}/deliveries': {
        get: { summary: 'List Outbound Webhook Delivery Logs', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/webhooks/{id}/deliveries/{logId}/replay': {
        post: { summary: 'Replay Failed or Previous Webhook Delivery', tags: ['Automation & Governance'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'logId', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/audit/feed': {
        get: { summary: 'Tenant Activity Feed', tags: ['Automation & Governance'], responses: okResp },
      },

      // Analytics, Reports & Search
      '/api/reports': {
        get: { summary: 'List Reports', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create Report', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/reports/execute': {
        post: { summary: 'Execute Ad-Hoc Report Configuration', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/reports/ai-builder': {
        post: { summary: 'Generate Report via Aurora AI', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/reports/{id}': {
        get: { summary: 'Get Report by ID', tags: ['Analytics & Search'], responses: okResp },
        put: { summary: 'Update Report', tags: ['Analytics & Search'], responses: okResp },
        delete: { summary: 'Delete Report', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/reports/{id}/duplicate': {
        post: { summary: 'Duplicate Report into Draft', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/reports/{id}/execute': {
        post: { summary: 'Execute Saved Report with Filters & Date Range', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/reports/{id}/export': {
        post: { summary: 'Export Report Data (CSV or JSON)', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/reports/{id}/dependencies': {
        get: { summary: 'Get Report Dependencies (Where Used)', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches': {
        get: { summary: 'List Saved Searches (supports ?includeDrafts=true for admins)', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create or Update Saved Search (Admin)', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/searches/{id}': {
        get: { summary: 'Get Saved Search by ID or Slug', tags: ['Analytics & Search'], responses: okResp },
        delete: { summary: 'Delete Saved Search (Admin)', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/{id}/dependencies': {
        get: { summary: 'Inspect Where-Used Dependencies for Saved Search', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/{id}/presets': {
        get: { summary: 'List Personal & Team-Shared Presets for Saved Search', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create Personal or Team-Shared Preset for Saved Search', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/searches/{id}/presets/{presetId}': {
        delete: { summary: 'Delete Saved Search Preset', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/{id}/alerts': {
        get: { summary: 'List Alert Subscriptions for Saved Search', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create or Update Saved Search Alert Subscription', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/searches/{id}/alerts/{alertId}/test': {
        post: { summary: 'Evaluate & Test Saved Search Alert Subscription Now', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/{id}/alerts/{alertId}': {
        delete: { summary: 'Delete Saved Search Alert Subscription', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/execute': {
        post: { summary: 'Execute Parameterized Search (Modules or Query Studio Saved Query) with RBAC, RLS, Synonyms, Ranking, Full-Set KPIs & Field Aliases', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/compile': {
        post: { summary: 'Compile Visual Search Config to Preview SQL', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/searches/bulk-update': {
        post: { summary: 'Bulk Update Record Status from Search Results (Admin)', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/query-explorer/schema': {
        get: { summary: 'Introspect Queryable Schema (Tables, Flattened Modules & Foreign Keys)', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/query-explorer/query': {
        post: { summary: 'Execute Ad-Hoc Read-Only SQL Query', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/query-explorer/referenced-record': {
        get: { summary: 'Resolve Foreign-Key Referenced Record', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries': {
        get: { summary: 'List Saved Queries', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create or Update Saved Query', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/saved-queries/{id}': {
        get: { summary: 'Get Saved Query by ID or Slug', tags: ['Analytics & Search'], responses: okResp },
        put: { summary: 'Update Saved Query', tags: ['Analytics & Search'], responses: okResp },
        delete: { summary: 'Delete Saved Query', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/{id}/execute': {
        post: { summary: 'Execute Saved Query with Parameters, RBAC & Caching', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/{id}/dependencies': {
        get: { summary: 'Inspect Downstream Where-Used Dependencies for Saved Query', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/{id}/versions': {
        get: { summary: 'List Saved Query Version Snapshots', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/{id}/versions/{versionId}/restore': {
        post: { summary: 'Restore Saved Query Version Snapshot', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/{id}/history': {
        get: { summary: 'Get Saved Query Execution History', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/snippets': {
        get: { summary: 'List Reusable SQL Snippets', tags: ['Analytics & Search'], responses: okResp },
        post: { summary: 'Create Reusable SQL Snippet', tags: ['Analytics & Search'], responses: createdResp },
      },
      '/api/saved-queries/snippets/{snippetId}': {
        delete: { summary: 'Delete Reusable SQL Snippet', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/compile-visual': {
        post: { summary: 'Compile Visual Query Config to Preview SQL', tags: ['Analytics & Search'], responses: okResp },
      },
      '/api/saved-queries/test-connector': {
        post: { summary: 'Test Unsaved External Connector Query', tags: ['Analytics & Search'], responses: okResp },
      },

      // Builders, Portals & Branding
      '/api/sites': {
        get: { summary: 'List Sites & Customer Portals', tags: ['Builders & Portals'], responses: okResp },
        post: { summary: 'Create Site', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/sites/{id}': {
        get: { summary: 'Get Site Definition & Configs', tags: ['Builders & Portals'], responses: okResp },
        put: { summary: 'Update Site Definition & Configs', tags: ['Builders & Portals'], responses: okResp },
        delete: { summary: 'Move Site to Recycling Bin (Soft Delete)', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/status': {
        patch: { summary: 'Update Site Status (active, draft, offline)', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/publish': {
        post: { summary: 'Publish Site Live', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/unpublish': {
        post: { summary: 'Take Live Site Offline', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/duplicate': {
        post: { summary: 'Duplicate Site as Draft', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/sites/{id}/dependencies': {
        get: { summary: 'Inspect Site Dependencies & Active Chat Sessions', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/analytics': {
        get: { summary: 'Get Site Telemetry & Page Analytics', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/submissions': {
        get: { summary: 'List Form Submissions Collected on Site', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/pages': {
        get: { summary: 'List Site Pages', tags: ['Builders & Portals'], responses: okResp },
        post: { summary: 'Add Page to Site', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/sites/{id}/pages/{pageId}': {
        put: { summary: 'Update Site Page & Widgets', tags: ['Builders & Portals'], responses: okResp },
        delete: { summary: 'Delete Site Page', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/navigation': {
        put: { summary: 'Update Site Navigation Links', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/domain/status': {
        get: { summary: 'Check Custom Domain DNS & SSL Status', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/domain/verify': {
        post: { summary: 'Verify Custom Domain DNS Records', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/sites/{id}/export-mobile-bundle': {
        post: { summary: 'Export Mobile App Wrapper Manifest', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/public/sites/{id}': {
        get: { summary: 'Headless Public Site Read (Sanitized)', tags: ['Builders & Portals'], security: [], responses: okResp },
      },
      '/api/public/sites/{id}/pages/{pageSlug}': {
        get: { summary: 'Headless Public Site Page Read', tags: ['Builders & Portals'], security: [], responses: okResp },
      },
      '/api/public/sites/{id}/sitemap.xml': {
        get: { summary: 'Auto-Generated Public Site XML Sitemap', tags: ['Builders & Portals'], security: [], responses: okResp },
      },
      '/api/public/sites/{id}/kb': {
        get: { summary: 'Search Public Knowledge Base Articles for Site', tags: ['Builders & Portals'], security: [], responses: okResp },
      },
      '/api/forms': {
        get: { summary: 'List Forms', tags: ['Builders & Portals'], responses: okResp },
        post: { summary: 'Create Form', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/forms/{id}': {
        get: { summary: 'Get Form Definition', tags: ['Builders & Portals'], responses: okResp },
        put: { summary: 'Update Form Definition', tags: ['Builders & Portals'], responses: okResp },
        delete: { summary: 'Delete Form', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/forms/{id}/impact': {
        get: { summary: 'Analyze Form Dependencies & Impact', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/forms/{id}/submissions': {
        get: { summary: 'List Form Submissions & Drafts', tags: ['Builders & Portals'], responses: okResp },
        post: { summary: 'Submit Form Programmatically (Authenticated)', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/forms/{id}/submissions/export': {
        get: { summary: 'Export Form Submissions (CSV / JSON)', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/forms/{id}/analytics': {
        get: { summary: 'Get Form Conversion Funnel & Analytics', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/forms/{id}/validate': {
        post: { summary: 'Dry-Run Validate Form Payload', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/forms/{id}/prefill-token': {
        post: { summary: 'Mint Signed Form Prefill & Record-Update Token', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/forms/{id}/drafts/{token}': {
        delete: { summary: 'Delete Saved Form Draft', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/public/forms/{formId}': {
        get: { summary: 'Fetch Sanitized Public Form Schema & Brand', tags: ['Public Intake'], security: [], responses: okResp },
      },
      '/api/public/forms/{formId}/submit': {
        post: { summary: 'Submit Public Form Entry', tags: ['Public Intake'], security: [], responses: createdResp },
      },
      '/api/public/forms/{formId}/drafts': {
        post: { summary: 'Save Public Form Draft', tags: ['Public Intake'], security: [], responses: createdResp },
      },
      '/api/public/forms/{formId}/drafts/{token}': {
        get: { summary: 'Resume Public Form Draft', tags: ['Public Intake'], security: [], responses: okResp },
      },
      '/api/public/forms/{formId}/upload': {
        post: { summary: 'Upload Screened Public Form Attachment', tags: ['Public Intake'], security: [], responses: createdResp },
      },
      '/api/public/forms/{formId}/track/{customerRef}': {
        get: { summary: 'Track Public Form Submission Status', tags: ['Public Intake'], security: [], responses: okResp },
      },
      '/api/public/webhooks/{automationId}': {
        post: {
          summary: 'Inbound Public Automation Webhook',
          tags: ['Builders & Portals'],
          security: [],
          parameters: [{ name: 'automationId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/solutions': {
        get: { summary: 'List Solution Studio Blueprints', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/brand-kits': {
        get: { summary: 'List Brand Kits', tags: ['Builders & Portals'], responses: okResp },
        post: { summary: 'Create Brand Kit', tags: ['Builders & Portals'], responses: createdResp },
      },
      '/api/brand-kits/{id}': {
        get: {
          summary: 'Get Brand Kit by ID',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
        put: {
          summary: 'Update Brand Kit',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
        delete: {
          summary: 'Soft-Delete Brand Kit (Recycling Bin)',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/brand-kits/{id}/set-default': {
        post: {
          summary: 'Set Brand Kit as Tenant Default',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/brand-kits/{id}/usage': {
        get: {
          summary: 'Get Brand Kit Usage (Sites & Workspaces)',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/brand-kits/{id}/reassign-sites': {
        post: {
          summary: 'Bulk-Reassign Sites to Another Brand Kit',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/brand-kits/{id}/sync-signature': {
        post: {
          summary: 'Sync Brand Kit Email Signature to Inbox Settings',
          tags: ['Builders & Portals'],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: okResp,
        },
      },
      '/api/brand-kits/import-from-url': {
        post: { summary: 'Import Brand Tokens & Assets from Website URL', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/brand-kits/generate-palette': {
        post: { summary: 'Generate AI Brand Palette, Typography & Voice', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/brand-kits/generate-logo': {
        post: { summary: 'Generate AI Brand Logo Concepts', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/brand-kits/test-voice': {
        post: { summary: 'Test Brand Voice & Tone on Sample Copy', tags: ['Builders & Portals'], responses: okResp },
      },
      '/api/templates': {
        get: { summary: 'Search Template Registry', tags: ['Builders & Portals'], responses: okResp },
      },

      // AI, Agents & Security
      '/api/ai/config': {
        get: { summary: 'Get AI Model Configuration & Tiers', tags: ['AI & Security'], responses: okResp },
      },
      '/api/ai/keys': {
        get: { summary: 'List BYOK AI Provider Keys', tags: ['AI & Security'], responses: okResp },
      },
      '/api/ai/governance': {
        get: { summary: 'Get AI Feature Governance Defaults', tags: ['AI & Security'], responses: okResp },
      },
      '/api/agents': {
        get: { summary: 'List Workspace AI Agents', tags: ['AI & Security'], responses: okResp },
        post: { summary: 'Create AI Agent (Admin / Developer)', tags: ['AI & Security'], responses: createdResp },
      },
      '/api/agents/{id}': {
        get: { summary: 'Get AI Agent Blueprint', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        patch: { summary: 'Update AI Agent Blueprint', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
        delete: { summary: 'Delete AI Agent & Linked Workforce Seat', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/agents/{id}/run': {
        post: { summary: 'Execute AI Agent via Unified AI Engine', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/agents/{id}/runs': {
        get: { summary: 'Get AI Agent Execution Audit Logs & Metrics', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/agents/{id}/dependencies': {
        get: { summary: 'Inspect Where-Used Dependencies for AI Agent', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/agents/{id}/evals/run': {
        post: { summary: 'Run Automated Eval & Regression Suite for AI Agent', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/agents/discover-mcp': {
        post: { summary: 'Discover Tools from External MCP Server', tags: ['AI & Security'], responses: okResp },
      },
      '/api/agents/{id}/approvals/{approvalId}/resume': {
        post: { summary: 'Approve Paused Action & Resume AI Agent Run', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'approvalId', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/public/agents/{id}/chat': {
        post: { summary: 'Public Portal Widget Chat Endpoint for Published AI Agent', tags: ['AI & Security'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: okResp },
      },
      '/api/antigravity/sessions': {
        get: { summary: 'List Antigravity Agent Sessions', tags: ['AI & Security'], responses: okResp },
        post: { summary: 'Create Agent Session', tags: ['AI & Security'], responses: createdResp },
      },
      '/api/antigravity/scheduled-tasks': {
        get: { summary: 'List Scheduled Agent Tasks', tags: ['AI & Security'], responses: okResp },
      },
      '/api/digital-twin/config': {
        get: { summary: 'Get Digital Twin Configuration', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/catalog': {
        get: { summary: 'Get Authoritative Capabilities, AI Features & SoD Rules Catalog', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups': {
        get: { summary: 'List Roles (RBAC Permission Groups)', tags: ['AI & Security'], responses: okResp },
        post: { summary: 'Create a Role', tags: ['AI & Security'], responses: createdResp },
      },
      '/api/permissions/groups/{id}': {
        get: { summary: 'Get a Role by ID', tags: ['AI & Security'], responses: okResp },
        patch: { summary: 'Update a Role and its policies', tags: ['AI & Security'], responses: okResp },
        delete: { summary: 'Delete a Role', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/{id}/clone': {
        post: { summary: 'Clone a Role as a DRAFT copy', tags: ['AI & Security'], responses: createdResp },
      },
      '/api/permissions/groups/{id}/export': {
        get: { summary: 'Export Role Policy Bundle (JSON)', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/import': {
        post: { summary: 'Import Role Policy Bundle (JSON)', tags: ['AI & Security'], responses: createdResp },
      },
      '/api/permissions/groups/{id}/dependencies': {
        get: { summary: 'Inspect Role Dependencies (Members, Child Roles, Modules, KPIs, Portals)', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/{id}/simulate': {
        post: { summary: 'Simulate Effective Role Permissions', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/{id}/members': {
        get: { summary: 'List Members Assigned to a Role', tags: ['AI & Security'], responses: okResp },
        post: { summary: 'Assign Member, Team, or Position to a Role (with optional JIT expiration & scope)', tags: ['AI & Security'], responses: okResp },
        put: { summary: 'Bulk Replace Role Membership List (HRIS/IdP Sync)', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/{id}/members/{memberId}': {
        delete: { summary: 'Remove Member from a Role', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/groups/{id}/audit': {
        get: { summary: 'Get Role Audit History', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/simulate-member/{memberId}': {
        post: { summary: 'Simulate Combined Effective Permissions for a Member', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/check': {
        post: { summary: 'Policy Decision Point (PDP) Permission Check', tags: ['AI & Security'], responses: okResp },
      },
      '/api/permissions/who-can': {
        post: { summary: 'Reverse Lookup: Who Can Perform Action / Capability', tags: ['AI & Security'], responses: okResp },
      },
      '/api/members/{id}/effective-permissions': {
        get: { summary: 'Get Effective Permissions for a Workforce Member', tags: ['AI & Security'], responses: okResp },
      },
      '/api/sso/config': {
        get: { summary: 'Get Enterprise SSO Configuration', tags: ['AI & Security'], responses: okResp },
      },
      '/api/sso/group-mappings': {
        get: { summary: 'List IdP Group-to-Role Mappings', tags: ['AI & Security'], responses: okResp },
        post: { summary: 'Save IdP Group-to-Role Mappings', tags: ['AI & Security'], responses: okResp },
      },
      '/api/sso/scim/v2/Groups': {
        get: { summary: 'SCIM 2.0 Role/Group Directory Listing', tags: ['AI & Security'], responses: okResp },
      },
      '/api/sso/callback/sync-groups': {
        post: { summary: 'Sync Member Roles from IdP Group Claims (SAML/OIDC)', tags: ['AI & Security'], responses: okResp },
      },
    };

    const schemas: Record<string, any> = {};

    // Generate dynamic endpoints and schemas for each custom data module (exclude Workspace Pages)
    modules.filter((mod: any) => mod.type !== 'PAGE').forEach((mod: any) => {
      const slug = mod.id;
      const modName = mod.name || 'Record';
      const safeSchemaName = `${modName.replace(/[^a-zA-Z0-9]/g, '') || 'Custom'}Record`;
      const config = (mod.config as any) || {};
      
      let fields: any[] = [];
      if (Array.isArray(config.fields)) {
        fields = config.fields;
      } else if (Array.isArray(config.schema?.fields)) {
        fields = config.schema.fields;
      } else if (Array.isArray(config.layout)) {
        fields = config.layout;
      } else if (Array.isArray(mod.schema?.fields)) {
        fields = mod.schema.fields;
      }

      const properties: Record<string, any> = {
        id: { type: 'string', description: 'Primary Unique Identifier (CUID)' },
        status: { type: 'string', default: 'active' },
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' }
      };

      const required: string[] = [];

      fields.forEach((f: any) => {
        const fieldName = f.name || f.id || f.key;
        if (!fieldName || typeof fieldName !== 'string') return;

        let fieldType = 'string';
        if (f.type === 'number' || f.type === 'currency') fieldType = 'number';
        if (f.type === 'boolean') fieldType = 'boolean';
        if (f.type === 'array' || f.type === 'multi_select' || f.type === 'tags') fieldType = 'array';

        properties[fieldName] = {
          type: fieldType,
          description: f.label || fieldName
        };

        if (f.required) required.push(fieldName);
      });

      schemas[safeSchemaName] = {
        type: 'object',
        properties,
        required
      };

      // Register Spec-Compliant OpenAPI 3.1 Module Record Endpoints (API.3)
      paths[`/api/data/modules/${slug}/records`] = {
        get: {
          summary: `List ${modName} Records`,
          description: `Query and filter records within the "${modName}" custom schema.`,
          tags: [`Module: ${modName}`],
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
            { name: 'search', in: 'query', schema: { type: 'string' } }
          ],
          responses: {
            '200': {
              description: 'Paginated records response',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      records: { type: 'array', items: { $ref: `#/components/schemas/${safeSchemaName}` } },
                      total: { type: 'integer' },
                      page: { type: 'integer' },
                      limit: { type: 'integer' }
                    }
                  }
                }
              }
            }
          }
        },
        post: {
          summary: `Create ${modName} Record`,
          description: `Inserts a new record conforming to the "${modName}" schema.`,
          tags: [`Module: ${modName}`],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: `#/components/schemas/${safeSchemaName}` }
              }
            }
          },
          responses: {
            '201': { description: 'Record Created' }
          }
        }
      };

      paths[`/api/data/modules/${slug}/records/{id}`] = {
        get: {
          summary: `Get ${modName} Record by ID`,
          tags: [`Module: ${modName}`],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Found Record' } }
        },
        put: {
          summary: `Update ${modName} Record`,
          tags: [`Module: ${modName}`],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Record Updated' } }
        },
        patch: {
          summary: `Partially Update ${modName} Record`,
          tags: [`Module: ${modName}`],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Record Patched' } }
        },
        delete: {
          summary: `Delete ${modName} Record`,
          tags: [`Module: ${modName}`],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Record Soft-Deleted' } }
        }
      };
    });

    // Register Global Metrics Semantic Layer Endpoints & Schemas
    const kpis = await globalPrisma.kpiDefinition.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true, slug: true, name: true, category: true }
    }).catch(() => []);

    const activeSlugs = kpis.map((k: any) => k.slug).filter(Boolean);

    schemas['KpiEvaluationResult'] = {
      type: 'object',
      properties: {
        kpiId: { type: 'string' },
        value: { type: 'number' },
        formattedValue: { type: 'string' },
        previousValue: { type: 'number' },
        changePercent: { type: 'number' },
        trend: { type: 'string', enum: ['up', 'down', 'neutral'] },
        targetValue: { type: 'number' },
        targetProgressPercent: { type: 'number' },
        statusColor: { type: 'string', enum: ['emerald', 'rose', 'amber', 'blue', 'zinc'] },
        statusLabel: { type: 'string' },
        evaluatedAt: { type: 'string', format: 'date-time' }
      }
    };

    paths['/api/kpis'] = {
      get: {
        summary: 'List Global Metrics',
        description: `Returns all RBAC-accessible Global Metric definitions with downstream usage counts.${activeSlugs.length ? ` Active slugs: ${activeSlugs.join(', ')}` : ''}`,
        tags: ['Global Metrics'],
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['ACTIVE', 'DRAFT', 'ARCHIVED'] } }
        ],
        responses: { '200': { description: 'Array of Global Metric definitions' } }
      },
      post: {
        summary: 'Create or Upsert Global Metric',
        description: 'Creates a new Global Metric or updates an existing one (recording a version history snapshot on update).',
        tags: ['Global Metrics'],
        responses: { '200': { description: 'Saved Global Metric definition' } }
      }
    };

    paths['/api/kpis/{idOrSlug}'] = {
      get: {
        summary: 'Get Global Metric',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Global Metric definition' } }
      },
      put: {
        summary: 'Update Global Metric',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated Global Metric definition' } }
      },
      delete: {
        summary: 'Delete Global Metric',
        description: 'Deletes a metric. Returns 409 IN_USE with usages if referenced unless force=true.',
        tags: ['Global Metrics'],
        parameters: [
          { name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'force', in: 'query', schema: { type: 'boolean' } }
        ],
        responses: { '200': { description: 'Deleted confirmation' }, '409': { description: 'Metric is actively in use' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/breakdown'] = {
      post: {
        summary: 'Slice Global Metric by Dimension',
        description: 'Groups matching records by dimensionFieldId and computes the metric aggregate per slice.',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Dimension breakdown slices' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/usages'] = {
      get: {
        summary: 'Get Downstream Metric Usages',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'List of surfaces, formulas, and automations referencing this metric' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/versions'] = {
      get: {
        summary: 'Get Metric Definition Version History',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Version history entries' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/rollback'] = {
      post: {
        summary: 'Rollback Metric Definition Version',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Restored Global Metric definition' } }
      }
    };

    paths['/api/kpis/scorecards'] = {
      get: {
        summary: 'List Executive Scorecards',
        tags: ['Global Metrics'],
        responses: { '200': { description: 'Array of Executive Scorecards' } }
      },
      post: {
        summary: 'Create or Update Executive Scorecard',
        tags: ['Global Metrics'],
        responses: { '200': { description: 'Saved Executive Scorecard' } }
      }
    };

    paths['/api/kpis/scorecards/{scorecardId}'] = {
      delete: {
        summary: 'Delete Executive Scorecard',
        tags: ['Global Metrics'],
        parameters: [{ name: 'scorecardId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted confirmation' } }
      }
    };

    paths['/api/kpis/scorecards/{scorecardId}/schedule-digest'] = {
      post: {
        summary: 'Schedule Executive Scorecard Email Digest',
        description: 'Creates an active CRON Automation that emails live Scorecard metrics and check-in notes to recipients.',
        tags: ['Global Metrics'],
        parameters: [{ name: 'scorecardId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Scheduled digest automation metadata' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/evaluate'] = {
      post: {
        summary: 'Evaluate Global Metric',
        description: 'Evaluates a governed Global Metric with optional runtime context scoping (recordId, userId, timeHorizonOverride, extraFilters).',
        tags: ['Global Metrics'],
        parameters: [
          {
            name: 'idOrSlug',
            in: 'path',
            required: true,
            schema: activeSlugs.length ? { type: 'string', enum: activeSlugs } : { type: 'string' }
          }
        ],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  forceRefresh: { type: 'boolean', default: false },
                  context: {
                    type: 'object',
                    properties: {
                      recordId: { type: 'string' },
                      linkFieldId: { type: 'string' },
                      timeHorizonOverride: { type: 'string' }
                    }
                  }
                }
              }
            }
          }
        },
        responses: {
          '200': {
            description: 'Evaluated metric payload',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/KpiEvaluationResult' } } }
          }
        }
      }
    };

    paths['/api/kpis/evaluate-batch'] = {
      post: {
        summary: 'Batch Evaluate Global Metrics',
        description: 'Evaluates multiple Global Metrics in a single round-trip with per-item TTL caching, RBAC enforcement, and context scoping.',
        tags: ['Global Metrics'],
        responses: { '200': { description: 'Batched definitions, results, and per-item errors' } }
      }
    };

    paths['/api/kpis/{idOrSlug}/history'] = {
      get: {
        summary: 'Get Historical Metric Snapshots',
        description: 'Returns persisted time-series snapshot points for trend charts and period comparisons.',
        tags: ['Global Metrics'],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Historical snapshot series' } }
      }
    };

    paths['/api/kpis/check-thresholds'] = {
      post: {
        summary: 'Check Metric Threshold Breaches',
        description: 'Evaluates all active Global Metrics and returns threshold band transitions (warning/critical) with cooldown deduplication.',
        tags: ['Global Metrics'],
        responses: { '200': { description: 'Threshold breach evaluation report' } }
      }
    };

    paths['/api/kpis/public/{slug}'] = {
      get: {
        summary: 'Evaluate Public / Portal-Safe Global Metric',
        description: 'Unauthenticated endpoint for external portals, sites, and iframes. Only succeeds when allowExternalEmbed is enabled on the metric.',
        tags: ['Global Metrics'],
        security: [],
        parameters: [
          { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'tenantId', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'accountId', in: 'query', schema: { type: 'string' } }
        ],
        responses: { '200': { description: 'Public metric definition and evaluation result' } }
      }
    };

    // Test Studio & CI/CD Deploy Gates
    paths['/api/testing/summary'] = {
      get: {
        summary: 'Get Test Studio QA Summary & Pass Rate',
        tags: ['Test Studio & QA'],
        parameters: [{ name: 'environment', in: 'query', schema: { type: 'string', enum: ['DEV', 'QA', 'UAT', 'PROD'] } }],
        responses: okResp,
      },
    };
    paths['/api/testing/suites'] = {
      get: {
        summary: 'List Test Suites',
        tags: ['Test Studio & QA'],
        parameters: [
          { name: 'environment', in: 'query', schema: { type: 'string' } },
          { name: 'targetType', in: 'query', schema: { type: 'string', enum: ['AURORA_APP', 'EXTERNAL_URL'] } },
          { name: 'solutionId', in: 'query', schema: { type: 'string' } },
        ],
        responses: okResp,
      },
      post: {
        summary: 'Create Test Suite',
        tags: ['Test Studio & QA'],
        responses: createdResp,
      },
    };
    paths['/api/testing/suites/{id}'] = {
      get: { summary: 'Get Test Suite with Cases & Recent Runs', tags: ['Test Studio & QA'], responses: okResp },
      patch: { summary: 'Update Test Suite Configuration', tags: ['Test Studio & QA'], responses: okResp },
      delete: { summary: 'Delete Test Suite', tags: ['Test Studio & QA'], responses: okResp },
    };
    paths['/api/testing/suites/{id}/impact'] = {
      get: { summary: 'Inspect Destructive Impact Before Deleting Test Suite', tags: ['Test Studio & QA'], responses: okResp },
    };
    paths['/api/testing/suites/{suiteId}/runs'] = {
      post: {
        summary: 'Trigger Automated Test Suite Run (CI/CD Ready)',
        tags: ['Test Studio & QA'],
        parameters: [{ name: 'suiteId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: createdResp,
      },
    };
    paths['/api/testing/runs/{id}'] = {
      get: { summary: 'Get Test Run Status & Step Results', tags: ['Test Studio & QA'], responses: okResp },
    };
    paths['/api/testing/runs/{id}/signoff'] = {
      post: { summary: 'Record UAT Sign-Off Decision (APPROVED / REJECTED)', tags: ['Test Studio & QA'], responses: okResp },
    };
    paths['/api/testing/runs/{runId}/steps/{stepResultId}/log-defect'] = {
      post: {
        summary: 'Create & Link Defect Record from Failed Test Step',
        tags: ['Test Studio & QA'],
        responses: createdResp,
      },
    };
    paths['/api/testing/deploy-gates/{solutionId}'] = {
      get: {
        summary: 'Evaluate Solution Deploy Gate Status',
        description: 'Returns whether all active Deploy Gate test suites for a Solution have passed.',
        tags: ['Test Studio & QA'],
        parameters: [{ name: 'solutionId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: okResp,
      },
    };

    const openApiSpec = {
      openapi: '3.1.0',
      info: {
        title: `${tenantName} REST API`,
        version: '1.0.0',
        description: `Automated OpenAPI 3.1 specification dynamically generated for ${tenantName}. Contains all custom module schemas, workflow endpoints, and commerce integrations.`
      },
      servers: [
        { url: 'http://localhost:3001', description: 'Local Development Server' },
        { url: 'https://api.aurora.io', description: 'Production Gateway' }
      ],
      security: [
        { BearerAuth: [], TenantHeader: [] },
        { ApiKeyAuth: [], TenantHeader: [] }
      ],
      paths,
      components: {
        schemas,
        securitySchemes: {
          BearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT'
          },
          ApiKeyAuth: {
            type: 'apiKey',
            in: 'header',
            name: 'x-api-key'
          },
          TenantHeader: {
            type: 'apiKey',
            in: 'header',
            name: 'x-tenant-id'
          }
        }
      }
    };

    res.json(openApiSpec);
  } catch (err: any) {
    console.error('[OpenApiRoutes Error]', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
