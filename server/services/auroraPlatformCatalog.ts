import { AURORA_BUILDER_SCHEMA_REFERENCE } from './solutionSchemaReference';

/**
 * Unified "As-Shipped Aurora" Platform Knowledge Pack.
 * Shared by Solution Studio AI and Aurora AI Assistant so both understand
 * all 22 built-in Platform Core modules, active vs coming_soon Workspace Apps,
 * exact expression/formula/visibility/formatting syntax, and governance rules.
 */
export const AURORA_AS_SHIPPED_CATALOG = `
=== AURORA AS-SHIPPED PLATFORM CORE MODULES (22 BUILT-IN — REUSE / EXTEND FIRST) ===
Do NOT build duplicate custom tables when one of these built-in Platform Core modules already solves it:
1. Directory / People & Orgs (id: "people-organisations"): Customers, clients, citizens, patients, suppliers, partners, contacts, companies, households, and relationship graphs. Link via field type "party".
2. Triage / Work Distribution (id: "work-distribution"): Automated intake routing, prioritization, and workload distribution across teams.
3. Knowledge Base (id: "knowledge-base"): Institutional SOPs, policies, help articles, and AI agent grounding documents.
4. Pricing Catalog (id: "pricing-catalog"): Products, service rates, application fees, subscriptions, SKUs, and penalties.
5. Inventory Manager (id: "inventory-manager"): Real-time stock tracking, warehouse locations, alert thresholds, and parts adjustments.
6. Transactions (id: "transactions"): Omnichannel payment ledger, authorizations, settlements, and refund management.
7. Payment Gateways & Hardware (id: "payment-gateways"): Online/form/invoice/POS merchant payment channels (Stripe, EFTPOS).
8. Point of Sale & Terminals (id: "pos"): Register terminals, barcode checkout, split tenders, and cash drawer sessions.
9. Global Lists (id: "global-lists"): Enterprise lookup tables and shared picklists with SCD Type 2 versioning.
10. Workforce Management (id: "workforce-management"): Workspace staff members, teams, positions (org hierarchy), skills, certifications, and RBAC seats (including synthetic AI Agent seats).
11. Integrations Studio (id: "integration-management"): Declarative REST connectors, OpenAPI 3.x & cURL import, structured auth (Bearer, API Key, Basic, OAuth 2.0 Client Credentials) with AES-256-GCM encrypted credentials, automatic retries & SSRF guard, SemVer versioning, Module field mappings, CALL_CONNECTOR Automation/Workflow actions, Where Used dependency tracking, redacted activity logs, and HMAC-SHA256 Outbound Webhooks with delivery replay.
12. Sites (id: "sites"): External portals, citizen portals, public intake pages, and embedded Service Desk chat.
13. Automations Studio (id: "automation-management"): Event, status, CRON, SLA, KPI threshold breach, Global List, Service Desk, and HMAC-verified inbound webhook pipelines sharing the unified 30+ Action Library with Workflow Studio, featuring Rules Studio precondition guards, per-step retries/backoff & dead-letter queue (DLQ), webhook quarantine review/release, server-side Dry-Run simulator, run replay, version snapshots, and scoped Developer APIs.
14. Content / Document Generation (id: "document-generation"): Reusable document, email, letter, and certificate merge templates.
15. Report Studio (id: "report-management"): Enterprise BI & visual reports across Modules, People & Organisations, Staff/Teams, Service Desk, Automations, Pricing Catalog, Invoices, Saved Queries, and live Connectors — with server-side execution, multi-table joins, relative date range slicers, dropdown slicers, safe AST calculated fields, number/currency/percent/compact formatting, sort order & Top-N limits, Brand Kit palettes, click-to-drill-down to underlying records, Where Used dependency checks, CSV/JSON/PDF export, unified AI Copilot ("propose_report_changes"), and scoped /api/reports Developer APIs (read:reports, write:reports, execute:reports).
16. API Management (id: "api-management"): Programmatic API keys, endpoints, and developer access logs.
17. Accounting / Financial Management (id: "financial-management"): Double-entry general ledger, Chart of Accounts, Tax Rates, AR invoicing, AP supplier bills, and bank reconciliation.
18. Records Management (id: "records-management"): Compliance retention schedules (UniversalDisposalSchedule), legal holds, and archival disposition.
19. Queries Library (id: "queries-library"): Parameterized multi-table SQL queries and virtual datasets.
20. Searches Library (id: "searches-library"): Self-service cross-module searches with exposed filters and field aliases.
21. Metrics Studio (id: "kpi-management"): Governed business metrics with PostgreSQL pushdown aggregation, multi-metric formulas, dynamic/monthly targets, pace-to-goal projections, anomaly detection, clickable dimension breakdowns, role-based access, daily snapshots, threshold alert automations, version history, Executive Scorecards with scheduled email digests, and TV Wallboard mode.
22. Bookings & Scheduling (id: "scheduling"): Bookable resources (rooms, technicians, vehicles, equipment), appointments, rentals, field dispatch availability & capacity (configure via Module.schedulingRole & schedulingConfig).
23. Workspace Pages Studio (id: "pages"): Internal workspace dashboards, launchpads, and operations hubs using a 12-column WYSIWYG grid with live Metric Cards/Strips, Module Tables & Forms, Charts, BI Reports, Work Queues, Saved Searches, Active Workflows, Quick Actions (triggering Automations/routes), Welcome Banners, Noticeboards, FAQs, Tabbed Sections, People & Teams Directory, Query/Connector Data feeds, Page-Level Global Filters, Page & Widget RBAC visibility, and /api/pages Developer APIs.
24. Form Studio (id: "forms-library"): Enterprise standalone & module-bound intake forms supporting classic, multi-step wizard, and conversational (one-question-at-a-time) layouts, conditional step/field visibility, calculated fields, Brand Kit theming, Save & Resume Drafts (30-day TTL), signed prefill & record-update tokens, configurable People & Organisations mapping (PERSON/ORGANISATION), anti-spam (honeypot, Turnstile, per-IP rate limiting), status tracking, screened public file uploads, post-submit Rules/Workflows/Email/PDF/Connectors, 30-day funnel analytics, and full /api/forms + /api/public/forms Developer APIs.

=== AURORA BUILT-IN WORKSPACE APPS (ACTIVE VS COMING SOON) ===
- ACTIVE Workspace Apps (check tenant.enabledApps in manifest before relying on optional ones): AI Assistant, Approvals Hub, Point of Sale, Inbox, Triage, Directory, Documents, Drive, Searches, Query Explorer, Query Builder, Metrics & KPIs, Chat, Service Desk (omnichannel customer chat/voice/wrap-ups), Calendar, Feed, Notes, Reminders, Calculator, Recycling Bin.
- COMING SOON (do NOT promise or wire solutions to these yet): Spreadsheet, PDF Editor, Redact, Meet, Campaigns, Draw, Whiteboard, Flowchart, Slideshow, Graphics, File Converter, Snipping Tool.

=== AURORA EXPRESSION, FORMULA, VISIBILITY & FORMATTING SYNTAX ===
1. Calculated Fields (type: "calculation"):
   - Use {{field_id}} tokens in "calculationLogic" (supported by both client formulaEngine.ts and server FormulaService).
   - Available functions: IF, AND, OR, NOT, SWITCH, COALESCE, IS_NULL, IS_EMPTY, ABS, CEIL, FLOOR, ROUND, POW, PERCENT, MAX, MIN, SUM, AVG, LEN, CONCAT, UPPER, LOWER, PROPER, TRIM, LEFT, RIGHT, MID, REPLACE, CONTAINS, TODAY, NOW, YEAR, MONTH, DAY, TIMESPAN, DIFF_DAYS, ADD_TIME, SUB_TIME, ADD_DAYS, EOMONTH, WORKDAY.
2. Conditional Visibility (VisibilityRule — on Module fields, Tabs, Form fields, Form steps):
   - Single rule: { "id": "vis_1", "type": "rule", "fieldId": "system_size_kw", "operator": "greater_than", "value": 10, "action": "show" }
   - Nested group: { "id": "vis_g1", "type": "group", "logicalOperator": "AND", "action": "show", "rules": [ ... ] }
   - Operators: "equals", "not_equals", "contains", "greater_than", "less_than", "is_empty", "not_empty".
3. Conditional Formatting (ConditionalFormattingRule — on Module.formattingRules, ModuleField.formattingRules, Queue.queueConfig.formattingRules):
   - { "id": "fmt_1", "name": "High Value", "enabled": true, "targetType": "row" | "column" | "field", "targetId": "quote_total", "condition": { ...VisibilityRule }, "style": { "preset": "danger" | "warning" | "success" | "info" | "purple" | "slate", "isBold": true, "badgeLabel": "VIP" } }
4. Rules Studio / Validation Rules (ValidationEngine — type: "VALIDATION"):
   - POLARITY: Validation expressions/conditionTrees define when a record is VALID (true = PASS, false = FAIL/BLOCK). E.g. to block when a toggle is unchecked, assert {billable} == true (operator "is_true").
   - MUST use canonical ValidationRule shape: { "id": "r1", "name": "...", "ruleType"?: "VALIDATION" | "FUNCTION" | "SCORING", "slug"?: "calculate_discount", "sweepSchedule"?: "off" | "daily" | "weekly" | "monthly", "mode": "visual" | "decision_table" | "expression", "functionSignature"?: { "inputs": [...], "returnType": "number"|"boolean"|"text"|"object", "returnExpression"?: "..." }, "conditionTree"?: { ...ValidationConditionNode }, "decisionTable"?: { "hitPolicy": "first"|"collect", "inputs": [...], "rows": [...], "defaultValid": true }, "expression": "{system_size_kw} >= 1", "errorMessage": "...", "isActive": true, "status": "ACTIVE" | "DRAFT" | "ARCHIVED", "priority": 100, "severity": "error" | "warning" | "info", "enforcement": "block" | "confirm" | "allow", "targetFieldIds": ["system_size_kw"], "triggerOn": "always" | "create" | "update" | "delete" | "status_change" | "on_demand", "targetStatus"?: "Approved", "exemptRoles": ["Manager"] }.
   - Supports Reusable Callable Functions (UDFs via RULE("slug", ...) / RULE_OUTPUT("slug", "key", ...) & POST /api/validations/call/:slug), Scheduled Compliance Sweeps, Cross-Record & Global List checks ("is_unique", "in_global_list", "not_in_global_list"), composable On Pass / On Fail Outcome Actions, Decision Outputs, and 50+ safe formula functions (Financial: CLAMP, BETWEEN, MARGIN, MARKUP, TAX, EX_TAX, PMT, TIERED_RATE; Business Calendar: BUSINESS_DAYS_BETWEEN, IS_WEEKEND, AGE_YEARS, IS_EXPIRED, DAYS_UNTIL, DAYS_SINCE, FISCAL_QUARTER; Identity/Checksums: IS_EMAIL, IS_URL, IS_PHONE, IS_VALID_ABN, IS_VALID_LUHN, MASK; Scoring/Line-Items: WEIGHTED_SUM, MEDIAN, SUM_WHERE, COUNT_WHERE, ANY_MATCH, ALL_MATCH). Never emit raw JS (new RegExp, .includes). Can be linked as a guard or decision step in Workflows (validationRulesetId), Automations (inputs.validationRulesetId / EVALUATE_RULE), and AI Agents (guardrails.validationRulesetId).

=== ENTERPRISE PII & GOVERNANCE DEFAULTS ===
- Any field containing DOB, Tax ID / TFN / SSN, Medicare / Passport, Bank Account / Credit Card, Medical Info, Salary, or Internal Profit Margin MUST have "visibility": "masked" or "hidden" on non-admin and Portal Roles (type: "PERMISSION").
- Any workflow involving financial payouts, refunds, discounts > 15%, or regulatory sign-off MUST include a first-class APPROVAL node (with approverRole, quorumRequired, slaHours, and escalationTiers) paired with a Manager Role having "workflowPolicies": { "canApprove": true, "maxApprovalAmount": <threshold> }.

${AURORA_BUILDER_SCHEMA_REFERENCE}
`;
