import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  Code,
  Hash,
  Search,
  FunctionSquare,
  ChevronLeft,
  ChevronRight,
  XCircle,
  SlidersHorizontal,
  Wand2,
  AlertCircle,
  Info,
  X,
  Table2,
  Database,
  Trash2,
  Calendar,
  Shield,
  ListFilter,
  Loader2,
  BarChart3,
  ScanSearch,
  GitBranch,
  Settings2,
  ChevronDown,
  Zap,
  Copy,
  Plus,
  RefreshCw,
  CornerDownRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import {
  ValidationRule,
  ValidationConditionNode,
  ValidationTestCase,
  DecisionTableConfig,
  RuleEvaluationTraceResult,
  RuleOutcomeAction,
  RuleArchetype,
  RuleRecordTrigger,
  RuleFunctionSignature,
  RuleFunctionParam,
  getEffectiveRuleTriggers,
  isNonDataLayoutField,
  evaluateRuleWithTrace,
  evaluateCallableRule,
  compileConditionTreeToExpression,
  validateExpressionSyntax,
} from '../../lib/validationEngine';
import {
  VisualRuleBuilder,
  createDefaultConditionGroup,
} from './VisualRuleBuilder';
import {
  DecisionTableEditor,
  createDefaultDecisionTable,
} from './DecisionTableEditor';
import { RuleCanvasEditor, RuleCanvasNodeId } from './RuleCanvasEditor';
import { OutcomeActionsEditor } from './OutcomeActionsEditor';
import { mergeWithSystemMetadataFields } from '../../config/platformModuleSchemas';

export interface ValidationsTabProps {
  validationRules: ValidationRule[];
  setValidationRules: React.Dispatch<React.SetStateAction<ValidationRule[]>>;
  fields: any[];
  selectedRuleId?: string | null;
  scopeLabel?: string;
  globalListData?: Record<string, any[]>;
  globalListNames?: string[];
  availableRoles?: Array<{ id: string; name: string }>;
  sampleRecords?: Array<{ id: string; label: string; data: Record<string, any> }>;
  loadingSampleRecords?: boolean;
  onScanExistingRecords?: () => Promise<{
    totalScanned: number;
    passedCount: number;
    failedCount: number;
    failingRecords: Array<{ id: string; label: string; message: string; severity: string }>;
  } | null>;
  analytics?: {
    totalEvaluations: number;
    totalViolations: number;
    totalBlocks: number;
    passRate: number;
    lastTriggeredAt: string | null;
    topFailingFields: Array<{ fieldId: string; count: number }>;
    recentViolations: Array<{
      at: string;
      recordLabel: string;
      ruleName: string;
      message: string;
      severity: string;
      enforcement: string;
    }>;
  } | null;
  ruleMeta?: {
    description: string;
    status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
    ruleType?: RuleArchetype;
    slug?: string;
    sweepSchedule?: 'off' | 'daily' | 'weekly' | 'monthly';
    priority: number;
    stopOnFirstError: boolean;
    effectiveFrom: string;
    effectiveTo: string;
  };
  onRuleMetaChange?: (
    patch: Partial<{
      description: string;
      status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
      ruleType: RuleArchetype;
      slug: string;
      sweepSchedule: 'off' | 'daily' | 'weekly' | 'monthly';
      priority: number;
      stopOnFirstError: boolean;
      effectiveFrom: string;
      effectiveTo: string;
    }>
  ) => void;
  onRunSweep?: () => Promise<{
    totalScanned: number;
    passedCount: number;
    failedCount: number;
    failingRecords: Array<{ id: string; label: string; message: string; severity: string }>;
  } | null>;
  showAiAssist?: boolean;
}

const COMMON_FUNCTIONS = [
  // Core Logic & Composition
  { name: 'IF(cond, true, false)', template: 'IF(, , )', desc: 'Returns value based on condition' },
  { name: 'AND(c1, c2, ...)', template: 'AND(, )', desc: 'True if all conditions are true' },
  { name: 'OR(c1, c2, ...)', template: 'OR(, )', desc: 'True if any condition is true' },
  { name: 'NOT(cond)', template: 'NOT()', desc: 'Negates a condition' },
  { name: 'IS_NULL(val)', template: 'IS_NULL()', desc: 'Checks if value is empty' },
  { name: 'RULE("slug", arg1, ...)', template: 'RULE("", )', desc: 'Calls another reusable Callable Rule (UDF)' },
  { name: 'RULE_OUTPUT("slug", "key", ...)', template: 'RULE_OUTPUT("", "", )', desc: 'Reads a named output from a Callable Rule' },
  // Cross-Record & Global Lists
  { name: 'IN_GLOBAL_LIST(val, "List")', template: 'IN_GLOBAL_LIST(, "")', desc: 'Checks if value exists in a Global List' },
  { name: 'VLOOKUP(val, "List", "col", "ret")', template: 'VLOOKUP(, "", "", "")', desc: 'Looks up a value from a Global List' },
  { name: 'IS_UNIQUE("field", {field})', template: 'IS_UNIQUE("", )', desc: 'Ensures value is unique across module records' },
  { name: 'EXISTS_IN_MODULE(val, "mod", "field")', template: 'EXISTS_IN_MODULE(, "", "")', desc: 'Checks if a matching record exists in another module' },
  { name: 'PARENT_FIELD("field")', template: 'PARENT_FIELD("")', desc: 'Reads a field value from the parent record' },
  // Financial & Pricing
  { name: 'CLAMP(val, min, max)', template: 'CLAMP(, 0, 100)', desc: 'Constrains a number between min and max' },
  { name: 'BETWEEN(val, min, max)', template: 'BETWEEN(, 0, 100)', desc: 'True if number is inclusively between min and max' },
  { name: 'MARGIN(revenue, cost)', template: 'MARGIN(, )', desc: 'Gross margin percentage (0–100)' },
  { name: 'MARKUP(revenue, cost)', template: 'MARKUP(, )', desc: 'Markup percentage over cost' },
  { name: 'TAX(amount, ratePct)', template: 'TAX(, 10)', desc: 'Tax component (e.g. 10% GST)' },
  { name: 'EX_TAX(gross, ratePct)', template: 'EX_TAX(, 10)', desc: 'Extracts tax-exclusive amount from gross' },
  { name: 'PMT(rate, periods, principal)', template: 'PMT(, , )', desc: 'Periodic loan/lease repayment amount' },
  { name: 'TIERED_RATE(val, [[max, rate], ...])', template: 'TIERED_RATE(, [[1000, 0.1], [5000, 0.15]])', desc: 'Progressive/marginal bracket calculation' },
  // Business Calendar & SLA
  { name: 'TODAY()', template: 'TODAY()', desc: 'Returns current date (YYYY-MM-DD)' },
  { name: 'NOW()', template: 'NOW()', desc: 'Returns current ISO timestamp' },
  { name: 'TIMESPAN(unit, d1, d2)', template: "TIMESPAN('days', , )", desc: 'Difference between two dates' },
  { name: 'ADD_DAYS(date, days)', template: 'ADD_DAYS(, 7)', desc: 'Adds days to a date' },
  { name: 'BUSINESS_DAYS_BETWEEN(d1, d2)', template: 'BUSINESS_DAYS_BETWEEN(, )', desc: 'Counts Mon–Fri business days between dates' },
  { name: 'IS_WEEKEND(date)', template: 'IS_WEEKEND()', desc: 'True if date falls on Saturday or Sunday' },
  { name: 'DAY_OF_WEEK(date)', template: 'DAY_OF_WEEK()', desc: 'Weekday name (Monday–Sunday)' },
  { name: 'AGE_YEARS(dob)', template: 'AGE_YEARS()', desc: 'Exact age in completed years' },
  { name: 'IS_EXPIRED(date)', template: 'IS_EXPIRED()', desc: 'True if date is before today' },
  { name: 'DAYS_UNTIL(date)', template: 'DAYS_UNTIL()', desc: 'Days remaining until target date' },
  { name: 'DAYS_SINCE(date)', template: 'DAYS_SINCE()', desc: 'Days elapsed since past date' },
  { name: 'FISCAL_QUARTER(date, startMonth)', template: 'FISCAL_QUARTER(, 7)', desc: 'Fiscal quarter label (e.g. FY26 Q2)' },
  // Identity, Checksums & Format
  { name: 'IS_EMAIL(val)', template: 'IS_EMAIL()', desc: 'Validates email format' },
  { name: 'IS_URL(val)', template: 'IS_URL()', desc: 'Validates http/https URL' },
  { name: 'IS_PHONE(val)', template: 'IS_PHONE()', desc: 'Validates E.164 / international phone number' },
  { name: 'IS_NUMERIC(val)', template: 'IS_NUMERIC()', desc: 'True if value is numeric' },
  { name: 'IS_ALPHA(val)', template: 'IS_ALPHA()', desc: 'True if letters and spaces only' },
  { name: 'IS_VALID_ABN(val)', template: 'IS_VALID_ABN()', desc: 'Validates 11-digit Australian Business Number checksum' },
  { name: 'IS_VALID_LUHN(val)', template: 'IS_VALID_LUHN()', desc: 'Validates Luhn checksum (cards / account IDs)' },
  { name: 'MASK(val, visibleEnd)', template: 'MASK(, 4)', desc: 'Masks sensitive value leaving last N characters' },
  { name: 'REGEX_MATCH(val, "pattern")', template: 'REGEX_MATCH(, "")', desc: 'Matches text against a format pattern' },
  { name: 'CONTAINS_CI(text, "sub")', template: 'CONTAINS_CI(, "")', desc: 'Case-insensitive text contains check' },
  { name: 'CONTAINS_ANY(text, ["a", "b"])', template: 'CONTAINS_ANY(, ["", ""])', desc: 'True if text contains any keyword' },
  { name: 'IN_LIST(val, ["a", "b"])', template: 'IN_LIST(, ["", ""])', desc: 'Checks if value is in an allowed list' },
  { name: 'SPLIT(text, ",")', template: 'SPLIT(, ",")', desc: 'Splits text into a list' },
  { name: 'LEN(text)', template: 'LEN()', desc: 'Returns character length of text' },
  // Scoring, Math & Line-Item Aggregations
  { name: 'SUM(a, b, ...)', template: 'SUM(, )', desc: 'Calculates sum of inputs' },
  { name: 'AVG(a, b, ...)', template: 'AVG(, )', desc: 'Calculates average of inputs' },
  { name: 'MEDIAN(a, b, ...)', template: 'MEDIAN(, )', desc: 'Calculates median of numbers' },
  { name: 'ROUND(n, d)', template: 'ROUND(, 0)', desc: 'Rounds number to decimal places' },
  { name: 'WEIGHTED_SUM([v1,v2], [w1,w2])', template: 'WEIGHTED_SUM([, ], [0.5, 0.5])', desc: 'Weighted score calculation' },
  { name: 'COALESCE_ZERO(val)', template: 'COALESCE_ZERO()', desc: 'Returns 0 if null or NaN' },
  { name: 'SUM_WHERE(items, "valField", "condField", val)', template: 'SUM_WHERE(, "amount", "status", "Approved")', desc: 'Conditional sum across line items' },
  { name: 'COUNT_WHERE(items, "field", val)', template: 'COUNT_WHERE(, "status", "Open")', desc: 'Counts line items matching a value' },
  { name: 'ANY_MATCH(items, "field", val)', template: 'ANY_MATCH(, "priority", "Critical")', desc: 'True if any line item matches' },
  { name: 'ALL_MATCH(items, "field", val)', template: 'ALL_MATCH(, "verified", true)', desc: 'True if all line items match' },
];

const InspectorSection: React.FC<{
  title: string;
  badge?: string | number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, badge, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-zinc-100 dark:border-zinc-800/80 pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left group cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
            {title}
          </span>
          {badge !== undefined && badge !== '' && (
            <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              {badge}
            </span>
          )}
        </div>
        <ChevronDown
          size={13}
          className={cn('text-zinc-400 transition-transform duration-150', open && 'rotate-180')}
        />
      </button>
      {open && <div className="pt-3 space-y-3">{children}</div>}
    </div>
  );
};

export const ValidationsTab: React.FC<ValidationsTabProps> = ({
  validationRules,
  setValidationRules,
  fields,
  selectedRuleId: controlledRuleId,
  scopeLabel = 'Global (All Modules)',
  globalListData = {},
  globalListNames = [],
  availableRoles = [],
  sampleRecords = [],
  loadingSampleRecords = false,
  onScanExistingRecords,
  onRunSweep,
  analytics,
  ruleMeta,
  onRuleMetaChange,
}) => {
  const isFunction = ruleMeta?.ruleType === 'FUNCTION';
  const [functionSignature, setFunctionSignature] = useState<RuleFunctionSignature>({
    inputs: [{ name: 'amount', label: 'Amount', type: 'number', defaultValue: 1000 }],
    returnType: 'number',
    returnExpression: '',
  });
  const [targetStatus, setTargetStatus] = useState('');
  const [udfReturnResult, setUdfReturnResult] = useState<{ returnValue: any; outputs?: Record<string, any> } | null>(null);
  const [runningSweep, setRunningSweep] = useState(false);

  const dataFields = useMemo(() => {
    if (isFunction) {
      return (functionSignature.inputs || []).map((p) => ({
        id: p.name,
        name: p.name,
        label: p.label || p.name,
        type: p.type === 'text' ? 'text' : p.type,
        isSystem: false,
      }));
    }
    return mergeWithSystemMetadataFields(
      fields.filter((f) => !isNonDataLayoutField(f))
    );
  }, [fields, isFunction, functionSignature.inputs]);

  const [activeRuleId, setActiveRuleId] = useState<string | null>(
    controlledRuleId || validationRules[0]?.id || null
  );

  useEffect(() => {
    if (controlledRuleId) setActiveRuleId(controlledRuleId);
    else if (!activeRuleId && validationRules.length > 0) setActiveRuleId(validationRules[0].id);
  }, [controlledRuleId, validationRules, activeRuleId]);

  useEffect(() => {
    if (validationRules.length === 0) {
      const initialTree = createDefaultConditionGroup(dataFields);
      const compiled = compileConditionTreeToExpression(initialTree, dataFields);
      const starter: ValidationRule = {
        id: `rule_${Date.now()}`,
        name: 'Rule Logic',
        mode: 'visual',
        conditionTree: initialTree,
        expression: compiled,
        errorMessage: '',
        isActive: true,
        status: 'ACTIVE',
        severity: 'error',
        enforcement: 'block',
        showBanner: true,
        showInline: true,
        showToast: true,
        bypassMode: 'none',
        triggerOn: 'always',
        targetFieldIds: [],
        exemptRoles: [],
        testCases: [],
        onPassActions: [],
        onFailActions: [],
      };
      setValidationRules([starter]);
      setActiveRuleId(starter.id);
    }
  }, [validationRules.length]);

  const activeRule = useMemo(
    () => validationRules.find((r) => r.id === activeRuleId) || validationRules[0] || null,
    [validationRules, activeRuleId]
  );

  // Center View Switcher: Visual Canvas (default) | Decision Table | Formula
  const [centerView, setCenterView] = useState<'canvas' | 'table' | 'formula'>('canvas');
  const [selectedNode, setSelectedNode] = useState<RuleCanvasNodeId>('condition');

  // Right Inspector & Utility Panel (2 clean tabs: Inspector | Test, plus Reference only in Formula view)
  const [rightWidth, setRightWidth] = useState(380);
  const [isRightCollapsed, setIsRightCollapsed] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const [rightTab, setRightTab] = useState<'configure' | 'sandbox' | 'reference'>('configure');
  const resizeOriginRef = useRef<{ x: number; width: number }>({ x: 0, width: 380 });

  useEffect(() => {
    if (centerView !== 'formula' && rightTab === 'reference') {
      setRightTab('configure');
    }
  }, [centerView, rightTab]);

  useEffect(() => {
    if (!isResizingRight) return;
    const onMove = (e: MouseEvent) => {
      const delta = e.clientX - resizeOriginRef.current.x;
      setRightWidth(Math.min(580, Math.max(320, resizeOriginRef.current.width - delta)));
    };
    const onUp = () => {
      setIsResizingRight(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizingRight]);

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizeOriginRef.current = { x: e.clientX, width: rightWidth };
    setIsResizingRight(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  // Synced Rule Editor States
  const [mode, setMode] = useState<'visual' | 'expression' | 'decision_table'>('visual');
  const [conditionTree, setConditionTree] = useState<ValidationConditionNode>(() =>
    createDefaultConditionGroup(dataFields)
  );
  const [decisionTable, setDecisionTable] = useState<DecisionTableConfig>(() =>
    createDefaultDecisionTable(dataFields)
  );
  const [expression, setExpression] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [severity, setSeverity] = useState<'error' | 'warning' | 'info'>('error');
  const [enforcement, setEnforcement] = useState<'block' | 'confirm' | 'allow'>('block');
  const [requireBypassReason, setRequireBypassReason] = useState(false);
  const [showBanner, setShowBanner] = useState(true);
  const [showInline, setShowInline] = useState(true);
  const [showToast, setShowToast] = useState(true);
  const [triggerOn, setTriggerOn] = useState<'always' | 'create' | 'update' | 'delete' | 'status_change' | 'on_demand'>('always');
  const [triggers, setTriggers] = useState<RuleRecordTrigger[]>(['create', 'update']);
  const [targetFieldIds, setTargetFieldIds] = useState<string[]>([]);
  const [exemptRoles, setExemptRoles] = useState<string[]>([]);
  const [newRoleInput, setNewRoleInput] = useState('');
  const [onPassActions, setOnPassActions] = useState<RuleOutcomeAction[]>([]);
  const [onFailActions, setOnFailActions] = useState<RuleOutcomeAction[]>([]);
  const [passOutputs, setPassOutputs] = useState<Record<string, any>>({});
  const [failOutputs, setFailOutputs] = useState<Record<string, any>>({});

  // Sandbox & Reference States
  const [refTab, setRefTab] = useState<'fields' | 'functions'>('fields');
  const [refSearchQuery, setRefSearchQuery] = useState('');
  const [sandboxData, setSandboxData] = useState<Record<string, any>>({});
  const [selectedSampleId, setSelectedSampleId] = useState('');
  const [traceResult, setTraceResult] = useState<RuleEvaluationTraceResult | null>(null);
  const [scanningRecords, setScanningRecords] = useState(false);
  const [scanSummary, setScanSummary] = useState<{
    totalScanned: number;
    passedCount: number;
    failedCount: number;
    failingRecords: Array<{ id: string; label: string; message: string; severity: string }>;
  } | null>(null);
  const [newTestCaseName, setNewTestCaseName] = useState('');
  const [newTestCaseExpected, setNewTestCaseExpected] = useState(true);
  const [testCaseResults, setTestCaseResults] = useState<
    Record<string, { passed: boolean; matchedExpected: boolean }>
  >({});

  // Formula IntelliSense
  const [suggestions, setSuggestions] = useState<
    { label: string; value: string; type: 'variable' | 'function'; description?: string }[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [suggestionPos, setSuggestionPos] = useState({ top: 0, left: 0 });
  const [suggestionTrigger, setSuggestionTrigger] = useState<{
    type: 'variable' | 'function';
    index: number;
  } | null>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!activeRule) return;
    const nextMode: 'visual' | 'expression' | 'decision_table' =
      activeRule.mode ||
      (activeRule.decisionTable
        ? 'decision_table'
        : activeRule.conditionTree
          ? 'visual'
          : 'expression');
    setMode(nextMode);
    setConditionTree(activeRule.conditionTree || createDefaultConditionGroup(dataFields));
    setDecisionTable(activeRule.decisionTable || createDefaultDecisionTable(dataFields));
    setExpression(activeRule.expression || '');
    setErrorMessage(activeRule.errorMessage || '');
    const sev = activeRule.severity || 'error';
    setSeverity(sev);
    setEnforcement(
      activeRule.enforcement ||
        (sev === 'error'
          ? 'block'
          : sev === 'warning' && activeRule.bypassMode === 'confirm'
            ? 'confirm'
            : 'allow')
    );
    setRequireBypassReason(Boolean(activeRule.requireBypassReason));
    setShowBanner(activeRule.showBanner !== false);
    setShowInline(activeRule.showInline !== false);
    setShowToast(activeRule.showToast !== false);
    setTriggerOn(activeRule.triggerOn || 'always');
    setTriggers(getEffectiveRuleTriggers(activeRule));
    setTargetStatus(activeRule.targetStatus || '');
    if (activeRule.functionSignature) {
      setFunctionSignature(activeRule.functionSignature);
    }
    setTargetFieldIds(activeRule.targetFieldIds || []);
    setExemptRoles(activeRule.exemptRoles || []);
    setOnPassActions(activeRule.onPassActions || []);
    setOnFailActions(activeRule.onFailActions || []);
    setPassOutputs(activeRule.passOutputs || {});
    setFailOutputs(activeRule.failOutputs || {});
    setTraceResult(null);
    setUdfReturnResult(null);
    setTestCaseResults({});
  }, [activeRule?.id]);

  const updateCurrentRule = (updates: Partial<ValidationRule>) => {
    const targetId = activeRule?.id;
    if (!targetId) return;
    setValidationRules((prev) => prev.map((r) => (r.id === targetId ? { ...r, ...updates } : r)));
  };

  const handleConditionTreeChange = (nextTree: ValidationConditionNode) => {
    setConditionTree(nextTree);
    const compiled = compileConditionTreeToExpression(nextTree, dataFields);
    setExpression(compiled);
    updateCurrentRule({ mode: 'visual', conditionTree: nextTree, expression: compiled });
  };

  const handleDecisionTableChange = (nextTable: DecisionTableConfig) => {
    setDecisionTable(nextTable);
    updateCurrentRule({ mode: 'decision_table', decisionTable: nextTable });
  };

  const handleModeSwitch = (nextMode: 'visual' | 'expression' | 'decision_table') => {
    setMode(nextMode);
    if (nextMode === 'visual') {
      const nextTree = activeRule?.conditionTree || conditionTree || createDefaultConditionGroup(dataFields);
      const compiled = compileConditionTreeToExpression(nextTree, dataFields);
      setConditionTree(nextTree);
      setExpression(compiled);
      updateCurrentRule({ mode: 'visual', conditionTree: nextTree, expression: compiled });
    } else if (nextMode === 'decision_table') {
      const nextTable = activeRule?.decisionTable || decisionTable || createDefaultDecisionTable(dataFields);
      setDecisionTable(nextTable);
      updateCurrentRule({ mode: 'decision_table', decisionTable: nextTable });
    } else {
      updateCurrentRule({ mode: 'expression', expression });
    }
  };

  const applyTemplate = (preset: 'required' | 'numeric' | 'date_range' | 'email' | 'decision_table') => {
    const firstField = dataFields[0];
    const numField = dataFields.find((f) => ['number', 'currency', 'calculation'].includes(f.type)) || firstField;
    const dateField = dataFields.find((f) => ['date', 'datetime'].includes(f.type)) || firstField;
    const emailField = dataFields.find((f) => f.type === 'email') || firstField;

    if (preset === 'decision_table') {
      const tbl = createDefaultDecisionTable(dataFields);
      setMode('decision_table');
      setDecisionTable(tbl);
      setErrorMessage('Record failed decision table policy.');
      updateCurrentRule({
        mode: 'decision_table',
        decisionTable: tbl,
        errorMessage: 'Record failed decision table policy.',
      });
      setCenterView('table');
      toast.success('Decision table template applied');
      return;
    }

    let tree = createDefaultConditionGroup(dataFields);
    let errMsg = 'Please review your input before saving.';
    let targetIds: string[] = [];

    if (preset === 'required' && firstField) {
      errMsg = `Please provide a value for ${firstField.label || firstField.name}.`;
      targetIds = [firstField.id];
      tree = {
        id: `grp_${Date.now()}`,
        type: 'group',
        logicalOperator: 'AND',
        rules: [{ id: `c_${Date.now()}`, type: 'rule', fieldId: firstField.id, operator: 'not_empty', valueType: 'literal', value: '' }],
      };
    } else if (preset === 'numeric' && numField) {
      errMsg = `${numField.label || numField.name} must be greater than 0.`;
      targetIds = [numField.id];
      tree = {
        id: `grp_${Date.now()}`,
        type: 'group',
        logicalOperator: 'AND',
        rules: [{ id: `c_${Date.now()}`, type: 'rule', fieldId: numField.id, operator: 'greater_than', valueType: 'literal', value: 0 }],
      };
    } else if (preset === 'date_range' && dateField) {
      errMsg = `${dateField.label || dateField.name} must be today or a future date.`;
      targetIds = [dateField.id];
      tree = {
        id: `grp_${Date.now()}`,
        type: 'group',
        logicalOperator: 'AND',
        rules: [{ id: `c_${Date.now()}`, type: 'rule', fieldId: dateField.id, operator: 'on_or_after', valueType: 'variable', value: '{{today}}' }],
      };
    } else if (preset === 'email' && emailField) {
      errMsg = 'Please enter a valid email address.';
      targetIds = [emailField.id];
      tree = {
        id: `grp_${Date.now()}`,
        type: 'group',
        logicalOperator: 'AND',
        rules: [{ id: `c_${Date.now()}`, type: 'rule', fieldId: emailField.id, operator: 'matches_regex', valueType: 'literal', value: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' }],
      };
    }

    const compiled = compileConditionTreeToExpression(tree, dataFields);
    setMode('visual');
    setConditionTree(tree);
    setExpression(compiled);
    setErrorMessage(errMsg);
    setTargetFieldIds(targetIds);
    updateCurrentRule({
      mode: 'visual',
      conditionTree: tree,
      expression: compiled,
      errorMessage: errMsg,
      targetFieldIds: targetIds,
    });
    toast.success('Rule template applied');
  };

  const diagnostics = useMemo(() => {
    if (mode === 'decision_table') return { valid: true, warnings: [], errors: [] };
    return validateExpressionSyntax(expression, dataFields);
  }, [expression, dataFields, mode]);

  // Extract only the exact field keys referenced by this rule (keeps Test Data clean & avoids key collisions)
  const referencedTestKeys = useMemo(() => {
    const vars: string[] = [];
    if (isFunction && functionSignature.inputs?.length) {
      functionSignature.inputs.forEach((p) => {
        if (p.name) vars.push(p.name);
      });
    } else if (mode === 'decision_table') {
      (decisionTable?.inputs || []).forEach((col) => {
        if (col.fieldId) vars.push(col.fieldId);
      });
    } else {
      const regex = /\{([a-zA-Z0-9_\- ]+)\}/g;
      let match;
      while ((match = regex.exec(expression)) !== null) vars.push(match[1]);
      const idRegex = /\{\{([a-zA-Z0-9_\-]+)\}\}/g;
      while ((match = idRegex.exec(expression)) !== null) vars.push(match[1]);
    }
    return [...new Set(vars)];
  }, [isFunction, functionSignature.inputs, mode, decisionTable, expression]);

  // Sync Sandbox variables strictly to referencedTestKeys
  useEffect(() => {
    setSandboxData((prev) => {
      const next: Record<string, any> = {};
      referencedTestKeys.forEach((v) => {
        const found = dataFields.find((f) => f.name === v || f.id === v || f.label === v);
        if (prev[v] !== undefined) {
          next[v] = prev[v];
        } else if (found?.defaultValue !== undefined) {
          next[v] = found.defaultValue;
        } else if (['checkbox', 'boolean', 'toggle', 'switch'].includes(found?.type)) {
          next[v] = false;
        } else if (found?.type === 'number' || found?.type === 'currency') {
          next[v] = 0;
        } else {
          next[v] = '';
        }
      });
      return next;
    });
  }, [referencedTestKeys, dataFields]);

  const buildSandboxEvalData = (sourceData: Record<string, any> = sandboxData) => {
    const evalData: Record<string, any> = {};
    Object.entries(sourceData).forEach(([key, val]) => {
      evalData[key] = val;
      const matched = dataFields.find((f) => f.name === key || f.id === key || f.label === key);
      if (matched) {
        if (matched.id) evalData[matched.id] = val;
        if (matched.name) evalData[matched.name] = val;
      }
    });
    return evalData;
  };

  useEffect(() => {
    if (selectedSampleId && !sampleRecords.some((s) => s.id === selectedSampleId)) {
      setSelectedSampleId('');
    }
  }, [sampleRecords, selectedSampleId]);

  const handleLoadSampleRecord = (sampleId: string) => {
    setSelectedSampleId(sampleId);
    const sample = sampleRecords.find((s) => s.id === sampleId);
    if (!sample) return;
    setSandboxData((prev) => {
      const next: Record<string, any> = { ...prev };
      referencedTestKeys.forEach((k) => {
        const matched = dataFields.find((f) => f.name === k || f.id === k || f.label === k);
        const val =
          sample.data[k] ??
          (matched?.name ? sample.data[matched.name] : undefined) ??
          (matched?.id ? sample.data[matched.id] : undefined);
        if (val !== undefined) {
          next[k] = val;
        } else if (['checkbox', 'boolean', 'toggle', 'switch'].includes(matched?.type)) {
          next[k] = false;
        }
      });
      return next;
    });
    toast.success(`Loaded "${sample.label}" into test sandbox`);
  };

  const liveRuleSnapshot: ValidationRule = useMemo(
    () => ({
      ...(activeRule || {
        id: 'draft',
        name: 'Rule',
        expression: '',
        errorMessage: '',
        isActive: true,
      }),
      mode,
      conditionTree,
      decisionTable,
      expression,
      errorMessage,
      severity,
      enforcement,
      requireBypassReason,
      showBanner,
      showInline,
      showToast,
      triggerOn,
      triggers,
      targetStatus,
      ruleType: ruleMeta?.ruleType || 'VALIDATION',
      functionSignature: isFunction ? functionSignature : undefined,
      targetFieldIds,
      exemptRoles,
      onPassActions,
      onFailActions,
      passOutputs,
      failOutputs,
    }),
    [
      activeRule,
      mode,
      conditionTree,
      decisionTable,
      expression,
      errorMessage,
      severity,
      enforcement,
      requireBypassReason,
      showBanner,
      showInline,
      showToast,
      triggerOn,
      triggers,
      targetStatus,
      ruleMeta?.ruleType,
      isFunction,
      functionSignature,
      targetFieldIds,
      exemptRoles,
      onPassActions,
      onFailActions,
      passOutputs,
      failOutputs,
    ]
  );

  const runSandboxTest = () => {
    const evalData = buildSandboxEvalData();
    if (isFunction) {
      const udfRes = evaluateCallableRule(liveRuleSnapshot, evalData, globalListData);
      setUdfReturnResult({ returnValue: udfRes.returnValue, outputs: udfRes.outputs });
      setTraceResult(udfRes.trace);
    } else {
      const res = evaluateRuleWithTrace(liveRuleSnapshot, evalData, dataFields, globalListData);
      setTraceResult(res);
      setUdfReturnResult(null);
    }
  };

  const handleSaveTestCase = () => {
    if (!activeRule || !newTestCaseName.trim()) return;
    const tc: ValidationTestCase = {
      id: `tc_${Date.now()}`,
      name: newTestCaseName.trim(),
      data: { ...sandboxData },
      expectedValid: newTestCaseExpected,
    };
    updateCurrentRule({ testCases: [...(activeRule.testCases || []), tc] });
    setNewTestCaseName('');
    toast.success('Test case saved');
  };

  const handleRunSavedTestCases = () => {
    if (!activeRule?.testCases?.length) return;
    const nextResults: Record<string, { passed: boolean; matchedExpected: boolean }> = {};
    activeRule.testCases.forEach((tc) => {
      const evalData = buildSandboxEvalData(tc.data);
      const res = evaluateRuleWithTrace(liveRuleSnapshot, evalData, dataFields, globalListData);
      nextResults[tc.id] = { passed: res.valid, matchedExpected: res.valid === tc.expectedValid };
    });
    setTestCaseResults(nextResults);
  };

  const handleDeleteTestCase = (tcId: string) => {
    if (!activeRule) return;
    updateCurrentRule({ testCases: (activeRule.testCases || []).filter((tc) => tc.id !== tcId) });
  };

  // Formula IntelliSense
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    if (showSuggestions) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSuggestions]);

  const updateSuggestions = (type: 'variable' | 'function' | 'universal', query: string) => {
    const q = query.toLowerCase();
    const availableVariables = dataFields.map((f) => ({
      label: f.name || f.label || f.id,
      value: f.name ? `{${f.name}}` : `{{${f.id}}}`,
      type: 'variable' as const,
      description: `${f.label} (${String(f.type || 'text').toUpperCase()})`,
    }));
    const availableFunctions = COMMON_FUNCTIONS.map((f) => ({
      label: f.name.split('(')[0],
      value: f.template,
      type: 'function' as const,
      description: f.desc,
    }));
    const matches =
      type === 'variable'
        ? availableVariables.filter((v) => v.label.toLowerCase().includes(q))
        : type === 'function'
          ? availableFunctions.filter((f) => f.label.toLowerCase().includes(q))
          : [
              ...availableVariables.filter((v) => v.label.toLowerCase().includes(q)),
              ...availableFunctions.filter((f) => f.label.toLowerCase().includes(q)),
            ];
    setSuggestions(matches);
    setShowSuggestions(matches.length > 0);
    setSelectedIndex(0);
  };

  const updateSuggestionPos = (index: number) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const mirror = document.createElement('div');
    const style = window.getComputedStyle(textarea);
    mirror.style.position = 'absolute';
    mirror.style.visibility = 'hidden';
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';
    mirror.style.width = style.width;
    mirror.style.padding = style.padding;
    mirror.style.lineHeight = style.lineHeight;
    mirror.style.fontSize = style.fontSize;
    mirror.style.fontFamily = style.fontFamily;
    textarea.parentElement?.appendChild(mirror);
    const span = document.createElement('span');
    span.textContent = textarea.value.substring(0, index);
    mirror.appendChild(span);
    const caret = document.createElement('span');
    caret.textContent = '|';
    mirror.appendChild(caret);
    const rect = caret.getBoundingClientRect();
    const textareaRect = textarea.getBoundingClientRect();
    textarea.parentElement?.removeChild(mirror);
    setSuggestionPos({
      top: rect.top - textareaRect.top + textarea.scrollTop + 22,
      left: rect.left - textareaRect.left + textarea.scrollLeft,
    });
  };

  const applySuggestion = (suggestion: any) => {
    if (!suggestionTrigger || !textareaRef.current) return;
    const textarea = textareaRef.current;
    const start = suggestionTrigger.index;
    const end = textarea.selectionStart;
    const func =
      suggestion.type === 'function'
        ? COMMON_FUNCTIONS.find((f) => f.name.split('(')[0] === suggestion.label)
        : null;
    const isZeroArg = func?.template?.endsWith('()');
    const insertion = suggestion.type === 'variable' ? suggestion.value : `${suggestion.label}()`;
    const cursorOffset = suggestion.type === 'function' && !isZeroArg ? insertion.length - 1 : insertion.length;
    const newVal = textarea.value.substring(0, start) + insertion + textarea.value.substring(end);
    setExpression(newVal);
    updateCurrentRule({ expression: newVal });
    setShowSuggestions(false);
    setSuggestionTrigger(null);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + cursorOffset, start + cursorOffset);
    }, 0);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    const cursorIndex = e.target.selectionStart;
    setExpression(newVal);
    updateCurrentRule({ expression: newVal });
    const lastChar = newVal[cursorIndex - 1];
    const textBeforeCursor = newVal.substring(0, cursorIndex);
    const words = textBeforeCursor.split(/[\s+\-*/%(),]/);
    const lastWord = words[words.length - 1];
    if (lastChar === '{') {
      setSuggestionTrigger({ type: 'variable', index: cursorIndex - 1 });
      updateSuggestions('variable', '');
      setTimeout(() => updateSuggestionPos(cursorIndex), 0);
    } else if (suggestionTrigger?.type === 'variable') {
      const match = textBeforeCursor.substring(suggestionTrigger.index + 1);
      if (match.includes('}') || match.includes('\n')) {
        setShowSuggestions(false);
        setSuggestionTrigger(null);
      } else {
        updateSuggestions('variable', match);
        setTimeout(() => updateSuggestionPos(suggestionTrigger.index + 1), 0);
      }
    } else if (/^[A-Za-z]$/.test(lastChar) && (words.length === 1 || /[\s+\-*/%(),]/.test(newVal[cursorIndex - 2]))) {
      setSuggestionTrigger({ type: 'function', index: cursorIndex - lastWord.length });
      updateSuggestions('universal', lastWord);
      setTimeout(() => updateSuggestionPos(cursorIndex - lastWord.length), 0);
    } else if (suggestionTrigger?.type === 'function') {
      if (/[\s+\-*/%(),]/.test(lastChar) || lastChar === undefined) {
        setShowSuggestions(false);
        setSuggestionTrigger(null);
      } else {
        updateSuggestions('universal', lastWord);
        setTimeout(() => updateSuggestionPos(suggestionTrigger.index), 0);
      }
    } else {
      setShowSuggestions(false);
      setSuggestionTrigger(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      applySuggestion(suggestions[selectedIndex]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const handleInsertToken = (token: string) => {
    if (centerView !== 'formula' && mode !== 'expression') {
      setCenterView('formula');
      handleModeSwitch('expression');
    }
    const textarea = textareaRef.current;
    if (!textarea) {
      const next = expression + token;
      setExpression(next);
      updateCurrentRule({ expression: next });
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newVal = textarea.value.substring(0, start) + token + textarea.value.substring(end);
    setExpression(newVal);
    updateCurrentRule({ expression: newVal });
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    }, 30);
  };

  const filteredFields = dataFields.filter(
    (f) =>
      (f.label || '').toLowerCase().includes(refSearchQuery.toLowerCase()) ||
      (f.name || '').toLowerCase().includes(refSearchQuery.toLowerCase())
  );

  const filteredFunctions = COMMON_FUNCTIONS.filter(
    (func) =>
      func.name.toLowerCase().includes(refSearchQuery.toLowerCase()) ||
      func.desc.toLowerCase().includes(refSearchQuery.toLowerCase())
  );

  const getTypeBadge = (type: string, isSystem?: boolean) => {
    if (isSystem) {
      return { label: 'SYS', color: 'bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800/60' };
    }
    switch (type) {
      case 'number':
        return { label: 'NUM', color: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/60' };
      case 'currency':
        return { label: 'CUR', color: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60' };
      case 'text':
      case 'longText':
        return { label: 'TXT', color: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/60' };
      case 'date':
      case 'datetime':
        return { label: 'DATE', color: 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-800/60' };
      default:
        return { label: 'FIELD', color: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700' };
    }
  };

  const roleChoices = useMemo(() => {
    if (availableRoles.length > 0) return availableRoles;
    return [
      { id: 'TENANT_ADMIN', name: 'Workspace Admin' },
      { id: 'Manager', name: 'Manager' },
    ];
  }, [availableRoles]);

  const handleSelectCanvasNode = (nodeId: RuleCanvasNodeId) => {
    setSelectedNode(nodeId);
    setRightTab('configure');
    if (isRightCollapsed) setIsRightCollapsed(false);
  };

  return (
    <div className="flex h-full w-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden relative">
      {/* Center Workspace: Visual Canvas | Full Decision Table | Formula */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Clean h-11 Workspace View Toolbar */}
        <div className="h-11 px-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {/* View Mode Switcher */}
            <div className="inline-flex p-0.5 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setCenterView('canvas')}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer',
                  centerView === 'canvas'
                    ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <GitBranch size={12} />
                <span>Visual Canvas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCenterView('table');
                  handleModeSwitch('decision_table');
                }}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer',
                  centerView === 'table'
                    ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Table2 size={12} />
                <span>Decision Table</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCenterView('formula');
                  handleModeSwitch('expression');
                }}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer',
                  centerView === 'formula'
                    ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                )}
              >
                <Code size={12} />
                <span>Formula</span>
              </button>
            </div>

            {validationRules.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto pl-2 border-l border-zinc-200 dark:border-zinc-800">
                {validationRules.map((r, i) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveRuleId(r.id)}
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer shrink-0',
                      activeRule?.id === r.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                  >
                    {r.name || `Rule ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) applyTemplate(e.target.value as any);
              }}
              className="h-7 px-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
              title="Apply a quick-start rule template"
            >
              <option value="">✨ Templates...</option>
              <option value="required">Required field</option>
              <option value="numeric">Minimum amount check</option>
              <option value="date_range">Future date check</option>
              <option value="email">Email format check</option>
              <option value="decision_table">Decision table matrix</option>
            </select>

            {isRightCollapsed && (
              <button
                type="button"
                onClick={() => setIsRightCollapsed(false)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft size={14} />
                <span>Inspector</span>
              </button>
            )}
          </div>
        </div>

        {/* Center Main Body */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {centerView === 'canvas' ? (
            <RuleCanvasEditor
              rule={liveRuleSnapshot}
              ruleType={ruleMeta?.ruleType || 'VALIDATION'}
              slug={ruleMeta?.slug}
              sweepSchedule={ruleMeta?.sweepSchedule || 'off'}
              fields={dataFields}
              scopeLabel={scopeLabel}
              priority={ruleMeta?.priority ?? 100}
              effectiveFrom={ruleMeta?.effectiveFrom}
              effectiveTo={ruleMeta?.effectiveTo}
              selectedNode={selectedNode}
              onSelectNode={handleSelectCanvasNode}
              traceResult={traceResult}
              udfReturnResult={udfReturnResult}
            />
          ) : centerView === 'table' ? (
            <div className="h-full overflow-y-auto p-6 lg:p-8 custom-scrollbar">
              <div className="max-w-5xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs">
                <DecisionTableEditor
                  table={decisionTable}
                  onChange={handleDecisionTableChange}
                  fields={dataFields}
                  primaryGroupLabel={isFunction ? 'Function Parameters' : 'Module Fields'}
                />
              </div>
            </div>
          ) : (
            <div className="h-full overflow-y-auto p-6 lg:p-8 custom-scrollbar">
              <div className="max-w-4xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Formula Expression</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Type <code className="px-1 bg-zinc-100 dark:bg-zinc-800 rounded">{'{'}</code> for fields &amp; system metadata · Record is valid when formula evaluates to <span className="font-semibold text-emerald-600 dark:text-emerald-400">true</span>.
                    </p>
                  </div>
                </div>

                <div className="flex bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus-within:border-indigo-500 transition-colors rounded-xl overflow-hidden relative h-64">
                  <div className="w-10 bg-zinc-100/70 dark:bg-zinc-900/50 border-r border-zinc-200 dark:border-zinc-800 flex flex-col pt-3 text-right pr-2 select-none pointer-events-none overflow-hidden">
                    {expression.split('\n').map((_, i) => (
                      <div key={i} className="text-[11px] font-mono leading-[22px] text-zinc-400 dark:text-zinc-600 h-[22px]">
                        {i + 1}
                      </div>
                    ))}
                  </div>
                  <div className="flex-1 relative overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 p-3 text-xs font-mono leading-[22px] pointer-events-none whitespace-pre overflow-x-auto overflow-y-auto custom-scrollbar"
                      style={{ color: 'transparent' }}
                    >
                      {expression
                        .split(/(\{[^{}]+\}|[A-Z_]+(?=\()|[()[\],]|"[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|[+\-*/%=<>!&|]+|\b[a-zA-Z_][a-zA-Z0-9_]*\b)/g)
                        .map((part, i) => {
                          let colorClass = 'text-zinc-500 dark:text-zinc-400';
                          if (/^\{[^}]+\}$/.test(part)) colorClass = 'text-indigo-600 dark:text-indigo-400 font-semibold';
                          else if (/^[A-Z_]+$/.test(part)) colorClass = 'text-emerald-600 dark:text-emerald-400 font-semibold';
                          else if (/^[()[\],]$/.test(part)) colorClass = 'text-emerald-600 dark:text-emerald-400 font-semibold';
                          else if (/^\d+(?:\.\d+)?$/.test(part)) colorClass = 'text-amber-600 dark:text-amber-400';
                          else if (/^'[^']*'$/.test(part) || /^"[^"]*"$/.test(part)) colorClass = 'text-rose-600 dark:text-rose-400';
                          else if (/^[+\-*/%=<>!&|]+$/.test(part)) colorClass = 'text-zinc-900 dark:text-zinc-200 font-semibold';
                          else if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(part)) colorClass = 'text-zinc-900 dark:text-zinc-100';
                          return <span key={i} className={colorClass}>{part}</span>;
                        })}
                    </div>
                    <textarea
                      ref={textareaRef}
                      value={expression}
                      onChange={handleTextChange}
                      onKeyDown={handleKeyDown}
                      onScroll={(e) => {
                        const overlay = e.currentTarget.previousElementSibling;
                        const gutter = e.currentTarget.parentElement?.previousElementSibling;
                        if (overlay) {
                          overlay.scrollTop = e.currentTarget.scrollTop;
                          overlay.scrollLeft = e.currentTarget.scrollLeft;
                        }
                        if (gutter) gutter.scrollTop = e.currentTarget.scrollTop;
                        if (showSuggestions) setShowSuggestions(false);
                      }}
                      placeholder="e.g. {amount} <= 10000 || {status} == 'Approved'"
                      spellCheck={false}
                      className="absolute inset-0 w-full h-full bg-transparent p-3 text-xs font-mono text-transparent caret-zinc-900 dark:caret-white placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none resize-none leading-[22px] whitespace-pre overflow-x-auto overflow-y-auto custom-scrollbar"
                    />
                    <AnimatePresence>
                      {showSuggestions && (
                        <motion.div
                          ref={suggestionsRef}
                          initial={{ opacity: 0, y: 4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          style={{ top: suggestionPos.top, left: suggestionPos.left }}
                          className="absolute z-[2000] w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg overflow-hidden"
                        >
                          <div className="p-1 space-y-0.5 max-h-52 overflow-y-auto custom-scrollbar">
                            {suggestions.map((s, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => applySuggestion(s)}
                                onMouseEnter={() => setSelectedIndex(i)}
                                className={cn(
                                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors',
                                  i === selectedIndex
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                )}
                              >
                                <div className={cn('w-6 h-6 rounded-md flex items-center justify-center shrink-0', i === selectedIndex ? 'bg-white/20' : 'bg-zinc-100 dark:bg-zinc-800')}>
                                  {s.type === 'variable' ? <Hash size={12} /> : <FunctionSquare size={12} />}
                                </div>
                                <p className="text-xs font-medium truncate">{s.label}</p>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {(diagnostics.errors.length > 0 || diagnostics.warnings.length > 0) && (
                  <div className="space-y-1">
                    {diagnostics.errors.map((err, idx) => (
                      <div key={`err-${idx}`} className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                        <AlertCircle size={13} className="shrink-0" />
                        <span>{err}</span>
                      </div>
                    ))}
                    {diagnostics.warnings.map((warn, idx) => (
                      <div key={`warn-${idx}`} className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={13} className="shrink-0" />
                        <span>{warn}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Contextual Inspector & Utility Panel (Configure | Test | Reference | Activity) */}
      <AnimatePresence initial={false}>
        {!isRightCollapsed && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: rightWidth, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={isResizingRight ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            className="relative flex-shrink-0 bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
          >
            <div
              onMouseDown={startRightResize}
              className="absolute top-0 left-0 w-1 h-full cursor-col-resize hover:bg-indigo-500/40 transition-colors z-10"
            />

            {/* Clean 2-Tab Header (Inspector | Test, + Reference only in Formula view) */}
            <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1">
                {[
                  { id: 'configure', label: 'Inspector', icon: <Settings2 size={12} /> },
                  { id: 'sandbox', label: 'Test', icon: <Play size={12} /> },
                  ...(centerView === 'formula'
                    ? [{ id: 'reference', label: 'Fields & Functions', icon: <Code size={12} /> }]
                    : []),
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id as any)}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 cursor-pointer shrink-0',
                      rightTab === t.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    )}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsRightCollapsed(true)}
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer shrink-0"
                title="Collapse inspector"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {/* TAB 1: CONTEXTUAL NODE INSPECTOR (No redundant 4-pill switcher!) */}
            {rightTab === 'configure' ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                {/* Single Calm Selected Block Header */}
                <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
                  <div
                    className={cn(
                      'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                      selectedNode === 'trigger'
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        : selectedNode === 'condition'
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                          : selectedNode === 'pass'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {selectedNode === 'trigger' ? (
                      <Zap size={14} />
                    ) : selectedNode === 'condition' ? (
                      <SlidersHorizontal size={14} />
                    ) : selectedNode === 'pass' ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <AlertTriangle size={14} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {selectedNode === 'trigger'
                        ? isFunction
                          ? 'Parameters (Inputs)'
                          : 'Input & Trigger'
                        : selectedNode === 'condition'
                          ? isFunction
                            ? 'Function Logic'
                            : 'Condition Logic'
                          : isFunction
                            ? 'Return Value'
                            : selectedNode === 'pass'
                              ? 'When Rule Passes'
                              : 'When Rule Fails'}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      Click any block on the canvas to switch
                    </p>
                  </div>
                </div>

                {selectedNode === 'trigger' && isFunction && (
                  <div className="space-y-4">
                    {ruleMeta && onRuleMetaChange && (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Callable Slug
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={ruleMeta.slug || ''}
                              onChange={(e) =>
                                onRuleMetaChange({
                                  slug: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                                })
                              }
                              placeholder="calculate_discount"
                              className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-violet-500 focus:outline-none rounded-lg px-2.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const slugStr = ruleMeta.slug || 'my_function';
                                const args = (functionSignature.inputs || []).map((p) => `{${p.name}}`).join(', ');
                                navigator.clipboard?.writeText(`RULE("${slugStr}"${args ? `, ${args}` : ''})`);
                                toast.success('Copied RULE(...) call snippet');
                              }}
                              className="h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-violet-600 hover:border-violet-300 cursor-pointer shrink-0"
                              title="Copy RULE(...) snippet"
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Invoke from any formula via <code className="font-mono">RULE(&quot;{ruleMeta.slug || 'slug'}&quot;, ...)</code> or REST API.
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Description</label>
                          <input
                            type="text"
                            value={ruleMeta.description}
                            onChange={(e) => onRuleMetaChange({ description: e.target.value })}
                            placeholder="What does this reusable function calculate?"
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                          />
                        </div>
                      </>
                    )}

                    <div className="space-y-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          Input Parameters
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx = (functionSignature.inputs?.length || 0) + 1;
                            const nextParam: RuleFunctionParam = {
                              name: `param_${nextIdx}`,
                              label: `Param ${nextIdx}`,
                              type: 'number',
                              defaultValue: '',
                            };
                            const nextSig: RuleFunctionSignature = {
                              ...functionSignature,
                              inputs: [...(functionSignature.inputs || []), nextParam],
                            };
                            setFunctionSignature(nextSig);
                            updateCurrentRule({ functionSignature: nextSig });
                          }}
                          className="h-6 px-2 text-[11px] font-medium text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={11} />
                          <span>Add Param</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {(functionSignature.inputs || []).map((param, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-1.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={param.name}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^a-zA-Z0-9_]/g, '');
                                  const nextInputs = functionSignature.inputs.map((p, i) =>
                                    i === idx ? { ...p, name: cleaned, label: cleaned || p.label } : p
                                  );
                                  const nextSig = { ...functionSignature, inputs: nextInputs };
                                  setFunctionSignature(nextSig);
                                  updateCurrentRule({ functionSignature: nextSig });
                                }}
                                placeholder="param_name"
                                className="h-7 flex-1 min-w-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md px-2 text-xs font-mono"
                              />
                              <select
                                value={param.type}
                                onChange={(e) => {
                                  const nextInputs = functionSignature.inputs.map((p, i) =>
                                    i === idx ? { ...p, type: e.target.value as any } : p
                                  );
                                  const nextSig = { ...functionSignature, inputs: nextInputs };
                                  setFunctionSignature(nextSig);
                                  updateCurrentRule({ functionSignature: nextSig });
                                }}
                                className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md px-1.5 text-[11px]"
                              >
                                <option value="number">Number</option>
                                <option value="text">Text</option>
                                <option value="boolean">Boolean</option>
                                <option value="date">Date</option>
                                <option value="list">List</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextInputs = functionSignature.inputs.filter((_, i) => i !== idx);
                                  const nextSig = { ...functionSignature, inputs: nextInputs };
                                  setFunctionSignature(nextSig);
                                  updateCurrentRule({ functionSignature: nextSig });
                                }}
                                className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                                title="Remove parameter"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {selectedNode === 'trigger' && !isFunction && (
                  <div className="space-y-4">
                    {ruleMeta && onRuleMetaChange && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Description</label>
                        <input
                          type="text"
                          value={ruleMeta.description}
                          onChange={(e) => onRuleMetaChange({ description: e.target.value })}
                          placeholder="What business policy does this rule enforce?"
                          className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    )}

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Triggers
                          </label>
                          {triggers.length === 0 && (!ruleMeta?.sweepSchedule || ruleMeta.sweepSchedule === 'off') && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                              On Demand only
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { id: 'create', label: 'On Create' },
                              { id: 'update', label: 'On Edit' },
                              { id: 'status_change', label: 'On Status Change' },
                              { id: 'delete', label: 'Before Delete' },
                            ] as Array<{ id: RuleRecordTrigger; label: string }>
                          ).map((item) => {
                            const active = triggers.includes(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  const next = active
                                    ? triggers.filter((t) => t !== item.id)
                                    : [...triggers, item.id];
                                  const legacyTriggerOn =
                                    next.length === 0
                                      ? 'on_demand'
                                      : next.includes('create') && next.includes('update') && next.length === 2
                                        ? 'always'
                                        : next[0];
                                  setTriggers(next);
                                  setTriggerOn(legacyTriggerOn);
                                  updateCurrentRule({ triggers: next, triggerOn: legacyTriggerOn });
                                }}
                                className={cn(
                                  'h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer text-left',
                                  active
                                    ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                                    : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                                )}
                              >
                                <span
                                  className={cn(
                                    'w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 text-[10px]',
                                    active
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900'
                                  )}
                                >
                                  {active ? '✓' : ''}
                                </span>
                                <span className="truncate">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {triggers.includes('status_change') && (
                          <input
                            type="text"
                            value={targetStatus}
                            onChange={(e) => {
                              setTargetStatus(e.target.value);
                              updateCurrentRule({ targetStatus: e.target.value });
                            }}
                            placeholder="Target status (leave blank for any status change)"
                            className="w-full h-8 mt-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs"
                          />
                        )}

                        {triggers.length === 0 && (
                          <p className="text-[11px] text-zinc-400">
                            No record events selected — runs only when invoked via Workflow, Automation, API, or Scheduled Sweep.
                          </p>
                        )}
                      </div>

                      {ruleMeta && onRuleMetaChange && (
                        <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Scheduled Sweep <span className="text-zinc-400 font-normal">(optional background audit)</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={ruleMeta.sweepSchedule || 'off'}
                              onChange={(e) =>
                                onRuleMetaChange({
                                  sweepSchedule: e.target.value as 'off' | 'daily' | 'weekly' | 'monthly',
                                })
                              }
                              className="flex-1 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                            >
                              <option value="off">Off</option>
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                              <option value="monthly">Monthly</option>
                            </select>
                            {onRunSweep && (
                              <button
                                type="button"
                                disabled={runningSweep}
                                onClick={async () => {
                                  setRunningSweep(true);
                                  try {
                                    const res = await onRunSweep();
                                    if (res) {
                                      setScanSummary(res);
                                      setRightTab('sandbox');
                                    }
                                  } finally {
                                    setRunningSweep(false);
                                  }
                                }}
                                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                                title="Run compliance sweep across existing records now"
                              >
                                {runningSweep ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                                <span>Run Now</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {ruleMeta && onRuleMetaChange && (
                      <InspectorSection
                        title="Execution & Schedule"
                        badge={`Order ${ruleMeta.priority}`}
                        defaultOpen={Boolean(ruleMeta.effectiveFrom || ruleMeta.effectiveTo)}
                      >
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Execution Order</label>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={ruleMeta.priority}
                            onChange={(e) => onRuleMetaChange({ priority: Number(e.target.value) || 100 })}
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500 flex items-center gap-1">
                              <Calendar size={11} /> Active from
                            </label>
                            <input
                              type="date"
                              value={ruleMeta.effectiveFrom}
                              onChange={(e) => onRuleMetaChange({ effectiveFrom: e.target.value })}
                              className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500 flex items-center gap-1">
                              <Calendar size={11} /> Active until
                            </label>
                            <input
                              type="date"
                              value={ruleMeta.effectiveTo}
                              onChange={(e) => onRuleMetaChange({ effectiveTo: e.target.value })}
                              className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={ruleMeta.stopOnFirstError}
                            onChange={(e) => onRuleMetaChange({ stopOnFirstError: e.target.checked })}
                            className="w-3.5 h-3.5 text-indigo-600 rounded border-zinc-300 cursor-pointer"
                          />
                          <span>Stop further rules if blocked</span>
                        </label>
                      </InspectorSection>
                    )}

                    <InspectorSection
                      title="Role Exemptions"
                      badge={exemptRoles.length > 0 ? `${exemptRoles.length} exempt` : undefined}
                      defaultOpen={exemptRoles.length > 0}
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {roleChoices.map((role) => {
                          const active = exemptRoles.includes(role.name) || exemptRoles.includes(role.id);
                          return (
                            <button
                              key={role.id}
                              type="button"
                              onClick={() => {
                                const next = active
                                  ? exemptRoles.filter((r) => r !== role.name && r !== role.id)
                                  : [...exemptRoles, role.name];
                                setExemptRoles(next);
                                updateCurrentRule({ exemptRoles: next });
                              }}
                              className={cn(
                                'px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer',
                                active
                                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/60'
                                  : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                              )}
                            >
                              {role.name}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={newRoleInput}
                        onChange={(e) => setNewRoleInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newRoleInput.trim()) {
                            e.preventDefault();
                            const role = newRoleInput.trim();
                            if (!exemptRoles.includes(role)) {
                              const next = [...exemptRoles, role];
                              setExemptRoles(next);
                              updateCurrentRule({ exemptRoles: next });
                            }
                            setNewRoleInput('');
                          }
                        }}
                        placeholder="Add custom role & press Enter..."
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                      />
                    </InspectorSection>
                  </div>
                )}

                {selectedNode === 'condition' && (
                  <div className="space-y-3.5">
                    {mode === 'visual' ? (
                      <VisualRuleBuilder
                        conditionTree={conditionTree}
                        onChange={handleConditionTreeChange}
                        fields={dataFields}
                        globalListNames={globalListNames}
                        primaryGroupLabel={isFunction ? 'Function Parameters' : 'Module Fields'}
                      />
                    ) : mode === 'decision_table' ? (
                      <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-center">
                        <Table2 size={20} className="mx-auto text-indigo-500" />
                        <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          Decision Table ({decisionTable.rows.length} rows)
                        </p>
                        <button
                          type="button"
                          onClick={() => setCenterView('table')}
                          className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                        >
                          Edit Decision Table
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={expression}
                          onChange={(e) => {
                            setExpression(e.target.value);
                            updateCurrentRule({ expression: e.target.value });
                          }}
                          placeholder="{amount} <= 10000"
                          className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs font-mono focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setCenterView('formula')}
                          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Open full formula editor →
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(selectedNode === 'pass' || selectedNode === 'fail') && isFunction && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Return Type
                      </label>
                      <select
                        value={functionSignature.returnType || 'number'}
                        onChange={(e) => {
                          const nextSig: RuleFunctionSignature = {
                            ...functionSignature,
                            returnType: e.target.value as any,
                          };
                          setFunctionSignature(nextSig);
                          updateCurrentRule({ functionSignature: nextSig });
                        }}
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                      >
                        <option value="number">Number (Score / Price / Rate)</option>
                        <option value="boolean">Boolean (True / False)</option>
                        <option value="text">Text (Tier / Label / Code)</option>
                        <option value="object">Structured Object (Multiple Outputs)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Return Expression <span className="text-zinc-400 font-normal">(optional override)</span>
                      </label>
                      <textarea
                        rows={3}
                        value={functionSignature.returnExpression || ''}
                        onChange={(e) => {
                          const nextSig: RuleFunctionSignature = {
                            ...functionSignature,
                            returnExpression: e.target.value,
                          };
                          setFunctionSignature(nextSig);
                          updateCurrentRule({ functionSignature: nextSig });
                        }}
                        placeholder="Leave blank to return the main Formula or Decision Table result directly..."
                        className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-violet-500 focus:outline-none rounded-lg p-2.5 text-xs font-mono"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/25 border border-violet-200/70 dark:border-violet-800/60 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
                        <CornerDownRight size={13} />
                        <span>API &amp; Formula Usage</span>
                      </div>
                      <code className="block text-[11px] font-mono text-violet-800 dark:text-violet-200 break-all">
                        RULE(&quot;{ruleMeta?.slug || 'my_function'}&quot;
                        {(functionSignature.inputs || []).length > 0
                          ? `, ${functionSignature.inputs.map((p) => `{${p.name}}`).join(', ')}`
                          : ''}
                        )
                      </code>
                      <code className="block text-[10px] font-mono text-zinc-500 dark:text-zinc-400 break-all">
                        POST /api/validations/call/{ruleMeta?.slug || 'my_function'}
                      </code>
                    </div>
                  </div>
                )}

                {selectedNode === 'pass' && !isFunction && (
                  <OutcomeActionsEditor
                    branch="pass"
                    actions={onPassActions}
                    onChange={(next) => {
                      setOnPassActions(next);
                      updateCurrentRule({ onPassActions: next });
                    }}
                    outputs={passOutputs}
                    onOutputsChange={(next) => {
                      setPassOutputs(next);
                      updateCurrentRule({ passOutputs: next });
                    }}
                    fields={dataFields}
                    availableRoles={roleChoices}
                  />
                )}

                {selectedNode === 'fail' && !isFunction && (
                  <div className="space-y-4">
                    {/* Save Behavior */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Save Behavior</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'block', label: 'Block save', sev: 'error' as const },
                          { id: 'confirm', label: 'Confirm', sev: 'warning' as const },
                          { id: 'allow', label: 'Notice only', sev: 'info' as const },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              const nextEnf = opt.id as 'block' | 'confirm' | 'allow';
                              setEnforcement(nextEnf);
                              setSeverity(opt.sev);
                              updateCurrentRule({
                                severity: opt.sev,
                                enforcement: nextEnf,
                                bypassMode: nextEnf === 'confirm' ? 'confirm' : 'none',
                              });
                            }}
                            className={cn(
                              'px-2 py-2 rounded-lg border text-xs font-medium text-center transition-colors cursor-pointer',
                              enforcement === opt.id
                                ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-500 text-indigo-600 dark:text-indigo-400'
                                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {enforcement === 'confirm' && (
                        <label className="flex items-center gap-2 pt-1 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={requireBypassReason}
                            onChange={(e) => {
                              setRequireBypassReason(e.target.checked);
                              updateCurrentRule({ requireBypassReason: e.target.checked });
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded border-zinc-300 cursor-pointer"
                          />
                          <span>Require written justification reason</span>
                        </label>
                      )}
                    </div>

                    {/* Message */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Message shown to user</label>
                      <input
                        type="text"
                        value={errorMessage}
                        onChange={(e) => {
                          setErrorMessage(e.target.value);
                          updateCurrentRule({ errorMessage: e.target.value });
                        }}
                        placeholder="e.g. Orders over $10,000 require manager approval."
                        className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs"
                      />
                    </div>

                    {/* Collapsible Display & Field Highlights */}
                    <InspectorSection
                      title="Display & Field Highlights"
                      badge={targetFieldIds.length > 0 ? `${targetFieldIds.length} fields` : undefined}
                      defaultOpen={false}
                    >
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={showBanner}
                            onChange={(e) => {
                              setShowBanner(e.target.checked);
                              updateCurrentRule({ showBanner: e.target.checked });
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded"
                          />
                          <span>Banner</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={showInline}
                            onChange={(e) => {
                              setShowInline(e.target.checked);
                              updateCurrentRule({ showInline: e.target.checked });
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded"
                          />
                          <span>Inline fields</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={showToast}
                            onChange={(e) => {
                              setShowToast(e.target.checked);
                              updateCurrentRule({ showToast: e.target.checked });
                            }}
                            className="w-3.5 h-3.5 text-indigo-600 rounded"
                          />
                          <span>Toast</span>
                        </label>
                      </div>

                      {showInline && (
                        <div className="space-y-1.5">
                          <select
                            value=""
                            onChange={(e) => {
                              const fid = e.target.value;
                              if (fid && !targetFieldIds.includes(fid)) {
                                const next = [...targetFieldIds, fid];
                                setTargetFieldIds(next);
                                updateCurrentRule({ targetFieldIds: next });
                              }
                            }}
                            className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs"
                          >
                            <option value="">+ Highlight specific field inline...</option>
                            {dataFields
                              .filter((f) => !targetFieldIds.includes(f.id))
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.label || f.name || f.id}
                                </option>
                              ))}
                          </select>
                          {targetFieldIds.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {targetFieldIds.map((fid) => {
                                const matched = dataFields.find((f) => f.id === fid || f.name === fid);
                                return (
                                  <span
                                    key={fid}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-md text-[11px]"
                                  >
                                    <span>{matched?.label || fid}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = targetFieldIds.filter((id) => id !== fid);
                                        setTargetFieldIds(next);
                                        updateCurrentRule({ targetFieldIds: next });
                                      }}
                                      className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </InspectorSection>

                    {/* Collapsible Additional Actions & Decision Outputs */}
                    <InspectorSection
                      title="Actions & Decision Outputs"
                      badge={
                        onFailActions.length + Object.keys(failOutputs || {}).length > 0
                          ? onFailActions.length + Object.keys(failOutputs || {}).length
                          : undefined
                      }
                      defaultOpen={onFailActions.length > 0 || Object.keys(failOutputs || {}).length > 0}
                    >
                      <OutcomeActionsEditor
                        branch="fail"
                        actions={onFailActions}
                        onChange={(next) => {
                          setOnFailActions(next);
                          updateCurrentRule({ onFailActions: next });
                        }}
                        outputs={failOutputs}
                        onOutputsChange={(next) => {
                          setFailOutputs(next);
                          updateCurrentRule({ failOutputs: next });
                        }}
                        fields={dataFields}
                        availableRoles={roleChoices}
                      />
                    </InspectorSection>
                  </div>
                )}
              </div>
            ) : rightTab === 'sandbox' ? (
              /* TAB 2: TEST & SIMULATE */
              <div className="flex flex-col flex-1 min-h-0 p-4 gap-3">
                <div className="space-y-1.5 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Test Data</span>
                    {loadingSampleRecords && <Loader2 size={12} className="animate-spin text-zinc-400" />}
                  </div>
                  {sampleRecords.length > 0 && (
                    <div className="relative">
                      <Database size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                      <select
                        value={selectedSampleId}
                        onChange={(e) => handleLoadSampleRecord(e.target.value)}
                        className="w-full h-8 pl-7 pr-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs"
                      >
                        <option value="">Load real sample record...</option>
                        {sampleRecords.map((rec) => (
                          <option key={rec.id} value={rec.id}>
                            {rec.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto custom-scrollbar pr-1">
                  {referencedTestKeys.length === 0 && (
                    <p className="text-xs text-zinc-400 py-4 text-center">
                      Add a field condition or parameter to test inputs here.
                    </p>
                  )}
                  {referencedTestKeys.map((key) => {
                      const matchedField = dataFields.find((f) => f.name === key || f.id === key || f.label === key);
                      return (
                        <div key={key} className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-2">
                            <span className="truncate">{matchedField?.label || key}</span>
                            <span className="text-[10px] font-mono text-zinc-400 shrink-0">{`{${key}}`}</span>
                          </label>
                          {['checkbox', 'boolean', 'toggle', 'switch'].includes(matchedField?.type) ? (
                            <label className="flex items-center gap-2 px-2.5 h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!sandboxData[key]}
                                onChange={(e) => setSandboxData((prev) => ({ ...prev, [key]: e.target.checked }))}
                                className="w-3.5 h-3.5 text-indigo-600 rounded"
                              />
                              <span className="text-xs font-medium">{sandboxData[key] ? 'Checked' : 'Unchecked'}</span>
                            </label>
                          ) : (
                            <input
                              type={
                                matchedField?.type === 'number' || matchedField?.type === 'currency'
                                  ? 'number'
                                  : matchedField?.type === 'date'
                                    ? 'date'
                                    : 'text'
                              }
                              value={sandboxData[key] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSandboxData((prev) => ({
                                  ...prev,
                                  [key]:
                                    matchedField?.type === 'number' || matchedField?.type === 'currency'
                                      ? val === ''
                                        ? ''
                                        : Number(val)
                                      : val,
                                }));
                              }}
                              className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
                  <div className={cn('grid gap-2', onScanExistingRecords ? 'grid-cols-2' : 'grid-cols-1')}>
                    <button
                      type="button"
                      onClick={runSandboxTest}
                      className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play size={12} />
                      <span>Run Test</span>
                    </button>
                    {onScanExistingRecords && (
                      <button
                        type="button"
                        disabled={scanningRecords}
                        onClick={async () => {
                          setScanningRecords(true);
                          try {
                            const res = await onScanExistingRecords();
                            if (res) setScanSummary(res);
                          } finally {
                            setScanningRecords(false);
                          }
                        }}
                        className="h-8 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-50 text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {scanningRecords ? <Loader2 size={12} className="animate-spin" /> : <ScanSearch size={12} />}
                        <span>Scan Records</span>
                      </button>
                    )}
                  </div>

                  {scanSummary && (
                    <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Existing Record Impact</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          {scanSummary.failedCount} of {scanSummary.totalScanned} fail
                        </span>
                      </div>
                      {scanSummary.failingRecords.slice(0, 5).map((fr) => (
                        <div key={fr.id} className="text-[11px] truncate text-rose-600 dark:text-rose-400">
                          • {fr.label}: {fr.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {isFunction && udfReturnResult && (
                    <div className="p-3 rounded-xl border bg-violet-50 dark:bg-violet-950/30 border-violet-200 dark:border-violet-800/60 text-violet-800 dark:text-violet-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <CornerDownRight size={13} />
                          <span>Function Returned</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const slugStr = ruleMeta?.slug || 'my_function';
                            const args = (functionSignature.inputs || []).map((p) => `{${p.name}}`).join(', ');
                            navigator.clipboard?.writeText(`RULE("${slugStr}"${args ? `, ${args}` : ''})`);
                            toast.success('Copied RULE(...) call snippet');
                          }}
                          className="text-[10px] font-medium text-violet-600 dark:text-violet-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy size={10} />
                          <span>Copy Call</span>
                        </button>
                      </div>
                      <div className="font-mono text-sm font-bold break-all">
                        {typeof udfReturnResult.returnValue === 'object'
                          ? JSON.stringify(udfReturnResult.returnValue)
                          : String(udfReturnResult.returnValue)}
                      </div>
                      {udfReturnResult.outputs && Object.keys(udfReturnResult.outputs).length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {Object.entries(udfReturnResult.outputs).map(([k, v]) => (
                            <span key={k} className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-zinc-900/70 text-[10px] font-mono">
                              {k}={String(v)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!isFunction && traceResult && (
                    <div
                      className={cn(
                        'p-3 rounded-xl border space-y-1.5',
                        traceResult.valid
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400'
                      )}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {traceResult.valid ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                        <span>{traceResult.valid ? 'Passed — Valid' : 'Failed — Rule Triggered'}</span>
                      </div>
                      {traceResult.outputs && Object.keys(traceResult.outputs).length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {Object.entries(traceResult.outputs).map(([k, v]) => (
                            <span key={k} className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-zinc-900/70 text-[10px] font-mono">
                              {k}={String(v)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeRule && (
                    <InspectorSection
                      title="Saved Test Cases"
                      badge={activeRule.testCases?.length || 0}
                      defaultOpen={false}
                    >
                      {(activeRule.testCases?.length || 0) > 0 && (
                        <div className="flex justify-end">
                          <button type="button" onClick={handleRunSavedTestCases} className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                            Run All Cases
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={newTestCaseName}
                          onChange={(e) => setNewTestCaseName(e.target.value)}
                          placeholder="Scenario name..."
                          className="h-7 flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px]"
                        />
                        <select
                          value={newTestCaseExpected ? 'pass' : 'fail'}
                          onChange={(e) => setNewTestCaseExpected(e.target.value === 'pass')}
                          className="h-7 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-1 text-[11px]"
                        >
                          <option value="pass">Pass</option>
                          <option value="fail">Fail</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleSaveTestCase}
                          disabled={!newTestCaseName.trim()}
                          className="h-7 px-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 disabled:opacity-40 rounded-md text-[11px] font-medium cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                      {(activeRule.testCases?.length || 0) > 0 && (
                        <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar">
                          {activeRule.testCases!.map((tc) => {
                            const res = testCaseResults[tc.id];
                            return (
                              <div
                                key={tc.id}
                                onClick={() => setSandboxData(tc.data)}
                                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] cursor-pointer hover:border-indigo-400"
                              >
                                <span className="truncate flex items-center gap-1">
                                  {res && (res.matchedExpected ? <CheckCircle2 size={11} className="text-emerald-500" /> : <XCircle size={11} className="text-rose-500" />)}
                                  {tc.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteTestCase(tc.id);
                                  }}
                                  className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </InspectorSection>
                  )}
                </div>
              </div>
            ) : rightTab === 'reference' ? (
              /* TAB 3: REFERENCE */
              <div className="flex flex-col flex-1 min-h-0 p-3.5 gap-2.5">
                <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRefTab('fields');
                      setRefSearchQuery('');
                    }}
                    className={cn(
                      'py-1 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 cursor-pointer',
                      refTab === 'fields' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs' : 'text-zinc-500'
                    )}
                  >
                    <Hash size={12} /> Fields
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRefTab('functions');
                      setRefSearchQuery('');
                    }}
                    className={cn(
                      'py-1 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 cursor-pointer',
                      refTab === 'functions' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs' : 'text-zinc-500'
                    )}
                  >
                    <Code size={12} /> Functions
                  </button>
                </div>

                <div className="relative shrink-0">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={refSearchQuery}
                    onChange={(e) => setRefSearchQuery(e.target.value)}
                    placeholder={refTab === 'fields' ? 'Search fields...' : 'Search functions...'}
                    className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:border-indigo-500"
                  />
                  {refSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setRefSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                  {refTab === 'fields' ? (
                    <>
                      {filteredFields.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleInsertToken(f.name ? `{${f.name}}` : `{{${f.id}}}`)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors flex items-center gap-2.5 group cursor-pointer"
                        >
                          <Hash size={12} className="text-zinc-400 group-hover:text-indigo-500 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">{f.label}</p>
                              <span className={cn('px-1.5 py-0.5 rounded text-[9px] font-semibold border uppercase shrink-0', getTypeBadge(f.type, f.isSystem).color)}>
                                {getTypeBadge(f.type, f.isSystem).label}
                              </span>
                            </div>
                            {f.name && <p className="text-[10px] font-mono text-zinc-400 truncate">{`{${f.name}}`}</p>}
                          </div>
                        </button>
                      ))}
                      {globalListNames.length > 0 && (
                        <div className="pt-3 mt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
                          <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                            <ListFilter size={10} /> Global Lists
                          </p>
                          {globalListNames.map((listName) => (
                            <button
                              key={listName}
                              type="button"
                              onClick={() => handleInsertToken(`IN_GLOBAL_LIST({field}, "${listName}")`)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 text-xs text-zinc-700 dark:text-zinc-300 truncate cursor-pointer"
                            >
                              {listName}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    filteredFunctions.map((func, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleInsertToken(func.template)}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 flex flex-col gap-0.5 group cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Code size={12} className="text-zinc-400 group-hover:text-indigo-500 shrink-0" />
                          <span className="text-xs font-mono font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                            {func.name.split('(')[0]}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 pl-5 leading-snug">{func.desc}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};
