import React, { useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  X,
  Plus,
  GripVertical,
  Trash2,
  Copy,
  Save,
  Crosshair,
  Table2,
  ListChecks,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
} from '../../Settings/ConfigurePrimitives';
import type {
  TestCase,
  TestCaseMode,
  TestCaseStatus,
  TestPriority,
  TestStep,
  TestStepAction,
} from '../../../types/testing';

const STEP_ACTIONS: Array<{ value: TestStepAction; label: string; group: string }> = [
  { value: 'NAVIGATE', label: 'Open Page or URL', group: 'Navigation' },
  { value: 'CLICK', label: 'Click Button or Link', group: 'Interaction' },
  { value: 'FILL', label: 'Type into Field', group: 'Interaction' },
  { value: 'SELECT', label: 'Choose Dropdown Option', group: 'Interaction' },
  { value: 'WAIT', label: 'Wait / Pause', group: 'Timing' },
  { value: 'ASSERT_VISIBLE', label: 'Check Element is Visible', group: 'Checks' },
  { value: 'ASSERT_TEXT', label: 'Check Page Shows Text', group: 'Checks' },
  { value: 'ASSERT_RECORD', label: 'Check Aurora Record Field', group: 'Checks' },
  { value: 'API_REQUEST', label: 'Send API / Webhook Request', group: 'Backend' },
  { value: 'MANUAL_CHECK', label: 'Manual UAT Sign-Off Check', group: 'Manual' },
];

const STEP_TEMPLATES: Array<{ label: string; steps: Omit<TestStep, 'id'>[] }> = [
  {
    label: 'Open & Verify Page',
    steps: [
      { action: 'NAVIGATE', instruction: 'Open target page', url: '/workspace' },
      { action: 'ASSERT_VISIBLE', instruction: 'Confirm primary content loads', target: { label: 'Create' } },
    ],
  },
  {
    label: 'API Health Check',
    steps: [
      { action: 'API_REQUEST', instruction: 'Verify API endpoint responds OK', url: 'https://example.com/health', expected: '200' },
    ],
  },
  {
    label: 'Verify Aurora Record',
    steps: [
      { action: 'ASSERT_RECORD', instruction: 'Confirm record status updated', target: { auroraFieldKey: 'status' }, expected: 'Approved' },
    ],
  },
  {
    label: 'Manual UAT Check',
    steps: [
      { action: 'MANUAL_CHECK', instruction: 'Verify business workflow and notifications', expected: 'Stakeholder confirms expected outcome' },
    ],
  },
];

export interface ModuleFieldOption {
  key: string;
  label: string;
}

export interface ConnectorOption {
  id: string;
  name: string;
  provider: string;
}

interface SortableStepRowProps {
  step: TestStep;
  index: number;
  moduleFields?: ModuleFieldOption[];
  connectors?: ConnectorOption[];
  onChange: (updated: TestStep) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const SortableStepRow: React.FC<SortableStepRowProps> = ({
  step,
  index,
  moduleFields = [],
  connectors = [],
  onChange,
  onDuplicate,
  onDelete,
}) => {
  const [showLocator, setShowLocator] = useState(
    Boolean(
      step.target?.auroraFieldKey ||
        step.target?.dataTestId ||
        step.target?.ariaRole ||
        step.target?.cssFallback
    )
  );

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: step.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const needsUrl = step.action === 'NAVIGATE' || step.action === 'API_REQUEST';
  const needsValue =
    step.action === 'FILL' ||
    step.action === 'SELECT' ||
    step.action === 'WAIT' ||
    step.action === 'API_REQUEST';
  const needsExpected =
    step.action === 'ASSERT_TEXT' ||
    step.action === 'ASSERT_VISIBLE' ||
    step.action === 'ASSERT_RECORD' ||
    step.action === 'MANUAL_CHECK' ||
    step.action === 'API_REQUEST';
  const needsLocator =
    step.action !== 'NAVIGATE' && step.action !== 'WAIT' && step.action !== 'MANUAL_CHECK';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 space-y-3 transition-shadow',
        isDragging && 'shadow-lg ring-2 ring-indigo-500/40 z-20 relative'
      )}
    >
      {/* Top Bar */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing"
          title="Drag to reorder"
        >
          <GripVertical size={15} />
        </button>

        <span className="w-6 h-6 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold flex items-center justify-center shrink-0">
          {index + 1}
        </span>

        <select
          value={step.action}
          onChange={(e) => onChange({ ...step, action: e.target.value as TestStepAction })}
          className={cn(CONFIGURE_INPUT, 'w-52 py-1.5 text-xs font-medium')}
        >
          {STEP_ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={step.instruction}
          onChange={(e) => onChange({ ...step, instruction: e.target.value })}
          placeholder="Human-readable step instruction (shown in QA Hub)..."
          className={cn(CONFIGURE_INPUT, 'flex-1 py-1.5 text-xs')}
        />

        <button
          type="button"
          onClick={onDuplicate}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
          title="Duplicate step"
        >
          <Copy size={13} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
          title="Remove step"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {/* Action-specific inputs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pl-8">
        {step.action === 'API_REQUEST' && connectors.length > 0 && (
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Nexus Connector (optional — reuse vaulted credentials)
            </label>
            <select
              value={step.connectorId || ''}
              onChange={(e) => onChange({ ...step, connectorId: e.target.value || undefined })}
              className={cn(CONFIGURE_INPUT, 'py-1.5 text-xs')}
            >
              <option value="">Direct HTTP URL (no connector)</option>
              {connectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.provider})
                </option>
              ))}
            </select>
          </div>
        )}

        {needsUrl && !(step.action === 'API_REQUEST' && step.connectorId) && (
          <div className="md:col-span-2">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Target Route or URL
            </label>
            <input
              type="text"
              value={step.url || ''}
              onChange={(e) => onChange({ ...step, url: e.target.value })}
              placeholder="/workspace/module/invoices or https://example.com/checkout"
              className={cn(CONFIGURE_INPUT, 'py-1.5 text-xs font-mono')}
            />
          </div>
        )}

        {needsValue && (
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              {step.action === 'WAIT' ? 'Duration (ms)' : 'Input Value (supports {{dataset.var}} / {{secret.key}})'}
            </label>
            <input
              type="text"
              value={step.value || ''}
              onChange={(e) => onChange({ ...step, value: e.target.value })}
              placeholder={step.action === 'WAIT' ? '1500' : '{{dataset.customerEmail}}'}
              className={cn(CONFIGURE_INPUT, 'py-1.5 text-xs font-mono')}
            />
          </div>
        )}

        {needsExpected && (
          <div className={needsValue ? '' : 'md:col-span-2'}>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Expected Outcome / Assertion
            </label>
            <input
              type="text"
              value={step.expected || ''}
              onChange={(e) => onChange({ ...step, expected: e.target.value })}
              placeholder="e.g. Status badge shows 'Approved'"
              className={cn(CONFIGURE_INPUT, 'py-1.5 text-xs')}
            />
          </div>
        )}
      </div>

      {/* Resilient Locator Accordion */}
      {needsLocator && (
        <div className="pl-8 pt-1">
          <button
            type="button"
            onClick={() => setShowLocator((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
          >
            {showLocator ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <Crosshair size={12} />
            <span>Element Targeting (Advanced)</span>
            {(step.target?.auroraFieldKey || step.target?.dataTestId || step.target?.label) && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                configured
              </span>
            )}
          </button>

          {showLocator && (
            <div className="mt-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Aurora Field</label>
                <input
                  type="text"
                  list={moduleFields.length > 0 ? `aurora-fields-${step.id}` : undefined}
                  value={step.target?.auroraFieldKey || ''}
                  onChange={(e) =>
                    onChange({ ...step, target: { ...step.target, auroraFieldKey: e.target.value } })
                  }
                  placeholder={moduleFields.length > 0 ? 'Pick or type a field key...' : 'invoice_total'}
                  className={cn(CONFIGURE_INPUT, 'py-1 text-[11px] font-mono')}
                />
                {moduleFields.length > 0 && (
                  <datalist id={`aurora-fields-${step.id}`}>
                    {moduleFields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Test ID</label>
                <input
                  type="text"
                  value={step.target?.dataTestId || ''}
                  onChange={(e) =>
                    onChange({ ...step, target: { ...step.target, dataTestId: e.target.value } })
                  }
                  placeholder="submit-invoice-btn"
                  className={cn(CONFIGURE_INPUT, 'py-1 text-[11px] font-mono')}
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Button or Field Label</label>
                <input
                  type="text"
                  value={step.target?.label || ''}
                  onChange={(e) =>
                    onChange({ ...step, target: { ...step.target, label: e.target.value } })
                  }
                  placeholder="Submit for Approval"
                  className={cn(CONFIGURE_INPUT, 'py-1 text-[11px]')}
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Element Type</label>
                <input
                  type="text"
                  value={step.target?.ariaRole || ''}
                  onChange={(e) =>
                    onChange({ ...step, target: { ...step.target, ariaRole: e.target.value } })
                  }
                  placeholder="button, textbox, combobox"
                  className={cn(CONFIGURE_INPUT, 'py-1 text-[11px] font-mono')}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] text-zinc-500 mb-0.5">CSS Selector (Fallback)</label>
                <input
                  type="text"
                  value={step.target?.cssFallback || ''}
                  onChange={(e) =>
                    onChange({ ...step, target: { ...step.target, cssFallback: e.target.value } })
                  }
                  placeholder='button[type="submit"]'
                  className={cn(CONFIGURE_INPUT, 'py-1 text-[11px] font-mono')}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface TestCaseEditorDrawerProps {
  testCase: TestCase;
  moduleFields?: ModuleFieldOption[];
  connectors?: ConnectorOption[];
  onClose: () => void;
  onSave: (updates: Partial<TestCase>) => Promise<void>;
}

export const TestCaseEditorDrawer: React.FC<TestCaseEditorDrawerProps> = ({
  testCase,
  moduleFields = [],
  connectors = [],
  onClose,
  onSave,
}) => {
  const [tab, setTab] = useState<'steps' | 'dataset' | 'details'>('steps');
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState(testCase.title);
  const [description, setDescription] = useState(testCase.description || '');
  const [mode, setMode] = useState<TestCaseMode>(testCase.mode);
  const [priority, setPriority] = useState<TestPriority>(testCase.priority);
  const [status, setStatus] = useState<TestCaseStatus>(testCase.status);
  const [preconditions, setPreconditions] = useState(testCase.preconditions || '');
  const [tagsText, setTagsText] = useState(Array.isArray(testCase.tags) ? testCase.tags.join(', ') : '');

  const [steps, setSteps] = useState<TestStep[]>(
    Array.isArray(testCase.steps)
      ? testCase.steps.map((s, idx) => ({
          ...s,
          id: s.id || `step_${Date.now()}_${idx}`,
        }))
      : []
  );

  // Dataset table state
  const initialDataset = Array.isArray(testCase.dataset) ? testCase.dataset : [];
  const initialCols = Array.from(
    new Set(initialDataset.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
  );
  const [columns, setColumns] = useState<string[]>(initialCols);
  const [rows, setRows] = useState<Record<string, string>[]>(
    initialDataset.map((r) => {
      const normalized: Record<string, string> = {};
      for (const k of initialCols) normalized[k] = r?.[k] != null ? String(r[k]) : '';
      return normalized;
    })
  );
  const [newColName, setNewColName] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSteps((prev) => {
      const oldIndex = prev.findIndex((s) => s.id === active.id);
      const newIndex = prev.findIndex((s) => s.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const addStep = (action: TestStepAction = mode === 'MANUAL' ? 'MANUAL_CHECK' : 'CLICK') => {
    setSteps((prev) => [
      ...prev,
      {
        id: `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        action,
        instruction: '',
      },
    ]);
  };

  const addColumn = () => {
    const clean = newColName.trim().replace(/[^a-zA-Z0-9_]/g, '_');
    if (!clean || columns.includes(clean)) return;
    setColumns((prev) => [...prev, clean]);
    setRows((prev) =>
      prev.length === 0 ? [{ [clean]: '' }] : prev.map((r) => ({ ...r, [clean]: '' }))
    );
    setNewColName('');
  };

  const addRow = () => {
    const blank: Record<string, string> = {};
    columns.forEach((c) => (blank[c] = ''));
    setRows((prev) => [...prev, blank]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        title: title.trim() || testCase.title,
        description: description.trim() || null,
        mode,
        priority,
        status,
        preconditions: preconditions.trim() || null,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        steps,
        dataset: rows,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
      <div className="w-full max-w-4xl bg-zinc-50 dark:bg-zinc-950 h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                {testCase.key}
              </span>
              <span className="text-[11px] text-zinc-500">v{testCase.version}</span>
            </div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white truncate mt-0.5">
              {title || 'Untitled Test Case'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className={CONFIGURE_SECONDARY_BTN}>
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className={cn(CONFIGURE_PRIMARY_BTN, 'gap-1.5')}
            >
              <Save size={13} />
              <span>{saving ? 'Saving...' : 'Save Test Case'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-5">
          {[
            { id: 'steps', label: `Steps & Assertions (${steps.length})`, icon: ListChecks },
            { id: 'dataset', label: `Dataset (${rows.length} rows)`, icon: Table2 },
            { id: 'details', label: 'Details & Preconditions', icon: SlidersHorizontal },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={cn(
                  'py-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  tab === t.id
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'steps' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-500">
                  Drag steps to reorder. Use <code className="font-mono text-indigo-600 dark:text-indigo-400">{'{{dataset.var}}'}</code> for parameterized inputs or <code className="font-mono text-indigo-600 dark:text-indigo-400">{'{{secret.key}}'}</code> for masked credentials.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {STEP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() =>
                        setSteps((prev) => [
                          ...prev,
                          ...tpl.steps.map((s, idx) => ({
                            ...s,
                            id: `step_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
                          })),
                        ])
                      }
                      className={cn(CONFIGURE_SECONDARY_BTN, 'text-[11px] py-1 px-2.5')}
                    >
                      + {tpl.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => addStep()}
                    className={cn(CONFIGURE_PRIMARY_BTN, 'text-[11px] py-1 px-2.5 gap-1')}
                  >
                    <Plus size={12} />
                    <span>Add Step</span>
                  </button>
                </div>
              </div>

              {steps.length === 0 ? (
                <div className="p-10 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-center space-y-2 bg-white dark:bg-zinc-900">
                  <Sparkles size={22} className="mx-auto text-indigo-500" />
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white">No steps yet</div>
                  <p className="text-[11px] text-zinc-500">
                    Add steps manually using the templates above, or launch the Process Recorder to capture clicks automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => addStep('NAVIGATE')}
                    className={cn(CONFIGURE_PRIMARY_BTN, 'mt-2 inline-flex items-center gap-1.5')}
                  >
                    <Plus size={13} />
                    <span>Add First Step</span>
                  </button>
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2.5">
                      {steps.map((step, index) => (
                        <SortableStepRow
                          key={step.id}
                          step={step}
                          index={index}
                          moduleFields={moduleFields}
                          connectors={connectors}
                          onChange={(updated) =>
                            setSteps((prev) => prev.map((s) => (s.id === step.id ? updated : s)))
                          }
                          onDuplicate={() =>
                            setSteps((prev) => {
                              const copy: TestStep = {
                                ...step,
                                id: `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                target: step.target ? { ...step.target } : undefined,
                              };
                              const next = [...prev];
                              next.splice(index + 1, 0, copy);
                              return next;
                            })
                          }
                          onDelete={() => setSteps((prev) => prev.filter((s) => s.id !== step.id))}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </>
          )}

          {tab === 'dataset' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-500">
                  Define parameterized data rows. Each column becomes available as <code className="font-mono">{'{{dataset.columnName}}'}</code>.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="New variable name (e.g. amount)"
                    className={cn(CONFIGURE_INPUT, 'w-56 py-1.5 text-xs')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addColumn();
                      }
                    }}
                  />
                  <button type="button" onClick={addColumn} className={CONFIGURE_SECONDARY_BTN}>
                    + Column
                  </button>
                  {columns.length > 0 && (
                    <button type="button" onClick={addRow} className={CONFIGURE_PRIMARY_BTN}>
                      + Row
                    </button>
                  )}
                </div>
              </div>

              {columns.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-center text-xs text-zinc-500 bg-white dark:bg-zinc-900">
                  Add your first dataset variable column above to parameterize this test case.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
                        <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase text-zinc-500 w-10">#</th>
                        {columns.map((col) => (
                          <th key={col} className="px-3 py-2 text-left font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                            <div className="flex items-center justify-between gap-2">
                              <span>{col}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setColumns((prev) => prev.filter((c) => c !== col));
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      const copy = { ...r };
                                      delete copy[col];
                                      return copy;
                                    })
                                  );
                                }}
                                className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                              >
                                <X size={11} />
                              </button>
                            </div>
                          </th>
                        ))}
                        <th className="w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="px-3 py-2 text-zinc-400">{rIdx + 1}</td>
                          {columns.map((col) => (
                            <td key={col} className="px-2 py-1.5">
                              <input
                                type="text"
                                value={row[col] || ''}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r, i) => (i === rIdx ? { ...r, [col]: e.target.value } : r))
                                  )
                                }
                                className={cn(CONFIGURE_INPUT, 'py-1 text-xs font-mono')}
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== rIdx))}
                              className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'details' && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Title</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={CONFIGURE_INPUT} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Execution Mode</label>
                  <select value={mode} onChange={(e) => setMode(e.target.value as TestCaseMode)} className={CONFIGURE_INPUT}>
                    <option value="AUTOMATED_UI">Automated UI</option>
                    <option value="MANUAL">Manual / UAT</option>
                    <option value="API_WORKFLOW">API & Workflow</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Priority</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as TestPriority)} className={CONFIGURE_INPUT}>
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value as TestCaseStatus)} className={CONFIGURE_INPUT}>
                    <option value="ACTIVE">Active</option>
                    <option value="DRAFT">Draft</option>
                    <option value="DEPRECATED">Deprecated</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={CONFIGURE_INPUT} />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Preconditions</label>
                <textarea
                  rows={2}
                  value={preconditions}
                  onChange={(e) => setPreconditions(e.target.value)}
                  placeholder="e.g. User logged in as Finance Approver; at least 1 unpaid invoice exists."
                  className={CONFIGURE_INPUT}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Tags (comma-separated)</label>
                <input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="smoke, regression, finance"
                  className={CONFIGURE_INPUT}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
