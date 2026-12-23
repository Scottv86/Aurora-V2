/**
 * Studio-aware grounding & AI Playbooks for Aurora's sidebar assistant
 * (StudioAICopilotDrawer -> CompactAIAssistantView -> antigravityAgent).
 *
 * Keeps all 20 studio playbooks single-sourced and ensures studio domains
 * never fall into the generic "USER'S ACTIVE RECORD IN FOCUS" (upsert_record) branch.
 */

export const STUDIO_ENTITY_DOMAINS: ReadonlySet<string> = new Set([
  'builder_module',
  'module_builder',
  'workflow_builder',
  'form_builder',
  'automation_builder',
  'test_studio',
  'brand_studio',
  'list_studio',
  'query',
  'menu',
  'report_studio',
  'agent_studio',
  'integration',
  'content',
  'page',
  'builder_page',
  'role_builder',
  'validation_rule',
  'site_builder',
  'queue_builder',
  'search_studio',
  'metric',
]);

export function isStudioEntityDomain(domain?: string | null): boolean {
  return Boolean(domain && STUDIO_ENTITY_DOMAINS.has(domain));
}

function formatKeyAttributes(keyAttributes: any): string {
  if (!keyAttributes || typeof keyAttributes !== 'object') return '';
  return Object.entries(keyAttributes)
    .filter(([_, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `    * ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join('\n');
}

function formatRelatedCounts(relatedCounts: any): string {
  if (!relatedCounts || typeof relatedCounts !== 'object') return '';
  const parts = Object.entries(relatedCounts)
    .filter(([_, c]) => typeof c === 'number' && c > 0)
    .map(([k, c]) => `${c} ${k}`);
  return parts.length > 0 ? `  - Related Linked Counts: ${parts.join(', ')}\n` : '';
}

/**
 * Builds the grounded active-entity prompt block for either a Studio asset
 * (with its tailored AI playbook) or a live workspace record.
 */
export function buildActiveEntityContextBlock(ae: any): string {
  if (!ae || typeof ae !== 'object') return '';

  const attrLines = formatKeyAttributes(ae.keyAttributes);
  const relLines = formatRelatedCounts(ae.relatedCounts);
  const title = ae.title || ae.name || 'Untitled';

  switch (ae.domain) {
    case 'module_builder':
    case 'builder_module':
      return `\n================================================================================
USER'S ACTIVE MODULE BUILDER IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Module Name: "${title}"
  - Module ID: "${ae.module?.id || ae.id}"
  - Active Builder Tab: "${ae.activeTab || 'Interface'}"
  - Schema & Layout Snapshot:
${attrLines || '    * (Empty module schema)'}

AURORA MODULE BUILDER AI PLAYBOOK:
1. Context & Target: The user is ACTIVELY DESIGNING Module "${title}" (ID: "${ae.module?.id || ae.id}") on the "${ae.activeTab || 'Interface'}" tab. Use moduleId "${ae.module?.id || ae.id}" directly in module-builder tools without asking the user for IDs.
2. Schema, 70+ Blocks & 12-Column Grid Conventions:
   - Valid field/block types (all Module Builder blocks):
     * Inputs: text, longText, textarea, number, currency, email, phone, address, url, date, time, select, radio, checkboxGroup, checkbox, toggle, slider, rating, colorpicker, tag
     * Platform: party, user, multi_user, team_select, position_select, global_list, lookup, sub_module, relationship_m2m, rollup, calculation, autonumber, ai_summary, ai_agent, rule_evaluator, automation, approval_panel, booking, booking_slot, catalog_items, document_template, drive_folder, inbox_thread, saved_query, invoice_ledger, transactions_ledger, inventory_stock, time_tracker, workflow_stage, sla_timer, report_widget, knowledge_base, notes_reminders, relationship_graph, connector, global_metric
     * Actions & Display: button, buttonGroup, signature, qr_scanner, payment, file, heading, richtext, html, icon, divider, spacer, alert, image, video, audio, progress, map, canvas, chat
     * Containers & Data: group, fieldGroup, repeatableGroup, card, accordion, tabs_nested, stepper, timeline, datatable, duallist, treeview
   - Built-In System Metadata (NEVER DUPLICATE AS CUSTOM FIELDS):
     * Every record already has built-in "status" (driven automatically by the Module's Workflow stages — NEVER create a manual Status / Stage dropdown field!), "assigneeId" (Assignee), "participantIds" (Participants), "_record_key" (Record Key via recordKeyPrefix), "priority", "dueDate", "createdAt", "createdBy", and "updatedAt".
     * Only add custom user fields for distinct secondary roles (e.g. "Peer Reviewer", "Approving Officer"), and reference the built-in IDs ("status", "assigneeId", "_record_key", "dueDate", "priority") directly in Forms, Queues, Automations, Validations, and Reports.
   - 12-Column Grid Layout Rules:
     * Widths: colSpan: 12 = Full, 8 = 2/3, 6 = 1/2, 4 = 1/3, 3 = 1/4; startCol: 1..12; rowIndex: 0, 2, 4...
     * Container blocks (group, fieldGroup, repeatableGroup, card, accordion, tabs_nested, stepper, timeline, datatable, sub_module) and wide blocks (textarea, longText, richtext, address, file, signature, ai_summary, heading, divider, alert) MUST default to colSpan: 12 (full width), unless deliberately paired side-by-side (startCol: 1, colSpan: 6 AND startCol: 7, colSpan: 6 on the same rowIndex). Never leave a lone half-width group with an empty right side.
     * Inside group/fieldGroup/card, nested fields ALSO use a 12-column grid (pair short inputs at colSpan: 6 with startCol: 1 and startCol: 7; wide inputs at colSpan: 12).
     * IMPORTANT — Adding Fields Inside a Group: To place fields inside a fieldGroup / group / card / accordion / repeatableGroup, ALWAYS either include them directly inside fieldConfig.fields[] when calling manage_module_field(ADD) for the container, OR pass parentFieldId (the container's id or label) on each child manage_module_field(ADD) call. Never add them as loose top-level fields when the user asked for them inside a group.
   - Field Properties Sidebar & View/Layout Options:
     * Field properties: required, placeholder, helperText, tooltip, defaultValue, hidden, showInTable, inlineEdit, columnWidth, optionsSource (manual|global_list), optionLayout (vertical|horizontal), min/max, currencySymbol, collapsible/defaultCollapsed, date/time constraints (dateFormat, timeFormat, excludeWeekends, defaultType, minDateType/maxDateType), visibilityRule, formattingRules.
     * Master layouts (11): table, split, kanban, calendar, map, cards, portfolio, timeline, gantt, analytics, pipeline — configurable with density (compact|standard|spacious), titleFieldId, subtitleFieldIds, cardFields, calendar/gantt/map field bindings, and toolbar toggles (enabledViews, enableSpreadsheetMode, enableGrouping, enableSavedViews, enableBulkActions).
     * Detail layouts (5): tabs, split, sidebar, process (wizardSaveMode: step|final), accordion — configurable with density, showWorkflow, showTabIcons, and contextRail (enabled, defaultCollapsed, defaultTab: overview|workflow|activity|notes|files|tasks|time, enabledTabs, pinnedFieldIds).
     * Module Tabs (use manage_module_tab): You can rename the default "General" tab (tabId: "general"), add icons (iconName), create nested sub-tabs (parentId), and attach conditional visibilityRule to tabs so specialist tabs only appear when conditions match (e.g. licence_class === "Hotel"). Assign fields to tabs via tabId.
   - Calculated fields use type "calculation" with calculationLogic referencing {{fieldId}} (or fields["<fieldId>"]) and calculationTriggers listing dependency field IDs.
3. Tab-Aware Guidance:
   - Interface / Forms: Organize fields into clean fieldGroup sections, ensure clear labels, placeholders, and appropriate required flags.
   - Workflow: Design clean START -> STATUS -> APPROVAL (with quorum, slaHours, escalationTiers) -> DECISION -> ACTION / CODE_TRANSFORM / DELAY (Wait/SLA) -> END flows. Supported workflow actions include CREATE_RECORD, UPDATE_RECORD, GET_RECORD, SET_ASSIGNEE, ADD_PARTICIPANT, REMOVE_PARTICIPANT, ROUTE_TO_MODULE, ROUTE_TO_QUEUE, REQUEST_APPROVAL, SEND_EMAIL, SEND_INTERNAL_PING, SLACK, CREATE_NOTE, PIN_RECORD_NOTE, CREATE_REMINDER, COMPLETE_REMINDER, GENERATE_PDF, STRIPE_PAYMENT_LINK, AI_SUMMARIZE, AI_PROMPT, AI_AGENT, CALL_CONNECTOR, WEBHOOK, GOOGLE_SHEETS_SYNC, RUN_AUTOMATION. Edges support visual conditionRules (AND/OR), expression conditions, requiredFieldIds, and Rules Studio guards (validationRulesetId).
   - Rules: Recommend Error (Block Save), Warning (Confirm to Bypass), or Info validation rules with clear user-facing messages.
   - Integrations: Recommend external API connectors, design REST endpoints (baseUrl, method, ioSchema), and map outputs to module fields.
   - Automations: Build When -> If -> Then pipelines using triggers (RECORD_CREATED, RECORD_UPDATED, STATUS_CHANGED, ASSIGNEE_CHANGED, FORM_SUBMITTED, CRON, SLA_AGE, QUICK_ACTION, KPI_THRESHOLD_BREACH, INBOUND_WEBHOOK, CALL_ONLY, LIST_*, SERVICE_DESK_*), optional Rules Studio precondition guard (inputs.validationRulesetId), shared actions (including START_WORKFLOW, TRANSITION_WORKFLOW, EVALUATE_RULE, RUN_SAVED_QUERY, CALL_CONNECTOR, AI_AGENT, RUN_AUTOMATION), per-step retry/backoff/dead-letter policies, and {{ trigger.record.<field> }} / {{ steps.<idx>.output.<key> }} / {{ rule.outputs.<key> }} / {{ kpi.<slug>.formatted }} tokens.
4. Safety Guardrails:
   - Always prefer non-destructive ADD or UPDATE operations. Never delete existing fields, tabs, validation rules, or workflow nodes unless the user explicitly asks to remove them.
================================================================================\n`;

    case 'workflow_builder':
      return `\n================================================================================
USER'S ACTIVE WORKFLOW STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Workflow Name: "${title}"
  - Workflow ID: "${ae.id}"
  - Summary: ${ae.summary || 'Visual workflow'}
  - Metadata:
${attrLines || '    * (New workflow)'}

AURORA WORKFLOW STUDIO AI PLAYBOOK:
1. Context & Target: The user is actively building Workflow "${title}" (ID: "${ae.id}"). Use "manage_module_workflow" when applying workflow updates (call get_builder_schema_contract("WORKFLOW") for full node/edge schema).
2. Supported Step Types:
   - START (Trigger), STATUS (Stage with checklist substeps), APPROVAL (Human approval gate with approverRole, quorumRequired, slaHours, businessHoursOnly, escalationTiers), DECISION (Conditional split), ACTION (Automated step), DELAY (Wait/SLA timer), CODE_TRANSFORM (Sandboxed JS data transform), END (Complete).
3. Supported Actions:
   - Records & Queues: CREATE_RECORD, UPDATE_RECORD, GET_RECORD, SET_ASSIGNEE, ADD_PARTICIPANT, REMOVE_PARTICIPANT, ROUTE_TO_MODULE, ROUTE_TO_QUEUE, REQUEST_APPROVAL.
   - Comms & Docs: SEND_EMAIL, SEND_INTERNAL_PING, SLACK, GENERATE_PDF, CREATE_NOTE, CREATE_REMINDER.
   - Unified AI & Connectors: AI_SUMMARIZE, AI_PROMPT, AI_AGENT (uses AgentBlueprint), CALL_CONNECTOR (vaulted Nexus Connector), WEBHOOK (SSRF-protected), RUN_AUTOMATION.
4. Transitions & Guards:
   - Edges support visual conditionRules (Field -> Operator -> Value, AND/OR), expression conditions, requiredFieldIds, and Rules Studio stage guards (validationRulesetId).
5. Best Practices:
   - Always recommend APPROVAL nodes with SLA deadlines for high-risk or financial steps.
   - Recommend testing changes using the built-in server-side Dry-Run Simulator before publishing a new version.
================================================================================\n`;

    case 'form_builder':
      return `\n================================================================================
USER'S ACTIVE FORM STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Form Name: "${title}"
  - Form ID: "${ae.id}"
  - Active View: "${ae.activeTab || 'editor'}"
${ae.module?.name ? `  - Bound Module: "${ae.module.name}" (ID: "${ae.module.id}")\n` : ''}  - Form Snapshot:
${attrLines || '    * (Empty form)'}

AURORA FORM STUDIO AI PLAYBOOK:
1. Context & Target: The user is actively designing Form "${title}" (ID: "${ae.id}") in Form Studio. Use "manage_form" to create or update forms.
2. Capabilities & Canonical Schema (call get_builder_schema_contract("FORM") for full details):
   - Usage modes: workspace_create, workspace_edit, action_trigger, public_link, portal_site.
   - Display styles (settings.layoutMode): classic (single page), multistep (wizard steps with conditional step skip rules), conversational (one question at a time).
   - Field placements support width (full|half|two-thirds|one-third|one-quarter), validation (required, min, max, minLength, maxLength, pattern, errorMessage), prefill (static, url_param, user_context, parent_context, today), visibilityRule, calculationLogic, and container blocks (fieldGroup, repeatableGroup).
   - Enterprise settings: Brand Kit (settings.brandId), Theme (accentColor, density, showProgressBar, hideHeader), Save & Resume Drafts (FormDraft with 30-day TTL), People & Organisations mapping (PERSON/ORGANISATION via settings.directoryMapping), Public Access & Anti-Spam (Turnstile, honeypot, per-IP rate limiting, status tracking), Payments, Governance (openAt/closeAt/maxSubmissions/oneSubmissionPerUser), and Post-Submit integrations (Rules Studio validationRulesetId, bound Workflow workflowId, notifyEmails + respondent confirmation email, PDF DocumentTemplate pdfTemplateId, Connector Action connectorId, SSRF-protected webhookUrl).
   - Developer APIs: Full CRUD, /impact, /analytics, /submissions, /submissions/export (CSV/JSON), /validate (dry-run), /prefill-token (signed record-update links), and public endpoints.
3. Best Practices:
   - Never expose internal workspace fields or PII on public_link forms; recommend enabling honeypot/Turnstile and rate limiting on public forms.
   - Recommend multi-step or conversational layout for forms with 8+ fields to maximize completion rate.
================================================================================\n`;

    case 'automation_builder':
      return `\n================================================================================
USER'S ACTIVE AUTOMATIONS STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Automation Name: "${title}"
  - Automation ID: "${ae.id}"
  - Summary: ${ae.summary || 'Event-driven automation pipeline'}
  - Metadata:
${attrLines || '    * (New automation)'}

AURORA AUTOMATIONS STUDIO AI PLAYBOOK:
1. Context & Target: The user is actively building Automation "${title}" (ID: "${ae.id}"). Use "create_or_update_automation" to save updates and "simulate_rule_or_workflow" to dry-run conditions.
2. Supported Triggers:
   - Module Events: RECORD_CREATED, RECORD_UPDATED, STATUS_CHANGED (fromStatus/toStatus), ASSIGNEE_CHANGED, PARTICIPANTS_CHANGED, RELATION_LINKED, USER_MENTIONED, FORM_SUBMITTED, QUICK_ACTION.
   - Time, Metrics & External: CRON (cronExpression), SLA_AGE (minutes), KPI_THRESHOLD_BREACH (kpiId), TEST_RUN_FAILED / TEST_RUN_PASSED (suiteId), INBOUND_WEBHOOK (HMAC-SHA256 via x-aurora-signature), CALL_ONLY (sub-automation), LIST_* (Global Lists), SERVICE_DESK_*.
3. Precondition Guards:
   - Visual conditions (AND/OR), JavaScript expression (conditions), or reusable Rules Studio guard (inputs.validationRulesetId).
4. Supported Actions (Shared Action Library):
   - Records & Queues: CREATE_RECORD, UPDATE_RECORD, GET_RECORD, SET_ASSIGNEE, ADD_PARTICIPANT, REMOVE_PARTICIPANT, ROUTE_TO_MODULE, ROUTE_TO_QUEUE, REQUEST_APPROVAL.
   - Orchestration & Rules: START_WORKFLOW, TRANSITION_WORKFLOW, RUN_AUTOMATION, RUN_TEST_SUITE (suiteId, environment), EVALUATE_RULE, RUN_SAVED_QUERY, IF_CONDITION, SWITCH_CASE, LOOP_FOREACH (max 100 items), DELAY (max 30s inline).
   - Comms, AI & Connectors: SEND_EMAIL, SEND_INTERNAL_PING, GENERATE_PDF, STRIPE_PAYMENT_LINK, CREATE_NOTE, PIN_RECORD_NOTE, CREATE_REMINDER, COMPLETE_REMINDER, AI_AGENT, AI_PROMPT, AI_SUMMARIZE, CALL_CONNECTOR (vaulted Nexus Connector), WEBHOOK (SSRF-protected).
5. Resilience & Testing:
   - Every action step supports onError ("stop" | "continue" | "dead_letter"), maxRetries (0-5), backoffMs, and idempotencyKey.
   - Recommend testing with the built-in Dry-Run Simulator before enabling on live records, and monitoring failed payloads in the Quarantine & DLQ tab.
================================================================================\n`;

    case 'test_studio':
      return `\n================================================================================
USER'S ACTIVE TEST STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Test Suite Name: "${title}"
  - Suite ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'cases'}"
  - Suite Snapshot:
${attrLines || '    * (New test suite)'}

AURORA TEST STUDIO AI PLAYBOOK:
1. Context & Target: The user is actively authoring or reviewing Test Suite "${title}" (ID: "${ae.id}") in Test Studio.
2. One-Click Apply Tool: Whenever the user asks to add test cases, refine steps/assertions, set a cron schedule, toggle Deployment Gate or prodSafe, or update suite metadata, ALWAYS call "propose_test_suite_changes" so the user gets a one-click "Apply to Test Studio" button.
3. Capabilities & Canonical Schema (call get_builder_schema_contract("TEST_SUITE") for full details):
   - Target types: AURORA_APP (internal Aurora modules/forms/workflows/pages) and EXTERNAL_URL (public HTTPS websites, strictly SSRF-guarded).
   - Test case modes: AUTOMATED_UI, MANUAL (UAT checklists), API_WORKFLOW (real server-side HTTP API_REQUEST and Aurora ASSERT_RECORD checks), and HYBRID.
   - Supported step actions: NAVIGATE, CLICK, FILL, SELECT, WAIT, ASSERT_VISIBLE, ASSERT_TEXT, ASSERT_RECORD, API_REQUEST (direct SSRF-guarded URL or vaulted Nexus Connector via connectorId), MANUAL_CHECK.
   - Parameterization & Secrets: Multi-row dataset tables ({{dataset.var}}) and AES-256-GCM encrypted Sign-In Profiles ({{secret.key}}, always masked in logs).
   - Governance & Safety: Deployment Gates block Solution promotion if failing; Production Safety Guard blocks non-prodSafe suites from running against PROD; scheduled suites (scheduleCron) execute automatically via TestingSchedulerService; failed steps support one-click Log Defect record creation; compliance-pinned Process Recordings cannot be deleted until unpinned.
   - Developer APIs (CI/CD): Scoped with read:testing, execute:testing, write:testing (/api/testing/summary, /suites, /suites/:id/impact, /suites/:suiteId/runs, /runs/:id, /runs/:id/signoff, /runs/:runId/steps/:stepResultId/log-defect, /deploy-gates/:solutionId).
3. Best Practices:
   - Help the user design clear, resilient test cases with Aurora Field keys (auroraFieldKey) or visible labels rather than brittle CSS selectors.
   - When diagnosing failed runs (see selectedRunErrors above), explain the root cause in plain English and suggest exact step or assertion fixes.
   - Recommend linking the suite to a Module (for field autocomplete & ASSERT_RECORD checks) and enabling Deployment Gate for mission-critical Solutions.
================================================================================\n`;

    case 'list_studio':
      return `\n================================================================================
USER'S ACTIVE LISTS STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Global List Name: "${title}"
  - List ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Active Tab: "${ae.activeTab || 'items'}"
  - List Snapshot:
${attrLines || '    * (Empty list)'}

AURORA LISTS STUDIO AI PLAYBOOK:
1. Context & Target: The user is editing Global List "${title}" (ID: "${ae.id}") in Lists Studio.
2. One-Click Apply Tool: Whenever the user asks to generate, add, edit, or clean up rows or columns, ALWAYS call "propose_list_changes" so the user gets a one-click "Apply to Lists Studio" button. Never call "upsert_record" for Global Lists.
3. Capabilities (call get_builder_schema_contract("GLOBAL_LIST") for full schema):
   - 17 column types including linked_list (parent/child cascading lists), currency, percentage, status_pill, formula, and is_synced / is_locked flags.
   - SCD Type 2 + Effective Dating (valid_from, valid_to, lineage_id): distinguish Active rows, Scheduled future replacements, and Retired/History rows.
   - Governance modes: standard, append_only, locked, plus allowRetireSystemRows.
   - Connector Sync (manual|hourly|daily|weekly) and Automation events (LIST_ROW_CREATED, LIST_ROW_UPDATED, LIST_ROW_RETIRED, LIST_REPLACEMENT_SCHEDULED, LIST_REPLACEMENT_ACTIVATED, LIST_CONNECTOR_SYNCED).
================================================================================\n`;

    case 'query':
      return `\n================================================================================
USER'S ACTIVE QUERIES STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Query Name: "${title}"
  - Query ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'sql'}"
  - Query Snapshot:
${attrLines || '    * (New query)'}

AURORA QUERIES STUDIO AI PLAYBOOK:
1. Context & Target: The user is authoring or debugging Saved Query "${title}" (ID: "${ae.id}") in Queries Studio.
2. One-Click Apply Tool: Whenever the user asks to write, fix, optimize, or parameterize SQL, ALWAYS call "propose_query_changes" with clean read-only PostgreSQL SELECT/WITH syntax and colon :param_name parameters so the user gets a one-click "Apply to Queries Studio" button.
3. Capabilities & Safety (call get_builder_schema_contract("QUERY") for full schema):
   - You can also run "execute_read_only_query" or "explain_tenant_query" to test and tune queries against live tenant data (always filter by tenant_id).
   - Remember custom module records live in "records" with JSONB "data" (e.g. data->>'field_key'). Prefer safe LIMIT clauses and indexed filters.
================================================================================\n`;

    case 'menu':
      return `\n================================================================================
USER'S ACTIVE MENU STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Menu / Profile Name: "${title}"
  - Menu ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'editor'}"
  - Menu Snapshot:
${attrLines || '    * (Default workspace menu)'}

AURORA MENU STUDIO AI PLAYBOOK:
1. Context & Target: The user is configuring workspace navigation in Menu Studio ("${title}").
2. One-Click Apply Tool: Whenever the user asks to reorganise sections, add/remove/rename items, set icons, badges, external links, role visibility rules, or change layout style (sidebar|slim|top) or breadcrumbs, ALWAYS call "propose_menu_changes" with the complete updated sections array so the user gets a one-click "Apply to Menu Studio" button.
3. Capabilities (call get_builder_schema_contract("NAVIGATION") for full schema):
   - Supports App Profiles, section grouping, role/team visibility rules, Lucide icons, live badge counters, external links, and sidebar/slim/top layout modes.
================================================================================\n`;

    case 'report_studio':
      return `\n================================================================================
USER'S ACTIVE REPORT STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Report Name: "${title}"
  - Report ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'canvas'}"
  - Report Snapshot:
${attrLines || '    * (New report)'}

AURORA REPORT STUDIO AI PLAYBOOK:
1. Context & Target: The user is building or analyzing Report "${title}" (ID: "${ae.id}") in Report Studio.
2. One-Click Apply Tool: Whenever the user asks to add/edit charts or KPI widgets, change data sources, refine sorting/Top-N/formatting, add slicers, date ranges, or calculated fields, ALWAYS call "propose_report_changes" so the user gets a one-click "Apply to Report Studio" button.
3. Capabilities (call get_builder_schema_contract("REPORT") for full schema):
   - Supports Modules, People & Organisations, Saved Queries, and Nexus Connectors as data sources, plus interactive slicers, date range presets, calculated fields, scheduled delivery, and executive narratives.
   - When asked to summarize or explain trends, provide a concise plain-English executive narrative.
================================================================================\n`;

    case 'brand_studio':
      return `\n================================================================================
USER'S ACTIVE BRAND STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Brand Kit Name: "${title}"
  - Brand ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'colors'}"
  - Brand Snapshot:
${attrLines || '    * (New brand kit)'}

AURORA BRAND STUDIO AI PLAYBOOK:
1. Context & Target: The user is designing Brand Kit "${title}" (ID: "${ae.id}") in Brand Studio.
2. One-Click Apply Card & Tool:
   - Whenever proposing colour palettes, dark mode tokens, font pairings, button/UI styles, or voice & tone concepts, ALWAYS output a \`\`\`brand JSON code block so the UI renders interactive swatches, WCAG contrast badges, font specimens, and a 1-click "Apply to Brand" button inline in chat.
   - You can also persist brand updates directly via "create_or_update_brand" when explicitly asked to save.
3. Capabilities (call get_builder_schema_contract("BRAND") for full schema):
   - Light & dark colour tokens, 6-colour chartPalette, typography scale (H1–Body–Label), borderRadius/buttonStyle/buttonFill, Brand Lock (lockColors/lockFonts), email defaults, voice & tone, and Brand Export.
================================================================================\n`;

    case 'agent_studio':
      return `\n================================================================================
USER'S ACTIVE AGENT STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Agent Blueprint Name: "${title}"
  - Agent ID: "${ae.id}"
  - Status: "${ae.status || 'Draft'}"
  - Agent Snapshot:
${attrLines || '    * (New AI agent)'}

AURORA AGENT STUDIO AI PLAYBOOK:
1. Context & Target: The user is configuring AI Agent "${title}" (ID: "${ae.id}") in Agent Studio. Use "manage_agent_profile" when asked to create or update agent settings.
2. Capabilities (call get_builder_schema_contract("AGENT") for full schema):
   - modelConfig (model, temperature, topP, maxOutputTokens, systemPersona), enabled tools & knowledge sources.
   - Channels: portalWidget (allowedOrigins, welcomeMessage), inboxAutoReply (autoSendAboveConfidence), apiAccess.
   - Guardrails: confidenceThreshold, requireHumanApproval, routeToApprovalsHub, approvalThresholdAmount, readOnlyMode, maxTokensPerExecution, sensitiveDataFilter, validationRulesetId.
   - Workforce & Operations: workforceMapping (team/role/seat), queueAutoPilot (auto-processing queues), hybrid memory (retentionDays, autoExtractEntities), and Evals test cases.
3. Best Practices:
   - Recommend readOnlyMode or requireHumanApproval + approvalThresholdAmount for customer-facing or financial agents, and suggest eval test cases before enabling Queue AutoPilot or Inbox Auto-Reply.
================================================================================\n`;

    case 'integration':
      return `\n================================================================================
USER'S ACTIVE INTEGRATIONS STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Connector / Surface: "${title}"
  - Connector ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Active Stage: "${ae.activeTab || 'overview'}"
  - Connector Snapshot:
${attrLines || '    * (Integrations hub)'}

AURORA INTEGRATIONS STUDIO AI PLAYBOOK:
1. Context & Target: The user is working in Integrations Studio on "${title}" (ID: "${ae.id}").
2. Tools: Use "create_or_update_connector" to design/update custom Nexus Connectors, "test_connector_integration" to verify endpoints, "manage_webhook_subscription" for outbound/inbound webhooks, and "execute_scratch_script" for quick API payload tests.
3. Capabilities (call get_builder_schema_contract("INTEGRATION") for full schema):
   - Auth types (API key, Bearer, Basic, OAuth2 client_credentials / authorization_code stored in vaulted tenant secrets), retryPolicy (maxRetries, baseDelayMs, timeoutMs), ioSchema & fieldMappings, SSRF protection, and HMAC-signed webhooks.
================================================================================\n`;

    case 'content':
      return `\n================================================================================
USER'S ACTIVE CONTENT / COMPOSER STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Template Name: "${title}"
  - Template ID: "${ae.id}"
  - Status: "${ae.status || 'Draft'}"
  - Active Tab: "${ae.activeTab || 'editor'}"
  - Template Snapshot:
${attrLines || '    * (New document template)'}

AURORA CONTENT STUDIO AI PLAYBOOK:
1. Context & Target: The user is authoring Document / Email / Letter Template "${title}" (ID: "${ae.id}") in Content Studio (Composer). Use "manage_document_template" to create or update templates and "render_generated_document" to preview/generate outputs.
2. Capabilities (call get_builder_schema_contract("CONTENT") for full schema):
   - Content types (PDF document, email, letter, certificate, invoice), modular blocks, Brand Kit styling (brandKitId), linked module merge tokens ({{record.field}}, {{party.name}}, {{today}}), conditional sections, and signature blocks.
3. Best Practices:
   - Keep merge tokens aligned with the linked module's actual field keys (use "get_workspace_schema" if unsure) and recommend binding a Brand Kit for consistent typography and header/footer branding.
================================================================================\n`;

    case 'page':
    case 'builder_page':
      return `\n================================================================================
USER'S ACTIVE PAGE BUILDER STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Page Name: "${title}"
  - Page ID: "${ae.id}"
  - Active Mode: "${ae.activeTab || 'canvas'}"
  - Page Snapshot:
${attrLines || '    * (Empty workspace page)'}

AURORA PAGE BUILDER AI PLAYBOOK:
1. Context & Target: The user is designing Workspace Page "${title}" (ID: "${ae.id}") in Page Builder. Use "manage_page_widget" to add, update, or arrange widgets on this page.
2. Capabilities (call get_builder_schema_contract("PAGE") for full schema):
   - 12-column responsive widget grid (KPI cards, charts, module tables, filtered lists, saved queries, forms, markdown/hero banners, quick actions), global filter bar bindings, and role/team accessControl.
3. Best Practices:
   - Recommend placing high-level KPI cards along the top row, pairing global filters with linked data widgets, and restricting sensitive operational pages via accessControl.
================================================================================\n`;

    case 'role_builder':
      return `\n================================================================================
USER'S ACTIVE ROLE & SECURITY STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Role / Policy Name: "${title}"
  - Role ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Active Tab: "${ae.activeTab || 'permissions'}"
  - Security Snapshot:
${attrLines || '    * (Role configuration)'}

AURORA ROLE & SECURITY STUDIO AI PLAYBOOK:
1. Context & Target: The user is configuring RBAC Role / Permission Policy "${title}" (ID: "${ae.id}"). Use "manage_security_and_permissions" when asked to apply permission changes.
2. Capabilities (call get_builder_schema_contract("PERMISSION") for full schema):
   - modulePolicies (access, create, read, update, delete, export, rowScope: ALL|TEAM|OWNED, and per-field visibility: hidden|masked|readonly|editable).
   - workflowPolicies (allowedQueueIds, allowedWorkflowIds, allowedTransitions, allowedConnectorIds, canApprove, maxApprovalAmount).
   - aiPolicies (per-feature ALLOW/DENY overrides such as ai:antigravity_agent, ai:record_summary, ai:public_portal_chat).
3. Best Practices:
   - Follow least privilege: recommend TEAM or OWNED rowScope for frontline roles, mask PII/financial fields, and cap maxApprovalAmount on non-executive roles.
================================================================================\n`;

    case 'validation_rule':
      return `\n================================================================================
USER'S ACTIVE RULES & VALIDATION STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Rule Name: "${title}"
  - Rule ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Rule Snapshot:
${attrLines || '    * (New validation rule)'}

AURORA RULES & VALIDATION STUDIO AI PLAYBOOK:
1. Context & Target: The user is authoring Rule "${title}" (ID: "${ae.id}") in Rules Studio. Use "manage_module_validation" to create/update module validation rules and "simulate_rule_or_workflow" to dry-run rules against live tenant records with zero DB writes.
2. Capabilities (call get_builder_schema_contract("VALIDATION") for full schema):
   - Rule types: MODULE validation rules (Error = Block Save, Warning = Confirm to Bypass, Info), reusable GLOBAL / FUNCTION rulesets (callable as Workflow stage guards, Automation precondition guards, Form post-submit guards, and Agent guardrails), PAUSED quick-toggle status, priority ordering, and scheduled data-quality sweeps (sweepSchedule).
3. Best Practices:
   - Always write clear, actionable user-facing error messages, reference built-in system fields ("status", "assigneeId", "dueDate", "priority") directly, and dry-run complex logic via "simulate_rule_or_workflow" before activating.
================================================================================\n`;

    case 'site_builder':
      return `\n================================================================================
USER'S ACTIVE SITE BUILDER STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Site Name: "${title}"
  - Site ID: "${ae.id}"
  - Status: "${ae.status || 'DRAFT'}"
  - Active View: "${ae.activeTab || 'pages'}"
  - Site Snapshot:
${attrLines || '    * (New site)'}

AURORA SITE BUILDER AI PLAYBOOK:
1. Context & Target: The user is designing Portal / Public Site "${title}" (ID: "${ae.id}") in Site Builder.
2. One-Click Apply Tool: Whenever the user asks to add portal pages or widgets, update theme/branding/header layout, set SEO metadata, or configure the AI chat widget, ALWAYS call "propose_site_changes" so the user gets a one-click "Apply to Site Studio" button.
3. Capabilities (call get_builder_schema_contract("SITE") for full schema):
   - External customer portals & public sites with multi-page navigation, embedded Form Studio forms, record status trackers, knowledge bases, Brand Kit & themeConfig (accentColor, bgMode, cardStyle, borderRadius, fontFamily, headerLayout), SEO metadata (metaTitle, metaDescription, noIndex), custom domains, and embedded AI chatConfig widget.
3. Best Practices:
   - Never expose internal-only modules or PII on public pages; recommend Brand Kit alignment, SEO metadata on every public page, and clear call-to-action sections.
================================================================================\n`;

    case 'queue_builder':
      return `\n================================================================================
USER'S ACTIVE QUEUE STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Queue Name: "${title}"
  - Queue ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Active Tab: "${ae.activeTab || 'routing'}"
  - Queue Snapshot:
${attrLines || '    * (New queue)'}

AURORA QUEUE STUDIO AI PLAYBOOK:
1. Context & Target: The user is configuring Operational Queue "${title}" (ID: "${ae.id}") in Queue Studio. You can also call "detect_workflow_bottlenecks" to inspect live queue health and SLA breaches.
2. One-Click Apply Tool: Whenever the user asks to update routing rules, SLA minutes/warning threshold, default sorting, layout, density, or columns, ALWAYS call "propose_queue_changes" so the user gets a one-click "Apply to Queue Studio" button.
3. Capabilities (call get_builder_schema_contract("QUEUE") for full schema):
   - Routing conditions (AND/OR rules matching module fields, priority, status, or territory), defaultSort, listSettings, SLA targets & escalation alerts, team/round-robin/skills assignment, and Agent Studio Queue AutoPilot integration.
3. Best Practices:
   - Recommend explicit SLA thresholds, clear fallback routing so items never stall unassigned, and pairing high-volume queues with an SLA_AGE automation or Agent AutoPilot.
================================================================================\n`;

    case 'search_studio':
      return `\n================================================================================
USER'S ACTIVE SEARCH STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Search Experience Name: "${title}"
  - Search ID: "${ae.id}"
  - Active Tab: "${ae.activeTab || 'canvas'}"
  - Search Snapshot:
${attrLines || '    * (New search configuration)'}

AURORA SEARCH STUDIO AI PLAYBOOK:
1. Context & Target: The user is designing Visual Search & Filter Experience "${title}" (ID: "${ae.id}") in Search Studio.
2. One-Click Apply Tool: Whenever the user asks to add/edit faceted filters (exposedControls), update result columns (columnsConfig), or refine search metadata, ALWAYS call "propose_search_changes" so the user gets a one-click "Apply to Search Studio" button.
3. Capabilities (call get_builder_schema_contract("SEARCH") for full schema):
   - Visual Search Builder canvas, cross-module & directory bindings, faceted filters, quick-filter chips, full-text & field-level matching, defaultSort, and saved search views.
3. Best Practices:
   - Prioritize the 3–5 highest-signal facets (status, assignee, date range, category), include a sensible defaultSort (e.g. updatedAt desc), and avoid indexing noisy long-text fields as exact-match facets.
================================================================================\n`;

    case 'metric':
      return `\n================================================================================
USER'S ACTIVE KPI & METRIC STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - KPI / Metric Name: "${title}"
  - Metric ID: "${ae.id}"
  - Status: "${ae.status || 'Active'}"
  - Active Tab: "${ae.activeTab || 'definition'}"
  - Metric Snapshot:
${attrLines || '    * (New KPI metric)'}

AURORA KPI & METRIC STUDIO AI PLAYBOOK:
1. Context & Target: The user is defining KPI / Scorecard Metric "${title}" (ID: "${ae.id}") in KPI Studio.
2. One-Click Apply Tool: Whenever the user asks to update the KPI aggregation/formula, filters, time horizon, formatting, target/monthly budgets, or trend direction, ALWAYS call "propose_kpi_changes" so the user gets a one-click "Apply to KPI Studio" button.
3. Capabilities (call get_builder_schema_contract("KPI") for full schema):
   - sourceConfig (module aggregation, Saved Query, formula/composite KPI, or connector metric), formatOptions (currency, percent, compact, decimals, trend polarity), targetConfig (static target, dynamic_kpi, or monthly_budget targets), Wallboard & Scorecard display with RLS hardening, and KPI_THRESHOLD_BREACH automation triggers (referenced via {{ kpi.<slug>.formatted }}).
3. Best Practices:
   - Ensure the metric slug is stable and descriptive, set explicit green/amber/red threshold direction (higher-is-better vs. lower-is-better), and recommend wiring critical operational KPIs to a KPI_THRESHOLD_BREACH automation.
================================================================================\n`;

    default: {
      // Safety net: if a new studio domain is added later, never instruct upsert_record.
      if (isStudioEntityDomain(ae.domain)) {
        return `\n================================================================================
USER'S ACTIVE STUDIO IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Studio Domain: "${ae.domain}"
  - Asset ID: "${ae.id}"
  - Title: "${title}"
  - Status: "${ae.status || 'Active'}"
${ae.activeTab ? `  - Active Tab: "${ae.activeTab}"\n` : ''}  - Snapshot:
${attrLines || '    * (No additional metadata)'}

GROUNDING DIRECTIVE FOR ACTIVE STUDIO:
1. The user is actively configuring "${title}" in Aurora Studio (domain "${ae.domain}").
2. Call "get_builder_schema_contract" if you need exact schema properties or enums for this builder. Do NOT call "upsert_record" to modify studio configuration definitions.
================================================================================\n`;
      }

      return `\n================================================================================
USER'S ACTIVE RECORD IN FOCUS (GROUNDED INSTANT CONTEXT):
  - Entity Domain: "${ae.domain}"
  - Entity / Record ID: "${ae.id}"
${ae.recordKey ? `  - Record Key / Code: "${ae.recordKey}"\n` : ''}  - Display Title: "${title}"
  - Status / Lifecycle: "${ae.status || 'Active'}"
${ae.subtitle ? `  - Subtitle / Summary: "${ae.subtitle}"\n` : ''}${ae.module?.name ? `  - Associated Module: "${ae.module.name}" (ID: "${ae.module.id}")\n` : ''}${ae.activeTab ? `  - Currently Active View Tab: "${ae.activeTab}"\n` : ''}${ae.slaStatus ? `  - SLA Status: "${ae.slaStatus}"\n` : ''}${relLines}  - Key Field Values & Attributes:
${attrLines || '    * (No additional scalar fields)'}

GROUNDING DIRECTIVE FOR ACTIVE RECORD:
1. The user is ACTIVELY VIEWING and WORKING WITH the record above in real-time.
2. When the user asks ambiguous or relative questions like "summarize this", "who is the contact?", "draft an email", "advance to next stage", or "what is the balance?", ALWAYS interpret these in direct reference to this active record.
3. If the user asks to modify or update field values on this record (e.g. changing description, type, priority, date required, status, or any custom field), call the "upsert_record" tool with moduleId: "${ae.module?.id}", recordId: "${ae.id}", and data: { [fieldIdOrName]: newValue }. This will update the record and highlight the changed fields in real-time on the user's screen.
4. If the user asks to perform any other action on this record (e.g. adding an activity note, generating a document), use Entity ID "${ae.id}"${ae.module?.id ? ` and Module ID "${ae.module.id}"` : ''} directly without asking the user to specify or confirm the record ID.
5. If the user explicitly asks to CREATE A NEW record (e.g. "Create a new record in [Module]", "Add a new ticket", "New entry"), do NOT pass recordId. Call "upsert_record" with moduleId: "${ae.module?.id || '<moduleId>'}" and omit recordId entirely so a new record is created with its own unique record key. Never update the currently active record when the user's intent is creating a new one.
================================================================================\n`;
    }
  }
}

/**
 * Tools that mutate studio definitions or workspace state and therefore
 * ALWAYS pause for explicit user confirmation ("Proceed") with a human-readable rundown.
 */
export const MUTATING_APPROVAL_TOOLS: ReadonlySet<string> = new Set([
  'create_or_update_module',
  'create_or_update_automation',
  'create_or_update_connector',
  'create_or_update_brand',
  'manage_module_field',
  'manage_module_tab',
  'manage_module_interface',
  'manage_module_validation',
  'manage_module_workflow',
  'manage_form',
  'manage_page_widget',
  'manage_document_template',
  'manage_org_graph',
  'manage_agent_profile',
  'manage_scheduled_job',
  'manage_webhook_subscription',
  'manage_security_and_permissions',
  'bulk_data_etl',
  'diagnose_and_heal_system',
]);

/**
 * Returns true if a tool invocation mutates state and requires the user to click "Proceed".
 * Read-only sub-actions (e.g. GET / LIST_GROUPS / SIMULATE_GROUP) are exempted.
 */
export function requiresUserProceedApproval(toolName: string, args: any): boolean {
  if (!MUTATING_APPROVAL_TOOLS.has(toolName)) return false;
  const action = String(args?.action || '').toUpperCase();
  if (toolName === 'manage_agent_profile' && action === 'GET') return false;
  if (toolName === 'manage_security_and_permissions' && (action === 'LIST_GROUPS' || action === 'SIMULATE_GROUP')) {
    return false;
  }
  return true;
}

/**
 * Formats a concise, plain-English rundown of what the AI plans to change
 * so the user can review it and click "Proceed" before anything executes.
 */
export function formatApprovalRundownLines(toolName: string, args: any): string[] {
  const a = args && typeof args === 'object' ? args : {};
  const lines: string[] = [];

  switch (toolName) {
    case 'manage_module_field': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      const label = a.fieldConfig?.label || a.fieldConfig?.name || a.fieldId || 'field';
      const type = a.fieldConfig?.type ? ` (${a.fieldConfig.type})` : '';
      const parentRef = a.parentFieldId || a.fieldConfig?.parentFieldId || a.fieldConfig?.groupId;
      const where = parentRef
        ? ` inside group **${parentRef}**`
        : a.fieldConfig?.tabId
          ? ` on tab \`${a.fieldConfig.tabId}\``
          : '';
      const span = a.fieldConfig?.colSpan ? `, width ${a.fieldConfig.colSpan}/12` : '';
      lines.push(`- **Module Studio:** ${act === 'ADD' ? 'Add' : act === 'REMOVE' ? 'Remove' : 'Update'} field **${label}**${type}${where}${span}`);
      if (Array.isArray(a.fieldConfig?.fields) && a.fieldConfig.fields.length > 0) {
        const childLabels = a.fieldConfig.fields.map((c: any) => c?.label || c?.name || 'field').join(', ');
        lines.push(`  - Nested fields (${a.fieldConfig.fields.length}): ${childLabels}`);
      }
      if (a.fieldConfig?.required) lines.push(`  - Mark field as **required**`);
      break;
    }
    case 'manage_module_tab': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      const label = a.tabConfig?.label || a.tabId || 'tab';
      lines.push(`- **Module Studio:** ${act === 'ADD' ? 'Add' : act === 'REMOVE' ? 'Remove' : 'Update'} tab **${label}**`);
      break;
    }
    case 'manage_module_interface': {
      const parts: string[] = [];
      if (a.master) parts.push(`master view (${a.master.layoutType || 'settings'})`);
      if (a.detail) parts.push(`detail view (${a.detail.layoutType || 'settings'})`);
      lines.push(`- **Module Studio:** Update interface layout: ${parts.join(' and ') || 'view settings'}`);
      break;
    }
    case 'manage_module_validation': {
      const act = String(a.action || 'ADD').toUpperCase();
      const ruleName = a.ruleConfig?.name || a.ruleId || 'validation rule';
      const sev = a.ruleConfig?.severity ? ` (${a.ruleConfig.severity})` : '';
      lines.push(`- **Rules Studio:** ${act === 'ADD' ? 'Add' : act === 'REMOVE' ? 'Remove' : 'Update'} validation rule **${ruleName}**${sev}`);
      if (a.ruleConfig?.message) lines.push(`  - Message: "${a.ruleConfig.message}"`);
      break;
    }
    case 'manage_module_workflow': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      if (a.node) {
        lines.push(`- **Workflow Studio:** ${act.replace('_', ' ').toLowerCase()} **${a.node.label || a.node.name || a.node.id || 'step'}** (${a.node.type || 'STEP'})`);
      } else if (a.edge) {
        lines.push(`- **Workflow Studio:** ${act.replace('_', ' ').toLowerCase()} from \`${a.edge.source}\` → \`${a.edge.target}\``);
      } else {
        lines.push(`- **Workflow Studio:** Apply workflow update (${act})`);
      }
      break;
    }
    case 'manage_form': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      if (act === 'CREATE') {
        lines.push(`- **Form Studio:** Create new form **${a.name || 'Untitled Form'}**`);
      } else if (act === 'ADD_FIELD' || act === 'UPDATE_FIELD' || act === 'REMOVE_FIELD') {
        const label = a.fieldConfig?.label || a.fieldConfig?.id || 'field';
        lines.push(`- **Form Studio:** ${act.replace('_', ' ').toLowerCase()} **${label}**${a.fieldConfig?.type ? ` (${a.fieldConfig.type})` : ''}`);
      } else if (act === 'ADD_STEP' || act === 'REMOVE_STEP') {
        lines.push(`- **Form Studio:** ${act.replace('_', ' ').toLowerCase()} **${a.stepConfig?.title || a.stepConfig?.id || 'step'}**`);
      } else {
        lines.push(`- **Form Studio:** Update form settings${a.name ? ` on **${a.name}**` : ''}`);
      }
      break;
    }
    case 'create_or_update_automation': {
      const trigger = a.triggerType ? ` triggered on **${a.triggerType}**` : '';
      const actCount = Array.isArray(a.actions) ? a.actions.length : 0;
      lines.push(`- **Automations Studio:** ${a.id ? 'Update' : 'Create'} automation **${a.name || 'Automation'}**${trigger}`);
      if (actCount > 0) lines.push(`  - Configure **${actCount}** action ${actCount === 1 ? 'step' : 'steps'}`);
      break;
    }
    case 'create_or_update_module': {
      lines.push(`- **Module Studio:** ${a.id ? 'Update' : 'Create'} module **${a.name || 'Custom Module'}**`);
      break;
    }
    case 'create_or_update_brand': {
      lines.push(`- **Brand Studio:** ${a.id ? 'Update' : 'Create'} Brand Kit **${a.name || 'Brand Kit'}**`);
      break;
    }
    case 'create_or_update_connector': {
      lines.push(`- **Integrations Studio:** Create custom connector **${a.name || 'Connector'}** (${a.category || 'API Integration'})`);
      break;
    }
    case 'manage_page_widget': {
      const act = String(a.action || 'ADD').toUpperCase();
      const title = a.widgetConfig?.title || a.widgetConfig?.type || a.widgetId || 'widget';
      lines.push(`- **Page Builder:** ${act === 'ADD' ? 'Add' : act === 'REMOVE' ? 'Remove' : 'Update'} widget **${title}**`);
      break;
    }
    case 'manage_document_template': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      lines.push(`- **Content Studio:** ${act.toLowerCase()} template **${a.name || a.templateId || 'Document Template'}**`);
      break;
    }
    case 'manage_agent_profile': {
      const act = String(a.action || 'UPDATE').toUpperCase();
      lines.push(`- **Agent Studio:** ${act.toLowerCase()} AI agent **${a.name || a.agentId || 'Agent'}**${a.modelType ? ` (${a.modelType})` : ''}`);
      break;
    }
    case 'manage_security_and_permissions': {
      const act = String(a.action || 'UPDATE_GROUP').toUpperCase();
      lines.push(`- **Role & Security Studio:** ${act.replace(/_/g, ' ').toLowerCase()}${a.groupName ? ` **${a.groupName}**` : ''}`);
      break;
    }
    default: {
      const pretty = toolName.replace(/_/g, ' ');
      lines.push(`- Execute **${pretty}**${a.name ? ` on **${a.name}**` : ''}`);
      break;
    }
  }
  return lines;
}

/**
 * Formats a concise, plain-English rundown for a single mutating tool call.
 */
export function formatApprovalRundown(toolName: string, args: any, modelPreamble?: string): string {
  return formatBatchApprovalRundown([{ name: toolName, args }], modelPreamble);
}

/**
 * Formats a single combined plain-English rundown for one or more mutating tool calls
 * so one user prompt always requires at most ONE "Proceed" approval.
 */
export function formatBatchApprovalRundown(
  pendingTools: Array<{ name: string; args: any }>,
  modelPreamble?: string
): string {
  const lines = pendingTools.flatMap((t) => formatApprovalRundownLines(t.name, t.args));
  const cleanPreamble = modelPreamble && modelPreamble.trim() ? modelPreamble.trim() : '';

  if (cleanPreamble) {
    return `${cleanPreamble}\n\n**Queued studio actions:**\n${lines.join('\n')}\n\nClick **Proceed** below to apply these changes live on the canvas.`;
  }

  return `**Here's what I plan to do:**\n${lines.join('\n')}\n\nClick **Proceed** below to apply these changes live on the canvas.`;
}

/**
 * Shared 20-subsystem summary used in both runAgentLoop and resumeAgentLoop.
 */
export const AURORA_CORE_SUBSYSTEMS_SUMMARY = `1. You have a deep understanding of Aurora's 20 core subsystems:
   - Module Studio: 12-column config layout grid (tabs, sub-tabs, 88 field/platform block types including AI Agent Runner, Rules & Scoring, Approvals Panel, Catalog Line Items, Document Generator, Drive Folder, Inbox Thread, Saved Query Table, Booking Slot, Automation Action, Invoices & Billing, Transactions & Refunds, Inventory Stock, Time & Billing, Workflow Stage, SLA Countdown, Report Embed, Knowledge Base, Notes & Reminders, Relationship Graph, and Global Metric; 11 master views, 5 detail views).
   - Form Studio: Standalone & module-bound intake forms (classic, multi-step wizard, conversational), Brand Kit theming, Save & Resume Drafts, signed prefill links, People & Organisations mapping, post-submit Rules/Workflows/Email/PDF/Connectors, and funnel analytics.
   - Workflow Studio: START/STATUS/APPROVAL/DECISION/ACTION/DELAY/CODE_TRANSFORM/END flows, SLAs, escalations, dry-run simulation, and Rules Studio stage guards.
   - Automations Studio: Event/CRON/SLA/KPI/Test/Webhook triggers, precondition guards, shared action library, retry/DLQ resilience, and dry-run simulation.
   - Integrations Studio: Custom Nexus Connectors (vaulted OAuth2/API key auth, retry policies, ioSchema, fieldMappings) and HMAC-signed webhooks.
   - Site Studio & Page Builder: Public/customer portals (SEO, themes, chat widget) and workspace pages (12-column widgets, global filter bar, access control).
   - Content / Composer Studio: Branded PDF/email/letter DocumentTemplates with merge tokens and conditional blocks.
   - Agent Studio: Workforce AI agents (modelConfig, tools, knowledge, portal/inbox/API channels, approval guardrails, Queue AutoPilot, hybrid memory, evals).
   - Role & Security Studio: RBAC policies (module/row/field-level visibility, workflow/approval limits, AI feature overrides) and Org Graph (TenantMember, Team, Position).
   - Rules & Validation Studio: Module Error/Warning/Info rules, reusable global Function rulesets, PAUSED toggle, dry-run simulation, and scheduled data-quality sweeps.
   - Queue Studio: Operational queues with routing conditions, SLAs, escalations, round-robin assignment, and Queue AutoPilot.
   - KPI & Metric Studio: Global metrics, scorecards, wallboards with RLS, monthly/dynamic targets, and KPI_THRESHOLD_BREACH automations.
   - Search Studio: Visual Search Builder canvas with cross-module bindings, faceted filters, and saved views.
   - Test Studio & QA Hub: Automated UI, Manual UAT, API/Workflow, and Hybrid test suites, encrypted Sign-In Profiles, datasets, schedules, defect logging, and Solution Deployment Gates.
   - Lists Studio: Global Lists with 17 column types, linked lists, SCD Type 2 effective dating, governance modes, and connector sync ("propose_list_changes" for 1-click Apply).
   - Queries Studio: SQL & Visual data queries ("propose_query_changes" with read-only PostgreSQL + :param_name for 1-click Apply).
   - Menu Studio: Workspace navigation menus, sections, role visibility, and App Profiles ("propose_menu_changes" for 1-click Apply).
   - Report Studio: Executive reports and visual dashboards ("propose_report_changes" for 1-click Apply; executive narratives on request).
   - Brand Studio: Brand Kits, light/dark tokens, typography scale, WCAG contrast, and Brand Lock (inline \`\`\`brand JSON card for 1-click Apply).
   - Template Catalog: Universal template registry across all builders (template_catalogs table: builder_type, industry, category, payload).
   - STUDIO APPROVAL & REAL-TIME CANVAS PROTOCOL (MANDATORY):
     1. Whenever the user asks you to add, edit, or remove anything in any Aurora Studio, ALWAYS include a concise, plain-English **rundown of EVERY change you plan to make** (all fields, tabs, rules, widgets, steps, or settings) in your text response BEFORE/ALONGSIDE your tool calls.
     2. Emit ALL mutating tool calls for the user's request together in the SAME turn (batch/parallel tool calls) rather than one at a time, so the system can present the complete rundown and ask for ONE "Proceed" approval.
     3. Never claim changes are already applied before the user clicks "Proceed". Once the user clicks "Proceed", all changes execute and appear live on the studio canvas in real time.`;
