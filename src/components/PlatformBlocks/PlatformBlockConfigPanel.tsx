import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { platformApiFetch } from './api';
import type {
  AiAgentBlockConfig,
  ApprovalPanelBlockConfig,
  AutomationBlockConfig,
  BookingSlotBlockConfig,
  CatalogItemsBlockConfig,
  DocumentTemplateBlockConfig,
  DriveFolderBlockConfig,
  InboxThreadBlockConfig,
  InvoiceLedgerBlockConfig,
  TransactionsLedgerBlockConfig,
  InventoryStockBlockConfig,
  TimeTrackerBlockConfig,
  WorkflowStageBlockConfig,
  SlaTimerBlockConfig,
  ReportWidgetBlockConfig,
  KnowledgeBaseBlockConfig,
  NotesRemindersBlockConfig,
  RelationshipGraphBlockConfig,
  RuleEvaluatorBlockConfig,
  SavedQueryBlockConfig,
} from './types';

interface PlatformBlockConfigPanelProps {
  field: any;
  allFields?: Array<{ id: string; label: string; type: string }>;
  onUpdate: (patch: Record<string, any>) => void;
}

const inputCls =
  'w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30';
const labelCls = 'block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1 px-0.5';

export const PlatformBlockConfigPanel: React.FC<PlatformBlockConfigPanelProps> = ({
  field,
  allFields = [],
  onUpdate,
}) => {
  const platform = usePlatform();
  const tenantId = platform?.tenant?.id || 'default-tenant';
  const type = field?.type;

  const [options, setOptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setOptions([]);
      if (
        ![
          'automation', 'document_template', 'ai_agent', 'rule_evaluator', 'saved_query',
          'booking_slot', 'booking', 'report_widget', 'workflow_stage', 'inventory_stock',
        ].includes(type)
      ) {
        return;
      }
      setLoading(true);
      try {
        if (type === 'automation') {
          const res = await platformApiFetch<any>(tenantId, '/api/automations');
          if (active) setOptions(Array.isArray(res) ? res : res?.automations || []);
        } else if (type === 'document_template') {
          const res = await platformApiFetch<any>(tenantId, '/api/content/templates');
          if (active) setOptions(Array.isArray(res) ? res : res?.templates || []);
        } else if (type === 'ai_agent') {
          const res = await platformApiFetch<any>(tenantId, '/api/agents');
          if (active) setOptions(Array.isArray(res) ? res : res?.agents || []);
        } else if (type === 'rule_evaluator') {
          const res = await platformApiFetch<any>(tenantId, '/api/validations');
          if (active) setOptions(Array.isArray(res) ? res : res?.rulesets || []);
        } else if (type === 'saved_query') {
          const res = await platformApiFetch<any>(tenantId, '/api/saved-queries');
          if (active) setOptions(Array.isArray(res) ? res : res?.queries || []);
        } else if (type === 'booking_slot' || type === 'booking') {
          const res = await platformApiFetch<any>(tenantId, '/api/scheduling');
          const list = res?.state?.resources || res?.resources || [];
          if (active) setOptions(Array.isArray(list) ? list : []);
        } else if (type === 'report_widget') {
          const res = await platformApiFetch<any>(tenantId, '/api/reports');
          if (active) setOptions(Array.isArray(res) ? res : res?.reports || []);
        } else if (type === 'workflow_stage') {
          const res = await platformApiFetch<any>(tenantId, '/api/workflows');
          if (active) setOptions(Array.isArray(res) ? res : res?.workflows || []);
        } else if (type === 'inventory_stock') {
          const res = await platformApiFetch<any>(tenantId, '/api/pricing-catalog');
          if (active) setOptions(Array.isArray(res) ? res : []);
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [type, tenantId]);

  const numericFields = allFields.filter((f) => ['number', 'currency', 'calculation'].includes(f.type));
  const textFields = allFields.filter((f) => ['text', 'longText', 'textarea', 'richtext', 'email'].includes(f.type));
  const emailFields = allFields.filter((f) => ['email', 'text'].includes(f.type));

  if (type === 'booking_slot' || type === 'booking') {
    const cfg: BookingSlotBlockConfig = field.bookingConfig || {};
    const patchCfg = (p: Partial<BookingSlotBlockConfig>) =>
      onUpdate({ bookingConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Scheduling Archetype</label>
          <select
            value={cfg.archetype || 'APPOINTMENT'}
            onChange={(e) => patchCfg({ archetype: e.target.value as any })}
            className={inputCls}
          >
            <option value="APPOINTMENT">Appointment</option>
            <option value="RENTAL">Rental / Asset Hold</option>
            <option value="FIELD_SERVICE">Field Service Dispatch</option>
            <option value="CAPACITY">Capacity / Seat Booking</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Default Slot Duration (minutes)</label>
          <input
            type="number"
            min={15}
            max={480}
            step={15}
            value={cfg.durationMinutes ?? 60}
            onChange={(e) => patchCfg({ durationMinutes: Number(e.target.value) || 60 })}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Resource Filter (Optional)</label>
          <select
            value={cfg.resourcePoolId || ''}
            onChange={(e) => patchCfg({ resourcePoolId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">All Bookable Resources</option>
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name || r.title || r.id}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Customer Name Field (Optional)</label>
          <select
            value={cfg.customerFieldId || ''}
            onChange={(e) => patchCfg({ customerFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Auto-detect from record</option>
            {allFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.autoConfirm !== false}
            onChange={(e) => patchCfg({ autoConfirm: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Auto-confirm reservations
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowNotes !== false}
            onChange={(e) => patchCfg({ allowNotes: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow booking notes
        </label>
      </div>
    );
  }

  if (type === 'automation') {
    const cfg: AutomationBlockConfig = field.automationConfig || {};
    const patchCfg = (p: Partial<AutomationBlockConfig>) =>
      onUpdate({ automationConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Target Automation {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.automationId || ''}
            onChange={(e) => {
              const found = options.find((a) => a.id === e.target.value);
              patchCfg({ automationId: e.target.value, automationName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Select Automation...</option>
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} {a.isActive === false ? '(Inactive)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Action Button Label</label>
          <input
            type="text"
            value={cfg.buttonLabel || ''}
            onChange={(e) => patchCfg({ buttonLabel: e.target.value })}
            placeholder="e.g. Send Quote & Notify"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Button Style</label>
          <select
            value={cfg.variant || 'primary'}
            onChange={(e) => patchCfg({ variant: e.target.value as any })}
            className={inputCls}
          >
            <option value="primary">Indigo (Primary)</option>
            <option value="emerald">Emerald (Success)</option>
            <option value="amber">Amber (Caution)</option>
            <option value="rose">Rose (Destructive)</option>
            <option value="secondary">Neutral Dark</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.confirmBeforeRun)}
            onChange={(e) => patchCfg({ confirmBeforeRun: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Require confirmation before running
        </label>
        {cfg.confirmBeforeRun && (
          <div>
            <label className={labelCls}>Confirmation Message</label>
            <input
              type="text"
              value={cfg.confirmMessage || ''}
              onChange={(e) => patchCfg({ confirmMessage: e.target.value })}
              placeholder="Are you sure you want to run this action?"
              className={inputCls}
            />
          </div>
        )}
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showRunHistory !== false}
            onChange={(e) => patchCfg({ showRunHistory: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show recent run history
        </label>
      </div>
    );
  }

  if (type === 'document_template') {
    const cfg: DocumentTemplateBlockConfig = field.documentTemplateConfig || {};
    const patchCfg = (p: Partial<DocumentTemplateBlockConfig>) =>
      onUpdate({ documentTemplateConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Default Content Template {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.templateId || ''}
            onChange={(e) => {
              const found = options.find((t) => t.id === e.target.value);
              patchCfg({ templateId: e.target.value, templateName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Any Content Template (user chooses)</option>
            {options.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Filename Pattern (Optional)</label>
          <input
            type="text"
            value={cfg.defaultFileNamePattern || ''}
            onChange={(e) => patchCfg({ defaultFileNamePattern: e.target.value })}
            placeholder="e.g. Quote_{{_record_key}}"
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowTemplateSwitch !== false}
            onChange={(e) => patchCfg({ allowTemplateSwitch: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow user to switch template at runtime
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showPreview !== false}
            onChange={(e) => patchCfg({ showPreview: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show live Preview button
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showHistory !== false}
            onChange={(e) => patchCfg({ showHistory: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show generated document history
        </label>
      </div>
    );
  }

  if (type === 'catalog_items') {
    const cfg: CatalogItemsBlockConfig = field.catalogConfig || {};
    const patchCfg = (p: Partial<CatalogItemsBlockConfig>) =>
      onUpdate({ catalogConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Selection Mode</label>
          <select
            value={cfg.mode || 'line_items'}
            onChange={(e) => patchCfg({ mode: e.target.value as any })}
            className={inputCls}
          >
            <option value="line_items">Multi-Row Line Items Grid</option>
            <option value="single_picker">Single Catalog Item Picker</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Currency</label>
            <input
              type="text"
              value={cfg.currencySymbol || '$'}
              onChange={(e) => patchCfg({ currencySymbol: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Default Tax %</label>
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={cfg.defaultTaxRate ?? 10}
              onChange={(e) => patchCfg({ defaultTaxRate: Number(e.target.value) })}
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>Sync Grand Total to Field (Optional)</label>
          <select
            value={cfg.totalTargetFieldId || ''}
            onChange={(e) => patchCfg({ totalTargetFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">None</option>
            {numericFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowDiscount !== false}
            onChange={(e) => patchCfg({ allowDiscount: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow line-level discounts
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCustomItems !== false}
            onChange={(e) => patchCfg({ allowCustomItems: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow ad-hoc custom line items
        </label>
      </div>
    );
  }

  if (type === 'ai_agent') {
    const cfg: AiAgentBlockConfig = field.aiAgentConfig || {};
    const patchCfg = (p: Partial<AiAgentBlockConfig>) =>
      onUpdate({ aiAgentConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Workforce AI Agent {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.agentId || ''}
            onChange={(e) => {
              const found = options.find((a) => a.id === e.target.value);
              patchCfg({ agentId: e.target.value, agentName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Select AI Agent...</option>
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Run Button Label</label>
          <input
            type="text"
            value={cfg.buttonLabel || ''}
            onChange={(e) => patchCfg({ buttonLabel: e.target.value })}
            placeholder="e.g. Run Compliance Review"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Prompt Template (supports {"{{field_id}}"})</label>
          <textarea
            rows={3}
            value={cfg.promptTemplate || ''}
            onChange={(e) => patchCfg({ promptTemplate: e.target.value })}
            placeholder="Review this record and summarize key risks..."
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Apply Output to Field (Optional)</label>
          <select
            value={cfg.outputTargetFieldId || ''}
            onChange={(e) => patchCfg({ outputTargetFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">None (Display only)</option>
            {textFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCustomPrompt !== false}
            onChange={(e) => patchCfg({ allowCustomPrompt: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow user to enter custom prompt override
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.autoRunOnLoad)}
            onChange={(e) => patchCfg({ autoRunOnLoad: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Auto-run when record opens (if empty)
        </label>
      </div>
    );
  }

  if (type === 'rule_evaluator') {
    const cfg: RuleEvaluatorBlockConfig = field.ruleEvaluatorConfig || {};
    const patchCfg = (p: Partial<RuleEvaluatorBlockConfig>) =>
      onUpdate({ ruleEvaluatorConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Rules Studio Ruleset {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.rulesetId || ''}
            onChange={(e) => {
              const found = options.find((r) => r.id === e.target.value);
              patchCfg({ rulesetId: e.target.value, rulesetName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Select Ruleset...</option>
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.ruleType || 'VALIDATION'})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Highlight Score / Output Key (Optional)</label>
          <input
            type="text"
            value={cfg.scoreOutputKey || ''}
            onChange={(e) => patchCfg({ scoreOutputKey: e.target.value })}
            placeholder="e.g. risk_score or eligibility_tier"
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.autoEvaluate !== false}
            onChange={(e) => patchCfg({ autoEvaluate: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Auto-evaluate live as record changes
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showOutputs !== false}
            onChange={(e) => patchCfg({ showOutputs: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Display decision table / function outputs
        </label>
      </div>
    );
  }

  if (type === 'approval_panel') {
    const cfg: ApprovalPanelBlockConfig = field.approvalPanelConfig || {};
    const patchCfg = (p: Partial<ApprovalPanelBlockConfig>) =>
      onUpdate({ approvalPanelConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Approval Category Filter</label>
          <select
            value={cfg.categoryFilter || 'ALL'}
            onChange={(e) => patchCfg({ categoryFilter: e.target.value as any })}
            className={inputCls}
          >
            <option value="ALL">All Categories</option>
            <option value="WORKFLOW">Workflow Approvals</option>
            <option value="INVOICE">Invoices</option>
            <option value="LEAVE">Leave Requests</option>
            <option value="RMA">Returns / RMAs</option>
            <option value="REQUEST">Employee Requests</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowInlineDecide !== false}
            onChange={(e) => patchCfg({ allowInlineDecide: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow inline Approve / Reject buttons
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.requireNotesOnReject !== false}
            onChange={(e) => patchCfg({ requireNotesOnReject: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Require rejection reason notes
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.showCompleted)}
            onChange={(e) => patchCfg({ showCompleted: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Include completed / historical approvals
        </label>
      </div>
    );
  }

  if (type === 'saved_query') {
    const cfg: SavedQueryBlockConfig = field.savedQueryConfig || {};
    const bindings = cfg.paramBindings || {};
    const patchCfg = (p: Partial<SavedQueryBlockConfig>) =>
      onUpdate({ savedQueryConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Saved Query {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.queryId || ''}
            onChange={(e) => {
              const found = options.find((q) => q.id === e.target.value);
              patchCfg({ queryId: e.target.value, queryName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Select Saved Query...</option>
            {options.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Max Rows</label>
          <input
            type="number"
            min={5}
            max={500}
            value={cfg.maxRows ?? 50}
            onChange={(e) => patchCfg({ maxRows: Number(e.target.value) || 50 })}
            className={inputCls}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className={labelCls}>Parameter Bindings (:param → Field)</label>
            <button
              type="button"
              onClick={() => patchCfg({ paramBindings: { ...bindings, [`param_${Object.keys(bindings).length + 1}`]: '' } })}
              className="text-[10px] font-semibold text-indigo-600 hover:underline flex items-center gap-0.5"
            >
              <Plus size={11} /> Add
            </button>
          </div>
          {Object.entries(bindings).map(([k, v]) => (
            <div key={k} className="flex items-center gap-1.5">
              <input
                type="text"
                value={k}
                onChange={(e) => {
                  const next = { ...bindings };
                  delete next[k];
                  next[e.target.value] = v;
                  patchCfg({ paramBindings: next });
                }}
                placeholder="param"
                className="w-24 px-2 py-1 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              />
              <input
                type="text"
                value={v}
                onChange={(e) => patchCfg({ paramBindings: { ...bindings, [k]: e.target.value } })}
                placeholder="field_id or _record_id"
                className="flex-1 px-2 py-1 text-[11px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              />
              <button
                type="button"
                onClick={() => {
                  const next = { ...bindings };
                  delete next[k];
                  patchCfg({ paramBindings: next });
                }}
                className="p-1 text-zinc-400 hover:text-rose-500"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowExportCsv !== false}
            onChange={(e) => patchCfg({ allowExportCsv: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow CSV export
        </label>
      </div>
    );
  }

  if (type === 'drive_folder') {
    const cfg: DriveFolderBlockConfig = field.driveFolderConfig || {};
    const patchCfg = (p: Partial<DriveFolderBlockConfig>) =>
      onUpdate({ driveFolderConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Default Classification</label>
          <select
            value={cfg.defaultClassification || 'Internal'}
            onChange={(e) => patchCfg({ defaultClassification: e.target.value })}
            className={inputCls}
          >
            <option value="Public">Public</option>
            <option value="Internal">Internal</option>
            <option value="Confidential">Confidential</option>
            <option value="Restricted">Restricted</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Accepted File Extensions (Optional)</label>
          <input
            type="text"
            value={cfg.acceptedExtensions || ''}
            onChange={(e) => patchCfg({ acceptedExtensions: e.target.value })}
            placeholder=".pdf,.docx,.png,.jpg"
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowUpload !== false}
            onChange={(e) => patchCfg({ allowUpload: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow file uploads
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enableAiOcr !== false}
            onChange={(e) => patchCfg({ enableAiOcr: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Enable AI OCR & metadata extraction
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.allowDelete)}
            onChange={(e) => patchCfg({ allowDelete: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow deleting non-held files
        </label>
      </div>
    );
  }

  if (type === 'inbox_thread') {
    const cfg: InboxThreadBlockConfig = field.inboxThreadConfig || {};
    const patchCfg = (p: Partial<InboxThreadBlockConfig>) =>
      onUpdate({ inboxThreadConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Counterparty Email Field</label>
          <select
            value={cfg.emailFieldId || ''}
            onChange={(e) => patchCfg({ emailFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Auto-detect (email / _record_key)</option>
            {emailFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Subject / Search Pattern (Optional)</label>
          <input
            type="text"
            value={cfg.subjectFilter || ''}
            onChange={(e) => patchCfg({ subjectFilter: e.target.value })}
            placeholder="e.g. {{_record_key}}"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Default Compose Subject Prefix</label>
          <input
            type="text"
            value={cfg.defaultSubjectPrefix || ''}
            onChange={(e) => patchCfg({ defaultSubjectPrefix: e.target.value })}
            placeholder="e.g. [Case]"
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCompose !== false}
            onChange={(e) => patchCfg({ allowCompose: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow composing new emails
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowReply !== false}
            onChange={(e) => patchCfg({ allowReply: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow inline replies
        </label>
      </div>
    );
  }

  if (type === 'invoice_ledger') {
    const cfg: InvoiceLedgerBlockConfig = field.invoiceLedgerConfig || {};
    const patchCfg = (p: Partial<InvoiceLedgerBlockConfig>) =>
      onUpdate({ invoiceLedgerConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Customer / Party Field (Optional)</label>
          <select
            value={cfg.partyFieldId || ''}
            onChange={(e) => patchCfg({ partyFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Auto-match by record</option>
            {allFields.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Default Invoice Amount Field (Optional)</label>
          <select
            value={cfg.defaultAmountFieldId || ''}
            onChange={(e) => patchCfg({ defaultAmountFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Manual entry</option>
            {numericFields.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Currency Symbol</label>
          <input
            type="text"
            value={cfg.currencySymbol || '$'}
            onChange={(e) => patchCfg({ currencySymbol: e.target.value })}
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCreateInvoice !== false}
            onChange={(e) => patchCfg({ allowCreateInvoice: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow creating invoices inline
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowMarkPaid !== false}
            onChange={(e) => patchCfg({ allowMarkPaid: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow Mark Paid action
        </label>
      </div>
    );
  }

  if (type === 'transactions_ledger') {
    const cfg: TransactionsLedgerBlockConfig = field.transactionsLedgerConfig || {};
    const patchCfg = (p: Partial<TransactionsLedgerBlockConfig>) =>
      onUpdate({ transactionsLedgerConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Currency</label>
            <input
              type="text"
              value={cfg.currencySymbol || '$'}
              onChange={(e) => patchCfg({ currencySymbol: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Max Rows</label>
            <input
              type="number"
              min={5}
              max={100}
              value={cfg.maxRows ?? 15}
              onChange={(e) => patchCfg({ maxRows: Number(e.target.value) || 15 })}
              className={inputCls}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.allowRefund)}
            onChange={(e) => patchCfg({ allowRefund: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Enable inline Refund button
        </label>
      </div>
    );
  }

  if (type === 'inventory_stock') {
    const cfg: InventoryStockBlockConfig = field.inventoryStockConfig || {};
    const patchCfg = (p: Partial<InventoryStockBlockConfig>) =>
      onUpdate({ inventoryStockConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Filter to Catalog Item (Optional) {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.catalogItemId || ''}
            onChange={(e) => patchCfg({ catalogItemId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">All Tracked Inventory Items</option>
            {options.map((i) => (
              <option key={i.id} value={i.id}>{i.name} {i.code ? `(${i.code})` : ''}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Low Stock Alert Threshold</label>
          <input
            type="number"
            min={0}
            value={cfg.lowStockThreshold ?? 10}
            onChange={(e) => patchCfg({ lowStockThreshold: Number(e.target.value) })}
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowAdjust !== false}
            onChange={(e) => patchCfg({ allowAdjust: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow +/- stock adjustments
        </label>
      </div>
    );
  }

  if (type === 'time_tracker') {
    const cfg: TimeTrackerBlockConfig = field.timeTrackerConfig || {};
    const patchCfg = (p: Partial<TimeTrackerBlockConfig>) =>
      onUpdate({ timeTrackerConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Default Hourly Rate</label>
            <input
              type="number"
              min={0}
              value={cfg.defaultHourlyRate ?? 150}
              onChange={(e) => patchCfg({ defaultHourlyRate: Number(e.target.value) })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Currency</label>
            <input
              type="text"
              value={cfg.currencySymbol || '$'}
              onChange={(e) => patchCfg({ currencySymbol: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowLiveTimer !== false}
            onChange={(e) => patchCfg({ allowLiveTimer: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show live Start / Stop timer
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.defaultBillable !== false}
            onChange={(e) => patchCfg({ defaultBillable: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Default entries as Billable
        </label>
      </div>
    );
  }

  if (type === 'workflow_stage') {
    const cfg: WorkflowStageBlockConfig = field.workflowStageConfig || {};
    const patchCfg = (p: Partial<WorkflowStageBlockConfig>) =>
      onUpdate({ workflowStageConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Workflow (Optional Override) {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.workflowId || ''}
            onChange={(e) => patchCfg({ workflowId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Auto-detect Module Workflow</option>
            {options.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showSubsteps !== false}
            onChange={(e) => patchCfg({ showSubsteps: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show stage substep checklists
        </label>
      </div>
    );
  }

  if (type === 'sla_timer') {
    const cfg: SlaTimerBlockConfig = field.slaTimerConfig || {};
    const patchCfg = (p: Partial<SlaTimerBlockConfig>) =>
      onUpdate({ slaTimerConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Due Date Field (Optional)</label>
          <select
            value={cfg.dueDateFieldId || ''}
            onChange={(e) => patchCfg({ dueDateFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">System Due Date (dueDate)</option>
            {allFields.filter((f) => f.type === 'date').map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Target SLA (Hours)</label>
            <input
              type="number"
              min={1}
              value={cfg.targetHours ?? 24}
              onChange={(e) => patchCfg({ targetHours: Number(e.target.value) || 24 })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Warn At (%)</label>
            <input
              type="number"
              min={10}
              max={99}
              value={cfg.warningThresholdPct ?? 75}
              onChange={(e) => patchCfg({ warningThresholdPct: Number(e.target.value) || 75 })}
              className={inputCls}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.businessHoursOnly)}
            onChange={(e) => patchCfg({ businessHoursOnly: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Business hours only (Operating Calendar)
        </label>
      </div>
    );
  }

  if (type === 'report_widget') {
    const cfg: ReportWidgetBlockConfig = field.reportWidgetConfig || {};
    const patchCfg = (p: Partial<ReportWidgetBlockConfig>) =>
      onUpdate({ reportWidgetConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>
            Report Studio Asset {loading && <Loader2 size={11} className="inline animate-spin ml-1" />}
          </label>
          <select
            value={cfg.reportId || ''}
            onChange={(e) => {
              const found = options.find((r) => r.id === e.target.value);
              patchCfg({ reportId: e.target.value, reportName: found?.name || '' });
            }}
            className={inputCls}
          >
            <option value="">Select Report...</option>
            {options.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.showHeader !== false}
            onChange={(e) => patchCfg({ showHeader: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Show report header & Studio link
        </label>
      </div>
    );
  }

  if (type === 'knowledge_base') {
    const cfg: KnowledgeBaseBlockConfig = field.knowledgeBaseConfig || {};
    const patchCfg = (p: Partial<KnowledgeBaseBlockConfig>) =>
      onUpdate({ knowledgeBaseConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Default Search Query (Optional)</label>
          <input
            type="text"
            value={cfg.searchQuery || ''}
            onChange={(e) => patchCfg({ searchQuery: e.target.value })}
            placeholder="e.g. Onboarding SOP"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Category / Document Type Filter</label>
          <input
            type="text"
            value={cfg.categoryFilter || ''}
            onChange={(e) => patchCfg({ categoryFilter: e.target.value })}
            placeholder="e.g. SOP, Policy, Guide"
            className={inputCls}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowSearch !== false}
            onChange={(e) => patchCfg({ allowSearch: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow live search inside block
        </label>
      </div>
    );
  }

  if (type === 'notes_reminders') {
    const cfg: NotesRemindersBlockConfig = field.notesRemindersConfig || {};
    const patchCfg = (p: Partial<NotesRemindersBlockConfig>) =>
      onUpdate({ notesRemindersConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Default Tab</label>
          <select
            value={cfg.defaultTab || 'notes'}
            onChange={(e) => patchCfg({ defaultTab: e.target.value as any })}
            className={inputCls}
          >
            <option value="notes">Notes</option>
            <option value="reminders">Reminders</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCreateNote !== false}
            onChange={(e) => patchCfg({ allowCreateNote: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow adding notes inline
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.allowCreateReminder !== false}
            onChange={(e) => patchCfg({ allowCreateReminder: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Allow adding reminders inline
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.showCompletedReminders)}
            onChange={(e) => patchCfg({ showCompletedReminders: e.target.checked })}
            className="rounded border-zinc-300 text-indigo-600"
          />
          Include completed reminders
        </label>
      </div>
    );
  }

  if (type === 'relationship_graph') {
    const cfg: RelationshipGraphBlockConfig = field.relationshipGraphConfig || {};
    const patchCfg = (p: Partial<RelationshipGraphBlockConfig>) =>
      onUpdate({ relationshipGraphConfig: { ...cfg, ...p } });
    return (
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Root Directory Entity Field (Optional)</label>
          <select
            value={cfg.partyFieldId || ''}
            onChange={(e) => patchCfg({ partyFieldId: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">Current Record</option>
            {allFields.filter((f) => f.type === 'party' || f.type === 'lookup').map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Graph Height (px)</label>
          <input
            type="number"
            min={200}
            max={800}
            step={20}
            value={cfg.heightPx ?? 340}
            onChange={(e) => patchCfg({ heightPx: Number(e.target.value) || 340 })}
            className={inputCls}
          />
        </div>
      </div>
    );
  }

  return null;
};
